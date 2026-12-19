import { AlertTriangle, BookOpen, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useAtlasDataStore } from '../../store/useAtlasDataStore';
import { SYSTEM_ACCENT_VAR, SYSTEM_DISPLAY_LABELS } from '../ui/systemTheme';

/**
 * Accessible fallback when a device or browser does not support WebGL2.
 * Preserves access to the anatomical ontology database.
 */
export function WebGLFallback() {
  const database = useAtlasDataStore((s) => s.database);
  const searchStructures = useAtlasDataStore((s) => s.searchStructures);
  const structureById = useAtlasDataStore((s) => s.structureById);

  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>('FMA7088');

  const items = useMemo(() => {
    if (query.trim()) {
      return searchStructures(query, 24)
        .map((h) => structureById.get(h.id))
        .filter((s): s is NonNullable<typeof s> => Boolean(s));
    }
    return (database?.structures ?? []).filter((s) => s.reviewStatus === 'curated-enriched').slice(0, 24);
  }, [query, searchStructures, structureById, database]);

  const selected = selectedId ? structureById.get(selectedId) : items[0];

  return (
    <section
      id="anatomy-viewport"
      tabIndex={-1}
      role="region"
      aria-label="Accessible Anatomical Ontology Directory (WebGL Fallback)"
      className="flex h-full w-full flex-col overflow-y-auto px-6 pt-20 pb-10"
      style={{ backgroundColor: 'var(--surface-void)', color: 'var(--ink-primary)' }}
    >
      <div className="mx-auto w-full max-w-4xl space-y-6">
        <div
          className="hud-solid-panel flex items-start gap-3 rounded-xl p-5"
          role="status"
        >
          <AlertTriangle
            className="mt-0.5 h-5 w-5 shrink-0"
            aria-hidden="true"
            style={{ color: 'var(--ink-warning)' }}
          />
          <div className="space-y-1">
            <h1 className="font-editorial text-xl font-medium">
              3D Graphics Acceleration Unavailable
            </h1>
            <p className="text-sm" style={{ color: 'var(--ink-secondary)' }}>
              Your browser or graphics hardware could not initialize a WebGL2 context. You can still search and read all{' '}
              <span className="tabular-telemetry" style={{ color: 'var(--ink-primary)' }}>
                {(database?.structureCount ?? 0).toLocaleString()}
              </span>{' '}
              anatomical concepts and scientific references below.
            </p>
          </div>
        </div>

        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2"
            aria-hidden="true"
            style={{ color: 'var(--ink-tertiary)' }}
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search anatomy, Latin nomenclature, or FMA ID…"
            aria-label="Search anatomical directory"
            className="w-full rounded-xl border py-3 pr-4 pl-10 text-sm"
            style={{
              backgroundColor: 'var(--surface-panel-solid)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--ink-primary)',
            }}
          />
        </div>

        <div className="grid gap-5 md:grid-cols-5">
          <ul className="observatory-scroll max-h-[52dvh] space-y-1 overflow-y-auto md:col-span-2">
            {items.map((item) => {
              const active = selected?.id === item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(item.id)}
                    className="flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs"
                    style={{
                      backgroundColor: active
                        ? 'var(--accent-bio-surface)'
                        : 'var(--surface-panel-solid)',
                      borderColor: active
                        ? 'var(--accent-bio-border)'
                        : 'var(--border-hairline)',
                      color: active ? 'var(--ink-primary)' : 'var(--ink-secondary)',
                    }}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: SYSTEM_ACCENT_VAR[item.system] }}
                      />
                      <span className="truncate font-medium">{item.commonName}</span>
                    </span>
                    <span className="tabular-telemetry shrink-0 text-[10px]" style={{ color: 'var(--ink-tertiary)' }}>
                      {item.ontologyId}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>

          {selected && (
            <article className="hud-solid-panel space-y-3 rounded-xl p-5 md:col-span-3">
              <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--ink-secondary)' }}>
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" style={{ color: 'var(--accent-bio)' }} />
                <span>{SYSTEM_DISPLAY_LABELS[selected.system]}</span>
                <span className="tabular-telemetry" style={{ color: 'var(--ink-tertiary)' }}>
                  {selected.ontologyId}
                </span>
              </div>
              <h2 className="font-editorial text-2xl font-medium">{selected.commonName}</h2>
              {selected.scientificName && (
                <p className="font-editorial text-sm italic" style={{ color: 'var(--ink-tertiary)' }}>
                  {selected.scientificName}
                </p>
              )}
              {selected.structuralDescription && (
                <p className="text-sm leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
                  {selected.structuralDescription}
                </p>
              )}
              {selected.functionSummary && (
                <p className="text-sm leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
                  {selected.functionSummary}
                </p>
              )}
            </article>
          )}
        </div>
      </div>
    </section>
  );
}
