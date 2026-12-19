import * as THREE from 'three';

const mountedMeshes = new Set<THREE.Mesh>();

/** Shared mutable section plane updated in-place so zero Plane objects are allocated per frame. */
export const activeWorldSectionPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);

/** Shared DOM ref callback for zero-React-render cursor hover chip updates. */
export const hoverChipPositionBridge: {
  element: HTMLDivElement | null;
  lastX: number;
  lastY: number;
} = {
  element: null,
  lastX: -9999,
  lastY: -9999,
};

export function registerPickableMeshes(meshes: readonly THREE.Mesh[]): void {
  for (const m of meshes) {
    mountedMeshes.add(m);
  }
}

export function unregisterPickableMeshes(meshes: readonly THREE.Mesh[]): void {
  for (const m of meshes) {
    mountedMeshes.delete(m);
  }
}

export function collectActivePickableMeshes(outBuffer: THREE.Mesh[]): THREE.Mesh[] {
  outBuffer.length = 0;
  for (const m of mountedMeshes) {
    if ((m.visible || m.userData.batched === true) && m.userData.pickable === true) {
      outBuffer.push(m);
    }
  }
  return outBuffer;
}

export function getMountedMeshCount(): number {
  return mountedMeshes.size;
}
