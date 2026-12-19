import { create } from 'zustand';
import { useNarrativeStore } from './useNarrativeStore';

export type ExperienceView = 'hero' | 'explorer';
export type TopNavSection = 'atlas' | 'journey' | 'physiology' | 'micro' | 'learning';
export type MobileSheetId =
  | 'none'
  | 'systems'
  | 'inspector'
  | 'tools'
  | 'chapters'
  | 'cardiac'
  | 'physiology'
  | 'micro';
export type MobileSheetDetent = 'peek' | 'half' | 'full';
export type BottomPopoverId = 'none' | 'dissection' | 'transparency' | 'section';

export interface ObservatoryUiState {
  experienceView: ExperienceView;
  activeNavSection: TopNavSection;
  leftDockOpen: boolean;
  rightInspectorOpen: boolean;
  focusMode: boolean;
  chapterDrawerOpen: boolean;
  physiologyPreviewOpen: boolean;
  searchPaletteOpen: boolean;
  inlineSearchOpen: boolean;
  activeBottomPopover: BottomPopoverId;
  mobileSheet: MobileSheetId;
  mobileSheetDetent: MobileSheetDetent;
  hoverDwellStructureId: string | null;
  viewportWidth: number;

  enterExplorer: (options?: { openChapters?: boolean; openLeftDock?: boolean }) => void;
  enterJourney: (chapterIdOrAlias?: string) => void;
  returnToHero: () => void;
  setActiveNavSection: (section: TopNavSection) => void;
  setLeftDockOpen: (open: boolean) => void;
  toggleLeftDock: () => void;
  setRightInspectorOpen: (open: boolean) => void;
  toggleRightInspector: () => void;
  setFocusMode: (enabled: boolean) => void;
  toggleFocusMode: () => void;
  setChapterDrawerOpen: (open: boolean) => void;
  setPhysiologyPreviewOpen: (open: boolean) => void;
  setSearchPaletteOpen: (open: boolean) => void;
  setInlineSearchOpen: (open: boolean) => void;
  setActiveBottomPopover: (id: BottomPopoverId) => void;
  toggleBottomPopover: (id: Exclude<BottomPopoverId, 'none'>) => void;
  setMobileSheet: (sheet: MobileSheetId, detent?: MobileSheetDetent) => void;
  setMobileSheetDetent: (detent: MobileSheetDetent) => void;
  setHoverDwellStructureId: (id: string | null) => void;
  setViewportWidth: (width: number) => void;
}

function getInitialViewportWidth(): number {
  if (typeof window === 'undefined') return 1440;
  return window.innerWidth;
}

function getInitialExperienceView(): ExperienceView {
  if (typeof window === 'undefined') return 'hero';
  const params = new URLSearchParams(window.location.search);
  if (
    params.get('view') === 'atlas' ||
    params.has('focus') ||
    params.has('mode') ||
    params.has('organ') ||
    params.has('physiology')
  ) {
    return 'explorer';
  }
  return 'hero';
}

export const useObservatoryStore = create<ObservatoryUiState>((set) => ({
  experienceView: getInitialExperienceView(),
  activeNavSection: 'atlas',
  leftDockOpen: getInitialViewportWidth() >= 1280,
  rightInspectorOpen: false,
  focusMode: false,
  chapterDrawerOpen: false,
  physiologyPreviewOpen: false,
  searchPaletteOpen: false,
  inlineSearchOpen: false,
  activeBottomPopover: 'none',
  mobileSheet: 'none',
  mobileSheetDetent: 'half',
  hoverDwellStructureId: null,
  viewportWidth: getInitialViewportWidth(),

  enterExplorer: (options) =>
    set((state) => {
      const wide = state.viewportWidth >= 1280;
      useNarrativeStore.getState().setNarrativeMode('ATLAS');
      return {
        experienceView: 'explorer',
        activeNavSection: options?.openChapters ? 'journey' : 'atlas',
        chapterDrawerOpen: Boolean(options?.openChapters),
        leftDockOpen: options?.openLeftDock ?? (wide && !options?.openChapters),
        physiologyPreviewOpen: false,
      };
    }),

  enterJourney: (chapterIdOrAlias) => {
    const nar = useNarrativeStore.getState();
    if (chapterIdOrAlias) {
      nar.jumpToChapter(chapterIdOrAlias, false);
    } else {
      const p = nar.savedJourneyProgress;
      nar.setNarrativeMode(p < 0.03 ? 'HERO' : 'NARRATIVE_RAIL');
      nar.requestScrollToProgress(p, true);
    }
    set({
      experienceView: 'hero',
      activeNavSection: 'journey',
      focusMode: false,
      chapterDrawerOpen: false,
      physiologyPreviewOpen: false,
      rightInspectorOpen: false,
      activeBottomPopover: 'none',
      mobileSheet: 'none',
    });
  },

  returnToHero: () => {
    useNarrativeStore.getState().jumpToChapter('architecture-of-life', true);
    set({
      experienceView: 'hero',
      activeNavSection: 'atlas',
      focusMode: false,
      chapterDrawerOpen: false,
      physiologyPreviewOpen: false,
      rightInspectorOpen: false,
      activeBottomPopover: 'none',
      mobileSheet: 'none',
    });
  },

  setActiveNavSection: (section) => set({ activeNavSection: section }),

  setLeftDockOpen: (open) =>
    set({
      leftDockOpen: open,
      chapterDrawerOpen: open ? false : undefined,
    }),

  toggleLeftDock: () =>
    set((state) => ({
      leftDockOpen: !state.leftDockOpen,
      chapterDrawerOpen: !state.leftDockOpen ? false : state.chapterDrawerOpen,
      focusMode: !state.leftDockOpen ? false : state.focusMode,
    })),

  setRightInspectorOpen: (open) => set({ rightInspectorOpen: open }),

  toggleRightInspector: () =>
    set((state) => ({
      rightInspectorOpen: !state.rightInspectorOpen,
      focusMode: !state.rightInspectorOpen ? false : state.focusMode,
    })),

  setFocusMode: (enabled) =>
    set((state) => ({
      focusMode: enabled,
      leftDockOpen: enabled ? false : state.viewportWidth >= 1280,
      rightInspectorOpen: enabled ? false : state.rightInspectorOpen,
      chapterDrawerOpen: false,
      activeBottomPopover: 'none',
    })),

  toggleFocusMode: () =>
    set((state) => {
      const next = !state.focusMode;
      return {
        focusMode: next,
        leftDockOpen: next ? false : state.viewportWidth >= 1280,
        rightInspectorOpen: next ? false : state.rightInspectorOpen,
        chapterDrawerOpen: false,
        activeBottomPopover: 'none',
      };
    }),

  setChapterDrawerOpen: (open) =>
    set((state) => ({
      chapterDrawerOpen: open,
      activeNavSection: open ? 'journey' : state.activeNavSection === 'journey' ? 'atlas' : state.activeNavSection,
      leftDockOpen: open ? false : state.leftDockOpen,
      physiologyPreviewOpen: false,
    })),

  setPhysiologyPreviewOpen: (open) =>
    set((state) => ({
      physiologyPreviewOpen: open,
      activeNavSection: open ? 'physiology' : state.activeNavSection === 'physiology' ? 'atlas' : state.activeNavSection,
    })),

  setSearchPaletteOpen: (open) => set({ searchPaletteOpen: open }),

  setInlineSearchOpen: (open) => set({ inlineSearchOpen: open }),

  setActiveBottomPopover: (id) => set({ activeBottomPopover: id }),

  toggleBottomPopover: (id) =>
    set((state) => ({
      activeBottomPopover: state.activeBottomPopover === id ? 'none' : id,
    })),

  setMobileSheet: (sheet, detent) =>
    set((state) => ({
      mobileSheet: sheet,
      mobileSheetDetent: detent ?? (sheet === 'none' ? state.mobileSheetDetent : 'half'),
      activeBottomPopover: 'none',
    })),

  setMobileSheetDetent: (detent) => set({ mobileSheetDetent: detent }),

  setHoverDwellStructureId: (id) => set({ hoverDwellStructureId: id }),

  setViewportWidth: (width) => set({ viewportWidth: width }),
}));
