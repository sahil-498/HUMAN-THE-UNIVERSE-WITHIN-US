import type {
  AnatomicalStructure,
  AnatomicalSystemId,
  AssetProvenanceClassification,
  RelationshipCategory,
} from '../../data/schema';
import type { ObservatoryMode } from '../../store/useLayerStore';

export const SYSTEM_DISPLAY_LABELS: Record<AnatomicalSystemId, string> = {
  skeletal: 'Skeletal',
  muscular: 'Muscular',
  nervous: 'Nervous',
  cardiovascular: 'Cardiovascular',
  respiratory: 'Respiratory',
  digestive: 'Digestive',
  urinary: 'Urinary',
  endocrine: 'Endocrine',
  lymphatic: 'Lymphatic',
  immune: 'Immune',
  integumentary: 'Integumentary',
  reproductive: 'Reproductive',
  sensory: 'Sensory',
  tissues: 'Tissues',
  cells: 'Cells',
  organelles: 'Organelles',
  molecular: 'Molecular',
};

export const SYSTEM_ACCENT_VAR: Record<AnatomicalSystemId, string> = {
  skeletal: 'var(--sys-skeletal)',
  muscular: 'var(--sys-muscular)',
  nervous: 'var(--sys-nervous)',
  cardiovascular: 'var(--sys-cardiovascular)',
  respiratory: 'var(--sys-respiratory)',
  digestive: 'var(--sys-digestive)',
  urinary: 'var(--sys-urinary)',
  endocrine: 'var(--sys-endocrine)',
  lymphatic: 'var(--sys-lymphatic)',
  immune: 'var(--sys-immune)',
  integumentary: 'var(--sys-integumentary)',
  reproductive: 'var(--sys-reproductive)',
  sensory: 'var(--sys-sensory)',
  tissues: 'var(--sys-tissues)',
  cells: 'var(--sys-cells)',
  organelles: 'var(--sys-organelles)',
  molecular: 'var(--sys-molecular)',
};

/**
 * Canonical 12-system clinical display order for the left-side Anatomy Navigator.
 * Lymphatic & Immune share a macro bundle while also exposing Deep Lymph Node Studio.
 */
export const MACRO_NAVIGATOR_SYSTEM_ORDER: readonly AnatomicalSystemId[] = [
  'skeletal',
  'muscular',
  'nervous',
  'cardiovascular',
  'respiratory',
  'digestive',
  'urinary',
  'endocrine',
  'lymphatic',
  'reproductive',
  'integumentary',
  'sensory',
] as const;

export const SYSTEM_TO_DEEP_ORGAN_BUNDLE: Partial<Record<AnatomicalSystemId, string>> = {
  cardiovascular: 'hra-heart-male',
  nervous: 'hra-brain-male',
  respiratory: 'hra-lung-male',
  digestive: 'hra-liver-biliary-female',
  urinary: 'hra-kidney-left-male',
  sensory: 'hra-eye-left-male',
  lymphatic: 'hra-lymph-node-male',
  immune: 'hra-lymph-node-male',
  reproductive: 'hra-pelvis-reproductive-female',
};

export function getDeepOrganBundleForSystem(
  system: AnatomicalSystemId,
  mode: ObservatoryMode,
): string | undefined {
  if (mode === 'full-body-female') {
    if (system === 'reproductive') return 'hra-pelvis-reproductive-female';
    if (system === 'cardiovascular') return 'hra-heart-female';
    if (system === 'digestive') return 'hra-liver-biliary-female';
    if (system === 'sensory') return 'hra-eye-left-female';
    if (system === 'urinary') return 'hra-kidney-left-female';
  }
  if (mode === 'full-body-male') {
    if (system === 'reproductive') return 'hra-prostate-pelvis-male';
    if (system === 'skeletal') return 'bp3d-dental-arch-male';
  }
  return SYSTEM_TO_DEEP_ORGAN_BUNDLE[system];
}

export const PROVENANCE_CLASS_LABELS: Record<AssetProvenanceClassification, string> = {
  'female-reference': 'Female Reference Anatomy',
  'male-reference': 'Male Reference Anatomy',
  'shared-reference': 'Shared Reference Geometry',
  'adapted-geometry': 'Adapted Anatomical Geometry',
  'composite-reference': 'Composite Reference Anatomy',
  'educational-illustration': 'Source-Backed Educational Illustration',
};

export const RELATION_CATEGORY_LABELS: Record<RelationshipCategory, string> = {
  'part-of': 'Part of',
  contains: 'Contains',
  'adjacent-to': 'Adjacent to',
  'articulates-with': 'Articulates with',
  'supplied-by': 'Supplied by',
  'drained-by': 'Drained by',
  'innervated-by': 'Innervated by',
  'attaches-to': 'Attaches to',
  'connected-to': 'Connected to',
  'composed-of': 'Composed of',
  'bilateral-counterpart': 'Bilateral counterpart',
};

export function formatCoverageTierLabel(
  tier: 'comprehensive-3d' | 'partial-3d-with-deep-organ' | 'foundational-3d' | 'ontology-only-missing-3d',
): string {
  switch (tier) {
    case 'comprehensive-3d':
      return 'Full 3D';
    case 'partial-3d-with-deep-organ':
      return '3D + Deep Organ';
    case 'foundational-3d':
      return 'Foundational 3D';
    case 'ontology-only-missing-3d':
      return 'Ontology Only';
  }
}

/**
 * Determines CVD-safe non-color physiological vascular oxygenation badge
 * (honoring WCAG 1.4.1 Use of Color + clinical pulmonary vessel rule).
 */
export function getVascularOxygenationBadge(
  structure: AnatomicalStructure,
): { label: string; colorVar: string } | null {
  const bundleId = structure.meshIds[0]?.bundleId ?? '';
  const lower = structure.commonName.toLowerCase();
  const synLower = structure.synonyms.join(' ').toLowerCase();

  // Fetal placental circuit (umbilical arteries carry deoxygenated blood; umbilical vein carries oxygenated blood)
  if (lower.includes('umbilical artery') || synLower.includes('umbilical_artery')) {
    return { label: 'Deoxygenated Fetal Arterial (Umbilical)', colorVar: 'var(--sys-venous)' };
  }
  if (lower.includes('umbilical vein') || synLower.includes('umbilical_vein')) {
    return { label: 'Oxygenated Placental Venous (Umbilical)', colorVar: 'var(--sys-cardiovascular)' };
  }

  if (structure.system !== 'cardiovascular') return null;

  if (
    bundleId === 'atlas-cardiovascular-arteries' ||
    (bundleId === 'atlas-cardiovascular-vessels-female' &&
      (lower.includes('artery') || lower.includes('aorta') || lower.includes('arterial')))
  ) {
    const isPulmArtery =
      lower.includes('pulmonary') || synLower.includes('pulmonary arterial');
    return isPulmArtery
      ? { label: 'Deoxygenated Arterial (Pulmonary)', colorVar: 'var(--sys-venous)' }
      : { label: 'Oxygenated Arterial (Systemic)', colorVar: 'var(--sys-cardiovascular)' };
  }

  if (
    bundleId === 'atlas-cardiovascular-veins' ||
    (bundleId === 'atlas-cardiovascular-vessels-female' &&
      (lower.includes('vein') || lower.includes('vena') || lower.includes('venous')))
  ) {
    const isPulmVein =
      lower.includes('pulmonary vein') || synLower.includes('pulmonary vein');
    return isPulmVein
      ? { label: 'Oxygenated Venous (Pulmonary)', colorVar: 'var(--sys-cardiovascular)' }
      : { label: 'Deoxygenated Venous (Systemic/Portal)', colorVar: 'var(--sys-venous)' };
  }

  return null;
}

export function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${Math.round(bytes / 1024)} KB`;
}
