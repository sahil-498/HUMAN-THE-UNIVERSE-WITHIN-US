import { CARDIAC_DEFAULT_BPM, CARDIAC_MAX_BPM, CARDIAC_MIN_BPM, evaluateCardiacCycle } from './cardiacModel';
import type { CirculationCycleState, CirculationPhaseId, PhysiologySourceRef } from './types';

export const CIRCULATION_PHASE_METADATA: Record<
  CirculationPhaseId,
  { id: CirculationPhaseId; label: string; shortLabel: string; description: string }
> = {
  pulmonary_ejection: {
    id: 'pulmonary_ejection',
    label: 'Pulmonary Trunk Ejection (Deoxygenated)',
    shortLabel: 'Pulmonary Outflow',
    description:
      'The right ventricle pumps deoxygenated blood through the pulmonary valve into the pulmonary arteries toward both lungs (arteries carrying venous-oxygenated blood).',
  },
  alveolar_oxygenation: {
    id: 'alveolar_oxygenation',
    label: 'Pulmonary Capillary Gas Exchange',
    shortLabel: 'Lung Oxygenation',
    description:
      'Across pulmonary capillaries, CO2 diffuses into alveoli while O2 binds cooperatively to iron-heme pockets inside erythrocyte hemoglobin (PDB: 2DN1); oxygenated blood returns via pulmonary veins.',
  },
  systemic_ejection: {
    id: 'systemic_ejection',
    label: 'Aortic Systemic Ejection (Oxygenated)',
    shortLabel: 'Aortic Surge',
    description:
      'The left ventricle ejects oxygenated blood through the aortic valve into the elastic ascending aorta, launching an arterial pressure pulse wave across systemic branches.',
  },
  capillary_delivery: {
    id: 'capillary_delivery',
    label: 'Systemic Capillary O2 Delivery',
    shortLabel: 'Capillary Exchange',
    description:
      'Flow velocity slows dramatically in ~7 µm systemic capillaries so red blood cells release O2 to metabolizing organs and absorb CO2.',
  },
  venous_return: {
    id: 'venous_return',
    label: 'Systemic Venous Return',
    shortLabel: 'Venous Return',
    description:
      'Deoxygenated blood returns through superior and inferior venae cavae into the right atrium to complete the dual closed-loop circuit.',
  },
} as const;

export const CIRCULATION_SOURCES: PhysiologySourceRef[] = [
  {
    id: 'openstax-ap2e-ch19-20',
    title: 'Anatomy and Physiology 2e — Chapters 19–20: Cardiovascular System & Blood Vessels',
    authorsOrOrg: 'Betts, J. G. et al. (OpenStax, Rice University)',
    year: '2022',
    url: 'https://openstax.org/books/anatomy-and-physiology-2e/pages/20-5-circulatory-pathways',
    note: 'Dual pulmonary and systemic closed-loop circulation, heart-lung oxygenation inversion, and Windkessel arterial elasticity.',
  },
  {
    id: 'guyton-hall-14e-circ',
    title: 'Guyton and Hall Textbook of Medical Physiology (14th Ed., Ch. 14–15)',
    authorsOrOrg: 'Hall, J. E. & Hall, M. E. (Elsevier)',
    year: '2020',
    note: 'Pulmonary vs systemic pressure domains, pulse-wave transmission, and microvascular capillary exchange principles.',
  },
  {
    id: 'rcsb-pdb-2dn1-circ',
    title: 'RCSB PDB 2DN1 — 1.25 Å Human Oxyhemoglobin Tetramer',
    authorsOrOrg: 'Park, S. Y. et al. (2006) / RCSB PDB',
    year: '2006',
    modelId: 'PDB:2DN1',
    license: 'CC0-1.0',
    url: 'https://www.rcsb.org/structure/2DN1',
    note: 'Direct molecular destination for erythrocyte hemoglobin oxygen transport.',
  },
];

export const CIRCULATION_ASSUMPTIONS: string[] = [
  'Synchronized directly with the shared Wiggers cardiac cycle timing (45–150 BPM) so systolic ejection drives arterial surge.',
  'Strictly enforces pulmonary oxygenation convention: pulmonary arteries carry deoxygenated blood and pulmonary veins carry oxygenated blood.',
  'Pathway arcs represent verified textbook anatomical circuit relationships rather than inferred mesh-proximity vessel connectivity or computational fluid dynamics.',
];

export const CIRCULATION_LIMITATIONS: string[] = [
  'Schematic Circulatory Pathways: Animated loops illustrate verified pulmonary and systemic circulation routes, NOT a patient-specific 3D CFD or complete microvascular network simulation.',
  'No Inferred Vessel Connectivity: Flow ribbons only connect verified major anatomical landmarks (heart chambers, aortic arch, pulmonary hila, venae cavae, peripheral capillary exchange zones).',
  'Educational Oxygenation Palette: Blue (deoxygenated) and crimson (oxygenated) hues follow anatomical education standards with luminance contrast for color-vision accessibility.',
];

export function evaluateCirculationCycle(
  rawPhase: number,
  rawBpm = CARDIAC_DEFAULT_BPM,
): CirculationCycleState {
  const phase = ((rawPhase % 1) + 1) % 1;
  const bpm = Math.max(CARDIAC_MIN_BPM, Math.min(CARDIAC_MAX_BPM, rawBpm));
  const cardiac = evaluateCardiacCycle(phase, bpm);

  let phaseId: CirculationPhaseId;
  if (phase < 0.2) {
    phaseId = 'pulmonary_ejection';
  } else if (phase < 0.4) {
    phaseId = 'alveolar_oxygenation';
  } else if (phase < 0.62) {
    phaseId = 'systemic_ejection';
  } else if (phase < 0.82) {
    phaseId = 'capillary_delivery';
  } else {
    phaseId = 'venous_return';
  }

  const meta = CIRCULATION_PHASE_METADATA[phaseId];

  return {
    phase,
    bpm,
    cycleDurationSec: (60 / bpm) * 3.0, // Spans 3 heartbeats so visitors can visually follow pulmonary + systemic loop progression
    phaseId,
    phaseLabel: meta.label,
    phaseShortLabel: meta.shortLabel,
    phaseDescription: meta.description,
    aorticPulseNorm: cardiac.aorticPressureNorm,
    pulmonaryFlowNorm: Math.min(1, 0.25 + 0.75 * cardiac.ejectionFlux),
    capillaryTransferNorm: 0.45 + 0.55 * Math.sin(phase * Math.PI * 2) * 0.5 + 0.25,
    pulseWaveProgress: phase,
  };
}
