import Lenis from 'lenis';
import {
  ArrowRight,
  Compass,
  Eye,
  Heart,
  Loader2,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useRef } from 'react';
import {
  CHAPTER_BY_ID,
  CINEMATIC_CHAPTERS,
  resolveChapterByIdOrAlias,
} from '../../engine/cinematic/chapters';
import { scrollRuntime, setScrollProgressImmediate } from '../../engine/cinematic/scrollRuntime';
import { navigateToStructure } from '../../engine/navigateToStructure';
import { launchPhysiologyStudio } from '../../engine/physiology/studioLauncher';
import { CARDIAC_PHASE_METADATA } from '../../engine/physiology/cardiacModel';
import { useLayerStore } from '../../store/useLayerStore';
import { useMicroStore } from '../../store/useMicroStore';
import { useNarrativeStore } from '../../store/useNarrativeStore';
import { useObservatoryStore } from '../../store/useObservatoryStore';
import { useSelectionStore } from '../../store/useSelectionStore';
import { useSimulationStore } from '../../store/useSimulationStore';
import { MOTION_TRANSITION } from '../../styles/motion';
import { CardiacAnatomyLabels } from '../viewer/CardiacAnatomyLabels';
import { CinematicHero } from './CinematicHero';
import { MobileBottomSheet } from './MobileBottomSheet';
import { StructureInspector } from './StructureInspector';

export interface CinematicJourneyProps {
  isSceneReady: boolean;
}

const TOTAL_TRACK_HEIGHT_VH = 1080;

/**
 * Full-Experience Cinematic Scroll Documentary & Spatial Choreography Host:
 * - Coordinates native browser scroll semantics + Lenis smooth wheel/touch interpolation
 *   ticked strictly inside R3F's single animation loop (`NarrativeTimelineDriver`).
 * - Zero per-frame React renders during scrolling: continuous progress updates the hairline
 *   progress rail directly via `scrollRuntime` DOM refs, while React updates only on discrete
 *   chapter/sub-beat crossings.
 * - Supports seamless `HERO -> NARRATIVE_RAIL <-> FREE_INSPECT -> RE_DOCKING -> ATLAS`
 *   handoffs, deep-link hashes, browser Back/Forward, keyboard scrubbing, and reduced motion.
 */
export function CinematicJourney({ isSceneReady }: CinematicJourneyProps) {
  const scrollWrapperRef = useRef<HTMLDivElement>(null);
  const scrollContentRef = useRef<HTMLDivElement>(null);

  const narrativeMode = useNarrativeStore((s) => s.narrativeMode);
  const activeChapterId = useNarrativeStore((s) => s.activeChapterId);
  const activeSubBeatId = useNarrativeStore((s) => s.activeSubBeatId);
  const pendingTransitionLabel = useNarrativeStore((s) => s.pendingTransitionLabel);
  const seekRequest = useNarrativeStore((s) => s.seekRequest);
  const cinematicReferenceSex = useNarrativeStore((s) => s.cinematicReferenceSex);

  const enterFreeInspect = useNarrativeStore((s) => s.enterFreeInspect);
  const resumeJourney = useNarrativeStore((s) => s.resumeJourney);
  const jumpToChapter = useNarrativeStore((s) => s.jumpToChapter);
  const requestScrollToProgress = useNarrativeStore((s) => s.requestScrollToProgress);
  const setUserPausedCardiac = useNarrativeStore((s) => s.setUserPausedCardiac);
  const setCinematicReferenceSex = useNarrativeStore((s) => s.setCinematicReferenceSex);

  const reducedMotion = useLayerStore((s) => s.reducedMotion);
  const enterExplorer = useObservatoryStore((s) => s.enterExplorer);
  const viewportWidth = useObservatoryStore((s) => s.viewportWidth);

  const cardiacPlaying = useSimulationStore((s) => s.playing);
  const cardiacPhaseId = useSimulationStore((s) => s.activePhaseId);
  const setCardiacPlaying = useSimulationStore((s) => s.setPlaying);

  const activeChapter = useMemo(
    () => CHAPTER_BY_ID.get(activeChapterId) ?? CINEMATIC_CHAPTERS[0]!,
    [activeChapterId],
  );
  const activeSubBeat = useMemo(
    () =>
      activeChapter.subBeats.find((b) => b.id === activeSubBeatId) ?? activeChapter.subBeats[0]!,
    [activeChapter, activeSubBeatId],
  );

  // Initialize Lenis smooth scroll host (ticked by R3F single RAF loop; native fallback in reducedMotion)
  useEffect(() => {
    const wrapper = scrollWrapperRef.current;
    const content = scrollContentRef.current;
    if (!wrapper || !content) return;

    const readProgressFromDom = () => {
      const maxScroll = Math.max(1, wrapper.scrollHeight - wrapper.clientHeight);
      const next = Math.max(0, Math.min(1, wrapper.scrollTop / maxScroll));
      scrollRuntime.rawProgress = next;
      scrollRuntime.scrollEventCount++;
      // Keep Lenis synchronized if the user drags the native scrollbar or an external tool sets scrollTop
      if (
        scrollRuntime.lenis &&
        Math.abs(wrapper.scrollTop - scrollRuntime.lenis.animatedScroll) > 12
      ) {
        scrollRuntime.lenis.scrollTo(wrapper.scrollTop, { immediate: true, force: true });
      }
    };

    // Restore preserved progress on remount
    const initialP = useNarrativeStore.getState().savedJourneyProgress;
    const initialMax = Math.max(1, wrapper.scrollHeight - wrapper.clientHeight);
    if (initialP > 0) {
      wrapper.scrollTop = Math.round(initialP * initialMax);
      setScrollProgressImmediate(initialP);
    }

    let lenis: Lenis | null = null;
    if (!reducedMotion) {
      lenis = new Lenis({
        wrapper,
        content,
        autoRaf: false,
        lerp: 0.12,
        smoothWheel: true,
        wheelMultiplier: 0.95,
        touchMultiplier: 1.35,
        syncTouch: false,
      });
      lenis.on('scroll', () => {
        readProgressFromDom();
      });
      scrollRuntime.lenis = lenis;
    } else {
      scrollRuntime.lenis = null;
    }

    wrapper.addEventListener('scroll', readProgressFromDom, { passive: true });

    // Forward wheel gestures over the 3D viewport into the scroll track when on NARRATIVE_RAIL / HERO
    // (never hijack when FREE_INSPECT is active, inside a scrollable panel, or inside a modal!)
    const onWindowWheel = (e: WheelEvent) => {
      const mode = useNarrativeStore.getState().narrativeMode;
      if (mode === 'FREE_INSPECT' || mode === 'ATLAS' || e.ctrlKey || e.defaultPrevented || e.target === wrapper) return;

      const target = e.target as HTMLElement | null;
      if (
        target?.closest('.observatory-scroll') ||
        target?.closest('dialog') ||
        target?.closest('[role="listbox"]')
      ) {
        return;
      }

      // On HERO desktop, allow natural scrolling anywhere to enter the journey smoothly
      const maxScroll = Math.max(1, wrapper.scrollHeight - wrapper.clientHeight);
      const baseTop = lenis ? lenis.targetScroll : wrapper.scrollTop;
      const nextTop = Math.max(0, Math.min(maxScroll, baseTop + e.deltaY));
      if (lenis) {
        lenis.scrollTo(nextTop, { immediate: false });
      } else {
        wrapper.scrollTop = nextTop;
        readProgressFromDom();
      }
    };

    // Touch swipe vertical scrolling over the 3D canvas on mobile during NARRATIVE_RAIL / HERO
    let touchStartY = 0;
    let touchStartX = 0;
    let touchActive = false;
    let touchDecidedVertical = false;

    const onTouchStart = (e: TouchEvent) => {
      const mode = useNarrativeStore.getState().narrativeMode;
      if (mode === 'FREE_INSPECT' || mode === 'ATLAS') return;
      if (e.touches.length !== 1) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('button, a, input, select, .observatory-scroll, dialog')) return;
      const t = e.touches[0]!;
      touchStartX = t.clientX;
      touchStartY = t.clientY;
      touchActive = true;
      touchDecidedVertical = false;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!touchActive || e.touches.length !== 1) return;
      const t = e.touches[0]!;
      const dx = t.clientX - touchStartX;
      const dy = t.clientY - touchStartY;
      if (!touchDecidedVertical && Math.hypot(dx, dy) > 8) {
        touchDecidedVertical = Math.abs(dy) >= Math.abs(dx) * 0.9;
        if (!touchDecidedVertical) {
          touchActive = false;
          return;
        }
      }
      if (touchDecidedVertical) {
        const deltaY = touchStartY - t.clientY;
        touchStartY = t.clientY;
        const maxScroll = Math.max(1, wrapper.scrollHeight - wrapper.clientHeight);
        wrapper.scrollTop = Math.max(0, Math.min(maxScroll, wrapper.scrollTop + deltaY * 1.45));
        readProgressFromDom();
      }
    };

    const onTouchEnd = () => {
      touchActive = false;
      touchDecidedVertical = false;
    };

    // Keyboard scroll accessibility (PageDown/PageUp/ArrowDown/ArrowUp/Home/End)
    const onKeyDown = (e: KeyboardEvent) => {
      const mode = useNarrativeStore.getState().narrativeMode;
      if (mode === 'FREE_INSPECT' || mode === 'ATLAS') return;
      const target = e.target as HTMLElement | null;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        target?.closest('dialog, .observatory-scroll')
      ) {
        return;
      }

      const maxScroll = Math.max(1, wrapper.scrollHeight - wrapper.clientHeight);
      const vh = wrapper.clientHeight || window.innerHeight;
      let nextTop: number | null = null;

      if (e.key === 'PageDown') {
        nextTop = Math.min(maxScroll, wrapper.scrollTop + vh * 0.82);
      } else if (e.key === 'PageUp') {
        nextTop = Math.max(0, wrapper.scrollTop - vh * 0.82);
      } else if (e.key === 'ArrowDown') {
        nextTop = Math.min(maxScroll, wrapper.scrollTop + vh * 0.28);
      } else if (e.key === 'ArrowUp') {
        nextTop = Math.max(0, wrapper.scrollTop - vh * 0.28);
      } else if (e.key === 'Home') {
        nextTop = 0;
      } else if (e.key === 'End') {
        nextTop = maxScroll;
      }

      if (nextTop !== null) {
        e.preventDefault();
        if (lenis) {
          lenis.scrollTo(nextTop, { immediate: false });
        } else {
          wrapper.scrollTop = nextTop;
          readProgressFromDom();
        }
      }
    };

    // Browser Back / Forward hash navigation
    const onHashChange = () => {
      const matched = resolveChapterByIdOrAlias(window.location.hash);
      if (!window.location.hash) {
        useNarrativeStore.getState().requestScrollToProgress(0, true);
      } else if (matched && matched.id !== useNarrativeStore.getState().activeChapterId) {
        jumpToChapter(matched.id, reducedMotion);
      }
    };

    window.addEventListener('wheel', onWindowWheel, { passive: true });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('hashchange', onHashChange);

    return () => {
      wrapper.removeEventListener('scroll', readProgressFromDom);
      window.removeEventListener('wheel', onWindowWheel);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('hashchange', onHashChange);
      if (lenis) {
        lenis.destroy();
        if (scrollRuntime.lenis === lenis) {
          scrollRuntime.lenis = null;
        }
      }
    };
  }, [reducedMotion, jumpToChapter]);

  // Execute programmatic scroll seek requests (chapter jump, Begin the Journey, deep links)
  useEffect(() => {
    if (!seekRequest) return;
    const wrapper = scrollWrapperRef.current;
    if (!wrapper) return;

    const maxScroll = Math.max(1, wrapper.scrollHeight - wrapper.clientHeight);
    const targetTop = Math.round(seekRequest.progress * maxScroll);
    const immediate = seekRequest.instant || reducedMotion;

    if (scrollRuntime.lenis && !immediate) {
      scrollRuntime.lenis.scrollTo(targetTop, { duration: 1.05 });
    } else {
      wrapper.scrollTop = targetTop;
      setScrollProgressImmediate(seekRequest.progress);
    }
  }, [seekRequest, reducedMotion]);

  // Pause Lenis scroll updates while in FREE_INSPECT so orbit zoom never scrubs the story
  useEffect(() => {
    const lenis = scrollRuntime.lenis;
    if (!lenis) return;
    if (narrativeMode === 'FREE_INSPECT') {
      lenis.stop();
    } else {
      lenis.start();
    }
  }, [narrativeMode]);

  const isHeroOpening = narrativeMode === 'HERO';
  const isFreeInspect = narrativeMode === 'FREE_INSPECT';
  const isMobile = viewportWidth < 1024;
  const isCardiacChapter = activeChapter.id === 'rhythm-of-life';
  const cardiacPhaseLabel = CARDIAC_PHASE_METADATA[cardiacPhaseId].shortLabel;

  const handleOpenInAtlas = () => {
    enterExplorer({ openLeftDock: viewportWidth >= 1280 });
  };

  const handleInspectFeatured = () => {
    enterFreeInspect();
    navigateToStructure(activeChapter.featuredStructureId, {
      focusCamera: true,
      openInspector: true,
      stayInFreeInspect: true,
    });
  };

  return (
    <>
      {/* Native Scrollable Journey Track (pointer-events-none so 3D canvas stays directly interactive!) */}
      <div
        ref={scrollWrapperRef}
        tabIndex={0}
        role="region"
        data-testid="cinematic-scroll-host"
        aria-label="HUMAN Cinematic Journey Scroll Timeline"
        className="fixed inset-y-0 right-0 w-3 overflow-y-auto focus-visible:outline"
        inert={isFreeInspect}
        style={{
          zIndex: 'var(--z-narrative-rail)',
          scrollbarWidth: 'thin',
        }}
      >
        <div
          ref={scrollContentRef}
          style={{ height: `${TOTAL_TRACK_HEIGHT_VH}dvh` }}
          className="relative w-full"
        >
          {/* Accessible semantic chapter landmark anchors for keyboard/screen-reader navigation */}
          {CINEMATIC_CHAPTERS.map((ch) => (
            <section
              key={ch.id}
              id={ch.id}
              aria-label={`Chapter ${ch.numberLabel}: ${ch.title}`}
              className="sr-only"
              style={{
                position: 'absolute',
                top: `${Math.round(ch.startProgress * 100)}%`,
                height: `${Math.round((ch.endProgress - ch.startProgress) * 100)}%`,
              }}
            >
              <h2>
                Chapter {ch.numberLabel}: {ch.title} — {ch.subtitle}
              </h2>
              <p>{ch.description}</p>
            </section>
          ))}
        </div>
      </div>

      {/* Chapter 01 Opening: Existing Iconic Nocturne Observatory Hero */}
      <AnimatePresence mode="wait">
        {isHeroOpening && <CinematicHero key="journey-hero" isSceneReady={isSceneReady} />}
      </AnimatePresence>

      {/* Active Editorial Narrative Rail (Chapters 01–05 during NARRATIVE_RAIL / RE_DOCKING) */}
      <AnimatePresence mode="wait">
        {!isHeroOpening && !isFreeInspect && (
          <motion.div
            key="narrative-editorial-hud"
            data-testid="narrative-editorial-hud"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: MOTION_TRANSITION.panelExit }}
            transition={MOTION_TRANSITION.panelEnter}
            className="pointer-events-none fixed inset-0"
            style={{ zIndex: 'var(--z-narrative-rail)' }}
          >
            {/* Subtle contrast scrim strictly behind the typography column (never dims the 3D specimen!) */}
            <div aria-hidden="true" className="hero-left-scrim pointer-events-none fixed inset-0" />

            {/* Desktop Left Editorial Column (vertically centered cleanly below 52px header) / Mobile Lower Card */}
            <div className="fixed inset-x-3 bottom-3 flex flex-col justify-end lg:top-[calc(var(--header-height)+1.25rem)] lg:right-auto lg:bottom-6 lg:left-10 lg:w-[390px] lg:justify-center xl:left-14 xl:w-[420px]">
              <AnimatePresence mode="wait">
                <motion.article
                  key={`${activeChapter.id}-${activeSubBeat.id}`}
                  data-testid="narrative-chapter-card"
                  initial={reducedMotion ? false : { opacity: 0.4, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, transition: { duration: reducedMotion ? 0 : 0.12 } }}
                  transition={reducedMotion ? { duration: 0 } : { duration: 0.27 }}
                  className="observatory-scroll pointer-events-auto space-y-3 rounded-2xl border p-4 lg:space-y-4 lg:border-0 lg:bg-transparent lg:p-0"
                  style={{
                    backgroundColor: isMobile ? 'var(--surface-panel-solid)' : 'transparent',
                    borderColor: isMobile ? 'var(--border-subtle)' : 'transparent',
                  }}
                >
                  {/* Chapter Index + Biological Scale Kicker */}
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span
                      className="tabular-telemetry inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-medium"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        backgroundColor: 'var(--surface-panel-solid)',
                        color: activeChapter.accentCssVar,
                      }}
                    >
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: activeChapter.accentCssVar }}
                      />
                      <span>{activeSubBeat.kicker}</span>
                    </span>
                    <span
                      className="tabular-telemetry text-[10px]"
                      style={{ color: 'var(--ink-tertiary)' }}
                    >
                      {activeChapter.scaleLabel}
                    </span>
                  </div>

                  {/* Editorial Display Headline */}
                  <h2
                    data-testid="narrative-headline"
                    className="font-editorial m-0 font-normal tracking-[-0.02em]"
                    style={{
                      fontSize: isMobile ? '1.5rem' : 'clamp(1.9rem, 2.8vw, 2.75rem)',
                      lineHeight: 1.06,
                      color: 'var(--ink-primary)',
                    }}
                  >
                    {activeSubBeat.headline}
                  </h2>

                  {/* Concise Verified Scientific Narrative */}
                  <p
                    className="m-0 max-w-[40ch] text-xs leading-relaxed sm:text-sm"
                    style={{ color: 'var(--ink-secondary)' }}
                  >
                    {activeSubBeat.body}
                  </p>

                  {/* Scale Continuity Transparency Note (where independent reference datasets change scale) */}
                  {activeChapter.scaleTransitionNote && (
                    <p
                      className="m-0 hidden border-l-2 pl-2.5 text-[11px] leading-snug lg:block"
                      style={{
                        borderColor: activeChapter.accentCssVar,
                        color: 'var(--ink-tertiary)',
                      }}
                    >
                      {activeChapter.scaleTransitionNote}
                    </p>
                  )}

                  {/* Grounded Scientific Fact Bar + Living Heart Live Readout */}
                  <div
                    className="flex flex-wrap items-center justify-between gap-2 border-t pt-2.5 text-[11px]"
                    style={{ borderColor: 'var(--border-hairline)' }}
                  >
                    <div>
                      <span style={{ color: 'var(--ink-tertiary)' }}>{activeSubBeat.factLabel}: </span>
                      <strong
                        className="tabular-telemetry font-medium"
                        style={{ color: 'var(--ink-primary)' }}
                      >
                        {activeSubBeat.factValue}
                      </strong>
                    </div>

                    {isCardiacChapter && (
                      <button
                        type="button"
                        data-testid="journey-cardiac-toggle"
                        aria-pressed={cardiacPlaying}
                        onClick={() => {
                          const next = !cardiacPlaying;
                          setCardiacPlaying(next);
                          setUserPausedCardiac(!next);
                        }}
                        className="obs-btn px-2 py-1 text-[10px]"
                      >
                        {cardiacPlaying ? (
                          <Pause className="h-3 w-3" aria-hidden="true" />
                        ) : (
                          <Play className="h-3 w-3" aria-hidden="true" />
                        )}
                        <Heart className="h-3 w-3" aria-hidden="true" style={{ color: 'var(--accent-cardio)' }} />
                        <span>{cardiacPhaseLabel}</span>
                      </button>
                    )}
                  </div>

                  {/* Reference Body Switcher for Full-Body Chapters (Ch 01–02) + Source Disclosure */}
                  {activeChapter.mode === 'full-body-male' && (
                    <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px]">
                      <span style={{ color: 'var(--ink-tertiary)' }}>Reference Body:</span>
                      <div
                        className="inline-flex rounded-lg border p-0.5"
                        style={{
                          backgroundColor: 'var(--surface-panel-solid)',
                          borderColor: 'var(--border-hairline)',
                        }}
                      >
                        {(['male', 'female'] as const).map((sex) => {
                          const active = cinematicReferenceSex === sex;
                          return (
                            <button
                              key={sex}
                              type="button"
                              data-testid={`journey-sex-${sex}`}
                              aria-pressed={active}
                              onClick={() => setCinematicReferenceSex(sex)}
                              className="rounded-md px-2 py-0.5 text-[10px] font-medium capitalize transition-colors"
                              style={{
                                backgroundColor: active ? 'var(--accent-bio-surface)' : 'transparent',
                                color: active ? 'var(--accent-bio)' : 'var(--ink-secondary)',
                              }}
                            >
                              {sex}
                            </button>
                          );
                        })}
                      </div>
                      {cinematicReferenceSex === 'female' && (
                        <span className="text-[10px]" style={{ color: 'var(--ink-tertiary)' }}>
                          HuBMAP HRA United Female v1.10 · Ch 03–08 use shared/independent datasets
                        </span>
                      )}
                    </div>
                  )}

                  {/* Intentional Interaction Actions (Free Inspect / Landmark / Full Atlas) */}
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      data-testid="inspect-this-anatomy-btn"
                      onClick={() => enterFreeInspect()}
                      className="obs-btn-primary touch-target px-4 py-2 text-xs"
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Inspect this anatomy</span>
                    </button>

                    <button
                      type="button"
                      data-testid="journey-open-atlas-btn"
                      onClick={handleOpenInAtlas}
                      className="obs-btn-secondary touch-target px-3.5 py-2 text-xs"
                    >
                      <span>
                        {activeChapter.index === CINEMATIC_CHAPTERS.length - 1
                          ? 'Enter Full Atlas'
                          : 'Open Atlas'}
                      </span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      data-testid="journey-inspect-landmark-btn"
                      onClick={handleInspectFeatured}
                      className="obs-btn hidden px-2.5 py-1.5 text-[11px] xl:inline-flex"
                    >
                      <Compass className="h-3 w-3" aria-hidden="true" />
                      <span>{activeChapter.featuredStructureLabel}</span>
                    </button>
                  </div>

                  {/* Optional Deep Micro/Tissue Exploration Branches */}
                  {activeChapter.optionalBranches && activeChapter.optionalBranches.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {activeChapter.optionalBranches.map((branch) => (
                        <button
                          key={branch.label}
                          type="button"
                          onClick={() => {
                            if (branch.targetPhysiologyModule) {
                              launchPhysiologyStudio(branch.targetPhysiologyModule, {
                                microScene: branch.targetMicroScene,
                                moleculeId: branch.targetMoleculeId,
                              });
                              return;
                            }
                            enterExplorer({ openLeftDock: false });
                            if (branch.targetMicroScene) {
                              useMicroStore.getState().setActiveMicroScene(branch.targetMicroScene);
                            }
                            if (branch.targetMoleculeId) {
                              useMicroStore.getState().setActiveMoleculeId(branch.targetMoleculeId);
                            }
                            useLayerStore.getState().setActiveMode(branch.targetMode);
                            if (branch.selectStructureId) {
                              navigateToStructure(branch.selectStructureId, { focusCamera: false });
                            }
                          }}
                          className="obs-btn px-2.5 py-1 text-[11px]"
                          title={branch.description}
                        >
                          <span>Branch: {branch.label}</span>
                          <ArrowRight className="h-3 w-3" aria-hidden="true" />
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Compact Scientific Source Attribution */}
                  <div
                    className="hidden flex-wrap items-center gap-x-3 gap-y-1 text-[10px] lg:flex"
                    style={{ color: 'var(--ink-tertiary)' }}
                  >
                    {activeChapter.sources.map((src) => (
                      <span key={src.label}>
                        <strong style={{ color: 'var(--ink-secondary)', fontWeight: 500 }}>
                          {src.label}
                        </strong>{' '}
                        · {src.detail}
                      </span>
                    ))}
                  </div>
                  {isMobile && activeChapter.scaleTransitionNote && (
                    <details className="text-xs leading-relaxed">
                      <summary className="min-h-10 cursor-pointer py-2 font-medium">
                        About this scale and specimen
                      </summary>
                      {activeChapter.scaleTransitionNote}
                    </details>
                  )}
                </motion.article>
              </AnimatePresence>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Hairline Cinematic Chapter Progress Rail (Desktop Right Edge / Mobile Top Strip) */}
      {!isFreeInspect && (
        <nav
          aria-label="Cinematic Story Chapters"
          data-testid="journey-chapter-rail"
          className={`pointer-events-auto fixed flex items-center gap-2 ${
            isMobile
              ? 'top-[calc(var(--header-height)+0.5rem)] right-3 left-3 justify-between rounded-full border px-3 py-1.5'
              : 'top-1/2 right-5 -translate-y-1/2 flex-col items-end gap-3'
          }`}
          style={{
            zIndex: 'var(--z-hud-chrome)',
            backgroundColor: isMobile ? 'var(--surface-panel-solid)' : 'transparent',
            borderColor: isMobile ? 'var(--border-hairline)' : 'transparent',
          }}
        >
          {!isMobile && (
            <div className="mb-1 flex items-center gap-2 text-[10px]">
              <span
                ref={(el) => {
                  scrollRuntime.progressPctEl = el;
                }}
                data-testid="journey-progress-pct"
                className="tabular-telemetry"
                style={{ color: 'var(--ink-tertiary)' }}
              >
                0%
              </span>
              <div
                aria-hidden="true"
                className="relative h-20 w-[2px] overflow-hidden rounded-full"
                style={{ backgroundColor: 'var(--border-hairline)' }}
              >
                <div
                  ref={(el) => {
                    scrollRuntime.progressBarEl = el;
                  }}
                  className="h-full w-full origin-top rounded-full"
                  style={{
                    backgroundColor: activeChapter.accentCssVar,
                    transform: 'scaleY(0.01)',
                  }}
                />
              </div>
            </div>
          )}

          <ol className={`m-0 flex list-none p-0 ${isMobile ? 'items-center gap-1.5' : 'flex-col items-end gap-1.5'}`}>
            {CINEMATIC_CHAPTERS.map((ch) => {
              const isCurrent = ch.id === activeChapter.id;
              return (
                <li key={ch.id}>
                  <button
                    type="button"
                    data-testid={`journey-chapter-btn-${ch.id}`}
                    aria-current={isCurrent ? 'step' : undefined}
                    onClick={() => {
                      if (!isCurrent) window.history.pushState(null, '', '#' + ch.id);
                      if (ch.index === 0) {
                        requestScrollToProgress(0, reducedMotion);
                      } else {
                        jumpToChapter(ch.id, reducedMotion);
                      }
                    }}
                    className="group flex items-center gap-2 rounded-full px-2 py-1 text-right text-[11px] transition-colors"
                    style={{
                      backgroundColor: isCurrent ? 'var(--surface-panel-solid)' : 'transparent',
                      border: isCurrent
                        ? '1px solid var(--border-subtle)'
                        : '1px solid transparent',
                      color: isCurrent ? 'var(--ink-primary)' : 'var(--ink-tertiary)',
                    }}
                  >
                    <span className="sr-only">Chapter </span>
                    {!isMobile && (
                      <span
                        className={`text-[11px] transition-opacity ${
                          isCurrent
                            ? 'hidden opacity-100 font-medium xl:inline'
                            : 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100'
                        }`}
                      >
                        {ch.title}
                      </span>
                    )}
                    <span
                      className="tabular-telemetry text-[10px] font-medium"
                      style={{ color: isCurrent ? ch.accentCssVar : 'var(--ink-tertiary)' }}
                    >
                      {ch.numberLabel}
                    </span>
                    {isMobile && <span className="sr-only"> {ch.title}</span>}
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full transition-transform"
                      style={{
                        backgroundColor: isCurrent ? ch.accentCssVar : 'var(--border-strong)',
                        transform: isCurrent ? 'scale(1.3)' : 'scale(1)',
                      }}
                    />
                  </button>
                </li>
              );
            })}
          </ol>

          {isMobile && (
            <button
              type="button"
              onClick={handleOpenInAtlas}
              className="text-[10px] font-medium"
              style={{ color: 'var(--accent-bio)' }}
            >
              Atlas
            </button>
          )}
        </nav>
      )}

      {/* Subtle Non-Blocking Asset Streaming Indicator During Rapid Cross-Chapter Scrubs */}
      {pendingTransitionLabel && !isFreeInspect && (
        <div
          role="status"
          data-testid="narrative-loading-pill"
          className="hud-solid-panel pointer-events-none fixed top-[calc(var(--header-height)+0.75rem)] left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full px-3.5 py-1.5 text-xs"
          style={{ zIndex: 'var(--z-modal)', color: 'var(--accent-bio)' }}
        >
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          <span>{pendingTransitionLabel}</span>
        </div>
      )}

      {/* Living Heart 3D Anatomy Labels inside Chapter 04 */}
      {isCardiacChapter && <CardiacAnatomyLabels />}

      {/* FREE INSPECT Contextual Floating Controls + Full Inspector Access */}
      {isFreeInspect && (
        <>
          <div
            data-testid="free-inspect-bar"
            role="region"
            aria-label="Free 3D Inspection Controls"
            className="hud-solid-panel pointer-events-auto fixed bottom-4 left-1/2 flex max-w-[calc(100vw-1.5rem)] -translate-x-1/2 items-center gap-2 rounded-full px-3 py-1.5 text-xs"
            style={{ zIndex: 'var(--z-hud-chrome)' }}
          >
            <span
              className="hidden items-center gap-1.5 pl-1.5 text-[11px] sm:inline-flex"
              style={{ color: 'var(--ink-secondary)' }}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: activeChapter.accentCssVar }}
              />
              <span>
                Free Inspect · Ch {activeChapter.numberLabel}
              </span>
            </span>

            <button
              type="button"
              data-testid="resume-journey-btn"
              onClick={() => {
                useSelectionStore.getState().selectStructure(null);
                useObservatoryStore.getState().setRightInspectorOpen(false);
                useObservatoryStore.getState().setMobileSheet('none');
                resumeJourney();
              }}
              className="obs-btn-primary touch-target px-3.5 py-1.5 text-xs"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Resume journey</span>
            </button>

            <button
              type="button"
              data-testid="free-inspect-atlas-btn"
              onClick={handleOpenInAtlas}
              className="obs-btn touch-target rounded-full px-3 py-1.5 text-xs"
            >
              <span>Open Full Atlas</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            {isCardiacChapter && (
              <button
                type="button"
                aria-pressed={cardiacPlaying}
                onClick={() => {
                  const next = !cardiacPlaying;
                  setCardiacPlaying(next);
                  setUserPausedCardiac(!next);
                }}
                className="obs-btn touch-target rounded-full px-2.5 py-1.5 text-xs"
              >
                {cardiacPlaying ? (
                  <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span className="hidden md:inline">{cardiacPlaying ? 'Pause' : 'Play'}</span>
              </button>
            )}
          </div>

          {/* Full verified Anatomical Inspector & Mobile Bottom Sheet available right inside Free Inspect! */}
          <StructureInspector />
          <MobileBottomSheet />
        </>
      )}

      {/* Reduced-Motion Accessible Next/Prev Chapter Step Controls */}
      {reducedMotion && !isHeroOpening && !isFreeInspect && (
        <div
          data-testid="reduced-motion-chapter-controls"
          className="hud-solid-panel pointer-events-auto fixed bottom-4 left-1/2 hidden -translate-x-1/2 items-center gap-2 rounded-full px-3 py-1.5 text-xs lg:flex"
          style={{ zIndex: 'var(--z-hud-chrome)' }}
        >
          <button
            type="button"
            disabled={activeChapter.index === 0}
            onClick={() => {
              const prev = CINEMATIC_CHAPTERS[activeChapter.index - 1];
              if (prev) {
                if (prev.index === 0) requestScrollToProgress(0, true);
                else jumpToChapter(prev.id, true);
              }
            }}
            className="obs-btn rounded-full px-3 py-1 text-[11px]"
          >
            Previous Chapter
          </button>
          <span className="tabular-telemetry px-1 text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
            {activeChapter.numberLabel} / {String(CINEMATIC_CHAPTERS.length).padStart(2, '0')}
          </span>
          <button
            type="button"
            disabled={activeChapter.index === CINEMATIC_CHAPTERS.length - 1}
            onClick={() => {
              const next = CINEMATIC_CHAPTERS[activeChapter.index + 1];
              if (next) jumpToChapter(next.id, true);
            }}
            className="obs-btn rounded-full px-3 py-1 text-[11px]"
          >
            Next Chapter
          </button>
        </div>
      )}
    </>
  );
}
