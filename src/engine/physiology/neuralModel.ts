import { integrateOdeRK4, sampleOdeTrajectory, type OdeTrajectoryResult } from './odeSolver';
import type { NeuralCycleState, NeuralPhaseId, PhysiologySourceRef } from './types';

export const NEURAL_DEFAULT_STIMULUS_UA = 18;
export const NEURAL_MIN_STIMULUS_UA = 0;
export const NEURAL_MAX_STIMULUS_UA = 35;

/**
 * Verified Hodgkin & Huxley (1952) 4-ODE Action Potential Model
 * ("A quantitative description of membrane current and its application to conduction
 * and excitation in nerve", J. Physiol. 117(4):500-544).
 *
 * CRITICAL SCIENTIFIC TRANSPARENCY:
 * - Experimental organism & conditions: Giant axon of the squid *Loligo* at 6.3 °C.
 * - Sign convention converted to modern neurophysiology convention (resting Vm ≈ -65 mV,
 *   E_Na = +50 mV, E_K = -77 mV, E_L = -54.387 mV; C_m = 1.0 µF/cm²).
 * - Paired with explicitly labeled qualitative educational animations for human
 *   myelinated saltatory conduction (Nodes of Ranvier) and chemical synaptic transmission.
 */
const HH_CM = 1.0; // uF/cm^2
const HH_G_NA = 120.0; // mS/cm^2
const HH_G_K = 36.0; // mS/cm^2
const HH_G_L = 0.3; // mS/cm^2
const HH_E_NA = 50.0; // mV (modern convention: -65 + 115)
const HH_E_K = -77.0; // mV (modern convention: -65 - 12)
const HH_E_L = -54.387; // mV (modern convention: -65 + 10.613)
const HH_DURATION_MS = 22.0; // Single action potential + refractory window (ms)
const HH_STEPS = 880; // dt = 0.025 ms (strictly stable RK4 integration!)

export const NEURAL_PHASE_METADATA: Record<
  NeuralPhaseId,
  { id: NeuralPhaseId; label: string; shortLabel: string; description: string }
> = {
  resting_potential: {
    id: 'resting_potential',
    label: 'Resting Membrane Potential',
    shortLabel: 'Resting (-65 mV)',
    description:
      'Na+/K+-ATPase pumps and K+ leak channels maintain an electrically polarized resting membrane while voltage-gated Na+ channels remain closed.',
  },
  subthreshold: {
    id: 'subthreshold',
    label: 'Subthreshold Response',
    shortLabel: 'No spike',
    description: 'This stimulus changes the membrane voltage without triggering an action potential.',
  },
  depolarization: {
    id: 'depolarization',
    label: 'Rapid Depolarization (Na+ Influx)',
    shortLabel: 'Depolarization',
    description:
      'Suprathreshold stimulus opens voltage-gated Na+ activation gates (m), driving regenerative inward Na+ current that flips membrane polarity.',
  },
  action_potential_peak: {
    id: 'action_potential_peak',
    label: 'Action Potential Peak & Saltatory Hop',
    shortLabel: 'Spike Peak',
    description:
      'The squid axon voltage peaks below the sodium reversal potential (+50 mV). The separate myelinated illustration shows node-to-node conduction.',
  },
  repolarization: {
    id: 'repolarization',
    label: 'Repolarization (Na+ Inactivation & K+ Efflux)',
    shortLabel: 'Repolarization',
    description:
      'Na+ inactivation gates (h) close while delayed-rectifier K+ channels (n) open, driving outward K+ current that restores negative intracellular potential.',
  },
  hyperpolarization: {
    id: 'hyperpolarization',
    label: 'After-Hyperpolarization & Refractory Period',
    shortLabel: 'Refractory',
    description:
      'Persistent K+ conductance briefly undershoots resting potential, enforcing unidirectional impulse propagation along the axon.',
  },
  synaptic_transmission: {
    id: 'synaptic_transmission',
    label: 'Chemical Synaptic Transmission',
    shortLabel: 'Synapse',
    description:
      'Depolarization at the axon terminal opens voltage-gated Ca2+ channels, triggering synaptic vesicle exocytosis across the ~20 nm cleft to postsynaptic receptors.',
  },
} as const;

export const NEURAL_SOURCES: PhysiologySourceRef[] = [
  {
    id: 'hodgkin-huxley-1952',
    title: 'A quantitative description of membrane current and its application to conduction and excitation in nerve',
    authorsOrOrg: 'Hodgkin, A. L. & Huxley, A. F. (The Journal of Physiology 117(4):500–544)',
    year: '1952',
    modelId: 'PMID:12991237',
    url: 'https://models.physiomeproject.org/e/e1/tutorial',
    note: 'Verified 4-ODE voltage-gated Na+/K+ membrane equations (Loligo squid giant axon at 6.3 °C), solved via RK4 at dt = 0.025 ms.',
  },
  {
    id: 'openstax-ap2e-ch12',
    title: 'Anatomy and Physiology 2e — Chapter 12: The Nervous System and Nervous Tissue',
    authorsOrOrg: 'Betts, J. G. et al. (OpenStax, Rice University)',
    year: '2022',
    url: 'https://openstax.org/books/anatomy-and-physiology-2e/pages/12-4-the-action-potential',
    note: 'Multipolar neuron architecture, myelin sheath & Nodes of Ranvier saltatory conduction, and chemical synapse physiology.',
  },
  {
    id: 'hubmap-hra-brain',
    title: 'HuBMAP Human Reference Atlas (HRA) v1.4 — Allen Human Brain 108-Region Atlas',
    authorsOrOrg: 'NIH HuBMAP Consortium / Allen Institute for Brain Science',
    year: '2024',
    license: 'CC-BY-4.0',
    url: 'https://humanatlas.io/',
    note: '283 parcellated cortical, subcortical, commissural, and brainstem structures (`hra-brain-male.glb`).',
  },
];

export const NEURAL_ASSUMPTIONS: string[] = [
  'The voltage trace (mV) and gating curves (m, h, n) are solved deterministically from Hodgkin & Huxley (1952) using 4th-order Runge-Kutta (dt = 0.025 ms, 880 steps).',
  'Organism transparency: Classic Hodgkin-Huxley (1952) parameters come from the unmyelinated squid giant axon (Loligo, 6.3 °C), not mammalian human cortical neurons at 37 °C.',
  'Macro brain pathways (corticospinal, thalamocortical, callosal) and cellular Neuron/Synapse 3D scenes are explicitly labeled qualitative educational representations.',
];

export const NEURAL_LIMITATIONS: string[] = [
  'Non-Human Experimental ODE Parameters: Hodgkin-Huxley (1952) quantitatively models the Loligo squid giant axon at 6.3 °C; human CNS neurons at 37 °C exhibit faster kinetics, diverse channel isoforms, and dendritic integration.',
  'Educational Time Slowdown: A real action potential lasts ~1–2 ms; playback slows biological time by >100× so membrane phases and saltatory conduction can be studied visually.',
  'Representative Cellular Geometry: The Neuron, Axon, and Synaptic Cleft 3D views are source-backed educational illustrations rather than electron-microscopy reconstructions of a specific human neuron.',
  'Not Functional Brain Imaging: Macro pathways shown in Deep Brain Studio depict canonical anatomical tract routes (not live fMRI, EEG, or patient connectome activity).',
];

function vtrap(x: number, y: number): number {
  if (Math.abs(x / y) < 1e-6) {
    return y * (1 - x / (2 * y));
  }
  return x / (Math.exp(x / y) - 1);
}

function alphaM(v: number): number {
  return 0.1 * vtrap(-(v + 40.0), 10.0);
}
function betaM(v: number): number {
  return 4.0 * Math.exp(-(v + 65.0) / 18.0);
}
function alphaH(v: number): number {
  return 0.07 * Math.exp(-(v + 65.0) / 20.0);
}
function betaH(v: number): number {
  return 1.0 / (Math.exp(-(v + 35.0) / 10.0) + 1.0);
}
function alphaN(v: number): number {
  return 0.01 * vtrap(-(v + 55.0), 10.0);
}
function betaN(v: number): number {
  return 0.125 * Math.exp(-(v + 65.0) / 80.0);
}

export interface HodgkinHuxleySolution {
  stimulusUa: number;
  traj: OdeTrajectoryResult;
  peakMv: number;
  peakPhase: number;
  minMv: number;
  firedActionPotential: boolean;
}

let cachedHh: HodgkinHuxleySolution | null = null;
const _hhScratch = [0, 0, 0, 0];

/**
 * Deterministically solves the 4-ODE Hodgkin-Huxley (1952) system via RK4 (dt = 0.025 ms)
 * with a brief 1.0 ms depolarizing current pulse beginning at t = 2.0 ms.
 */
export function solveHodgkinHuxley(
  rawStimulusUa = NEURAL_DEFAULT_STIMULUS_UA,
  customSteps = HH_STEPS,
): HodgkinHuxleySolution {
  const stimulusUa = Math.max(NEURAL_MIN_STIMULUS_UA, Math.min(NEURAL_MAX_STIMULUS_UA, rawStimulusUa));

  if (
    customSteps === HH_STEPS &&
    cachedHh &&
    cachedHh.stimulusUa === stimulusUa
  ) {
    return cachedHh;
  }

  const v0 = -65.0;
  const m0 = alphaM(v0) / (alphaM(v0) + betaM(v0));
  const h0 = alphaH(v0) / (alphaH(v0) + betaH(v0));
  const n0 = alphaN(v0) / (alphaN(v0) + betaN(v0));

  const traj = integrateOdeRK4([v0, m0, h0, n0], 0, HH_DURATION_MS, customSteps, (t, y, dydt) => {
    const v = y[0]!;
    const m = y[1]!;
    const h = y[2]!;
    const n = y[3]!;

    // 1.2 ms rectangular current pulse from t = 2.0 ms to t = 3.2 ms
    const iStim = t >= 2.0 && t <= 3.2 ? stimulusUa : 0.0;
    const iNa = HH_G_NA * m * m * m * h * (v - HH_E_NA);
    const iK = HH_G_K * n * n * n * n * (v - HH_E_K);
    const iL = HH_G_L * (v - HH_E_L);

    dydt[0] = (iStim - iNa - iK - iL) / HH_CM;
    dydt[1] = alphaM(v) * (1 - m) - betaM(v) * m;
    dydt[2] = alphaH(v) * (1 - h) - betaH(v) * h;
    dydt[3] = alphaN(v) * (1 - n) - betaN(v) * n;
  });

  let peakPhase = 0;
  let peakMv = -65;
  let minMv = -65;
  for (let i = 0; i <= traj.steps; i++) {
    const v = traj.values[i * 4] ?? -65;
    if (v > peakMv) {
      peakMv = v;
      peakPhase = i / traj.steps;
    }
    if (v < minMv) minMv = v;
  }

  const result: HodgkinHuxleySolution = {
    stimulusUa,
    traj,
    peakMv,
    peakPhase,
    minMv,
    firedActionPotential: peakMv > 0,
  };

  if (customSteps === HH_STEPS) {
    cachedHh = result;
  }
  return result;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function evaluateNeuralCycle(
  rawPhase: number,
  rawStimulusUa = NEURAL_DEFAULT_STIMULUS_UA,
): NeuralCycleState {
  const phase = ((rawPhase % 1) + 1) % 1;
  const sol = solveHodgkinHuxley(rawStimulusUa);
  sampleOdeTrajectory(sol.traj, phase, _hhScratch);

  const membranePotentialMv = _hhScratch[0] ?? -65;
  const gateM = clamp01(_hhScratch[1] ?? 0.05);
  const gateH = clamp01(_hhScratch[2] ?? 0.6);
  const gateN = clamp01(_hhScratch[3] ?? 0.32);

  // Map [-80 mV, +45 mV] cleanly into [0, 1] for chart/shader usage
  const voltageNorm = clamp01((membranePotentialMv + 80) / 125);

  // Educational propagation progress along axon -> synaptic terminal (only advances strongly if suprathreshold!)
  const firedScale = sol.firedActionPotential ? 1.0 : 0;
  const axonWavePosition = clamp01((phase - 0.12) / 0.62) * firedScale;

  // Chemical synaptic transmission wave peaks as the impulse reaches the axon terminal (phase 0.68 -> 0.96)
  let synapticRelease = 0;
  let postsynapticResponse = 0;
  if (sol.firedActionPotential && phase >= 0.66) {
    const u = (phase - 0.66) / 0.34;
    synapticRelease = Math.sin(clamp01(u) * Math.PI);
    postsynapticResponse =
      u > 0.2 ? Math.sin(clamp01((u - 0.2) / 0.8) * Math.PI) : 0;
  }

  let phaseId: NeuralPhaseId;
  if (!sol.firedActionPotential) {
    phaseId = sol.stimulusUa > 0 && phase >= 2 / HH_DURATION_MS && phase < 0.5 ? 'subthreshold' : 'resting_potential';
  } else if (phase < 2 / HH_DURATION_MS) {
    phaseId = 'resting_potential';
  } else if (phase < sol.peakPhase - 0.01) {
    phaseId = 'depolarization';
  } else if (phase <= sol.peakPhase + 0.01) {
    phaseId = 'action_potential_peak';
  } else if (membranePotentialMv >= -65 && phase < 0.66) {
    phaseId = 'repolarization';
  } else if (phase < 0.66) {
    phaseId = 'hyperpolarization';
  } else {
    phaseId = 'synaptic_transmission';
  }

  const meta = NEURAL_PHASE_METADATA[phaseId];

  return {
    phase,
    cycleDurationSec: 4.2, // Educational slow-motion presentation (~200x slower than real 22 ms window)
    phaseId,
    phaseLabel: meta.label,
    phaseShortLabel: meta.shortLabel,
    phaseDescription: meta.description,
    membranePotentialMv,
    voltageNorm,
    gateM,
    gateH,
    gateN,
    axonWavePosition,
    synapticRelease,
    postsynapticResponse,
  };
}
