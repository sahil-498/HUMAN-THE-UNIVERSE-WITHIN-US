import { create } from 'zustand';

export interface SelectionState {
  hoveredStructureId: string | null;
  selectedStructureId: string | null;
  isolatedStructureId: string | null;
  /** Context behavior when isolating: 'ghost' keeps 11% shell, 'solo' hides everything else. */
  isolationContextMode: 'ghost' | 'solo';
  selectionHistory: string[];
  /** Polite screen-reader live status string updated ONLY on discrete user actions. */
  srAnnouncement: string;

  setHoveredStructure: (id: string | null) => void;
  selectStructure: (id: string | null, labelForSr?: string) => void;
  toggleIsolateSelected: (labelForSr?: string) => void;
  setIsolatedStructure: (id: string | null, labelForSr?: string) => void;
  setIsolationContextMode: (mode: 'ghost' | 'solo') => void;
  announce: (message: string) => void;
  clearAllSelection: () => void;
}

export const useSelectionStore = create<SelectionState>((set) => ({
  hoveredStructureId: null,
  selectedStructureId: null,
  isolatedStructureId: null,
  isolationContextMode: 'ghost',
  selectionHistory: [],
  srAnnouncement: '',

  setHoveredStructure: (id) =>
    set((state) => (state.hoveredStructureId === id ? state : { hoveredStructureId: id })),

  selectStructure: (id, labelForSr) =>
    set((state) => {
      if (!id) {
        return {
          selectedStructureId: null,
          isolatedStructureId: null,
          srAnnouncement: 'Cleared anatomical selection.',
        };
      }
      const history = state.selectionHistory.filter((item) => item !== id);
      history.push(id);
      if (history.length > 12) history.shift();

      return {
        selectedStructureId: id,
        selectionHistory: history,
        srAnnouncement: labelForSr
          ? `Selected ${labelForSr}.`
          : `Selected structure ${id}.`,
      };
    }),

  toggleIsolateSelected: (labelForSr) =>
    set((state) => {
      const target = state.selectedStructureId;
      if (!target) return state;
      const nextIso = state.isolatedStructureId === target ? null : target;
      return {
        isolatedStructureId: nextIso,
        srAnnouncement: nextIso
          ? `Isolated ${labelForSr ?? target}.`
          : 'Exited structure isolation.',
      };
    }),

  setIsolatedStructure: (id, labelForSr) =>
    set({
      isolatedStructureId: id,
      srAnnouncement: id
        ? `Isolated ${labelForSr ?? id}.`
        : 'Exited structure isolation.',
    }),

  setIsolationContextMode: (mode) => set({ isolationContextMode: mode }),

  announce: (message) => set({ srAnnouncement: message }),

  clearAllSelection: () =>
    set({
      hoveredStructureId: null,
      selectedStructureId: null,
      isolatedStructureId: null,
    }),
}));
