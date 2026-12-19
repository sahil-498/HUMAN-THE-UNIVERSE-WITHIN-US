import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import {
  computeLookQuaternion,
  evaluateTimeline,
  smootherstep,
} from '../../engine/cinematic/timelineEvaluator';
import { scrollRuntime } from '../../engine/cinematic/scrollRuntime';
import { updateSectionPlane } from '../../engine/clipping';
import {
  MICRO_SCENE_ENVELOPES,
  MOLECULAR_SCENE_ENVELOPES,
} from '../../engine/microscopic/microGeometry';
import { activeWorldSectionPlane } from '../../engine/pickableRegistry';
import { computeScaleBar } from '../../engine/scaleBar';
import { resolveActivePhysiologyModule } from '../../engine/physiology/studioLauncher';
import { useAtlasDataStore } from '../../store/useAtlasDataStore';
import { useCameraStore, type CameraPresetView } from '../../store/useCameraStore';
import { useLayerStore } from '../../store/useLayerStore';
import { useMicroStore } from '../../store/useMicroStore';
import { useNarrativeStore } from '../../store/useNarrativeStore';
import { useObservatoryStore } from '../../store/useObservatoryStore';
import { useSelectionStore } from '../../store/useSelectionStore';
import { useSimulationStore } from '../../store/useSimulationStore';
import { useLearnViewport } from '../../learning/viewport';

// Module-scoped scratch registers for zero-allocation 60-120Hz frame loop
const _goalPos = new THREE.Vector3(0.18, 0.94, 2.68);
const _goalTarget = new THREE.Vector3(0, 0.89, 0);
const _tmpDir = new THREE.Vector3();
const _invQuat = new THREE.Quaternion();
const _axisVec = new THREE.Vector3();
const _heroBaseOffset = new THREE.Vector3();
const _railEye = new THREE.Vector3();
const _railTarget = new THREE.Vector3();
const _railUp = new THREE.Vector3(0, 1, 0);
const _railQuat = new THREE.Quaternion();
const _railOffset = new THREE.Vector3();

type RelativePose = { eye: [number, number, number]; target: [number, number, number] };
export const comparisonCamera: {
  capture: (() => RelativePose | null) | null;
  pending: RelativePose | null;
} = { capture: null, pending: null };

const COMPASS_AXES: readonly {
  id: 'A' | 'P' | 'L' | 'R' | 'S' | 'I';
  vec: readonly [number, number, number];
}[] = [
  { id: 'A', vec: [0, 0, 1] },
  { id: 'P', vec: [0, 0, -1] },
  { id: 'L', vec: [1, 0, 0] },
  { id: 'R', vec: [-1, 0, 0] },
  { id: 'S', vec: [0, 1, 0] },
  { id: 'I', vec: [0, -1, 0] },
];

export const scaleBarDomBridge: {
  barElement: HTMLDivElement | null;
  labelElement: HTMLSpanElement | null;
  lastDist: number;
} = {
  barElement: null,
  labelElement: null,
  lastDist: -1,
};

export interface CompassNodeRefs {
  group: SVGGElement | null;
  line: SVGLineElement | null;
}

export const compassDomBridge: {
  nodes: Record<'A' | 'P' | 'L' | 'R' | 'S' | 'I', CompassNodeRefs>;
  lastQx: number;
  lastQy: number;
  lastQz: number;
  lastQw: number;
} = {
  nodes: {
    A: { group: null, line: null },
    P: { group: null, line: null },
    L: { group: null, line: null },
    R: { group: null, line: null },
    S: { group: null, line: null },
    I: { group: null, line: null },
  },
  lastQx: 99,
  lastQy: 99,
  lastQz: 99,
  lastQw: 99,
};

interface ActiveSceneEnvelope {
  boundsMin: [number, number, number];
  boundsMax: [number, number, number];
  center: [number, number, number];
  radius: number;
  unitMeters: number;
}

function computeActiveModeEnvelope(): ActiveSceneEnvelope {
  const { activeMode, activeDeepOrganBundleId } = useLayerStore.getState();

  if (activeMode === 'micro') {
    const sceneId = useMicroStore.getState().activeMicroScene;
    return MICRO_SCENE_ENVELOPES[sceneId];
  }

  if (activeMode === 'molecular') {
    const molId = useMicroStore.getState().activeMoleculeId;
    return MOLECULAR_SCENE_ENVELOPES[molId];
  }

  const manifest = useAtlasDataStore.getState().manifest;

  if (!manifest) {
    return {
      boundsMin: [-0.35, 0.0, -0.22],
      boundsMax: [0.35, 1.75, 0.22],
      center: [0, 0.88, 0],
      radius: 0.92,
      unitMeters: 1.0,
    };
  }

  const matching = manifest.bundles.filter((b) =>
    activeMode === 'deep-organ'
      ? b.bundleId === activeDeepOrganBundleId
      : b.mode === activeMode,
  );

  if (matching.length === 0) {
    return {
      boundsMin: [-0.35, 0.0, -0.22],
      boundsMax: [0.35, 1.75, 0.22],
      center: [0, 0.88, 0],
      radius: 0.92,
      unitMeters: 1.0,
    };
  }

  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (const b of matching) {
    minX = Math.min(minX, b.boundsMin[0]);
    minY = Math.min(minY, b.boundsMin[1]);
    minZ = Math.min(minZ, b.boundsMin[2]);
    maxX = Math.max(maxX, b.boundsMax[0]);
    maxY = Math.max(maxY, b.boundsMax[1]);
    maxZ = Math.max(maxZ, b.boundsMax[2]);
  }

  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  const radius = Math.max(0.02, Math.hypot(maxX - minX, maxY - minY, maxZ - minZ) * 0.5);

  return {
    boundsMin: [minX, minY, minZ],
    boundsMax: [maxX, maxY, maxZ],
    center: [cx, cy, cz],
    radius,
    unitMeters: matching[0]?.unitMeters ?? 1.0,
  };
}

function computeCameraDistanceForRadius(radius: number, fovDeg: number, padding = 1.24): number {
  const fovRad = (fovDeg * Math.PI) / 180;
  return (radius * padding) / Math.sin(fovRad * 0.5);
}

/**
 * Decoupled Camera Director:
 * - Optical `camera.setViewOffset` asymmetric framing for Hero composition, desktop rails,
 *   and mobile snap-point bottom sheets without shifting world coordinates.
 * - Restrained atmospheric Hero gallery micro-breath (auto-disabled under reducedMotion or user drag).
 * - Zero-allocation 60Hz metric scale reticle and 3D-synced SVG Orientation Compass bridges.
 */
export function CameraDirector({ holdingSpecimen }: { holdingSpecimen: boolean }) {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const { camera, size } = useThree();
  const isTransitioningRef = useRef(false);
  const heroUserInteractedRef = useRef(false);
  const viewOffsetRef = useRef({ x: 0, y: 0, appliedX: 0, appliedY: 0, w: 0, h: 0 });
  const heroElapsedRef = useRef(0);
  const lastRailChapterKeyRef = useRef('');
  const settledFocusRef = useRef<number | undefined>(undefined);

  const activeMode = useLayerStore((s) => s.activeMode);
  const activeDeepOrganBundleId = useLayerStore((s) => s.activeDeepOrganBundleId);
  const activeMicroScene = useMicroStore((s) => s.activeMicroScene);
  const activeMoleculeId = useMicroStore((s) => s.activeMoleculeId);
  const clipping = useLayerStore((s) => s.clipping);
  const reducedMotion = useLayerStore((s) => s.reducedMotion);

  const experienceView = useObservatoryStore((s) => s.experienceView);
  const narrativeMode = useNarrativeStore((s) => s.narrativeMode);
  const focusRequest = useCameraStore((s) => s.focusRequest);
  const presetRequest = useCameraStore((s) => s.presetRequest);
  const manifestReady = useAtlasDataStore((s) => s.status === 'ready');

  const applyPresetPose = (preset: CameraPresetView, instant: boolean) => {
    const env = computeActiveModeEnvelope();
    const persp = camera as THREE.PerspectiveCamera;
    const fov = persp.fov || 34;
    const isHero = useObservatoryStore.getState().experienceView === 'hero';
    const isMobilePortrait = size.width < 1024;
    const learning = useLearnViewport.getState();
    // Slightly closer sculptural framing on desktop Hero; generous portrait breathing room on narrow mobile viewports
    const padding =
      learning.active && learning.catalogue
        ? isMobilePortrait ? 2.56 : 1.56
        : isHero && activeMode === 'full-body-male'
        ? isMobilePortrait
          ? 1.24
          : 1.08
        : isMobilePortrait && activeMode === 'micro'
          ? 1.72
          : isMobilePortrait && activeMode === 'deep-organ'
            ? 1.52
            : isMobilePortrait && learning.active
              ? 2.10
              : 1.18;
    const dist = computeCameraDistanceForRadius(env.radius, fov, padding);

    persp.near = Math.max(1e-5, env.radius * 0.004);
    persp.far = env.radius * 25;
    persp.updateProjectionMatrix();

    _goalTarget.set(env.center[0], env.center[1], env.center[2]);

    switch (preset) {
      case 'posterior':
        _goalPos.set(env.center[0], env.center[1], env.center[2] - dist);
        break;
      case 'left':
        // +X is Patient's Anatomical Left
        _goalPos.set(env.center[0] + dist, env.center[1], env.center[2]);
        break;
      case 'right':
        // -X is Patient's Anatomical Right
        _goalPos.set(env.center[0] - dist, env.center[1], env.center[2]);
        break;
      case 'superior':
        _goalPos.set(env.center[0], env.center[1] + dist, env.center[2] + dist * 0.08);
        break;
      case 'anterior':
      case 'reset':
      default:
        // Subtle 7-degree museum three-quarter angle on hero for sculptural depth
        if (isHero && preset === 'reset') {
          _goalPos.set(
            env.center[0] + dist * 0.12,
            env.center[1] + env.radius * 0.06,
            env.center[2] + dist * 0.99,
          );
        } else {
          _goalPos.set(env.center[0], env.center[1] + env.radius * 0.04, env.center[2] + dist);
        }
        break;
    }

    _heroBaseOffset.copy(_goalPos).sub(_goalTarget);

    if (instant || reducedMotion) {
      camera.position.copy(_goalPos);
      if (controlsRef.current) {
        controlsRef.current.target.copy(_goalTarget);
        controlsRef.current.minDistance = env.radius * 0.06;
        controlsRef.current.maxDistance = Math.max(env.radius * 6.5, dist);
        controlsRef.current.update();
      }
      isTransitioningRef.current = false;
      useCameraStore.getState().setOwnershipMode('free-orbit');
    } else {
      if (controlsRef.current) {
        controlsRef.current.minDistance = env.radius * 0.06;
        controlsRef.current.maxDistance = Math.max(env.radius * 6.5, dist);
      }
      isTransitioningRef.current = true;
    }
    scaleBarDomBridge.lastDist = -1;
  };

  // Reframe cleanly whenever mode, deep organ, micro scene, or molecule switches in ATLAS mode (never override NARRATIVE_RAIL!)
  useEffect(() => {
    if (!manifestReady || holdingSpecimen) return;
    if (useObservatoryStore.getState().experienceView !== 'explorer') return;
    heroUserInteractedRef.current = false;
    applyPresetPose('reset', true);
    const pose = comparisonCamera.pending;
    comparisonCamera.pending = null;
    const controls = controlsRef.current;
    if (pose && controls) {
      const { center, radius } = computeActiveModeEnvelope();
      camera.position.set(
        center[0] + pose.eye[0] * radius,
        center[1] + pose.eye[1] * radius,
        center[2] + pose.eye[2] * radius,
      );
      controls.target.set(
        center[0] + pose.target[0] * radius,
        center[1] + pose.target[1] * radius,
        center[2] + pose.target[2] * radius,
      );
      controls.update();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manifestReady, activeMode, activeDeepOrganBundleId, activeMicroScene, activeMoleculeId, holdingSpecimen]);

  useEffect(() => {
    comparisonCamera.capture = () => {
      const controls = controlsRef.current;
      if (!controls) return null;
      const { center, radius } = computeActiveModeEnvelope();
      return {
        eye: [(camera.position.x - center[0]) / radius, (camera.position.y - center[1]) / radius,
          (camera.position.z - center[2]) / radius],
        target: [(controls.target.x - center[0]) / radius, (controls.target.y - center[1]) / radius,
          (controls.target.z - center[2]) / radius],
      };
    };
    return () => { comparisonCamera.capture = null; };
  }, [camera]);

  // Smooth optical camera glide when entering Explorer from Journey
  useEffect(() => {
    if (!manifestReady) return;
    heroUserInteractedRef.current = false;
    if (experienceView === 'explorer' && !useCameraStore.getState().focusRequest) {
      applyPresetPose('reset', false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [experienceView]);

  // Keep shared world section plane synchronized with active envelope & slider
  useEffect(() => {
    const env = computeActiveModeEnvelope();
    updateSectionPlane(activeWorldSectionPlane, clipping, env.boundsMin, env.boundsMax);
  }, [clipping, activeMode, activeDeepOrganBundleId, manifestReady]);

  // Handle explicit orientation preset / reset button clicks
  useEffect(() => {
    if (!presetRequest) return;
    heroUserInteractedRef.current = true;
    applyPresetPose(presetRequest.preset, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presetRequest]);

  // Handle focus-to-structure bounding sphere requests
  useEffect(() => {
    if (!focusRequest || holdingSpecimen || settledFocusRef.current === focusRequest.seq) return;
    settledFocusRef.current = focusRequest.seq;
    heroUserInteractedRef.current = true;
    const persp = camera as THREE.PerspectiveCamera;
    const fov = persp.fov || 34;
    const compactLab = size.width < 1024 && useLearnViewport.getState().active;
    const simulation = useSimulationStore.getState();
    const elbow = simulation.liveStudioActive && simulation.activeModuleId === 'muscular'
      && activeMode === 'full-body-male' && !useSelectionStore.getState().selectedStructureId;
    const dist = computeCameraDistanceForRadius(focusRequest.radius, fov,
      compactLab ? 2.25 : elbow && size.width >= 1024 ? 1.38 : 1.85);

    _goalTarget.set(focusRequest.center[0], focusRequest.center[1], focusRequest.center[2]);

    _tmpDir.copy(camera.position).sub(_goalTarget);
    // An oblique view makes anterior flexion visible without foreshortening the forearm.
    if (elbow) _tmpDir.set(0.92, 0.08, 0.56);
    if (_tmpDir.lengthSq() < 1e-6) {
      _tmpDir.set(0.25, 0.15, 1.0);
    }
    _tmpDir.normalize();
    _goalPos.copy(_goalTarget).addScaledVector(_tmpDir, dist);

    if (reducedMotion) {
      camera.position.copy(_goalPos);
      if (controlsRef.current) {
        controlsRef.current.target.copy(_goalTarget);
        controlsRef.current.update();
      }
      isTransitioningRef.current = false;
      useCameraStore.getState().setOwnershipMode('free-orbit');
    } else {
      isTransitioningRef.current = true;
    }
  }, [focusRequest, camera, reducedMotion, holdingSpecimen]);

  useFrame((_, delta) => {
    if (holdingSpecimen) return;
    const dt = Math.min(delta, 0.05);
    const controls = controlsRef.current;
    const ui = useObservatoryStore.getState();
    const nar = useNarrativeStore.getState();
    const isReduced = useLayerStore.getState().reducedMotion;
    const isMobile = size.width < 1024;
    const persp = camera as THREE.PerspectiveCamera;

    // 1. Optical Principal-Point Offset (keeps specimen centered inside unobstructed canvas!)
    let targetOffsetX = 0;
    let targetOffsetY = 0;

    const learning = useLearnViewport.getState();
    if (learning.active) {
      if (isMobile) targetOffsetY = size.height * (learning.catalogue ? 0.225 : 0.21);
      else {
        targetOffsetX = -Math.min(size.width * 0.18, 212);
        if (learning.catalogue) targetOffsetY = size.height * 0.10;
      }
    } else if (ui.experienceView === 'hero') {
      if (nar.narrativeMode === 'FREE_INSPECT') {
        if (!isMobile) {
          targetOffsetX = ui.rightInspectorOpen ? 155 : 0;
        } else if (ui.mobileSheet !== 'none') {
          targetOffsetY = ui.mobileSheetDetent === 'half' ? size.height * 0.21 : size.height * 0.08;
        }
      } else if (!isMobile) {
        // Shift anatomy cleanly onto the right golden third opposite the left editorial narrative column
        targetOffsetX = size.width >= 1400 ? -size.width * 0.165 : -size.width * 0.145;
      } else {
        // On mobile portrait journey, lift specimen cleanly into upper canvas below top chapter strip
        targetOffsetY = size.height * (nar.narrativeMode === 'HERO' ? 0.145 : 0.16);
      }
    } else if (!isMobile) {
      if (!ui.focusMode) {
        const layerSt = useLayerStore.getState();
        const simSt = useSimulationStore.getState();
        const microSt = useMicroStore.getState();
        const activePhys = resolveActivePhysiologyModule(
          layerSt.activeMode,
          layerSt.activeDeepOrganBundleId,
          microSt.activeMicroScene,
          simSt.liveStudioActive,
          simSt.activeModuleId,
        );
        const physiologyRailOpen =
          Boolean(activePhys) &&
          simSt.controlPanelExpanded &&
          !ui.leftDockOpen &&
          !ui.chapterDrawerOpen;
        const microRailOpen =
          (layerSt.activeMode === 'micro' || layerSt.activeMode === 'molecular') &&
          !activePhys &&
          microSt.microPanelExpanded &&
          !ui.leftDockOpen &&
          !ui.chapterDrawerOpen;
        const leftShift =
          physiologyRailOpen || microRailOpen
            ? -142
            : ui.leftDockOpen || ui.chapterDrawerOpen
              ? -125
              : 0;
        const rightShift = ui.rightInspectorOpen ? 155 : 0;
        targetOffsetX = leftShift + rightShift;
      }
    } else if (ui.mobileSheet !== 'none') {
      if (ui.mobileSheetDetent === 'half') {
        targetOffsetY = size.height * 0.21;
      } else if (ui.mobileSheetDetent === 'peek') {
        targetOffsetY = size.height * 0.08;
      }
    }

    const vo = viewOffsetRef.current;
    if (isReduced) {
      vo.x = targetOffsetX;
      vo.y = targetOffsetY;
    } else {
      vo.x = THREE.MathUtils.damp(vo.x, targetOffsetX, 8.5, dt);
      vo.y = THREE.MathUtils.damp(vo.y, targetOffsetY, 8.5, dt);
    }

    const offsetChanged =
      Math.abs(vo.x - vo.appliedX) > 0.35 ||
      Math.abs(vo.y - vo.appliedY) > 0.35 ||
      vo.w !== size.width ||
      vo.h !== size.height;

    if (offsetChanged && size.width > 0 && size.height > 0) {
      vo.appliedX = vo.x;
      vo.appliedY = vo.y;
      vo.w = size.width;
      vo.h = size.height;
      if (Math.abs(vo.x) < 0.5 && Math.abs(vo.y) < 0.5) {
        persp.clearViewOffset();
      } else {
        persp.setViewOffset(size.width, size.height, vo.x, vo.y, size.width, size.height);
      }
      persp.updateProjectionMatrix();
    }

    // 2. Cinematic Scroll Narrative Rail & Smooth Re-Docking (Single Authoritative Camera Controller)
    const isRailActive =
      ui.experienceView === 'hero' &&
      (nar.narrativeMode === 'HERO' ||
        nar.narrativeMode === 'NARRATIVE_RAIL' ||
        nar.narrativeMode === 'RE_DOCKING');

    if (isRailActive && controls) {
      const frame =
        scrollRuntime.currentFrame ??
        evaluateTimeline(scrollRuntime.smoothedProgress, isMobile, isReduced);
      // The narrative driver can select a new scale during this frame, before React mounts it.
      if ((frame.chapter.mode === 'micro' || frame.chapter.mode === 'molecular') &&
          activeMode !== frame.chapter.mode) return;
      _railEye.set(frame.eye[0], frame.eye[1], frame.eye[2]);
      _railTarget.set(frame.target[0], frame.target[1], frame.target[2]);
      _railUp.set(frame.up[0], frame.up[1], frame.up[2]);

      // Subtle atmospheric Hero micro-breath + restrained pointer parallax (disabled in reducedMotion / RE_DOCKING)
      if (!isReduced && nar.narrativeMode !== 'RE_DOCKING') {
        _railOffset.copy(_railEye).sub(_railTarget);
        heroElapsedRef.current += dt;
        const breathAngle =
          nar.narrativeMode === 'HERO' ? Math.sin(heroElapsedRef.current * 0.24) * 0.048 : 0;
        const parallaxAzimuth = !isMobile ? scrollRuntime.pointerNdcX * 0.028 : 0;
        const parallaxElev = !isMobile ? scrollRuntime.pointerNdcY * 0.016 : 0;
        const yaw = breathAngle + parallaxAzimuth;

        if (Math.abs(yaw) > 1e-5 || Math.abs(parallaxElev) > 1e-5) {
          const cosY = Math.cos(yaw);
          const sinY = Math.sin(yaw);
          const ox = _railOffset.x;
          const oz = _railOffset.z;
          _railOffset.x = ox * cosY + oz * sinY;
          _railOffset.z = -ox * sinY + oz * cosY;
          _railOffset.y += _railOffset.length() * parallaxElev;
          _railEye.copy(_railTarget).add(_railOffset);
        }
      }

      computeLookQuaternion(_railEye, _railTarget, _railUp, _railQuat);

      // Update frustum planes & orbit limits safely for current biological scale
      let projDirty = false;
      if (Math.abs(persp.near - frame.near) > 1e-5 || Math.abs(persp.far - frame.far) > 1e-3) {
        persp.near = frame.near;
        persp.far = frame.far;
        projDirty = true;
      }

      const microSt = useMicroStore.getState();
      const chapterScaleKey = `${frame.chapter.mode}::${frame.chapter.deepOrganBundleId ?? 'macro'}::${microSt.activeMicroScene}::${microSt.activeMoleculeId}`;
      const crossedScalePortal =
        lastRailChapterKeyRef.current !== '' && lastRailChapterKeyRef.current !== chapterScaleKey;
      lastRailChapterKeyRef.current = chapterScaleKey;

      const env = computeActiveModeEnvelope();
      controls.minDistance = env.radius * 0.08;
      controls.maxDistance = env.radius * 6.5;

      if (nar.narrativeMode === 'RE_DOCKING') {
        const rd = scrollRuntime.reDock;
        if (!rd.active) {
          rd.active = true;
          rd.elapsed = 0;
          rd.startPos.copy(camera.position);
          rd.startTarget.copy(controls.target);
          rd.startQuat.copy(camera.quaternion);
          rd.startFov = persp.fov;
        }
        rd.elapsed += dt;
        const alpha = isReduced ? 1.0 : smootherstep(0, 1, rd.elapsed / rd.duration);
        camera.position.lerpVectors(rd.startPos, _railEye, alpha);
        controls.target.lerpVectors(rd.startTarget, _railTarget, alpha);
        camera.quaternion.slerpQuaternions(rd.startQuat, _railQuat, alpha);
        const nextFov = THREE.MathUtils.lerp(rd.startFov, frame.fov, alpha);
        if (Math.abs(persp.fov - nextFov) > 0.01) {
          persp.fov = nextFov;
          projDirty = true;
        }
        if (alpha >= 1.0) {
          rd.active = false;
          nar.setNarrativeMode(scrollRuntime.smoothedProgress < 0.025 ? 'HERO' : 'NARRATIVE_RAIL');
        }
      } else if (isReduced || crossedScalePortal) {
        // Immediate optical cut across scale portals (under seam veil) or reduced-motion static framing
        camera.position.copy(_railEye);
        controls.target.copy(_railTarget);
        camera.quaternion.copy(_railQuat);
        if (Math.abs(persp.fov - frame.fov) > 0.01) {
          persp.fov = frame.fov;
          projDirty = true;
        }
      } else {
        // C1-smooth damped tracking along the arc-length centripetal Catmull-Rom spline + quaternion slerp
        const blend = 1 - Math.exp(-11.0 * dt);
        camera.position.lerp(_railEye, blend);
        controls.target.lerp(_railTarget, blend);
        camera.quaternion.slerp(_railQuat, blend);
        const nextFov = THREE.MathUtils.lerp(persp.fov, frame.fov, blend);
        if (Math.abs(persp.fov - nextFov) > 0.01) {
          persp.fov = nextFov;
          projDirty = true;
        }
      }

      if (projDirty) {
        persp.updateProjectionMatrix();
      }
    } else if (isTransitioningRef.current && controls) {
      // 2b. Smooth Damped Camera Transition in FREE_INSPECT / ATLAS
      const lambda = 9.0;
      camera.position.x = THREE.MathUtils.damp(camera.position.x, _goalPos.x, lambda, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, _goalPos.y, lambda, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, _goalPos.z, lambda, dt);

      controls.target.x = THREE.MathUtils.damp(controls.target.x, _goalTarget.x, lambda, dt);
      controls.target.y = THREE.MathUtils.damp(controls.target.y, _goalTarget.y, lambda, dt);
      controls.target.z = THREE.MathUtils.damp(controls.target.z, _goalTarget.z, lambda, dt);
      controls.update();

      const posErr = camera.position.distanceToSquared(_goalPos);
      const tgtErr = controls.target.distanceToSquared(_goalTarget);
      if (posErr < 1e-6 && tgtErr < 1e-6) {
        camera.position.copy(_goalPos);
        controls.target.copy(_goalTarget);
        controls.update();
        isTransitioningRef.current = false;
        useCameraStore.getState().setOwnershipMode('free-orbit');
      }
    }

    // 4. Live 60Hz Metric Scale Reticle DOM Update (zero React setState)
    if (controls && scaleBarDomBridge.barElement && scaleBarDomBridge.labelElement) {
      const focalDist = camera.position.distanceTo(controls.target);
      if (Math.abs(focalDist - scaleBarDomBridge.lastDist) > focalDist * 0.003) {
        scaleBarDomBridge.lastDist = focalDist;
        const env = computeActiveModeEnvelope();
        const bar = computeScaleBar(focalDist, persp.fov || 34, size.height, env.unitMeters);
        scaleBarDomBridge.barElement.style.width = `${bar.widthPx.toFixed(1)}px`;
        scaleBarDomBridge.labelElement.textContent = bar.label;
      }
    }

    // 5. Live 60Hz 3D-Synced SVG Anatomical Orientation Compass (zero React setState, zero 2nd canvas)
    const q = camera.quaternion;
    const qDelta =
      Math.abs(q.x - compassDomBridge.lastQx) +
      Math.abs(q.y - compassDomBridge.lastQy) +
      Math.abs(q.z - compassDomBridge.lastQz) +
      Math.abs(q.w - compassDomBridge.lastQw);
    if (qDelta > 0.0015) {
      compassDomBridge.lastQx = q.x;
      compassDomBridge.lastQy = q.y;
      compassDomBridge.lastQz = q.z;
      compassDomBridge.lastQw = q.w;
      _invQuat.copy(q).invert();

      const radiusPx = 19;
      const cx = 28;
      const cy = 28;

      for (let i = 0; i < COMPASS_AXES.length; i++) {
        const ax = COMPASS_AXES[i]!;
        const ref = compassDomBridge.nodes[ax.id];
        if (!ref.group || !ref.line) continue;

        _axisVec.set(ax.vec[0], ax.vec[1], ax.vec[2]).applyQuaternion(_invQuat);
        const px = cx + _axisVec.x * radiusPx;
        const py = cy - _axisVec.y * radiusPx;
        const depthOpacity = 0.36 + ((_axisVec.z + 1) * 0.5) * 0.64;

        ref.group.setAttribute('transform', `translate(${px.toFixed(1)}, ${py.toFixed(1)})`);
        ref.group.style.opacity = depthOpacity.toFixed(2);
        ref.line.setAttribute('x2', px.toFixed(1));
        ref.line.setAttribute('y2', py.toFixed(1));
        ref.line.style.opacity = (depthOpacity * 0.55).toFixed(2);
      }
    }
  });

  const orbitEnabled =
    experienceView === 'explorer' || narrativeMode === 'FREE_INSPECT';

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enabled={orbitEnabled}
      enableDamping
      dampingFactor={0.085}
      rotateSpeed={0.78}
      zoomSpeed={0.92}
      panSpeed={0.8}
      minPolarAngle={0.05}
      maxPolarAngle={Math.PI - 0.05}
      onStart={() => {
        heroUserInteractedRef.current = true;
        if (isTransitioningRef.current) {
          isTransitioningRef.current = false;
          useCameraStore.getState().setOwnershipMode('free-orbit');
        }
      }}
    />
  );
}
