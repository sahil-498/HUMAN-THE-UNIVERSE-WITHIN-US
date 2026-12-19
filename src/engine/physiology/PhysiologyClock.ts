import { CARDIAC_DEFAULT_BPM, evaluateCardiacCycle } from './cardiacModel';
import { evaluateCirculationCycle } from './circulationModel';
import { evaluateDigestiveCycle } from './digestiveModel';
import {
  ENDOCRINE_DEFAULT_BOLUS,
  ENDOCRINE_DEFAULT_SENSITIVITY,
  evaluateEndocrineCycle,
} from './endocrineModel';
import { evaluateMuscularCycle, MUSCULAR_DEFAULT_EFFORT } from './muscularModel';
import { evaluateNeuralCycle, NEURAL_DEFAULT_STIMULUS_UA } from './neuralModel';
import { evaluateRenalCycle } from './renalModel';
import { evaluateReproductiveCycle } from './reproductiveModel';
import {
  evaluateRespiratoryCycle,
  RESPIRATORY_DEFAULT_BRPM,
  RESPIRATORY_DEFAULT_DEPTH,
} from './respiratoryModel';
import type {
  CardiacCycleState,
  CardiacPhaseId,
  CirculationCycleState,
  DigestiveCycleState,
  EndocrineCycleState,
  HumanLiveModuleId,
  MuscularCycleState,
  NeuralCycleState,
  RenalCycleState,
  ReproductiveCycleState,
  RespiratoryCycleState,
} from './types';

/**
 * Zero-GC mutable runtime bridge for 60–120 FPS multi-system physiological simulation.
 * Advances strictly the active module inside R3F `useFrame` without triggering per-frame
 * React state updates; pushes playhead positions directly to SVG/DOM elements and notifies
 * React only on discrete physiological phase boundary transitions.
 */
export interface PhysiologyRuntimeBridge {
  /** Legacy cardiac phase alias (preserved 100% for Mission 03/04 compatibility). */
  phase: number;
  cardiac: CardiacCycleState;
  lastEmittedPhaseId: CardiacPhaseId;

  /** Independent per-module normalized phases in [0, 1). */
  phases: Record<HumanLiveModuleId, number>;
  lastEmittedModulePhaseIds: Record<HumanLiveModuleId, string>;

  /** Pre-allocated live module state snapshots. */
  respiratory: RespiratoryCycleState;
  neural: NeuralCycleState;
  muscular: MuscularCycleState;
  circulation: CirculationCycleState;
  digestive: DigestiveCycleState;
  renal: RenalCycleState;
  reproductive: ReproductiveCycleState;
  endocrine: EndocrineCycleState;

  /** Direct-DOM 60Hz indicator bridges (zero React re-renders). */
  wiggersPlayheadEl: SVGLineElement | null;
  wiggersWidth: number;
  chartPlayheadEl: SVGLineElement | null;
  chartWidth: number;
  timelineThumbEl: HTMLDivElement | null;
  phasePctEl: HTMLElement | null;
  modulePhasePctEl: HTMLElement | null;
}

const initialCardiac = evaluateCardiacCycle(0.0, CARDIAC_DEFAULT_BPM);
const initialResp = evaluateRespiratoryCycle(0.0, RESPIRATORY_DEFAULT_BRPM, RESPIRATORY_DEFAULT_DEPTH);
const initialNeural = evaluateNeuralCycle(0.0, NEURAL_DEFAULT_STIMULUS_UA);
const initialMuscular = evaluateMuscularCycle(0.0, MUSCULAR_DEFAULT_EFFORT);
const initialCirc = evaluateCirculationCycle(0.0, CARDIAC_DEFAULT_BPM);
const initialDigestive = evaluateDigestiveCycle(0.0);
const initialRenal = evaluateRenalCycle(0.0);
const initialRepro = evaluateReproductiveCycle(0.0);
const initialEndo = evaluateEndocrineCycle(0.0, ENDOCRINE_DEFAULT_BOLUS, ENDOCRINE_DEFAULT_SENSITIVITY);

export const physiologyRuntime: PhysiologyRuntimeBridge = {
  phase: 0.0,
  cardiac: initialCardiac,
  lastEmittedPhaseId: initialCardiac.phaseId,

  phases: {
    cardiac: 0.0,
    respiratory: 0.0,
    neural: 0.0,
    muscular: 0.0,
    circulation: 0.0,
    digestive: 0.0,
    renal: 0.0,
    reproductive: 0.0,
    endocrine: 0.0,
  },
  lastEmittedModulePhaseIds: {
    cardiac: initialCardiac.phaseId,
    respiratory: initialResp.phaseId,
    neural: initialNeural.phaseId,
    muscular: initialMuscular.phaseId,
    circulation: initialCirc.phaseId,
    digestive: initialDigestive.phaseId,
    renal: initialRenal.phaseId,
    reproductive: initialRepro.phaseId,
    endocrine: initialEndo.phaseId,
  },

  respiratory: initialResp,
  neural: initialNeural,
  muscular: initialMuscular,
  circulation: initialCirc,
  digestive: initialDigestive,
  renal: initialRenal,
  reproductive: initialRepro,
  endocrine: initialEndo,

  wiggersPlayheadEl: null,
  wiggersWidth: 320,
  chartPlayheadEl: null,
  chartWidth: 284,
  timelineThumbEl: null,
  phasePctEl: null,
  modulePhasePctEl: null,
};

export interface PhysiologyStepParams {
  heartRateBpm: number;
  respiratoryRateBrpm: number;
  respiratoryDepth: number;
  neuralStimulusUa: number;
  muscularEffort: number;
  endocrineBolusScale: number;
  endocrineSensitivityScale: number;
}

function syncCardiacDomIndicators(phase: number): void {
  if (physiologyRuntime.wiggersPlayheadEl) {
    const x = (phase * physiologyRuntime.wiggersWidth).toFixed(2);
    physiologyRuntime.wiggersPlayheadEl.setAttribute('x1', x);
    physiologyRuntime.wiggersPlayheadEl.setAttribute('x2', x);
  }
  if (physiologyRuntime.timelineThumbEl) {
    physiologyRuntime.timelineThumbEl.style.left = `${(phase * 100).toFixed(2)}%`;
  }
  if (physiologyRuntime.phasePctEl) {
    physiologyRuntime.phasePctEl.textContent = `${Math.round(phase * 100)}%`;
  }
}

function syncModuleDomIndicators(phase: number): void {
  if (physiologyRuntime.chartPlayheadEl) {
    const x = (phase * physiologyRuntime.chartWidth).toFixed(2);
    physiologyRuntime.chartPlayheadEl.setAttribute('x1', x);
    physiologyRuntime.chartPlayheadEl.setAttribute('x2', x);
  }
  if (physiologyRuntime.modulePhasePctEl) {
    physiologyRuntime.modulePhasePctEl.textContent = `${Math.round(phase * 100)}%`;
  }
}

/** Preserved Mission 03/04 cardiac immediate phase setter. */
export function setPhysiologyPhaseImmediate(phase: number, bpm: number): CardiacCycleState {
  const normalized = ((phase % 1) + 1) % 1;
  physiologyRuntime.phase = normalized;
  physiologyRuntime.phases.cardiac = normalized;
  physiologyRuntime.cardiac = evaluateCardiacCycle(normalized, bpm);
  physiologyRuntime.lastEmittedPhaseId = physiologyRuntime.cardiac.phaseId;
  physiologyRuntime.lastEmittedModulePhaseIds.cardiac = physiologyRuntime.cardiac.phaseId;
  syncCardiacDomIndicators(normalized);
  return physiologyRuntime.cardiac;
}

/** Preserved Mission 03/04 cardiac clock stepper. */
export function stepPhysiologyClock(
  dtSeconds: number,
  playing: boolean,
  playbackSpeed: number,
  bpm: number,
): { state: CardiacCycleState; phaseChanged: boolean } {
  const safeDt = Math.min(Math.max(dtSeconds, 0), 0.05);
  const clampedBpm = Math.max(45, Math.min(150, bpm));

  if (playing && safeDt > 0) {
    const beatsPerSec = clampedBpm / 60;
    const deltaPhase = safeDt * beatsPerSec * Math.max(0.05, playbackSpeed);
    physiologyRuntime.phase = (physiologyRuntime.phase + deltaPhase) % 1;
    physiologyRuntime.phases.cardiac = physiologyRuntime.phase;
  }

  const nextState = evaluateCardiacCycle(physiologyRuntime.phase, clampedBpm);
  physiologyRuntime.cardiac = nextState;
  syncCardiacDomIndicators(physiologyRuntime.phase);

  const phaseChanged = nextState.phaseId !== physiologyRuntime.lastEmittedPhaseId;
  if (phaseChanged) {
    physiologyRuntime.lastEmittedPhaseId = nextState.phaseId;
    physiologyRuntime.lastEmittedModulePhaseIds.cardiac = nextState.phaseId;
  }

  return { state: nextState, phaseChanged };
}

function evaluateModuleIntoRuntime(
  moduleId: HumanLiveModuleId,
  phase: number,
  params: PhysiologyStepParams,
): { phaseId: string; cycleDurationSec: number } {
  switch (moduleId) {
    case 'cardiac': {
      const st = evaluateCardiacCycle(phase, params.heartRateBpm);
      physiologyRuntime.cardiac = st;
      physiologyRuntime.phase = st.phase;
      return { phaseId: st.phaseId, cycleDurationSec: st.cycleDurationSec };
    }
    case 'respiratory': {
      const st = evaluateRespiratoryCycle(
        phase,
        params.respiratoryRateBrpm,
        params.respiratoryDepth,
      );
      physiologyRuntime.respiratory = st;
      return { phaseId: st.phaseId, cycleDurationSec: st.cycleDurationSec };
    }
    case 'neural': {
      const st = evaluateNeuralCycle(phase, params.neuralStimulusUa);
      physiologyRuntime.neural = st;
      return { phaseId: st.phaseId, cycleDurationSec: st.cycleDurationSec };
    }
    case 'muscular': {
      const st = evaluateMuscularCycle(phase, params.muscularEffort);
      physiologyRuntime.muscular = st;
      return { phaseId: st.phaseId, cycleDurationSec: st.cycleDurationSec };
    }
    case 'circulation': {
      const st = evaluateCirculationCycle(phase, params.heartRateBpm);
      physiologyRuntime.circulation = st;
      // Also keep cardiac cycle synchronized so heart overlays beat smoothly in Circulation Studio
      physiologyRuntime.cardiac = evaluateCardiacCycle((phase * 3) % 1, params.heartRateBpm);
      return { phaseId: st.phaseId, cycleDurationSec: st.cycleDurationSec };
    }
    case 'digestive': {
      const st = evaluateDigestiveCycle(phase);
      physiologyRuntime.digestive = st;
      return { phaseId: st.phaseId, cycleDurationSec: st.cycleDurationSec };
    }
    case 'renal': {
      const st = evaluateRenalCycle(phase);
      physiologyRuntime.renal = st;
      return { phaseId: st.phaseId, cycleDurationSec: st.cycleDurationSec };
    }
    case 'reproductive': {
      const st = evaluateReproductiveCycle(phase);
      physiologyRuntime.reproductive = st;
      return { phaseId: st.phaseId, cycleDurationSec: st.cycleDurationSec };
    }
    case 'endocrine': {
      const st = evaluateEndocrineCycle(
        phase,
        params.endocrineBolusScale,
        params.endocrineSensitivityScale,
      );
      physiologyRuntime.endocrine = st;
      return { phaseId: st.phaseId, cycleDurationSec: st.cycleDurationSec };
    }
  }
}

/**
 * Sets a specific physiology module's phase immediately and updates its runtime state and DOM playhead.
 */
export function setModulePhaseImmediate(
  moduleId: HumanLiveModuleId,
  rawPhase: number,
  params: PhysiologyStepParams,
): { phase: number; phaseId: string } {
  const normalized = ((rawPhase % 1) + 1) % 1;
  physiologyRuntime.phases[moduleId] = normalized;
  const { phaseId } = evaluateModuleIntoRuntime(moduleId, normalized, params);
  physiologyRuntime.lastEmittedModulePhaseIds[moduleId] = phaseId;
  if (moduleId === 'cardiac') {
    physiologyRuntime.lastEmittedPhaseId = phaseId as CardiacPhaseId;
    syncCardiacDomIndicators(normalized);
  } else {
    syncModuleDomIndicators(normalized);
  }
  return { phase: normalized, phaseId };
}

/**
 * Advances strictly ONE active physiology module per frame (zero background ticking of inactive modules!).
 */
export function stepModulePhysiologyClock(
  moduleId: HumanLiveModuleId,
  dtSeconds: number,
  playing: boolean,
  playbackSpeed: number,
  params: PhysiologyStepParams,
): { phase: number; phaseId: string; phaseChanged: boolean } {
  if (moduleId === 'cardiac') {
    const res = stepPhysiologyClock(dtSeconds, playing, playbackSpeed, params.heartRateBpm);
    return {
      phase: res.state.phase,
      phaseId: res.state.phaseId,
      phaseChanged: res.phaseChanged,
    };
  }

  const safeDt = Math.min(Math.max(dtSeconds, 0), 0.05);
  let currentPhase = physiologyRuntime.phases[moduleId];
  const initialEval = evaluateModuleIntoRuntime(moduleId, currentPhase, params);

  if (playing && safeDt > 0) {
    const deltaPhase =
      (safeDt / Math.max(0.25, initialEval.cycleDurationSec)) * Math.max(0.05, playbackSpeed);
    currentPhase = (currentPhase + deltaPhase) % 1;
    physiologyRuntime.phases[moduleId] = currentPhase;
  }

  const { phaseId } = evaluateModuleIntoRuntime(moduleId, currentPhase, params);
  syncModuleDomIndicators(currentPhase);

  const phaseChanged = phaseId !== physiologyRuntime.lastEmittedModulePhaseIds[moduleId];
  if (phaseChanged) {
    physiologyRuntime.lastEmittedModulePhaseIds[moduleId] = phaseId;
  }

  return { phase: currentPhase, phaseId, phaseChanged };
}
