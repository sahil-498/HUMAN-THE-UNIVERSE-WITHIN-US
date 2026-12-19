import * as THREE from 'three';

export type SectionAxis = 'sagittal' | 'coronal' | 'transverse';
export type ClippingScope = 'all' | 'selected';

export interface ClippingConfig {
  enabled: boolean;
  axis: SectionAxis;
  /** Normalized slice position in [0, 1] across the active bounds along `axis`. */
  offset: number;
  invert: boolean;
  /** Slice either the entire active specimen or only the currently selected structure. */
  scope?: ClippingScope;
}

/**
 * Updates a reusable `THREE.Plane` in-place (zero per-frame heap allocation)
 * aligned to clinical anatomical planes:
 * - Sagittal (X): divides Anatomical Left (+X) and Right (-X)
 * - Coronal (Z): divides Anterior (+Z) and Posterior (-Z)
 * - Transverse (Y): divides Superior (+Y) and Inferior (-Y)
 */
export function updateSectionPlane(
  targetPlane: THREE.Plane,
  config: ClippingConfig,
  boundsMin: readonly [number, number, number],
  boundsMax: readonly [number, number, number],
): THREE.Plane {
  const t = THREE.MathUtils.clamp(config.offset, 0, 1);
  const sign = config.invert ? 1 : -1;

  if (config.axis === 'sagittal') {
    const x = THREE.MathUtils.lerp(boundsMin[0], boundsMax[0], t);
    targetPlane.normal.set(sign, 0, 0);
    targetPlane.constant = -sign * x;
  } else if (config.axis === 'coronal') {
    const z = THREE.MathUtils.lerp(boundsMin[2], boundsMax[2], t);
    targetPlane.normal.set(0, 0, sign);
    targetPlane.constant = -sign * z;
  } else {
    const y = THREE.MathUtils.lerp(boundsMin[1], boundsMax[1], t);
    targetPlane.normal.set(0, sign, 0);
    targetPlane.constant = -sign * y;
  }
  return targetPlane;
}

/**
 * Returns true if a 3D world raycast intersection point lies on the unclipped
 * visible side of the active section plane (preventing phantom hits on sliced-away tissue).
 */
export function isPointUnclipped(
  point: THREE.Vector3,
  plane: THREE.Plane | null,
  enabled: boolean,
): boolean {
  if (!enabled || !plane) return true;
  return plane.distanceToPoint(point) >= -1e-5;
}

/**
 * Computes world-space center point and orientation quaternion for positioning a
 * cross-section stencil cap quad or architectural frame coplanar with `plane`.
 */
export function computeSectionPlaneTransform(
  plane: THREE.Plane,
  boundsMin: readonly [number, number, number],
  boundsMax: readonly [number, number, number],
  outPosition: THREE.Vector3,
  outQuaternion: THREE.Quaternion,
): { width: number; height: number } {
  const cx = (boundsMin[0] + boundsMax[0]) * 0.5;
  const cy = (boundsMin[1] + boundsMax[1]) * 0.5;
  const cz = (boundsMin[2] + boundsMax[2]) * 0.5;
  const sx = Math.max(0.02, boundsMax[0] - boundsMin[0]);
  const sy = Math.max(0.02, boundsMax[1] - boundsMin[1]);
  const sz = Math.max(0.02, boundsMax[2] - boundsMin[2]);

  // Project box center onto the plane
  outPosition.set(cx, cy, cz);
  const dist = plane.distanceToPoint(outPosition);
  outPosition.addScaledVector(plane.normal, -dist);

  // Orient +Z of PlaneGeometry along plane.normal (facing the viewer looking into the cut)
  const zAxis = new THREE.Vector3(0, 0, 1);
  if (plane.normal.dot(zAxis) < -0.9999) {
    outQuaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
  } else {
    outQuaternion.setFromUnitVectors(zAxis, plane.normal);
  }

  const maxSpan = Math.max(sx, sy, sz) * 1.18;
  return { width: maxSpan, height: maxSpan };
}
