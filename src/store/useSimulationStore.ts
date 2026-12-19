import { create } from 'zustand';
import {
  CARDIAC_DEFAULT_BPM,
  CARDIAC_MAX_BPM,
  CARDIAC_MIN_BPM,
} from '../engine/physiology/cardiacModel';
import {
  ENDOCRINE_DEFAULT_BOLUS,
  ENDOCRINE_DEFAULT_SENSITIVITY,
} from '../engine/physiology/endocrineModel';
import {
  MUSCULAR_DEFAULT_EFFORT,
  MUSCULAR_MAX_EFFORT,
  MUSCULAR_MIN_EFFORT,
} from '../engine/physiology/muscularModel';
import {
  NEURAL_DEFAULT_STIMULUS_UA,
  NEURAL_MAX_STIMULUS_UA,
  NEURAL_MIN_STIMULUS_UA,
} from '../engine/physiology/neuralModel';
import {
  physiologyRuntime,
  setModulePhaseImmediate,
  setPhysiologyPhaseImmediate,
  type PhysiologyStepParams,
} from '../engine/physiology/PhysiologyClock';
import {
  RESPIRATORY_DEFAULT_BRPM,
  RESPIRATORY_DEFAULT_DEPTH,
  RESPIRATORY_MAX_BRPM,
  RESPIRATORY_MIN_BRPM,
} from '../engine/physiology/respiratoryModel';
import type {
  CardiacPhaseId,
  HumanLiveModuleId,
  PhysiologyModuleId,
} from '../engine/physiology/types';

export interface ModulePlaybackSlice {
  playing: boolean;
  playbackSpeed: number;
  phase: number;
  activePhaseId: string;
}

function createInitialModuleStates(): Record<HumanLiveModuleId, ModulePlaybackSlice> {
  return {
    cardiac: { playing: false, playbackSpeed: 1.0, phase: 0, activePhaseId: 'atrial_systole' },
    respiratory: { playing: false, playbackSpeed: 1.0, phase: 0, activePhaseId: 'early_inspiration' },
    neural: { playing: false, playbackSpeed: 1.0, phase: 0, activePhaseId: 'resting_potential' },
    muscular: { playing: false, playbackSpeed: 1.0, phase: 0, activePhaseId: 'resting_extension' },
    circulation: { playing: false, playbackSpeed: 1.0, phase: 0, activePhaseId: 'pulmonary_ejection' },
    digestive: { playing: false, playbackSpeed: 1.0, phase: 0, activePhaseId: 'esophageal_swallow' },
    renal: { playing: false, playbackSpeed: 1.0, phase: 0, activePhaseId: 'renal_arterial_inflow' },
    reproductive: { playing: false, playbackSpeed: 1.0, phase: 0, activePhaseId: 'menstrual_phase' },
    endocrine: { playing: false, playbackSpeed: 1.0, phase: 0, activePhaseId: 'fasting_baseline' },
  };
}

/**
 * Decoupled multi-system physiological simulation store for HUMAN Live.
 * Preserves 100% of Mission 03/04 cardiac selectors & methods while maintaining
 * independent playback, phase, and visualization state for all 9 living biological systems.
 */
export interface SimulationState {
  activeModuleId: PhysiologyModuleId;
  /** Whether a HUMAN Live physiology studio session is explicitly active in Explorer. */
  liveStudioActive: boolean;

  // Preserved top-level cardiac fields (100% backward compatible!)
  playing: boolean;
  playbackSpeed: number;
  timeScale: number;
  phase: number;
  activePhaseId: CardiacPhaseId;
  heartRateBpm: number;
  respiratoryRateBrpm: number;
  scaleExponentMeters: number;

  // Independent per-module state slices (9 living systems)
  moduleStates: Record<HumanLiveModuleId, ModulePlaybackSlice>;

  // Domain-specific scientific parameters
  respiratoryDepth: number;
  neuralStimulusUa: number;
  muscularEffort: number;
  endocrineBolusScale: number;
  endocrineSensitivityScale: number;

  // Living Heart visualization controls
  showBloodFlow: boolean;
  showValvesOnly: boolean;
  showInternalView: boolean;
  showAnatomyLabels: boolean;
  controlPanelExpanded: boolean;

  // Respiratory visualization controls
  showRespAirflow: boolean;
  showRespDiaphragm: boolean;
  showRespInternal: boolean;

  // Neural visualization controls
  showNeuralPathways: boolean;
  showNeuralMyelin: boolean;

  // Muscular visualization controls
  showMuscularVectors: boolean;

  // Circulation visualization controls
  showCircPulmonary: boolean;
  showCircSystemic: boolean;

  // Digestive visualization controls
  showDigestiveBolus: boolean;
  showBiliarySecretions: boolean;

  // Renal visualization controls
  showRenalVascular: boolean;
  showRenalUrinary: boolean;

  // Reproductive visualization controls
  showReproHormoneOverlay: boolean;

  // Endocrine visualization controls
  showEndocrineArcs: boolean;

  // Actions
  getStepParams: () => PhysiologyStepParams;
  setActiveModuleId: (id: PhysiologyModuleId) => void;
  setLiveStudioActive: (active: boolean) => void;

  // Preserved cardiac actions
  setPlaying: (playing: boolean) => void;
  togglePlaying: () => void;
  setPlaybackSpeed: (speed: number) => void;
  seekPhase: (phase: number) => void;
  restart: () => void;
  setActivePhaseId: (phaseId: CardiacPhaseId) => void;
  setHeartRateBpm: (bpm: number) => void;
  setRespiratoryRateBrpm: (brpm: number) => void;
  setScaleExponentMeters: (exp: number) => void;

  // Generic per-module actions (strict module isolation!)
  setModulePlaying: (id: HumanLiveModuleId, playing: boolean) => void;
  toggleModulePlaying: (id: HumanLiveModuleId) => void;
  setModulePlaybackSpeed: (id: HumanLiveModuleId, speed: number) => void;
  seekModulePhase: (id: HumanLiveModuleId, phase: number) => void;
  restartModule: (id: HumanLiveModuleId) => void;
  setModuleActivePhaseId: (id: HumanLiveModuleId, phaseId: string) => void;
  pauseAllModules: () => void;

  // Scientific parameter setters
  setRespiratoryDepth: (depth: number) => void;
  setNeuralStimulusUa: (ua: number) => void;
  setMuscularEffort: (effort: number) => void;
  setEndocrineBolusScale: (scale: number) => void;
  setEndocrineSensitivityScale: (scale: number) => void;

  // Visualization toggles
  setShowBloodFlow: (visible: boolean) => void;
  setShowValvesOnly: (onlyValves: boolean) => void;
  setShowInternalView: (internal: boolean) => void;
  setShowAnatomyLabels: (show: boolean) => void;
  setControlPanelExpanded: (expanded: boolean) => void;
  resetCardiacVisuals: () => void;

  setShowRespAirflow: (v: boolean) => void;
  setShowRespDiaphragm: (v: boolean) => void;
  setShowRespInternal: (v: boolean) => void;
  setShowNeuralPathways: (v: boolean) => void;
  setShowNeuralMyelin: (v: boolean) => void;
  setShowMuscularVectors: (v: boolean) => void;
  setShowCircPulmonary: (v: boolean) => void;
  setShowCircSystemic: (v: boolean) => void;
  setShowDigestiveBolus: (v: boolean) => void;
  setShowBiliarySecretions: (v: boolean) => void;
  setShowRenalVascular: (v: boolean) => void;
  setShowRenalUrinary: (v: boolean) => void;
  setShowReproHormoneOverlay: (v: boolean) => void;
  setShowEndocrineArcs: (v: boolean) => void;
}

export const useSimulationStore = create<SimulationState>((set, get) => ({
  activeModuleId: 'cardiac',
  liveStudioActive: false,

  playing: false,
  playbackSpeed: 1.0,
  timeScale: 1.0,
  phase: 0.0,
  activePhaseId: 'atrial_systole',
  heartRateBpm: CARDIAC_DEFAULT_BPM,
  respiratoryRateBrpm: RESPIRATORY_DEFAULT_BRPM,
  scaleExponentMeters: 0,

  moduleStates: createInitialModuleStates(),

  respiratoryDepth: RESPIRATORY_DEFAULT_DEPTH,
  neuralStimulusUa: NEURAL_DEFAULT_STIMULUS_UA,
  muscularEffort: MUSCULAR_DEFAULT_EFFORT,
  endocrineBolusScale: ENDOCRINE_DEFAULT_BOLUS,
  endocrineSensitivityScale: ENDOCRINE_DEFAULT_SENSITIVITY,

  showBloodFlow: true,
  showValvesOnly: false,
  showInternalView: false,
  showAnatomyLabels: false,
  controlPanelExpanded: true,

  showRespAirflow: true,
  showRespDiaphragm: true,
  showRespInternal: false,
  showNeuralPathways: true,
  showNeuralMyelin: true,
  showMuscularVectors: true,
  showCircPulmonary: true,
  showCircSystemic: true,
  showDigestiveBolus: true,
  showBiliarySecretions: true,
  showRenalVascular: true,
  showRenalUrinary: true,
  showReproHormoneOverlay: true,
  showEndocrineArcs: true,

  getStepParams: () => {
    const s = get();
    return {
      heartRateBpm: s.heartRateBpm,
      respiratoryRateBrpm: s.respiratoryRateBrpm,
      respiratoryDepth: s.respiratoryDepth,
      neuralStimulusUa: s.neuralStimulusUa,
      muscularEffort: s.muscularEffort,
      endocrineBolusScale: s.endocrineBolusScale,
      endocrineSensitivityScale: s.endocrineSensitivityScale,
    };
  },

  setActiveModuleId: (activeModuleId) => set({ activeModuleId }),
  setLiveStudioActive: (liveStudioActive) => set({ liveStudioActive }),

  // ── Cardiac Legacy & Synchronized Actions ──
  setPlaying: (playing) => {
    const currentPhase = physiologyRuntime.phase;
    const phaseId = physiologyRuntime.cardiac.phaseId;
    set((s) => ({
      playing,
      phase: currentPhase,
      activePhaseId: phaseId,
      moduleStates: {
        ...s.moduleStates,
        cardiac: { ...s.moduleStates.cardiac, playing, phase: currentPhase, activePhaseId: phaseId },
      },
    }));
  },

  togglePlaying: () => {
    get().setPlaying(!get().playing);
  },

  setPlaybackSpeed: (rawSpeed) => {
    const speed = Math.max(0.1, Math.min(2.0, rawSpeed));
    set((s) => ({
      playbackSpeed: speed,
      timeScale: speed,
      moduleStates: {
        ...s.moduleStates,
        cardiac: { ...s.moduleStates.cardiac, playbackSpeed: speed },
      },
    }));
  },

  seekPhase: (rawPhase) => {
    const st = setPhysiologyPhaseImmediate(rawPhase, get().heartRateBpm);
    set((s) => ({
      phase: st.phase,
      activePhaseId: st.phaseId,
      moduleStates: {
        ...s.moduleStates,
        cardiac: { ...s.moduleStates.cardiac, phase: st.phase, activePhaseId: st.phaseId },
      },
    }));
  },

  restart: () => {
    const st = setPhysiologyPhaseImmediate(0, get().heartRateBpm);
    set((s) => ({
      phase: 0,
      activePhaseId: st.phaseId,
      moduleStates: {
        ...s.moduleStates,
        cardiac: { ...s.moduleStates.cardiac, phase: 0, activePhaseId: st.phaseId },
      },
    }));
  },

  setActivePhaseId: (activePhaseId) =>
    set((s) => ({
      activePhaseId,
      moduleStates: {
        ...s.moduleStates,
        cardiac: { ...s.moduleStates.cardiac, activePhaseId },
      },
    })),

  setHeartRateBpm: (rawBpm) => {
    const heartRateBpm = Math.max(CARDIAC_MIN_BPM, Math.min(CARDIAC_MAX_BPM, Math.round(rawBpm)));
    const st = setPhysiologyPhaseImmediate(physiologyRuntime.phase, heartRateBpm);
    set((s) => ({
      heartRateBpm,
      activePhaseId: st.phaseId,
      moduleStates: {
        ...s.moduleStates,
        cardiac: { ...s.moduleStates.cardiac, activePhaseId: st.phaseId },
      },
    }));
  },

  setRespiratoryRateBrpm: (rawBrpm) => {
    const respiratoryRateBrpm = Math.max(
      RESPIRATORY_MIN_BRPM,
      Math.min(RESPIRATORY_MAX_BRPM, Math.round(rawBrpm)),
    );
    const params = { ...get().getStepParams(), respiratoryRateBrpm };
    const res = setModulePhaseImmediate('respiratory', physiologyRuntime.phases.respiratory, params);
    set((s) => ({
      respiratoryRateBrpm,
      moduleStates: {
        ...s.moduleStates,
        respiratory: { ...s.moduleStates.respiratory, activePhaseId: res.phaseId },
      },
    }));
  },

  setScaleExponentMeters: (exp) =>
    set({ scaleExponentMeters: Math.max(-10, Math.min(1, exp)) }),

  // ── Generic Isolated Per-Module Actions ──
  setModulePlaying: (id, playing) => {
    if (id === 'cardiac') {
      get().setPlaying(playing);
      return;
    }
    const phase = physiologyRuntime.phases[id];
    const phaseId = physiologyRuntime.lastEmittedModulePhaseIds[id];
    set((s) => ({
      moduleStates: {
        ...s.moduleStates,
        [id]: { ...s.moduleStates[id], playing, phase, activePhaseId: phaseId },
      },
    }));
  },

  toggleModulePlaying: (id) => {
    if (id === 'cardiac') {
      get().togglePlaying();
      return;
    }
    const cur = get().moduleStates[id].playing;
    get().setModulePlaying(id, !cur);
  },

  setModulePlaybackSpeed: (id, rawSpeed) => {
    if (id === 'cardiac') {
      get().setPlaybackSpeed(rawSpeed);
      return;
    }
    const speed = Math.max(0.1, Math.min(2.0, rawSpeed));
    set((s) => ({
      moduleStates: {
        ...s.moduleStates,
        [id]: { ...s.moduleStates[id], playbackSpeed: speed },
      },
    }));
  },

  seekModulePhase: (id, rawPhase) => {
    if (id === 'cardiac') {
      get().seekPhase(rawPhase);
      return;
    }
    const res = setModulePhaseImmediate(id, rawPhase, get().getStepParams());
    set((s) => ({
      moduleStates: {
        ...s.moduleStates,
        [id]: { ...s.moduleStates[id], phase: res.phase, activePhaseId: res.phaseId },
      },
    }));
  },

  restartModule: (id) => {
    if (id === 'cardiac') {
      get().restart();
      return;
    }
    const res = setModulePhaseImmediate(id, 0, get().getStepParams());
    set((s) => ({
      moduleStates: {
        ...s.moduleStates,
        [id]: { ...s.moduleStates[id], phase: 0, activePhaseId: res.phaseId },
      },
    }));
  },

  setModuleActivePhaseId: (id, phaseId) => {
    if (id === 'cardiac') {
      get().setActivePhaseId(phaseId as CardiacPhaseId);
      return;
    }
    set((s) => ({
      moduleStates: {
        ...s.moduleStates,
        [id]: { ...s.moduleStates[id], activePhaseId: phaseId },
      },
    }));
  },

  pauseAllModules: () =>
    set((s) => {
      const next = { ...s.moduleStates };
      (Object.keys(next) as HumanLiveModuleId[]).forEach((k) => {
        next[k] = { ...next[k], playing: false, phase: physiologyRuntime.phases[k] };
      });
      return { playing: false, phase: physiologyRuntime.phase, moduleStates: next };
    }),

  // ── Parameter Setters ──
  setRespiratoryDepth: (rawDepth) => {
    const respiratoryDepth = Math.max(0.6, Math.min(1.5, rawDepth));
    const params = { ...get().getStepParams(), respiratoryDepth };
    const res = setModulePhaseImmediate('respiratory', physiologyRuntime.phases.respiratory, params);
    set((s) => ({
      respiratoryDepth,
      moduleStates: {
        ...s.moduleStates,
        respiratory: { ...s.moduleStates.respiratory, activePhaseId: res.phaseId },
      },
    }));
  },

  setNeuralStimulusUa: (rawUa) => {
    const neuralStimulusUa = Math.max(
      NEURAL_MIN_STIMULUS_UA,
      Math.min(NEURAL_MAX_STIMULUS_UA, Math.round(rawUa)),
    );
    const params = { ...get().getStepParams(), neuralStimulusUa };
    const res = setModulePhaseImmediate('neural', physiologyRuntime.phases.neural, params);
    set((s) => ({
      neuralStimulusUa,
      moduleStates: {
        ...s.moduleStates,
        neural: { ...s.moduleStates.neural, activePhaseId: res.phaseId },
      },
    }));
  },

  setMuscularEffort: (rawEffort) => {
    const muscularEffort = Math.max(MUSCULAR_MIN_EFFORT, Math.min(MUSCULAR_MAX_EFFORT, rawEffort));
    const params = { ...get().getStepParams(), muscularEffort };
    const res = setModulePhaseImmediate('muscular', physiologyRuntime.phases.muscular, params);
    set((s) => ({
      muscularEffort,
      moduleStates: {
        ...s.moduleStates,
        muscular: { ...s.moduleStates.muscular, activePhaseId: res.phaseId },
      },
    }));
  },

  setEndocrineBolusScale: (rawScale) => {
    const endocrineBolusScale = Math.max(0.5, Math.min(1.5, rawScale));
    const params = { ...get().getStepParams(), endocrineBolusScale };
    const res = setModulePhaseImmediate('endocrine', physiologyRuntime.phases.endocrine, params);
    set((s) => ({
      endocrineBolusScale,
      moduleStates: {
        ...s.moduleStates,
        endocrine: { ...s.moduleStates.endocrine, activePhaseId: res.phaseId },
      },
    }));
  },

  setEndocrineSensitivityScale: (rawScale) => {
    const endocrineSensitivityScale = Math.max(0.5, Math.min(1.5, rawScale));
    const params = { ...get().getStepParams(), endocrineSensitivityScale };
    const res = setModulePhaseImmediate('endocrine', physiologyRuntime.phases.endocrine, params);
    set((s) => ({
      endocrineSensitivityScale,
      moduleStates: {
        ...s.moduleStates,
        endocrine: { ...s.moduleStates.endocrine, activePhaseId: res.phaseId },
      },
    }));
  },

  // ── Visualization Toggles ──
  setShowBloodFlow: (showBloodFlow) => set({ showBloodFlow }),

  setShowValvesOnly: (showValvesOnly) =>
    set((s) => ({
      showValvesOnly,
      showInternalView: showValvesOnly ? false : s.showInternalView,
    })),

  setShowInternalView: (showInternalView) =>
    set((s) => ({
      showInternalView,
      showValvesOnly: showInternalView ? false : s.showValvesOnly,
    })),

  setShowAnatomyLabels: (showAnatomyLabels) => set({ showAnatomyLabels }),
  setControlPanelExpanded: (controlPanelExpanded) => set({ controlPanelExpanded }),

  resetCardiacVisuals: () =>
    set({
      showBloodFlow: true,
      showValvesOnly: false,
      showInternalView: false,
      showAnatomyLabels: false,
    }),

  setShowRespAirflow: (showRespAirflow) => set({ showRespAirflow }),
  setShowRespDiaphragm: (showRespDiaphragm) => set({ showRespDiaphragm }),
  setShowRespInternal: (showRespInternal) => set({ showRespInternal }),
  setShowNeuralPathways: (showNeuralPathways) => set({ showNeuralPathways }),
  setShowNeuralMyelin: (showNeuralMyelin) => set({ showNeuralMyelin }),
  setShowMuscularVectors: (showMuscularVectors) => set({ showMuscularVectors }),
  setShowCircPulmonary: (showCircPulmonary) => set({ showCircPulmonary }),
  setShowCircSystemic: (showCircSystemic) => set({ showCircSystemic }),
  setShowDigestiveBolus: (showDigestiveBolus) => set({ showDigestiveBolus }),
  setShowBiliarySecretions: (showBiliarySecretions) => set({ showBiliarySecretions }),
  setShowRenalVascular: (showRenalVascular) => set({ showRenalVascular }),
  setShowRenalUrinary: (showRenalUrinary) => set({ showRenalUrinary }),
  setShowReproHormoneOverlay: (showReproHormoneOverlay) => set({ showReproHormoneOverlay }),
  setShowEndocrineArcs: (showEndocrineArcs) => set({ showEndocrineArcs }),
}));
