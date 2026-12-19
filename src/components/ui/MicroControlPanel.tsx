import {
  Atom,
  ChevronLeft,
  ChevronRight,
  Dna,
  Eye,
  EyeOff,
  FlaskConical,
  Info,
  Layers,
  Microscope,
  Pause,
  Play,
  RotateCcw,
  Scissors,
  Sparkles,
} from 'lucide-react';
import { useState } from 'react';
import {
  BIOLOGICAL_SCALE_BY_ID,
  REPRESENTATION_TYPE_LABELS,
  type MicroSceneId,
  type MoleculeId,
} from '../../engine/microscopic/biologicalScaleRegistry';
import { getCachedMolecularDataset } from '../../engine/molecular/molecularLoader';
import { navigateToStructure } from '../../engine/navigateToStructure';
import { useLayerStore } from '../../store/useLayerStore';
import {
  useMicroStore,
  type MolecularColorMode,
  type MolecularRepresentation,
} from '../../store/useMicroStore';
import { useObservatoryStore } from '../../store/useObservatoryStore';
import { useSelectionStore } from '../../store/useSelectionStore';

const BLOODSTREAM_ITEMS = [
  { id: 'CL_0000232', label: 'Erythrocyte (RBC)', dim: '7.8 µm · Anucleate' },
  { id: 'CL_0000775', label: 'Neutrophil (WBC)', dim: '12 µm · Nucleated' },
  { id: 'CL_0000233', label: 'Platelet', dim: '2.5 µm · Fragment' },
  { id: 'MICRO_VESSEL_ENDOTHELIUM', label: 'Endothelial Wall', dim: '24 µm lumen' },
  { id: 'MICRO_BLOOD_PLASMA', label: 'Blood Plasma', dim: '~55% volume' },
] as const;

const NUCLEATED_CELL_ORGANELLES = [
  { id: 'GO_0005886', label: 'Plasma Membrane', dim: '~5 nm bilayer' },
  { id: 'GO_0005737', label: 'Cytoplasm', dim: 'Cytosolic matrix' },
  { id: 'GO_0005634', label: 'Cell Nucleus', dim: '5–8 µm · DNA portal' },
  { id: 'GO_0005635', label: 'Nuclear Envelope', dim: 'Nuclear pores' },
  { id: 'GO_0005730', label: 'Nucleolus', dim: '1.5 µm · rRNA' },
  { id: 'GO_0005739', label: 'Mitochondria', dim: '1–3 µm · ATP portal' },
  { id: 'GO_0005783', label: 'Endoplasmic Reticulum', dim: 'Rough & Smooth' },
  { id: 'GO_0005794', label: 'Golgi Apparatus', dim: '1–3 µm stack' },
  { id: 'GO_0005840', label: 'Ribosomes (80S)', dim: '25–30 nm' },
  { id: 'GO_0005764', label: 'Lysosomes', dim: '0.2–0.8 µm · pH 4.8' },
  { id: 'GO_0005856', label: 'Cytoskeleton', dim: '7–25 nm filaments' },
] as const;

const MITO_COMPARTMENTS = [
  { id: 'GO_0005741', label: 'Outer Membrane', dim: 'Porin-rich · ~7 nm' },
  { id: 'GO_0005758', label: 'Intermembrane Space', dim: 'H⁺ gradient · ~20 nm' },
  { id: 'GO_0005743', label: 'Inner Membrane', dim: 'Cardiolipin · ~75% protein' },
  { id: 'GO_0030061', label: 'Cristae', dim: '20–40 nm folds · ATP ridges' },
  { id: 'GO_0005759', label: 'Mitochondrial Matrix', dim: 'TCA cycle · 16.6 kb mtDNA' },
] as const;

const TISSUE_ANNOTATIONS = [
  { id: 'MICRO_TISSUE_FASCICLE', label: 'Cardiomyocyte Fascicles', dim: 'TNNI3+ DAB brown' },
  { id: 'MICRO_TISSUE_INTERSTITIUM', label: 'Endomysial Capillaries', dim: '5–15 µm spacing' },
  { id: 'MICRO_TISSUE_SARCOMERE', label: 'Sarcomeric Cytoplasm', dim: '1.8–2.2 µm sarcomere' },
  { id: 'CL_0000746', label: 'Cardiomyocyte (CL:0000746)', dim: '80–120 × 20 µm' },
] as const;

const MICRO_DESTINATIONS: readonly {
  id: string;
  label: string;
  scale: string;
  mode: 'micro' | 'molecular';
  microScene?: MicroSceneId;
  moleculeId?: MoleculeId;
}[] = [
  { id: 'cardiac-tissue', label: 'Cardiac Tissue', scale: '10⁻⁴ m', mode: 'micro', microScene: 'cardiac-tissue' },
  { id: 'bloodstream', label: 'Bloodstream', scale: '10⁻⁵ m', mode: 'micro', microScene: 'bloodstream' },
  { id: 'erythrocyte', label: 'Red Blood Cell', scale: '10⁻⁶ m', mode: 'micro', microScene: 'erythrocyte' },
  { id: 'nucleated-cell', label: 'Nucleated Cell', scale: '10⁻⁵ m', mode: 'micro', microScene: 'nucleated-cell' },
  { id: 'mitochondrion', label: 'Mitochondrion', scale: '10⁻⁷ m', mode: 'micro', microScene: 'mitochondrion' },
  { id: '2dn1', label: 'Hemoglobin 2DN1', scale: '10⁻⁹ m', mode: 'molecular', moleculeId: '2dn1' },
  { id: '1bna', label: 'B-DNA 1BNA', scale: '10⁻¹⁰ m', mode: 'molecular', moleculeId: '1bna' },
  { id: '8h9e', label: 'ATP Synthase 8H9E', scale: '10⁻⁹ m', mode: 'molecular', moleculeId: '8h9e' },
];

export function MicroControlPanelBody({ compact = false }: { compact?: boolean }) {
  const activeMode = useLayerStore((s) => s.activeMode);
  const setActiveMode = useLayerStore((s) => s.setActiveMode);

  const activeMicroScene = useMicroStore((s) => s.activeMicroScene);
  const activeMoleculeId = useMicroStore((s) => s.activeMoleculeId);
  const activeMoleculeLoadStatus = useMicroStore((s) => s.molecularLoadStatus[s.activeMoleculeId]);
  const representation = useMicroStore((s) => s.molecularRepresentation);
  const colorMode = useMicroStore((s) => s.molecularColorMode);
  const selectedAtom = useMicroStore((s) => s.selectedAtom);

  const bloodstreamPlaying = useMicroStore((s) => s.bloodstreamPlaying);
  const bloodstreamSpeed = useMicroStore((s) => s.bloodstreamSpeed);
  const erythrocyteCutaway = useMicroStore((s) => s.erythrocyteCutaway);
  const cellCutaway = useMicroStore((s) => s.cellCutaway);
  const cellMembraneOpacity = useMicroStore((s) => s.cellMembraneOpacity);
  const hiddenOrganelles = useMicroStore((s) => s.hiddenOrganelleIds);
  const mitochondrionCutaway = useMicroStore((s) => s.mitochondrionCutaway);
  const tissueSlideVariant = useMicroStore((s) => s.tissueSlideVariant);
  const tissueShowAnnotations = useMicroStore((s) => s.tissueShowAnnotations);
  const dnaHighlightBackbone = useMicroStore((s) => s.dnaHighlightBackbone);
  const dnaSelectedBasePair = useMicroStore((s) => s.dnaSelectedBasePair);

  const setActiveMicroScene = useMicroStore((s) => s.setActiveMicroScene);
  const setActiveMoleculeId = useMicroStore((s) => s.setActiveMoleculeId);
  const setMolecularRepresentation = useMicroStore((s) => s.setMolecularRepresentation);
  const setMolecularColorMode = useMicroStore((s) => s.setMolecularColorMode);
  const toggleBloodstreamPlaying = useMicroStore((s) => s.toggleBloodstreamPlaying);
  const setBloodstreamSpeed = useMicroStore((s) => s.setBloodstreamSpeed);
  const setErythrocyteCutaway = useMicroStore((s) => s.setErythrocyteCutaway);
  const setCellCutaway = useMicroStore((s) => s.setCellCutaway);
  const setCellMembraneOpacity = useMicroStore((s) => s.setCellMembraneOpacity);
  const toggleOrganelleVisibility = useMicroStore((s) => s.toggleOrganelleVisibility);
  const restoreAllOrganelles = useMicroStore((s) => s.restoreAllOrganelles);
  const setMitochondrionCutaway = useMicroStore((s) => s.setMitochondrionCutaway);
  const setTissueSlideVariant = useMicroStore((s) => s.setTissueSlideVariant);
  const setTissueShowAnnotations = useMicroStore((s) => s.setTissueShowAnnotations);
  const setDnaHighlightBackbone = useMicroStore((s) => s.setDnaHighlightBackbone);
  const setDnaSelectedBasePair = useMicroStore((s) => s.setDnaSelectedBasePair);

  const selectedId = useSelectionStore((s) => s.selectedStructureId);
  const selectStructure = useSelectionStore((s) => s.selectStructure);
  const [sourcesOpen, setSourcesOpen] = useState(false);

  const currentDestId = activeMode === 'molecular' ? activeMoleculeId : activeMicroScene;
  const activeEntryId =
    activeMode === 'molecular'
      ? activeMoleculeId === '1bna'
        ? 'PDB_1BNA_COMPLEX'
        : activeMoleculeId === '8h9e'
          ? 'PDB_8H9E_COMPLEX'
          : 'PDB_2DN1_COMPLEX'
      : activeMicroScene === 'bloodstream'
        ? 'MICRO_BLOODSTREAM'
        : activeMicroScene === 'erythrocyte'
          ? 'CL_0000232'
          : activeMicroScene === 'nucleated-cell'
            ? 'MICRO_NUCLEATED_CELL'
            : activeMicroScene === 'mitochondrion'
              ? 'GO_0005739'
              : 'UBERON_0001133';
  const activeEntry = BIOLOGICAL_SCALE_BY_ID.get(activeEntryId);
  const cachedMol =
    activeMode === 'molecular' && activeMoleculeLoadStatus === 'ready'
      ? getCachedMolecularDataset(activeMoleculeId)
      : undefined;

  const selectInCurrentStage = (id: string) => {
    const entry = BIOLOGICAL_SCALE_BY_ID.get(id);
    useSelectionStore.getState().selectStructure(id, entry?.displayName);
    const ui = useObservatoryStore.getState();
    if (ui.viewportWidth < 1024) {
      ui.setMobileSheet('inspector', 'half');
    } else if (!ui.focusMode) {
      ui.setRightInspectorOpen(true);
    }
  };

  const jumpDestination = (dest: (typeof MICRO_DESTINATIONS)[number]) => {
    selectStructure(null);
    if (dest.mode === 'micro' && dest.microScene) {
      setActiveMicroScene(dest.microScene);
      setActiveMode('micro');
    } else if (dest.mode === 'molecular' && dest.moleculeId) {
      setActiveMoleculeId(dest.moleculeId);
      setActiveMode('molecular');
    }
  };

  return (
    <div className="observatory-scroll flex-1 space-y-3.5 overflow-y-auto p-3.5 text-xs">
      {/* Multiscale Micro & Molecular Studio Switcher */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[10px] font-medium" style={{ color: 'var(--ink-tertiary)' }}>
          <span>Powers-of-Ten Studios</span>
          <span className="tabular-telemetry">10⁻⁴ m → 10⁻¹⁰ m</span>
        </div>
        <div className="grid grid-cols-2 gap-1">
          {MICRO_DESTINATIONS.map((dest) => {
            const active = currentDestId === dest.id;
            return (
              <button
                key={dest.id}
                type="button"
                data-testid={`micro-dest-${dest.id}`}
                aria-pressed={active}
                onClick={() => jumpDestination(dest)}
                className="obs-btn touch-target flex-col items-start gap-0.5 px-2 py-1.5 text-left"
                style={{
                  backgroundColor: active
                    ? dest.mode === 'molecular'
                      ? 'var(--accent-micro-surface)'
                      : 'var(--accent-bio-surface)'
                    : undefined,
                  borderColor: active
                    ? dest.mode === 'molecular'
                      ? 'var(--accent-micro-border)'
                      : 'var(--accent-bio-border)'
                    : undefined,
                  color: active
                    ? dest.mode === 'molecular'
                      ? 'var(--accent-micro)'
                      : 'var(--accent-bio)'
                    : 'var(--ink-secondary)',
                }}
              >
                <span className="truncate text-[11px] font-medium">{dest.label}</span>
                <span className="tabular-telemetry text-[9px] opacity-80">{dest.scale}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Representation Provenance Banner */}
      {activeEntry && (
        <div
          data-testid="micro-representation-badge"
          className="rounded-lg border px-2.5 py-2 text-[11px]"
          style={{
            backgroundColor: 'var(--surface-panel-subtle)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div className="flex items-center justify-between gap-1.5">
            <span
              className="font-semibold"
              style={{
                color:
                  activeEntry.representationType === 'experimental-structure' ||
                  activeEntry.representationType === 'experimental-2d-microscopy'
                    ? 'var(--accent-bio)'
                    : 'var(--accent-neural)',
              }}
            >
              {REPRESENTATION_TYPE_LABELS[activeEntry.representationType]}
            </span>
            <span className="tabular-telemetry text-[10px]" style={{ color: 'var(--ink-tertiary)' }}>
              {activeEntry.license}
            </span>
          </div>
          <div className="tabular-telemetry mt-0.5 text-[10px]" style={{ color: 'var(--ink-secondary)' }}>
            {activeEntry.physicalDimensions}
          </div>
        </div>
      )}

      {/* ── BLOODSTREAM CONTROLS (P0) ── */}
      {activeMode === 'micro' && activeMicroScene === 'bloodstream' && (
        <div className="space-y-3 border-t pt-3" style={{ borderColor: 'var(--border-hairline)' }}>
          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="bloodstream-play-toggle"
              aria-pressed={bloodstreamPlaying}
              onClick={toggleBloodstreamPlaying}
              className="obs-btn touch-target flex-1 py-1.5"
            >
              {bloodstreamPlaying ? <Pause className="h-3.5 w-3.5" aria-hidden="true" /> : <Play className="h-3.5 w-3.5" aria-hidden="true" />}
              <span>{bloodstreamPlaying ? 'Pause Flow' : 'Resume Flow'}</span>
            </button>
            <div className="flex items-center gap-1">
              {[0.5, 1.0, 1.5].map((sp) => (
                <button
                  key={sp}
                  type="button"
                  aria-pressed={Math.abs(bloodstreamSpeed - sp) < 0.05}
                  onClick={() => setBloodstreamSpeed(sp)}
                  className="obs-btn px-2 py-1 text-[10px]"
                >
                  {sp}×
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <div className="text-[10px] font-medium" style={{ color: 'var(--ink-tertiary)' }}>
              Inspect Blood Elements (Touch & Keyboard)
            </div>
            {BLOODSTREAM_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                data-testid={`micro-select-${item.id}`}
                onClick={() => selectInCurrentStage(item.id)}
                className="flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-left text-[11px] transition-colors hover:bg-[var(--surface-control)]"
                style={{
                  borderColor: selectedId === item.id ? 'var(--accent-bio-border)' : 'var(--border-hairline)',
                  backgroundColor: selectedId === item.id ? 'var(--accent-bio-surface)' : 'transparent',
                  color: 'var(--ink-primary)',
                }}
              >
                <span className="font-medium">{item.label}</span>
                <span className="tabular-telemetry text-[10px]" style={{ color: 'var(--ink-tertiary)' }}>
                  {item.dim}
                </span>
              </button>
            ))}
          </div>

          <button
            type="button"
            data-testid="portal-bloodstream-to-rbc"
            onClick={() => {
              setActiveMicroScene('erythrocyte');
              navigateToStructure('CL_0000232', { focusCamera: false });
            }}
            className="obs-btn-primary w-full py-2 text-xs"
          >
            <span>Isolate Red Blood Cell (7.8 µm)</span>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* ── ERYTHROCYTE STUDIO CONTROLS (P0) ── */}
      {activeMode === 'micro' && activeMicroScene === 'erythrocyte' && (
        <div className="space-y-3 border-t pt-3" style={{ borderColor: 'var(--border-hairline)' }}>
          <button
            type="button"
            data-testid="rbc-cutaway-toggle"
            aria-pressed={erythrocyteCutaway}
            onClick={() => setErythrocyteCutaway(!erythrocyteCutaway)}
            className="obs-btn touch-target w-full justify-between px-3 py-2"
          >
            <span className="inline-flex items-center gap-2">
              <Scissors className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Membrane Cutaway (Cytosol)</span>
            </span>
            <span className="tabular-telemetry text-[10px]">{erythrocyteCutaway ? 'Open' : 'Intact'}</span>
          </button>

          <div
            data-testid="rbc-anucleate-fact"
            className="rounded-lg border p-2.5 text-[11px] leading-relaxed"
            style={{
              borderColor: 'var(--accent-cardio-border)',
              backgroundColor: 'var(--accent-cardio-surface)',
              color: 'var(--ink-primary)',
            }}
          >
            <strong>Anucleate Specialist:</strong> Mature human erythrocytes contain{' '}
            <strong>no nucleus, no mitochondria, and no nuclear DNA</strong>—dedicating interior volume to ~270 million hemoglobin molecules.
          </div>

          <div className="space-y-1">
            {[
              { id: 'CL_0000232', label: 'Whole Erythrocyte (Evans–Fung)', dim: '7.82 × 2.58 µm' },
              { id: 'MICRO_RBC_MEMBRANE', label: 'Plasma Membrane & Spectrin', dim: '~5 nm bilayer' },
              { id: 'MICRO_RBC_CYTOSOL', label: 'Hemoglobin Cytosol', dim: '~33 g/dL · 0 organelles' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateToStructure(item.id, { focusCamera: false })}
                className="flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-left text-[11px] hover:bg-[var(--surface-control)]"
                style={{ borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
              >
                <span>{item.label}</span>
                <span className="tabular-telemetry text-[10px]" style={{ color: 'var(--ink-tertiary)' }}>
                  {item.dim}
                </span>
              </button>
            ))}
          </div>

          <button
            type="button"
            data-testid="portal-rbc-to-2dn1"
            onClick={() => {
              setActiveMoleculeId('2dn1');
              setActiveMode('molecular');
              navigateToStructure('PDB_2DN1_COMPLEX', { focusCamera: false });
            }}
            className="obs-btn-primary w-full py-2 text-xs"
          >
            <Atom className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Zoom to Oxyhemoglobin (PDB: 2DN1)</span>
          </button>
        </div>
      )}

      {/* ── NUCLEATED CELL STUDIO CONTROLS (P1) ── */}
      {activeMode === 'micro' && activeMicroScene === 'nucleated-cell' && (
        <div className="space-y-3 border-t pt-3" style={{ borderColor: 'var(--border-hairline)' }}>
          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="cell-cutaway-toggle"
              aria-pressed={cellCutaway}
              onClick={() => setCellCutaway(!cellCutaway)}
              className="obs-btn touch-target flex-1 py-1.5"
            >
              <Scissors className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{cellCutaway ? 'Cutaway Open' : 'Intact Membrane'}</span>
            </button>
            {Object.keys(hiddenOrganelles).length > 0 && (
              <button
                type="button"
                onClick={restoreAllOrganelles}
                className="obs-btn px-2.5 py-1.5"
                title="Restore all organelles"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <label htmlFor="cell-membrane-opacity" style={{ color: 'var(--ink-secondary)' }}>
                Membrane Translucency
              </label>
              <span className="tabular-telemetry">{Math.round(cellMembraneOpacity * 100)}%</span>
            </div>
            <input
              id="cell-membrane-opacity"
              type="range"
              min={0.14}
              max={0.92}
              step={0.04}
              value={cellMembraneOpacity}
              onChange={(e) => setCellMembraneOpacity(Number(e.target.value))}
              className="human-range"
            />
          </div>

          <div className="space-y-1">
            <div className="text-[10px] font-medium" style={{ color: 'var(--ink-tertiary)' }}>
              11 Selectable Organelles (Toggle & Inspect)
            </div>
            <div className="max-h-52 space-y-1 overflow-y-auto pr-0.5">
              {NUCLEATED_CELL_ORGANELLES.map((org) => {
                const hidden = Boolean(hiddenOrganelles[org.id]);
                const active = selectedId === org.id;
                return (
                  <div
                    key={org.id}
                    className="flex items-center gap-1 rounded-lg border px-2 py-1"
                    style={{
                      borderColor: active ? 'var(--accent-bio-border)' : 'var(--border-hairline)',
                      backgroundColor: active ? 'var(--accent-bio-surface)' : 'transparent',
                    }}
                  >
                    <button
                      type="button"
                      data-testid={`organelle-select-${org.id}`}
                      onClick={() => selectInCurrentStage(org.id)}
                      className="min-w-0 flex-1 text-left text-[11px]"
                      style={{ color: hidden ? 'var(--ink-tertiary)' : 'var(--ink-primary)' }}
                    >
                      <div className="truncate font-medium">{org.label}</div>
                      <div className="tabular-telemetry text-[9px]" style={{ color: 'var(--ink-tertiary)' }}>
                        {org.dim}
                      </div>
                    </button>
                    <button
                      type="button"
                      aria-label={hidden ? `Show ${org.label}` : `Hide ${org.label}`}
                      onClick={() => toggleOrganelleVisibility(org.id)}
                      className="rounded p-1 hover:bg-[var(--surface-control)]"
                      style={{ color: hidden ? 'var(--ink-tertiary)' : 'var(--ink-secondary)' }}
                    >
                      {hidden ? <EyeOff className="h-3.5 w-3.5" aria-hidden="true" /> : <Eye className="h-3.5 w-3.5" aria-hidden="true" />}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-1.5 pt-1">
            <button
              type="button"
              data-testid="portal-nucleus-to-dna"
              onClick={() => {
                setActiveMoleculeId('1bna');
                setActiveMode('molecular');
                navigateToStructure('PDB_1BNA_COMPLEX', { focusCamera: false });
              }}
              className="obs-btn-primary w-full py-2 text-xs"
            >
              <Dna className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Enter Nucleus → B-DNA (PDB: 1BNA)</span>
            </button>
            <button
              type="button"
              data-testid="portal-cell-to-mitochondrion"
              onClick={() => {
                setActiveMicroScene('mitochondrion');
                navigateToStructure('GO_0005739', { focusCamera: false });
              }}
              className="obs-btn w-full py-1.5 text-xs"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Enter Mitochondrion Studio (10⁻⁷ m)</span>
            </button>
          </div>
        </div>
      )}

      {/* ── MITOCHONDRION STUDIO CONTROLS (P2) ── */}
      {activeMode === 'micro' && activeMicroScene === 'mitochondrion' && (
        <div className="space-y-3 border-t pt-3" style={{ borderColor: 'var(--border-hairline)' }}>
          <button
            type="button"
            data-testid="mito-cutaway-toggle"
            aria-pressed={mitochondrionCutaway}
            onClick={() => setMitochondrionCutaway(!mitochondrionCutaway)}
            className="obs-btn touch-target w-full justify-between px-3 py-2"
          >
            <span className="inline-flex items-center gap-2">
              <Scissors className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Double-Membrane Cutaway</span>
            </span>
            <span className="tabular-telemetry text-[10px]">{mitochondrionCutaway ? 'Open' : 'Intact'}</span>
          </button>

          <div className="space-y-1">
            <div className="text-[10px] font-medium" style={{ color: 'var(--ink-tertiary)' }}>
              Mitochondrial Compartments
            </div>
            {MITO_COMPARTMENTS.map((item) => (
              <button
                key={item.id}
                type="button"
                data-testid={`mito-select-${item.id}`}
                onClick={() => navigateToStructure(item.id, { focusCamera: false })}
                className="flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-left text-[11px] hover:bg-[var(--surface-control)]"
                style={{
                  borderColor: selectedId === item.id ? 'var(--accent-bio-border)' : 'var(--border-hairline)',
                  backgroundColor: selectedId === item.id ? 'var(--accent-bio-surface)' : 'transparent',
                  color: 'var(--ink-primary)',
                }}
              >
                <span className="font-medium">{item.label}</span>
                <span className="tabular-telemetry text-[10px]" style={{ color: 'var(--ink-tertiary)' }}>
                  {item.dim}
                </span>
              </button>
            ))}
          </div>

          <button
            type="button"
            data-testid="portal-mito-to-8h9e"
            onClick={() => {
              setActiveMoleculeId('8h9e');
              setActiveMode('molecular');
              navigateToStructure('PDB_8H9E_COMPLEX', { focusCamera: false });
            }}
            className="obs-btn-primary w-full py-2 text-xs"
          >
            <Atom className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Explore Human ATP Synthase (PDB: 8H9E)</span>
          </button>
        </div>
      )}

      {/* ── CARDIAC MUSCLE TISSUE IHC CONTROLS (P2) ── */}
      {activeMode === 'micro' && activeMicroScene === 'cardiac-tissue' && (
        <div className="space-y-3 border-t pt-3" style={{ borderColor: 'var(--border-hairline)' }}>
          <div className="space-y-1.5">
            <div className="text-[10px] font-medium" style={{ color: 'var(--ink-tertiary)' }}>
              Human Protein Atlas IHC Micrographs (TNNI3 · CC-BY-4.0)
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  ['transverse-core', 'TMA Core (Male 45y)'],
                  ['longitudinal-fibers', 'Longitudinal (Male 37y)'],
                ] as const
              ).map(([vid, label]) => (
                <button
                  key={vid}
                  type="button"
                  data-testid={`tissue-slide-${vid}`}
                  aria-pressed={tissueSlideVariant === vid}
                  onClick={() => setTissueSlideVariant(vid)}
                  className="obs-btn py-1.5 text-[10px]"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            aria-pressed={tissueShowAnnotations}
            onClick={() => setTissueShowAnnotations(!tissueShowAnnotations)}
            className="obs-btn w-full justify-between px-3 py-1.5 text-[11px]"
          >
            <span>Histological Region Markers</span>
            <span>{tissueShowAnnotations ? 'Visible' : 'Hidden'}</span>
          </button>

          <div className="space-y-1">
            {TISSUE_ANNOTATIONS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateToStructure(item.id, { focusCamera: false })}
                className="flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-left text-[11px] hover:bg-[var(--surface-control)]"
                style={{
                  borderColor: selectedId === item.id ? 'var(--accent-bio-border)' : 'var(--border-hairline)',
                  backgroundColor: selectedId === item.id ? 'var(--accent-bio-surface)' : 'transparent',
                  color: 'var(--ink-primary)',
                }}
              >
                <span className="font-medium">{item.label}</span>
                <span className="tabular-telemetry text-[10px]" style={{ color: 'var(--ink-tertiary)' }}>
                  {item.dim}
                </span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setActiveMode('deep-organ', 'hra-heart-male')}
            className="obs-btn w-full py-1.5 text-xs"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Return to Living Heart Studio (10⁻² m)</span>
          </button>
        </div>
      )}

      {/* ── EXPANDED MOLECULAR VISUALIZATION ENGINE CONTROLS (2DN1 / 1BNA / 8H9E) ── */}
      {activeMode === 'molecular' && (
        <div className="space-y-3 border-t pt-3" style={{ borderColor: 'var(--border-hairline)' }}>
          {/* Representation Mode */}
          <div className="space-y-1.5">
            <div className="text-[10px] font-medium" style={{ color: 'var(--ink-tertiary)' }}>
              Molecular Representation
            </div>
            <div className="grid grid-cols-2 gap-1">
              {(
                [
                  ['ribbon', 'Ribbon'],
                  ['ball-and-stick', 'Ball & Stick'],
                  ['space-filling', 'Space-Filling'],
                  ['surface', 'Surface Shell'],
                ] as [MolecularRepresentation, string][]
              ).map(([repId, label]) => (
                <button
                  key={repId}
                  type="button"
                  data-testid={`mol-rep-${repId}`}
                  aria-pressed={representation === repId}
                  onClick={() => setMolecularRepresentation(repId)}
                  className="obs-btn py-1.5 text-[11px]"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Color Scheme */}
          <div className="space-y-1.5">
            <div className="text-[10px] font-medium" style={{ color: 'var(--ink-tertiary)' }}>
              Coloring Scheme
            </div>
            <div className="grid grid-cols-2 gap-1">
              {(
                [
                  ['chain', 'Color by Chain'],
                  ['element', 'Color by Element (CPK)'],
                ] as [MolecularColorMode, string][]
              ).map(([colId, label]) => (
                <button
                  key={colId}
                  type="button"
                  data-testid={`mol-color-${colId}`}
                  aria-pressed={colorMode === colId}
                  onClick={() => setMolecularColorMode(colId)}
                  className="obs-btn py-1.5 text-[11px]"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Experimental Metadata Summary */}
          {cachedMol && (
            <div
              data-testid="mol-experimental-meta"
              className="space-y-1 rounded-lg border p-2.5 text-[11px]"
              style={{
                borderColor: 'var(--border-hairline)',
                backgroundColor: 'var(--surface-panel-subtle)',
              }}
            >
              <div className="flex items-center justify-between">
                <span style={{ color: 'var(--ink-tertiary)' }}>Accession</span>
                <span className="tabular-telemetry font-semibold" style={{ color: 'var(--accent-micro)' }}>
                  PDB {cachedMol.pdbId}
                  {cachedMol.emdbId ? ` · ${cachedMol.emdbId}` : ''}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span style={{ color: 'var(--ink-tertiary)' }}>Method / Res.</span>
                <span className="tabular-telemetry" style={{ color: 'var(--ink-primary)' }}>
                  {cachedMol.experimentalMethod} · {cachedMol.resolutionAngstrom.toFixed(2)} Å
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span style={{ color: 'var(--ink-tertiary)' }}>Organism</span>
                <span className="truncate pl-2 italic" style={{ color: 'var(--ink-secondary)' }}>
                  {cachedMol.organism}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span style={{ color: 'var(--ink-tertiary)' }}>Atoms / Bonds</span>
                <span className="tabular-telemetry" style={{ color: 'var(--ink-secondary)' }}>
                  {cachedMol.atoms.count.toLocaleString()} / {(cachedMol.bonds.length / 2).toLocaleString()}
                </span>
              </div>
            </div>
          )}

          {/* Selected Atom / Residue / Nucleotide Readout */}
          {selectedAtom && selectedAtom.moleculeId === activeMoleculeId && (
            <div
              data-testid="mol-selected-atom-card"
              className="rounded-lg border p-2.5 text-[11px]"
              style={{
                borderColor: 'var(--accent-bio-border)',
                backgroundColor: 'var(--accent-bio-surface)',
              }}
            >
              <div className="font-semibold" style={{ color: 'var(--accent-bio)' }}>
                {selectedAtom.chainLabel}
              </div>
              <div className="tabular-telemetry mt-0.5" style={{ color: 'var(--ink-primary)' }}>
                {selectedAtom.resName} {selectedAtom.resSeq} · Atom {selectedAtom.atomName} ({selectedAtom.element})
              </div>
              <div className="tabular-telemetry text-[10px]" style={{ color: 'var(--ink-secondary)' }}>
                nm: ({selectedAtom.positionNm[0].toFixed(2)}, {selectedAtom.positionNm[1].toFixed(2)},{' '}
                {selectedAtom.positionNm[2].toFixed(2)})
              </div>
            </div>
          )}

          {/* DNA-Specific Base-Pair & Backbone Controls (1BNA) */}
          {activeMoleculeId === '1bna' && cachedMol && cachedMol.basePairs.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-medium" style={{ color: 'var(--ink-tertiary)' }}>
                  12 Watson–Crick Base Pairs (d(CGCGAATTCGCG)₂)
                </span>
                <button
                  type="button"
                  aria-pressed={dnaHighlightBackbone}
                  onClick={() => setDnaHighlightBackbone(!dnaHighlightBackbone)}
                  className="text-[10px] underline"
                  style={{ color: 'var(--accent-bio)' }}
                >
                  {dnaHighlightBackbone ? 'Hide Rail' : 'Show Rail'}
                </button>
              </div>
              <div className="grid grid-cols-4 gap-1">
                {cachedMol.basePairs.map((bp) => {
                  const active = dnaSelectedBasePair === bp.pairIndex;
                  return (
                    <button
                      key={bp.pairIndex}
                      type="button"
                      data-testid={`dna-bp-${bp.pairIndex}`}
                      aria-pressed={active}
                      onClick={() => {
                        setDnaSelectedBasePair(active ? null : bp.pairIndex);
                        navigateToStructure('PDB_1BNA_COMPLEX', { focusCamera: false });
                      }}
                      className="obs-btn tabular-telemetry py-1 text-[10px]"
                    >
                      {bp.pairIndex}:{bp.pairType}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Clickable Chain List */}
          {cachedMol && (
            <div className="space-y-1">
              <div className="text-[10px] font-medium" style={{ color: 'var(--ink-tertiary)' }}>
                Chains & Subunits ({cachedMol.chains.length})
              </div>
              <div className="max-h-36 space-y-1 overflow-y-auto pr-0.5">
                {cachedMol.chains.map((ch) => (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => navigateToStructure(ch.structureId, { focusCamera: false })}
                    className="flex w-full items-center justify-between rounded-lg border px-2 py-1 text-left text-[11px] hover:bg-[var(--surface-control)]"
                    style={{ borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
                  >
                    <span className="truncate">{ch.label}</span>
                    <span className="tabular-telemetry ml-1 shrink-0 text-[10px]" style={{ color: 'var(--ink-tertiary)' }}>
                      Ch {ch.id}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Expandable Scientific Sources & Limitations Disclosure */}
      {activeEntry && (
        <div className="border-t pt-2.5" style={{ borderColor: 'var(--border-hairline)' }}>
          <button
            type="button"
            data-testid="micro-sources-toggle"
            aria-expanded={sourcesOpen}
            onClick={() => setSourcesOpen((v) => !v)}
            className="flex w-full items-center justify-between text-[11px] font-medium"
            style={{ color: 'var(--ink-secondary)' }}
          >
            <span className="inline-flex items-center gap-1.5">
              <Info className="h-3.5 w-3.5" aria-hidden="true" style={{ color: 'var(--accent-bio)' }} />
              <span>Scientific Limitations & Provenance</span>
            </span>
            <ChevronRight
              className={`h-3.5 w-3.5 transition-transform ${sourcesOpen ? 'rotate-90' : ''}`}
              aria-hidden="true"
            />
          </button>
          {sourcesOpen && (
            <div className="mt-2 space-y-1.5 text-[11px] leading-relaxed" style={{ color: 'var(--ink-tertiary)' }}>
              <p className="m-0">{activeEntry.educationalLimitations}</p>
              <p className="m-0">
                <strong style={{ color: 'var(--ink-secondary)' }}>Source:</strong> {activeEntry.sourceDataset} (
                {activeEntry.license})
              </p>
            </div>
          )}
        </div>
      )}

      {!compact && (
        <div className="text-[10px]" style={{ color: 'var(--ink-tertiary)' }}>
          Educational visualization only · Not a clinical diagnostic device.
        </div>
      )}
    </div>
  );
}

/**
 * Nocturne Observatory Microscopic & Molecular Studio Console:
 * - Desktop (`>= 1024px`): Collapsible floating left instrument rail (mirrors `CardiacControlPanel`).
 * - Mobile (`< 1024px`): Compact floating trigger opening the dedicated `'micro'` MobileBottomSheet.
 */
export function MicroControlPanel() {
  const activeMode = useLayerStore((s) => s.activeMode);
  const activeMicroScene = useMicroStore((s) => s.activeMicroScene);
  const activeMoleculeId = useMicroStore((s) => s.activeMoleculeId);
  const expanded = useMicroStore((s) => s.microPanelExpanded);
  const setExpanded = useMicroStore((s) => s.setMicroPanelExpanded);

  const leftDockOpen = useObservatoryStore((s) => s.leftDockOpen);
  const chapterDrawerOpen = useObservatoryStore((s) => s.chapterDrawerOpen);
  const focusMode = useObservatoryStore((s) => s.focusMode);
  const viewportWidth = useObservatoryStore((s) => s.viewportWidth);
  const mobileSheet = useObservatoryStore((s) => s.mobileSheet);
  const setMobileSheet = useObservatoryStore((s) => s.setMobileSheet);

  const isPhysiologyMicroScene =
    activeMode === 'micro' &&
    (activeMicroScene === 'alveolus' ||
      activeMicroScene === 'neuron-synapse' ||
      activeMicroScene === 'sarcomere' ||
      activeMicroScene === 'villus' ||
      activeMicroScene === 'nephron');

  const isMicroOrMolecular = activeMode === 'micro' || activeMode === 'molecular';
  if (!isMicroOrMolecular || isPhysiologyMicroScene || focusMode) return null;

  const studioTitle =
    activeMode === 'molecular'
      ? activeMoleculeId === '1bna'
        ? 'B-DNA Studio (1BNA)'
        : activeMoleculeId === '8h9e'
          ? 'ATP Synthase (8H9E)'
          : 'Oxyhemoglobin (2DN1)'
      : activeMicroScene === 'bloodstream'
        ? 'Microscopic Bloodstream'
        : activeMicroScene === 'erythrocyte'
          ? 'Erythrocyte Studio'
          : activeMicroScene === 'nucleated-cell'
            ? 'Nucleated Cell Studio'
            : activeMicroScene === 'mitochondrion'
              ? 'Mitochondrion Studio'
              : 'Cardiac Tissue IHC';

  // Mobile floating trigger pill above bottom dock
  if (viewportWidth < 1024) {
    if (mobileSheet !== 'none') return null;
    return (
      <div
        data-testid="mobile-micro-bar"
        className="hud-solid-panel pointer-events-auto fixed right-3 bottom-[4.5rem] left-3 flex items-center justify-between gap-2 rounded-full px-3.5 py-2 text-xs lg:hidden"
        style={{ zIndex: 'var(--z-hud-chrome)' }}
      >
        <div className="flex min-w-0 items-center gap-2">
          {activeMode === 'molecular' ? (
            <Atom className="h-4 w-4 shrink-0" aria-hidden="true" style={{ color: 'var(--accent-micro)' }} />
          ) : (
            <Microscope className="h-4 w-4 shrink-0" aria-hidden="true" style={{ color: 'var(--accent-bio)' }} />
          )}
          <span className="truncate font-medium" style={{ color: 'var(--ink-primary)' }}>
            {studioTitle}
          </span>
        </div>
        <button
          type="button"
          data-testid="mobile-open-micro-sheet-btn"
          onClick={() => setMobileSheet('micro', 'half')}
          className="obs-btn touch-target rounded-full px-3 py-1 text-[11px]"
        >
          <Layers className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Micro Controls</span>
        </button>
      </div>
    );
  }

  // Defer gracefully if SystemLayerDock or ChapterNavigator is open on the left rail
  if (leftDockOpen || chapterDrawerOpen) return null;

  if (!expanded) {
    return (
      <button
        type="button"
        data-testid="expand-micro-panel-btn"
        onClick={() => setExpanded(true)}
        className="hud-solid-panel obs-btn fixed top-[calc(var(--header-height)+0.625rem)] left-3 hidden h-9 px-3 lg:inline-flex"
        style={{ zIndex: 'var(--z-hud-chrome)' }}
      >
        <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" style={{ color: 'var(--accent-micro)' }} />
        <span>{studioTitle}</span>
        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    );
  }

  return (
    <aside
      aria-label="Microscopic and Molecular Observatory Controls"
      data-testid="micro-control-panel"
      className="hud-solid-panel fixed top-[calc(var(--header-height)+0.625rem)] bottom-4 left-3 hidden w-[20.5rem] flex-col overflow-hidden rounded-xl lg:flex"
      style={{ zIndex: 'var(--z-hud-chrome)' }}
    >
      <div
        className="flex items-center justify-between border-b px-3.5 py-2.5"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <div className="flex min-w-0 items-center gap-2">
          {activeMode === 'molecular' ? (
            <Atom className="h-4 w-4 shrink-0" aria-hidden="true" style={{ color: 'var(--accent-micro)' }} />
          ) : (
            <Microscope className="h-4 w-4 shrink-0" aria-hidden="true" style={{ color: 'var(--accent-bio)' }} />
          )}
          <h2 className="truncate text-xs font-semibold tracking-wide" style={{ color: 'var(--ink-primary)' }}>
            {studioTitle}
          </h2>
        </div>
        <button
          type="button"
          aria-label="Collapse Microscopic Control Panel"
          onClick={() => setExpanded(false)}
          className="flex h-6 w-6 items-center justify-center rounded-md hover:bg-[var(--surface-control)]"
          style={{ color: 'var(--ink-tertiary)' }}
        >
          <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      <MicroControlPanelBody />
    </aside>
  );
}
