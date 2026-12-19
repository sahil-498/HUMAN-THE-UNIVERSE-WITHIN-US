import { ChevronRight } from 'lucide-react';
import {
  BIOLOGICAL_SCALE_BY_ID,
  REPRESENTATION_TYPE_LABELS,
  resolveUnifiedStructure,
  SCALE_LADDER_METADATA,
  type BiologicalScaleLevel,
} from '../../engine/microscopic/biologicalScaleRegistry';
import { navigateToStructure } from '../../engine/navigateToStructure';
import { resolveActivePhysiologyModule } from '../../engine/physiology/studioLauncher';
import { useAtlasDataStore } from '../../store/useAtlasDataStore';
import { useCameraStore } from '../../store/useCameraStore';
import { useLayerStore } from '../../store/useLayerStore';
import { useMicroStore } from '../../store/useMicroStore';
import { useObservatoryStore } from '../../store/useObservatoryStore';
import { useSelectionStore } from '../../store/useSelectionStore';
import { useSimulationStore } from '../../store/useSimulationStore';
import {
  SYSTEM_ACCENT_VAR,
  SYSTEM_DISPLAY_LABELS,
  SYSTEM_TO_DEEP_ORGAN_BUNDLE,
} from './systemTheme';

/**
 * Signature HUMAN Powers-of-Ten Scale Navigation Breadcrumb:
 * Interactive 8-scale ladder spanning 10 orders of magnitude:
 * Human (10⁰ m) → System (10⁻¹ m) → Organ (10⁻² m) → Tissue (10⁻⁴ m) →
 * Cell (10⁻⁵ m) → Organelle (10⁻⁷ m) → Molecule (10⁻⁹ m) → Atom (10⁻¹⁰ m).
 */
export function ScaleBreadcrumb() {
  const activeMode = useLayerStore((s) => s.activeMode);
  const activeDeepOrganBundleId = useLayerStore((s) => s.activeDeepOrganBundleId);
  const setActiveMode = useLayerStore((s) => s.setActiveMode);
  const requestPresetView = useCameraStore((s) => s.requestPresetView);

  const activeMicroScene = useMicroStore((s) => s.activeMicroScene);
  const activeMoleculeId = useMicroStore((s) => s.activeMoleculeId);
  const microPanelExpanded = useMicroStore((s) => s.microPanelExpanded);
  const setActiveMicroScene = useMicroStore((s) => s.setActiveMicroScene);
  const setActiveMoleculeId = useMicroStore((s) => s.setActiveMoleculeId);

  const selectedId = useSelectionStore((s) => s.selectedStructureId);
  const selectStructure = useSelectionStore((s) => s.selectStructure);
  const structureById = useAtlasDataStore((s) => s.structureById);
  const bundleById = useAtlasDataStore((s) => s.bundleById);

  const leftDockOpen = useObservatoryStore((s) => s.leftDockOpen);
  const chapterDrawerOpen = useObservatoryStore((s) => s.chapterDrawerOpen);
  const focusMode = useObservatoryStore((s) => s.focusMode);
  const cardiacConsoleExpanded = useSimulationStore((s) => s.controlPanelExpanded);
  const liveStudioActive = useSimulationStore((s) => s.liveStudioActive);
  const selectedModuleId = useSimulationStore((s) => s.activeModuleId);

  const activePhysModule = resolveActivePhysiologyModule(
    activeMode,
    activeDeepOrganBundleId,
    activeMicroScene,
    liveStudioActive,
    selectedModuleId,
  );

  const isWideLeftConsoleOpen =
    !focusMode &&
    !leftDockOpen &&
    !chapterDrawerOpen &&
    ((Boolean(activePhysModule) && cardiacConsoleExpanded) ||
      ((activeMode === 'micro' || activeMode === 'molecular') && microPanelExpanded));

  const { structure: selected, scaleEntry: selectedScaleEntry } = resolveUnifiedStructure(
    selectedId,
    structureById,
  );
  const activeDeepBundle =
    activeMode === 'deep-organ' ? bundleById.get(activeDeepOrganBundleId) : undefined;

  const activeScale: BiologicalScaleLevel =
    activeMode === 'molecular'
      ? activeMoleculeId === '1bna'
        ? 'atom'
        : 'molecule'
      : activeMode === 'micro'
        ? activeMicroScene === 'cardiac-tissue' ||
          activeMicroScene === 'alveolus' ||
          activeMicroScene === 'villus' ||
          activeMicroScene === 'nephron'
          ? 'tissue'
          : activeMicroScene === 'mitochondrion' || activeMicroScene === 'sarcomere'
            ? 'organelle'
            : 'cell'
        : selectedScaleEntry
          ? selectedScaleEntry.scale
          : activeMode === 'deep-organ' || selected?.scaleCategory === 'organ-internal'
            ? 'organ'
            : selected
              ? 'system'
              : 'organism';

  const handleScaleJump = (scale: BiologicalScaleLevel) => {
    const ui = useObservatoryStore.getState();
    if (scale === 'organism') {
      selectStructure(null);
      setActiveMode('full-body-male');
      requestPresetView('reset');
      return;
    }
    if (scale === 'system') {
      if (activeMode !== 'full-body-male' && activeMode !== 'full-body-female') {
        setActiveMode('full-body-male');
      }
      ui.setLeftDockOpen(true);
      return;
    }
    if (scale === 'organ') {
      const targetOrgan =
        selected?.deepOrganBundleId ??
        (selected ? SYSTEM_TO_DEEP_ORGAN_BUNDLE[selected.system] : undefined) ??
        activeDeepOrganBundleId ??
        'hra-heart-male';
      setActiveMode('deep-organ', targetOrgan);
      return;
    }
    if (scale === 'tissue') {
      ui.setLeftDockOpen(false);
      setActiveMicroScene('cardiac-tissue');
      setActiveMode('micro');
      navigateToStructure('UBERON_0001133', { focusCamera: false });
      return;
    }
    if (scale === 'cell') {
      ui.setLeftDockOpen(false);
      setActiveMicroScene(activeMicroScene === 'erythrocyte' ? 'nucleated-cell' : 'bloodstream');
      setActiveMode('micro');
      return;
    }
    if (scale === 'organelle') {
      ui.setLeftDockOpen(false);
      setActiveMicroScene('mitochondrion');
      setActiveMode('micro');
      navigateToStructure('GO_0005739', { focusCamera: false });
      return;
    }
    if (scale === 'molecule') {
      ui.setLeftDockOpen(false);
      setActiveMoleculeId('2dn1');
      setActiveMode('molecular');
      return;
    }
    if (scale === 'atom') {
      ui.setLeftDockOpen(false);
      setActiveMoleculeId('1bna');
      setActiveMode('molecular');
      navigateToStructure('PDB_1BNA_COMPLEX', { focusCamera: false });
    }
  };

  const activeStageEntry =
    activeMode === 'molecular'
      ? BIOLOGICAL_SCALE_BY_ID.get(
          activeMoleculeId === '1bna'
            ? 'PDB_1BNA_COMPLEX'
            : activeMoleculeId === '8h9e'
              ? 'PDB_8H9E_COMPLEX'
              : 'PDB_2DN1_COMPLEX',
        )
      : activeMode === 'micro'
        ? BIOLOGICAL_SCALE_BY_ID.get(
            activeMicroScene === 'bloodstream'
              ? 'MICRO_BLOODSTREAM'
              : activeMicroScene === 'erythrocyte'
                ? 'CL_0000232'
                : activeMicroScene === 'nucleated-cell'
                  ? 'MICRO_NUCLEATED_CELL'
                  : activeMicroScene === 'mitochondrion'
                    ? 'GO_0005739'
                    : activeMicroScene === 'alveolus'
                      ? 'MICRO_ALVEOLUS'
                      : activeMicroScene === 'neuron-synapse'
                        ? 'MICRO_NEURON'
                        : activeMicroScene === 'sarcomere'
                          ? 'MICRO_SARCOMERE'
                          : activeMicroScene === 'villus'
                            ? 'MICRO_VILLUS'
                            : activeMicroScene === 'nephron'
                              ? 'MICRO_NEPHRON'
                              : 'UBERON_0001133',
          )
        : undefined;

  const leftOffsetClass = isWideLeftConsoleOpen
    ? 'lg:left-[21.5rem]'
    : !focusMode && (leftDockOpen || chapterDrawerOpen)
      ? 'lg:left-[calc(var(--rail-left-width)+1.25rem)]'
      : 'lg:left-[7.75rem]';

  // Preserve Mission 02/04 testid mapping (`scale-step-human`, `scale-step-system`, etc.)
  const stepTestId = (s: BiologicalScaleLevel) => (s === 'organism' ? 'human' : s);

  return (
    <nav
      aria-label="Biological Scale Navigation"
      data-testid="scale-breadcrumb"
      className={`pointer-events-auto fixed top-[calc(var(--header-height)+0.625rem)] left-3 hidden max-w-[calc(100vw-12rem)] flex-col gap-1 transition-[left] duration-300 md:flex lg:max-w-[calc(100vw-24rem)] ${leftOffsetClass}`}
      style={{ zIndex: 'var(--z-hud-chrome)' }}
    >
      {/* 8-Scale Powers-of-Ten Ladder Pill */}
      <ol
        className="flex flex-wrap items-center gap-0.5 rounded-full border px-2 py-1 text-[11px]"
        style={{
          backgroundColor: 'var(--surface-panel)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        {SCALE_LADDER_METADATA.map((step, idx) => {
          const isCurrent = step.scale === activeScale;
          const isMolecularTier = step.scale === 'molecule' || step.scale === 'atom';
          return (
            <li key={step.scale} className="flex items-center gap-0.5">
              {idx > 0 && (
                <ChevronRight
                  className="h-3 w-3 shrink-0"
                  aria-hidden="true"
                  style={{ color: 'var(--ink-tertiary)', opacity: 0.5 }}
                />
              )}
              <button
                type="button"
                data-testid={`scale-step-${stepTestId(step.scale)}`}
                aria-current={isCurrent ? 'step' : undefined}
                title={`${step.label} scale (${step.exponentLabel} · ${step.typicalRange})`}
                onClick={() => handleScaleJump(step.scale)}
                className="inline-flex items-center gap-1 whitespace-nowrap rounded-full px-1.5 py-0.5 font-medium transition-colors"
                style={{
                  backgroundColor: isCurrent
                    ? isMolecularTier
                      ? 'var(--accent-micro-surface)'
                      : 'var(--accent-bio-surface)'
                    : 'transparent',
                  color: isCurrent
                    ? isMolecularTier
                      ? 'var(--accent-micro)'
                      : 'var(--accent-bio)'
                    : 'var(--ink-secondary)',
                }}
              >
                <span>{step.label}</span>
                {isCurrent && (
                  <span className="tabular-telemetry text-[10px] opacity-85">
                    {step.exponentLabel}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ol>

      {/* Active Contextual Taxonomic & Provenance Trail */}
      {(selected || activeDeepBundle || activeStageEntry) && (
        <div
          className="flex flex-wrap items-center gap-1.5 px-2.5 text-[11px]"
          style={{ color: 'var(--ink-tertiary)' }}
        >
          {selected ? (
            <>
              <span
                className="h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: SYSTEM_ACCENT_VAR[selected.system] }}
              />
              <span>{SYSTEM_DISPLAY_LABELS[selected.system]}</span>
              <ChevronRight className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span className="truncate font-medium" style={{ color: 'var(--ink-primary)' }}>
                {selected.commonName}
              </span>
              {selectedScaleEntry && (
                <span
                  className="rounded border px-1.5 py-0.5 text-[9px]"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--ink-secondary)',
                  }}
                >
                  {REPRESENTATION_TYPE_LABELS[selectedScaleEntry.representationType]}
                </span>
              )}
            </>
          ) : activeDeepBundle ? (
            <>
              <span
                className="h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: SYSTEM_ACCENT_VAR[activeDeepBundle.system] }}
              />
              <span>Deep Organ Studio</span>
              <ChevronRight className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span className="font-medium" style={{ color: 'var(--ink-primary)' }}>
                {(activeDeepBundle.label.split('—')[0] ?? activeDeepBundle.label).trim()}
              </span>
            </>
          ) : activeStageEntry ? (
            <>
              <span
                className="h-1.5 w-1.5 shrink-0 rounded-full"
                style={{
                  backgroundColor:
                    activeMode === 'molecular' ? 'var(--accent-micro)' : 'var(--accent-bio)',
                }}
              />
              <span className="font-medium" style={{ color: 'var(--ink-primary)' }}>
                {activeStageEntry.displayName}
              </span>
              <span
                className="rounded border px-1.5 py-0.5 text-[9px]"
                style={{
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--ink-secondary)',
                }}
              >
                {REPRESENTATION_TYPE_LABELS[activeStageEntry.representationType]}
              </span>
            </>
          ) : null}
        </div>
      )}
    </nav>
  );
}
