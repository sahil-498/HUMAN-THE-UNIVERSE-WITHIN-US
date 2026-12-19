import { create } from 'zustand';
import {
  CINEMATIC_CHAPTERS,
  getChapterLandingProgress,
  resolveChapterByIdOrAlias,
} from '../engine/cinematic/chapters';
import { scrollRuntime, setScrollProgressImmediate } from '../engine/cinematic/scrollRuntime';
import type { ChapterAtmosphereId, NarrativeMode } from '../engine/cinematic/types';

export interface ScrollSeekRequest {
  progress: number;
  instant: boolean;
  seq: number;
}

export interface NarrativeState {
  narrativeMode: NarrativeMode;
  activeChapterId: string;
  activeChapterIndex: number;
  activeSubBeatId: string;
  atmosphereId: ChapterAtmosphereId;
  /** Authoritatively preserved journey progress when detaching into FREE_INSPECT or ATLAS. */
  savedJourneyProgress: number;
  /** Reference body sex used for full-body cinematic Chapters 01–02 (disclosed cleanly in Ch 03–08). */
  cinematicReferenceSex: 'male' | 'female';
  /** True when user explicitly paused cardiac animation during Chapter 04 (respected on revisit). */
  userPausedCardiac: boolean;
  /** Optional transitional loading caption if an upcoming chapter bundle is still streaming. */
  pendingTransitionLabel: string | null;
  /** Monotonic seek request consumed by the single Lenis/native scroll host. */
  seekRequest: ScrollSeekRequest | null;

  setNarrativeMode: (mode: NarrativeMode) => void;
  commitDiscreteBoundary: (
    chapterId: string,
    chapterIndex: number,
    subBeatId: string,
    atmosphereId: ChapterAtmosphereId,
  ) => void;
  enterFreeInspect: () => void;
  resumeJourney: () => void;
  requestScrollToProgress: (progress: number, instant?: boolean) => void;
  jumpToChapter: (chapterIdOrAlias: string, instant?: boolean) => boolean;
  setUserPausedCardiac: (paused: boolean) => void;
  setPendingTransitionLabel: (label: string | null) => void;
  setCinematicReferenceSex: (sex: 'male' | 'female') => void;
}

let seekSeq = 1;

function detectInitialChapterFromUrl(): {
  chapterId: string;
  chapterIndex: number;
  subBeatId: string;
  atmosphereId: ChapterAtmosphereId;
  initialProgress: number;
  initialMode: NarrativeMode;
} {
  const first = CINEMATIC_CHAPTERS[0]!;
  if (typeof window === 'undefined') {
    return {
      chapterId: first.id,
      chapterIndex: 0,
      subBeatId: first.subBeats[0]!.id,
      atmosphereId: first.atmosphereId,
      initialProgress: 0,
      initialMode: 'HERO',
    };
  }

  const params = new URLSearchParams(window.location.search);
  const isDirectExplorer =
    params.get('view') === 'atlas' ||
    params.has('focus') ||
    params.has('mode') ||
    params.has('organ');
  if (isDirectExplorer) {
    return {
      chapterId: first.id,
      chapterIndex: 0,
      subBeatId: first.subBeats[0]!.id,
      atmosphereId: first.atmosphereId,
      initialProgress: 0,
      initialMode: 'ATLAS',
    };
  }

  const rawChapter = params.get('chapter') ?? window.location.hash;
  const matched = resolveChapterByIdOrAlias(rawChapter);
  if (matched) {
    const landing = getChapterLandingProgress(matched);
    setScrollProgressImmediate(landing);
    return {
      chapterId: matched.id,
      chapterIndex: matched.index,
      subBeatId: matched.subBeats[0]!.id,
      atmosphereId: matched.atmosphereId,
      initialProgress: landing,
      initialMode: matched.index === 0 && landing < 0.03 ? 'HERO' : 'NARRATIVE_RAIL',
    };
  }

  return {
    chapterId: first.id,
    chapterIndex: 0,
    subBeatId: first.subBeats[0]!.id,
    atmosphereId: first.atmosphereId,
    initialProgress: 0,
    initialMode: 'HERO',
  };
}

const init = detectInitialChapterFromUrl();

export const useNarrativeStore = create<NarrativeState>((set) => ({
  narrativeMode: init.initialMode,
  activeChapterId: init.chapterId,
  activeChapterIndex: init.chapterIndex,
  activeSubBeatId: init.subBeatId,
  atmosphereId: init.atmosphereId,
  savedJourneyProgress: init.initialProgress,
  cinematicReferenceSex: 'male',
  userPausedCardiac: false,
  pendingTransitionLabel: null,
  seekRequest:
    init.initialProgress > 0
      ? { progress: init.initialProgress, instant: true, seq: seekSeq++ }
      : null,

  setNarrativeMode: (narrativeMode) =>
    set((state) => {
      if (state.narrativeMode === narrativeMode) return state;
      scrollRuntime.discreteReactCommits++;
      return { narrativeMode };
    }),

  commitDiscreteBoundary: (activeChapterId, activeChapterIndex, activeSubBeatId, atmosphereId) =>
    set((state) => {
      if (
        state.activeChapterId === activeChapterId &&
        state.activeSubBeatId === activeSubBeatId &&
        state.atmosphereId === atmosphereId
      ) {
        return state;
      }
      scrollRuntime.discreteReactCommits++;
      return {
        activeChapterId,
        activeChapterIndex,
        activeSubBeatId,
        atmosphereId,
      };
    }),

  enterFreeInspect: () =>
    set((state) => {
      if (state.narrativeMode === 'FREE_INSPECT' || state.narrativeMode === 'ATLAS') {
        return state;
      }
      scrollRuntime.reDock.active = false;
      scrollRuntime.discreteReactCommits++;
      return {
        narrativeMode: 'FREE_INSPECT',
        savedJourneyProgress: scrollRuntime.smoothedProgress,
      };
    }),

  resumeJourney: () =>
    set((state) => {
      if (state.narrativeMode !== 'FREE_INSPECT') return state;
      scrollRuntime.discreteReactCommits++;
      return {
        narrativeMode: 'RE_DOCKING',
      };
    }),

  requestScrollToProgress: (progress, instant = false) => {
    const clamped = Math.max(0, Math.min(1, progress));
    if (instant) {
      setScrollProgressImmediate(clamped);
    }
    set({
      savedJourneyProgress: clamped,
      seekRequest: { progress: clamped, instant, seq: seekSeq++ },
    });
  },

  jumpToChapter: (chapterIdOrAlias, instant = false) => {
    const ch = resolveChapterByIdOrAlias(chapterIdOrAlias);
    if (!ch) return false;
    const targetProgress = getChapterLandingProgress(ch);
    if (instant) {
      setScrollProgressImmediate(targetProgress);
    }
    scrollRuntime.reDock.active = false;
    set({
      narrativeMode: ch.index === 0 && targetProgress < 0.03 ? 'HERO' : 'NARRATIVE_RAIL',
      activeChapterId: ch.id,
      activeChapterIndex: ch.index,
      activeSubBeatId: ch.subBeats[0]!.id,
      atmosphereId: ch.atmosphereId,
      savedJourneyProgress: targetProgress,
      seekRequest: { progress: targetProgress, instant, seq: seekSeq++ },
    });
    return true;
  },

  setUserPausedCardiac: (userPausedCardiac) => set({ userPausedCardiac }),
  setPendingTransitionLabel: (pendingTransitionLabel) => set({ pendingTransitionLabel }),
  setCinematicReferenceSex: (cinematicReferenceSex) => set({ cinematicReferenceSex }),
}));
