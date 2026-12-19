import {
  Atom,
  BookOpen,
  Columns2,
  Compass,
  HelpCircle,
  Maximize2,
  Minimize2,
  Scale,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { navigateToStructure } from '../../engine/navigateToStructure';
import {
  launchPhysiologyStudio,
  resolveActivePhysiologyModule,
} from '../../engine/physiology/studioLauncher';
import { findEquivalentStructureForSexMode } from '../../engine/referenceSwitching';
import { useAtlasDataStore, type SearchHit } from '../../store/useAtlasDataStore';
import { useLayerStore, type ObservatoryMode } from '../../store/useLayerStore';
import { useMicroStore } from '../../store/useMicroStore';
import { useNarrativeStore } from '../../store/useNarrativeStore';
import { useObservatoryStore, type TopNavSection } from '../../store/useObservatoryStore';
import { useSelectionStore } from '../../store/useSelectionStore';
import { useSimulationStore } from '../../store/useSimulationStore';
import { SYSTEM_ACCENT_VAR, SYSTEM_DISPLAY_LABELS } from './systemTheme';

export type ActiveModalId = 'coverage' | 'licenses' | 'shortcuts' | 'compare' | null;

export interface HeaderToolbarProps {
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  onOpenModal: (id: Exclude<ActiveModalId, null>) => void;
  onOpenLearning: () => void;
}

/**
 * Single-row 52px observatory navigation bar across all breakpoints (390px–1920px).
 * Never wraps onto multiple rows or obstructs the 3D human specimen on mobile.
 */
export function HeaderToolbar({ searchInputRef, onOpenModal, onOpenLearning }: HeaderToolbarProps) {
  const manifest = useAtlasDataStore((s) => s.manifest);
  const searchStructures = useAtlasDataStore((s) => s.searchStructures);

  const activeMode = useLayerStore((s) => s.activeMode);
  const activeDeepOrganBundleId = useLayerStore((s) => s.activeDeepOrganBundleId);
  const setActiveMode = useLayerStore((s) => s.setActiveMode);

  const experienceView = useObservatoryStore((s) => s.experienceView);
  const focusMode = useObservatoryStore((s) => s.focusMode);
  const chapterDrawerOpen = useObservatoryStore((s) => s.chapterDrawerOpen);
  const physiologyPreviewOpen = useObservatoryStore((s) => s.physiologyPreviewOpen);
  const enterExplorer = useObservatoryStore((s) => s.enterExplorer);
  const returnToHero = useObservatoryStore((s) => s.returnToHero);
  const setActiveNavSection = useObservatoryStore((s) => s.setActiveNavSection);
  const setChapterDrawerOpen = useObservatoryStore((s) => s.setChapterDrawerOpen);
  const setPhysiologyPreviewOpen = useObservatoryStore((s) => s.setPhysiologyPreviewOpen);
  const setSearchPaletteOpen = useObservatoryStore((s) => s.setSearchPaletteOpen);
  const setInlineSearchOpen = useObservatoryStore((s) => s.setInlineSearchOpen);
  const toggleFocusMode = useObservatoryStore((s) => s.toggleFocusMode);

  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const searchContainerRef = useRef<HTMLDivElement>(null);

  const deepOrganBundles = useMemo(
    () => manifest?.bundles.filter((b) => b.mode === 'deep-organ') ?? [],
    [manifest],
  );

  const hits: SearchHit[] = useMemo(() => {
    if (!query.trim()) return [];
    return searchStructures(query, 24);
  }, [query, searchStructures]);

  useEffect(() => {
    if (searchOpen) document.getElementById('header-option-' + activeIndex)?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, searchOpen]);

  useEffect(() => {
    setActiveIndex(0);
  }, [hits.length, query]);

  useEffect(() => {
    setInlineSearchOpen(searchOpen && query.trim().length > 0);
  }, [searchOpen, query, setInlineSearchOpen]);

  useEffect(() => {
    const onPointerDownOutside = (e: PointerEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(e.target as Node)
      ) {
        setSearchOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDownOutside);
    return () => window.removeEventListener('pointerdown', onPointerDownOutside);
  }, []);

  const commitHit = (hit: SearchHit) => {
    navigateToStructure(hit.id, { focusCamera: true });
    setSearchOpen(false);
  };

  const handleModeSwitch = (mode: ObservatoryMode, deepBundleId?: string) => {
    if (experienceView === 'hero') {
      enterExplorer();
    }
    const selStore = useSelectionStore.getState();
    const { structureById, database } = useAtlasDataStore.getState();
    const prevSelectedId = selStore.selectedStructureId;
    let nextEquivalentId: string | null = null;
    let nextEquivalentName: string | undefined;

    if (prevSelectedId) {
      const cur = structureById.get(prevSelectedId);
      if (
        (mode === 'full-body-male' || mode === 'full-body-female') &&
        cur &&
        database
      ) {
        const res = findEquivalentStructureForSexMode(cur, mode, database.structures);
        const studioOnly = mode === 'full-body-female' && res.equivalent?.meshIds.some(m => m.bundleId === 'du-lower-limb-female') &&
          !res.equivalent.meshIds.some(m => m.bundleId.startsWith('atlas-') && m.sex === 'female');
        if (studioOnly) {
          selStore.clearAllSelection();
          selStore.announce('This surface is available in the separate Denver studio.');
        } else if (res.equivalent) {
          nextEquivalentId = res.equivalent.id;
          nextEquivalentName = res.equivalent.commonName;
        } else {
          selStore.selectStructure(null);
          selStore.announce(res.reason);
        }
      } else {
        const belongs = cur?.meshIds.some((m) => {
          if (mode === 'deep-organ') return m.bundleId === (deepBundleId ?? activeDeepOrganBundleId);
          if (mode === 'molecular') return m.bundleId === 'molecular-hemoglobin-2dn1';
          if (mode === 'full-body-female') return m.sex === 'female' || m.sex === 'both';
          return m.sex === 'male' || m.sex === 'both';
        });
        if (!belongs) {
          selStore.selectStructure(null);
        }
      }
    }
    setActiveMode(mode, deepBundleId);
    if (nextEquivalentId && nextEquivalentId !== prevSelectedId) {
      selStore.selectStructure(nextEquivalentId, nextEquivalentName);
    }
    if (mode === 'micro' || mode === 'molecular') {
      useObservatoryStore.getState().setLeftDockOpen(false);
      useMicroStore.getState().setMicroPanelExpanded(true);
    }
    setActiveNavSection(mode === 'molecular' || mode === 'micro' ? 'micro' : 'atlas');
  };

  const handlePrimaryNav = (section: TopNavSection) => {
    if (section === 'journey') {
      if (experienceView === 'hero') {
        const nar = useNarrativeStore.getState();
        if (nar.narrativeMode === 'HERO') {
          nar.setNarrativeMode('NARRATIVE_RAIL');
          nar.requestScrollToProgress(0.085, useLayerStore.getState().reducedMotion);
        } else if (nar.narrativeMode === 'FREE_INSPECT') {
          nar.resumeJourney();
        }
      } else {
        setChapterDrawerOpen(!chapterDrawerOpen);
      }
      return;
    }
    if (section === 'atlas') {
      if (experienceView === 'hero') {
        enterExplorer();
      }
      useSimulationStore.getState().setLiveStudioActive(false);
      setChapterDrawerOpen(false);
      setPhysiologyPreviewOpen(false);
      if (activeMode === 'molecular') {
        handleModeSwitch('full-body-male');
      } else {
        setActiveNavSection('atlas');
      }
      return;
    }
    if (section === 'physiology') {
      setChapterDrawerOpen(false);
      setPhysiologyPreviewOpen(false);
      launchPhysiologyStudio('cardiac');
      return;
    }
    if (section === 'micro') {
      setChapterDrawerOpen(false);
      setPhysiologyPreviewOpen(false);
      if (activeMode !== 'micro' && activeMode !== 'molecular') {
        useMicroStore.getState().setActiveMicroScene('bloodstream');
        handleModeSwitch('micro');
      } else {
        useObservatoryStore.getState().setLeftDockOpen(false);
        useMicroStore.getState().setMicroPanelExpanded(true);
        setActiveNavSection('micro');
      }
      return;
    }
  };

  const isHero = experienceView === 'hero';

  return (
    <header
      className={`fixed top-0 right-0 left-0 flex h-[var(--header-height)] items-center justify-between gap-2 px-3 transition-colors sm:px-5 ${
        isHero ? '' : 'hud-glass-panel border-x-0 border-t-0'
      }`}
      style={{
        zIndex: 'var(--z-hover-chip)',
        paddingTop: 'var(--safe-top)',
        backgroundColor: isHero ? 'transparent' : undefined,
        borderColor: isHero ? 'transparent' : 'var(--border-hairline)',
      }}
    >
      {/* Left: HUMAN Identity + Primary Destinations */}
      <div className="flex min-w-0 items-center gap-2 xl:gap-5">
        <button
          type="button"
          data-testid="brand-home-btn"
          onClick={() => {
            if (isHero) {
              enterExplorer();
            } else {
              returnToHero();
            }
          }}
          aria-label={isHero ? 'HUMAN — Enter Anatomy Explorer' : 'HUMAN — Return to Entrance'}
          className="flex shrink-0 items-center min-h-11 rounded-md px-1 text-left"
        >
          <picture>
            <source media="(max-width: 639px)" srcSet="/brand/symbol.svg" />
            <img src="/brand/primary.svg" alt="" width="116" height="24" className="w-7 h-auto sm:w-[116px]" />
          </picture>
        </button>

        {/* Primary Observatory Destinations (Desktop) */}
        <nav aria-label="Primary Observatory Navigation" className="hidden items-center gap-0.5 lg:flex">
          {(
            [
              { id: 'journey', label: 'Journey' },
              { id: 'atlas', label: 'Atlas' },
              { id: 'physiology', label: 'Physiology' },
              { id: 'micro', label: 'Micro' },
            ] as const
          ).map((item) => {
            const simSt = useSimulationStore.getState();
            const activePhys = resolveActivePhysiologyModule(
              activeMode,
              activeDeepOrganBundleId,
              useMicroStore.getState().activeMicroScene,
              simSt.liveStudioActive,
              simSt.activeModuleId,
            );
            const isPhysiologyStudio = Boolean(activePhys);
            const isMicroOrMol =
              (activeMode === 'micro' || activeMode === 'molecular') && !isPhysiologyStudio;
            const isActive =
              (isHero && item.id === 'journey') ||
              (!isHero &&
                ((item.id === 'journey' && chapterDrawerOpen) ||
                  (item.id === 'physiology' && isPhysiologyStudio && !chapterDrawerOpen) ||
                  (item.id === 'micro' && isMicroOrMol && !chapterDrawerOpen) ||
                  (item.id === 'atlas' &&
                    !isPhysiologyStudio &&
                    !isMicroOrMol &&
                    !chapterDrawerOpen)));

            return (
              <button
                key={item.id}
                type="button"
                data-testid={`nav-${item.id}`}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => handlePrimaryNav(item.id)}
                className="relative inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors"
                style={{
                  color: isActive ? 'var(--ink-primary)' : 'var(--ink-secondary)',
                  backgroundColor: isActive ? 'var(--surface-control)' : 'transparent',
                }}
              >
                <span>{item.label}</span>
              </button>
            );
          })}

          {/* Learning Dropdown (Coverage Matrix, Sources & Licenses, Keyboard Guide + Upcoming Courses) */}
          <button type="button" data-testid="nav-learning" onClick={onOpenLearning}
            className="obs-btn h-8 gap-1.5 px-2.5 text-xs">
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            Learn
          </button>
        </nav>
        <button type="button" data-testid="mobile-nav-learning" onClick={onOpenLearning}
          aria-label="HUMAN Learn" title="HUMAN Learn" className="obs-btn h-11 w-11 lg:hidden">
          <BookOpen className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Center: Specimen Mode Selector (Explorer Desktop) */}
      {!isHero && !focusMode && (
        <div
          aria-label="Specimen Scale & Reference Mode"
          className="hidden items-center gap-1 rounded-lg border p-0.5 xl:flex"
          style={{
            backgroundColor: 'var(--surface-panel-solid)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          {(
            [
              ['full-body-male', 'Male Atlas', 'Male'],
              ['full-body-female', 'Female Atlas', 'Female'],
              ['deep-organ', 'Deep Organ', 'Organs'],
              ['micro', 'Micro', 'Micro'],
              ['molecular', 'Molecular', 'Mol'],
            ] as const
          ).map(([modeId, fullLabel, compactLabel]) => {
            const active = activeMode === modeId;
            return (
              <button
                key={modeId}
                type="button"
                data-testid={`mode-btn-${modeId}`}
                aria-pressed={active}
                onClick={() => handleModeSwitch(modeId)}
                className="whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium transition-colors"
                style={{
                  backgroundColor: active ? 'var(--accent-bio-surface)' : 'transparent',
                  color: active ? 'var(--accent-bio)' : 'var(--ink-secondary)',
                }}
              >
                <span className={activeMode === 'deep-organ' ? 'hidden 2xl:inline' : ''}>
                  {fullLabel}
                </span>
                {activeMode === 'deep-organ' && (
                  <span className="2xl:hidden">{compactLabel}</span>
                )}
              </button>
            );
          })}

          {activeMode === 'deep-organ' && deepOrganBundles.length > 0 && (
            <select
              aria-label="Select Deep Reference Organ"
              data-testid="deep-organ-select"
              value={activeDeepOrganBundleId}
              onChange={(e) => handleModeSwitch('deep-organ', e.target.value)}
              className="obs-select ml-0.5 max-w-48 truncate px-2 py-1 text-[11px] font-medium"
            >
              {deepOrganBundles.map((b) => {
                const shortTitle = (b.label.split('—')[0] ?? b.label).trim();
                const sexTag =
                  b.sex === 'female'
                    ? shortTitle.toLowerCase().includes('female')
                      ? ''
                      : ' (F)'
                    : b.sex === 'male'
                      ? shortTitle.toLowerCase().includes('male')
                        ? ''
                        : ' (M)'
                      : '';
                return (
                  <option key={b.bundleId} value={b.bundleId}>
                    {shortTitle}
                    {sexTag} ({b.meshCount})
                  </option>
                );
              })}
            </select>
          )}
        </div>
      )}

      {/* Right: Global Intelligent Anatomy Search + Compact Utility Controls */}
      <div className="flex items-center gap-1.5">
        {/* Desktop Inline Search Combobox */}
        {!focusMode && (
          <div ref={searchContainerRef} onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) setSearchOpen(false);
          }} className="relative hidden w-40 md:block xl:w-48 2xl:w-60">
            <div className="relative flex items-center">
              <Search
                className="pointer-events-none absolute left-2.5 h-3.5 w-3.5"
                aria-hidden="true"
                style={{ color: 'var(--ink-tertiary)' }}
              />
              <input
                ref={searchInputRef}
                type="search"
                role="combobox"
                autoComplete="off"
                spellCheck={false}
                aria-label="Search anatomical and molecular structures"
                aria-expanded={searchOpen && Boolean(query.trim())}
                aria-controls={searchOpen && query.trim() ? 'anatomy-search-listbox' : undefined}
                aria-activedescendant={searchOpen && hits[activeIndex] ? 'header-option-' + activeIndex : undefined}
                aria-autocomplete="list"
                data-testid="anatomy-search-input"
                value={query}
                placeholder="Search…"
                onFocus={() => {
                  setSearchOpen(true);
                  useSelectionStore.getState().setHoveredStructure(null);
                }}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSearchOpen(true);
                  useSelectionStore.getState().setHoveredStructure(null);
                }}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                  if (e.key === 'Tab') {
                    setSearchOpen(false);
                  } else if (e.key === 'PageDown' || e.key === 'PageUp') {
                    e.preventDefault();
                    setSearchOpen(true);
                    setActiveIndex((i) => Math.max(0, Math.min(hits.length - 1, i + (e.key === 'PageDown' ? 5 : -5))));
                  } else if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setSearchOpen(true);
                    setActiveIndex((i) => (hits.length > 0 ? (i + 1) % hits.length : 0));
                  } else if (e.key === 'ArrowUp') {
                    setSearchOpen(true);
                    e.preventDefault();
                    setActiveIndex((i) =>
                      hits.length > 0 ? (i - 1 + hits.length) % hits.length : 0,
                    );
                  } else if (e.key === 'Enter' && hits[activeIndex]) {
                    e.preventDefault();
                    commitHit(hits[activeIndex]);
                  } else if (e.key === 'Escape') {
                    setSearchOpen(false);
                    (e.target as HTMLInputElement).blur();
                  }
                }}
                className="w-full rounded-lg border py-1.5 pr-12 pl-8 text-xs transition-colors"
                style={{
                  backgroundColor: 'var(--surface-panel-solid)',
                  borderColor: searchOpen ? 'var(--border-strong)' : 'var(--border-hairline)',
                  color: 'var(--ink-primary)',
                }}
              />
              {query ? (
                <button
                  type="button"
                  aria-label="Clear search query"
                  onClick={() => {
                    setQuery('');
                    searchInputRef.current?.focus();
                  }}
                  className="absolute right-2 rounded p-0.5"
                  style={{ color: 'var(--ink-tertiary)' }}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : (
                <kbd
                  aria-hidden="true"
                  className="tabular-telemetry pointer-events-none absolute right-2 rounded border px-1 py-0.5 text-[10px]"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--ink-tertiary)',
                  }}
                >
                  {/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘K' : 'Ctrl K'}
                </kbd>
              )}
            </div>

            {searchOpen && query.trim().length > 0 && (
              <ul
                id="anatomy-search-listbox"
                role="listbox" aria-label="Anatomical results"
                data-testid="anatomy-search-results"
                className="hud-solid-panel observatory-scroll absolute right-0 mt-1.5 max-h-80 w-[340px] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-xl p-1.5"
                style={{ zIndex: 'var(--z-modal)' }}
              >
                {hits.length === 0 ? (
                  <li role="option" aria-disabled="true" className="px-3 py-2.5 text-xs" style={{ color: 'var(--ink-tertiary)' }}>
                    No matches for “{query}”. Try a shorter name or remove the side.
                  </li>
                ) : (
                  hits.map((hit, idx) => {
                    const isSelected = idx === activeIndex;
                    return (
                      <li key={hit.id} role="option" aria-selected={isSelected} id={'header-option-' + idx}
                          data-testid={`search-result-${hit.id}`}
                          onMouseDown={(event) => event.preventDefault()}
                          onMouseMove={() => setActiveIndex(idx)}
                          onClick={() => commitHit(hit)}
                          className="cursor-pointer flex w-full items-start justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors"
                          style={{
                            backgroundColor: isSelected
                              ? 'var(--surface-control-hover)'
                              : 'transparent',
                          }}
                        >
                          <div className="min-w-0">
                            <div className="break-words font-medium" style={{ color: 'var(--ink-primary)' }}>
                              {hit.commonName}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                              <span
                                className="inline-block h-1.5 w-1.5 rounded-full"
                                style={{ backgroundColor: SYSTEM_ACCENT_VAR[hit.system] }}
                              />
                              <span style={{ color: 'var(--ink-secondary)' }}>
                                {SYSTEM_DISPLAY_LABELS[hit.system]}
                              </span>
                              {hit.referenceContext === 'male-reference' && (
                                <span style={{ color: 'var(--ink-secondary)' }}>· Male</span>
                              )}
                              {hit.referenceContext === 'female-reference' && (
                                <span style={{ color: 'var(--ink-secondary)' }}>· Female</span>
                              )}
                              {hit.referenceContext === 'shared-reference' && (
                                <span style={{ color: 'var(--ink-secondary)' }}>· Shared</span>
                              )}
                              {hit.scientificName && (
                                <span className="font-editorial truncate italic" style={{ color: 'var(--ink-secondary)' }}>
                                  {hit.scientificName}
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="flex shrink-0 flex-col items-end gap-0.5">
                            <span
                              className="tabular-telemetry text-[10px]"
                              style={{ color: 'var(--ink-secondary)' }}
                            >
                              {hit.ontologyId}
                            </span>
                            <div className="flex items-center gap-1">
                              {(hit.laterality === 'left' || hit.laterality === 'right') && (
                                <span
                                  className="rounded px-1 py-0.5 text-[9px] font-semibold uppercase"
                                  style={{
                                    backgroundColor: 'var(--surface-control)',
                                    color: 'var(--ink-secondary)',
                                  }}
                                >
                                  {hit.laterality === 'left' ? 'L' : 'R'}
                                </span>
                              )}
                              <span
                                className="rounded px-1.5 py-0.5 text-[10px] font-medium"
                                style={{
                                  backgroundColor:
                                    hit.availability === 'information-only' || !hit.has3DGeometry
                                      ? 'var(--accent-neural-surface)'
                                      : 'var(--accent-bio-surface)',
                                  color:
                                    hit.availability === 'information-only' || !hit.has3DGeometry
                                      ? 'var(--accent-neural)'
                                      : 'var(--accent-bio)',
                                }}
                              >
                                {hit.availability === 'studio'
                                  ? '3D Studio'
                                  : hit.availability === 'full-body' || hit.has3DGeometry
                                    ? '3D Body'
                                    : 'Info Only'}
                              </span>
                            </div>
                          </div>
                      </li>
                    );
                  })
                )}
              </ul>
            )}
          </div>
        )}

        {/* Mobile / Compact Search Palette Trigger */}
        <button
          type="button"
          data-testid="mobile-search-trigger-btn"
          aria-label="Open Global Anatomy Search"
          onClick={() => setSearchPaletteOpen(true)}
          className="obs-btn touch-target h-9 w-9 md:hidden"
        >
          <Search className="h-4 w-4" aria-hidden="true" />
        </button>

        {/* Compact Mode Dropdown on Tablet/Small Laptop (< 1280px, Explorer only) */}
        {!isHero && !focusMode && (
          <select
            aria-label="Specimen Scale Mode"
            data-testid="compact-mode-select"
            value={activeMode === 'deep-organ' ? `deep::${activeDeepOrganBundleId}` : activeMode}
            onChange={(e) => {
              const val = e.target.value;
              if (val.startsWith('deep::')) {
                handleModeSwitch('deep-organ', val.slice(6));
              } else {
                handleModeSwitch(val as ObservatoryMode);
              }
            }}
            className="obs-select h-9 max-w-[132px] truncate px-2 text-xs font-medium xl:hidden"
          >
            <option value="full-body-male">Male Atlas</option>
            <optgroup label="Female anatomy">
              <option value="full-body-female">Female Atlas</option>
              {deepOrganBundles.some((b) => b.bundleId === 'du-lower-limb-female') &&
                <option value="deep::du-lower-limb-female">Denver legs</option>}
            </optgroup>
            {deepOrganBundles.filter((b) => b.bundleId !== 'du-lower-limb-female').map((b) => (
              <option key={b.bundleId} value={`deep::${b.bundleId}`}>
                {'Organ: ' + (b.label.split('—')[0] ?? b.label).trim()}
              </option>
            ))}
            <option value="micro">Microscopic Studio</option>
            <option value="molecular">Molecular (PDB)</option>
          </select>
        )}

        {/* Focus Mode Toggle (Explorer Desktop) */}
        {!isHero && (
          <button
            type="button"
            data-testid="focus-mode-btn"
            aria-pressed={focusMode}
            title={focusMode ? 'Exit Focus Mode (F)' : 'Anatomical Focus Mode (F)'}
            aria-label={focusMode ? 'Exit Focus Mode' : 'Enter Anatomical Focus Mode'}
            onClick={toggleFocusMode}
            className="obs-btn hidden h-8 px-2.5 lg:inline-flex"
          >
            {focusMode ? (
              <>
                <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Exit Focus</span>
              </>
            ) : (
              <>
                <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden 2xl:inline">Focus</span>
              </>
            )}
          </button>
        )}

        {/* Quick Governance & Help Triggers (preserving test IDs) */}
        <button
          type="button"
          data-testid="open-comparison-modal-btn"
          onClick={() => onOpenModal('compare')}
          title="Male & Female Anatomical Comparison"
          aria-label="Open Male and Female Anatomical Comparison"
          className="obs-btn hidden h-8 w-8 sm:inline-flex"
        >
          <Columns2 className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          data-testid="open-coverage-modal-btn"
          onClick={() => onOpenModal('coverage')}
          title="17-Domain Coverage Matrix"
          aria-label="Open 17-Domain Anatomical Coverage Matrix"
          className="obs-btn hidden h-8 w-8 sm:inline-flex"
        >
          <Scale className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          data-testid="open-licenses-modal-btn"
          onClick={() => onOpenModal('licenses')}
          title="Scientific Sources & SPDX Licenses"
          aria-label="Open Scientific Sources and SPDX Asset Licenses"
          className="obs-btn hidden h-8 w-8 sm:inline-flex"
        >
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          data-testid="open-shortcuts-modal-btn"
          onClick={() => onOpenModal('shortcuts')}
          title="Keyboard & Accessibility Guide (?)"
          aria-label="Open Keyboard and Accessibility Controls"
          className="obs-btn touch-target h-8 w-8"
        >
          <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Transparent Physiology Upcoming Preview Popover (zero fake sliders!) */}
      {physiologyPreviewOpen && !isHero && (
        <div
          role="dialog"
          aria-label="Physiology Module Roadmap"
          className="hud-solid-panel absolute top-[calc(var(--header-height)+0.5rem)] left-44 w-80 rounded-xl p-4 text-xs"
          style={{ zIndex: 'var(--z-modal)' }}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4" aria-hidden="true" style={{ color: 'var(--accent-cardio)' }} />
              <h2 className="text-sm font-semibold" style={{ color: 'var(--ink-primary)' }}>
                Living Physiology Engine
              </h2>
            </div>
            <button
              type="button"
              aria-label="Close physiology preview"
              onClick={() => setPhysiologyPreviewOpen(false)}
              className="rounded p-1"
              style={{ color: 'var(--ink-tertiary)' }}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className="mt-2 leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
            Real-time biomechanical simulations are scheduled for <strong>Mission 03</strong> and are not simulated with placeholder animation here:
          </p>
          <ul className="mt-2.5 space-y-1.5" style={{ color: 'var(--ink-tertiary)' }}>
            <li className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: 'var(--accent-cardio)' }} />
              <span>Wiggers cardiac cycle & valve kinematics (45–160 BPM)</span>
            </li>
            <li className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: 'var(--sys-respiratory)' }} />
              <span>Thoracic diaphragm & pulmonary compliance</span>
            </li>
            <li className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: 'var(--accent-neural)' }} />
              <span>Saltatory neural action-potential propagation</span>
            </li>
          </ul>
          <div className="mt-3 flex gap-2 border-t pt-3" style={{ borderColor: 'var(--border-hairline)' }}>
            <button
              type="button"
              onClick={() => {
                setPhysiologyPreviewOpen(false);
                handleModeSwitch('deep-organ', 'hra-heart-male');
              }}
              className="obs-btn flex-1 py-1.5"
            >
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Inspect Heart Valves</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setPhysiologyPreviewOpen(false);
                handleModeSwitch('molecular');
              }}
              className="obs-btn flex-1 py-1.5"
            >
              <Atom className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Oxyhemoglobin</span>
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
