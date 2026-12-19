import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useLearnViewport } from '../../learning/viewport';
import {
  physiologyRuntime,
  setModulePhaseImmediate,
  stepModulePhysiologyClock,
} from '../../engine/physiology/PhysiologyClock';
import { resolveActivePhysiologyModule } from '../../engine/physiology/studioLauncher';
import type { HumanLiveModuleId } from '../../engine/physiology/types';
import { useLayerStore } from '../../store/useLayerStore';
import { useMicroStore } from '../../store/useMicroStore';
import { useNarrativeStore } from '../../store/useNarrativeStore';
import { useSimulationStore } from '../../store/useSimulationStore';

export interface CardiacLabelAnchor {
  id: string;
  structureId: string;
  shortLabel: string;
  role: 'chamber' | 'valve';
  worldPos: [number, number, number];
}

/**
 * Verified measured centroids from `hra-heart-male.glb` (HuBMAP HRA v1.3, meters).
 */
export const CARDIAC_LABEL_ANCHORS: CardiacLabelAnchor[] = [
  {
    id: 'lbl-ra',
    structureId: 'HRA_VH_M_right_cardiac_atrium',
    shortLabel: 'Right Atrium',
    role: 'chamber',
    worldPos: [-0.052, 0.016, 0.008],
  },
  {
    id: 'lbl-lv',
    structureId: 'HRA_VH_M_heart_left_ventricle',
    shortLabel: 'Left Ventricle',
    role: 'chamber',
    worldPos: [0.048, -0.022, 0.012],
  },
  {
    id: 'lbl-rv',
    structureId: 'HRA_VH_M_heart_right_ventricle',
    shortLabel: 'Right Ventricle',
    role: 'chamber',
    worldPos: [-0.012, -0.026, 0.048],
  },
  {
    id: 'lbl-mitral',
    structureId: 'HRA_VH_M_mitral_valve',
    shortLabel: 'Mitral Valve',
    role: 'valve',
    worldPos: [0.004, 0.001, -0.026],
  },
  {
    id: 'lbl-tricuspid',
    structureId: 'HRA_VH_M_tricuspid_valve',
    shortLabel: 'Tricuspid Valve',
    role: 'valve',
    worldPos: [-0.024, -0.016, 0.008],
  },
  {
    id: 'lbl-aortic',
    structureId: 'HRA_VH_M_aortic_valve',
    shortLabel: 'Aortic Valve',
    role: 'valve',
    worldPos: [-0.012, 0.023, -0.009],
  },
  {
    id: 'lbl-pulmonary',
    structureId: 'HRA_VH_M_pulmonary_valve',
    shortLabel: 'Pulmonary Valve',
    role: 'valve',
    worldPos: [-0.002, 0.033, 0.005],
  },
];

export const cardiacLabelDomBridge = new Map<string, HTMLButtonElement>();

export interface HumanCardiacTelemetry {
  active: boolean;
  playing: boolean;
  phase: number;
  phaseId: string;
  phaseLabel: string;
  bpm: number;
  playbackSpeed: number;
  avValveOpen: number;
  semilunarValveOpen: number;
  showBloodFlow: boolean;
  showInternalView: boolean;
  showValvesOnly: boolean;
}

export interface HumanPhysiologyTelemetry {
  activeModule: HumanLiveModuleId | null;
  playing: boolean;
  phase: number;
  phaseId: string;
  playbackSpeed: number;
  respiratoryBrpm: number;
  neuralMembraneMv: number;
  elbowAngleDeg: number;
  reproductiveDay: number;
  endocrineGlucoseMgDl: number;
}

declare global {
  interface Window {
    __HUMAN_CARDIAC__?: HumanCardiacTelemetry;
    __HUMAN_PHYSIOLOGY__?: HumanPhysiologyTelemetry;
  }
}

const _projVec = new THREE.Vector3();

/**
 * Unified Zero-GC Physiology Clock Driver:
 * - Steps strictly the single currently active physiology module inside the single R3F canvas loop.
 * - Inactive modules do ZERO background CPU work.
 * - Preserves 100% of Mission 03/04 Living Heart behavior (`__HUMAN_CARDIAC__`, 3D label pin projection,
 *   forward-only physiological time, and `userPausedCardiac` preservation across chapters).
 * - Honors `prefers-reduced-motion` across all 9 living biological systems.
 */
export function PhysiologyDriver() {
  const { camera, size } = useThree();
  const activeMode = useLayerStore((s) => s.activeMode);
  const activeDeepOrganBundleId = useLayerStore((s) => s.activeDeepOrganBundleId);
  const reducedMotion = useLayerStore((s) => s.reducedMotion);
  const activeMicroScene = useMicroStore((s) => s.activeMicroScene);
  const liveStudioActive = useSimulationStore((s) => s.liveStudioActive);
  const selectedModuleId = useSimulationStore((s) => s.activeModuleId);

  const activeModule = resolveActivePhysiologyModule(
    activeMode,
    activeDeepOrganBundleId,
    activeMicroScene,
    liveStudioActive,
    selectedModuleId,
  );

  const isHeartStudio = activeModule === 'cardiac';
  const prevModuleRef = useRef<HumanLiveModuleId | null>(null);

  // Auto-play calmly on entering an active physiology studio (respecting reducedMotion & manual user pause); pause on exit
  useEffect(() => {
    const sim = useSimulationStore.getState();
    const userPaused = useNarrativeStore.getState().userPausedCardiac;
    const prev = prevModuleRef.current;

    if (prev !== activeModule) {
      if (prev) {
        sim.setModulePlaying(prev, false);
      }
      prevModuleRef.current = activeModule;

      if (activeModule) {
        const params = sim.getStepParams();
        const curPhase =
          activeModule === 'cardiac' ? sim.phase : sim.moduleStates[activeModule].phase;
        setModulePhaseImmediate(activeModule, curPhase, params);
        const shouldAutoPlay =
          !useLearnViewport.getState().active && !reducedMotion && !(activeModule === 'cardiac' && userPaused);
        sim.setModulePlaying(activeModule, shouldAutoPlay);
      }
    }
  }, [activeModule, reducedMotion]);

  // Honor reducedMotion toggled mid-session by pausing automatic motion across all modules
  useEffect(() => {
    if (reducedMotion) {
      useSimulationStore.getState().pauseAllModules();
    }
  }, [reducedMotion]);

  useFrame((_, delta) => {
    const sim = useSimulationStore.getState();
    const params = sim.getStepParams();

    if (!activeModule) {
      window.__HUMAN_CARDIAC__ = {
        active: false,
        playing: false,
        phase: physiologyRuntime.phase,
        phaseId: physiologyRuntime.cardiac.phaseId,
        phaseLabel: physiologyRuntime.cardiac.phaseLabel,
        bpm: sim.heartRateBpm,
        playbackSpeed: sim.playbackSpeed,
        avValveOpen: physiologyRuntime.cardiac.avValveOpen,
        semilunarValveOpen: physiologyRuntime.cardiac.semilunarValveOpen,
        showBloodFlow: sim.showBloodFlow,
        showInternalView: sim.showInternalView,
        showValvesOnly: sim.showValvesOnly,
      };
      window.__HUMAN_PHYSIOLOGY__ = {
        activeModule: null,
        playing: false,
        phase: 0,
        phaseId: 'idle',
        playbackSpeed: 1,
        respiratoryBrpm: sim.respiratoryRateBrpm,
        neuralMembraneMv: +physiologyRuntime.neural.membranePotentialMv.toFixed(1),
        elbowAngleDeg: +physiologyRuntime.muscular.elbowAngleDeg.toFixed(1),
        reproductiveDay: +physiologyRuntime.reproductive.cycleDay.toFixed(1),
        endocrineGlucoseMgDl: +physiologyRuntime.endocrine.glucoseMgDl.toFixed(1),
      };
      return;
    }

    const slice =
      activeModule === 'cardiac'
        ? { playing: sim.playing, playbackSpeed: sim.playbackSpeed }
        : sim.moduleStates[activeModule];

    const stepRes = stepModulePhysiologyClock(
      activeModule,
      delta,
      slice.playing,
      slice.playbackSpeed,
      params,
    );

    if (stepRes.phaseChanged) {
      sim.setModuleActivePhaseId(activeModule, stepRes.phaseId);
    }

    // Project 3D cardiac landmark pins directly via DOM transforms (zero React re-renders!)
    if (isHeartStudio && sim.showAnatomyLabels && cardiacLabelDomBridge.size > 0) {
      const w = size.width;
      const h = size.height;
      for (let i = 0; i < CARDIAC_LABEL_ANCHORS.length; i++) {
        const anchor = CARDIAC_LABEL_ANCHORS[i]!;
        const el = cardiacLabelDomBridge.get(anchor.id);
        if (!el) continue;

        _projVec.set(anchor.worldPos[0], anchor.worldPos[1], anchor.worldPos[2]);
        _projVec.project(camera);

        if (_projVec.z < -1 || _projVec.z > 1) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          continue;
        }

        const sx = (_projVec.x * 0.5 + 0.5) * w;
        const sy = (-_projVec.y * 0.5 + 0.5) * h;
        const rightMargin = w >= 1024 ? 190 : 80;
        const clampedX = Math.max(80, Math.min(w - rightMargin, sx));
        const clampedY = Math.max(76, Math.min(h - 140, sy));

        el.style.opacity = '1';
        el.style.pointerEvents = 'auto';
        el.style.transform = `translate3d(${Math.round(clampedX)}px, ${Math.round(clampedY)}px, 0) translate(-50%, -50%)`;
      }
    }

    const c = physiologyRuntime.cardiac;
    window.__HUMAN_CARDIAC__ = {
      active: isHeartStudio,
      playing: isHeartStudio ? sim.playing : false,
      phase: c.phase,
      phaseId: c.phaseId,
      phaseLabel: c.phaseLabel,
      bpm: c.bpm,
      playbackSpeed: sim.playbackSpeed,
      avValveOpen: +c.avValveOpen.toFixed(3),
      semilunarValveOpen: +c.semilunarValveOpen.toFixed(3),
      showBloodFlow: sim.showBloodFlow,
      showInternalView: sim.showInternalView,
      showValvesOnly: sim.showValvesOnly,
    };

    window.__HUMAN_PHYSIOLOGY__ = {
      activeModule,
      playing: slice.playing,
      phase: +stepRes.phase.toFixed(4),
      phaseId: stepRes.phaseId,
      playbackSpeed: slice.playbackSpeed,
      respiratoryBrpm: sim.respiratoryRateBrpm,
      neuralMembraneMv: +physiologyRuntime.neural.membranePotentialMv.toFixed(1),
      elbowAngleDeg: +physiologyRuntime.muscular.elbowAngleDeg.toFixed(1),
      reproductiveDay: +physiologyRuntime.reproductive.cycleDay.toFixed(1),
      endocrineGlucoseMgDl: +physiologyRuntime.endocrine.glucoseMgDl.toFixed(1),
    };
  });

  return null;
}
