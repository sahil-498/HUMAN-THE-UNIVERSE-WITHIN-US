import type { AnatomicalStructure, AnatomicalSystemId } from '../data/schema';
import type { ObservatoryMode } from '../store/useLayerStore';

/**
 * Curated Male <-> Female anatomical comparison topics.
 * Scientifically distinguishes differences between reference individuals
 * (Visible Human Female age 59 vs BodyParts3D TARO Male) from population-level
 * sexual dimorphism.
 */
export interface AnatomicalComparisonItem {
  id: string;
  title: string;
  category: 'pelvis' | 'reproductive' | 'mammary' | 'skeletal' | 'organs';
  populationNote: string;
  referenceIndividualNote: string;
  maleTarget: {
    label: string;
    mode: ObservatoryMode;
    bundleId?: string;
    structureId?: string;
  };
  femaleTarget: {
    label: string;
    mode: ObservatoryMode;
    bundleId?: string;
    structureId?: string;
  };
}

export const ANATOMICAL_COMPARISON_TOPICS: readonly AnatomicalComparisonItem[] = [
  {
    id: 'pelvis-morphology',
    title: 'Pelvic Girdle & Pelvic Cavity',
    category: 'pelvis',
    populationNote:
      'At the population level, adult female pelves tend to exhibit a wider subpubic angle (>80°), broader oval pelvic inlet/outlet, and wider interspinous diameter accommodating obstetric passage, though substantial individual overlap exists.',
    referenceIndividualNote:
      'Reference specimens compare the Visible Human Female pelvis (age 59, HuBMAP HRA v1.10) against the male BodyParts3D/Visible Human Male pelvis—individual stature and pelvic tilt differences reflect specific donors as well as sex.',
    maleTarget: {
      label: 'Male Pelvic & Prostate Studio',
      mode: 'deep-organ',
      bundleId: 'hra-prostate-pelvis-male',
    },
    femaleTarget: {
      label: 'Female Pelvic & Reproductive Studio',
      mode: 'deep-organ',
      bundleId: 'hra-pelvis-reproductive-female',
    },
  },
  {
    id: 'reproductive-organs',
    title: 'Internal Reproductive Architecture',
    category: 'reproductive',
    populationNote:
      'Sex-specific reproductive organs develop from divergent embryonic ducts: paramesonephric (Müllerian) ducts form the uterine tubes, uterus, cervix, and upper vagina; mesonephric (Wolffian) ducts and urogenital sinus form the epididymis, ductus deferens, seminal vesicles, and prostate.',
    referenceIndividualNote:
      'Female studio displays verified non-pregnant reproductive anatomy (uterus, cervix, vagina, ovaries, fallopian tubes, and 14 supporting ligaments). Pregnancy-specific placenta & umbilical cord are isolated in a separate reproductive-state studio.',
    maleTarget: {
      label: 'Inspect Male Prostate & Seminal Vesicles',
      mode: 'deep-organ',
      bundleId: 'hra-prostate-pelvis-male',
    },
    femaleTarget: {
      label: 'Inspect Female Uterus, Ovaries & Tubes',
      mode: 'deep-organ',
      bundleId: 'hra-pelvis-reproductive-female',
    },
  },
  {
    id: 'mammary-anatomy',
    title: 'Mammary Gland & Anterior Chest Wall',
    category: 'mammary',
    populationNote:
      'Both sexes share rudimentary embryonic mammary ridges, while post-pubertal endocrine signaling develops branching lobular-alveolar parenchyma, lactiferous ducts/sinuses, and Cooper suspensory ligaments predominantly in female anatomy.',
    referenceIndividualNote:
      'Breast volume, glandular-to-adipose ratio, and contour vary enormously across individuals, age, parity, and hormonal state; the HRA v1.1 mammary studio represents one verified adult reference individual.',
    maleTarget: {
      label: 'Male Anterior Thorax (Full-Body)',
      mode: 'full-body-male',
      structureId: 'FMA7487',
    },
    femaleTarget: {
      label: 'Female Breast & Mammary Studio',
      mode: 'deep-organ',
      bundleId: 'hra-mammary-female',
    },
  },
  {
    id: 'skeletal-reference',
    title: 'Reference Skeletal Frame',
    category: 'skeletal',
    populationNote:
      'Average population differences include stature, bicondylar femoral obliquity (Q-angle), thoracic cage proportions, and cranial/mandibular robusticity—with wide overlap across individuals.',
    referenceIndividualNote:
      'Our male reference skeleton (BodyParts3D TARO, ~1.71 m) and female reference skeleton (Visible Human Female CT + HRA v1.10, ~1.65 m) represent two distinct individuals; individual height or bone thickness differences must not be attributed solely to biological sex.',
    maleTarget: {
      label: 'Male Full-Body Atlas (268 Bones)',
      mode: 'full-body-male',
      structureId: 'FMA16587',
    },
    femaleTarget: {
      label: 'Female Full-Body Atlas (270 Bones)',
      mode: 'full-body-female',
      structureId: 'FMA16587',
    },
  },
  {
    id: 'cardiovascular-organs',
    title: 'Heart & Internal Visceral Organs',
    category: 'organs',
    populationNote:
      'Core cardiac four-chamber topology, valve anatomy, hepatic lobar organization, and renal micro-architecture are conserved across sexes, with physiological scaling tied primarily to body surface area and lean mass.',
    referenceIndividualNote:
      'HUMAN ships genuine Visible Human Male (Living Heart Studio, HRA v1.3) and Visible Human Female (HRA Heart v1.3, Liver/Biliary v1.2, Lungs v1.4, Brain v1.4) reference organs without relabeling male organs as female.',
    maleTarget: {
      label: 'Living Heart Studio (Male HRA)',
      mode: 'deep-organ',
      bundleId: 'hra-heart-male',
    },
    femaleTarget: {
      label: 'Female Reference Heart Studio',
      mode: 'deep-organ',
      bundleId: 'hra-heart-female',
    },
  },
];

/**
 * Resolves an anatomically equivalent structure when switching between
 * `full-body-male` and `full-body-female` reference modes.
 *
 * Scientific Guardrail:
 * - Never maps sex-specific structures (e.g., prostate -> female, uterus -> male).
 * - Matches first by shared structure ID (e.g. skeletal FMA bones present in both sexes),
 *   then by exact ontology ID (`UBERON:*` / `FMA:*`), then by normalized anatomical name + system.
 */
export function findEquivalentStructureForSexMode(
  currentStructure: AnatomicalStructure | undefined,
  targetMode: 'full-body-male' | 'full-body-female',
  allStructures: readonly AnatomicalStructure[],
): { equivalent: AnatomicalStructure | null; reason: string } {
  if (!currentStructure) {
    return { equivalent: null, reason: 'none-selected' };
  }

  const targetSex = targetMode === 'full-body-female' ? 'female' : 'male';
  const hasBindingInTarget = (s: AnatomicalStructure) =>
    s.meshIds.some((m) => m.sex === targetSex || m.sex === 'both');

  // 1. Direct shared concept (e.g. 268 skeletal bones mapped to both male and female skeletons)
  if (hasBindingInTarget(currentStructure)) {
    return { equivalent: currentStructure, reason: 'direct-shared-concept' };
  }

  // 2. Never cross-map strictly sex-specific reproductive/mammary structures!
  const lowerName = currentStructure.commonName.toLowerCase();
  const isSexSpecific =
    currentStructure.system === 'reproductive' ||
    /\b(prostate|prostatic|seminal vesicle|testis|testicle|epididymis|ductus deferens|scrotum|penis|uterus|uterine|cervix|ovary|ovarian|fallopian|vagina|placenta|mammary|areola|nipple)\b/i.test(
      lowerName,
    );
  if (isSexSpecific) {
    return {
      equivalent: null,
      reason: `Sex-specific structure (${currentStructure.commonName}) is not present in the ${targetSex} reference body.`,
    };
  }

  // 3. Match by verified ontology ID (exact FMA or UBERON match in target reference body)
  const oid = currentStructure.ontologyId;
  if (oid && !oid.startsWith('HRA:')) {
    const byOid = allStructures.find(
      (s) => s.id !== currentStructure.id && s.ontologyId === oid && hasBindingInTarget(s),
    );
    if (byOid) {
      return { equivalent: byOid, reason: 'ontology-id-match' };
    }
  }

  // 4. Match by normalized common name + same anatomical system
  const norm = (str: string) =>
    str
      .toLowerCase()
      .replace(/\b(human|male|female|of body)\b/g, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  const targetNorm = norm(currentStructure.commonName);
  if (targetNorm.length >= 3) {
    const byName = allStructures.find(
      (s) =>
        s.id !== currentStructure.id &&
        s.system === currentStructure.system &&
        hasBindingInTarget(s) &&
        norm(s.commonName) === targetNorm,
    );
    if (byName) {
      return { equivalent: byName, reason: 'anatomical-name-match' };
    }
  }

  return {
    equivalent: null,
    reason: `No direct 3D mesh equivalent for ${currentStructure.commonName} is available in the ${targetSex} reference dataset.`,
  };
}

export function getFemaleDefaultVisibleSystems(): Record<AnatomicalSystemId, boolean> {
  return {
    skeletal: true,
    muscular: true,
    nervous: true,
    cardiovascular: true,
    respiratory: true,
    digestive: true,
    urinary: true,
    endocrine: false,
    lymphatic: true,
    immune: true,
    integumentary: false,
    reproductive: true,
    sensory: true,
    tissues: false,
    cells: false,
    organelles: false,
    molecular: false,
  };
}
