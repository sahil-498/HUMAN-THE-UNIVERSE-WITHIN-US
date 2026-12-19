import { ArrowDown, ArrowRight, Compass, Loader2 } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { navigateToStructure } from '../../engine/navigateToStructure';
import { useAtlasDataStore } from '../../store/useAtlasDataStore';
import { useLayerStore } from '../../store/useLayerStore';
import { useNarrativeStore } from '../../store/useNarrativeStore';
import { useObservatoryStore } from '../../store/useObservatoryStore';
import { MOTION_TRANSITION } from '../../styles/motion';

export interface CinematicHeroProps {
  isSceneReady: boolean;
}

const tutorialKey = 'human.tutorial.v1';
let seenThisSession = false;
const steps = [
  'Scroll through eight chapters, or choose Explore Anatomy to move freely in the atlas.',
  'In the atlas, drag to rotate. Pinch or use the wheel to zoom. Tap a structure to inspect it.',
  'Try the left femur. In Overview, change Reading level to see the same bone explained four ways.',
];

function firstStep() {
  if (seenThisSession) return -1;
  try {
    return localStorage.getItem(tutorialKey) === 'seen' ? -1 : 0;
  } catch {
    return 0;
  }
}

function markSeen() {
  seenThisSession = true;
  try { localStorage.setItem(tutorialKey, 'seen'); } catch { /* Private browsing */ }
}

function GettingStarted({ ready }: { ready: boolean }) {
  const [step, setStep] = useState(firstStep);
  const next = useRef<HTMLButtonElement>(null);
  const replay = useRef<HTMLButtonElement>(null);
  const last = step === steps.length - 1;
  useEffect(() => {
    if (!ready || step < 0) return;
    markSeen();
  }, [ready, step]);

  const skip = () => {
    markSeen();
    setStep(-1);
    requestAnimationFrame(() => replay.current?.focus({ preventScroll: true }));
  };

  if (step < 0) return (
    <div className="intro-guide">
      <p>Trace the ribs around the lungs, enter a beating heart, then follow oxygen into a red blood cell.</p>
      <button ref={replay} type="button" onClick={() => {
        setStep(0);
        requestAnimationFrame(() => next.current?.focus({ preventScroll: true }));
      }}>Replay tutorial</button>
    </div>
  );

  return (
    <section className="intro-guide" aria-label="Getting started" data-testid="first-visit-guide"
      onKeyDown={(event) => {
        if (event.key === 'Escape') { event.stopPropagation(); skip(); }
      }}>
      <div aria-live="polite" aria-atomic="true">
        <span className="tabular-telemetry">Tutorial · {step + 1} of {steps.length}</span>
        <p>{steps[step]}</p>
      </div>
      <div className="guide-actions">
        {step > 0 && <button type="button" onClick={() => {
          setStep(step - 1);
          if (step === 1) next.current?.focus();
        }}>Back</button>}
        <button type="button" ref={next} disabled={last && !ready} onClick={() => {
          if (!last) { setStep(step + 1); return; }
          navigateToStructure('FMA24475');
        }}>{last ? (ready ? 'Inspect left femur' : 'Loading atlas…') : 'Next tip'}
          <ArrowRight aria-hidden="true" size={15} />
        </button>
        <button type="button" onClick={skip}>Skip tutorial</button>
      </div>
    </section>
  );
}

/**
 * Full-viewport editorial museum entrance overlaid onto the live interactive 3D anatomy.
 * Asymmetric composition keeps the live human specimen unobstructed in the primary visual field
 * while offering clear scroll-journey and full-atlas entry points.
 */
export function CinematicHero({ isSceneReady }: CinematicHeroProps) {
  const coverage = useAtlasDataStore((s) => s.coverage);
  const dataStatus = useAtlasDataStore((s) => s.status);
  const bundleLoadStatus = useLayerStore((s) => s.bundleLoadStatus);
  const reducedMotion = useLayerStore((s) => s.reducedMotion);
  const enterExplorer = useObservatoryStore((s) => s.enterExplorer);
  const requestScrollToProgress = useNarrativeStore((s) => s.requestScrollToProgress);
  const setNarrativeMode = useNarrativeStore((s) => s.setNarrativeMode);
  const cinematicReferenceSex = useNarrativeStore((s) => s.cinematicReferenceSex);
  const setCinematicReferenceSex = useNarrativeStore((s) => s.setCinematicReferenceSex);

  const mapped3DCount = coverage?.totalStructuresWith3DGeometry ?? null;
  const loadingCount = Object.values(bundleLoadStatus).filter((v) => v === 'loading').length;

  return (
    <motion.div
      key="cinematic-hero"
      data-testid="cinematic-hero"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: MOTION_TRANSITION.panelExit }}
      transition={MOTION_TRANSITION.editorial}
      className="pointer-events-none fixed inset-0 flex flex-col justify-between"
      style={{ zIndex: 'var(--z-narrative-rail)' }}
    >
      {/* Subtle contrast scrim strictly behind the left typography rail (mobile: lower edge) */}
      <div aria-hidden="true" className="hero-left-scrim pointer-events-none fixed inset-0" />

      {/* Spacer for top minimal navigation bar */}
      <div className="h-14 shrink-0" />

      {/* Asymmetric Editorial Thesis Column */}
      <div className="relative flex flex-1 items-end px-5 pb-12 sm:px-10 lg:items-center lg:px-14 lg:pb-12 xl:px-20 hero-column">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={MOTION_TRANSITION.editorial}
          className="hero-copy pointer-events-auto"
        >
          <h1
            data-testid="hero-headline"
            className="font-editorial m-0 font-normal tracking-[-0.025em]"
            style={{
              fontSize: 'var(--text-hero)',
              lineHeight: 0.98,
              color: 'var(--ink-primary)',
            }}
          >
            <span className="hero-name">HUMAN</span>
            <span className="hero-title">THE UNIVERSE WITHIN</span>
          </h1>

          <GettingStarted ready={isSceneReady} />

          {/* Primary Actions */}
          <div className="hero-actions flex items-center gap-3">
            <button
              type="button"
              data-testid="hero-begin-journey-btn"
              onClick={() => {
                setNarrativeMode('NARRATIVE_RAIL');
                requestScrollToProgress(0.085, reducedMotion);
              }}
              className="obs-btn-primary touch-target px-5 py-2.5 sm:px-6 sm:py-3"
            >
              <Compass className="h-4 w-4" aria-hidden="true" />
              <span>Begin the Journey</span>
            </button>

            <button
              type="button"
              data-testid="hero-explore-anatomy-btn"
              onClick={() => enterExplorer({ openChapters: false })}
              className="obs-btn-secondary touch-target px-5 py-2.5 sm:px-6 sm:py-3"
            >
              <span>Explore Anatomy</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {/* Grounded Live Specimen Telemetry Line + Reference Body Toggle */}
          <div
            className="hero-data flex flex-wrap items-center gap-x-4 gap-y-2 text-xs"
            style={{ borderColor: 'var(--border-hairline)', color: 'var(--ink-tertiary)' }}
          >
            <div
              role="group"
              aria-label="Reference Anatomy Body"
              className="inline-flex items-center gap-0.5 rounded-lg border p-0.5"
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
                    data-testid={`hero-sex-${sex}`}
                    aria-pressed={active}
                    onClick={() => setCinematicReferenceSex(sex)}
                    className="rounded-md px-2.5 py-0.5 text-[11px] font-medium capitalize transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--accent-bio-surface)' : 'transparent',
                      color: active ? 'var(--accent-bio)' : 'var(--ink-secondary)',
                    }}
                  >
                    {sex} reference
                  </button>
                );
              })}
            </div>
            <span className="tabular-telemetry">
              <strong style={{ color: 'var(--ink-primary)', fontWeight: 500 }}>
                {mapped3DCount?.toLocaleString() ?? '…'}
              </strong>{' '}
              selectable structures
            </span>

          </div>
        </motion.div>
      </div>

      {/* Bottom Scroll Invitation + Accessible Readiness Status */}
      <div
        className="relative flex items-center justify-between px-5 pb-4 sm:px-10 lg:px-14 xl:px-20"
        style={{ paddingBottom: 'calc(1rem + var(--safe-bottom))' }}
      >
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-auto flex items-center gap-2 text-xs"
          style={{ color: 'var(--ink-tertiary)' }}
        >
          {!isSceneReady ? (
            <>
              <Loader2
                className="h-3.5 w-3.5 animate-spin"
                aria-hidden="true"
                style={{ color: 'var(--accent-bio)' }}
              />
              <span>
                {dataStatus === 'loading'
                  ? 'Indexing anatomical ontology…'
                  : loadingCount > 0
                    ? `Streaming anatomical geometry (${loadingCount})…`
                    : 'Initializing 3D observatory…'}
              </span>
            </>
          ) : (
            <span className="tabular-telemetry hidden sm:inline">
              BodyParts3D · HuBMAP HRA · RCSB PDB 2DN1
            </span>
          )}
        </div>

        <button
          type="button"
          data-testid="hero-scroll-enter-btn"
          onClick={() => {
            setNarrativeMode('NARRATIVE_RAIL');
            requestScrollToProgress(0.085, reducedMotion);
          }}
          aria-label="Scroll to Journey — Begin the Cinematic Journey"
          className="pointer-events-auto group flex items-center gap-2.5 rounded-full px-3 py-1.5 text-xs transition-colors"
          style={{ color: 'var(--ink-secondary)' }}
        >
          <span className="text-[11px] sm:text-xs">Scroll to Journey</span>
          <span
            aria-hidden="true"
            className="relative flex h-6 w-4 items-start justify-center overflow-hidden rounded-full border"
            style={{ borderColor: 'var(--border-strong)' }}
          >
            <span
              className="hero-scroll-line mt-1 block h-2 w-0.5 rounded-full"
              style={{ backgroundColor: 'var(--accent-bio)' }}
            />
          </span>
          <ArrowDown className="h-3.5 w-3.5 sm:hidden" aria-hidden="true" />
        </button>
      </div>
    </motion.div>
  );
}
