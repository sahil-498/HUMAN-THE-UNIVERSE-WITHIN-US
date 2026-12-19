import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { prepareStudio } from './BundleMeshGroup';
import { loadMolecularDataset } from '../../engine/molecular/molecularLoader';
import { preloadBundlesForChapter } from '../../engine/cinematic/assetPreloader';
import { scrollRuntime, syncScrollDomIndicators } from '../../engine/cinematic/scrollRuntime';
import { evaluateTimeline } from '../../engine/cinematic/timelineEvaluator';
import type { ChapterSubBeat, CinematicChapter } from '../../engine/cinematic/types';
import { useAtlasDataStore } from '../../store/useAtlasDataStore';
import { useLayerStore } from '../../store/useLayerStore';
import { useMicroStore } from '../../store/useMicroStore';
import { useNarrativeStore } from '../../store/useNarrativeStore';
import { useObservatoryStore } from '../../store/useObservatoryStore';
import { useSelectionStore } from '../../store/useSelectionStore';
import { useSimulationStore } from '../../store/useSimulationStore';

export interface HumanNarrativeTelemetry {
  narrativeMode: string;
  rawProgress: number;
  smoothedProgress: number;
  activeChapterId: string;
  activeChapterIndex: number;
  activeSubBeatId: string;
  atmosphereId: string;
  scaleSeamVeil: number;
  discreteReactCommits: number;
  scrollEventCount: number;
}

declare global {
  interface Window {
    __HUMAN_NARRATIVE__?: HumanNarrativeTelemetry;
  }
}

/**
 * Applies a chapter + sub-beat's declarative specimen mode, progressive layer reveals,
 * clipping state, and cardiac visualization directives without disrupting real-time
 * physiological playback or user pause preferences.
 */
function applyChapterAndSubBeatState(
  chapter: CinematicChapter,
  subBeat: ChapterSubBeat,
  chapterChanged: boolean,
): void {
  const layer = useLayerStore.getState();
  const sim = useSimulationStore.getState();
  const narrative = useNarrativeStore.getState();
  const atlas = useAtlasDataStore.getState();

  // 1. Switch specimen mode only when required (preserving selection & avoiding unnecessary unmounts)
  const micro = useMicroStore.getState();
  const effectiveChapterMode =
    chapter.mode === 'full-body-male' && narrative.cinematicReferenceSex === 'female'
      ? 'full-body-female'
      : chapter.mode;
  const targetDeepId = chapter.deepOrganBundleId ?? layer.activeDeepOrganBundleId;
  const targetMicroScene = subBeat.micro?.microScene ?? chapter.microSceneId;
  const targetMoleculeId = subBeat.micro?.moleculeId ?? chapter.moleculeId;

  const needsModeSwitch =
    layer.activeMode !== effectiveChapterMode ||
    (effectiveChapterMode === 'deep-organ' && layer.activeDeepOrganBundleId !== targetDeepId);

  if (needsModeSwitch) {
    // Clear stale selection belonging to a previous scale/organ
    if (useSelectionStore.getState().selectedStructureId) {
      useSelectionStore.getState().selectStructure(null);
    }
    layer.setActiveMode(effectiveChapterMode, chapter.deepOrganBundleId);
  }

  // 1b. Synchronize microscopic / molecular studio sub-beat state
  if (chapter.mode === 'micro' && targetMicroScene && micro.activeMicroScene !== targetMicroScene) {
    micro.setActiveMicroScene(targetMicroScene);
  }
  if (chapter.mode === 'molecular' && targetMoleculeId && micro.activeMoleculeId !== targetMoleculeId) {
    micro.setActiveMoleculeId(targetMoleculeId);
  }
  if (subBeat.micro) {
    if (
      subBeat.micro.molecularRepresentation &&
      useMicroStore.getState().molecularRepresentation !== subBeat.micro.molecularRepresentation
    ) {
      useMicroStore.getState().setMolecularRepresentation(subBeat.micro.molecularRepresentation);
    }
    if (
      subBeat.micro.erythrocyteCutaway !== undefined &&
      useMicroStore.getState().erythrocyteCutaway !== subBeat.micro.erythrocyteCutaway
    ) {
      useMicroStore.getState().setErythrocyteCutaway(subBeat.micro.erythrocyteCutaway);
    }
    if (
      subBeat.micro.cellCutaway !== undefined &&
      useMicroStore.getState().cellCutaway !== subBeat.micro.cellCutaway
    ) {
      useMicroStore.getState().setCellCutaway(subBeat.micro.cellCutaway);
    }
    if (
      subBeat.micro.mitochondrionCutaway !== undefined &&
      useMicroStore.getState().mitochondrionCutaway !== subBeat.micro.mitochondrionCutaway
    ) {
      useMicroStore.getState().setMitochondrionCutaway(subBeat.micro.mitochondrionCutaway);
    }
  }

  // 2. Apply progressive anatomical layer visibility, opacity, X-ray & section directives
  const directive = subBeat.layers;
  if (directive) {
    if (directive.bundleVisibility && effectiveChapterMode === 'full-body-male') {
      const nextVis = { ...layer.bundleVisibility };
      let changed = false;
      for (const [bid, vis] of Object.entries(directive.bundleVisibility)) {
        if (nextVis[bid] !== vis) {
          nextVis[bid] = vis;
          changed = true;
        }
      }
      if (changed) {
        useLayerStore.setState({ bundleVisibility: nextVis });
      }
    } else if (directive.bundleVisibility && effectiveChapterMode === 'full-body-female') {
      // Map male chapter sub-beat visibility states cleanly onto genuine female bundles
      const showVessels = Boolean(
        directive.bundleVisibility['atlas-cardiovascular-arteries'] ||
          directive.bundleVisibility['atlas-cardiovascular-veins'],
      );
      const femaleVis: Record<string, boolean> = {
        'atlas-skeletal-female': true,
        'atlas-muscular-female': true,
        'atlas-nervous-female': Boolean(directive.bundleVisibility['atlas-nervous'] ?? true),
        'atlas-cardiovascular-heart-female': true,
        'atlas-cardiovascular-vessels-female': showVessels,
        'atlas-respiratory-female': Boolean(directive.bundleVisibility['atlas-respiratory'] ?? true),
        'atlas-digestive-female': Boolean(directive.bundleVisibility['atlas-digestive'] ?? true),
        'atlas-urinary-female': Boolean(directive.bundleVisibility['atlas-urinary'] ?? true),
        'atlas-lymphatic-immune-female': Boolean(directive.bundleVisibility['atlas-lymphatic-immune'] ?? true),
        'atlas-reproductive-female': !showVessels,
        'atlas-mammary-female': !showVessels,
        'atlas-sensory-female': Boolean(directive.bundleVisibility['atlas-sensory'] ?? true),
        'atlas-integumentary-female': false,
      };
      const nextVis = { ...layer.bundleVisibility };
      let changed = false;
      for (const [bid, vis] of Object.entries(femaleVis)) {
        if (nextVis[bid] !== vis) {
          nextVis[bid] = vis;
          changed = true;
        }
      }
      if (changed) {
        useLayerStore.setState({ bundleVisibility: nextVis });
      }
    }

    if (directive.bundleOpacity) {
      const nextOp = { ...useLayerStore.getState().bundleOpacity };
      let changed = false;
      for (const [bid, op] of Object.entries(directive.bundleOpacity)) {
        if (Math.abs((nextOp[bid] ?? 1) - op) > 0.01) {
          nextOp[bid] = op;
          changed = true;
        }
      }
      if (changed) {
        useLayerStore.setState({ bundleOpacity: nextOp });
      }
    }

    if (directive.xrayMode !== undefined && useLayerStore.getState().xrayMode !== directive.xrayMode) {
      layer.setXrayMode(directive.xrayMode);
    }

    if (directive.clipping) {
      const curClip = useLayerStore.getState().clipping;
      if (
        curClip.enabled !== directive.clipping.enabled ||
        curClip.axis !== directive.clipping.axis ||
        Math.abs(curClip.offset - directive.clipping.offset) > 0.01 ||
        curClip.invert !== Boolean(directive.clipping.invert)
      ) {
        useLayerStore.setState({
          clipping: {
            enabled: directive.clipping.enabled,
            axis: directive.clipping.axis,
            offset: directive.clipping.offset,
            invert: Boolean(directive.clipping.invert),
            scope: 'all',
          },
        });
      }
    }
  } else if (chapterChanged && useLayerStore.getState().clipping.enabled) {
    layer.setClippingEnabled(false);
  }

  // 3. Synchronize Living Heart visualization layers (keeping PhysiologyClock strictly independent of scroll!)
  if (subBeat.cardiac && chapter.deepOrganBundleId === 'hra-heart-male') {
    if (sim.showBloodFlow !== subBeat.cardiac.showBloodFlow) {
      sim.setShowBloodFlow(subBeat.cardiac.showBloodFlow);
    }
    if (sim.showInternalView !== subBeat.cardiac.showInternalView) {
      sim.setShowInternalView(subBeat.cardiac.showInternalView);
    }
    if (sim.showValvesOnly !== subBeat.cardiac.showValvesOnly) {
      sim.setShowValvesOnly(subBeat.cardiac.showValvesOnly);
    }
    if (sim.showAnatomyLabels !== subBeat.cardiac.showAnatomyLabels) {
      sim.setShowAnatomyLabels(subBeat.cardiac.showAnatomyLabels);
    }
    if (
      subBeat.cardiac.autoPlay &&
      !narrative.userPausedCardiac &&
      !layer.reducedMotion &&
      !sim.playing
    ) {
      sim.setPlaying(true);
    }
  }

  // 4. Trigger race-safe chapter-aware preloading of the next chapter's GLB bundles
  if (chapterChanged && atlas.bundleById.size > 0) {
    preloadBundlesForChapter(
      chapter.preloadBundleIds.filter(id => atlas.bundleById.get(id)?.mode !== 'deep-organ'),
      atlas.bundleById,
      chapter.requiredBundleIds,
    );
  }
}

/**
 * Single-RAF Narrative Timeline Orchestrator inside R3F `<Canvas>`:
 * - Ticks Lenis inside R3F's coordinated animation frame loop (zero competing RAF loops).
 * - Smoothly damps `rawProgress -> smoothedProgress` (`THREE.MathUtils.damp`) to eliminate
 *   stepped Windows mouse-wheel judder while updating DOM indicators at 60Hz with zero React renders.
 * - Commits discrete chapter/sub-beat state, asset preloading, and layer transitions ONLY
 *   at semantic boundary crossings.
 */
export function NarrativeTimelineDriver() {
  const { size } = useThree();
  const appliedInitialRef = useRef(false);
  const experienceView = useObservatoryStore((s) => s.experienceView);

  // Sync URL hash cleanly on discrete chapter switches during the journey
  const activeChapterId = useNarrativeStore((s) => s.activeChapterId);
  const narrativeMode = useNarrativeStore((s) => s.narrativeMode);
  const cinematicReferenceSex = useNarrativeStore((s) => s.cinematicReferenceSex);

  // Run after the incoming group's effects have had a chance to claim the last studio.
  useEffect(() => {
    if (experienceView !== 'hero') {
      prepareStudio();
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      const chapter = scrollRuntime.currentFrame?.chapter;
      const bundles = useAtlasDataStore.getState().bundleById;
      const next = chapter?.preloadBundleIds.find(id => bundles.get(id)?.mode === 'deep-organ');
      prepareStudio(next ? bundles.get(next)?.url : undefined);
      const pdb = chapter?.index === 4 ? '2dn1' : chapter?.index === 6 ? '1bna' : null;
      if (pdb && useLayerStore.getState().activeMode === 'micro') {
        // A warm-up failure falls back to the normal foreground load and error UI.
        void loadMolecularDataset(pdb, controller.signal).catch(() => undefined);
      }
    }, 300);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [activeChapterId, experienceView]);

  useEffect(() => () => prepareStudio(), []);

  // Re-apply active chapter immediately when user toggles Male <-> Female cinematic reference
  useEffect(() => {
    appliedInitialRef.current = false;
  }, [cinematicReferenceSex]);

  useEffect(() => {
    if (experienceView !== 'hero') return;
    if (narrativeMode === 'HERO' && scrollRuntime.rawProgress < 0.02) {
      if (window.location.hash) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
      return;
    }
    const targetHash = `#${activeChapterId}`;
    if (window.location.hash !== targetHash) {
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${window.location.search}${targetHash}`,
      );
    }
  }, [activeChapterId, narrativeMode, experienceView]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const ui = useObservatoryStore.getState();
    const narrative = useNarrativeStore.getState();
    const layer = useLayerStore.getState();
    if (ui.experienceView !== 'hero') {
      if (appliedInitialRef.current) {
        appliedInitialRef.current = false;
        syncScrollDomIndicators(scrollRuntime.smoothedProgress, 0);
      }
      return;
    }
    const isReduced = layer.reducedMotion;
    const isMobile = size.width < 1024;

    // 1. Tick Lenis smooth scrolling inside R3F's single animation frame lifecycle
    if (ui.experienceView === 'hero' && scrollRuntime.lenis) {
      scrollRuntime.lenis.raf(performance.now());
    }

    // 2. Smoothly damp continuous scroll progress (instant under reducedMotion)
    const prevSmoothed = scrollRuntime.smoothedProgress;
    if (ui.experienceView === 'hero' && narrative.narrativeMode !== 'FREE_INSPECT') {
      if (isReduced || Math.abs(prevSmoothed - scrollRuntime.rawProgress) > 0.22) {
        scrollRuntime.smoothedProgress = scrollRuntime.rawProgress;
      } else {
        scrollRuntime.smoothedProgress = THREE.MathUtils.damp(
          scrollRuntime.smoothedProgress,
          scrollRuntime.rawProgress,
          10.5,
          dt,
        );
        if (Math.abs(scrollRuntime.smoothedProgress - scrollRuntime.rawProgress) < 1e-5) {
          scrollRuntime.smoothedProgress = scrollRuntime.rawProgress;
        }
      }
      scrollRuntime.velocity = dt > 1e-4 ? (scrollRuntime.smoothedProgress - prevSmoothed) / dt : 0;
    } else {
      scrollRuntime.velocity = 0;
    }

    const frame = evaluateTimeline(scrollRuntime.smoothedProgress, isMobile, isReduced);
    scrollRuntime.currentFrame = frame;

    // 3. Direct 60Hz DOM progress bar + optical seam veil updates (zero React setState!)
    if (ui.experienceView === 'hero') {
      // Hold veil gently if required bundles or experimental molecular JSON are still loading
      const microState = useMicroStore.getState();
      const molecularStillLoading =
        frame.chapter.mode === 'molecular' &&
        microState.molecularLoadStatus[frame.chapter.moleculeId ?? microState.activeMoleculeId] ===
          'loading';
      const anyRequiredLoading =
        molecularStillLoading ||
        frame.chapter.requiredBundleIds.some((bid) => layer.bundleLoadStatus[bid] === 'loading');
      const effectiveVeil =
        narrative.narrativeMode === 'FREE_INSPECT'
          ? 0
          : anyRequiredLoading
            ? Math.max(frame.scaleSeamVeil, 0.34)
            : frame.scaleSeamVeil;

      syncScrollDomIndicators(scrollRuntime.smoothedProgress, effectiveVeil);

      const expectedPending = anyRequiredLoading
        ? `Preparing ${frame.chapter.title}…`
        : null;
      if (narrative.pendingTransitionLabel !== expectedPending) {
        narrative.setPendingTransitionLabel(expectedPending);
      }

      // 4. Discrete HERO <-> NARRATIVE_RAIL handoff (only when not FREE_INSPECT / RE_DOCKING)
      if (narrative.narrativeMode === 'HERO' && scrollRuntime.smoothedProgress >= 0.032) {
        narrative.setNarrativeMode('NARRATIVE_RAIL');
      } else if (narrative.narrativeMode === 'NARRATIVE_RAIL' && scrollRuntime.smoothedProgress <= 0.018) {
        narrative.setNarrativeMode('HERO');
      }

      // 5. Commit discrete chapter / sub-beat transitions ONLY on boundary crossing
      const chapterChanged =
        !appliedInitialRef.current || frame.chapter.id !== scrollRuntime.lastChapterId;
      const subBeatChanged =
        !appliedInitialRef.current || frame.subBeat.id !== scrollRuntime.lastSubBeatId;

      if (
        (chapterChanged || subBeatChanged) &&
        narrative.narrativeMode !== 'FREE_INSPECT' &&
        useAtlasDataStore.getState().status === 'ready'
      ) {
        appliedInitialRef.current = true;
        scrollRuntime.lastChapterId = frame.chapter.id;
        scrollRuntime.lastSubBeatId = frame.subBeat.id;

        narrative.commitDiscreteBoundary(
          frame.chapter.id,
          frame.chapter.index,
          frame.subBeat.id,
          frame.atmosphereId,
        );
        applyChapterAndSubBeatState(frame.chapter, frame.subBeat, chapterChanged);
      }
    }

    window.__HUMAN_NARRATIVE__ = {
      narrativeMode: useNarrativeStore.getState().narrativeMode,
      rawProgress: +scrollRuntime.rawProgress.toFixed(4),
      smoothedProgress: +scrollRuntime.smoothedProgress.toFixed(4),
      activeChapterId: frame.chapter.id,
      activeChapterIndex: frame.chapter.index,
      activeSubBeatId: frame.subBeat.id,
      atmosphereId: frame.atmosphereId,
      scaleSeamVeil: +frame.scaleSeamVeil.toFixed(3),
      discreteReactCommits: scrollRuntime.discreteReactCommits,
      scrollEventCount: scrollRuntime.scrollEventCount,
    };
  });

  return null;
}
