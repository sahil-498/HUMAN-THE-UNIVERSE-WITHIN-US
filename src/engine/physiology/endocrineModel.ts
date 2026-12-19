import { integrateOdeRK4, sampleOdeTrajectory, type OdeTrajectoryResult } from './odeSolver';
import type { EndocrineCycleState, EndocrinePhaseId, PhysiologySourceRef } from './types';

export const ENDOCRINE_DEFAULT_BOLUS = 1.0;
export const ENDOCRINE_DEFAULT_SENSITIVITY = 1.0;

/**
 * Bergman-inspired educational model of Glucose-Insulin Homeostasis
 * paired with a smooth postprandial gut glucose absorption rate + counter-regulatory
 * glucagon qualitative indicator.
 *
 * References:
 * - Bergman, R. N. et al. (1979/1981), Am. J. Physiol. / J. Clin. Invest.
 * - OpenStax Anatomy & Physiology 2e Ch. 17: The Endocrine System
 *
 * Governing Educational ODEs (time t in minutes, 0..240 min):
 *   dG/dt = -(p1 + X) * G + p1 * Gb + R_meal(t)
 *   dX/dt = -p2 * X + p3 * max(0, I - Ib)
 *   dI/dt = -n * (I - Ib) + gamma * max(0, G - h)
 *
 * Illustrative parameters for this implementation:
 *   Gb = 90 mg/dL, Ib = 10 uU/mL
 *   p1 = 0.028 min^-1 (glucose effectiveness)
 *   p2 = 0.025 min^-1 (remote insulin action decay)
 *   p3 = 1.5e-5 * sensitivityScale min^-2 / (uU/mL)
 *   n  = 0.14 min^-1 (plasma insulin clearance rate)
 *   gamma = 0.045 (uU/mL)/(mg/dL*min), threshold h = 92 mg/dL
 */
const GB = 90.0; // mg/dL basal plasma glucose
const IB = 10.0; // uU/mL basal plasma insulin
const P1 = 0.028; // min^-1
const P2 = 0.025; // min^-1
const P3_BASE = 0.000015; // min^-2 / (uU/mL)
const N_CLEAR = 0.14; // min^-1
const GAMMA_SEC = 0.045;
const H_THRESH = 92.0; // mg/dL
const WINDOW_MIN = 240.0;
const ODE_STEPS = 480; // dt = 0.5 min (strictly stable RK4)

export const ENDOCRINE_PHASE_METADATA: Record<
  EndocrinePhaseId,
  { id: EndocrinePhaseId; label: string; shortLabel: string; description: string }
> = {
  fasting_baseline: {
    id: 'fasting_baseline',
    label: 'Fasting Homeostatic Baseline',
    shortLabel: 'Fasting Baseline',
    description:
      'Pancreatic α-cells maintain gentle glucagon tone to sustain hepatic glycogenolysis while basal insulin holds blood glucose near homeostatic equilibrium.',
  },
  postprandial_rise: {
    id: 'postprandial_rise',
    label: 'Postprandial Glucose Absorption',
    shortLabel: 'Glucose Rise',
    description:
      'Dietary carbohydrates absorbed across intestinal villi enter the portal circulation, raising plasma glucose above the pancreatic β-cell secretion threshold.',
  },
  insulin_secretion: {
    id: 'insulin_secretion',
    label: 'Pancreatic β-Cell Insulin Release',
    shortLabel: 'Insulin Surge',
    description:
      'Elevated plasma glucose triggers insulin exocytosis from pancreatic islets of Langerhans into the bloodstream while suppressing α-cell glucagon secretion.',
  },
  peripheral_uptake: {
    id: 'peripheral_uptake',
    label: 'Hepatic & Skeletal Muscle Receptor Uptake',
    shortLabel: 'Target Uptake',
    description:
      'Insulin promotes GLUT4 movement to the skeletal muscle cell surface. In the liver it promotes glycogen storage and suppresses glucose output.',
  },
  homeostatic_recovery: {
    id: 'homeostatic_recovery',
    label: 'Negative Feedback Recovery',
    shortLabel: 'Feedback Balance',
    description:
      'As plasma glucose returns toward baseline, insulin secretion subsides and counter-regulatory glucagon tone resumes to prevent hypoglycemia.',
  },
} as const;

export const ENDOCRINE_SOURCES: PhysiologySourceRef[] = [
  {
    id: 'bergman-1981-minimal',
    title: 'Physiologic evaluation of factors controlling glucose tolerance in man (Minimal Model)',
    authorsOrOrg: 'Bergman, R. N., Phillips, L. S., & Cobelli, C. (J. Clin. Invest. 68(6):1456–1467)',
    year: '1981',
    modelId: 'DOI:10.1172/JCI110398',
    url: 'https://www.jci.org/articles/view/110398',
    note: 'The paper studied intravenous glucose in humans. Our simulated meal, insulin secretion rule and parameters are educational adaptations.',
  },
  {
    id: 'openstax-ap2e-ch17',
    title: 'Anatomy and Physiology 2e — Chapter 17: The Endocrine System',
    authorsOrOrg: 'Betts, J. G. et al. (OpenStax, Rice University)',
    year: '2022',
    url: 'https://openstax.org/books/anatomy-and-physiology-2e/pages/17-9-the-endocrine-pancreas',
    note: 'Pancreatic islet α/β-cell negative feedback loop, glucagon counter-regulation, and liver/muscle receptor signaling.',
  },
];

export const ENDOCRINE_ASSUMPTIONS: string[] = [
  'Plasma glucose G(t), remote insulin action X(t), and plasma insulin I(t) are integrated via 4th-order Runge-Kutta (dt = 0.5 min, 480 steps) over a 240-minute educational postprandial window.',
  'An oral-meal gamma-shaped gut absorption input R_meal(t) begins at t = 16 min to demonstrate negative feedback across pancreas, liver, circulation, and skeletal muscle.',
  'Glucagon is displayed as a clearly labeled qualitative counter-regulatory envelope inverse to high insulin/glucose rather than a separate validated ODE state.',
];

export const ENDOCRINE_LIMITATIONS: string[] = [
  'Not for Clinical Diabetes or Hormone Prediction: Adjusting educational meal size or insulin-sensitivity sliders illustrates feedback-loop mathematics and must NEVER be used for clinical glycemic prediction, insulin dosing, or diagnosis.',
  'Simplified 3-Compartment Minimal Model: Omits incretin hormones (GLP-1/GIP), renal glucose excretion thresholds, cortisol/epinephrine stress axes, and inter-individual variability.',
];

interface CachedEndocrineSolution {
  bolusScale: number;
  sensitivityScale: number;
  traj: OdeTrajectoryResult;
}

let cachedEndo: CachedEndocrineSolution | null = null;
const _endoScratch = [GB, 0, IB];

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/** Smooth educational postprandial intestinal glucose appearance rate (mg/dL/min). */
function mealGlucoseAppearance(tMin: number, bolusScale: number): number {
  if (tMin < 16) return 0;
  const tau = tMin - 16;
  // Gamma-like unimodal absorption peaking ~30 min after meal start
  return bolusScale * 0.34 * tau * Math.exp(-tau / 22.0);
}

export function solveEndocrineOde(
  rawBolus = ENDOCRINE_DEFAULT_BOLUS,
  rawSensitivity = ENDOCRINE_DEFAULT_SENSITIVITY,
  customSteps = ODE_STEPS,
): CachedEndocrineSolution {
  const bolusScale = Math.max(0.4, Math.min(1.6, rawBolus));
  const sensitivityScale = Math.max(0.4, Math.min(1.6, rawSensitivity));

  if (
    customSteps === ODE_STEPS &&
    cachedEndo &&
    cachedEndo.bolusScale === bolusScale &&
    cachedEndo.sensitivityScale === sensitivityScale
  ) {
    return cachedEndo;
  }

  const p3 = P3_BASE * sensitivityScale;

  const traj = integrateOdeRK4([GB, 0, IB], 0, WINDOW_MIN, customSteps, (t, y, dydt) => {
    const g = Math.max(40, y[0]!);
    const x = Math.max(0, y[1]!);
    const ins = Math.max(2, y[2]!);

    const rMeal = mealGlucoseAppearance(t, bolusScale);
    const gExcess = Math.max(0, g - H_THRESH);

    dydt[0] = -(P1 + x) * g + P1 * GB + rMeal;
    dydt[1] = -P2 * x + p3 * Math.max(0, ins - IB);
    dydt[2] = -N_CLEAR * (ins - IB) + GAMMA_SEC * gExcess;
  });

  const sol: CachedEndocrineSolution = { bolusScale, sensitivityScale, traj };
  if (customSteps === ODE_STEPS) {
    cachedEndo = sol;
  }
  return sol;
}

export function evaluateEndocrineCycle(
  rawPhase: number,
  rawBolus = ENDOCRINE_DEFAULT_BOLUS,
  rawSensitivity = ENDOCRINE_DEFAULT_SENSITIVITY,
): EndocrineCycleState {
  const phase = ((rawPhase % 1) + 1) % 1;
  const sol = solveEndocrineOde(rawBolus, rawSensitivity);
  sampleOdeTrajectory(sol.traj, phase, _endoScratch);

  const timeMinutes = phase * WINDOW_MIN;
  const glucoseMgDl = _endoScratch[0] ?? GB;
  const insulinAction = Math.max(0, _endoScratch[1] ?? 0);
  const insulinUuMl = _endoScratch[2] ?? IB;

  // Educational normalized ranges: Glucose 65..225 mg/dL, Insulin 5..95 uU/mL
  const glucoseNorm = clamp01((glucoseMgDl - 65) / 160);
  const insulinNorm = clamp01((insulinUuMl - 5) / 90);
  const insulinActionNorm = clamp01(insulinAction / 0.032);
  // Qualitative glucagon counter-regulatory tone rises when glucose/insulin are low
  const glucagonNorm = clamp01(0.72 - 0.62 * insulinNorm - 0.18 * Math.max(0, glucoseNorm - 0.25));
  const signalingFlux = clamp01(0.2 + 0.8 * Math.max(insulinNorm, insulinActionNorm));

  let phaseId: EndocrinePhaseId;
  if (timeMinutes < 16) {
    phaseId = 'fasting_baseline';
  } else if (timeMinutes < 52) {
    phaseId = 'postprandial_rise';
  } else if (timeMinutes < 96) {
    phaseId = 'insulin_secretion';
  } else if (timeMinutes < 168) {
    phaseId = 'peripheral_uptake';
  } else {
    phaseId = 'homeostatic_recovery';
  }

  const meta = ENDOCRINE_PHASE_METADATA[phaseId];

  return {
    phase,
    cycleDurationSec: 12.0,
    mealBolusScale: sol.bolusScale,
    sensitivityScale: sol.sensitivityScale,
    timeMinutes,
    phaseId,
    phaseLabel: meta.label,
    phaseShortLabel: meta.shortLabel,
    phaseDescription: meta.description,
    glucoseMgDl,
    insulinUuMl,
    insulinActionNorm,
    glucagonNorm,
    glucoseNorm,
    insulinNorm,
    signalingFlux,
  };
}
