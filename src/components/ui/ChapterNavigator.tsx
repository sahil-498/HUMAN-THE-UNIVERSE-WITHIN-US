import { ArrowRight, Compass, X } from 'lucide-react';
import { navigateToStructure } from '../../engine/navigateToStructure';
import { useCameraStore } from '../../store/useCameraStore';
import { useLayerStore } from '../../store/useLayerStore';
import { useObservatoryStore } from '../../store/useObservatoryStore';
import { useSelectionStore } from '../../store/useSelectionStore';

interface GuidedChapter {
  id: string;
  roman: string;
  title: string;
  scaleSpan: string;
  thesis: string;
  accentVar: string;
  actionLabel: string;
  onExplore: () => void;
}

/**
 * Reusable inner chapter navigator body shared between the desktop left drawer
 * and the mobile bottom sheet.
 */
export function ChapterNavigatorBody({ onAction }: { onAction?: () => void }) {
  const setActiveMode = useLayerStore((s) => s.setActiveMode);
  const requestPresetView = useCameraStore((s) => s.requestPresetView);
  const selectStructure = useSelectionStore((s) => s.selectStructure);
  const enterJourney = useObservatoryStore((s) => s.enterJourney);

  const chapters: GuidedChapter[] = [
    {
      id: 'prologue',
      roman: 'Prologue',
      title: 'The Living Architecture',
      scaleSpan: '1.75 m · Macro Organism',
      thesis: 'Survey the integrated skeletal, muscular, visceral, and vascular scaffold in full anatomical context.',
      accentVar: 'var(--accent-bio)',
      actionLabel: 'Frame Full Body',
      onExplore: () => {
        selectStructure(null);
        setActiveMode('full-body-male');
        requestPresetView('reset');
        onAction?.();
      },
    },
    {
      id: 'chapter-1',
      roman: 'Chapter I',
      title: 'The Tireless Engine',
      scaleSpan: '12 cm -> 8 mm · Deep Heart',
      thesis: 'Enter the internal four-chamber heart studio to inspect the mitral, tricuspid, aortic, and pulmonary valves.',
      accentVar: 'var(--accent-cardio)',
      actionLabel: 'Inspect Mitral Valve',
      onExplore: () => {
        navigateToStructure('HRA_VH_M_mitral_valve', { focusCamera: true });
        onAction?.();
      },
    },
    {
      id: 'chapter-2',
      roman: 'Chapter II',
      title: 'The Breath of Life',
      scaleSpan: '25 cm -> 1 mm · Deep Lungs',
      thesis: 'Explore bilateral bronchopulmonary segments and the pulmonary hilum guiding oxygen toward the blood-air barrier.',
      accentVar: 'var(--sys-respiratory)',
      actionLabel: 'Open Deep Lung Studio',
      onExplore: () => {
        selectStructure(null);
        setActiveMode('deep-organ', 'hra-lung-male');
        onAction?.();
      },
    },
    {
      id: 'chapter-3',
      roman: 'Chapter III',
      title: 'Electric Thought',
      scaleSpan: '18 cm -> 2 mm · Deep Brain',
      thesis: 'Examine 108 cortical and subcortical regions mapped from the Allen Human Brain Atlas.',
      accentVar: 'var(--accent-neural)',
      actionLabel: 'Inspect Corpus Callosum',
      onExplore: () => {
        navigateToStructure('HRA_Allen_corpus_callosum_L', { focusCamera: true });
        onAction?.();
      },
    },
    {
      id: 'chapter-4',
      roman: 'Chapter IV',
      title: 'The Oxygen Carrier',
      scaleSpan: '6.7 nm -> 1.25 Å · PDB 2DN1',
      thesis: 'Descend nine orders of magnitude onto the experimentally resolved human oxyhemoglobin heterotetramer.',
      accentVar: 'var(--accent-micro)',
      actionLabel: 'Inspect Hemoglobin α1',
      onExplore: () => {
        navigateToStructure('PDB2DN1_HBA1_Alpha1_Subunit', { focusCamera: true });
        onAction?.();
      },
    },
    {
      id: 'chapter-5',
      roman: 'Chapter V',
      title: 'Into the Bloodstream',
      scaleSpan: '24 µm -> 7.8 µm · Arteriole & RBC',
      thesis: 'Enter an illustrative arterial lumen carrying biconcave erythrocytes, neutrophils, and platelets.',
      accentVar: 'var(--accent-cardio)',
      actionLabel: 'Enter Bloodstream Studio',
      onExplore: () => {
        navigateToStructure('MICRO_BLOODSTREAM', { focusCamera: false });
        onAction?.();
      },
    },
    {
      id: 'chapter-6',
      roman: 'Chapter VI',
      title: 'The Cellular Universe',
      scaleSpan: '20 µm -> 100 nm · Cell & Mitochondrion',
      thesis: 'Explore 11 selectable organelles inside a generalized nucleated human cell and cutaway mitochondrion cristae.',
      accentVar: 'var(--accent-bio)',
      actionLabel: 'Open Nucleated Cell Studio',
      onExplore: () => {
        navigateToStructure('MICRO_NUCLEATED_CELL', { focusCamera: false });
        onAction?.();
      },
    },
    {
      id: 'chapter-7',
      roman: 'Chapter VII',
      title: 'The Code & Motor Within',
      scaleSpan: '2.0 nm -> 1.90 Å · PDB 1BNA & 8H9E',
      thesis: 'Inspect the synthetic right-handed B-DNA dodecamer (1BNA) and 2.53 Å human ATP synthase F1 (8H9E).',
      accentVar: 'var(--accent-micro)',
      actionLabel: 'Inspect B-DNA (1BNA)',
      onExplore: () => {
        navigateToStructure('PDB_1BNA_COMPLEX', { focusCamera: false });
        onAction?.();
      },
    },
    {
      id: 'chapter-8',
      roman: 'Histology',
      title: 'Cardiac Muscle Tissue',
      scaleSpan: '1.0 mm -> 20 µm · HPA IHC (2D)',
      thesis: 'Examine real normal human myocardium immunohistochemistry stained for Cardiac Troponin I (TNNI3).',
      accentVar: 'var(--sys-tissues)',
      actionLabel: 'Inspect Cardiac Histology',
      onExplore: () => {
        navigateToStructure('UBERON_0001133', { focusCamera: false });
        onAction?.();
      },
    },
  ];

  return (
    <div className="observatory-scroll flex-1 space-y-2 overflow-y-auto p-3.5 text-xs">
      <div
        className="space-y-2.5 rounded-lg border p-3 text-[11px] leading-relaxed"
        style={{
          backgroundColor: 'var(--surface-panel-subtle)',
          borderColor: 'var(--border-hairline)',
          color: 'var(--ink-secondary)',
        }}
      >
        <p className="m-0">
          Experience the continuous 8-chapter Powers-of-Ten scroll documentary or jump directly to any verified landmark below.
        </p>
        <button
          type="button"
          data-testid="launch-scroll-journey-btn"
          onClick={() => {
            enterJourney('architecture-of-life');
            onAction?.();
          }}
          className="obs-btn-primary w-full py-1.5 text-xs"
        >
          <Compass className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Launch Cinematic Scroll Journey</span>
        </button>
      </div>

      <div className="divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
        {chapters.map((ch) => (
          <article key={ch.id} className="space-y-2 py-3.5">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="flex items-center gap-2 font-medium" style={{ color: ch.accentVar }}>
                <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: ch.accentVar }} />
                <span>{ch.roman}</span>
              </span>
              <span className="tabular-telemetry text-[10px]" style={{ color: 'var(--ink-tertiary)' }}>
                {ch.scaleSpan}
              </span>
            </div>

            <h3 className="font-editorial text-base font-medium" style={{ color: 'var(--ink-primary)' }}>
              {ch.title}
            </h3>

            <p className="leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
              {ch.thesis}
            </p>

            <button
              type="button"
              data-testid={`chapter-jump-${ch.id}`}
              onClick={ch.onExplore}
              className="obs-btn mt-1 w-full justify-between px-3 py-1.5"
            >
              <span>{ch.actionLabel}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </article>
        ))}
      </div>
    </div>
  );
}

/**
 * Desktop Guided Exploration Chapter Navigator Drawer.
 */
export function ChapterNavigator() {
  const chapterDrawerOpen = useObservatoryStore((s) => s.chapterDrawerOpen);
  const setChapterDrawerOpen = useObservatoryStore((s) => s.setChapterDrawerOpen);
  const focusMode = useObservatoryStore((s) => s.focusMode);
  const viewportWidth = useObservatoryStore((s) => s.viewportWidth);

  if (focusMode || !chapterDrawerOpen || viewportWidth < 1024) return null;

  return (
    <aside
      aria-label="Guided Scientific Journey Chapters"
      data-testid="chapter-navigator"
      className="hud-solid-panel fixed top-[calc(var(--header-height)+0.625rem)] bottom-4 left-3 hidden w-[var(--rail-left-width)] flex-col overflow-hidden rounded-xl lg:flex"
      style={{ zIndex: 'var(--z-hud-chrome)' }}
    >
      <div
        className="flex items-center justify-between border-b px-3.5 py-2.5"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <div className="flex items-center gap-2">
          <Compass className="h-3.5 w-3.5" aria-hidden="true" style={{ color: 'var(--accent-bio)' }} />
          <h2 className="text-xs font-semibold tracking-wide" style={{ color: 'var(--ink-primary)' }}>
            Guided Journey
          </h2>
        </div>
        <button
          type="button"
          aria-label="Close Guided Journey Navigator"
          onClick={() => setChapterDrawerOpen(false)}
          className="flex h-6 w-6 items-center justify-center rounded-md transition-colors hover:bg-[var(--surface-control)]"
          style={{ color: 'var(--ink-tertiary)' }}
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      <ChapterNavigatorBody />
    </aside>
  );
}
