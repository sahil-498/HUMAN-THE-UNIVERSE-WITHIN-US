import type { MicroSceneId, MoleculeId } from '../microscopic/biologicalScaleRegistry';
import type { ObservatoryMode } from '../../store/useLayerStore';

export type PhysiologyModuleId =
  | 'cardiac'
  | 'respiratory'
  | 'neural'
  | 'muscular'
  | 'circulation'
  | 'digestive'
  | 'renal'
  | 'reproductive'
  | 'endocrine'
  | 'cellular';

/** The 9 core living biological systems exposed in the HUMAN Live interface. */
export type HumanLiveModuleId = Exclude<PhysiologyModuleId, 'cellular'>;

export type PhysiologyModuleStatus = 'active' | 'planned';

export type PhysiologyAccuracyTier =
  | 'quantitative-ode'
  | 'educational-kinematic'
  | 'qualitative-waveform'
  | 'illustrative-cellular'
  | 'planned';

export type PhysiologyReviewStatus =
  | 'literature-grounded-educational'
  | 'published-ode-educational'
  | 'planned';

export interface PhysiologySourceRef {
  id: string;
  title: string;
  authorsOrOrg: string;
  year: string;
  note: string;
  modelId?: string;
  license?: string;
  url?: string;
}

export interface PhysiologyParameterSpec {
  id: string;
  label: string;
  min: number;
  max: number;
  step: number;
  defaultVal: number;
  unit: string;
  educationalNote: string;
}

export interface PhysiologyModuleDefinition {
  id: PhysiologyModuleId;
  name: string;
  shortName: string;
  systemLabel: string;
  accentCssVar: string;
  anatomicalContext: string;
  targetMode: ObservatoryMode;
  targetBundleId: string | null;
  supportedBundleIds: string[];
  relatedMicroScenes: MicroSceneId[];
  relatedMoleculeIds: MoleculeId[];
  supportsSexContexts: ('male' | 'female')[];
  status: PhysiologyModuleStatus;
  accuracyTier: PhysiologyAccuracyTier;
  educationalLabel: string;
  representationBadge: string;
  modelIdentifier: string;
  biologicalContext: string;
  reviewStatus: PhysiologyReviewStatus;
  summary: string;
  assumptions: string[];
  supportedRateRange?: {
    min: number;
    max: number;
    defaultVal: number;
    unit: string;
  };
  parameters: PhysiologyParameterSpec[];
  limitations: string[];
  sources: PhysiologySourceRef[];
}

export interface PhysiologyPhaseSnapshot {
  moduleId: HumanLiveModuleId;
  phase: number;
  cycleDurationSec: number;
  phaseId: string;
  phaseLabel: string;
  phaseShortLabel: string;
  phaseDescription: string;
  primaryMetricLabel: string;
  primaryMetricValue: string;
  secondaryMetricLabel: string;
  secondaryMetricValue: string;
}

// ─── 1. Cardiac Cycle ────────────────────────────────────────────────────────

export type CardiacPhaseId =
  | 'atrial_systole'
  | 'isovolumetric_contraction'
  | 'ventricular_ejection'
  | 'isovolumetric_relaxation'
  | 'passive_filling';

export interface CardiacPhaseMetadata {
  id: CardiacPhaseId;
  label: string;
  shortLabel: string;
  description: string;
  avValveState: 'Open' | 'Closed';
  semilunarValveState: 'Open' | 'Closed';
  heartSound: 'S1' | 'S2' | null;
}

export interface CardiacCycleState {
  phase: number;
  bpm: number;
  cycleDurationSec: number;
  systolicFraction: number;
  phaseId: CardiacPhaseId;
  phaseLabel: string;
  phaseShortLabel: string;
  phaseDescription: string;
  atrialContraction: number;
  ventricularContraction: number;
  ventricularTwistRad: number;
  avValveOpen: number;
  semilunarValveOpen: number;
  fillingFlux: number;
  ejectionFlux: number;
  heartSound: 'S1' | 'S2' | null;
  lvPressureNorm: number;
  aorticPressureNorm: number;
  lvVolumeNorm: number;
  ecgNorm: number;
}

// ─── 2. Respiratory Physiology ───────────────────────────────────────────────

export type RespiratoryPhaseId =
  | 'early_inspiration'
  | 'peak_inspiration'
  | 'passive_expiration'
  | 'end_expiratory_pause';

export interface RespiratoryCycleState {
  phase: number;
  brpm: number;
  depthScale: number;
  cycleDurationSec: number;
  phaseId: RespiratoryPhaseId;
  phaseLabel: string;
  phaseShortLabel: string;
  phaseDescription: string;
  /** Normalized lung inflation [0..1] derived from single-compartment compliance-resistance mechanics. */
  lungExpansion: number;
  /** Diaphragm inferior dome excursion [0..1] (0 = relaxed dome high, 1 = flattened contracted low). */
  diaphragmDescent: number;
  /** Thoracic cage pump-handle & bucket-handle elevation [0..1]. */
  ribElevation: number;
  /** Signed airflow rate [-1..+1]: positive = inhalation into alveoli, negative = exhalation outward. */
  airflowSigned: number;
  /** Qualitative normalized alveolar pressure perturbation [-1..+1] (sub-atmospheric during inhalation). */
  alveolarPressureSigned: number;
  /** Qualitative alveolar gas-exchange drive [0..1] (continuous, peaking near fresh tidal delivery). */
  gasExchangeDrive: number;
}

// ─── 3. Neural Physiology (Hodgkin-Huxley 1952 + Saltatory Conduction) ───────

export type NeuralPhaseId =
  | 'resting_potential'
  | 'subthreshold'
  | 'depolarization'
  | 'action_potential_peak'
  | 'repolarization'
  | 'hyperpolarization'
  | 'synaptic_transmission';

export interface NeuralCycleState {
  phase: number;
  cycleDurationSec: number;
  phaseId: NeuralPhaseId;
  phaseLabel: string;
  phaseShortLabel: string;
  phaseDescription: string;
  /** Hodgkin-Huxley (1952, Loligo squid giant axon) membrane voltage in mV (resting ~-65 mV, peak ~+40 mV). */
  membranePotentialMv: number;
  /** Normalized membrane potential [0..1] for chart & shader emission mapping. */
  voltageNorm: number;
  /** Sodium activation gate m in [0, 1]. */
  gateM: number;
  /** Sodium inactivation gate h in [0, 1]. */
  gateH: number;
  /** Potassium activation gate n in [0, 1]. */
  gateN: number;
  /** Normalized propagation wavefront position along the representative axon [0..1]. */
  axonWavePosition: number;
  /** Synaptic vesicle fusion / neurotransmitter cleft release intensity [0..1]. */
  synapticRelease: number;
  /** Postsynaptic receptor depolarization response [0..1]. */
  postsynapticResponse: number;
}

// ─── 4. Muscular & Joint Physiology ──────────────────────────────────────────

export type MuscularPhaseId =
  | 'resting_extension'
  | 'motor_recruitment'
  | 'concentric_flexion'
  | 'isometric_hold'
  | 'eccentric_relaxation';

export interface MuscularCycleState {
  phase: number;
  cycleDurationSec: number;
  effortLevel: number;
  phaseId: MuscularPhaseId;
  phaseLabel: string;
  phaseShortLabel: string;
  phaseDescription: string;
  /** Normalized elbow flexion [0..1]. */
  flexionNorm: number;
  /** Constrained educational elbow flexion angle in degrees (5 deg to 125 deg). */
  elbowAngleDeg: number;
  /** Agonist (biceps brachii & brachialis) activation [0..1]. */
  agonistActivation: number;
  /** Antagonist (triceps brachii) reciprocal inhibition / control tension [0..1]. */
  antagonistTension: number;
  /** Tendon excursion magnitude [0..1]. */
  tendonPull: number;
  /** Sarcomere shortening factor [0..1] (0 = 2.2 um relaxed, 1 = 1.72 um contracted; A-band constant). */
  sarcomereShortening: number;
  /** Cross-bridge cycling activity [0..1]. */
  crossBridgeActivity: number;
}

// ─── 5. Circulation Physiology ───────────────────────────────────────────────

export type CirculationPhaseId =
  | 'pulmonary_ejection'
  | 'alveolar_oxygenation'
  | 'systemic_ejection'
  | 'capillary_delivery'
  | 'venous_return';

export interface CirculationCycleState {
  phase: number;
  bpm: number;
  cycleDurationSec: number;
  phaseId: CirculationPhaseId;
  phaseLabel: string;
  phaseShortLabel: string;
  phaseDescription: string;
  /** Coupled ventricular ejection pulse [0..1] from shared Wiggers cardiac model. */
  aorticPulseNorm: number;
  /** Pulmonary circuit flow surge [0..1]. */
  pulmonaryFlowNorm: number;
  /** Systemic capillary oxygen transfer indicator [0..1]. */
  capillaryTransferNorm: number;
  /** Traveling arterial pulse wave coordinate [0..1]. */
  pulseWaveProgress: number;
}

// ─── 6. Digestive Physiology ─────────────────────────────────────────────────

export type DigestivePhaseId =
  | 'esophageal_swallow'
  | 'gastric_churning'
  | 'duodenal_mixing'
  | 'intestinal_absorption'
  | 'colonic_transit';

export interface DigestiveCycleState {
  phase: number;
  cycleDurationSec: number;
  phaseId: DigestivePhaseId;
  phaseLabel: string;
  phaseShortLabel: string;
  phaseDescription: string;
  /** Normalized bolus progression along esophagus -> stomach -> small intestine -> colon [0..1]. */
  bolusProgress: number;
  /** Peristaltic contraction wave amplitude [0..1]. */
  peristalsisWave: number;
  /** Hepatic bile & pancreatic enzyme secretion pulse into duodenum [0..1]. */
  biliaryPancreaticFlux: number;
  /** Small-intestinal villus nutrient absorption activity [0..1]. */
  villusAbsorption: number;
}

// ─── 7. Renal Physiology ─────────────────────────────────────────────────────

export type RenalPhaseId =
  | 'renal_arterial_inflow'
  | 'glomerular_filtration'
  | 'tubular_reabsorption'
  | 'tubular_secretion'
  | 'collecting_drainage';

export interface RenalCycleState {
  phase: number;
  cycleDurationSec: number;
  phaseId: RenalPhaseId;
  phaseLabel: string;
  phaseShortLabel: string;
  phaseDescription: string;
  /** Glomerular capillary filtration flux [0..1]. */
  filtrationFlux: number;
  /** Tubular water/solute reabsorption activity [0..1]. */
  reabsorptionActivity: number;
  /** Distal tubular secretion activity [0..1]. */
  secretionActivity: number;
  /** Collecting duct & renal pelvis urinary drainage progress [0..1]. */
  drainageProgress: number;
}

// ─── 8. Female Reproductive Physiology ───────────────────────────────────────

export type ReproductivePhaseId =
  | 'menstrual_phase'
  | 'follicular_phase'
  | 'ovulation'
  | 'luteal_phase';

export interface ReproductiveCycleState {
  phase: number;
  /** Representative day in a 28-day educational reference cycle (1.0 - 28.0). */
  cycleDay: number;
  cycleDurationSec: number;
  phaseId: ReproductivePhaseId;
  phaseLabel: string;
  phaseShortLabel: string;
  phaseDescription: string;
  /** Qualitative normalized hormone envelopes [0..1] grounded in OpenStax Ch. 27 / BIOMD0000000494. */
  fshNorm: number;
  lhNorm: number;
  estradiolNorm: number;
  progesteroneNorm: number;
  /** Representative ovarian follicle maturation radius [0..1]. */
  follicleSizeNorm: number;
  /** Representative corpus luteum prominence [0..1]. */
  corpusLuteumNorm: number;
  /** Representative endometrial lining relative thickness [0..1]. */
  endometriumThicknessNorm: number;
  /** Ovulatory release window intensity [0..1]. */
  ovulationPulse: number;
}

// ─── 9. Endocrine Physiology (Bergman-inspired meal model Glucose-Insulin) ─────────

export type EndocrinePhaseId =
  | 'fasting_baseline'
  | 'postprandial_rise'
  | 'insulin_secretion'
  | 'peripheral_uptake'
  | 'homeostatic_recovery';

export interface EndocrineCycleState {
  phase: number;
  cycleDurationSec: number;
  /** Educational glucose challenge amplitude (normalized bolus scale 0.5..1.5). */
  mealBolusScale: number;
  /** Educational insulin sensitivity scale (0.5..1.5; NOT clinical diagnosis). */
  sensitivityScale: number;
  /** Elapsed educational postprandial minutes [0..240 min]. */
  timeMinutes: number;
  phaseId: EndocrinePhaseId;
  phaseLabel: string;
  phaseShortLabel: string;
  phaseDescription: string;
  /** Meal model plasma glucose G(t) in educational reference mg/dL. */
  glucoseMgDl: number;
  /** Meal model plasma insulin I(t) in educational reference uU/mL. */
  insulinUuMl: number;
  /** Meal model remote insulin action X(t) (normalized). */
  insulinActionNorm: number;
  /** Counter-regulatory glucagon qualitative envelope [0..1]. */
  glucagonNorm: number;
  /** Normalized chart values [0..1]. */
  glucoseNorm: number;
  insulinNorm: number;
  /** Signaling flux from pancreas -> liver -> peripheral muscle receptors [0..1]. */
  signalingFlux: number;
}
