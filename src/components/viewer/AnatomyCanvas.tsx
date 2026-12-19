import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { loadStudioEnvironment } from '../../engine/studioEnvironment';
import type { AssetBundleEntry } from '../../data/schema';
import {
  createAdaptiveQualityState,
  evaluateAdaptiveQualityStep,
  getDprCeilingForProfile,
} from '../../engine/adaptiveQuality';
import {
  syncBioShaderClipPlane,
  syncBioShaderLightingDirs,
  syncBioShaderQualityTier,
} from '../../engine/biologicalShaders';
import { scrollRuntime } from '../../engine/cinematic/scrollRuntime';
import { evaluateTimeline } from '../../engine/cinematic/timelineEvaluator';
import {
  activeWorldSectionPlane,
  getMountedMeshCount,
} from '../../engine/pickableRegistry';
import {
  resolveLightingPresetId,

  STUDIO_LIGHTING_PRESETS,
} from '../../engine/studioLighting';
import { useAtlasDataStore } from '../../store/useAtlasDataStore';
import { useLayerStore } from '../../store/useLayerStore';
import { useMicroStore } from '../../store/useMicroStore';
import { useNarrativeStore } from '../../store/useNarrativeStore';
import { useObservatoryStore } from '../../store/useObservatoryStore';
import { useSelectionStore } from '../../store/useSelectionStore';
import { BundleMeshGroup } from './BundleMeshGroup';
import { CameraDirector } from './CameraDirector';
import { CardiacBloodFlow } from './CardiacBloodFlow';
import { InteractionManager } from './InteractionManager';
import { NarrativeTimelineDriver } from './NarrativeTimelineDriver';
import { PhysiologyDriver } from './PhysiologyDriver';
import { StencilCapGroup } from './StencilCapGroup';

const MicroscopicStage = lazy(() =>
  import('./MicroscopicStage').then((m) => ({ default: m.MicroscopicStage })),
);
const MolecularStage = lazy(() =>
  import('./MolecularStage').then((m) => ({ default: m.MolecularStage })),
);
const PhysiologyOverlayStage = lazy(() =>
  import('./physiology/PhysiologyOverlayStage').then((m) => ({
    default: m.PhysiologyOverlayStage,
  })),
);

export interface HumanPerfMetrics {
  calls: number;
  triangles: number;
  geometries: number;
  textures: number;
  programs: number;
  mountedPickableMeshes: number;
  frameTimeP50: number;
  frameTimeP95: number;
  fps: number;
}

export interface HumanRuntimeStatus {
  ready: boolean;
  rendererBackend: 'webgl2';
  activeMode: string;
  lightingPreset: string;
  loadedBundles: string[];
  loadingBundles: string[];
  selectedStructureId: string | null;
  hoveredStructureId: string | null;
  contextLost: boolean;
  webglErrors: string[];
}

export interface HumanMicroTelemetry {
  activeMode: string;
  activeMicroScene: string;
  activeMoleculeId: string;
  molecularRepresentation: string;
  molecularColorMode: string;
  molecularReady: boolean;
  selectedAtom: string | null;
}

declare global {
  interface Window {
    __HUMAN_PERF__?: HumanPerfMetrics;
    __HUMAN_STATUS__?: HumanRuntimeStatus;
    __HUMAN_MICRO__?: HumanMicroTelemetry;
    __HUMAN_VIEW__?: (objectName?: string) => {
      cameraPosition: [number, number, number];
      objectVisible: boolean | undefined;
    };
    __app?: {
      renderer: THREE.WebGLRenderer;
      scene: THREE.Scene;
      camera: THREE.Camera;
    };
  }
}

export const perfTelemetryBridge: {
  subscribers: Set<(metrics: HumanPerfMetrics) => void>;
} = {
  subscribers: new Set(),
};

const _frameWindow = new Float32Array(90);
const _sortedFrameWindow = new Float32Array(90);
const _targetColor = new THREE.Color();
const _activeBundleIdSet = new Set<string>();

export function detectWebGL2Support(): boolean {
  if (typeof document === 'undefined') return true;
  try {
    const testCanvas = document.createElement('canvas');
    const gl = testCanvas.getContext('webgl2');
    if (!gl) return false;
    const ext = gl.getExtension('WEBGL_lose_context');
    ext?.loseContext();
    return true;
  } catch {
    return false;
  }
}

function MicroscopicCommit({ sceneKey, onCommit }: {
  sceneKey: string;
  onCommit: (scene: string | null) => void;
}) {
  useLayoutEffect(() => {
    onCommit(sceneKey);
    return () => onCommit(null);
  }, [sceneKey, onCommit]);
  return null;
}

function StudioEnvironmentAndTelemetry({ contextLost, lightingReady, committedMicroScene, committedMolecule, onLightingReady }: {
  contextLost: boolean;
  lightingReady: boolean;
  committedMicroScene: string | null;
  committedMolecule: string | null;
  onLightingReady: (ready: boolean) => void;
}) {
  const { gl, scene, camera } = useThree();
  const frameIndexRef = useMemo(() => ({ idx: 0, count: 0, cleanFrames: 0, lastHudPush: 0 }), []);

  const hemiRef = useRef<THREE.HemisphereLight>(null);
  const keyRef = useRef<THREE.DirectionalLight>(null);
  const rimRef = useRef<THREE.DirectionalLight>(null);
  const fillRef = useRef<THREE.DirectionalLight>(null);
  const bounceRef = useRef<THREE.DirectionalLight>(null);

  const qualityProfile = useLayerStore((s) => s.qualityProfile);
  const adaptiveStateRef = useRef(createAdaptiveQualityState(qualityProfile));

  useEffect(() => {
    syncBioShaderQualityTier(qualityProfile);
    adaptiveStateRef.current.currentTier = qualityProfile;
    const maxDpr = getDprCeilingForProfile(qualityProfile);
    gl.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
  }, [gl, qualityProfile]);

  useEffect(() => {
    gl.localClippingEnabled = true;
    // AgX preserves crimson myocardial & vascular saturation without ACES orange highlight shift
    gl.toneMapping = THREE.AgXToneMapping;
    gl.toneMappingExposure = 1.04;

    const controller = new AbortController();
    let environment: THREE.CubeTexture | undefined;
    scene.environmentIntensity = 0.34;
    void loadStudioEnvironment(controller.signal).then((texture) => {
      if (controller.signal.aborted) {
        texture.dispose();
        return;
      }
      environment = texture;
      scene.environment = texture;
    }).catch(() => {
      // The directional and hemisphere rig still lights the specimen.
    }).finally(() => {
      if (!controller.signal.aborted) onLightingReady(true);
    });

    window.__HUMAN_VIEW__ = (objectName) => ({
      cameraPosition: camera.position.toArray(),
      objectVisible: objectName ? scene.getObjectByName(objectName)?.visible : undefined,
    });
    if (import.meta.env.MODE !== 'pages') window.__app = { renderer: gl, scene, camera };

    return () => {
      scene.environment = null;
      controller.abort();
      environment?.dispose();
      delete window.__HUMAN_VIEW__;
      if (import.meta.env.MODE !== 'pages') delete window.__app;
    };
  }, [gl, scene, camera, onLightingReady]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const ms = Math.min(200, delta * 1000);
    // Exclude one-off bundle decode / tab-switch stalls from the steady-state rolling frame window
    if (ms < 120 || frameIndexRef.cleanFrames >= 5) {
      _frameWindow[frameIndexRef.idx] = ms;
      frameIndexRef.idx = (frameIndexRef.idx + 1) % 90;
      if (frameIndexRef.count < 90) frameIndexRef.count++;
    }

    const n = frameIndexRef.count;
    for (let i = 0; i < n; i++) {
      _sortedFrameWindow[i] = _frameWindow[i] ?? 0;
    }
    const sub = _sortedFrameWindow.subarray(0, n);
    sub.sort();

    const p50 = n > 0 ? (sub[Math.floor(n * 0.5)] ?? 16.6) : 16.6;
    const p95 = n > 0 ? (sub[Math.min(n - 1, Math.floor(n * 0.95))] ?? 16.6) : 16.6;
    const fps = p50 > 0 ? Math.round(1000 / p50) : 60;

    const layerState = useLayerStore.getState();
    const atlasState = useAtlasDataStore.getState();
    const selState = useSelectionStore.getState();
    const microState = useMicroStore.getState();

    // Smoothly morph 12-preset Nocturne Observatory dark-field lighting rig (zero shader recompiles!)
    const uiState = useObservatoryStore.getState();
    const narState = useNarrativeStore.getState();
    const selectedRec = selState.selectedStructureId
      ? atlasState.structureById.get(selState.selectedStructureId)
      : undefined;
    const presetId =
      uiState.experienceView === 'hero' && narState.narrativeMode !== 'FREE_INSPECT'
        ? (scrollRuntime.currentFrame ??
            evaluateTimeline(scrollRuntime.smoothedProgress, false, layerState.reducedMotion))
            .lightingPreset
        : resolveLightingPresetId(
            layerState.activeMode,
            layerState.activeDeepOrganBundleId,
            selectedRec?.system,
            microState.activeMicroScene,
          );
    const preset = STUDIO_LIGHTING_PRESETS[presetId];
    const blend = layerState.reducedMotion ? 1.0 : 1 - Math.exp(-5.5 * dt);

    gl.toneMappingExposure = THREE.MathUtils.lerp(gl.toneMappingExposure, preset.exposure, blend);
    scene.environmentIntensity = THREE.MathUtils.lerp(
      scene.environmentIntensity,
      preset.environmentIntensity,
      blend,
    );

    if (hemiRef.current) {
      hemiRef.current.intensity = THREE.MathUtils.lerp(
        hemiRef.current.intensity,
        preset.hemiIntensity,
        blend,
      );
      _targetColor.setHex(preset.hemiSkyHex);
      hemiRef.current.color.lerp(_targetColor, blend);
      _targetColor.setHex(preset.hemiGroundHex);
      hemiRef.current.groundColor.lerp(_targetColor, blend);
    }
    if (keyRef.current) {
      keyRef.current.intensity = THREE.MathUtils.lerp(
        keyRef.current.intensity,
        preset.keyIntensity,
        blend,
      );
      _targetColor.setHex(preset.keyColorHex);
      keyRef.current.color.lerp(_targetColor, blend);
      keyRef.current.position.set(
        THREE.MathUtils.lerp(keyRef.current.position.x, preset.keyPosition[0], blend),
        THREE.MathUtils.lerp(keyRef.current.position.y, preset.keyPosition[1], blend),
        THREE.MathUtils.lerp(keyRef.current.position.z, preset.keyPosition[2], blend),
      );
    }
    if (rimRef.current) {
      rimRef.current.intensity = THREE.MathUtils.lerp(
        rimRef.current.intensity,
        preset.rimIntensity,
        blend,
      );
      _targetColor.setHex(preset.rimColorHex);
      rimRef.current.color.lerp(_targetColor, blend);
      rimRef.current.position.set(
        THREE.MathUtils.lerp(rimRef.current.position.x, preset.rimPosition[0], blend),
        THREE.MathUtils.lerp(rimRef.current.position.y, preset.rimPosition[1], blend),
        THREE.MathUtils.lerp(rimRef.current.position.z, preset.rimPosition[2], blend),
      );
    }
    if (fillRef.current) {
      fillRef.current.intensity = THREE.MathUtils.lerp(
        fillRef.current.intensity,
        preset.fillIntensity,
        blend,
      );
      _targetColor.setHex(preset.fillColorHex);
      fillRef.current.color.lerp(_targetColor, blend);
    }
    if (bounceRef.current) {
      bounceRef.current.intensity = THREE.MathUtils.lerp(
        bounceRef.current.intensity,
        preset.bounceIntensity,
        blend,
      );
      _targetColor.setHex(preset.bounceColorHex);
      bounceRef.current.color.lerp(_targetColor, blend);
    }

    syncBioShaderLightingDirs(preset.keyPosition, preset.rimPosition);
    syncBioShaderClipPlane(activeWorldSectionPlane, layerState.clipping.enabled);

    const info = gl.info;
    const progCount = Array.isArray(info.programs) ? info.programs.length : 0;

    const metrics: HumanPerfMetrics = {
      calls: info.render.calls,
      triangles: info.render.triangles,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      programs: progCount,
      mountedPickableMeshes: getMountedMeshCount(),
      frameTimeP50: +p50.toFixed(2),
      frameTimeP95: +p95.toFixed(2),
      fps,
    };
    window.__HUMAN_PERF__ = metrics;

    const loadedBundles: string[] = [];
    const loadingBundles: string[] = [];
    let hasVisibleMacro = false;
    let hasPendingMacro = false;
    _activeBundleIdSet.clear();
    if (atlasState.manifest) {
      for (const b of atlasState.manifest.bundles) {
        const inActiveMode =
          layerState.activeMode === 'deep-organ'
            ? b.bundleId === layerState.activeDeepOrganBundleId
            : b.mode === layerState.activeMode;
        if (!inActiveMode) continue;
        _activeBundleIdSet.add(b.bundleId);
        if (layerState.activeMode !== 'deep-organ' && !layerState.bundleVisibility[b.bundleId]) continue;
        const status = layerState.bundleLoadStatus[b.bundleId];
        if (status === 'ready') hasVisibleMacro = true;
        else if (status !== 'error') hasPendingMacro = true;
      }
    }
    for (const [bid, st] of Object.entries(layerState.bundleLoadStatus)) {
      if (_activeBundleIdSet.size > 0 && !_activeBundleIdSet.has(bid)) continue;
      if (st === 'ready') loadedBundles.push(bid);
      else if (st === 'loading') loadingBundles.push(bid);
    }

    const dataReady = lightingReady && atlasState.status === 'ready';
    const isMicroMode = layerState.activeMode === 'micro';
    const isMolecularMode = layerState.activeMode === 'molecular';
    const molecularReady = committedMolecule === microState.activeMoleculeId &&
      microState.molecularLoadStatus[microState.activeMoleculeId] === 'ready';
    const allRequestedLoaded = isMicroMode
      ? dataReady && committedMicroScene === microState.activeMicroScene
      : isMolecularMode
        ? dataReady && molecularReady
        : dataReady && hasVisibleMacro && !hasPendingMacro;
    if (allRequestedLoaded) {
      frameIndexRef.cleanFrames++;
    } else {
      frameIndexRef.cleanFrames = 0;
    }

    window.__HUMAN_MICRO__ = {
      activeMode: layerState.activeMode,
      activeMicroScene: microState.activeMicroScene,
      activeMoleculeId: microState.activeMoleculeId,
      molecularRepresentation: microState.molecularRepresentation,
      molecularColorMode: microState.molecularColorMode,
      molecularReady,
      selectedAtom: microState.selectedAtom
        ? `${microState.selectedAtom.chain}:${microState.selectedAtom.resName}${microState.selectedAtom.resSeq}.${microState.selectedAtom.atomName}`
        : null,
    };

    window.__HUMAN_STATUS__ = {
      ready: allRequestedLoaded && frameIndexRef.cleanFrames >= 2 && !contextLost,
      rendererBackend: 'webgl2',
      activeMode: layerState.activeMode,
      lightingPreset: presetId,
      loadedBundles,
      loadingBundles,
      selectedStructureId: selState.selectedStructureId,
      hoveredStructureId: selState.hoveredStructureId,
      contextLost,
      webglErrors: [],
    };

    const now = performance.now();
    if (
      layerState.qualityMode === 'auto' &&
      frameIndexRef.cleanFrames >= 30 &&
      n >= 45
    ) {
      const nextAdaptiveTier = evaluateAdaptiveQualityStep(adaptiveStateRef.current, p95, now);
      if (nextAdaptiveTier && nextAdaptiveTier !== layerState.qualityProfile) {
        layerState.setQualityProfile(nextAdaptiveTier);
      }
    }

    if (now - frameIndexRef.lastHudPush > 450) {
      frameIndexRef.lastHudPush = now;
      for (const fn of perfTelemetryBridge.subscribers) {
        fn(metrics);
      }
    }
  });

  const initialPreset = STUDIO_LIGHTING_PRESETS['full-body'];

  return (
    <>
      <hemisphereLight
        ref={hemiRef}
        args={[initialPreset.hemiSkyHex, initialPreset.hemiGroundHex, initialPreset.hemiIntensity]}
      />
      <directionalLight
        ref={keyRef}
        position={[...initialPreset.keyPosition]}
        intensity={initialPreset.keyIntensity}
        color={initialPreset.keyColorHex}
      />
      <directionalLight
        ref={rimRef}
        position={[...initialPreset.rimPosition]}
        intensity={initialPreset.rimIntensity}
        color={initialPreset.rimColorHex}
      />
      <directionalLight
        ref={fillRef}
        position={[...initialPreset.fillPosition]}
        intensity={initialPreset.fillIntensity}
        color={initialPreset.fillColorHex}
      />
      <directionalLight
        ref={bounceRef}
        position={[...initialPreset.bouncePosition]}
        intensity={initialPreset.bounceIntensity}
        color={initialPreset.bounceColorHex}
      />
    </>
  );
}

export function AnatomyCanvas() {
  const manifest = useAtlasDataStore((s) => s.manifest);
  const activeMode = useLayerStore((s) => s.activeMode);
  const activeDeepOrganBundleId = useLayerStore((s) => s.activeDeepOrganBundleId);
  const bundleVisibility = useLayerStore((s) => s.bundleVisibility);
  const bundleLoadStatus = useLayerStore((s) => s.bundleLoadStatus);
  const qualityProfile = useLayerStore((s) => s.qualityProfile);
  const activeMicroScene = useMicroStore((s) => s.activeMicroScene);
  const atmosphereId = useNarrativeStore((s) => s.atmosphereId);
  const experienceView = useObservatoryStore((s) => s.experienceView);
  const [contextLost, setContextLost] = useState(false);
  const [lightingReady, setLightingReady] = useState(false);
  const [committedMicroScene, setCommittedMicroScene] = useState<string | null>(null);
  const activeMolecule = useMicroStore((s) => s.activeMoleculeId);
  const moleculeFailed = useMicroStore((s) => s.molecularLoadStatus[s.activeMoleculeId] === 'error');
  const [committedMolecule, setCommittedMolecule] = useState<string | null>(null);
  const [lastMacroScene, setLastMacroScene] = useState<{
    key: string;
    visibleBundles: AssetBundleEntry[];
  }>();

  const dprRange: [number, number] = [1, getDprCeilingForProfile(qualityProfile)];

  const activeModeBundles = useMemo(() => {
    if (!manifest || activeMode === 'micro' || activeMode === 'molecular') return [];
    if (activeMode === 'deep-organ') {
      return manifest.bundles.filter((b) => b.bundleId === activeDeepOrganBundleId);
    }
    return manifest.bundles.filter((b) => b.mode === activeMode);
  }, [manifest, activeMode, activeDeepOrganBundleId]);

  const sceneKey = activeMode === 'deep-organ' ? activeDeepOrganBundleId : activeMode;
  const requiredBundles = useMemo(() => activeModeBundles.filter((bundle) =>
    activeMode === 'deep-organ' || bundleVisibility[bundle.bundleId]),
  [activeModeBundles, activeMode, bundleVisibility]);
  const settled = requiredBundles.every(({ bundleId }) =>
    bundleLoadStatus[bundleId] === 'ready' || bundleLoadStatus[bundleId] === 'error');
  const enteringMicro = activeMode === 'micro' && committedMicroScene !== activeMicroScene;
  const pendingMacro = experienceView === 'explorer' && requiredBundles.length > 0 && !settled;
  // The outgoing scale keeps its camera until the lazy module, validated PDB
  // payload and instance buffers have all committed. Never retain a failed handoff.
  const enteringMolecule = activeMode === 'molecular' && !moleculeFailed &&
    committedMolecule !== activeMolecule;
  const holdMicro = enteringMolecule && committedMicroScene === activeMicroScene;
  const holdMacro = Boolean(lastMacroScene?.visibleBundles.length) &&
    lastMacroScene?.key !== sceneKey && (enteringMicro || pendingMacro || enteringMolecule);
  const holdPrevious = holdMicro || holdMacro;
  const retainedBundles = holdMacro ? lastMacroScene!.visibleBundles : [];

  useLayoutEffect(() => {
    if ((activeMode === 'molecular' && !enteringMolecule) || (activeMode === 'micro' && !enteringMicro)) {
      setLastMacroScene(undefined);
    } else if (requiredBundles.length > 0 && settled && lightingReady) {
      setLastMacroScene({
        key: sceneKey,
        visibleBundles: requiredBundles.filter(({ bundleId }) => bundleLoadStatus[bundleId] === 'ready'),
      });
    }
  }, [activeMode, bundleLoadStatus, enteringMicro, enteringMolecule, lightingReady, requiredBundles, sceneKey, settled]);

  const resolvedExplorerAtmosphere =
    activeMode === 'molecular'
      ? 'molecular-violet'
      : activeMode === 'micro'
        ? activeMicroScene === 'bloodstream' || activeMicroScene === 'erythrocyte'
          ? 'bloodstream-crimson'
          : activeMicroScene === 'mitochondrion'
            ? 'mitochondrial-amber'
            : activeMicroScene === 'cardiac-tissue'
              ? 'histology-obsidian'
              : 'cellular-teal'
        : activeMode === 'deep-organ' && activeDeepOrganBundleId === 'hra-heart-male'
          ? 'cardiac-crimson'
          : 'obsidian-museum';

  return (
    <section
      id="anatomy-viewport"
      data-field={experienceView === 'hero' ? atmosphereId : resolvedExplorerAtmosphere}
      data-journey={experienceView === 'hero'}
      data-holding-specimen={holdPrevious}
      role="region"
      aria-label="Interactive 3D Human Anatomy Observatory"
      className="fixed inset-0 h-full w-full select-none"
      style={{ zIndex: 'var(--z-canvas)', backgroundColor: 'var(--surface-void)' }}
    >
      <Canvas
        aria-hidden="true"
        dpr={dprRange}
        camera={{ fov: 34, near: 0.015, far: 40, position: [0.36, 0.94, 3.05] }}
        gl={{
          antialias: qualityProfile !== 'mobile',
          stencil: true,
          alpha: true,
          powerPreference: 'high-performance',
        }}
        onCreated={({ gl, scene }) => {
          scene.background = null;
          const canvas = gl.domElement;
          canvas.setAttribute('aria-hidden', 'true');
          canvas.addEventListener('webglcontextlost', (e) => {
            e.preventDefault();
            setContextLost(true);
          });
          canvas.addEventListener('webglcontextrestored', () => {
            setContextLost(false);
          });
        }}
      >
        <StudioEnvironmentAndTelemetry contextLost={contextLost} lightingReady={lightingReady}
          committedMicroScene={committedMicroScene} committedMolecule={committedMolecule}
          onLightingReady={setLightingReady} />
        <NarrativeTimelineDriver />
        <PhysiologyDriver />
        <CameraDirector holdingSpecimen={holdPrevious} />
        <InteractionManager holdingSpecimen={holdPrevious} />
        <StencilCapGroup />
        <CardiacBloodFlow />
        <Suspense fallback={null}>
          {lightingReady && activeMode !== 'micro' && activeMode !== 'molecular' && <PhysiologyOverlayStage />}
        </Suspense>
        <Suspense fallback={null}>
          {lightingReady && (activeMode === 'micro' || holdMicro) && <group name="microscopic-stage" visible={!holdMacro}>
            <MicroscopicStage />
            <MicroscopicCommit sceneKey={activeMicroScene} onCommit={setCommittedMicroScene} />
          </group>}
        </Suspense>
        <Suspense fallback={null}>
          {lightingReady && activeMode === 'molecular' && <group visible={!holdPrevious}>
            <MolecularStage onCommit={setCommittedMolecule} />
          </group>}
        </Suspense>

        {[...activeModeBundles, ...retainedBundles].map((bundle) => {
          const retained = retainedBundles.includes(bundle);
          const isVisible =
            retained || activeMode === 'deep-organ'
              ? true
              : Boolean(bundleVisibility[bundle.bundleId]);
          return (
            <BundleMeshGroup
              key={bundle.bundleId}
              bundle={bundle}
              visible={isVisible}
              display={lightingReady && isVisible && (!holdPrevious || retained)}
            />
          );
        })}
      </Canvas>

      {/* Restrained Narrative-Aware Atmospheric Museum Backdrop Glow (GPU-cheap CSS layer) */}
      <div
        aria-hidden="true"
        data-atmosphere={experienceView === 'hero' ? atmosphereId : resolvedExplorerAtmosphere}
        className="observatory-vignette pointer-events-none fixed inset-0 transition-opacity duration-700"
        style={{ zIndex: 'var(--z-spatial-anchors)' }}
      />

      {/* Silky Optical Scale-Portal Transition Veil (60Hz direct DOM opacity, zero React renders) */}
      <div
        aria-hidden="true"
        ref={(el) => {
          scrollRuntime.seamVeilEl = el;
        }}
        className="pointer-events-none fixed inset-0"
        style={{
          zIndex: 'var(--z-spatial-anchors)',
          background: 'radial-gradient(ellipse at 58% 42%, var(--seam-light), var(--surface-void) 74%)',
          opacity: 0,
        }}
      />

      {contextLost && (
        <div
          role="alert"
          className="hud-solid-panel absolute inset-x-0 top-20 mx-auto max-w-md rounded-xl p-4 text-center text-sm"
          style={{ zIndex: 'var(--z-modal)', color: 'var(--ink-warning)' }}
        >
          WebGL graphics context was interrupted by the operating system. Waiting for automatic GPU context restoration…
        </div>
      )}
    </section>
  );
}
