import * as THREE from 'three';

export interface ManifoldAuditResult {
  watertight: boolean;
  openEdgeCount: number;
  triangleCount: number;
}

/**
 * Evaluates whether an indexed BufferGeometry is a geometrically watertight closed 2-manifold
 * (zero open boundary edges after welding coincident split-normal/UV-seam vertices).
 * Used at runtime so two-pass stencil cross-section capping operates strictly on
 * closed meshes without full-screen stencil bleed artifacts.
 */
export function auditGeometryManifold(geometry: THREE.BufferGeometry): ManifoldAuditResult {
  const index = geometry.getIndex();
  const pos = geometry.getAttribute('position');
  if (!index || !pos) {
    return {
      watertight: false,
      openEdgeCount: -1,
      triangleCount: pos ? Math.floor(pos.count / 3) : 0,
    };
  }

  const arr = index.array;
  const triCount = Math.floor(arr.length / 3);
  if (triCount === 0) {
    return { watertight: false, openEdgeCount: 0, triangleCount: 0 };
  }

  // Weld coincident vertices (split normals / UV seams) into canonical geometric vertex IDs
  const vertCount = pos.count;
  const weldMap = new Int32Array(vertCount);
  const posHash = new Map<string, number>();
  let nextCanonicalId = 0;

  for (let v = 0; v < vertCount; v++) {
    const qx = Math.round(pos.getX(v) * 10000);
    const qy = Math.round(pos.getY(v) * 10000);
    const qz = Math.round(pos.getZ(v) * 10000);
    const key = `${qx},${qy},${qz}`;
    let cid = posHash.get(key);
    if (cid === undefined) {
      cid = nextCanonicalId++;
      posHash.set(key, cid);
    }
    weldMap[v] = cid;
  }

  const edgeCounts = new Map<number, number>();
  const stride = Math.max(nextCanonicalId + 1, 65536);

  for (let i = 0; i < arr.length; i += 3) {
    const v0 = weldMap[arr[i]!]!;
    const v1 = weldMap[arr[i + 1]!]!;
    const v2 = weldMap[arr[i + 2]!]!;
    if (v0 === v1 || v1 === v2 || v2 === v0) continue;

    const k0 = v0 < v1 ? v0 * stride + v1 : v1 * stride + v0;
    const k1 = v1 < v2 ? v1 * stride + v2 : v2 * stride + v1;
    const k2 = v2 < v0 ? v2 * stride + v0 : v0 * stride + v2;

    edgeCounts.set(k0, (edgeCounts.get(k0) ?? 0) + 1);
    edgeCounts.set(k1, (edgeCounts.get(k1) ?? 0) + 1);
    edgeCounts.set(k2, (edgeCounts.get(k2) ?? 0) + 1);
  }

  let openEdgeCount = 0;
  for (const count of edgeCounts.values()) {
    if (count === 1) openEdgeCount++;
  }

  return {
    watertight: openEdgeCount === 0,
    openEdgeCount,
    triangleCount: triCount,
  };
}
