import type {
  CardiacCycleState,
  CardiacPhaseId,
  CardiacPhaseMetadata,
  PhysiologySourceRef,
} from './types';

export const CARDIAC_MIN_BPM = 45;
export const CARDIAC_MAX_BPM = 150;
export const CARDIAC_DEFAULT_BPM = 72;

export const CARDIAC_PHASE_METADATA: Record<CardiacPhaseId, CardiacPhaseMetadata> = {
  atrial_systole: {
    id: 'atrial_systole',
    label: 'Atrial Systole',
    shortLabel: 'Atrial Kick',
    description:
      'Atria contract to complete late ventricular filling through open mitral and tricuspid valves while semilunar valves remain closed.',
    avValveState: 'Open',
    semilunarValveState: 'Closed',
    heartSound: null,
  },
  isovolumetric_contraction: {
    id: 'isovolumetric_contraction',
    label: 'Isovolumetric Contraction',
    shortLabel: 'Isovol. Contraction',
    description:
      'Ventricular pressure rises sharply; mitral and tricuspid valves snap shut (S1) while all four valves remain briefly closed before ejection.',
    avValveState: 'Closed',
    semilunarValveState: 'Closed',
    heartSound: 'S1',
  },
  ventricular_ejection: {
    id: 'ventricular_ejection',
    label: 'Ventricular Ejection',
    shortLabel: 'Ejection',
    description:
      'Aortic and pulmonary semilunar valves open as ventricles contract with apical torsion, propelling blood into the systemic and pulmonary trunks.',
    avValveState: 'Closed',
    semilunarValveState: 'Open',
    heartSound: null,
  },
  isovolumetric_relaxation: {
    id: 'isovolumetric_relaxation',
    label: 'Isovolumetric Relaxation',
    shortLabel: 'Isovol. Relaxation',
    description:
      'Ventricular pressure falls rapidly; aortic and pulmonary valves snap shut (S2) while all four valves remain briefly closed prior to refilling.',
    avValveState: 'Closed',
    semilunarValveState: 'Closed',
    heartSound: 'S2',
  },
  passive_filling: {
    id: 'passive_filling',
    label: 'Passive Ventricular Filling',
    shortLabel: 'Passive Filling',
    description:
      'Ventricular pressure drops below atrial pressure; mitral and tricuspid valves open, allowing rapid followed by reduced diastolic filling.',
    avValveState: 'Open',
    semilunarValveState: 'Closed',
    heartSound: null,
  },
};

export const CARDIAC_SOURCES: PhysiologySourceRef[] = [
  {
    id: 'guyton-hall-14e',
    title: 'Guyton and Hall Textbook of Medical Physiology (14th Ed., Ch. 9)',
    authorsOrOrg: 'Hall, J. E. & Hall, M. E. (Elsevier)',
    year: '2020',
    note: 'Wiggers cardiac cycle phase timing, valve closure sequence (S1/S2), and resting diastole/systole proportion.',
  },
  {
    id: 'boron-boulpaep-3e',
    title: 'Medical Physiology (3rd Ed., Ch. 22: The Heart as a Pump)',
    authorsOrOrg: 'Boron, W. F. & Boulpaep, E. L. (Elsevier)',
    year: '2017',
    note: 'Heart-rate dependence of systolic vs. diastolic time intervals (Weissler/Bazett scaling) and qualitative pressure-volume relationships.',
  },
  {
    id: 'sengupta-jacc-2008',
    title: 'Twist Mechanics of the Left Ventricle: Principles and Application',
    authorsOrOrg: 'Sengupta, P. P. et al. (JACC: Cardiovascular Imaging 1(3):366–376)',
    year: '2008',
    note: 'Counterclockwise apical torsion and base-anchored longitudinal shortening during ventricular systole.',
  },
  {
    id: 'hubmap-hra-heart',
    title: 'HuBMAP Human Reference Atlas (HRA) v1.3 — Visible Human Male 3D Heart',
    authorsOrOrg: 'NIH HuBMAP Consortium / Indiana University CNS (CC BY 4.0)',
    year: '2024',
    note: '14-structure anatomical heart mesh topology (4 chambers, septum, 4 valves, 5 papillary muscles) used without inventing geometry.',
  },
];

export const CARDIAC_LIMITATIONS: string[] = [
  'Educational Kinematic Model: Adjusting playback speed or heart rate (45–150 BPM) scales educational cycle timing and is not equivalent to a clinically validated cardiovascular or hemodynamic simulation.',
  'Qualitative Wiggers Curves: Synchronized pressure, volume, and ECG waveforms are normalized qualitative educational envelopes showing phase relationships rather than patient-specific mmHg or mV telemetry.',
  'Single-Piece Valve Topology: HRA v1.3 valve geometries are exported as single anatomical meshes rather than individually rigged leaflets; valve opening/closing is represented via anatomically anchored illustrative articulation.',
  'Illustrative Blood-Flow Pathways: Animated corpuscles depict verified pulmonary (deoxygenated, right-heart) and systemic (oxygenated, left-heart) flow direction through measured chamber centroids, not computational fluid dynamics (CFD).',
  'Atlas Color Convention: Blue and crimson pathway accents reflect standard anatomical oxygenation teaching conventions rather than in-vivo optical blood color.',
];

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge1 <= edge0) return x >= edge1 ? 1 : 0;
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function gaussian(x: number, mu: number, sigma: number): number {
  const d = (x - mu) / sigma;
  return Math.exp(-0.5 * d * d);
}

/**
 * Bazett / Weissler-grounded educational systolic fraction.
 * At rest (60–80 BPM), ventricular diastole strictly exceeds ventricular systole
 * (~0.65 diastole vs ~0.35 systole at 72 BPM). As heart rate rises toward 150 BPM,
 * diastole shortens disproportionately and systolic fraction rises monotonically.
 */
export function computeSystolicFraction(bpm: number): number {
  const clampedBpm = Math.max(CARDIAC_MIN_BPM, Math.min(CARDIAC_MAX_BPM, bpm));
  return Math.max(0.28, Math.min(0.54, 0.32 * Math.sqrt(clampedBpm / 60)));
}

export interface CardiacPhaseBoundaries {
  tAtrialEnd: number;
  tIsovolContractEnd: number;
  tEjectionEnd: number;
  tIsovolRelaxEnd: number;
  systolicFraction: number;
}

export function getCardiacPhaseBoundaries(bpm: number): CardiacPhaseBoundaries {
  const systolicFraction = computeSystolicFraction(bpm);
  const diastolicFraction = 1 - systolicFraction;

  // Atrial systole occupies late diastole (~18% of diastole, anchored at phase 0.0 -> tAtrialEnd)
  const tAtrialEnd = Math.min(0.14, Math.max(0.08, diastolicFraction * 0.19));
  // Isovolumetric contraction (~16% of ventricular systole)
  const tIsovolContractEnd = tAtrialEnd + systolicFraction * 0.16;
  // Ventricular ejection completes ventricular systole
  const tEjectionEnd = tAtrialEnd + systolicFraction;
  // Isovolumetric relaxation (~17% of ventricular diastole)
  const tIsovolRelaxEnd = tEjectionEnd + diastolicFraction * 0.17;

  return {
    tAtrialEnd,
    tIsovolContractEnd,
    tEjectionEnd,
    tIsovolRelaxEnd,
    systolicFraction,
  };
}

/**
 * Evaluate the deterministic educational Wiggers cardiac cycle at normalized phase `phase in [0, 1)`.
 * Guarantees strict valve exclusivity (`avValveOpen * semilunarValveOpen === 0`) at all phases and BPMs.
 */
export function evaluateCardiacCycle(
  rawPhase: number,
  rawBpm = CARDIAC_DEFAULT_BPM,
): CardiacCycleState {
  const phase = ((rawPhase % 1) + 1) % 1;
  const bpm = Math.max(CARDIAC_MIN_BPM, Math.min(CARDIAC_MAX_BPM, rawBpm));
  const cycleDurationSec = 60 / bpm;
  const b = getCardiacPhaseBoundaries(bpm);

  let phaseId: CardiacPhaseId;
  let avValveOpen = 0;
  let semilunarValveOpen = 0;
  let fillingFlux = 0;
  let ejectionFlux = 0;
  let heartSound: 'S1' | 'S2' | null = null;

  if (phase < b.tAtrialEnd) {
    phaseId = 'atrial_systole';
    const u = phase / b.tAtrialEnd;
    // AV valves open during atrial kick and snap shut smoothly right before tAtrialEnd
    avValveOpen = Math.max(0, 1 - smoothstep(0.76, 1.0, u)) * 0.85;
    semilunarValveOpen = 0;
    fillingFlux = Math.sin(u * Math.PI) * 0.72;
  } else if (phase < b.tIsovolContractEnd) {
    phaseId = 'isovolumetric_contraction';
    // Strict valve exclusivity: all four valves closed during isovolumetric contraction
    avValveOpen = 0;
    semilunarValveOpen = 0;
    const u = (phase - b.tAtrialEnd) / (b.tIsovolContractEnd - b.tAtrialEnd);
    heartSound = u < 0.65 ? 'S1' : null;
  } else if (phase < b.tEjectionEnd) {
    phaseId = 'ventricular_ejection';
    const u = (phase - b.tIsovolContractEnd) / (b.tEjectionEnd - b.tIsovolContractEnd);
    avValveOpen = 0;
    // Rapid opening then smooth dicrotic closure at tEjectionEnd
    semilunarValveOpen =
      smoothstep(0.0, 0.14, u) * (1 - smoothstep(0.84, 1.0, u));
    ejectionFlux = Math.pow(Math.sin(clamp01(u) * Math.PI), 0.75);
  } else if (phase < b.tIsovolRelaxEnd) {
    phaseId = 'isovolumetric_relaxation';
    // Strict valve exclusivity: all four valves closed during isovolumetric relaxation
    avValveOpen = 0;
    semilunarValveOpen = 0;
    const u = (phase - b.tEjectionEnd) / (b.tIsovolRelaxEnd - b.tEjectionEnd);
    heartSound = u < 0.65 ? 'S2' : null;
  } else {
    phaseId = 'passive_filling';
    const u = (phase - b.tIsovolRelaxEnd) / (1 - b.tIsovolRelaxEnd);
    // Rapid early filling opening, settling toward atrial systole
    avValveOpen = smoothstep(0.0, 0.12, u) * (0.95 - 0.12 * u);
    semilunarValveOpen = 0;
    // Rapid early filling wave followed by diastasis (reduced filling)
    fillingFlux =
      smoothstep(0.0, 0.1, u) * (0.85 * Math.exp(-3.4 * u) + 0.18);
  }

  // Smooth periodic atrial contraction peaking during atrial systole
  const atrialContraction =
    phase < b.tAtrialEnd
      ? Math.sin((phase / b.tAtrialEnd) * Math.PI)
      : 0;

  // Smooth periodic ventricular myocardial contraction & apical twist
  let ventricularContraction = 0;
  if (phase >= b.tAtrialEnd && phase < b.tEjectionEnd) {
    const u = (phase - b.tAtrialEnd) / (b.tEjectionEnd - b.tAtrialEnd);
    ventricularContraction = Math.pow(smoothstep(0.0, 0.88, u), 0.9);
  } else if (phase >= b.tEjectionEnd && phase < b.tIsovolRelaxEnd) {
    const u = (phase - b.tEjectionEnd) / (b.tIsovolRelaxEnd - b.tEjectionEnd);
    ventricularContraction = 1 - 0.58 * smoothstep(0.0, 1.0, u);
  } else if (phase >= b.tIsovolRelaxEnd) {
    const u = (phase - b.tIsovolRelaxEnd) / (1 - b.tIsovolRelaxEnd);
    ventricularContraction = 0.42 * (1 - smoothstep(0.0, 0.65, u));
  }
  const ventricularTwistRad = ventricularContraction * 0.105;

  // Qualitative normalized Wiggers waveforms (0..1, educational phase correlation)
  let lvPressureNorm = 0.06;
  if (phase < b.tAtrialEnd) {
    const u = phase / b.tAtrialEnd;
    lvPressureNorm = 0.06 + 0.05 * Math.sin(u * Math.PI);
  } else if (phase < b.tIsovolContractEnd) {
    const u = (phase - b.tAtrialEnd) / (b.tIsovolContractEnd - b.tAtrialEnd);
    lvPressureNorm = 0.08 + 0.56 * smoothstep(0.0, 1.0, u);
  } else if (phase < b.tEjectionEnd) {
    const u = (phase - b.tIsovolContractEnd) / (b.tEjectionEnd - b.tIsovolContractEnd);
    lvPressureNorm = 0.64 + 0.34 * Math.sin(u * Math.PI) + 0.08 * (1 - u);
  } else if (phase < b.tIsovolRelaxEnd) {
    const u = (phase - b.tEjectionEnd) / (b.tIsovolRelaxEnd - b.tEjectionEnd);
    lvPressureNorm = 0.64 * (1 - smoothstep(0.0, 1.0, u)) + 0.04;
  } else {
    const u = (phase - b.tIsovolRelaxEnd) / (1 - b.tIsovolRelaxEnd);
    lvPressureNorm = 0.04 + 0.02 * u;
  }
  lvPressureNorm = clamp01(lvPressureNorm);

  // Qualitative aortic pressure with incisura (dicrotic notch) at tEjectionEnd
  let aorticPressureNorm = 0.62;
  if (phase >= b.tIsovolContractEnd && phase < b.tEjectionEnd) {
    const u = (phase - b.tIsovolContractEnd) / (b.tEjectionEnd - b.tIsovolContractEnd);
    aorticPressureNorm = 0.62 + 0.34 * Math.sin(u * Math.PI);
  } else {
    const sinceEjection =
      phase >= b.tEjectionEnd
        ? (phase - b.tEjectionEnd) / (1 - b.tEjectionEnd + b.tIsovolContractEnd)
        : (1 - b.tEjectionEnd + phase) / (1 - b.tEjectionEnd + b.tIsovolContractEnd);
    const dicroticNotch =
      -0.06 * gaussian(sinceEjection, 0.015, 0.012) +
      0.045 * gaussian(sinceEjection, 0.055, 0.024);
    aorticPressureNorm = 0.74 - 0.14 * sinceEjection + dicroticNotch;
  }
  aorticPressureNorm = clamp01(aorticPressureNorm);

  // Qualitative ventricular volume (high at end-diastole EDV, low at end-systole ESV)
  let lvVolumeNorm = 0.85;
  if (phase < b.tAtrialEnd) {
    const u = phase / b.tAtrialEnd;
    lvVolumeNorm = 0.84 + 0.14 * smoothstep(0.0, 1.0, u);
  } else if (phase < b.tIsovolContractEnd) {
    lvVolumeNorm = 0.98;
  } else if (phase < b.tEjectionEnd) {
    const u = (phase - b.tIsovolContractEnd) / (b.tEjectionEnd - b.tIsovolContractEnd);
    lvVolumeNorm = 0.98 - 0.72 * Math.pow(smoothstep(0.0, 1.0, u), 0.82);
  } else if (phase < b.tIsovolRelaxEnd) {
    lvVolumeNorm = 0.26;
  } else {
    const u = (phase - b.tIsovolRelaxEnd) / (1 - b.tIsovolRelaxEnd);
    lvVolumeNorm = 0.26 + 0.58 * (1 - Math.exp(-3.8 * u)) / (1 - Math.exp(-3.8));
  }
  lvVolumeNorm = clamp01(lvVolumeNorm);

  // Qualitative surface ECG envelope (P wave -> QRS complex -> T wave)
  const pWave = 0.22 * gaussian(phase, b.tAtrialEnd * 0.35, 0.022);
  const qWave = -0.14 * gaussian(phase, b.tAtrialEnd - 0.012, 0.007);
  const rWave = 0.96 * gaussian(phase, b.tAtrialEnd + 0.006, 0.009);
  const sWave = -0.22 * gaussian(phase, b.tAtrialEnd + 0.022, 0.008);
  const tWave = 0.34 * gaussian(phase, b.tEjectionEnd - 0.055, 0.042);
  const ecgNorm = Math.max(-0.25, Math.min(1.0, pWave + qWave + rWave + sWave + tWave));

  const meta = CARDIAC_PHASE_METADATA[phaseId];

  return {
    phase,
    bpm,
    cycleDurationSec,
    systolicFraction: b.systolicFraction,
    phaseId,
    phaseLabel: meta.label,
    phaseShortLabel: meta.shortLabel,
    phaseDescription: meta.description,
    atrialContraction,
    ventricularContraction,
    ventricularTwistRad,
    avValveOpen,
    semilunarValveOpen,
    fillingFlux,
    ejectionFlux,
    heartSound,
    lvPressureNorm,
    aorticPressureNorm,
    lvVolumeNorm,
    ecgNorm,
  };
}
