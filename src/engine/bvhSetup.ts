import * as THREE from 'three';
import { acceleratedRaycast, computeBoundsTree, disposeBoundsTree } from 'three-mesh-bvh';

let patched = false;

/**
 * Patches Three.js BufferGeometry & Mesh prototypes once with `three-mesh-bvh`
 * Surface Area Heuristic (SAH) Bounding Volume Hierarchy raycast acceleration.
 */
export function ensureBvhPatched(): void {
  if (patched) return;
  const geomProto = THREE.BufferGeometry.prototype as unknown as {
    computeBoundsTree: typeof computeBoundsTree;
    disposeBoundsTree: typeof disposeBoundsTree;
  };
  geomProto.computeBoundsTree = computeBoundsTree;
  geomProto.disposeBoundsTree = disposeBoundsTree;
  THREE.Mesh.prototype.raycast = acceleratedRaycast;
  patched = true;
}
