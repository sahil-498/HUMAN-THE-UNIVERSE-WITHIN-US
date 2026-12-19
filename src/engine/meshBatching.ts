import * as THREE from 'three';
import type { AnatomicalSystemId } from '../data/schema';
import type { TissueMaterialVariantSet } from './tissueMaterials';

export interface BatchStructureRecord {
  structureId: string | null;
  meshId: string;
  batchId: string;
  geometryId: number;
  instanceId: number;
  system: AnatomicalSystemId;
  materialCategory: string;
  bundleId: string;
  worldMatrix: THREE.Matrix4;
}

export interface BatchableMeshEntry {
  mesh: THREE.Mesh;
  structureId: string | null;
  materialSet: TissueMaterialVariantSet;
  basePosition: THREE.Vector3;
  baseQuaternion: THREE.Quaternion;
  baseScale: THREE.Vector3;
  explodeDir: THREE.Vector3;
  explodeDistance: number;
  /** Local matrix relative to the bundle group root when loaded */
  baseLocalMatrix: THREE.Matrix4;
  batchGroupIndex: number;
  batchInstanceId: number;
}

export interface BundleBatchGroup {
  batchedMesh: THREE.BatchedMesh;
  materialSet: TissueMaterialVariantSet;
  entries: BatchableMeshEntry[];
  mapping: Map<number, BatchStructureRecord>;
}

const _tempMatrix = new THREE.Matrix4();
const _tempPos = new THREE.Vector3();

/**
 * Checks whether `THREE.BatchedMesh` is available in the current runtime.
 */
export function isBatchedMeshSupported(): boolean {
  return typeof THREE.BatchedMesh === 'function';
}

function getGeometryAttributeSignature(geom: THREE.BufferGeometry): string {
  const indexed = geom.index ? 'idx' : 'nonidx';
  const attrs = Object.keys(geom.attributes).sort().join(',');
  return `${indexed}|${attrs}`;
}

/**
 * Groups compatible static meshes in a bundle into `THREE.BatchedMesh` instances
 * partitioned by material key and geometry attribute signature.
 *
 * Preserves 1:1 anatomical identity via `BatchStructureRecord` mapping (`batchId -> structureId`)
 * and automatically leaves singletons or incompatible geometries as standard `THREE.Mesh`es.
 */
export function buildBundleBatches(
  entries: BatchableMeshEntry[],
  bundleId: string,
  system: AnatomicalSystemId,
): BundleBatchGroup[] {
  if (!isBatchedMeshSupported() || entries.length < 8) {
    return [];
  }

  const buckets = new Map<string, BatchableMeshEntry[]>();
  for (const entry of entries) {
    const geom = entry.mesh.geometry;
    if (!geom || !geom.attributes.position) continue;
    const sig = `${entry.materialSet.key}|${getGeometryAttributeSignature(geom)}`;
    let list = buckets.get(sig);
    if (!list) {
      list = [];
      buckets.set(sig, list);
    }
    list.push(entry);
  }

  const batches: BundleBatchGroup[] = [];
  let groupIndex = 0;

  for (const bucket of buckets.values()) {
    // Only batch groups with >= 2 meshes; singletons gain nothing from batching
    if (bucket.length < 2) continue;

    let totalVertices = 0;
    let totalIndices = 0;
    for (const entry of bucket) {
      const geom = entry.mesh.geometry;
      totalVertices += geom.attributes.position!.count;
      totalIndices += geom.index ? geom.index.count : 0;
    }

    const materialSet = bucket[0]!.materialSet;
    let batchedMesh: THREE.BatchedMesh | null = null;

    try {
      batchedMesh = new THREE.BatchedMesh(
        bucket.length,
        Math.max(1, totalVertices),
        Math.max(1, totalIndices),
        materialSet.opaque,
      );
      batchedMesh.name = `batch-${bundleId}-${groupIndex}`;
      batchedMesh.perObjectFrustumCulled = true;
      batchedMesh.sortObjects = true;
      batchedMesh.frustumCulled = true;

      const mapping = new Map<number, BatchStructureRecord>();

      for (const entry of bucket) {
        const geom = entry.mesh.geometry;
        const geometryId = batchedMesh.addGeometry(geom);
        const instanceId = batchedMesh.addInstance(geometryId);
        batchedMesh.setMatrixAt(instanceId, entry.baseLocalMatrix);
        batchedMesh.setVisibleAt(instanceId, true);

        entry.batchGroupIndex = groupIndex;
        entry.batchInstanceId = instanceId;
        entry.mesh.userData.batched = true;
        entry.mesh.userData.batchId = batchedMesh.uuid;
        entry.mesh.userData.batchInstanceId = instanceId;
        entry.mesh.visible = false;

        mapping.set(instanceId, {
          structureId: entry.structureId,
          meshId: entry.mesh.name || entry.mesh.uuid,
          batchId: batchedMesh.uuid,
          geometryId,
          instanceId,
          system,
          materialCategory: materialSet.key,
          bundleId,
          worldMatrix: entry.baseLocalMatrix.clone(),
        });
      }

      batchedMesh.computeBoundingBox();
      batchedMesh.computeBoundingSphere();
      batchedMesh.userData.bundleId = bundleId;
      batchedMesh.userData.batchMapping = mapping;

      batches.push({
        batchedMesh,
        materialSet,
        entries: bucket,
        mapping,
      });
      groupIndex++;
    } catch {
      // Clean fallback: dispose partial batch and restore individual mesh flags
      if (batchedMesh) {
        batchedMesh.dispose();
      }
      for (const entry of bucket) {
        entry.batchGroupIndex = -1;
        entry.batchInstanceId = -1;
        entry.mesh.userData.batched = false;
        delete entry.mesh.userData.batchId;
        delete entry.mesh.userData.batchInstanceId;
      }
    }
  }

  return batches;
}

/**
 * Updates per-instance exploded matrix inside a `BatchedMesh` without heap allocations.
 */
export function updateBatchInstanceExplodedMatrix(
  batchedMesh: THREE.BatchedMesh,
  entry: BatchableMeshEntry,
  explodedFactor: number,
): void {
  if (explodedFactor > 0.001) {
    _tempPos.set(
      entry.explodeDir.x * entry.explodeDistance * explodedFactor,
      entry.explodeDir.y * entry.explodeDistance * explodedFactor,
      entry.explodeDir.z * entry.explodeDistance * explodedFactor,
    );
    _tempMatrix.copy(entry.baseLocalMatrix);
    _tempMatrix.elements[12] = (entry.baseLocalMatrix.elements[12] ?? 0) + _tempPos.x;
    _tempMatrix.elements[13] = (entry.baseLocalMatrix.elements[13] ?? 0) + _tempPos.y;
    _tempMatrix.elements[14] = (entry.baseLocalMatrix.elements[14] ?? 0) + _tempPos.z;
    batchedMesh.setMatrixAt(entry.batchInstanceId, _tempMatrix);
  } else {
    batchedMesh.setMatrixAt(entry.batchInstanceId, entry.baseLocalMatrix);
  }
}

export function disposeBundleBatches(batches: BundleBatchGroup[]): void {
  for (const batch of batches) {
    batch.batchedMesh.dispose();
    batch.mapping.clear();
  }
  batches.length = 0;
}
