import type { DigestiveCycleState, DigestivePhaseId, PhysiologySourceRef } from './types';

export const DIGESTIVE_PHASE_METADATA: Record<
  DigestivePhaseId,
  { id: DigestivePhaseId; label: string; shortLabel: string; description: string }
> = {
  esophageal_swallow: {
    id: 'esophageal_swallow',
    label: 'Swallowing & Esophageal Peristalsis',
    shortLabel: 'Esophagus',
    description:
      'Sequential circular and longitudinal smooth-muscle waves propel the food bolus inferiorly through the esophagus and lower esophageal sphincter into the stomach.',
  },
  gastric_churning: {
    id: 'gastric_churning',
    label: 'Gastric Mixing & Acid Breakdown',
    shortLabel: 'Stomach',
    description:
      'Rhythmic gastric contractions churn food with hydrochloric acid and pepsin into semi-liquid chyme, metered in small aliquots across the pyloric sphincter.',
  },
  duodenal_mixing: {
    id: 'duodenal_mixing',
    label: 'Duodenal Biliary & Pancreatic Secretion',
    shortLabel: 'Duodenum',
    description:
      'Bile salts from the liver and gallbladder emulsify lipids while pancreatic bicarbonate and digestive enzymes neutralize gastric acid and hydrolyze macronutrients.',
  },
  intestinal_absorption: {
    id: 'intestinal_absorption',
    label: 'Small-Intestinal Peristalsis & Absorption',
    shortLabel: 'Small Intestine',
    description:
      'Segmentation and peristalsis sweep chyme across millions of jejunal and ileal villi, transferring glucose and amino acids to capillaries and lipids to central lacteals.',
  },
  colonic_transit: {
    id: 'colonic_transit',
    label: 'Colonic Water Recovery & Transit',
    shortLabel: 'Colon',
    description:
      'Haustral contractions slowly move unabsorbed residue through the ascending, transverse, and descending colon while reclaiming water and electrolytes.',
  },
} as const;

export const DIGESTIVE_SOURCES: PhysiologySourceRef[] = [
  {
    id: 'openstax-ap2e-ch23',
    title: 'Anatomy and Physiology 2e — Chapter 23: The Digestive System',
    authorsOrOrg: 'Betts, J. G. et al. (OpenStax, Rice University)',
    year: '2022',
    url: 'https://openstax.org/books/anatomy-and-physiology-2e/pages/23-1-overview-of-the-digestive-system',
    note: 'Alimentary motility sequence, esophageal peristalsis, biliary-pancreatic duodenal entry, and villus enterocyte/lacteal absorption.',
  },
  {
    id: 'guyton-hall-14e-gi',
    title: 'Guyton and Hall Textbook of Medical Physiology (14th Ed., Ch. 63–66)',
    authorsOrOrg: 'Hall, J. E. & Hall, M. E. (Elsevier)',
    year: '2020',
    note: 'Gastrointestinal propulsive vs mixing motility, biliary emulsification, and small-intestinal absorption mechanisms.',
  },
];

export const DIGESTIVE_ASSUMPTIONS: string[] = [
  'Compresses a multi-hour human digestive transit into an educational timeline so swallowing, gastric mixing, biliary/pancreatic input, and intestinal transit can be observed continuously.',
  'Bolus path follows measured BodyParts3D v4.0 organ centroids (esophagus, stomach, duodenum, jejunum, ileum, ascending/transverse/descending colon, rectum).',
];

export const DIGESTIVE_LIMITATIONS: string[] = [
  'Time-Compressed Educational Representation: Real human GI transit spans ~24–72 hours across distinct postprandial phases; this module is a qualitative spatial-sequence guide.',
  'Simplified Motility & Absorption: Peristaltic wave shading and the optional Intestinal Villus studio are educational representations, not quantitative nutrient-pharmacokinetic or motility diagnostics.',
];

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function evaluateDigestiveCycle(rawPhase: number): DigestiveCycleState {
  const phase = ((rawPhase % 1) + 1) % 1;

  let phaseId: DigestivePhaseId;
  if (phase < 0.16) {
    phaseId = 'esophageal_swallow';
  } else if (phase < 0.34) {
    phaseId = 'gastric_churning';
  } else if (phase < 0.5) {
    phaseId = 'duodenal_mixing';
  } else if (phase < 0.78) {
    phaseId = 'intestinal_absorption';
  } else {
    phaseId = 'colonic_transit';
  }

  const peristalsisWave = 0.5 + 0.5 * Math.sin(phase * Math.PI * 12);
  const biliaryPancreaticFlux =
    phase >= 0.32 && phase <= 0.56
      ? Math.sin(clamp01((phase - 0.32) / 0.24) * Math.PI)
      : 0;
  const villusAbsorption =
    phase >= 0.46 && phase <= 0.82
      ? Math.sin(clamp01((phase - 0.46) / 0.36) * Math.PI)
      : 0.12;

  const meta = DIGESTIVE_PHASE_METADATA[phaseId];

  return {
    phase,
    cycleDurationSec: 12.0,
    phaseId,
    phaseLabel: meta.label,
    phaseShortLabel: meta.shortLabel,
    phaseDescription: meta.description,
    bolusProgress: phase,
    peristalsisWave,
    biliaryPancreaticFlux,
    villusAbsorption,
  };
}
