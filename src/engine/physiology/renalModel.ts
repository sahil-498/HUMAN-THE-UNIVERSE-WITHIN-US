import type { PhysiologySourceRef, RenalCycleState, RenalPhaseId } from './types';

export const RENAL_PHASE_METADATA: Record<
  RenalPhaseId,
  { id: RenalPhaseId; label: string; shortLabel: string; description: string }
> = {
  renal_arterial_inflow: {
    id: 'renal_arterial_inflow',
    label: 'Renal Arterial Blood Supply',
    shortLabel: 'Arterial Inflow',
    description:
      'Oxygenated blood enters via the renal hilum, branching through segmental, interlobar, arcuate, and cortical radiate arteries into afferent arterioles supplying cortical nephrons.',
  },
  glomerular_filtration: {
    id: 'glomerular_filtration',
    label: 'Glomerular Filtration',
    shortLabel: 'Filtration',
    description:
      'Within the high-pressure glomerular capillary tuft (bounded by both afferent and efferent arterioles), water and small solutes filter into Bowman’s capsule while cells and large proteins remain in blood.',
  },
  tubular_reabsorption: {
    id: 'tubular_reabsorption',
    label: 'Tubular Reabsorption (PCT & Loop of Henle)',
    shortLabel: 'Reabsorption',
    description:
      'The proximal convoluted tubule and Loop of Henle reclaim the majority of filtered water, glucose, amino acids, and electrolytes back into surrounding peritubular capillaries.',
  },
  tubular_secretion: {
    id: 'tubular_secretion',
    label: 'Distal Tubular Secretion & Regulation',
    shortLabel: 'Secretion',
    description:
      'Peritubular capillaries actively transfer additional hydrogen ions, potassium, and metabolic wastes into the distal convoluted tubule to refine acid-base and electrolyte balance.',
  },
  collecting_drainage: {
    id: 'collecting_drainage',
    label: 'Collecting Duct & Urinary Drainage',
    shortLabel: 'Urine Drainage',
    description:
      'Concentrated filtrate descends medullary collecting ducts through renal papillae into minor and major calyces, the renal pelvis, and onward down the ureter.',
  },
} as const;

export const RENAL_SOURCES: PhysiologySourceRef[] = [
  {
    id: 'openstax-ap2e-ch25',
    title: 'Anatomy and Physiology 2e — Chapter 25: The Urinary System',
    authorsOrOrg: 'Betts, J. G. et al. (OpenStax, Rice University)',
    year: '2022',
    url: 'https://openstax.org/books/anatomy-and-physiology-2e/pages/25-4-microscopic-anatomy-of-the-kidney',
    note: 'Renal vascular architecture (afferent/efferent arterioles), glomerular filtration, tubular reabsorption/secretion, and calyx-pelvis drainage.',
  },
  {
    id: 'hubmap-hra-kidney',
    title: 'HuBMAP Human Reference Atlas (HRA) v1.3 — Bilateral Male & Female 3D Kidneys',
    authorsOrOrg: 'NIH HuBMAP Consortium / Indiana University CNS',
    year: '2024',
    license: 'CC-BY-4.0',
    url: 'https://humanatlas.io/',
    note: 'Verified bilateral renal cortex, columns, pyramids, papillae, and hilum (`hra-kidney-left/right-male/female`).',
  },
];

export const RENAL_ASSUMPTIONS: string[] = [
  'Clearly separates high-pressure vascular pathways (renal artery, afferent/efferent arterioles, peritubular capillaries) from urinary filtrate/drainage pathways (Bowman’s capsule, tubules, papillae, pelvis).',
  'Macro kidney overlays map cortex-to-papilla-to-hilum pathways onto measured bilateral HRA kidney centroids; microscopic nephron geometry is an explicitly labeled educational illustration.',
];

export const RENAL_LIMITATIONS: string[] = [
  'No Clinical Kidney-Function Calculations: This module does NOT compute or display patient glomerular filtration rate (eGFR), Starling filtration pressures, or clinical clearance values.',
  'Illustrative Nephron Geometry: The Nephron & Glomerulus stage is an explicitly labeled educational schematic model.',
];

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function evaluateRenalCycle(rawPhase: number): RenalCycleState {
  const phase = ((rawPhase % 1) + 1) % 1;

  let phaseId: RenalPhaseId;
  if (phase < 0.18) {
    phaseId = 'renal_arterial_inflow';
  } else if (phase < 0.36) {
    phaseId = 'glomerular_filtration';
  } else if (phase < 0.62) {
    phaseId = 'tubular_reabsorption';
  } else if (phase < 0.8) {
    phaseId = 'tubular_secretion';
  } else {
    phaseId = 'collecting_drainage';
  }

  const filtrationFlux =
    phase >= 0.14 && phase <= 0.44
      ? Math.sin(clamp01((phase - 0.14) / 0.3) * Math.PI)
      : 0.18;
  const reabsorptionActivity =
    phase >= 0.32 && phase <= 0.72
      ? Math.sin(clamp01((phase - 0.32) / 0.4) * Math.PI)
      : 0.14;
  const secretionActivity =
    phase >= 0.58 && phase <= 0.86
      ? Math.sin(clamp01((phase - 0.58) / 0.28) * Math.PI)
      : 0.08;
  const drainageProgress = clamp01((phase - 0.18) / 0.82);

  const meta = RENAL_PHASE_METADATA[phaseId];

  return {
    phase,
    cycleDurationSec: 8.5,
    phaseId,
    phaseLabel: meta.label,
    phaseShortLabel: meta.shortLabel,
    phaseDescription: meta.description,
    filtrationFlux,
    reabsorptionActivity,
    secretionActivity,
    drainageProgress,
  };
}
