import {
  Activity,
  Atom,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Microscope,
  PanelLeftOpen,
  RotateCcw,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { AnatomicalSystemId, AssetBundleEntry } from '../../data/schema';
import { navigateToStructure } from '../../engine/navigateToStructure';
import { resolveActivePhysiologyModule } from '../../engine/physiology/studioLauncher';
import { useAtlasDataStore, type AnatomyTaxonGroup } from '../../store/useAtlasDataStore';
import { useLayerStore, type QualityProfile } from '../../store/useLayerStore';
import { useMicroStore } from '../../store/useMicroStore';
import { useObservatoryStore } from '../../store/useObservatoryStore';
import { useSelectionStore } from '../../store/useSelectionStore';
import { useSimulationStore } from '../../store/useSimulationStore';
import { perfTelemetryBridge, type HumanPerfMetrics } from '../viewer/AnatomyCanvas';
import {
  formatBytes,
  formatCoverageTierLabel,
  getDeepOrganBundleForSystem,
  MACRO_NAVIGATOR_SYSTEM_ORDER,
  SYSTEM_ACCENT_VAR,
  SYSTEM_DISPLAY_LABELS,
} from './systemTheme';

export interface SystemLayerDockContentProps {
  onStructureChosen?: () => void;
}

/**
 * Reusable inner content shared between the desktop collapsible left rail
 * and the mobile/tablet snap-point bottom sheet.
 */
export function SystemNavigatorBody({ onStructureChosen }: SystemLayerDockContentProps) {
  const manifest = useAtlasDataStore((s) => s.manifest);
  const coverage = useAtlasDataStore((s) => s.coverage);
  const structuresByBundleId = useAtlasDataStore((s) => s.structuresByBundleId);
  const structureById = useAtlasDataStore((s) => s.structureById);
  const groupById = useAtlasDataStore((s) => s.groupById);
  const rootGroupsBySystem = useAtlasDataStore((s) => s.rootGroupsBySystem);

  const activeMode = useLayerStore((s) => s.activeMode);
  const activeDeepOrganBundleId = useLayerStore((s) => s.activeDeepOrganBundleId);
  const bundleVisibility = useLayerStore((s) => s.bundleVisibility);
  const bundleOpacity = useLayerStore((s) => s.bundleOpacity);
  const bundleLoadStatus = useLayerStore((s) => s.bundleLoadStatus);
  const qualityProfile = useLayerStore((s) => s.qualityProfile);
  const reducedMotion = useLayerStore((s) => s.reducedMotion);

  const toggleBundleVisibility = useLayerStore((s) => s.toggleBundleVisibility);
  const setBundleVisibility = useLayerStore((s) => s.setBundleVisibility);
  const setAllActiveModeBundlesVisible = useLayerStore((s) => s.setAllActiveModeBundlesVisible);
  const initializeFromManifest = useLayerStore((s) => s.initializeFromManifest);
  const setBundleOpacity = useLayerStore((s) => s.setBundleOpacity);
  const restoreAllDissection = useLayerStore((s) => s.restoreAllDissection);
  const setActiveMode = useLayerStore((s) => s.setActiveMode);
  const setQualityProfile = useLayerStore((s) => s.setQualityProfile);
  const setReducedMotion = useLayerStore((s) => s.setReducedMotion);

  const selectedStructureId = useSelectionStore((s) => s.selectedStructureId);
  const setIsolatedStructure = useSelectionStore((s) => s.setIsolatedStructure);
  const setHoveredStructure = useSelectionStore((s) => s.setHoveredStructure);

  const denver = activeMode === 'deep-organ' && activeDeepOrganBundleId === 'du-lower-limb-female';
  const hideStructures = useLayerStore((s) => s.hideStructures);
  const [expandedSystems, setExpandedSystems] = useState<Record<string, boolean>>({});
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [treeFilter, setTreeFilter] = useState('');
  const [perf, setPerf] = useState<HumanPerfMetrics | null>(null);

  useEffect(() => {
    const fn = (m: HumanPerfMetrics) => setPerf(m);
    perfTelemetryBridge.subscribers.add(fn);
    return () => {
      perfTelemetryBridge.subscribers.delete(fn);
    };
  }, []);

  const coverageBySystem = useMemo(() => {
    const map = new Map<AnatomicalSystemId, NonNullable<typeof coverage>['domains'][number]>();
    if (coverage) {
      for (const dom of coverage.domains) {
        map.set(dom.systemId, dom);
      }
    }
    return map;
  }, [coverage]);

  const bundlesBySystem = useMemo(() => {
    const map = new Map<AnatomicalSystemId, AssetBundleEntry[]>();
    if (!manifest) return map;
    for (const b of manifest.bundles) {
      if (activeMode === 'full-body-male' && b.mode !== 'full-body-male') continue;
      if (activeMode === 'full-body-female' && b.mode !== 'full-body-female') continue;
      if (activeMode === 'deep-organ' && b.bundleId !== activeDeepOrganBundleId) continue;
      if (activeMode === 'molecular' && b.mode !== 'molecular') continue;

      const list = map.get(b.system) ?? [];
      list.push(b);
      map.set(b.system, list);
    }
    return map;
  }, [manifest, activeMode, activeDeepOrganBundleId]);

  const resetDefaultBundleVisibility = () => {
    if (!manifest) return;
    useLayerStore.setState({ bundleVisibility: {}, bundleOpacity: {} });
    initializeFromManifest(manifest.bundles);
    restoreAllDissection();
    setIsolatedStructure(null);
  };

  const toggleExpandSystem = (sysId: string) => {
    setExpandedSystems((prev) => ({ ...prev, [sysId]: !prev[sysId] }));
  };

  const toggleExpandGroup = (groupId: string) => {
    setExpandedGroups((prev) => ({ ...prev, [groupId]: !prev[groupId] }));
  };

  const renderGroupBranch = (group: AnatomyTaxonGroup, depth: number) => {
    const isOpen = Boolean(expandedGroups[group.id]);
    const subGroups: AnatomyTaxonGroup[] = [];
    const leafStructures = [];

    for (const cid of group.childIds) {
      const subG = groupById.get(cid);
      if (subG) {
        subGroups.push(subG);
      } else {
        const s = structureById.get(cid);
        if (s) leafStructures.push(s);
      }
    }

    if (subGroups.length === 0 && leafStructures.length === 0) return null;

    return (
      <div key={group.id} style={{ paddingLeft: depth > 0 ? '0.625rem' : '0' }}>
        <button
          type="button"
          onClick={() => toggleExpandGroup(group.id)}
          aria-expanded={isOpen}
          className="flex w-full items-center gap-1.5 rounded-md px-1.5 py-1 text-left text-[11px] transition-colors hover:bg-[var(--surface-control)]"
          style={{ color: 'var(--ink-secondary)' }}
        >
          {isOpen ? (
            <ChevronDown className="h-3 w-3 shrink-0" aria-hidden="true" />
          ) : (
            <ChevronRight className="h-3 w-3 shrink-0" aria-hidden="true" />
          )}
          <span className="truncate font-medium">{group.name}</span>
          <span className="tabular-telemetry ml-auto text-[10px]" style={{ color: 'var(--ink-tertiary)' }}>
            {subGroups.length > 0 ? subGroups.length : leafStructures.length}
          </span>
        </button>

        {isOpen && (
          <div className="mt-0.5 space-y-0.5 border-l pl-1.5" style={{ borderColor: 'var(--border-hairline)' }}>
            {subGroups.map((sg) => renderGroupBranch(sg, depth + 1))}
            {leafStructures.slice(0, 40).map((s) => {
              const isSel = s.id === selectedStructureId;
              const has3D = s.meshIds.length > 0;
              return (
                <button
                  key={s.id}
                  type="button"
                  onMouseEnter={() => setHoveredStructure(s.id)}
                  onMouseLeave={() => setHoveredStructure(null)}
                  onFocus={() => setHoveredStructure(s.id)}
                  onBlur={() => setHoveredStructure(null)}
                  onClick={() => {
                    navigateToStructure(s.id, { focusCamera: has3D });
                    onStructureChosen?.();
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-2 text-left text-xs transition-colors"
                  style={{
                    backgroundColor: isSel ? 'var(--accent-bio-surface)' : 'transparent',
                    color: isSel ? 'var(--accent-bio)' : has3D ? 'var(--ink-secondary)' : 'var(--ink-tertiary)',
                  }}
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    {isSel && (
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 shrink-0 rounded-full"
                        style={{ backgroundColor: 'var(--accent-bio)' }}
                      />
                    )}
                    <span className="truncate">{s.commonName}</span>
                  </span>
                  <span className="tabular-telemetry shrink-0 text-[9px]" style={{ color: 'var(--ink-tertiary)' }}>
                    {has3D ? s.ontologyId : 'Ontology'}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const activeSingleBundles = useMemo(() => {
    if (!manifest) return [];
    if (activeMode === 'deep-organ') {
      return manifest.bundles.filter((b) => b.bundleId === activeDeepOrganBundleId);
    }
    if (activeMode === 'molecular') {
      return manifest.bundles.filter((b) => b.mode === activeMode);
    }
    return [];
  }, [manifest, activeMode, activeDeepOrganBundleId]);

  const isFullBodyMode = activeMode === 'full-body-male' || activeMode === 'full-body-female';
  const filterLower = treeFilter.trim().toLowerCase();

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Quick Filter & Layer Actions */}
      <div
        className="space-y-2 border-b px-3.5 py-2.5"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium" style={{ color: 'var(--ink-tertiary)' }}>
            {activeMode === 'full-body-male'
              ? 'Male Atlas · 12 Systems'
              : activeMode === 'full-body-female'
                ? 'Female Atlas · 12 Systems'
                : activeMode === 'deep-organ'
                  ? denver ? 'Denver · Female lower limb' : 'Deep Organ Internal Sub-Atlas'
                  : 'Nanometer Molecular Stage'}
          </span>

          {isFullBodyMode && manifest && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                data-testid="show-all-systems-btn"
                onClick={() => setAllActiveModeBundlesVisible(manifest.bundles, true)}
                className="rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors hover:bg-[var(--surface-control-hover)]"
                style={{
                  backgroundColor: 'var(--surface-control)',
                  color: 'var(--ink-secondary)',
                }}
              >
                All
              </button>
              <button
                type="button"
                data-testid="reset-default-systems-btn"
                onClick={resetDefaultBundleVisibility}
                title="Reset default anatomical layers"
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors hover:bg-[var(--surface-control-hover)]"
                style={{
                  backgroundColor: 'var(--surface-control)',
                  color: 'var(--ink-secondary)',
                }}
              >
                <RotateCcw className="h-2.5 w-2.5" aria-hidden="true" />
                <span>Default</span>
              </button>
            </div>
          )}
        </div>

        {(activeMode === 'full-body-female' || denver) && (
          <div className="space-y-2">
            <div role="group" aria-label="Female anatomy references" className="grid grid-cols-2 gap-1">
              {[
                { label: 'Female Atlas', testId: 'denver-return', current: !denver },
                { label: 'Denver lower limb', testId: 'denver-studio', current: denver },
              ].map(({ label, testId, current }) => (
                <button key={testId} type="button" data-testid={testId} aria-pressed={current}
                  className={`${current ? 'obs-btn-primary' : 'obs-btn'} touch-target justify-center px-2 text-xs`}
                  onClick={() => {
                    if (current) return;
                    useSelectionStore.getState().clearAllSelection();
                    setIsolatedStructure(null);
                    setTreeFilter('');
                    if (denver) setActiveMode('full-body-female');
                    else setActiveMode('deep-organ', 'du-lower-limb-female');
                    onStructureChosen?.();
                  }}>
                  {label}
                </button>
              ))}
            </div>
            <p className="text-xs" style={{ color: 'var(--ink-secondary)' }}>
              {denver
                ? 'University of Denver Visible Human Female. 128 lower-limb surfaces in the Denver specimen’s own coordinates, including 76 muscle surfaces.'
                : 'The HRA full-body reference has limited muscle coverage. Open Denver lower limb to study a separate specimen.'}
            </p>
          </div>
        )}
        {denver && (
          <div className="space-y-2 text-xs" style={{ color: 'var(--ink-secondary)' }}>
            <div className="flex flex-wrap gap-1">
              <button className="obs-btn touch-target px-2 text-xs" type="button" onClick={() => {
                setIsolatedStructure(null);
                hideStructures((structuresByBundleId.get(activeDeepOrganBundleId) ?? [])
                  .filter(s => s.meshIds.some(m => m.bundleId === activeDeepOrganBundleId && m.nodeName.includes('_Muscle_')))
                  .map(s => s.id));
              }}>Hide muscles</button>
              <button className="obs-btn touch-target px-2 text-xs" type="button" onClick={() => {
                setIsolatedStructure(null);
                setBundleOpacity(activeDeepOrganBundleId, 1);
                restoreAllDissection();
              }}>Show all tissues</button>
            </div>
            <p className="text-[11px]">Sections omit three surfaces that failed mesh checks. Attachments remain under review.</p>
          </div>
        )}
        <input
          type="search"
          value={treeFilter}
          onChange={(e) => setTreeFilter(e.target.value)}
          placeholder="Filter visible structures…"
          aria-label="Filter anatomical hierarchy"
          className="w-full rounded-lg border px-2.5 py-1.5 text-xs"
          style={{
            backgroundColor: 'var(--surface-panel-solid)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--ink-primary)',
          }}
        />
      </div>

      {/* Main Scrollable Hierarchy */}
      <div className="observatory-scroll flex-1 overflow-y-auto px-2 py-2">
        {isFullBodyMode ? (
          <div className="divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
            {MACRO_NAVIGATOR_SYSTEM_ORDER.map((sysId) => {
              const bundles = bundlesBySystem.get(sysId) ?? [];
              const cov = coverageBySystem.get(sysId);
              const mappedCount =
                bundles.length > 0
                  ? bundles.reduce(
                      (acc, b) => acc + (structuresByBundleId.get(b.bundleId)?.length ?? b.meshCount),
                      0,
                    )
                  : activeMode === 'full-body-female'
                    ? 0
                    : (cov?.mapped3DStructureCount ?? 0);
              const anyVisible = bundles.some((b) => Boolean(bundleVisibility[b.bundleId]));
              const allVisible =
                bundles.length > 0 && bundles.every((b) => Boolean(bundleVisibility[b.bundleId]));
              const isExpanded = Boolean(expandedSystems[sysId]) || Boolean(filterLower);
              const deepBundleId = getDeepOrganBundleForSystem(sysId, activeMode);

              // Filter structures if user typed into tree filter
              const matchingFiltered = filterLower
                ? bundles.flatMap((b) =>
                    (structuresByBundleId.get(b.bundleId) ?? []).filter(
                      (s) =>
                        s.commonName.toLowerCase().includes(filterLower) ||
                        s.ontologyId.toLowerCase().includes(filterLower),
                    ),
                  )
                : [];

              if (
                filterLower &&
                matchingFiltered.length === 0 &&
                !SYSTEM_DISPLAY_LABELS[sysId].toLowerCase().includes(filterLower)
              ) {
                return null;
              }

              const systemRootGroups = rootGroupsBySystem.get(sysId) ?? [];

              return (
                <div
                  key={sysId}
                  className="py-1.5"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  <div className="flex items-center gap-1.5 px-1.5">
                    {/* Expand Hierarchy Chevron */}
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      aria-label={`Expand ${SYSTEM_DISPLAY_LABELS[sysId]} anatomical categories`}
                      onClick={() => toggleExpandSystem(sysId)}
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-[var(--surface-control)]"
                      style={{ color: 'var(--ink-tertiary)' }}
                    >
                      {isExpanded ? (
                        <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </button>

                    {/* Primary Visibility Toggle (for single-bundle systems also carries exact bundle testid) */}
                    <button
                      type="button"
                      data-testid={
                        bundles.length === 1
                          ? `bundle-toggle-${bundles[0]!.bundleId}`
                          : `system-toggle-${sysId}`
                      }
                      aria-pressed={anyVisible}
                      onClick={() => {
                        const targetState = !allVisible;
                        for (const b of bundles) {
                          setBundleVisibility(b.bundleId, targetState);
                        }
                      }}
                      className="flex min-h-10 min-w-0 flex-1 items-center gap-2 rounded-md py-1 text-left transition-colors lg:min-h-8"
                    >
                      <span
                        className="h-2 w-2 shrink-0 rounded-full transition-opacity"
                        style={{
                          backgroundColor: SYSTEM_ACCENT_VAR[sysId],
                          opacity: anyVisible ? 1 : 0.35,
                        }}
                      />
                      <span
                        className="truncate text-xs font-medium"
                        style={{
                          color: anyVisible ? 'var(--ink-primary)' : 'var(--ink-tertiary)',
                        }}
                      >
                        {sysId === 'lymphatic'
                          ? 'Lymphatic & Immune'
                          : SYSTEM_DISPLAY_LABELS[sysId]}
                      </span>
                    </button>

                    <span
                      className="tabular-telemetry shrink-0 text-[10px]"
                      style={{ color: 'var(--ink-tertiary)' }}
                    >
                      {mappedCount}
                    </span>

                    <button
                      type="button"
                      aria-label={`${anyVisible ? 'Hide' : 'Show'} ${SYSTEM_DISPLAY_LABELS[sysId]} system`}
                      aria-pressed={anyVisible}
                      onClick={() => {
                        const targetState = !anyVisible;
                        for (const b of bundles) {
                          setBundleVisibility(b.bundleId, targetState);
                        }
                      }}
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-[var(--surface-control)]"
                      style={{
                        color: anyVisible ? 'var(--accent-bio)' : 'var(--ink-tertiary)',
                      }}
                    >
                      {anyVisible ? (
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </button>
                  </div>

                  {/* Expanded Sub-Bundles, Opacity Sliders, Deep Organ Link & Nested FMA Groups */}
                  {isExpanded && (
                    <div className="mt-1.5 space-y-2 pr-1.5 pl-7">
                      {cov && (
                        <div className="flex items-center justify-between text-[10px]" style={{ color: 'var(--ink-tertiary)' }}>
                          <span>{formatCoverageTierLabel(cov.coverageTier)}</span>
                          <span className="tabular-telemetry">{formatBytes(cov.compressedBytes)}</span>
                        </div>
                      )}

                      {/* Sub-bundles (especially Cardiovascular: Heart / Arteries / Veins) */}
                      {bundles.map((b) => {
                        const isVis = Boolean(bundleVisibility[b.bundleId]);
                        const op = bundleOpacity[b.bundleId] ?? 1;
                        const st = bundleLoadStatus[b.bundleId] ?? 'idle';
                        return (
                          <div key={b.bundleId} className="space-y-1">
                            {bundles.length > 1 && (
                              <div className="flex items-center justify-between gap-2 text-[11px]">
                                <button
                                  type="button"
                                  data-testid={`bundle-toggle-${b.bundleId}`}
                                  aria-pressed={isVis}
                                  onClick={() => toggleBundleVisibility(b.bundleId)}
                                  className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                                  style={{
                                    color: isVis ? 'var(--ink-primary)' : 'var(--ink-tertiary)',
                                  }}
                                >
                                  {isVis ? (
                                    <Eye className="h-3 w-3 shrink-0" style={{ color: 'var(--accent-bio)' }} />
                                  ) : (
                                    <EyeOff className="h-3 w-3 shrink-0" />
                                  )}
                                  <span className="truncate">{b.label}</span>
                                </button>
                                <span className="tabular-telemetry text-[10px]" style={{ color: 'var(--ink-tertiary)' }}>
                                  {st === 'loading' ? '…' : b.meshCount}
                                </span>
                              </div>
                            )}

                            {isVis && (
                              <div className="flex items-center gap-2">
                                <span className="text-[10px]" style={{ color: 'var(--ink-tertiary)' }}>
                                  Opacity
                                </span>
                                <input
                                  type="range"
                                  min={0.1}
                                  max={1}
                                  step={0.05}
                                  value={op}
                                  aria-label={`${b.label} opacity`}
                                  data-testid={`bundle-opacity-${b.bundleId}`}
                                  onChange={(e) => setBundleOpacity(b.bundleId, Number(e.target.value))}
                                  className="human-range flex-1"
                                />
                                <span className="tabular-telemetry w-7 text-right text-[10px]" style={{ color: 'var(--ink-secondary)' }}>
                                  {Math.round(op * 100)}%
                                </span>
                              </div>
                            )}
                          </div>
                        );
                      })}

                      {bundles.length === 0 && activeMode === 'full-body-female' && (
                        <div
                          className="rounded-lg border px-2.5 py-2 text-[10px] leading-relaxed"
                          style={{
                            borderColor: 'var(--border-hairline)',
                            backgroundColor: 'var(--surface-panel-subtle)',
                            color: 'var(--ink-tertiary)',
                          }}
                        >
                          Standalone 3D meshes for this system are not yet published in HuBMAP HRA
                          United Female v1.10 (cross-indexed endocrine structures such as pancreas
                          and ovaries are selectable under Digestive &amp; Reproductive).
                        </div>
                      )}

                      {activeMode === 'full-body-female' && sysId === 'muscular' && (
                        <div
                          className="rounded-lg border px-2.5 py-1.5 text-[10px] leading-relaxed"
                          style={{
                            borderColor: 'var(--border-hairline)',
                            backgroundColor: 'var(--surface-panel-subtle)',
                            color: 'var(--ink-tertiary)',
                          }}
                        >
                          HRA v1.10 includes ocular and knee structures. Study limb muscles separately in the Denver studio.
                        </div>
                      )}

                      {/* Deep Organ Internal Sub-Atlas Link */}
                      {deepBundleId && (
                        <div className="space-y-1">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveMode('deep-organ', deepBundleId);
                              onStructureChosen?.();
                            }}
                            className="flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors hover:bg-[var(--surface-control-hover)]"
                            style={{
                              backgroundColor: 'var(--accent-bio-surface)',
                              borderColor: 'var(--accent-bio-border)',
                              color: 'var(--accent-bio)',
                            }}
                          >
                            <span className="inline-flex items-center gap-1.5">
                              <Microscope className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>
                                {deepBundleId === 'hra-pelvis-reproductive-female'
                                  ? 'Female Pelvic Studio'
                                  : deepBundleId === 'hra-prostate-pelvis-male'
                                    ? 'Male Pelvic & Prostate Studio'
                                    : deepBundleId === 'hra-liver-biliary-female'
                                      ? 'Liver & Biliary Studio'
                                      : deepBundleId === 'hra-heart-female'
                                        ? 'Female Heart Studio'
                                        : 'Open Deep Organ Studio'}
                              </span>
                            </span>
                            <ChevronRight className="h-3 w-3" aria-hidden="true" />
                          </button>

                          {sysId === 'sensory' && (
                            <div className="grid grid-cols-2 gap-1">
                              <button
                                type="button"
                                data-testid="open-left-eye-studio-btn"
                                onClick={() => {
                                  setActiveMode(
                                    'deep-organ',
                                    activeMode === 'full-body-female'
                                      ? 'hra-eye-left-female'
                                      : 'hra-eye-left-male',
                                  );
                                  onStructureChosen?.();
                                }}
                                className="obs-btn justify-center px-2 py-1 text-[10px]"
                              >
                                Left Eye Studio
                              </button>
                              <button
                                type="button"
                                data-testid="open-right-eye-studio-btn"
                                onClick={() => {
                                  setActiveMode(
                                    'deep-organ',
                                    activeMode === 'full-body-female'
                                      ? 'hra-eye-right-female'
                                      : 'hra-eye-right-male',
                                  );
                                  onStructureChosen?.();
                                }}
                                className="obs-btn justify-center px-2 py-1 text-[10px]"
                              >
                                Right Eye Studio
                              </button>
                              <button
                                type="button"
                                data-testid="open-ear-studio-btn"
                                onClick={() => {
                                  setActiveMode('deep-organ', 'spl-ear-middle-inner-right');
                                  onStructureChosen?.();
                                }}
                                className="obs-btn col-span-2 justify-center px-2 py-1 text-[10px]"
                              >
                                Middle &amp; Inner Ear Studio (15 Parts · SPL)
                              </button>
                              <button
                                type="button"
                                data-testid="open-left-labyrinth-studio-btn"
                                onClick={() => {
                                  setActiveMode('deep-organ', 'hra-ear-bony-labyrinth-left');
                                  onStructureChosen?.();
                                }}
                                className="obs-btn justify-center px-2 py-1 text-[10px]"
                              >
                                Left Labyrinth
                              </button>
                              <button
                                type="button"
                                data-testid="open-right-labyrinth-studio-btn"
                                onClick={() => {
                                  setActiveMode('deep-organ', 'hra-ear-bony-labyrinth-right');
                                  onStructureChosen?.();
                                }}
                                className="obs-btn justify-center px-2 py-1 text-[10px]"
                              >
                                Right Labyrinth
                              </button>
                            </div>
                          )}

                          {sysId === 'urinary' && (
                            <div className="grid grid-cols-2 gap-1">
                              <button
                                type="button"
                                data-testid="open-left-kidney-studio-btn"
                                onClick={() => {
                                  setActiveMode(
                                    'deep-organ',
                                    activeMode === 'full-body-female'
                                      ? 'hra-kidney-left-female'
                                      : 'hra-kidney-left-male',
                                  );
                                  onStructureChosen?.();
                                }}
                                className="obs-btn justify-center px-2 py-1 text-[10px]"
                              >
                                Left Kidney Studio
                              </button>
                              <button
                                type="button"
                                data-testid="open-right-kidney-studio-btn"
                                onClick={() => {
                                  setActiveMode(
                                    'deep-organ',
                                    activeMode === 'full-body-female'
                                      ? 'hra-kidney-right-female'
                                      : 'hra-kidney-right-male',
                                  );
                                  onStructureChosen?.();
                                }}
                                className="obs-btn justify-center px-2 py-1 text-[10px]"
                              >
                                Right Kidney Studio
                              </button>
                            </div>
                          )}

                          {sysId === 'skeletal' && (
                            <button
                              type="button"
                              data-testid="open-dental-studio-btn"
                              onClick={() => {
                                setActiveMode('deep-organ', 'bp3d-dental-arch-male');
                                onStructureChosen?.();
                              }}
                              className="obs-btn w-full justify-center px-2 py-1 text-[10px]"
                            >
                              Dental &amp; Oral Arch Studio (28 Teeth)
                            </button>
                          )}

                          {activeMode === 'full-body-female' && sysId === 'reproductive' && (
                            <div className="grid grid-cols-2 gap-1">
                              <button
                                type="button"
                                data-testid="open-mammary-studio-btn"
                                onClick={() => {
                                  setActiveMode('deep-organ', 'hra-mammary-female');
                                  onStructureChosen?.();
                                }}
                                className="obs-btn justify-center px-2 py-1 text-[10px]"
                              >
                                Mammary Studio
                              </button>
                              <button
                                type="button"
                                data-testid="open-placenta-studio-btn"
                                onClick={() => {
                                  setActiveMode('deep-organ', 'hra-placenta-female');
                                  onStructureChosen?.();
                                }}
                                className="obs-btn justify-center px-2 py-1 text-[10px]"
                                title="Separate pregnancy reproductive-state reference studio"
                              >
                                Placenta (Gravid)
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Filtered Search Results OR Real Nested FMA Anatomical Categories */}
                      {filterLower ? (
                        <div className="max-h-44 space-y-0.5 overflow-y-auto">
                          {matchingFiltered.slice(0, 28).map((s) => (
                            <button
                              key={s.id}
                              type="button"
                              onMouseEnter={() => setHoveredStructure(s.id)}
                              onMouseLeave={() => setHoveredStructure(null)}
                              onClick={() => {
                                navigateToStructure(s.id, { focusCamera: true });
                                onStructureChosen?.();
                              }}
                              className="flex w-full items-center justify-between rounded px-2 py-1 text-left text-[11px] hover:bg-[var(--surface-control)]"
                              style={{ color: 'var(--ink-secondary)' }}
                            >
                              <span className="truncate">{s.commonName}</span>
                              <span className="tabular-telemetry text-[9px]" style={{ color: 'var(--ink-tertiary)' }}>
                                {s.ontologyId}
                              </span>
                            </button>
                          ))}
                        </div>
                      ) : activeMode === 'full-body-male' && systemRootGroups.length > 0 ? (
                        <div className="space-y-0.5 pt-0.5">
                          {systemRootGroups.map((rg) => renderGroupBranch(rg, 0))}
                        </div>
                      ) : (
                        <div className="max-h-56 space-y-0.5 overflow-y-auto">
                          {bundles
                            .flatMap((b) => structuresByBundleId.get(b.bundleId) ?? [])
                            .map((s) => (
                              <button
                                key={s.id}
                                type="button"
                                onMouseEnter={() => setHoveredStructure(s.id)}
                                onMouseLeave={() => setHoveredStructure(null)}
                                onClick={() => {
                                  navigateToStructure(s.id, { focusCamera: true });
                                  onStructureChosen?.();
                                }}
                                className="flex w-full items-center justify-between rounded px-2 py-1 text-left text-[11px] hover:bg-[var(--surface-control)]"
                                style={{ color: 'var(--ink-secondary)' }}
                              >
                                <span className="truncate">{s.commonName}</span>
                                <span className="tabular-telemetry text-[9px]" style={{ color: 'var(--ink-tertiary)' }}>
                                  {s.ontologyId}
                                </span>
                              </button>
                            ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {/* Microscopic & Molecular Biological Scale Section */}
            <div className="mt-2 pt-3" style={{ borderColor: 'var(--border-hairline)' }}>
              <div className="px-2 pb-1.5 text-[10px] font-medium" style={{ color: 'var(--ink-tertiary)' }}>
                Microscopic & Molecular Scales
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveMode('molecular');
                  onStructureChosen?.();
                }}
                className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors hover:bg-[var(--surface-control)]"
                style={{ color: 'var(--ink-primary)' }}
              >
                <span className="flex items-center gap-2">
                  <Atom className="h-3.5 w-3.5" aria-hidden="true" style={{ color: 'var(--accent-micro)' }} />
                  <span>Molecular (PDB: 2DN1)</span>
                </span>
                <span
                  className="tabular-telemetry rounded px-1.5 py-0.5 text-[10px]"
                  style={{
                    backgroundColor: 'var(--accent-micro-surface)',
                    color: 'var(--accent-micro)',
                  }}
                >
                  12 3D
                </span>
              </button>

              <div className="mt-1 space-y-0.5 px-2.5 text-[11px]" style={{ color: 'var(--ink-tertiary)' }}>
                <div className="flex items-center justify-between py-0.5">
                  <span>Tissues, Cells & Organelles</span>
                  <span className="text-[10px]">10 Ontology</span>
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* Single-Specimen Modes (Female Skeleton, Deep Organ Studio, Molecular 2DN1) */
          <div className="space-y-3 px-1.5">
            {activeSingleBundles.map((b) => {
              const op = bundleOpacity[b.bundleId] ?? 1;
              const rawList = structuresByBundleId.get(b.bundleId) ?? [];
              const filtered = filterLower
                ? rawList.filter(
                    (s) =>
                      s.commonName.toLowerCase().includes(filterLower) ||
                      s.ontologyId.toLowerCase().includes(filterLower),
                  )
                : rawList;

              return (
                <div key={b.bundleId} className="space-y-2.5">
                  <div className="space-y-1.5 border-b pb-2.5" style={{ borderColor: 'var(--border-hairline)' }}>
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: SYSTEM_ACCENT_VAR[b.system] }}
                      />
                      <span className="text-xs font-medium" style={{ color: 'var(--ink-primary)' }}>
                        {b.label}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px]" style={{ color: 'var(--ink-tertiary)' }}>
                        Opacity
                      </span>
                      <input
                        type="range"
                        min={0.1}
                        max={1}
                        step={0.05}
                        value={op}
                        aria-label={`${b.label} opacity`}
                        onChange={(e) => setBundleOpacity(b.bundleId, Number(e.target.value))}
                        className="human-range flex-1"
                      />
                      <span className="tabular-telemetry w-7 text-right text-[10px]" style={{ color: 'var(--ink-secondary)' }}>
                        {Math.round(op * 100)}%
                      </span>
                    </div>
                  </div>

                  <div className="space-y-0.5">
                    {filtered.slice(0, denver ? filtered.length : 80).map((s) => {
                      const isSel = s.id === selectedStructureId;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onMouseEnter={() => setHoveredStructure(s.id)}
                          onMouseLeave={() => setHoveredStructure(null)}
                          onFocus={() => setHoveredStructure(s.id)}
                          onBlur={() => setHoveredStructure(null)}
                          onClick={() => {
                            navigateToStructure(s.id, { focusCamera: true });
                            onStructureChosen?.();
                          }}
                          className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors hover:bg-[var(--surface-control)]"
                          style={{
                            backgroundColor: isSel ? 'var(--accent-bio-surface)' : 'transparent',
                            color: isSel ? 'var(--accent-bio)' : 'var(--ink-secondary)',
                          }}
                        >
                          <span className="truncate">{s.commonName}</span>
                          <span className="tabular-telemetry shrink-0 text-[10px]" style={{ color: 'var(--ink-tertiary)' }}>
                            {s.ontologyId}
                          </span>
                        </button>
                      );
                    })}
                    {!denver && filtered.length > 80 && (
                      <div className="px-2 py-1 text-[10px]" style={{ color: 'var(--ink-tertiary)' }}>
                        Showing 80 of {filtered.length} structures — filter above to narrow.
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Compact Instrument Telemetry & Quality Footer */}
      <footer
        className="space-y-1.5 border-t px-3.5 py-2.5 text-[11px]"
        style={{
          borderColor: 'var(--border-hairline)',
          backgroundColor: 'var(--surface-panel-solid)',
        }}
      >
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--ink-tertiary)' }}>
            <Activity className="h-3 w-3" aria-hidden="true" style={{ color: 'var(--ink-success)' }} />
            <span className="tabular-telemetry text-[10px]">
              {perf ? `${perf.fps} FPS · ${perf.calls} calls` : 'Telemetry…'}
            </span>
          </span>

          <div className="flex items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1 text-[10px]" style={{ color: 'var(--ink-secondary)' }}>
              <input
                type="checkbox"
                checked={reducedMotion}
                onChange={(e) => setReducedMotion(e.target.checked)}
              />
              <span>Calm</span>
            </label>

            <select
              aria-label="Rendering Quality Profile"
              value={qualityProfile}
              onChange={(e) => setQualityProfile(e.target.value as QualityProfile)}
              className="obs-select px-1.5 py-0.5 text-[10px]"
            >
              <option value="desktop-high">High</option>
              <option value="balanced">Balanced</option>
              <option value="mobile">Mobile</option>
            </select>
          </div>
        </div>
      </footer>
    </div>
  );
}

/**
 * Desktop collapsible Left-Side Anatomical System Navigator.
 */
export function SystemLayerDock() {
  const leftDockOpen = useObservatoryStore((s) => s.leftDockOpen);
  const chapterDrawerOpen = useObservatoryStore((s) => s.chapterDrawerOpen);
  const toggleLeftDock = useObservatoryStore((s) => s.toggleLeftDock);
  const focusMode = useObservatoryStore((s) => s.focusMode);
  const viewportWidth = useObservatoryStore((s) => s.viewportWidth);
  const activeMode = useLayerStore((s) => s.activeMode);
  const activeDeepOrganBundleId = useLayerStore((s) => s.activeDeepOrganBundleId);
  const activeMicroScene = useMicroStore((s) => s.activeMicroScene);
  const cardiacExpanded = useSimulationStore((s) => s.controlPanelExpanded);
  const liveStudioActive = useSimulationStore((s) => s.liveStudioActive);
  const selectedModuleId = useSimulationStore((s) => s.activeModuleId);

  if (focusMode || viewportWidth < 1024) return null;

  const isPhysiologyConsoleOpen =
    Boolean(
      resolveActivePhysiologyModule(
        activeMode,
        activeDeepOrganBundleId,
        activeMicroScene,
        liveStudioActive,
        selectedModuleId,
      ),
    ) &&
    cardiacExpanded &&
    !leftDockOpen &&
    !chapterDrawerOpen;

  return (
    <>
      {!leftDockOpen && !isPhysiologyConsoleOpen && !chapterDrawerOpen && (
        <button
          type="button"
          data-testid="expand-systems-rail-btn"
          onClick={toggleLeftDock}
          aria-label="Open Anatomical Systems Navigator"
          className="obs-btn fixed top-[calc(var(--header-height)+0.625rem)] left-3 hidden h-9 px-3 lg:inline-flex"
          style={{ zIndex: 'var(--z-hud-chrome)' }}
        >
          <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
          <span>Systems</span>
        </button>
      )}

      <aside
        id="anatomy-structure-tree"
        aria-label="Anatomical Systems Navigator"
        aria-hidden={!leftDockOpen}
        inert={!leftDockOpen}
        data-testid="system-layer-dock"
        className={`hud-glass-panel fixed top-[calc(var(--header-height)+0.625rem)] bottom-4 left-3 hidden w-[var(--rail-left-width)] flex-col overflow-hidden rounded-xl transition-transform duration-300 lg:flex ${
          leftDockOpen ? 'translate-x-0' : '-translate-x-[115%] pointer-events-none'
        }`}
        style={{
          zIndex: 'var(--z-hud-chrome)',
          transitionTimingFunction: 'var(--ease-instrument)',
        }}
      >
        <div
          className="flex items-center justify-between border-b px-3.5 py-2.5"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <h2 className="text-xs font-semibold tracking-wide" style={{ color: 'var(--ink-primary)' }}>
            Anatomical Systems
          </h2>
          <button
            type="button"
            data-testid="collapse-systems-rail-btn"
            onClick={toggleLeftDock}
            aria-label="Collapse Anatomical Systems Navigator"
            className="flex h-6 w-6 items-center justify-center rounded-md transition-colors hover:bg-[var(--surface-control)]"
            style={{ color: 'var(--ink-tertiary)' }}
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <SystemNavigatorBody />
      </aside>
    </>
  );
}
