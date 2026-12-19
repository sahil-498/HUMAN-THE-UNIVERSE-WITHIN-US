import { Search, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { AnatomicalSystemId } from '../../data/schema';
import { navigateToStructure } from '../../engine/navigateToStructure';
import { useAtlasDataStore, type SearchHit } from '../../store/useAtlasDataStore';
import { useObservatoryStore } from '../../store/useObservatoryStore';
import { SYSTEM_ACCENT_VAR, SYSTEM_DISPLAY_LABELS } from './systemTheme';

const QUICK_FILTERS: readonly { id: 'all' | AnatomicalSystemId; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'sensory', label: 'Eye & Ear' },
  { id: 'cardiovascular', label: 'Heart & Vessels' },
  { id: 'nervous', label: 'Nervous' },
  { id: 'urinary', label: 'Urinary' },
  { id: 'skeletal', label: 'Skeletal & Teeth' },
  { id: 'muscular', label: 'Muscular' },
  { id: 'digestive', label: 'Digestive' },
  { id: 'molecular', label: 'Molecular' },
];

/**
 * Accessible Spotlight Anatomy Search Dialog (used on mobile/tablet and via global trigger).
 * Supports English names, Latin Terminologia Anatomica (TA2), FMA/UBERON/UniProt IDs, and synonyms.
 */
export function SearchPalette() {
  const open = useObservatoryStore((s) => s.searchPaletteOpen);
  const setOpen = useObservatoryStore((s) => s.setSearchPaletteOpen);
  const searchStructures = useAtlasDataStore((s) => s.searchStructures);
  const database = useAtlasDataStore((s) => s.database);

  const [query, setQuery] = useState('');
  const [sysFilter, setSysFilter] = useState<'all' | AnatomicalSystemId>('all');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      const opener = document.activeElement;
      const frame = requestAnimationFrame(() => inputRef.current?.focus());
      return () => {
        cancelAnimationFrame(frame);
        if (opener instanceof HTMLElement && opener !== document.body && opener.isConnected) {
          opener.focus();
        } else {
          document.querySelector<HTMLElement>('[data-testid="mobile-search-trigger-btn"]')?.focus();
        }
      };
    } else {
      setQuery('');
      setSysFilter('all');
    }
  }, [open]);

  const hits: SearchHit[] = useMemo(() => {
    if (!query.trim()) {
      const featured = (database?.structures ?? [])
        .filter((s) => s.reviewStatus === 'curated-enriched')
        .filter((s) => sysFilter === 'all' || s.system === sysFilter)
        .slice(0, 12);
      return featured.map((s) => ({
        id: s.id,
        commonName: s.commonName,
        scientificName: s.scientificName,
        ontologyId: s.ontologyId,
        system: s.system,
        region: s.region,
        has3DGeometry: s.meshIds.length > 0,
        score: 1,
      }));
    }
    const raw = searchStructures(query, 48);
    return sysFilter === 'all' ? raw.slice(0, 28) : raw.filter((h) => h.system === sysFilter).slice(0, 28);
  }, [query, sysFilter, searchStructures, database]);

  useEffect(() => {
    document.getElementById('palette-option-' + activeIndex)?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  useEffect(() => {
    setActiveIndex(0);
  }, [hits.length, query, sysFilter]);

  if (!open) return null;

  const commit = (hit: SearchHit) => {
    navigateToStructure(hit.id, { focusCamera: true });
    setOpen(false);
  };

  return (
    <div
      role="dialog"
      onKeyDown={(e) => {
        if (e.key !== 'Tab') return;
        const controls = e.currentTarget.querySelectorAll<HTMLElement>('input, button');
        const first = controls[0];
        const last = controls[controls.length - 1];
        if ((e.shiftKey && e.target === first) || (!e.shiftKey && e.target === last)) {
          e.preventDefault();
          (e.shiftKey ? last : first)?.focus();
        }
      }}
      aria-modal="true"
      aria-label="Global Intelligent Anatomy Search"
      data-testid="search-palette-dialog"
      className="fixed inset-0 flex items-start justify-center px-3 pt-16 sm:pt-24"
      style={{
        zIndex: 'var(--z-modal)',
        backgroundColor: 'oklch(0.05 0.005 248 / 0.72)',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) setOpen(false);
      }}
    >
      <div className="hud-solid-panel flex max-h-[76dvh] w-full max-w-xl flex-col overflow-hidden rounded-2xl">
        <div
          className="flex items-center gap-2.5 border-b px-4 py-3"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <Search className="h-4 w-4 shrink-0" aria-hidden="true" style={{ color: 'var(--accent-bio)' }} />
          <input
            ref={inputRef}
            type="search"
            role="combobox"
            aria-controls="palette-results"
            aria-autocomplete="list"
            aria-expanded={hits.length > 0}
            aria-activedescendant={hits[activeIndex] ? 'palette-option-' + activeIndex : undefined}
            autoComplete="off"
            spellCheck={false}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing || e.keyCode === 229) return;
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIndex((i) => (hits.length > 0 ? (i + 1) % hits.length : 0));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIndex((i) => (hits.length > 0 ? (i - 1 + hits.length) % hits.length : 0));
              } else if (e.key === 'Enter' && hits[activeIndex]) {
                e.preventDefault();
                commit(hits[activeIndex]);
              } else if (e.key === 'Escape') {
                setOpen(false);
              }
            }}
            placeholder="Search common name, Latin TA2, synonym, or FMA ID…"
            aria-label="Search anatomical structures"
            className="min-w-0 flex-1 bg-transparent text-sm outline-none"
            style={{ color: 'var(--ink-primary)' }}
          />
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close search palette"
            className="touch-target flex h-8 w-8 items-center justify-center rounded-lg"
            style={{ color: 'var(--ink-tertiary)' }}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* System Quick Filter Pills */}
        <div
          className="flex items-center gap-1.5 overflow-x-auto border-b px-4 py-2"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          {QUICK_FILTERS.map((f) => {
            const active = sysFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={active}
                onClick={() => setSysFilter(f.id)}
                className="shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors"
                style={{
                  backgroundColor: active ? 'var(--accent-bio-surface)' : 'var(--surface-control)',
                  color: active ? 'var(--accent-bio)' : 'var(--ink-secondary)',
                }}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        {/* Results */}
        <ul className="observatory-scroll flex-1 overflow-y-auto p-2" id="palette-results" role="listbox" aria-label="Anatomical results">
          {hits.length === 0 ? (
            <li role="option" aria-disabled="true" className="px-4 py-6 text-center text-xs" style={{ color: 'var(--ink-tertiary)' }}>
              No verified structures found matching “{query}”.
            </li>
          ) : (
            hits.map((hit, idx) => {
              const selected = idx === activeIndex;
              return (
                <li key={hit.id} role="option" aria-selected={selected} id={'palette-option-' + idx}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => commit(hit)}
                    className="cursor-pointer touch-target flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left text-xs transition-colors"
                    style={{
                      backgroundColor: selected ? 'var(--surface-control-hover)' : 'transparent',
                    }}
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium" style={{ color: 'var(--ink-primary)' }}>
                        {hit.commonName}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: SYSTEM_ACCENT_VAR[hit.system] }}
                        />
                        <span style={{ color: 'var(--ink-secondary)' }}>
                          {SYSTEM_DISPLAY_LABELS[hit.system]}
                        </span>
                        <span style={{ color: 'var(--ink-secondary)' }}>· {hit.region}</span>
                        {hit.referenceContext === 'male-reference' && (
                          <span style={{ color: 'var(--ink-secondary)' }}>· Male Ref</span>
                        )}
                        {hit.referenceContext === 'female-reference' && (
                          <span style={{ color: 'var(--ink-secondary)' }}>· Female Ref</span>
                        )}
                        {hit.referenceContext === 'shared-reference' && (
                          <span style={{ color: 'var(--ink-secondary)' }}>· Shared Ref</span>
                        )}
                        {hit.scientificName && (
                          <span className="font-editorial italic" style={{ color: 'var(--ink-secondary)' }}>
                            · {hit.scientificName}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-col items-end gap-0.5">
                      <span className="tabular-telemetry text-[10px]" style={{ color: 'var(--ink-secondary)' }}>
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
      </div>
    </div>
  );
}
