import { expect, it, vi, afterEach } from 'vitest';
import { evaluateTimeline } from '../../src/engine/cinematic/timelineEvaluator';
import { CINEMATIC_CHAPTERS } from '../../src/engine/cinematic/chapters';
import { loadMolecularDataset } from '../../src/engine/molecular/molecularLoader';
import { getPreloadStatus, preloadBundlesForChapter, cancelAllPreloads, resetPreloadCacheForTests } from '../../src/engine/cinematic/assetPreloader';
import type { AssetBundleEntry } from '../../src/data/schema';

afterEach(() => {
  resetPreloadCacheForTests();
  vi.unstubAllGlobals();
});

it('joins the body and muscle rails at one pose on desktop and portrait', () => {
  for (const mobile of [true, false]) {
    const a = evaluateTimeline(.13 - 1e-9, mobile);
    const b = evaluateTimeline(.13, mobile);
    a.eye.forEach((v,i) => expect(v).toBeCloseTo(b.eye[i]!, 5));
    a.target.forEach((v,i) => expect(v).toBeCloseTo(b.target[i]!, 5));
    expect(a.fov).toBeCloseTo(b.fov, 5);
  }
});

it('preserves stationary portrait poses in both directions under reduced motion', () => {
  for (const c of CINEMATIC_CHAPTERS) {
    const last = evaluateTimeline(c.endProgress - .002, true, true);
    const first = evaluateTimeline(c.startProgress + .002, true, true);
    expect(last.eye).toEqual(first.eye);
    expect(last.target).toEqual(first.target);
  }
});

it('keeps a cancelled preload aborted even if body consumption finishes late', async () => {
  let finish!: () => void;
  const body = new Promise<void>(resolve => { finish = resolve; });
  vi.stubGlobal('fetch', async () => ({ok:true, arrayBuffer: () => body}));
  preloadBundlesForChapter(['a'], new Map([['a',{url:'/a.glb'} as AssetBundleEntry]]), []);
  await Promise.resolve();
  cancelAllPreloads();
  finish();
  await body;
  expect(getPreloadStatus('a')).toBe('aborted');
});

it('does not start a cancelled PDB request', async () => {
  const request = vi.fn();
  vi.stubGlobal('fetch', request);
  const controller = new AbortController();
  controller.abort();
  await expect(loadMolecularDataset('1bna', controller.signal)).rejects.toMatchObject({name:'AbortError'});
  expect(request).not.toHaveBeenCalled();
});

it('keeps Denver source surfaces separate from the female runtime atlas', async () => {
  const {default:report} = await import('../fixtures/denver-source-summary.json');
  const {default:atlas} = await import('../../public/data/asset-manifest.json');
  expect(report.surfaces).toHaveLength(76);
  for (const side of ['Left','Right']) {
    expect(report.surfaces.filter(row=>row.file.startsWith('VHF_'+side+'_Muscle_'))).toHaveLength(38);
  }
  expect(new Set(report.surfaces.map(row=>row.vertexHash)).size).toBe(76);
  expect(report.closed).toBe(76);
  expect(report.rms).toBeCloseTo(34.605, 2);
  expect(atlas.bundles.some(bundle=>/du-vhf|denver/i.test(bundle.url))).toBe(false);
});
