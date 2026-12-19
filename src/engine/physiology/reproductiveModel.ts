import type {
  PhysiologySourceRef,
  ReproductiveCycleState,
  ReproductivePhaseId,
} from './types';

/**
 * Representative 28-Day Ovarian & Menstrual Cycle Educational Model:
 * Grounded in OpenStax Anatomy & Physiology 2e Ch. 27 and
 * Röblitz et al. (2013) BioModels BIOMD0000000494 qualitative hormonal dynamics.
 *
 * Strictly linked to non-pregnant Female Reference Anatomy (`hra-pelvis-reproductive-female`,
 * `hra-uterus-female`), keeping pregnancy-context `hra-placenta-female` completely isolated.
 */
export const REPRODUCTIVE_PHASE_METADATA: Record<
  ReproductivePhaseId,
  { id: ReproductivePhaseId; label: string; shortLabel: string; description: string }
> = {
  menstrual_phase: {
    id: 'menstrual_phase',
    label: 'Menstrual Phase (Rep. Days 1–5)',
    shortLabel: 'Menstrual',
    description:
      'Following decline of progesterone and estradiol from the prior cycle, the functional layer (stratum functionalis) of the uterine endometrium sheds while early FSH recruits a new cohort of ovarian follicles.',
  },
  follicular_phase: {
    id: 'follicular_phase',
    label: 'Follicular & Proliferative Phase (Rep. Days 6–13)',
    shortLabel: 'Follicular',
    description:
      'A dominant ovarian follicle matures and secretes rising estradiol, stimulating proliferation and vascular thickening of the uterine endometrium.',
  },
  ovulation: {
    id: 'ovulation',
    label: 'Ovulation & LH Surge (Rep. Day 14)',
    shortLabel: 'Ovulation',
    description:
      'Sustained high estradiol switches hypothalamic-pituitary feedback to trigger an acute LH surge, causing the mature follicle to rupture and release an oocyte toward the uterine tube fimbriae.',
  },
  luteal_phase: {
    id: 'luteal_phase',
    label: 'Luteal & Secretory Phase (Rep. Days 15–28)',
    shortLabel: 'Luteal',
    description:
      'The ruptured follicle transforms into the corpus luteum, secreting progesterone and estradiol that stabilize a secretory endometrium; without implantation, the corpus luteum regresses late in the cycle.',
  },
} as const;

export const REPRODUCTIVE_SOURCES: PhysiologySourceRef[] = [
  {
    id: 'openstax-ap2e-ch27',
    title: 'Anatomy and Physiology 2e — Chapter 27: The Reproductive System',
    authorsOrOrg: 'Betts, J. G. et al. (OpenStax, Rice University)',
    year: '2022',
    url: 'https://openstax.org/books/anatomy-and-physiology-2e/pages/27-2-anatomy-and-physiology-of-the-ovarian-reproductive-system',
    note: 'Coordinated ovarian follicular/luteal development, hypothalamic-pituitary FSH/LH regulation, and endometrial proliferation/secretion phases.',
  },
  {
    id: 'roblitz-2013-biomd494',
    title: 'A mathematical model of the human menstrual cycle for the administration of GnRH analogues',
    authorsOrOrg: 'Röblitz, S. et al. (Journal of Theoretical Biology 321:8–27)',
    year: '2013',
    modelId: 'BioModels:BIOMD0000000494',
    url: 'https://www.ebi.ac.uk/biomodels/BIOMD0000000494',
    note: 'Background on GnRH analogue administration. This view uses illustrative curves without drug intervention or a fitted hormonal model.',
  },
  {
    id: 'hubmap-hra-female-pelvis',
    title: 'HuBMAP Human Reference Atlas (HRA) v1.10 — Non-Pregnant Female Pelvic & Reproductive Anatomy',
    authorsOrOrg: 'NIH HuBMAP Consortium / Indiana University CNS',
    year: '2024',
    license: 'CC-BY-4.0',
    url: 'https://humanatlas.io/',
    note: 'Verified non-pregnant uterus, bilateral ovaries, uterine tubes, and pelvic ligaments (`hra-pelvis-reproductive-female.glb`).',
  },
];

export const REPRODUCTIVE_ASSUMPTIONS: string[] = [
  'Uses a canonical textbook 28-day representative cycle with ovulation centered near Day 14 purely to illustrate hormonal and anatomical coordination.',
  'Normal human menstrual cycle length varies widely across healthy individuals (commonly 21–35 days, with follicular phase duration varying more than the luteal phase).',
  'Strictly paired with non-pregnant female reference anatomy; pregnancy-specific structures (`hra-placenta-female`) remain isolated in their own separate studio.',
];

export const REPRODUCTIVE_LIMITATIONS: string[] = [
  'Normal Biological Variation: A 28-day cycle is an educational textbook average; real individual cycles vary significantly in total length, ovulation day, and hormone amplitude.',
  'Not for Fertility, Contraception, or Medical Advice: This visualization does NOT provide personal fertility windows, ovulation prediction, pregnancy diagnosis, or individualized medical guidance.',
  'Qualitative Normalized Envelopes: FSH, LH, estradiol, and progesterone curves are normalized relative profiles [0..1] rather than clinical serum assay units (IU/L, pg/mL, ng/mL).',
];

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function gaussian(x: number, mu: number, sigma: number): number {
  const d = (x - mu) / sigma;
  return Math.exp(-0.5 * d * d);
}

export function evaluateReproductiveCycle(rawPhase: number): ReproductiveCycleState {
  const phase = ((rawPhase % 1) + 1) % 1;
  // Representative textbook Day 1.0 -> 28.0
  const cycleDay = 1 + phase * 27;

  let phaseId: ReproductivePhaseId;
  if (cycleDay < 6.0) {
    phaseId = 'menstrual_phase';
  } else if (cycleDay < 13.0) {
    phaseId = 'follicular_phase';
  } else if (cycleDay <= 15.2) {
    phaseId = 'ovulation';
  } else {
    phaseId = 'luteal_phase';
  }

  // Qualitative normalized hormone profiles aligned to OpenStax Ch. 27 / BIOMD0000000494
  const fshNorm = clamp01(
    0.18 +
      0.28 * gaussian(cycleDay, 5.5, 3.2) +
      0.56 * gaussian(cycleDay, 13.9, 0.95) -
      0.08 * gaussian(cycleDay, 21.5, 3.5),
  );

  const lhNorm = clamp01(0.12 + 0.88 * gaussian(cycleDay, 13.8, 0.85));

  const estradiolNorm = clamp01(
    0.12 +
      0.84 * gaussian(cycleDay, 12.6, 2.15) +
      0.42 * gaussian(cycleDay, 21.5, 3.2),
  );

  const progesteroneNorm = clamp01(
    0.06 + 0.9 * gaussian(cycleDay, 21.2, 3.35) * (cycleDay > 13.5 ? 1 : 0.12),
  );

  // Ovarian follicle matures Days 1 -> 14, then collapses as corpus luteum develops Days 15 -> 26
  const follicleSizeNorm =
    cycleDay <= 14.3
      ? clamp01(0.15 + 0.85 * Math.pow((cycleDay - 1) / 13.3, 1.35))
      : clamp01(0.2 * Math.exp(-(cycleDay - 14.3) * 0.6));

  const corpusLuteumNorm =
    cycleDay >= 14.2
      ? clamp01(0.95 * gaussian(cycleDay, 20.5, 3.6))
      : 0;

  const ovulationPulse = clamp01(gaussian(cycleDay, 14.1, 0.72));

  // Endometrial thickness: sheds Days 1-5, proliferates Days 6-14, secretory plateau Days 15-26, declines 26-28
  let endometriumThicknessNorm = 0.2;
  if (cycleDay <= 5.5) {
    endometriumThicknessNorm = 0.62 - 0.44 * ((cycleDay - 1) / 4.5);
  } else if (cycleDay <= 14.5) {
    endometriumThicknessNorm = 0.18 + 0.54 * ((cycleDay - 5.5) / 9.0);
  } else if (cycleDay <= 25.5) {
    endometriumThicknessNorm = 0.72 + 0.24 * Math.sin(((cycleDay - 14.5) / 11.0) * Math.PI * 0.65);
  } else {
    endometriumThicknessNorm = 0.9 - 0.28 * ((cycleDay - 25.5) / 2.5);
  }
  endometriumThicknessNorm = clamp01(endometriumThicknessNorm);

  const meta = REPRODUCTIVE_PHASE_METADATA[phaseId];

  return {
    phase,
    cycleDay,
    cycleDurationSec: 14.0, // Representative 28-day overview (0.5 sec per day at 1x)
    phaseId,
    phaseLabel: meta.label,
    phaseShortLabel: meta.shortLabel,
    phaseDescription: meta.description,
    fshNorm,
    lhNorm,
    estradiolNorm,
    progesteroneNorm,
    follicleSizeNorm,
    corpusLuteumNorm,
    endometriumThicknessNorm,
    ovulationPulse,
  };
}
