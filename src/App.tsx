import { AlertTriangle, Loader2, RefreshCw } from 'lucide-react';
import { AnimatePresence, MotionConfig } from 'motion/react';
import { Component, type ErrorInfo, lazy, type ReactNode, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { BottomControlDock } from './components/ui/BottomControlDock';
import { ChapterNavigator } from './components/ui/ChapterNavigator';
import { HeaderToolbar, type ActiveModalId } from './components/ui/HeaderToolbar';
import { HoverTooltip } from './components/ui/HoverTooltip';
import { MobileBottomSheet } from './components/ui/MobileBottomSheet';
import { OrientationCompass } from './components/ui/OrientationCompass';
import { ScaleBreadcrumb } from './components/ui/ScaleBreadcrumb';
import { ScaleReticle } from './components/ui/ScaleReticle';
import { StructureInspector } from './components/ui/StructureInspector';
import { SystemLayerDock } from './components/ui/SystemLayerDock';
import { WebGLFallback } from './components/viewer/WebGLFallback';
import { AnatomyCanvas, detectWebGL2Support } from './components/viewer/AnatomyCanvas';
import { CardiacAnatomyLabels } from './components/viewer/CardiacAnatomyLabels';

const CardiacControlPanel = lazy(() =>
  import('./components/ui/CardiacControlPanel').then((m) => ({ default: m.CardiacControlPanel })),
);
const PhysiologyStudioPanel = lazy(() =>
  import('./components/ui/PhysiologyStudioPanel').then((m) => ({
    default: m.PhysiologyStudioPanel,
  })),
);
const MicroControlPanel = lazy(() =>
  import('./components/ui/MicroControlPanel').then((m) => ({ default: m.MicroControlPanel })),
);
const Modals = lazy(() =>
  import('./components/ui/Modals').then((m) => ({ default: m.Modals })),
);
const SearchPalette = lazy(() =>
  import('./components/ui/SearchPalette').then((m) => ({ default: m.SearchPalette })),
);
const CinematicJourney = lazy(() =>
  import('./components/ui/CinematicJourney').then((m) => ({ default: m.CinematicJourney })),
);
import { navigateToStructure } from './engine/navigateToStructure';
import {
  launchPhysiologyStudio,
  resolveActivePhysiologyModule,
} from './engine/physiology/studioLauncher';
import { HUMAN_LIVE_MODULE_ORDER } from './engine/physiology/registry';
import type { HumanLiveModuleId } from './engine/physiology/types';
import { useAtlasDataStore } from './store/useAtlasDataStore';
import { useCameraStore } from './store/useCameraStore';
import { useLayerStore, type ObservatoryMode } from './store/useLayerStore';
import { useMicroStore } from './store/useMicroStore';
import { useObservatoryStore } from './store/useObservatoryStore';
import { useSelectionStore } from './store/useSelectionStore';
import { useSimulationStore } from './store/useSimulationStore';
import type { MicroSceneId, MoleculeId } from './engine/microscopic/biologicalScaleRegistry';
import { prepareLearning } from './learning/viewport';
import { useStudyStore } from './store/useStudyStore';

const HumanLearn = lazy(() => import('./learning/HumanLearn'));

const ALLOWED_MODES = new Set<ObservatoryMode>([
  'full-body-male',
  'full-body-female',
  'deep-organ',
  'micro',
  'molecular',
]);
const ALLOWED_MICRO_SCENES = new Set<MicroSceneId>([
  'bloodstream',
  'erythrocyte',
  'nucleated-cell',
  'mitochondrion',
  'cardiac-tissue',
  'alveolus',
  'neuron-synapse',
  'sarcomere',
  'villus',
  'nephron',
]);
const ALLOWED_PHYSIOLOGY_MODULES = new Set<HumanLiveModuleId>(HUMAN_LIVE_MODULE_ORDER);
const ALLOWED_MOLECULES = new Set<MoleculeId>(['2dn1', '1bna', '8h9e']);
const SAFE_ID_REGEX = /^[A-Za-z0-9_-]{1,80}$/;

class ViewerErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: unknown) {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : 'Unexpected 3D renderer error',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('HUMAN ViewerErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="flex h-full w-full flex-col items-center justify-center p-6 text-center"
          style={{ backgroundColor: 'var(--surface-void)', color: 'var(--ink-primary)' }}
        >
          <div className="hud-solid-panel max-w-md space-y-3 rounded-xl p-6">
            <AlertTriangle className="mx-auto h-7 w-7" style={{ color: 'var(--ink-danger)' }} />
            <h2 className="font-editorial text-lg font-medium">3D Viewport Initialization Error</h2>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="obs-btn-primary px-4 py-2 text-xs"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reload Observatory</span>
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function App() {
  const [supports3D] = useState(detectWebGL2Support);
  const status = useAtlasDataStore((s) => s.status);
  const errorMessage = useAtlasDataStore((s) => s.errorMessage);
  const manifest = useAtlasDataStore((s) => s.manifest);
  const loadAllData = useAtlasDataStore((s) => s.loadAllData);

  const initializeFromManifest = useLayerStore((s) => s.initializeFromManifest);
  const bundleLoadStatus = useLayerStore((s) => s.bundleLoadStatus);
  const bundleError = useLayerStore((s) => s.bundleError);
  const reducedMotion = useLayerStore((s) => s.reducedMotion);
  const activeMode = useLayerStore((s) => s.activeMode);
  const activeDeepOrganBundleId = useLayerStore((s) => s.activeDeepOrganBundleId);
  const liveStudioActive = useSimulationStore((s) => s.liveStudioActive);
  const selectedModuleId = useSimulationStore((s) => s.activeModuleId);
  const activeMicroScene = useMicroStore((s) => s.activeMicroScene);
  const activeModule = resolveActivePhysiologyModule(
    activeMode, activeDeepOrganBundleId, activeMicroScene, liveStudioActive, selectedModuleId,
  );

  const experienceView = useObservatoryStore((s) => s.experienceView);
  const searchPaletteOpen = useObservatoryStore((s) => s.searchPaletteOpen);
  const setViewportWidth = useObservatoryStore((s) => s.setViewportWidth);
  const srAnnouncement = useSelectionStore((s) => s.srAnnouncement);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const urlAppliedRef = useRef(false);
  const [activeModal, setActiveModal] = useState<ActiveModalId>(null);
  const [learning, setLearning] = useState<'catalog' | 'compare' | null>(null);
  const restoreAtlas = useRef<(() => void) | null>(null);
  const learnTrigger = useRef<HTMLElement | null>(null);

  function openLearning(view: 'catalog' | 'compare') {
    learnTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setActiveModal(null);
    restoreAtlas.current = prepareLearning();
    setLearning(view);
  }

  function closeLearning(destination?: () => void) {
    restoreAtlas.current?.();
    restoreAtlas.current = null;
    setLearning(null);
    if (destination) destination();
    else requestAnimationFrame(() => {
      const triggerId = learnTrigger.current?.dataset.testid;
      const trigger = triggerId && document.querySelector<HTMLElement>(`[data-testid="${triggerId}"]`);
      if (trigger) trigger.focus();
    });
  }

  useEffect(() => {
    if (learning) return;
    const unsubscribeSelection = useSelectionStore.subscribe((state, previous) => {
      if (state.selectedStructureId && state.selectedStructureId !== previous.selectedStructureId) {
        useStudyStore.getState().visit({ kind: 'structure', id: state.selectedStructureId });
      }
    });
    const unsubscribeLayers = useLayerStore.subscribe((state, previous) => {
      if (state.activeMode === 'deep-organ' &&
        (previous.activeMode !== state.activeMode || previous.activeDeepOrganBundleId !== state.activeDeepOrganBundleId)) {
        useStudyStore.getState().visit({ kind: 'studio', id: state.activeDeepOrganBundleId });
      }
    });
    return () => { unsubscribeSelection(); unsubscribeLayers(); };
  }, [learning]);

  useEffect(() => {
    void loadAllData();
  }, [loadAllData]);

  // Synchronize viewport width & live OS prefers-reduced-motion changes
  useEffect(() => {
    const onResize = () => {
      const w = window.innerWidth;
      setViewportWidth(w);
      if (w <= 768 && useLayerStore.getState().qualityProfile === 'desktop-high') {
        useLayerStore.getState().setQualityProfile('mobile');
      }
    };
    window.addEventListener('resize', onResize, { passive: true });

    const mq =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    const onMotionChange = (e: MediaQueryListEvent) => {
      useLayerStore.getState().setReducedMotion(e.matches);
    };
    mq?.addEventListener('change', onMotionChange);

    return () => {
      window.removeEventListener('resize', onResize);
      mq?.removeEventListener('change', onMotionChange);
    };
  }, [setViewportWidth]);

  // Initialize bundle defaults + apply allowlist-validated URL parameters once data is ready
  useEffect(() => {
    if (status !== 'ready' || !manifest) return;
    initializeFromManifest(manifest.bundles);

    if (!urlAppliedRef.current) {
      urlAppliedRef.current = true;
      const params = new URLSearchParams(window.location.search);
      const rawMode = params.get('mode');
      const rawOrgan = params.get('organ');
      const rawScene = params.get('scene');
      const rawMolecule = params.get('molecule');
      const rawFocus = params.get('focus');
      const rawPhysiology = params.get('physiology');

      const { bundleById, structureById } = useAtlasDataStore.getState();

      if (rawPhysiology && ALLOWED_PHYSIOLOGY_MODULES.has(rawPhysiology as HumanLiveModuleId)) {
        const sceneOpt =
          rawScene && ALLOWED_MICRO_SCENES.has(rawScene as MicroSceneId)
            ? (rawScene as MicroSceneId)
            : undefined;
        launchPhysiologyStudio(rawPhysiology as HumanLiveModuleId, { microScene: sceneOpt });
        return;
      }

      if (rawScene && ALLOWED_MICRO_SCENES.has(rawScene as MicroSceneId)) {
        useMicroStore.getState().setActiveMicroScene(rawScene as MicroSceneId);
      }
      if (rawMolecule && ALLOWED_MOLECULES.has(rawMolecule as MoleculeId)) {
        useMicroStore.getState().setActiveMoleculeId(rawMolecule as MoleculeId);
      }

      if (rawMode && ALLOWED_MODES.has(rawMode as ObservatoryMode)) {
        const validOrgan =
          rawOrgan && SAFE_ID_REGEX.test(rawOrgan) && bundleById.get(rawOrgan)?.mode === 'deep-organ'
            ? rawOrgan
            : undefined;
        useLayerStore.getState().setActiveMode(rawMode as ObservatoryMode, validOrgan);
        if (rawMode === 'micro' || rawMode === 'molecular') {
          useObservatoryStore.getState().setLeftDockOpen(false);
        }
      }

      if (rawFocus && SAFE_ID_REGEX.test(rawFocus) && structureById.has(rawFocus)) {
        navigateToStructure(rawFocus, { focusCamera: true });
      }
    }
  }, [status, manifest, initializeFromManifest]);

  // Global keyboard shortcuts for full mouse-free exploration
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (learning) return;
      const target = e.target as HTMLElement | null;
      const isFormField =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        Boolean(target?.isContentEditable);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (window.innerWidth >= 768 && searchInputRef.current && !useObservatoryStore.getState().focusMode) {
          searchInputRef.current.focus();
          searchInputRef.current.select();
        } else {
          useObservatoryStore.getState().setSearchPaletteOpen(true);
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !isFormField) {
        e.preventDefault();
        useLayerStore.getState().undoDissection();
        return;
      }

      if (e.key === 'Escape') {
        const ui = useObservatoryStore.getState();
        if (activeModal) {
          setActiveModal(null);
        } else if (ui.searchPaletteOpen) {
          ui.setSearchPaletteOpen(false);
        } else if (ui.activeBottomPopover !== 'none') {
          ui.setActiveBottomPopover('none');
        } else if (ui.physiologyPreviewOpen) {
          ui.setPhysiologyPreviewOpen(false);
        } else if (ui.focusMode) {
          ui.setFocusMode(false);
        } else if (ui.mobileSheet !== 'none') {
          ui.setMobileSheet('none');
        } else if (!isFormField) {
          useSelectionStore.getState().selectStructure(null);
        }
        return;
      }

      if (isFormField) return;

      if (e.key === '/') {
        e.preventDefault();
        if (window.innerWidth >= 768 && searchInputRef.current && !useObservatoryStore.getState().focusMode) {
          searchInputRef.current.focus();
        } else {
          useObservatoryStore.getState().setSearchPaletteOpen(true);
        }
      } else if (e.key === '?') {
        e.preventDefault();
        setActiveModal((cur) => (cur === 'shortcuts' ? null : 'shortcuts'));
      } else if (e.key.toLowerCase() === 'f') {
        if (useObservatoryStore.getState().experienceView === 'explorer') {
          useObservatoryStore.getState().toggleFocusMode();
        }
      } else if (e.key.toLowerCase() === 'r') {
        useCameraStore.getState().requestPresetView('reset');
      } else if (e.key.toLowerCase() === 'x') {
        useLayerStore.getState().toggleXrayMode();
      } else if (e.key.toLowerCase() === 'i') {
        const selId = useSelectionStore.getState().selectedStructureId;
        if (selId) {
          const name = useAtlasDataStore.getState().structureById.get(selId)?.commonName;
          useSelectionStore.getState().toggleIsolateSelected(name);
        }
      } else if (e.key === ' ') {
        const layer = useLayerStore.getState();
        const sim = useSimulationStore.getState();
        const activePhys = resolveActivePhysiologyModule(
          layer.activeMode,
          layer.activeDeepOrganBundleId,
          useMicroStore.getState().activeMicroScene,
          sim.liveStudioActive,
          sim.activeModuleId,
        );
        if (activePhys) {
          e.preventDefault();
          sim.toggleModulePlaying(activePhys);
        } else if (
          layer.activeMode === 'micro' &&
          useMicroStore.getState().activeMicroScene === 'bloodstream'
        ) {
          e.preventDefault();
          useMicroStore.getState().toggleBloodstreamPlaying();
        }
      } else if (e.key.toLowerCase() === 'h') {
        const selId = useSelectionStore.getState().selectedStructureId;
        if (selId) {
          useLayerStore.getState().hideStructure(selId);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeModal, learning]);

  const loadingBundleNames = useMemo(() => {
    if (!manifest) return [];
    return manifest.bundles
      .filter((b) => bundleLoadStatus[b.bundleId] === 'loading')
      .map((b) => b.label);
  }, [manifest, bundleLoadStatus]);

  const readyBundleCount = useMemo(() => {
    return Object.values(bundleLoadStatus).filter((st) => st === 'ready').length;
  }, [bundleLoadStatus]);

  const failedBundles = useMemo(() => {
    return Object.entries(bundleError).filter(([, msg]) => Boolean(msg));
  }, [bundleError]);

  const isSceneReady = status === 'ready' && loadingBundleNames.length === 0 && readyBundleCount > 0;

  return (
    <MotionConfig reducedMotion={reducedMotion ? 'always' : 'user'}>
      <a href={learning ? '#learn-content' : '#anatomy-viewport'} className="skip-link">
        {learning ? 'Skip to learning content' : supports3D ? 'Skip to 3D Anatomy Observatory' : 'Skip to anatomical directory'}
      </a>

      <main className="relative h-full w-full overflow-hidden">
        {/* Polite Screen-Reader Telemetry Announcer */}
        <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
          {srAnnouncement}
        </div>

        {/* Single-Row Observatory Header Navigation */}
        {supports3D && !learning && <HeaderToolbar
          searchInputRef={searchInputRef}
          onOpenModal={(id) => setActiveModal(id)}
          onOpenLearning={() => openLearning('catalog')}
        />}

        {/* Continuous Single-Context 3D WebGL2 Anatomical Viewport */}
        <ViewerErrorBoundary>
          {supports3D ? <AnatomyCanvas /> : <WebGLFallback />}
        </ViewerErrorBoundary>

        {/* Cinematic Scroll Documentary Journey vs Professional Anatomy Explorer Chrome */}
        {supports3D && !learning && <AnimatePresence mode="wait">
          {experienceView === 'hero' ? (
            <Suspense key="journey" fallback={null}>
              <CinematicJourney isSceneReady={isSceneReady} />
            </Suspense>
          ) : (
            <div key="explorer">
              <h1 className="sr-only">HUMAN — The Universe Within: Interactive 3D Anatomy Observatory</h1>
              <ScaleBreadcrumb />
              <OrientationCompass />
              <SystemLayerDock />
              <ChapterNavigator />
              <Suspense fallback={null}>
                {activeMode === 'deep-organ' && activeDeepOrganBundleId.startsWith('hra-heart-') &&
                  <CardiacControlPanel />}
                {activeModule && activeModule !== 'cardiac' && <PhysiologyStudioPanel />}
                {(activeMode === 'micro' || activeMode === 'molecular') && <MicroControlPanel />}
              </Suspense>
              <CardiacAnatomyLabels />
              <StructureInspector />
              <BottomControlDock />
              <Suspense fallback={null}>
                <MobileBottomSheet />
              </Suspense>
              <ScaleReticle />
            </div>
          )}
        </AnimatePresence>}

        {/* Cursor Hover Identification Tooltip (active in both Hero & Explorer) */}
        {!learning && <HoverTooltip />}

        {/* Spotlight Global Search Palette */}
        <Suspense fallback={null}>
          {!learning && searchPaletteOpen && <SearchPalette />}
        </Suspense>

        {/* Progressive Streaming Progress Pill (Explorer only; Hero shows inline calm loader) */}
        {experienceView === 'explorer' && (status === 'loading' || loadingBundleNames.length > 0) && (
          <div
            role="status"
            data-testid="loading-progress-banner"
            className="hud-solid-panel pointer-events-none fixed top-16 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full px-3.5 py-1.5 text-xs"
            style={{ zIndex: 'var(--z-modal)', color: 'var(--accent-bio)' }}
          >
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            <span>
              {status === 'loading'
                ? 'Indexing anatomical ontology…'
                : `Streaming geometry (${loadingBundleNames[0]}${
                    loadingBundleNames.length > 1 ? ` +${loadingBundleNames.length - 1}` : ''
                  })…`}
            </span>
          </div>
        )}

        {/* Database or GLB Streaming Error Banner with Recovery */}
        {(status === 'error' || failedBundles.length > 0) && (
          <div
            role="alert"
            data-testid="error-banner"
            className="hud-solid-panel fixed top-20 left-1/2 flex max-w-md -translate-x-1/2 items-center gap-3 rounded-xl px-4 py-3 text-xs"
            style={{
              zIndex: 'var(--z-modal)',
              borderColor: 'var(--ink-danger)',
              color: 'var(--ink-primary)',
            }}
          >
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" style={{ color: 'var(--ink-danger)' }} />
            <div className="min-w-0 flex-1">
              <div className="font-semibold">Anatomical Data Load Error</div>
              <div className="truncate" style={{ color: 'var(--ink-secondary)' }}>
                {errorMessage ?? failedBundles[0]?.[1]}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                useAtlasDataStore.setState({ status: 'idle', errorMessage: null });
                void loadAllData();
              }}
              className="obs-btn shrink-0 px-2.5 py-1"
            >
              <RefreshCw className="h-3 w-3" aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        )}

        {/* Native Governance, Coverage & Shortcuts Dialogs */}
        <Suspense fallback={null}>
          <Modals activeModal={activeModal} onClose={() => setActiveModal(null)}
            onOpenComparison={() => openLearning('compare')} />
        </Suspense>
        {learning && <Suspense fallback={<p role="status" className="hud-solid-panel fixed top-4 left-4 p-3">Opening HUMAN Learn…</p>}>
          <HumanLearn initialView={learning} onClose={closeLearning} />
        </Suspense>}
      </main>
    </MotionConfig>
  );
}
