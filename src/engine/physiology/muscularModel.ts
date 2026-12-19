import type { MuscularCycleState, MuscularPhaseId, PhysiologySourceRef } from './types';

export const MUSCULAR_MIN_EFFORT = 0.3;
export const MUSCULAR_MAX_EFFORT = 1.0;
export const MUSCULAR_DEFAULT_EFFORT = 0.85;

/**
 * Elbow Joint & Skeletal Muscle Contraction Educational Model:
 * Grounded in OpenStax Anatomy & Physiology 2e Ch. 10–11 and
 * Huxley (1957) sliding-filament cross-bridge theory.
 *
 * Anchored to verified BodyParts3D v4.0 Male Reference attachments:
 * - Hinge joint: Left humeroulnar / humeroradial axis (`FMA23131`, `FMA23468`, `FMA23465`)
 * - Agonists (elbow flexors): Left biceps brachii short/long heads (`FMA37685`, `FMA37687`),
 *   Left brachialis (`FMA37669`), Left brachioradialis (`FMA38487`)
 * - Antagonist (elbow extensor): Left triceps brachii medial/lateral/long heads
 *   (`FMA37696`, `FMA37698`, `FMA37700`)
 */
export const MUSCULAR_PHASE_METADATA: Record<
  MuscularPhaseId,
  { id: MuscularPhaseId; label: string; shortLabel: string; description: string }
> = {
  resting_extension: {
    id: 'resting_extension',
    label: 'Resting Extension',
    shortLabel: 'Extended',
    description:
      'Elbow rests near anatomical extension (~8°); biceps brachii and brachialis remain relaxed while sarcomere actin and myosin filaments show baseline overlap.',
  },
  motor_recruitment: {
    id: 'motor_recruitment',
    label: 'Excitation-Contraction Coupling',
    shortLabel: 'Recruitment',
    description:
      'Alpha motor neurons release acetylcholine at the neuromuscular junction; sarcoplasmic Ca2+ binds troponin, uncovering actin binding sites for myosin cross-bridges.',
  },
  concentric_flexion: {
    id: 'concentric_flexion',
    label: 'Concentric Agonist Flexion',
    shortLabel: 'Flexion',
    description:
      'Biceps brachii and brachialis shorten and bulge radially, pulling the radial tuberosity and ulna to flex the elbow while triceps brachii relaxes via reciprocal inhibition.',
  },
  isometric_hold: {
    id: 'isometric_hold',
    label: 'Peak Flexion Hold',
    shortLabel: 'Peak Hold',
    description:
      'Active cross-bridge cycling sustains elbow flexion near peak angle; inside each sarcomere, I-bands and the H-zone narrow while the myosin A-band length remains constant.',
  },
  eccentric_relaxation: {
    id: 'eccentric_relaxation',
    label: 'Controlled Extension & Relaxation',
    shortLabel: 'Extension',
    description:
      'SERCA pumps sequester Ca2+ back into the sarcoplasmic reticulum; agonist tension declines and controlled antagonist guidance returns the forearm toward extension.',
  },
} as const;

export const MUSCULAR_SOURCES: PhysiologySourceRef[] = [
  {
    id: 'openstax-ap2e-ch10-11',
    title: 'Anatomy and Physiology 2e — Chapters 10–11: Muscle Tissue & Muscular System',
    authorsOrOrg: 'Betts, J. G. et al. (OpenStax, Rice University)',
    year: '2022',
    url: 'https://openstax.org/books/anatomy-and-physiology-2e/pages/10-3-muscle-fiber-contraction-and-relaxation',
    note: 'Sliding-filament theory, excitation-contraction coupling, agonist-antagonist reciprocal pairing at the elbow joint.',
  },
  {
    id: 'huxley-1957',
    title: 'Muscle structure and theories of contraction',
    authorsOrOrg: 'Huxley, A. F. (Progress in Biophysics and Biophysical Chemistry 7:255–318)',
    year: '1957',
    note: 'Classical sliding-filament cross-bridge mechanism preserving constant myosin A-band length during sarcomere shortening.',
  },
  {
    id: 'bp3d-elbow-musculature',
    title: 'BodyParts3D v4.0 — Male Reference Skeletal & Muscular Geometry',
    authorsOrOrg: 'DBCLS (Database Center for Life Science)',
    year: '2013',
    license: 'CC-BY-4.0',
    note: 'Verified humerus, ulna, radius, biceps brachii, brachialis, brachioradialis, and triceps brachii 3D meshes (`atlas-muscular`, `atlas-skeletal`).',
  },
];

export const MUSCULAR_ASSUMPTIONS: string[] = [
  'Elbow flexion is constrained to a healthy educational range of 8°–118° around the measured left humeroulnar hinge axis.',
  'Agonist (biceps/brachialis) radial bulging is paired with reciprocal antagonist (triceps) lengthening so volume appears qualitatively conserved.',
  'Sarcomere visualization preserves invariant myosin A-band length while Z-discs draw closer and the H-zone narrows.',
];

export const MUSCULAR_LIMITATIONS: string[] = [
  'Not Biomechanical Force/Injury Simulation: Educational animations do NOT predict muscle torque, joint loading, tendon strain, athletic strength, or injury risk.',
  'Male Reference Provenance: Verified elbow flexor/extensor 3D meshes come from the BodyParts3D Male Reference Atlas; female somatic upper-limb musculature is not fabricated to fill upstream open-data gaps.',
  'Rigid-Transform Approximation: Whole-muscle shortening and bulging are represented via pivot-compensated affine transforms rather than finite-element soft-tissue deformation.',
];

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(1e-6, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export function evaluateMuscularCycle(
  rawPhase: number,
  rawEffort = MUSCULAR_DEFAULT_EFFORT,
): MuscularCycleState {
  const phase = ((rawPhase % 1) + 1) % 1;
  const effortLevel = Math.max(MUSCULAR_MIN_EFFORT, Math.min(MUSCULAR_MAX_EFFORT, rawEffort));

  // Smooth concentric flexion -> hold -> controlled eccentric return
  let flexionShape = 0;
  let agonistActivation = 0.05;
  let antagonistTension = 0.12;
  let phaseId: MuscularPhaseId;

  if (phase < 0.14) {
    phaseId = 'resting_extension';
    flexionShape = 0;
    agonistActivation = 0.05 + 0.05 * smoothstep(0.06, 0.14, phase);
    antagonistTension = 0.14;
  } else if (phase < 0.24) {
    phaseId = 'motor_recruitment';
    const u = (phase - 0.14) / 0.1;
    flexionShape = 0.08 * smoothstep(0, 1, u);
    agonistActivation = 0.1 + 0.65 * smoothstep(0, 1, u);
    antagonistTension = 0.14 * (1 - 0.55 * u);
  } else if (phase < 0.52) {
    phaseId = 'concentric_flexion';
    const u = (phase - 0.24) / 0.28;
    flexionShape = 0.08 + 0.92 * smoothstep(0, 1, u);
    agonistActivation = 0.75 + 0.25 * Math.sin(u * Math.PI);
    antagonistTension = 0.06;
  } else if (phase < 0.68) {
    phaseId = 'isometric_hold';
    flexionShape = 1.0;
    agonistActivation = 0.86;
    antagonistTension = 0.08;
  } else {
    phaseId = 'eccentric_relaxation';
    const u = (phase - 0.68) / 0.32;
    flexionShape = 1.0 - smoothstep(0, 1, u);
    agonistActivation = 0.78 * (1 - smoothstep(0, 0.92, u)) + 0.05;
    antagonistTension = 0.08 + 0.24 * Math.sin(u * Math.PI);
  }

  const flexionNorm = clamp01(flexionShape * effortLevel);
  const elbowAngleDeg = 8 + flexionNorm * 110; // Constrained 8 deg -> 118 deg educational range
  const tendonPull = clamp01(flexionNorm * 0.9 + agonistActivation * 0.1 * effortLevel);
  const sarcomereShortening = flexionNorm;
  const crossBridgeActivity = clamp01(agonistActivation * effortLevel);

  const meta = MUSCULAR_PHASE_METADATA[phaseId];

  return {
    phase,
    cycleDurationSec: 4.5,
    effortLevel,
    phaseId,
    phaseLabel: meta.label,
    phaseShortLabel: meta.shortLabel,
    phaseDescription: meta.description,
    flexionNorm,
    elbowAngleDeg,
    agonistActivation: clamp01(agonistActivation * effortLevel),
    antagonistTension: clamp01(antagonistTension),
    tendonPull,
    sarcomereShortening,
    crossBridgeActivity,
  };
}
