import * as THREE from 'three';
import type { MicroSceneId, MoleculeId } from './biologicalScaleRegistry';

export interface SceneEnvelopeSpec {
  boundsMin: [number, number, number];
  boundsMax: [number, number, number];
  center: [number, number, number];
  radius: number;
  unitMeters: number;
  stageTag: string;
}

/**
 * Calibrated scene-local envelopes preserving float32 precision and exact physical scale bars
 * across 10^-4 m (Tissue) -> 10^-6 m (Cell) -> 10^-7 m (Organelle) -> 10^-9 m (Molecule).
 */
export const MICRO_SCENE_ENVELOPES: Record<MicroSceneId, SceneEnvelopeSpec> = {
  bloodstream: {
    boundsMin: [-12, -12, -24],
    boundsMax: [12, 12, 24],
    center: [0, 0, 0],
    radius: 16.5,
    unitMeters: 1e-6, // 1 unit = 1 µm
    stageTag: '10⁻⁵ m · Arteriole Lumen',
  },
  erythrocyte: {
    boundsMin: [-4.1, -1.5, -4.1],
    boundsMax: [4.1, 1.5, 4.1],
    center: [0, 0, 0],
    radius: 4.35,
    unitMeters: 1e-6, // 1 unit = 1 µm (7.82 µm RBC diameter)
    stageTag: '10⁻⁶ m · Erythrocyte (7.8 µm)',
  },
  'nucleated-cell': {
    boundsMin: [-10.5, -10.5, -10.5],
    boundsMax: [10.5, 10.5, 10.5],
    center: [0, 0, 0],
    radius: 11.2,
    unitMeters: 1e-6, // 1 unit = 1 µm (~20 µm human cell)
    stageTag: '10⁻⁵ m · Nucleated Cell (~20 µm)',
  },
  mitochondrion: {
    boundsMin: [-6.4, -3.4, -3.4],
    boundsMax: [6.4, 3.4, 3.4],
    center: [0, 0, 0],
    radius: 6.8,
    unitMeters: 1e-7, // 1 unit = 100 nm = 0.1 µm (1.2 µm mitochondrion)
    stageTag: '10⁻⁷ m · Mitochondrion (~1.2 µm)',
  },
  'cardiac-tissue': {
    boundsMin: [-5.4, -5.4, -0.35],
    boundsMax: [5.4, 5.4, 0.35],
    center: [0, 0, 0],
    radius: 6.2,
    unitMeters: 1e-4, // 1 unit = 100 µm (10 units = 1.0 mm HPA TMA core)
    stageTag: '10⁻⁴ m · Cardiac Tissue IHC (2D)',
  },
  alveolus: {
    boundsMin: [-11, -11, -11],
    boundsMax: [11, 11, 11],
    center: [0, 0, 0],
    radius: 12.2,
    unitMeters: 1e-5, // 1 unit = 10 µm (~220 µm alveolar sac)
    stageTag: '10⁻⁴ m · Pulmonary Alveolus (Illustrative)',
  },
  'neuron-synapse': {
    boundsMin: [-14, -7, -7],
    boundsMax: [16, 7, 7],
    center: [1, 0, 0],
    radius: 14.5,
    unitMeters: 1e-6, // 1 unit = 1 µm (representative neuron + magnified synapse)
    stageTag: '10⁻⁵ m · Neuron & Synapse (Illustrative)',
  },
  sarcomere: {
    boundsMin: [-11.5, -4.5, -4.5],
    boundsMax: [11.5, 4.5, 4.5],
    center: [0, 0, 0],
    radius: 11.2,
    unitMeters: 1e-7, // 1 unit = 100 nm (~2.2 µm resting sarcomere)
    stageTag: '10⁻⁶ m · Sarcomere (Illustrative)',
  },
  villus: {
    boundsMin: [-6.5, -10, -6.5],
    boundsMax: [6.5, 10, 6.5],
    center: [0, 0, 0],
    radius: 10.6,
    unitMeters: 5e-5, // 1 unit = 50 µm (~0.9 mm villus height)
    stageTag: '10⁻⁴ m · Intestinal Villus (Illustrative)',
  },
  nephron: {
    boundsMin: [-12, -12, -6],
    boundsMax: [12, 11, 6],
    center: [0, -0.5, 0],
    radius: 13.5,
    unitMeters: 5e-5, // 1 unit = 50 µm schematic nephron & glomerulus
    stageTag: '10⁻⁴ m · Nephron & Glomerulus (Illustrative)',
  },
};

export const MOLECULAR_SCENE_ENVELOPES: Record<MoleculeId, SceneEnvelopeSpec> = {
  '2dn1': {
    boundsMin: [-2.88, -2.88, -3.37],
    boundsMax: [2.88, 2.88, 3.37],
    center: [0, 0, 0],
    radius: 4.65,
    unitMeters: 1e-9, // 1 unit = 1 nm
    stageTag: '10⁻⁹ m · PDB 2DN1 (1.25 Å)',
  },
  '1bna': {
    boundsMin: [-1.15, -2.15, -1.32],
    boundsMax: [1.15, 2.15, 1.32],
    center: [0, 0, 0],
    radius: 2.65,
    unitMeters: 1e-9, // 1 unit = 1 nm
    stageTag: '10⁻¹⁰ m · PDB 1BNA (1.90 Å)',
  },
  '8h9e': {
    boundsMin: [-5.85, -5.4, -5.76],
    boundsMax: [5.85, 5.4, 5.76],
    center: [0, 0, 0],
    radius: 8.1,
    unitMeters: 1e-9, // 1 unit = 1 nm
    stageTag: '10⁻⁹ m · PDB 8H9E (2.53 Å)',
  },
};

/**
 * Empirical Evans & Fung (1972) parametric half-thickness y(r) for a healthy human erythrocyte:
 *   y(r) = 0.5 * R * sqrt(1 - (r/R)^2) * (C0 + C1*(r/R)^2 + C2*(r/R)^4)
 * With R = 3.91 µm:
 *   - Diameter = 7.82 µm
 *   - Central dimple thickness (r = 0) = 2 * 0.5 * 3.91 * 0.207 ≈ 0.81 µm
 *   - Max rim thickness (r ≈ 0.72 R) ≈ 2.58 µm
 */
export function evaluateEvansFungHalfThickness(r: number, radius = 3.91): number {
  const ratio = Math.min(1, Math.max(0, r / radius));
  const r2 = ratio * ratio;
  const r4 = r2 * r2;
  const c0 = 0.207;
  const c1 = 2.003;
  const c2 = -1.123;
  return 0.5 * radius * Math.sqrt(Math.max(0, 1 - r2)) * (c0 + c1 * r2 + c2 * r4);
}

/**
 * Generates a smooth, watertight (or cleanly cutaway) Evans-Fung biconcave erythrocyte BufferGeometry
 * in micron local coordinates (`1 unit = 1 µm`).
 */
export function createEvansFungErythrocyteGeometry(
  radiusUm = 3.91,
  radialSegments = 48,
  profileSegments = 32,
  cutaway = false,
): THREE.BufferGeometry {
  const points: THREE.Vector2[] = [];
  // Build meridian profile from top pole (r = 0, +y) -> rim (r = R, y = 0) -> bottom pole (r = 0, -y)
  const halfSteps = Math.max(8, Math.floor(profileSegments / 2));

  for (let i = 0; i <= halfSteps; i++) {
    // Cosine spacing concentrates detail around the rounded biconcave rim
    const t = i / halfSteps;
    const angle = t * (Math.PI * 0.5);
    const r = Math.sin(angle) * radiusUm;
    const y = evaluateEvansFungHalfThickness(r, radiusUm);
    points.push(new THREE.Vector2(Math.max(1e-4, r), y));
  }
  for (let i = 1; i <= halfSteps; i++) {
    const t = i / halfSteps;
    const angle = (1 - t) * (Math.PI * 0.5);
    const r = Math.sin(angle) * radiusUm;
    const y = -evaluateEvansFungHalfThickness(r, radiusUm);
    points.push(new THREE.Vector2(Math.max(1e-4, r), y));
  }

  const phiStart = cutaway ? 0.35 : 0;
  const phiLength = cutaway ? Math.PI * 1.48 : Math.PI * 2;
  const geo = new THREE.LatheGeometry(points, radialSegments, phiStart, phiLength);
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Generates a smooth, organic microvilli-textured neutrophil sphere (`~11–12 µm` diameter)
 * using an indexed SphereGeometry so vertex normals stay silky-smooth (zero flat polygon facets).
 */
export function createNeutrophilGeometry(radiusUm = 5.4): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(radiusUm, 44, 30);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const dir = v.clone().normalize();
    const ruffle =
      Math.sin(dir.x * 13.0 + dir.y * 9.0) *
        Math.cos(dir.z * 11.0 - dir.x * 7.0) *
        0.042 +
      Math.sin(dir.y * 19.0 + dir.z * 15.0) * 0.022;
    v.copy(dir).multiplyScalar(radiusUm * (1 + ruffle));
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Generates a resting unactivated discoid platelet (`~2.5 µm` diameter × `0.6 µm` thickness).
 */
export function createPlateletGeometry(radiusUm = 1.25): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(radiusUm, 18, 12);
  geo.scale(1.0, 0.32, 0.88);
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Generates a cutaway capsule shell oriented along X for the Mitochondrion outer/inner membranes
 * (`1 unit = 100 nm`, total length ~12 units = 1.2 µm).
 */
export function createCutawayCapsuleGeometry(
  radius: number,
  straightLength: number,
  radialSegments = 40,
  capSegments = 14,
  cutaway = true,
): THREE.BufferGeometry {
  const halfLen = straightLength * 0.5;
  const pts: THREE.Vector2[] = [];

  // Bottom hemisphere (y = -halfLen - radius -> -halfLen)
  for (let i = 0; i <= capSegments; i++) {
    const theta = -Math.PI * 0.5 + (i / capSegments) * (Math.PI * 0.5);
    const r = Math.max(1e-4, Math.cos(theta) * radius);
    const y = -halfLen + Math.sin(theta) * radius;
    pts.push(new THREE.Vector2(r, y));
  }
  // Top hemisphere (y = +halfLen -> +halfLen + radius)
  for (let i = 0; i <= capSegments; i++) {
    const theta = (i / capSegments) * (Math.PI * 0.5);
    const r = Math.max(1e-4, Math.cos(theta) * radius);
    const y = halfLen + Math.sin(theta) * radius;
    pts.push(new THREE.Vector2(r, y));
  }

  // Open the front-top quadrant cleanly when cutaway is enabled so cristae & matrix are unmistakably readable
  const phiStart = cutaway ? Math.PI * 0.16 : 0;
  const phiLength = cutaway ? Math.PI * 1.18 : Math.PI * 2;
  const geo = new THREE.LatheGeometry(pts, radialSegments, phiStart, phiLength);
  // Rotate so long axis runs horizontally along X
  geo.rotateZ(Math.PI * 0.5);
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Generates serpentine lamellar mitochondrial cristae ribbon geometry inside the cutaway capsule.
 */
export function createCristaeRibbonGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  // Author a continuous serpentine inner-membrane crista profile in XZ plane (`1 unit = 100 nm`)
  const folds = 6;
  const xMin = -4.25;
  const xMax = 4.25;
  const outerZ = 1.92;
  const innerZ = 0.42;
  const step = (xMax - xMin) / folds;

  shape.moveTo(xMin, -outerZ * 0.72);
  for (let i = 0; i < folds; i++) {
    const x0 = xMin + i * step;
    const xMid = x0 + step * 0.34;
    const xBack = x0 + step * 0.68;
    const xNext = x0 + step;
    const side = i % 2 === 0 ? 1 : -1;
    const zPeak = side * outerZ;
    const zDip = -side * innerZ;
    shape.lineTo(xMid, zPeak * 0.86);
    shape.quadraticCurveTo(x0 + step * 0.5, zPeak, xBack, zPeak * 0.78);
    shape.lineTo(xNext - step * 0.12, zDip);
  }
  shape.lineTo(xMax, 0.25);

  // Offset return path to give finite lamellar thickness (~0.24 units = 24 nm)
  for (let i = folds - 1; i >= 0; i--) {
    const x0 = xMin + i * step;
    const xMid = x0 + step * 0.34;
    const xBack = x0 + step * 0.68;
    const xNext = x0 + step;
    const side = i % 2 === 0 ? 1 : -1;
    const zPeak = side * (outerZ - 0.28);
    const zDip = -side * (innerZ + 0.28);
    shape.lineTo(xNext - step * 0.12, zDip);
    shape.lineTo(xBack, zPeak * 0.78);
    shape.quadraticCurveTo(x0 + step * 0.5, zPeak, xMid, zPeak * 0.86);
  }
  shape.closePath();

  const extrude = new THREE.ExtrudeGeometry(shape, {
    depth: 1.85,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.1,
    bevelSegments: 2,
    curveSegments: 8,
  });
  // Center extrusion along Y (so cristae rise vertically inside the horizontal cutaway)
  extrude.rotateX(-Math.PI * 0.5);
  extrude.translate(0, -1.05, 0);
  extrude.computeVertexNormals();
  extrude.computeBoundingBox();
  extrude.computeBoundingSphere();
  return extrude;
}
