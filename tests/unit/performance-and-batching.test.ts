import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createAdaptiveQualityState,
  evaluateAdaptiveQualityStep,
  getDprCeilingForProfile,
  resolveExplicitQualityProfile,
} from '../../src/engine/adaptiveQuality';
import {
  cancelAllPreloads,
  getPreloadCacheSize,
  getPreloadStatus,
  preloadBundlesForChapter,
  resetPreloadCacheForTests,
} from '../../src/engine/cinematic/assetPreloader';
import {
  buildBundleBatches,
  disposeBundleBatches,
  updateBatchInstanceExplodedMatrix,
  type BatchableMeshEntry,
} from '../../src/engine/meshBatching';
import { resolveLightingPresetId } from '../../src/engine/studioLighting';
import { getTissueMaterialSet } from '../../src/engine/tissueMaterials';
import type { AssetBundleEntry } from '../../src/data/schema';

function makeBatchEntry(
  idx: number,
  structureId: string,
  matKey = 'artery',
): BatchableMeshEntry {
  const geom = new THREE.BoxGeometry(0.1, 0.1, 0.1);
  const matSet = getTissueMaterialSet('#b83232', 0.36, null, matKey as 'artery');
  const mesh = new THREE.Mesh(geom, matSet.opaque);
  mesh.name = `vessel_${idx}`;
  mesh.position.set(idx * 0.2, 0, 0);
  mesh.updateMatrixWorld(true);

  return {
    mesh,
    structureId,
    materialSet: matSet,
    basePosition: mesh.position.clone(),
    baseQuaternion: mesh.quaternion.clone(),
    baseScale: mesh.scale.clone(),
    explodeDir: new THREE.Vector3(1, 0, 0),
    explodeDistance: 0.5,
    baseLocalMatrix: mesh.matrixWorld.clone(),
    batchGroupIndex: -1,
    batchInstanceId: -1,
  };
}

describe('Mission 06: Hybrid BatchedMesh, Adaptive Quality & Streaming', () => {
  afterEach(() => {
    resetPreloadCacheForTests();
    vi.restoreAllMocks();
  });

  it('builds BatchedMesh with 1:1 anatomical structure mapping, supports explosion, and disposes cleanly', () => {
    const entries = Array.from({ length: 12 }, (_, i) =>
      makeBatchEntry(i, `FMA${1000 + i}`),
    );

    const batches = buildBundleBatches(entries, 'atlas-cardiovascular-arteries', 'cardiovascular');
    expect(batches.length).toBe(1);

    const batch = batches[0]!;
    expect(batch.batchedMesh.isBatchedMesh).toBe(true);
    expect(batch.mapping.size).toBe(12);

    for (let i = 0; i < entries.length; i++) {
      const e = entries[i]!;
      expect(e.mesh.userData.batched).toBe(true);
      expect(e.mesh.visible).toBe(false);
      const rec = batch.mapping.get(e.batchInstanceId);
      expect(rec).toBeDefined();
      expect(rec?.structureId).toBe(`FMA${1000 + i}`);
      expect(rec?.bundleId).toBe('atlas-cardiovascular-arteries');
      expect(rec?.system).toBe('cardiovascular');
    }

    // Verify exploded matrix update
    const before = new THREE.Matrix4();
    const after = new THREE.Matrix4();
    batch.batchedMesh.getMatrixAt(entries[0]!.batchInstanceId, before);
    updateBatchInstanceExplodedMatrix(batch.batchedMesh, entries[0]!, 1.0);
    batch.batchedMesh.getMatrixAt(entries[0]!.batchInstanceId, after);
    expect(after.elements[12]).toBeGreaterThan(before.elements[12]!);

    disposeBundleBatches(batches);
    expect(batches.length).toBe(0);
    for (const e of entries) {
      e.mesh.geometry.dispose();
    }
  });

  it('falls back to individual meshes when bundle has fewer than 8 meshes', () => {
    const entries = Array.from({ length: 4 }, (_, i) => makeBatchEntry(i, `FMA${2000 + i}`));
    const batches = buildBundleBatches(entries, 'small-bundle', 'skeletal');
    expect(batches.length).toBe(0);
    for (const e of entries) {
      expect(e.mesh.userData.batched).not.toBe(true);
      e.mesh.geometry.dispose();
    }
  });

  it('enforces hysteresis and cooldown in adaptive quality governor', () => {
    const state = createAdaptiveQualityState('desktop-high');
    // Single spike must not downgrade
    expect(evaluateAdaptiveQualityStep(state, 28.0, 1000)).toBeNull();
    // Sustained high frame time for >= 1500ms after cooldown downgrades to balanced
    expect(evaluateAdaptiveQualityStep(state, 26.0, 4000)).toBeNull();
    expect(evaluateAdaptiveQualityStep(state, 26.0, 5600)).toBe('balanced');
    // Within cooldown (3500ms) must not oscillate
    expect(evaluateAdaptiveQualityStep(state, 26.0, 7200)).toBeNull();
    // Explicit profile mapping & DPR ceilings
    expect(resolveExplicitQualityProfile('low')).toBe('mobile');
    expect(resolveExplicitQualityProfile('balanced')).toBe('balanced');
    expect(resolveExplicitQualityProfile('high')).toBe('desktop-high');
    expect(getDprCeilingForProfile('mobile')).toBeLessThan(getDprCeilingForProfile('desktop-high'));
  });

  it('bounds concurrent preloads and supports cancelAllPreloads', () => {
    const fetchSpy = vi.fn(
      () =>
        new Promise<Response>(() => {
          // keep pending
        }),
    );
    vi.stubGlobal('fetch', fetchSpy);

    const bundleById = new Map<string, AssetBundleEntry>();
    const ids: string[] = [];
    for (let i = 0; i < 6; i++) {
      const id = `bundle-${i}`;
      ids.push(id);
      bundleById.set(id, {
        bundleId: id,
        label: id,
        system: 'skeletal',
        sex: 'male',
        mode: 'full-body-male',
        url: `/assets/models/${id}.glb`,
        defaultVisible: false,
        defaultColorHex: '#ffffff',
        meshCount: 10,
        triangleCount: 1000,
        boundsMin: [0, 0, 0],
        boundsMax: [1, 1, 1],
      } as unknown as AssetBundleEntry);
    }

    preloadBundlesForChapter(ids, bundleById, []);
    // Capped at MAX_CONCURRENT_PRELOADS = 3
    expect(fetchSpy).toHaveBeenCalledTimes(3);
    expect(getPreloadCacheSize()).toBe(3);

    cancelAllPreloads();
    expect(getPreloadStatus('bundle-0')).toBe('aborted');
  });

  it('resolves female lighting dynamically by selected system rather than hardcoding skeletal', () => {
    expect(resolveLightingPresetId('full-body-female', 'hra-heart-male', 'cardiovascular')).toBe(
      'cardiovascular',
    );
    expect(resolveLightingPresetId('full-body-female', 'hra-heart-male', 'muscular')).toBe(
      'muscular',
    );
    expect(resolveLightingPresetId('full-body-female', 'hra-heart-male')).toBe('full-body');
  });
});
