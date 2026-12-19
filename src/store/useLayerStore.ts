import { create } from 'zustand';
import type { AssetBundleEntry } from '../data/schema';
import { resolveExplicitQualityProfile, type QualityMode } from '../engine/adaptiveQuality';
import type { ClippingConfig, ClippingScope, SectionAxis } from '../engine/clipping';

export type ObservatoryMode =
  | 'full-body-male'
  | 'full-body-female'
  | 'deep-organ'
  | 'micro'
  | 'molecular';

export type QualityProfile = 'desktop-high' | 'balanced' | 'mobile';

export type BundleLoadStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface DissectionUndoEntry {
  type: 'hide' | 'show';
  structureIds: string[];
}

export interface LayerState {
  activeMode: ObservatoryMode;
  activeDeepOrganBundleId: string;
  bundleVisibility: Record<string, boolean>;
  bundleOpacity: Record<string, number>;
  bundleLoadStatus: Record<string, BundleLoadStatus>;
  bundleError: Record<string, string | undefined>;
  globalOpacity: number;
  xrayMode: boolean;
  explodedFactor: number;
  clipping: ClippingConfig;
  translucentIds: Record<string, boolean>;
  toggleTranslucency: (id: string) => void;
  hiddenStructureIds: Record<string, boolean>;
  dissectionUndoStack: DissectionUndoEntry[];
  dissectionRedoStack: DissectionUndoEntry[];
  qualityProfile: QualityProfile;
  qualityMode: QualityMode;
  reducedMotion: boolean;
  batchingEnabled: boolean;

  initializeFromManifest: (bundles: readonly AssetBundleEntry[]) => void;
  setActiveMode: (mode: ObservatoryMode, deepOrganBundleId?: string) => void;
  setBundleVisibility: (bundleId: string, visible: boolean) => void;
  toggleBundleVisibility: (bundleId: string) => void;
  setAllActiveModeBundlesVisible: (bundles: readonly AssetBundleEntry[], visible: boolean) => void;
  setBundleOpacity: (bundleId: string, opacity: number) => void;
  setGlobalOpacity: (opacity: number) => void;
  setXrayMode: (enabled: boolean) => void;
  toggleXrayMode: () => void;
  setExplodedFactor: (factor: number) => void;
  setClippingEnabled: (enabled: boolean) => void;
  setClippingAxis: (axis: SectionAxis) => void;
  setClippingOffset: (offset: number) => void;
  setClippingScope: (scope: ClippingScope) => void;
  toggleClippingInvert: () => void;
  showStructure: (id: string) => void;
  hideStructures: (ids: string[]) => void;
  hideStructure: (structureId: string) => void;
  undoDissection: () => void;
  redoDissection: () => void;
  restoreAllDissection: () => void;
  setBundleLoadStatus: (bundleId: string, status: BundleLoadStatus, errorMsg?: string) => void;
  setQualityProfile: (profile: QualityProfile) => void;
  setQualityMode: (mode: QualityMode) => void;
  setReducedMotion: (reduced: boolean) => void;
  setBatchingEnabled: (enabled: boolean) => void;
}

function detectInitialQuality(): QualityProfile {
  if (typeof window === 'undefined') return 'desktop-high';
  return window.innerWidth <= 768 ? 'mobile' : 'desktop-high';
}

function detectInitialReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export const useLayerStore = create<LayerState>((set) => ({
  activeMode: 'full-body-male',
  activeDeepOrganBundleId: 'hra-heart-male',
  bundleVisibility: {},
  bundleOpacity: {},
  bundleLoadStatus: {},
  bundleError: {},
  globalOpacity: 1.0,
  xrayMode: false,
  explodedFactor: 0.0,
  clipping: {
    enabled: false,
    axis: 'coronal',
    offset: 0.52,
    invert: false,
    scope: 'all',
  },
  translucentIds: {},
  toggleTranslucency: (id) => set(s => ({
    translucentIds: { ...s.translucentIds, [id]: !s.translucentIds[id] },
  })),
  hiddenStructureIds: {},
  dissectionUndoStack: [],
  dissectionRedoStack: [],
  qualityProfile: detectInitialQuality(),
  qualityMode: 'auto',
  reducedMotion: detectInitialReducedMotion(),
  batchingEnabled: true,

  initializeFromManifest: (bundles) =>
    set((state) => {
      const nextVis = { ...state.bundleVisibility };
      const nextOp = { ...state.bundleOpacity };
      for (const b of bundles) {
        if (nextVis[b.bundleId] === undefined) {
          nextVis[b.bundleId] = b.defaultVisible;
        }
        if (nextOp[b.bundleId] === undefined) {
          nextOp[b.bundleId] = b.bundleId === 'atlas-integumentary-female' ? 0.34 : 1.0;
        }
      }
      return { bundleVisibility: nextVis, bundleOpacity: nextOp };
    }),

  setActiveMode: (mode, deepOrganBundleId) =>
    set((state) => ({
      activeMode: mode,
      activeDeepOrganBundleId: deepOrganBundleId ?? state.activeDeepOrganBundleId,
      explodedFactor: 0,
      translucentIds: {},
      dissectionRedoStack: [],
      hiddenStructureIds: {},
      dissectionUndoStack: [],
      clipping: { ...state.clipping, enabled: false },
    })),

  setBundleVisibility: (bundleId, visible) =>
    set((state) => ({
      bundleVisibility: { ...state.bundleVisibility, [bundleId]: visible },
    })),

  toggleBundleVisibility: (bundleId) =>
    set((state) => ({
      bundleVisibility: {
        ...state.bundleVisibility,
        [bundleId]: !state.bundleVisibility[bundleId],
      },
    })),

  setAllActiveModeBundlesVisible: (bundles, visible) =>
    set((state) => {
      const nextVis = { ...state.bundleVisibility };
      for (const b of bundles) {
        if (b.mode === state.activeMode) {
          nextVis[b.bundleId] = visible;
        }
      }
      return { bundleVisibility: nextVis };
    }),

  setBundleOpacity: (bundleId, opacity) =>
    set((state) => ({
      bundleOpacity: {
        ...state.bundleOpacity,
        [bundleId]: Math.max(0.05, Math.min(1, opacity)),
      },
    })),

  setGlobalOpacity: (opacity) =>
    set({ globalOpacity: Math.max(0.08, Math.min(1, opacity)) }),

  setXrayMode: (enabled) => set({ xrayMode: enabled }),

  toggleXrayMode: () => set((state) => ({ xrayMode: !state.xrayMode })),

  setExplodedFactor: (factor) =>
    set({ explodedFactor: Math.max(0, Math.min(1, factor)) }),

  setClippingEnabled: (enabled) =>
    set((state) => ({ clipping: { ...state.clipping, enabled } })),

  setClippingAxis: (axis) =>
    set((state) => ({ clipping: { ...state.clipping, axis } })),

  setClippingOffset: (offset) =>
    set((state) => ({
      clipping: { ...state.clipping, offset: Math.max(0.02, Math.min(0.98, offset)) },
    })),

  setClippingScope: (scope) =>
    set((state) => ({
      clipping: { ...state.clipping, scope },
    })),

  toggleClippingInvert: () =>
    set((state) => ({
      clipping: { ...state.clipping, invert: !state.clipping.invert },
    })),

  hideStructure: (structureId) =>
    set((state) => {
      if (state.hiddenStructureIds[structureId]) return state;
      return {
        hiddenStructureIds: { ...state.hiddenStructureIds, [structureId]: true },
        dissectionUndoStack: [
          ...state.dissectionUndoStack,
          { type: 'hide', structureIds: [structureId] },
        ],
        dissectionRedoStack: [],
      };
    }),

  showStructure: (id) =>
    set((state) => {
      if (!state.hiddenStructureIds[id]) return state;
      const hiddenStructureIds = { ...state.hiddenStructureIds };
      delete hiddenStructureIds[id];
      return {
        hiddenStructureIds,
        dissectionUndoStack: [...state.dissectionUndoStack, { type: 'show', structureIds: [id] }],
        dissectionRedoStack: [],
      };
    }),

  hideStructures: (ids) =>
    set((state) => {
      const structureIds = ids.filter(id => !state.hiddenStructureIds[id]);
      if (!structureIds.length) return state;
      const hiddenStructureIds = { ...state.hiddenStructureIds };
      for (const id of structureIds) hiddenStructureIds[id] = true;
      return {
        hiddenStructureIds,
        dissectionUndoStack: [...state.dissectionUndoStack, { type: 'hide', structureIds }],
        dissectionRedoStack: [],
      };
    }),

  undoDissection: () =>
    set((state) => {
      const last = state.dissectionUndoStack[state.dissectionUndoStack.length - 1];
      if (!last) return state;
      const nextHidden = { ...state.hiddenStructureIds };
      for (const id of last.structureIds) {
        if (last.type === 'hide') delete nextHidden[id];
        else nextHidden[id] = true;
      }
      return {
        hiddenStructureIds: nextHidden,
        dissectionUndoStack: state.dissectionUndoStack.slice(0, -1),
        dissectionRedoStack: [...state.dissectionRedoStack, last],
      };
    }),

  redoDissection: () =>
    set((state) => {
      const last = state.dissectionRedoStack[state.dissectionRedoStack.length - 1];
      if (!last) return state;
      const nextHidden = { ...state.hiddenStructureIds };
      for (const id of last.structureIds) {
        if (last.type === 'hide') nextHidden[id] = true;
        else delete nextHidden[id];
      }
      return {
        hiddenStructureIds: nextHidden,
        dissectionUndoStack: [...state.dissectionUndoStack, last],
        dissectionRedoStack: state.dissectionRedoStack.slice(0, -1),
      };
    }),

  restoreAllDissection: () =>
    set({
      translucentIds: {},
      hiddenStructureIds: {},
      dissectionUndoStack: [],
      dissectionRedoStack: [],
      explodedFactor: 0,
      xrayMode: false,
      globalOpacity: 1.0,
    }),

  setBundleLoadStatus: (bundleId, status, errorMsg) =>
    set((state) => ({
      bundleLoadStatus: { ...state.bundleLoadStatus, [bundleId]: status },
      bundleError: { ...state.bundleError, [bundleId]: errorMsg },
    })),

  setQualityProfile: (profile) => set({ qualityProfile: profile }),
  setQualityMode: (mode) =>
    set((state) => ({
      qualityMode: mode,
      qualityProfile: resolveExplicitQualityProfile(mode) ?? state.qualityProfile,
    })),
  setReducedMotion: (reduced) => set({ reducedMotion: reduced }),
  setBatchingEnabled: (enabled) => set({ batchingEnabled: enabled }),
}));
