import {
  ArrowLeftRight,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  Crosshair,
  EyeOff,
  Focus,
  GitBranch,
  Maximize2,
  Microscope,
  PanelRightOpen,
  X,
} from 'lucide-react';
import { lazy, Suspense, useMemo, useState } from 'react';
import type { AnatomicalStructure } from '../../data/schema';
import {
  BIOLOGICAL_SCALE_BY_ID,
  REPRESENTATION_TYPE_LABELS,
  resolveUnifiedStructure,
} from '../../engine/microscopic/biologicalScaleRegistry';
import { navigateToStructure } from '../../engine/navigateToStructure';
import {
  bilateralCounterpartId,
  buildAnatomyPath,
  referenceSexForMode,
  resolveStudioBundleId,
  structureAvailability,
} from '../../engine/studioResolver';
import { useAtlasDataStore } from '../../store/useAtlasDataStore';
import { useLayerStore } from '../../store/useLayerStore';
import { useMicroStore } from '../../store/useMicroStore';
import { useObservatoryStore } from '../../store/useObservatoryStore';
import { useSelectionStore } from '../../store/useSelectionStore';
import { useStudyStore } from '../../store/useStudyStore';
import {
  getVascularOxygenationBadge,
  PROVENANCE_CLASS_LABELS,
  RELATION_CATEGORY_LABELS,
  SYSTEM_ACCENT_VAR,
  SYSTEM_DISPLAY_LABELS,
} from './systemTheme';

const ReadingLevelDetails = lazy(() => import('./ReadingLevelDetails'));

type InspectorTab = 'overview' | 'physiology' | 'relations' | 'sources';

export interface StructureInspectorBodyProps {
  onClose?: () => void;
}

/**
 * Progressive-disclosure scientific anatomical dossier shared between
 * the desktop right rail and the mobile snap-point bottom sheet.
 */
export function StructureInspectorBody({ onClose }: StructureInspectorBodyProps) {
  const selectedId = useSelectionStore((s) => s.selectedStructureId);
  const studySaved = useStudyStore((s) => s.data.saved.some((entry) => entry.kind === 'structure' && entry.id === selectedId));
  const isolatedId = useSelectionStore((s) => s.isolatedStructureId);
  const isolationContextMode = useSelectionStore((s) => s.isolationContextMode);
  const selectionHistory = useSelectionStore((s) => s.selectionHistory);
  const selectStructure = useSelectionStore((s) => s.selectStructure);
  const toggleIsolateSelected = useSelectionStore((s) => s.toggleIsolateSelected);
  const setIsolationContextMode = useSelectionStore((s) => s.setIsolationContextMode);
  const setHoveredStructure = useSelectionStore((s) => s.setHoveredStructure);

  const structureById = useAtlasDataStore((s) => s.structureById);
  const structuresByBundleId = useAtlasDataStore((s) => s.structuresByBundleId);
  const groupById = useAtlasDataStore((s) => s.groupById);
  const bundleById = useAtlasDataStore((s) => s.bundleById);
  const totalStructures = useAtlasDataStore((s) => s.database?.structureCount ?? 0);

  const activeMode = useLayerStore((s) => s.activeMode);
  const activeDeepOrganBundleId = useLayerStore((s) => s.activeDeepOrganBundleId);
  const setActiveMode = useLayerStore((s) => s.setActiveMode);
  const translucentIds = useLayerStore((s) => s.translucentIds);
  const toggleTranslucency = useLayerStore((s) => s.toggleTranslucency);
  const hideStructure = useLayerStore((s) => s.hideStructure);

  const setFocusMode = useObservatoryStore((s) => s.setFocusMode);

  const [activeTab, setActiveTab] = useState<InspectorTab>('overview');
  const [synonymsOpen, setSynonymsOpen] = useState(false);

  const { structure, scaleEntry } = resolveUnifiedStructure(selectedId, structureById);
  const vascBadge = structure ? getVascularOxygenationBadge(structure) : null;
  const activeMicroScene = useMicroStore((s) => s.activeMicroScene);
  const activeMoleculeId = useMicroStore((s) => s.activeMoleculeId);

  const activeBundleObj = activeMode === 'deep-organ' ? bundleById.get(activeDeepOrganBundleId) : undefined;
  const inDenver = activeBundleObj?.bundleId === 'du-lower-limb-female' &&
    structure?.meshIds.some(m => m.bundleId === activeBundleObj.bundleId);
  const activeRefSex = referenceSexForMode(activeMode, activeBundleObj);
  const resolvedDeepBundleId = structure
    ? resolveStudioBundleId(structure, activeRefSex, bundleById)
    : undefined;
  const deepBundle = resolvedDeepBundleId ? bundleById.get(resolvedDeepBundleId) : undefined;
  const alreadyInThisDeepOrgan =
    activeMode === 'deep-organ' &&
    Boolean(deepBundle) &&
    activeDeepOrganBundleId === deepBundle?.bundleId;
  const counterpartId = structure ? bilateralCounterpartId(structure) : undefined;
  const counterpartRec = counterpartId ? structureById.get(counterpartId) : undefined;
  const anatomyPath = useMemo(() => {
    if (!structure) return [];
    return buildAnatomyPath(
      structure,
      structureById,
      SYSTEM_DISPLAY_LABELS[structure.system],
      bundleById,
    );
  }, [structure, structureById, bundleById]);

  const companionStructures = useMemo(() => {
    if (!structure) return [];
    const primaryBundleId = structure.meshIds[0]?.bundleId;
    if (!primaryBundleId) return [];
    const bundle = bundleById.get(primaryBundleId);
    if (!bundle || (bundle.mode !== 'deep-organ' && bundle.mode !== 'molecular')) {
      return [];
    }
    const allInBundle = structuresByBundleId.get(primaryBundleId) ?? [];
    const seen = new Set<string>([structure.id, ...structure.relatedIds, ...structure.childIds]);
    const peers: AnatomicalStructure[] = [];
    for (const s of allInBundle) {
      if (!seen.has(s.id)) {
        seen.add(s.id);
        peers.push(s);
        if (peers.length >= 10) break;
      }
    }
    return peers;
  }, [structure, bundleById, structuresByBundleId]);

  const parentAncestors = useMemo(() => {
    if (!structure) return [];
    const out: { id: string; label: string; isStructure: boolean }[] = [];
    for (const pid of structure.parentIds) {
      const pUnified = resolveUnifiedStructure(pid, structureById).structure;
      if (pUnified) {
        out.push({ id: pUnified.id, label: pUnified.commonName, isStructure: true });
      } else {
        const pGroup = groupById.get(pid);
        if (pGroup) {
          out.push({ id: pGroup.id, label: pGroup.name, isStructure: false });
        } else {
          const pScale = BIOLOGICAL_SCALE_BY_ID.get(pid);
          if (pScale) {
            out.push({ id: pScale.id, label: pScale.displayName, isStructure: true });
          }
        }
      }
    }
    return out;
  }, [structure, structureById, groupById]);

  if (!structure) {
    return (
      <div className="observatory-scroll flex flex-1 flex-col justify-between overflow-y-auto p-4 text-xs">
        <div className="space-y-4">
          <p className="leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
            Select any structure directly on the 3D specimen—or press{' '}
            <kbd
              className="tabular-telemetry rounded border px-1.5 py-0.5 text-[10px]"
              style={{ borderColor: 'var(--border-strong)', color: 'var(--ink-primary)' }}
            >
              Ctrl+K
            </kbd>{' '}
            to search across{' '}
            <strong className="tabular-telemetry" style={{ color: 'var(--ink-primary)' }}>
              {totalStructures.toLocaleString()}
            </strong>{' '}
            verified anatomical and molecular records.
          </p>

          <div className="space-y-2 border-t pt-3.5" style={{ borderColor: 'var(--border-hairline)' }}>
            <div className="text-[11px] font-medium" style={{ color: 'var(--ink-tertiary)' }}>
              Curated Landmarks
            </div>
            <div className="grid grid-cols-1 gap-1">
              {(
                [
                  ['FMA13884', 'Heart — Ventricular Wall', 'Cardiovascular · Male Macro'],
                  ['HRA_VH_M_mitral_valve', 'Mitral Valve', 'Living Heart Studio · HD'],
                  ['HRA_VH_M_eye_R', 'Right Eye (Bilateral Studio)', 'Deep Eye Studio · 23 Substructures'],
                  ['SPL_EAR_MIDDLE_INNER_R', 'Right Middle & Inner Ear', 'SPL Ear Studio · 15 Segmented Parts'],
                  ['FMA55698', 'Upper Right First Molar (FDI 16)', 'Dental & Oral Arch Studio · 28 Teeth'],
                  ['HRA_VH_F_body_of_uterus', 'Body of Uterus (Female)', 'Female Pelvic Studio · HRA v1.10'],
                  ['HRA_VH_F_mammary_lobes_L', 'Left Mammary Lobes', 'Female Mammary Studio · HRA v1.1'],
                  ['HRA_VH_M_base_of_prostate', 'Prostate Gland (Male)', 'Male Pelvic & Prostate Studio · HD'],
                  ['HRA_Allen_corpus_callosum_L', 'Corpus Callosum', 'Deep Brain · 283 Regions'],
                  ['CL_0000232', 'Erythrocyte (Red Blood Cell)', 'Cellular Studio · 7.8 µm'],
                  ['PDB_2DN1_COMPLEX', 'Human Oxyhemoglobin (2DN1)', 'Molecular · 1.25 Å X-Ray'],
                  ['PDB_1BNA_COMPLEX', 'B-DNA Double Helix (1BNA)', 'Atomic · 1.90 Å X-Ray'],
                ] as const
              ).map(([id, label, sub]) => (
                <button
                  key={id}
                  type="button"
                  data-testid={`featured-jump-${id}`}
                  onClick={() => navigateToStructure(id, { focusCamera: true })}
                  className="flex items-center justify-between rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-[var(--surface-control)]"
                >
                  <div>
                    <div className="font-medium" style={{ color: 'var(--ink-primary)' }}>
                      {label}
                    </div>
                    <div className="text-[11px]" style={{ color: 'var(--ink-tertiary)' }}>
                      {sub}
                    </div>
                  </div>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" style={{ color: 'var(--ink-tertiary)' }} />
                </button>
              ))}
            </div>
          </div>
        </div>

        {selectionHistory.length > 0 && (
          <div className="mt-4 border-t pt-3" style={{ borderColor: 'var(--border-hairline)' }}>
            <div className="mb-1.5 text-[11px] font-medium" style={{ color: 'var(--ink-tertiary)' }}>
              Recent Trail
            </div>
            <div className="flex flex-wrap gap-1.5">
              {selectionHistory.slice(-6).map((hid) => {
                const hRec = structureById.get(hid);
                if (!hRec) return null;
                return (
                  <button
                    key={hid}
                    type="button"
                    onClick={() => navigateToStructure(hid, { focusCamera: true })}
                    className="rounded-md border px-2 py-0.5 text-[11px] transition-colors hover:bg-[var(--surface-control)]"
                    style={{
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--ink-secondary)',
                    }}
                  >
                    {hRec.commonName}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  }

  const isIsolated = isolatedId === structure.id;

  return (
    <div className="observatory-scroll flex flex-1 flex-col overflow-y-auto text-xs lg:overflow-hidden">
      {/* Identity Header */}
      <div className="space-y-3 border-b px-4 pt-3.5 pb-3" style={{ borderColor: 'var(--border-hairline)' }}>
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium"
            style={{
              borderColor: 'var(--border-subtle)',
              color: 'var(--ink-primary)',
            }}
          >
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: SYSTEM_ACCENT_VAR[structure.system] }}
            />
            <span>{SYSTEM_DISPLAY_LABELS[structure.system]}</span>
          </span>

          <span
            className="tabular-telemetry rounded border px-1.5 py-0.5 text-[10px]"
            style={{
              borderColor: 'var(--border-hairline)',
              color: 'var(--accent-bio)',
            }}
          >
            {structure.ontologyId}
          </span>

          {structure.laterality !== 'not-applicable' && (
            <span
              className="rounded px-1.5 py-0.5 text-[10px] capitalize"
              style={{
                backgroundColor: 'var(--surface-control)',
                color: 'var(--ink-secondary)',
              }}
            >
              Patient {structure.laterality}
            </span>
          )}
        </div>

        {/* Nested Hierarchical Anatomical Breadcrumb: Human -> Reference -> System -> Region -> Ancestor(s) -> Structure */}
        <nav
          aria-label="Anatomical hierarchy breadcrumb"
          data-testid="inspector-hierarchy-breadcrumb"
          className="flex flex-wrap items-center gap-1 text-[10px]"
          style={{ color: 'var(--ink-tertiary)' }}
        >
          {anatomyPath.map((node, idx) => (
            <span key={`${node.kind}-${node.id ?? node.label}-${idx}`} className="inline-flex items-center gap-1">
              {idx > 0 && <span aria-hidden="true">→</span>}
              {node.kind === 'ancestor' && node.id ? (
                <button
                  type="button"
                  data-testid={`breadcrumb-parent-${node.id}`}
                  onClick={() => navigateToStructure(node.id!, { focusCamera: true })}
                  className="underline-offset-2 hover:underline"
                  style={{ color: 'var(--accent-bio)' }}
                >
                  {node.label}
                </button>
              ) : node.kind === 'self' ? (
                <span className="font-medium" style={{ color: 'var(--ink-primary)' }}>
                  {node.label}
                </span>
              ) : (
                <span>{node.label}</span>
              )}
            </span>
          ))}
          {parentAncestors[0] &&
            !anatomyPath.some((n) => n.id === parentAncestors[0]?.id) && (
              <span className="inline-flex items-center gap-1">
                <span aria-hidden="true">·</span>
                <span>{parentAncestors[0].label}</span>
              </span>
            )}
        </nav>

        <div>
          <h3
            data-testid="inspector-common-name"
            className="font-editorial text-2xl font-medium leading-tight break-words"
            style={{ color: 'var(--ink-primary)' }}
          >
            {structure.commonName}
          </h3>
          {structure.laterality !== 'not-applicable' && (
            <p className="mt-1 text-xs" style={{ color: 'var(--ink-secondary)' }}>
              {structure.region} · {['left', 'right'].includes(structure.laterality) ? 'Patient’s ' : ''}{structure.laterality}
            </p>
          )}
          <button type="button" aria-pressed={studySaved} className="obs-btn mt-2 min-h-11 px-2.5"
            onClick={() => useStudyStore.getState().save({ kind: 'structure', id: structure.id })}>
            {studySaved ? 'Saved to study library' : 'Save to study library'}
          </button>
          {structure.scientificName && (
            <div
              data-testid="inspector-scientific-name"
              className="font-editorial mt-0.5 text-xs italic"
              style={{ color: 'var(--ink-tertiary)' }}
            >
              {structure.scientificName}
            </div>
          )}

          {/* Reference Provenance & Reproductive-State Context */}
          {(structure.referenceContext || structure.reproductiveContext === 'pregnancy-reference') && (
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              {structure.referenceContext && (
                <span
                  data-testid="inspector-provenance-badge"
                  className="rounded border px-1.5 py-0.5 text-[10px] font-medium"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    backgroundColor: 'var(--surface-panel-subtle)',
                    color: 'var(--ink-secondary)',
                  }}
                >
                  {inDenver ? 'Denver · Female lower limb' : PROVENANCE_CLASS_LABELS[structure.referenceContext]}
                </span>
              )}
              {structure.reproductiveContext === 'pregnancy-reference' && (
                <span
                  data-testid="inspector-reproductive-context-badge"
                  className="rounded border px-1.5 py-0.5 text-[10px] font-medium"
                  style={{
                    borderColor: 'var(--accent-neural)',
                    backgroundColor: 'var(--accent-neural-surface)',
                    color: 'var(--accent-neural)',
                  }}
                >
                  Pregnancy Reference Context Only
                </span>
              )}
            </div>
          )}
          {vascBadge && (
            <div className="mt-1.5 space-y-1">
              <div
                className="inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium"
                style={{
                  borderColor: 'var(--border-hairline)',
                  color: vascBadge.colorVar,
                }}
              >
                <span>{vascBadge.label}</span>
              </div>
              <p className="text-[10px] leading-snug" style={{ color: 'var(--ink-tertiary)' }}>
                Atlas vascular colors follow educational oxygenation conventions rather than natural in-vivo tissue hue.
              </p>
            </div>
          )}
        </div>

        {/* Spatial Action Strip */}
        {structure.meshIds.length > 0 ? (
          <div className="grid grid-cols-4 gap-1.5">
            <button
              type="button"
              data-testid="inspector-focus-btn"
              onClick={() => navigateToStructure(structure.id, { focusCamera: true })}
              className="obs-btn touch-target py-1.5 text-[11px]"
              title="Frame camera onto structure"
            >
              <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Frame</span>
            </button>

            <button
              type="button"
              data-testid="inspector-isolate-btn"
              aria-pressed={isIsolated}
              onClick={() => toggleIsolateSelected(structure.commonName)}
              className="obs-btn touch-target py-1.5 text-[11px]"
              title="Isolate selected structure (I)"
            >
              <Focus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isIsolated ? 'Solo' : 'Isolate'}</span>
            </button>

            <button
              type="button"
              data-testid="inspector-focus-mode-btn"
              onClick={() => {
                navigateToStructure(structure.id, { focusCamera: true, openInspector: false });
                if (!isIsolated) {
                  toggleIsolateSelected(structure.commonName);
                }
                setFocusMode(true);
              }}
              className="obs-btn touch-target py-1.5 text-[11px]"
              title="Enter immersive Focus Mode (F)"
            >
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Focus</span>
            </button>

            <button
              type="button"
              onClick={() => hideStructure(structure.id)}
              className="obs-btn touch-target py-1.5 text-[11px]"
              title="Peel / hide structure (H)"
            >
              <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Hide</span>
            </button>
            {inDenver && (
              <button type="button" className="obs-btn touch-target col-span-full justify-center text-xs"
                aria-pressed={Boolean(translucentIds[structure.id])}
                onClick={() => toggleTranslucency(structure.id)}>
                {translucentIds[structure.id] ? 'Restore solid surface' : 'Make surface transparent'}
              </button>
            )}
          </div>
        ) : scaleEntry ? (
          <div className="space-y-2">
            <div
              data-testid="inspector-micro-meta"
              className="rounded-lg border p-2.5 text-[11px] leading-relaxed"
              style={{
                backgroundColor: 'var(--surface-panel-subtle)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--ink-secondary)',
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="font-semibold" style={{ color: 'var(--accent-bio)' }}>
                  {REPRESENTATION_TYPE_LABELS[scaleEntry.representationType]}
                </span>
                <span className="tabular-telemetry text-[10px]" style={{ color: 'var(--ink-tertiary)' }}>
                  10^{scaleEntry.scaleExponentMeters} m · {scaleEntry.license}
                </span>
              </div>
              <div className="tabular-telemetry mt-1 text-[10px]" style={{ color: 'var(--ink-primary)' }}>
                {scaleEntry.physicalDimensions}
              </div>
              {scaleEntry.spatialRegistration === 'semantic-scale-transition' && (
                <div className="mt-1 text-[10px]" style={{ color: 'var(--ink-tertiary)' }}>
                  Semantic biological scale relationship (independent dataset coordinate frame).
                </div>
              )}
            </div>

            {/* Contextual Scale Portal Jump CTA when this biological record opens a dedicated 3D studio */}
            {scaleEntry.targetMode === 'micro' &&
              scaleEntry.targetMicroScene &&
              !(activeMode === 'micro' && activeMicroScene === scaleEntry.targetMicroScene) && (
                <button
                  type="button"
                  data-testid="inspector-enter-micro-studio-btn"
                  onClick={() => navigateToStructure(scaleEntry.id, { focusCamera: false })}
                  className="obs-btn-primary w-full py-2 text-xs"
                >
                  <Microscope className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Open {scaleEntry.displayName} Studio</span>
                </button>
              )}

            {scaleEntry.targetMode === 'molecular' &&
              scaleEntry.targetMoleculeId &&
              !(activeMode === 'molecular' && activeMoleculeId === scaleEntry.targetMoleculeId) && (
                <button
                  type="button"
                  data-testid="inspector-enter-molecular-studio-btn"
                  onClick={() => navigateToStructure(scaleEntry.id, { focusCamera: false })}
                  className="obs-btn-primary w-full py-2 text-xs"
                >
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Explore Experimental Structure ({scaleEntry.ontologyId})</span>
                </button>
              )}
          </div>
        ) : (
          <div
            data-testid="inspector-info-only-notice"
            className="rounded-lg border p-2.5 text-[11px] leading-relaxed"
            style={{
              backgroundColor: 'var(--accent-neural-surface)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--accent-neural)',
            }}
          >
            {deepBundle
              ? alreadyInThisDeepOrgan
                ? `Organ-level concept (${structure.scaleCategory}) — explore its ${deepBundle.meshCount} selectable internal 3D components below or directly on the 3D specimen.`
                : `Organ-level concept (${structure.scaleCategory}) — open the studio below to explore its ${deepBundle.meshCount} selectable internal 3D components.`
              : `Information-only anatomical record (${structure.scaleCategory}) — verified scientific knowledge without a standalone 3D mesh in the current atlas.`}
          </div>
        )}

        {/* Bilateral Counterpart Quick-Jump (Left <-> Right) */}
        {counterpartRec && (
          <button
            type="button"
            data-testid="inspector-bilateral-counterpart-btn"
            onClick={() => navigateToStructure(counterpartRec.id, { focusCamera: true })}
            className="obs-btn touch-target flex w-full items-center justify-between px-3 py-1.5 text-[11px]"
          >
            <span className="inline-flex items-center gap-1.5 truncate">
              <ArrowLeftRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" style={{ color: 'var(--accent-bio)' }} />
              <span className="truncate">
                Compare with {counterpartRec.commonName}
              </span>
            </span>
            <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" style={{ color: 'var(--ink-tertiary)' }} />
          </button>
        )}

        {isIsolated && (
          <div
            className="flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-[11px]"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <span style={{ color: 'var(--ink-tertiary)' }}>Context Shell</span>
            <div className="flex gap-1">
              {(['ghost', 'solo'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={isolationContextMode === mode}
                  onClick={() => setIsolationContextMode(mode)}
                  className="rounded px-2 py-0.5 font-medium"
                  style={{
                    backgroundColor:
                      isolationContextMode === mode
                        ? 'var(--accent-bio-surface)'
                        : 'var(--surface-control)',
                    color:
                      isolationContextMode === mode
                        ? 'var(--accent-bio)'
                        : 'var(--ink-secondary)',
                  }}
                >
                  {mode === 'ghost' ? 'Ghost' : 'Pure Solo'}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Deep Organ Studio CTA (hidden if already inside that exact deep organ studio!) */}
        {deepBundle && !alreadyInThisDeepOrgan && (
          <button
            type="button"
            data-testid="enter-deep-organ-studio-btn"
            onClick={() => {
              selectStructure(null);
              setActiveMode('deep-organ', deepBundle.bundleId);
            }}
            className="touch-target flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left transition-colors hover:opacity-95"
            style={{
              backgroundColor: 'var(--accent-bio-surface)',
              borderColor: 'var(--accent-bio-border)',
              color: 'var(--ink-primary)',
            }}
          >
            <div className="flex items-center gap-2.5">
              <Microscope className="h-4 w-4 shrink-0" aria-hidden="true" style={{ color: 'var(--accent-bio)' }} />
              <div>
                <div className="text-xs font-semibold">
                  Open {(deepBundle.label.split('—')[0] ?? deepBundle.label).trim()} Studio
                </div>
                <div className="text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                  {deepBundle.meshCount} selectable 3D sub-structure{deepBundle.meshCount === 1 ? '' : 's'}
                </div>
              </div>
            </div>
            <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" style={{ color: 'var(--accent-bio)' }} />
          </button>
        )}

        {/* Progressive Disclosure Section Tabs */}
        <div role="tablist" aria-label="Structure information sections" className="flex gap-1 pt-0.5">
          {(
            [
              ['overview', 'Overview'],
              ['physiology', 'Physiology'],
              ['relations', 'Relations'],
              ['sources', 'Sources'],
            ] as const
          ).map(([tabId, label]) => {
            const active = activeTab === tabId;
            return (
              <button
                key={tabId}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`inspector-tab-${tabId}`}
                onClick={() => setActiveTab(tabId)}
                className="flex-1 rounded-md px-2 py-1.5 text-[11px] font-medium transition-colors"
                style={{
                  backgroundColor: active ? 'var(--surface-control-hover)' : 'transparent',
                  color: active ? 'var(--ink-primary)' : 'var(--ink-tertiary)',
                }}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab Body */}
      <div className="observatory-scroll shrink-0 space-y-4 px-4 py-3.5 lg:flex-1 lg:overflow-y-auto">
        {activeTab === 'overview' && (
          <OverviewTab
            structure={structure}
            structureById={structureById}
            onHover={setHoveredStructure}
          />
        )}

        {activeTab === 'physiology' && <PhysiologyTab structure={structure} />}

        {activeTab === 'relations' && (
          <RelationsTab
            structure={structure}
            parentAncestors={parentAncestors}
            companionStructures={companionStructures}
            structureById={structureById}
            onHover={setHoveredStructure}
          />
        )}

        {activeTab === 'sources' && (
          <SourcesTab
            denverCredit={inDenver ? activeBundleObj?.attribution : undefined}
            structure={structure}
            synonymsOpen={synonymsOpen}
            onToggleSynonyms={() => setSynonymsOpen((v) => !v)}
          />
        )}

        {onClose && (
          <div className="pt-2 lg:hidden">
            <button
              type="button"
              onClick={() => {
                selectStructure(null);
                onClose();
              }}
              className="obs-btn w-full py-2"
            >
              Clear Selection
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function OverviewTab({
  structure,
  structureById,
  onHover,
}: {
  structure: AnatomicalStructure;
  structureById: Map<string, AnatomicalStructure>;
  onHover: (id: string | null) => void;
}) {
  return (
    <div className="space-y-4">
      <Suspense fallback={<p role="status">Loading explanation…</p>}>
        <ReadingLevelDetails structure={structure} />
      </Suspense>

      {structure.childIds.length > 0 && (
        <div className="space-y-2 border-t pt-3.5" style={{ borderColor: 'var(--border-hairline)' }}>
          <div className="flex items-center justify-between text-[11px] font-medium" style={{ color: 'var(--ink-secondary)' }}>
            <span>Internal Sub-Structures</span>
            <span className="tabular-telemetry" style={{ color: 'var(--ink-tertiary)' }}>
              {structure.childIds.length}
            </span>
          </div>
          <div className="max-h-56 space-y-1 overflow-y-auto pr-1">
            {structure.childIds.map((cid) => {
              const child = resolveUnifiedStructure(cid, structureById).structure;
              if (!child) return null;
              const avail = structureAvailability(child, useAtlasDataStore.getState().bundleById);
              return (
                <button
                  key={cid}
                  type="button"
                  data-testid={`inspector-child-${cid}`}
                  onMouseEnter={() => onHover(cid)}
                  onMouseLeave={() => onHover(null)}
                  onClick={() => navigateToStructure(cid, { focusCamera: true })}
                  className="flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left transition-colors hover:bg-[var(--surface-control)]"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--ink-primary)',
                  }}
                >
                  <span className="truncate">{child.commonName}</span>
                  <span
                    className="shrink-0 rounded px-1.5 py-0.5 text-[9px] font-medium"
                    style={{
                      backgroundColor:
                        avail === 'information-only'
                          ? 'var(--accent-neural-surface)'
                          : 'var(--accent-bio-surface)',
                      color:
                        avail === 'information-only'
                          ? 'var(--accent-neural)'
                          : 'var(--accent-bio)',
                    }}
                  >
                    {avail === 'information-only' ? 'Info' : '3D'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function PhysiologyTab({ structure }: { structure: AnatomicalStructure }) {
  const fields: { label: string; value: string | undefined }[] = [
    { label: 'Physiological Role', value: structure.physiologicalRole },
    {
      label: 'Secondary Functions',
      value: structure.secondaryFunctions?.length
        ? structure.secondaryFunctions.join(' · ')
        : undefined,
    },
    { label: 'Muscle Origin', value: structure.muscleOrigin },
    { label: 'Muscle Insertion', value: structure.muscleInsertion },
    { label: 'Muscle Action', value: structure.muscleAction },
    { label: 'Arterial Blood Supply', value: structure.bloodSupply },
    { label: 'Venous Drainage', value: structure.venousDrainage },
    { label: 'Innervation', value: structure.innervation },
    { label: 'Lymphatic Drainage', value: structure.lymphaticDrainage },
    { label: 'Tissue & Molecular Composition', value: structure.tissueComposition },
    {
      label: 'Associated Cell Types',
      value: structure.associatedCells?.length ? structure.associatedCells.join(' · ') : undefined,
    },
    { label: 'Developmental Context', value: structure.developmentalContext },
    { label: 'Anatomical Variation', value: structure.anatomicalVariation },
    { label: 'Educational Clinical Relevance', value: structure.clinicalRelevance },
  ];

  const populatedFields = fields.filter((f) => Boolean(f.value));

  return (
    <div className="space-y-3.5">
      {populatedFields.length === 0 ? (
        <div
          className="rounded-lg border p-3 text-[11px] leading-relaxed"
          style={{
            backgroundColor: 'var(--surface-panel-subtle)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--ink-secondary)',
          }}
        >
          Extended neurovascular, biomechanical, histological, and clinical fields are not yet
          annotated for <strong style={{ color: 'var(--ink-primary)' }}>{structure.commonName}</strong>.
          See Sources for the available record and its provenance.
        </div>
      ) : (
        <dl className="space-y-3">
          {populatedFields.map((field) => (
            <InfoField key={field.label} label={field.label} value={field.value} />
          ))}
        </dl>
      )}
    </div>
  );
}

function RelationsTab({
  structure,
  parentAncestors,
  companionStructures,
  structureById,
  onHover,
}: {
  structure: AnatomicalStructure;
  parentAncestors: { id: string; label: string; isStructure: boolean }[];
  companionStructures: AnatomicalStructure[];
  structureById: Map<string, AnatomicalStructure>;
  onHover: (id: string | null) => void;
}) {
  const counterparts = structure.relatedIds
    .map((id) => resolveUnifiedStructure(id, structureById).structure)
    .filter((s): s is AnatomicalStructure => Boolean(s));

  const children = structure.childIds
    .map((id) => resolveUnifiedStructure(id, structureById).structure)
    .filter((s): s is AnatomicalStructure => Boolean(s));

  const typedRelationEntries = (structure.typedRelations ?? [])
    .map((rel) => ({
      ...rel,
      target: resolveUnifiedStructure(rel.targetId, structureById).structure,
    }))
    .filter((r): r is typeof r & { target: AnatomicalStructure } => Boolean(r.target));

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
        <GitBranch className="h-3.5 w-3.5" aria-hidden="true" style={{ color: 'var(--accent-bio)' }} />
        <span>Anatomical &amp; Functional Network</span>
      </div>

      {/* Categorized Verified & Contextual Anatomical Relationships */}
      {typedRelationEntries.length > 0 && (
        <div className="space-y-1.5" data-testid="typed-relations-list">
          <div className="text-[10px] font-medium" style={{ color: 'var(--ink-tertiary)' }}>
            Structured Anatomical Relationships ({typedRelationEntries.length})
          </div>
          <div className="space-y-1">
            {typedRelationEntries.map((rel, idx) => (
              <button
                key={`${rel.category}-${rel.targetId}-${idx}`}
                type="button"
                onMouseEnter={() => onHover(rel.target.id)}
                onMouseLeave={() => onHover(null)}
                onClick={() => navigateToStructure(rel.target.id, { focusCamera: true })}
                className="flex w-full items-start justify-between gap-2 rounded-lg border px-2.5 py-2 text-left transition-colors hover:bg-[var(--surface-control)]"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className="rounded px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider"
                      style={{
                        backgroundColor: 'var(--accent-bio-surface)',
                        color: 'var(--accent-bio)',
                      }}
                    >
                      {RELATION_CATEGORY_LABELS[rel.category]}
                    </span>
                    <span
                      className="text-[9px]"
                      style={{
                        color:
                          rel.certainty === 'verified'
                            ? 'var(--ink-success)'
                            : 'var(--ink-tertiary)',
                      }}
                    >
                      {rel.certainty === 'verified' ? 'Verified' : 'Contextual'}
                    </span>
                  </div>
                  <div className="mt-1 truncate font-medium" style={{ color: 'var(--ink-primary)' }}>
                    {rel.target.commonName}
                  </div>
                  {rel.note && (
                    <div className="mt-0.5 text-[10px] leading-snug" style={{ color: 'var(--ink-tertiary)' }}>
                      {rel.note}
                    </div>
                  )}
                </div>
                <ArrowUpRight
                  className="mt-1 h-3.5 w-3.5 shrink-0"
                  aria-hidden="true"
                  style={{ color: 'var(--accent-bio)' }}
                />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Parent Group / Enclosing Organ */}
      {parentAncestors.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-[10px] font-medium" style={{ color: 'var(--ink-tertiary)' }}>
            Parent Region / Enclosing Structure
          </div>
          <div className="flex flex-wrap gap-1.5">
            {parentAncestors.map((p) =>
              p.isStructure ? (
                <button
                  key={p.id}
                  type="button"
                  onMouseEnter={() => onHover(p.id)}
                  onMouseLeave={() => onHover(null)}
                  onClick={() => navigateToStructure(p.id, { focusCamera: true })}
                  className="obs-btn px-2.5 py-1 text-[11px]"
                >
                  {p.label}
                </button>
              ) : (
                <span
                  key={p.id}
                  className="rounded-md border px-2.5 py-1 text-[11px]"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--ink-secondary)',
                  }}
                >
                  {p.label}
                </span>
              ),
            )}
          </div>
        </div>
      )}

      {/* Bilateral Counterparts & Cross-Scale Links */}
      {counterparts.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-[10px] font-medium" style={{ color: 'var(--ink-tertiary)' }}>
            Paired & Functional Links ({counterparts.length})
          </div>
          <div className="space-y-1">
            {counterparts.map((rel) => (
              <button
                key={rel.id}
                type="button"
                onMouseEnter={() => onHover(rel.id)}
                onMouseLeave={() => onHover(null)}
                onClick={() => navigateToStructure(rel.id, { focusCamera: true })}
                className="flex w-full items-center justify-between rounded-lg border px-2.5 py-2 text-left transition-colors hover:bg-[var(--surface-control)]"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                <div>
                  <div className="font-medium" style={{ color: 'var(--ink-primary)' }}>
                    {rel.commonName}
                  </div>
                  <div className="text-[10px]" style={{ color: 'var(--ink-tertiary)' }}>
                    {SYSTEM_DISPLAY_LABELS[rel.system]} · {rel.region}
                  </div>
                </div>
                <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" style={{ color: 'var(--accent-bio)' }} />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Cross-System Memberships */}
      {structure.secondarySystems && structure.secondarySystems.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-[10px] font-medium" style={{ color: 'var(--ink-tertiary)' }}>
            Cross-System Participation
          </div>
          <div className="flex flex-wrap gap-1.5">
            {structure.secondarySystems.map((sys) => (
              <span
                key={sys}
                className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px]"
                style={{ borderColor: 'var(--border-hairline)', color: 'var(--ink-secondary)' }}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: SYSTEM_ACCENT_VAR[sys] }}
                />
                {SYSTEM_DISPLAY_LABELS[sys]}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Neurovascular Connections Summary */}
      {(structure.bloodSupply || structure.venousDrainage || structure.innervation) && (
        <div
          className="space-y-2 rounded-lg border p-3"
          style={{
            backgroundColor: 'var(--surface-panel-subtle)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div className="text-[10px] font-medium" style={{ color: 'var(--ink-tertiary)' }}>
            Neurovascular Pathways
          </div>
          {structure.bloodSupply && (
            <div className="text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
              <span style={{ color: 'var(--accent-cardio)' }}>Arterial:</span> {structure.bloodSupply}
            </div>
          )}
          {structure.venousDrainage && (
            <div className="text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
              <span style={{ color: 'var(--sys-venous)' }}>Venous:</span> {structure.venousDrainage}
            </div>
          )}
          {structure.innervation && (
            <div className="text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
              <span style={{ color: 'var(--accent-neural)' }}>Nerves:</span> {structure.innervation}
            </div>
          )}
        </div>
      )}

      {/* Internal Substructures */}
      {children.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-[10px] font-medium" style={{ color: 'var(--ink-tertiary)' }}>
            Sub-Structures ({children.length})
          </div>
          <div className="max-h-40 space-y-1 overflow-y-auto pr-1">
            {children.slice(0, 20).map((child) => (
              <button
                key={child.id}
                type="button"
                onMouseEnter={() => onHover(child.id)}
                onMouseLeave={() => onHover(null)}
                onClick={() => navigateToStructure(child.id, { focusCamera: true })}
                className="flex w-full items-center justify-between rounded-md px-2 py-1 text-left text-[11px] hover:bg-[var(--surface-control)]"
                style={{ color: 'var(--ink-secondary)' }}
              >
                <span className="truncate">{child.commonName}</span>
                <span className="tabular-telemetry text-[10px]" style={{ color: 'var(--ink-tertiary)' }}>
                  {child.ontologyId}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Companion Structures in the Same Deep Organ / Molecular Complex */}
      {companionStructures.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-[10px] font-medium" style={{ color: 'var(--ink-tertiary)' }}>
            {structure.scaleCategory === 'molecular'
              ? 'Co-Assembled Molecular Subunits'
              : 'Neighboring Internal Structures'}
          </div>
          <div className="max-h-48 space-y-1 overflow-y-auto pr-1">
            {companionStructures.map((peer) => (
              <button
                key={peer.id}
                type="button"
                onMouseEnter={() => onHover(peer.id)}
                onMouseLeave={() => onHover(null)}
                onClick={() => navigateToStructure(peer.id, { focusCamera: true })}
                className="flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-[11px] transition-colors hover:bg-[var(--surface-control)]"
                style={{
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--ink-secondary)',
                }}
              >
                <span className="truncate font-medium" style={{ color: 'var(--ink-primary)' }}>
                  {peer.commonName}
                </span>
                <span className="tabular-telemetry shrink-0 text-[10px]" style={{ color: 'var(--ink-tertiary)' }}>
                  {peer.ontologyId}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {parentAncestors.length === 0 &&
        counterparts.length === 0 &&
        children.length === 0 &&
        companionStructures.length === 0 &&
        !structure.bloodSupply &&
        !structure.innervation && (
          <p className="text-[11px] leading-relaxed" style={{ color: 'var(--ink-tertiary)' }}>
            No additional cross-structure links are currently mapped in the ontology graph for this record.
          </p>
        )}
    </div>
  );
}

function SourcesTab({
  denverCredit,
  structure,
  synonymsOpen,
  onToggleSynonyms,
}: {
  structure: AnatomicalStructure;
  denverCredit?: string;
  synonymsOpen: boolean;
  onToggleSynonyms: () => void;
}) {
  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <div className="text-[10px] font-medium" style={{ color: 'var(--ink-tertiary)' }}>
          Authoritative References
        </div>
        <ul className="space-y-1.5">
          {structure.scientificReferences.map((ref, idx) => (
            <li key={`${ref.url}-${idx}`}>
              <a
                href={ref.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 underline-offset-4 hover:underline"
                style={{ color: 'var(--accent-bio)' }}
              >
                <span>{ref.source}</span>
                {ref.identifier && <span className="tabular-telemetry">({ref.identifier})</span>}
                <ArrowUpRight className="h-3 w-3 shrink-0" aria-hidden="true" />
              </a>
            </li>
          ))}
        </ul>
      </div>

      {/* Progressive disclosure for lengthy synonym lists */}
      {structure.synonyms.length > 0 && (
        <div className="border-t pt-3" style={{ borderColor: 'var(--border-hairline)' }}>
          <button
            type="button"
            aria-expanded={synonymsOpen}
            onClick={onToggleSynonyms}
            className="flex w-full items-center justify-between text-left text-[11px] font-medium"
            style={{ color: 'var(--ink-secondary)' }}
          >
            <span>Nomenclature Synonyms ({structure.synonyms.length})</span>
            {synonymsOpen ? (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
          {synonymsOpen && (
            <div className="mt-2 flex flex-wrap gap-1">
              {structure.synonyms.map((syn) => (
                <span
                  key={syn}
                  className="rounded-md border px-2 py-0.5 text-[10px]"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--ink-tertiary)',
                  }}
                >
                  {syn}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Provenance & Geometry Telemetry */}
      <div
        className="space-y-1.5 rounded-lg border p-3 text-[11px]"
        style={{
          backgroundColor: 'var(--surface-panel-subtle)',
          borderColor: 'var(--border-hairline)',
          color: 'var(--ink-tertiary)',
        }}
      >
        <div className="flex items-center justify-between">
          <span className="font-medium" style={{ color: 'var(--ink-secondary)' }}>
            Verification Tier
          </span>
          <span
            className="rounded px-1.5 py-0.5 text-[10px] font-medium"
            style={{
              backgroundColor: 'var(--accent-bio-surface)',
              color: 'var(--accent-bio)',
            }}
          >
            {structure.reviewStatus}
          </span>
        </div>
        {denverCredit ? <p>{denverCredit}</p> : structure.provenance && (
          <>
            <div>
              Dataset:{' '}
              <strong style={{ color: 'var(--ink-secondary)' }}>
                {structure.provenance.dataset}
              </strong>{' '}
              ({structure.provenance.license})
            </div>
            {structure.meshIds[0]?.triangleCount !== undefined && (
              <div className="tabular-telemetry">
                Geometry: {structure.meshIds[0].triangleCount.toLocaleString()} triangles ·{' '}
                {structure.meshIds.length} binding(s)
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function InfoField({
  label,
  value,
  missingNote,
}: {
  label: string;
  value?: string;
  missingNote?: string;
}) {
  if (!value && !missingNote) return null;
  return (
    <div>
      <dt className="text-xs font-medium" style={{ color: 'var(--accent-bio)' }}>
        {label}
      </dt>
      <dd
        className="mt-1 leading-relaxed"
        style={{ color: value ? 'var(--ink-secondary)' : 'var(--ink-tertiary)' }}
      >
        {value ?? <span className="italic">{missingNote}</span>}
      </dd>
    </div>
  );
}

/**
 * Desktop Collapsible Right-Side Contextual Anatomical Inspector.
 * Starts collapsed until a structure is selected or opened explicitly so >= 72% canvas stays unobstructed.
 */
export function StructureInspector() {
  const selectedId = useSelectionStore((s) => s.selectedStructureId);
  const selectStructure = useSelectionStore((s) => s.selectStructure);
  const rightInspectorOpen = useObservatoryStore((s) => s.rightInspectorOpen);
  const setRightInspectorOpen = useObservatoryStore((s) => s.setRightInspectorOpen);
  const toggleRightInspector = useObservatoryStore((s) => s.toggleRightInspector);
  const focusMode = useObservatoryStore((s) => s.focusMode);
  const viewportWidth = useObservatoryStore((s) => s.viewportWidth);

  if (focusMode || viewportWidth < 1024) return null;

  return (
    <>
      {!rightInspectorOpen && (
        <button
          type="button"
          data-testid="expand-inspector-rail-btn"
          onClick={toggleRightInspector}
          aria-label="Open Anatomical Intelligence Inspector"
          className="obs-btn fixed right-3 bottom-16 hidden h-9 px-3 lg:inline-flex"
          style={{ zIndex: 'var(--z-hud-chrome)' }}
        >
          <PanelRightOpen className="h-4 w-4" aria-hidden="true" />
          <span>Inspector</span>
        </button>
      )}

      <aside
        aria-label="Anatomical Structure Intelligence Inspector"
        aria-hidden={!rightInspectorOpen}
        inert={!rightInspectorOpen}
        data-testid="structure-inspector"
        className={`hud-solid-panel fixed top-[calc(var(--header-height)+0.625rem)] right-3 bottom-4 hidden w-[var(--rail-right-width)] flex-col overflow-hidden rounded-xl transition-transform duration-300 lg:flex ${
          rightInspectorOpen ? 'translate-x-0' : 'translate-x-[115%] pointer-events-none'
        }`}
        style={{
          zIndex: 'var(--z-inspector)',
          transitionTimingFunction: 'var(--ease-instrument)',
        }}
      >
        <div
          className="flex items-center justify-between border-b px-4 py-2.5"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <h2 className="text-xs font-semibold tracking-wide" style={{ color: 'var(--ink-primary)' }}>
            Anatomical Inspector
          </h2>
          <div className="flex items-center gap-1">
            {selectedId && (
              <button
                type="button"
                data-testid="clear-selection-btn"
                onClick={() => selectStructure(null)}
                aria-label="Clear structure selection"
                className="rounded-md px-2 py-1 text-[11px] transition-colors hover:bg-[var(--surface-control)]"
                style={{ color: 'var(--ink-secondary)' }}
              >
                Clear
              </button>
            )}
            <button
              type="button"
              data-testid="collapse-inspector-rail-btn"
              onClick={() => setRightInspectorOpen(false)}
              aria-label="Collapse Inspector Panel"
              className="flex h-6 w-6 items-center justify-center rounded-md transition-colors hover:bg-[var(--surface-control)]"
              style={{ color: 'var(--ink-tertiary)' }}
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <StructureInspectorBody />
      </aside>
    </>
  );
}
