import type { AssetBundleEntry } from '../../data/schema';

export type PreloadStatus = 'idle' | 'preloading' | 'cached' | 'aborted' | 'error';

interface PreloadEntry {
  url: string;
  status: PreloadStatus;
  controller: AbortController | null;
  lastTouched: number;
}

const MAX_CONCURRENT_PRELOADS = 3;
const MAX_PRELOAD_CACHE_ENTRIES = 20;

const preloadCache = new Map<string, PreloadEntry>();

function evictOverflowCacheEntries(keepSet: ReadonlySet<string>): void {
  if (preloadCache.size <= MAX_PRELOAD_CACHE_ENTRIES) return;

  const candidates: Array<[string, PreloadEntry]> = [];
  for (const pair of preloadCache.entries()) {
    if (!keepSet.has(pair[0]) && pair[1].status !== 'preloading') {
      candidates.push(pair);
    }
  }
  candidates.sort((a, b) => a[1].lastTouched - b[1].lastTouched);

  for (const [id] of candidates) {
    if (preloadCache.size <= MAX_PRELOAD_CACHE_ENTRIES) break;
    preloadCache.delete(id);
  }
}

/**
 * Chapter-aware progressive GLB preloader with race-safe AbortController cancellation,
 * bounded concurrency, and LRU cache eviction:
 * - Warms the browser HTTP cache for upcoming chapter bundles before the visitor crosses
 *   a scale seam, eliminating blank frames without keeping decoded geometries resident in VRAM.
 * - Cancels stale in-flight fetches when the visitor rapidly scrubs across multiple chapters.
 */
export function preloadBundlesForChapter(
  targetBundleIds: readonly string[],
  bundleById: ReadonlyMap<string, AssetBundleEntry>,
  activeBundleIds: readonly string[],
): void {
  if (typeof fetch !== 'function') return;

  const keepSet = new Set<string>([...activeBundleIds, ...targetBundleIds]);
  const now = Date.now();

  // Cancel stale in-flight preloads that are no longer relevant to the current/next chapter
  let inFlightCount = 0;
  for (const [bundleId, entry] of preloadCache.entries()) {
    if (entry.status === 'preloading') {
      if (!keepSet.has(bundleId) && entry.controller) {
        entry.controller.abort();
        entry.status = 'aborted';
        entry.controller = null;
      } else {
        inFlightCount++;
      }
    }
  }

  for (const bundleId of targetBundleIds) {
    const bundle = bundleById.get(bundleId);
    if (!bundle) continue;

    const existing = preloadCache.get(bundleId);
    if (existing && (existing.status === 'cached' || existing.status === 'preloading')) {
      existing.lastTouched = now;
      continue;
    }

    if (inFlightCount >= MAX_CONCURRENT_PRELOADS) {
      break;
    }

    const controller = new AbortController();
    const entry: PreloadEntry = {
      url: bundle.url,
      status: 'preloading',
      controller,
      lastTouched: now,
    };
    preloadCache.set(bundleId, entry);
    inFlightCount++;

    void fetch(bundle.url, {
      method: 'GET',
      credentials: 'same-origin',
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        // Consume stream so browser cache stores the complete compressed GLB payload
        await res.arrayBuffer();
        if (controller.signal.aborted) return;
        entry.status = 'cached';
        entry.lastTouched = Date.now();
        entry.controller = null;
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') {
          entry.status = 'aborted';
        } else {
          entry.status = 'error';
        }
        entry.controller = null;
      });
  }

  evictOverflowCacheEntries(keepSet);
}

export function getPreloadStatus(bundleId: string): PreloadStatus {
  return preloadCache.get(bundleId)?.status ?? 'idle';
}

export function getPreloadCacheSize(): number {
  return preloadCache.size;
}

export function cancelAllPreloads(): void {
  for (const entry of preloadCache.values()) {
    if (entry.status === 'preloading' && entry.controller) {
      entry.controller.abort();
      entry.status = 'aborted';
      entry.controller = null;
    }
  }
}

export function resetPreloadCacheForTests(): void {
  for (const entry of preloadCache.values()) {
    entry.controller?.abort();
  }
  preloadCache.clear();
}
