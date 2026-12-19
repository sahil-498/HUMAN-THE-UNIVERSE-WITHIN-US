import { create } from 'zustand';
import type { MicroSceneId, MoleculeId } from '../engine/microscopic/biologicalScaleRegistry';

export type MolecularRepresentation = 'ribbon' | 'ball-and-stick' | 'space-filling' | 'surface';
export type MolecularColorMode = 'chain' | 'element';
export type TissueSlideVariant = 'transverse-core' | 'longitudinal-fibers';

export interface SelectedAtomInfo {
  moleculeId: MoleculeId;
  atomIndex: number;
  atomName: string;
  element: string;
  resName: string;
  resSeq: number;
  chain: string;
  chainLabel: string;
  isHet: boolean;
  positionNm: [number, number, number];
  basePairIndex?: number;
  basePairType?: string;
}

export interface MicroState {
  activeMicroScene: MicroSceneId;
  activeMoleculeId: MoleculeId;
  molecularRepresentation: MolecularRepresentation;
  molecularColorMode: MolecularColorMode;
  selectedAtom: SelectedAtomInfo | null;
  hoveredAtomLabel: string | null;
  molecularLoadStatus: Record<MoleculeId, 'idle' | 'loading' | 'ready' | 'error'>;
  molecularError: string | null;

  // Bloodstream P0 controls
  bloodstreamPlaying: boolean;
  bloodstreamSpeed: number;

  // Erythrocyte Studio P0 controls
  erythrocyteCutaway: boolean;

  // Nucleated Cell Studio P1 controls
  cellCutaway: boolean;
  cellMembraneOpacity: number;
  hiddenOrganelleIds: Record<string, boolean>;

  // DNA P1 controls
  dnaHighlightBackbone: boolean;
  dnaSelectedBasePair: number | null;

  // Mitochondrion Studio P2 controls
  mitochondrionCutaway: boolean;

  // Cardiac Tissue P2 controls
  tissueSlideVariant: TissueSlideVariant;
  tissueShowAnnotations: boolean;

  // Panel UI
  microPanelExpanded: boolean;

  setActiveMicroScene: (scene: MicroSceneId) => void;
  setActiveMoleculeId: (id: MoleculeId) => void;
  setMolecularRepresentation: (rep: MolecularRepresentation) => void;
  setMolecularColorMode: (mode: MolecularColorMode) => void;
  setSelectedAtom: (atom: SelectedAtomInfo | null) => void;
  setHoveredAtomLabel: (label: string | null) => void;
  setMolecularLoadStatus: (
    id: MoleculeId,
    status: 'idle' | 'loading' | 'ready' | 'error',
    error?: string | null,
  ) => void;

  setBloodstreamPlaying: (playing: boolean) => void;
  toggleBloodstreamPlaying: () => void;
  setBloodstreamSpeed: (speed: number) => void;

  setErythrocyteCutaway: (cutaway: boolean) => void;
  setCellCutaway: (cutaway: boolean) => void;
  setCellMembraneOpacity: (opacity: number) => void;
  toggleOrganelleVisibility: (organelleId: string) => void;
  restoreAllOrganelles: () => void;

  setDnaHighlightBackbone: (highlight: boolean) => void;
  setDnaSelectedBasePair: (bpIndex: number | null) => void;

  setMitochondrionCutaway: (cutaway: boolean) => void;

  setTissueSlideVariant: (variant: TissueSlideVariant) => void;
  setTissueShowAnnotations: (show: boolean) => void;

  setMicroPanelExpanded: (expanded: boolean) => void;
}

function detectReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export const useMicroStore = create<MicroState>((set) => ({
  activeMicroScene: 'bloodstream',
  activeMoleculeId: '2dn1',
  molecularRepresentation: 'ribbon',
  molecularColorMode: 'chain',
  selectedAtom: null,
  hoveredAtomLabel: null,
  molecularLoadStatus: {
    '2dn1': 'idle',
    '1bna': 'idle',
    '8h9e': 'idle',
  },
  molecularError: null,

  bloodstreamPlaying: !detectReducedMotion(),
  bloodstreamSpeed: 1.0,

  erythrocyteCutaway: false,

  cellCutaway: true,
  cellMembraneOpacity: 0.42,
  hiddenOrganelleIds: {},

  dnaHighlightBackbone: true,
  dnaSelectedBasePair: null,

  mitochondrionCutaway: true,

  tissueSlideVariant: 'transverse-core',
  tissueShowAnnotations: true,

  microPanelExpanded: true,

  setActiveMicroScene: (activeMicroScene) =>
    set({
      activeMicroScene,
      selectedAtom: null,
      hoveredAtomLabel: null,
    }),

  setActiveMoleculeId: (activeMoleculeId) =>
    set({
      activeMoleculeId,
      selectedAtom: null,
      hoveredAtomLabel: null,
      dnaSelectedBasePair: null,
      // Default 1BNA to ball-and-stick so every base pair & sugar-phosphate atom shines immediately
      molecularRepresentation: activeMoleculeId === '1bna' ? 'ball-and-stick' : 'ribbon',
    }),

  setMolecularRepresentation: (molecularRepresentation) => set({ molecularRepresentation }),
  setMolecularColorMode: (molecularColorMode) => set({ molecularColorMode }),
  setSelectedAtom: (selectedAtom) => set({ selectedAtom }),
  setHoveredAtomLabel: (hoveredAtomLabel) =>
    set((s) => (s.hoveredAtomLabel === hoveredAtomLabel ? s : { hoveredAtomLabel })),

  setMolecularLoadStatus: (id, status, error = null) =>
    set((s) => ({
      molecularLoadStatus: { ...s.molecularLoadStatus, [id]: status },
      molecularError: error,
    })),

  setBloodstreamPlaying: (bloodstreamPlaying) => set({ bloodstreamPlaying }),
  toggleBloodstreamPlaying: () => set((s) => ({ bloodstreamPlaying: !s.bloodstreamPlaying })),
  setBloodstreamSpeed: (speed) => set({ bloodstreamSpeed: Math.max(0.25, Math.min(2.0, speed)) }),

  setErythrocyteCutaway: (erythrocyteCutaway) => set({ erythrocyteCutaway }),
  setCellCutaway: (cellCutaway) => set({ cellCutaway }),
  setCellMembraneOpacity: (opacity) =>
    set({ cellMembraneOpacity: Math.max(0.12, Math.min(0.95, opacity)) }),
  toggleOrganelleVisibility: (organelleId) =>
    set((s) => {
      const next = { ...s.hiddenOrganelleIds };
      if (next[organelleId]) delete next[organelleId];
      else next[organelleId] = true;
      return { hiddenOrganelleIds: next };
    }),
  restoreAllOrganelles: () => set({ hiddenOrganelleIds: {}, cellMembraneOpacity: 0.42 }),

  setDnaHighlightBackbone: (dnaHighlightBackbone) => set({ dnaHighlightBackbone }),
  setDnaSelectedBasePair: (dnaSelectedBasePair) => set({ dnaSelectedBasePair }),

  setMitochondrionCutaway: (mitochondrionCutaway) => set({ mitochondrionCutaway }),

  setTissueSlideVariant: (tissueSlideVariant) => set({ tissueSlideVariant }),
  setTissueShowAnnotations: (tissueShowAnnotations) => set({ tissueShowAnnotations }),

  setMicroPanelExpanded: (microPanelExpanded) => set({ microPanelExpanded }),
}));
