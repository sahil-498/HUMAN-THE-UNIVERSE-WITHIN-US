#!/usr/bin/env node
/**
 * HUMAN — Repeatable Anatomical & Macromolecular Asset Processing & Intelligence Pipeline
 * =======================================================================================
 * 1. Reads preserved raw source assets from `assets-src/` (BodyParts3D 4.0 + HuBMAP HRA + RCSB PDB 2DN1).
 * 2. Splits multi-part `_PART`-indexed BodyParts3D layers losslessly into 15 standard,
 *    system-specific glTF 2.0 `.glb` bundles where EVERY individual FMA structure is its
 *    own named `Node` + `Mesh` in exact metric coordinates (1 unit = 1.0 m, +Y Superior,
 *    +Z Anterior, +X Anatomical Left) — NEVER merging distinct anatomical structures.
 * 3. Compresses all Full-Body, Deep-Organ (Blender-decimated HRA), and Molecular (Blender PDB 2DN1)
 *    bundles using `EXT_meshopt_compression` via `@gltf-transform`.
 * 4. Compiles the ontology-backed Anatomy Intelligence Database (`public/data/anatomy-database.json`),
 *    Asset Bundle Manifest (`public/data/asset-manifest.json`), and 17-Domain Machine-Readable
 *    Anatomical Coverage Matrix (`public/data/anatomy-coverage.json`).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Document, NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { dedup, meshopt, prune } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { CURATED_ENRICHMENTS_BY_ID } from './curated-medical-intelligence.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const RAW_DIR = path.join(ROOT, 'assets-src');
const OUT_MODELS_DIR = path.join(ROOT, 'public', 'assets', 'models');
const OUT_DATA_DIR = path.join(ROOT, 'public', 'data');

const BP3D_ATTRIBUTION =
  'BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International (adapted structure split & Meshopt compression for HUMAN).';
const HRA_ATTRIBUTION =
  'HuBMAP Human Reference Atlas 3D Reference Object Library (Kristen Browne, Heidi Schlehlein, CNS Indiana University & NLM Visible Human Project), CC BY 4.0.';
const PDB_ATTRIBUTION =
  'RCSB Protein Data Bank entry 2DN1 (Park, S.-Y., Yokoyama, T., Shibayama, N., Shiro, Y., Tame, J.R., 2006, 1.25 Å Human Oxyhemoglobin), CC0 1.0 Public Domain.';

function parseCatalogTs(tsFilePath) {
  const raw = fs.readFileSync(tsFilePath, 'utf8');
  const start = raw.indexOf('= {') + 2;
  const end = raw.lastIndexOf('};') + 1;
  return JSON.parse(raw.slice(start, end));
}

function hexToRgbLinear(hex) {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const toLin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return [toLin(r), toLin(g), toLin(b), 1.0];
}

const SYSTEM_TISSUE_STYLE = {
  skeletal: { hex: '#e4dccb', roughness: 0.52 },
  muscular: { hex: '#a8443a', roughness: 0.44 },
  nervous: { hex: '#e6d8a8', roughness: 0.42 },
  cardiovascular: { hex: '#d63638', roughness: 0.36 },
  'cardiovascular-deoxygenated': { hex: '#393e6e', roughness: 0.38 },
  respiratory: { hex: '#d48d88', roughness: 0.40 },
  digestive: { hex: '#c98b6b', roughness: 0.42 },
  urinary: { hex: '#9e4f46', roughness: 0.38 },
  endocrine: { hex: '#d19c5c', roughness: 0.40 },
  lymphatic: { hex: '#6c8f5e', roughness: 0.42 },
  immune: { hex: '#6c8f5e', roughness: 0.42 },
  integumentary: { hex: '#cfa88e', roughness: 0.58 },
  reproductive: { hex: '#c27a7c', roughness: 0.42 },
  sensory: { hex: '#bfd4e6', roughness: 0.26 },
  molecular: { hex: '#d45555', roughness: 0.32 },
};

function mapRegion(rawRegion) {
  const r = (rawRegion || '').toLowerCase();
  if (r.includes('head') || r.includes('neck') || r.includes('skull') || r.includes('crani')) return 'Head & Neck';
  if (r.includes('thorax') || r.includes('chest') || r.includes('rib')) return 'Thorax';
  if (r.includes('abdomen')) return 'Abdomen';
  if (r.includes('pelvi') || r.includes('perine')) return 'Pelvis & Perineum';
  if (r.includes('upper limb') || r.includes('arm') || r.includes('hand') || r.includes('shoulder') || r.includes('pectoral'))
    return 'Upper Limb';
  if (r.includes('lower limb') || r.includes('leg') || r.includes('foot') || r.includes('thigh') || r.includes('glute'))
    return 'Lower Limb';
  if (r.includes('back') || r.includes('vertebr') || r.includes('spine')) return 'Back & Vertebral Column';
  return 'Systemic';
}

function classifyOrganPart(part) {
  const p = part.path || [];
  if (p.includes('FMA7088')) return { system: 'cardiovascular', bundleKey: 'atlas-cardiovascular-heart' };
  if (p.includes('FMA50801')) {
    const lower = part.name.toLowerCase();
    const isEndocrineBrain = lower.includes('pineal') || lower.includes('pituitary') || lower.includes('hypophysis');
    return {
      system: 'nervous',
      secondarySystems: isEndocrineBrain ? ['endocrine'] : undefined,
      bundleKey: 'atlas-nervous',
    };
  }
  if (p.includes('FMA7158')) return { system: 'respiratory', bundleKey: 'atlas-respiratory' };
  if (p.includes('FMA7152')) {
    const isPancreas = part.id === 'FMA7198' || part.name.toLowerCase().includes('pancreas');
    return {
      system: 'digestive',
      secondarySystems: isPancreas ? ['endocrine'] : undefined,
      bundleKey: 'atlas-digestive',
    };
  }
  if (p.includes('FMA7159')) return { system: 'urinary', bundleKey: 'atlas-urinary' };
  if (p.includes('FMA9668')) return { system: 'endocrine', bundleKey: 'atlas-endocrine' };
  if (p.includes('FMA9607') || part.id === 'FMA7196') {
    return {
      system: 'lymphatic',
      secondarySystems: ['immune'],
      bundleKey: 'atlas-lymphatic-immune',
    };
  }
  if (p.includes('FMA7160')) return { system: 'reproductive', bundleKey: 'atlas-reproductive-male' };
  if (p.includes('FMA7191') || part.id === 'FMA52781') return { system: 'sensory', bundleKey: 'atlas-sensory' };
  return { system: 'digestive', bundleKey: 'atlas-digestive' };
}

/**
 * Extracts individual per-part triangle meshes from a `_PART`-attributed source GLB.
 * Applies the root node's scale & translation directly into float32 meters so every
 * exported node sits in canonical metric world space (1 unit = 1.0 m).
 */
async function extractPartsFromLayerGlb(io, glbPath) {
  const doc = await io.read(glbPath);
  const rootNode = doc.getRoot().listNodes()[0];
  const extras = rootNode.getExtras()?.humanBody;
  if (!extras || !Array.isArray(extras.parts)) {
    throw new Error(`Missing humanBody.parts extras in ${glbPath}`);
  }
  const partTable = extras.parts.map((id) => String(id).split('~')[0]);
  const t = rootNode.getTranslation();
  const s = rootNode.getScale();

  // Gather triangles per base FMA part ID
  const buckets = new Map(); // partId -> { pos: number[], norm: number[] }

  const meshes = doc.getRoot().listMeshes();
  for (const mesh of meshes) {
    for (const prim of mesh.listPrimitives()) {
      const posAcc = prim.getAttribute('POSITION');
      const normAcc = prim.getAttribute('NORMAL');
      const partAcc = prim.getAttribute('_PART');
      const idxAcc = prim.getIndices();
      if (!posAcc || !partAcc) continue;

      const idxArray = idxAcc ? idxAcc.getArray() : null;
      const vertCount = idxArray ? idxArray.length : posAcc.getCount();
      const tmpP = [0, 0, 0];
      const tmpN = [0, 1, 0];

      for (let i = 0; i < vertCount; i += 3) {
        const i0 = idxArray ? idxArray[i] : i;
        const i1 = idxArray ? idxArray[i + 1] : i + 1;
        const i2 = idxArray ? idxArray[i + 2] : i + 2;

        const partIdx = partAcc.getScalar(i0);
        const partId = partTable[partIdx];
        if (!partId) continue;

        let bucket = buckets.get(partId);
        if (!bucket) {
          bucket = { pos: [], norm: [] };
          buckets.set(partId, bucket);
        }

        for (const vi of [i0, i1, i2]) {
          posAcc.getElement(vi, tmpP);
          bucket.pos.push(
            tmpP[0] * s[0] + t[0],
            tmpP[1] * s[1] + t[1],
            tmpP[2] * s[2] + t[2],
          );
          if (normAcc) {
            normAcc.getElement(vi, tmpN);
            const len = Math.hypot(tmpN[0], tmpN[1], tmpN[2]) || 1;
            bucket.norm.push(tmpN[0] / len, tmpN[1] / len, tmpN[2] / len);
          } else {
            bucket.norm.push(0, 1, 0);
          }
        }
      }
    }
  }

  // Convert each part's welded vertex soup into indexed Float32 buffers + exact world bounds
  const extracted = new Map();
  for (const [partId, raw] of buckets.entries()) {
    const vCount = raw.pos.length / 3;
    const vertMap = new Map();
    const outPos = [];
    const outNorm = [];
    const outIdx = [];
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

    for (let v = 0; v < vCount; v++) {
      const px = raw.pos[v * 3];
      const py = raw.pos[v * 3 + 1];
      const pz = raw.pos[v * 3 + 2];
      const nx = raw.norm[v * 3];
      const ny = raw.norm[v * 3 + 1];
      const nz = raw.norm[v * 3 + 2];

      const key = `${Math.round(px * 1e5)},${Math.round(py * 1e5)},${Math.round(pz * 1e5)},${Math.round(nx * 1e3)},${Math.round(ny * 1e3)}`;
      let idx = vertMap.get(key);
      if (idx === undefined) {
        idx = outPos.length / 3;
        vertMap.set(key, idx);
        outPos.push(px, py, pz);
        outNorm.push(nx, ny, nz);
        if (px < minX) minX = px;
        if (py < minY) minY = py;
        if (pz < minZ) minZ = pz;
        if (px > maxX) maxX = px;
        if (py > maxY) maxY = py;
        if (pz > maxZ) maxZ = pz;
      }
      outIdx.push(idx);
    }

    const uniqueVerts = outPos.length / 3;
    extracted.set(partId, {
      positions: new Float32Array(outPos),
      normals: new Float32Array(outNorm),
      indices: uniqueVerts > 65535 ? new Uint32Array(outIdx) : new Uint16Array(outIdx),
      vertexCount: uniqueVerts,
      triangleCount: outIdx.length / 3,
      boundsMin: [+minX.toFixed(5), +minY.toFixed(5), +minZ.toFixed(5)],
      boundsMax: [+maxX.toFixed(5), +maxY.toFixed(5), +maxZ.toFixed(5)],
    });
  }
  return extracted;
}

async function writeSystemBundleGlb(io, outPath, bundleMeta, partsList) {
  const doc = new Document();
  const buffer = doc.createBuffer();
  const scene = doc.createScene(bundleMeta.bundleId);
  const matCache = new Map();

  const getMaterial = (hex, roughness) => {
    const key = `${hex}_${roughness}`;
    let m = matCache.get(key);
    if (!m) {
      m = doc
        .createMaterial(`mat_${key.replace('#', '')}`)
        .setBaseColorFactor(hexToRgbLinear(hex))
        .setRoughnessFactor(roughness)
        .setMetallicFactor(0.0)
        .setDoubleSided(false);
      matCache.set(key, m);
    }
    return m;
  };

  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  let totalTris = 0;
  let totalVerts = 0;

  for (const item of partsList) {
    const { partId, geom, colorHex, roughness } = item;
    const posAcc = doc.createAccessor(`${partId}_pos`).setType('VEC3').setArray(geom.positions).setBuffer(buffer);
    const normAcc = doc.createAccessor(`${partId}_norm`).setType('VEC3').setArray(geom.normals).setBuffer(buffer);
    const idxAcc = doc.createAccessor(`${partId}_idx`).setType('SCALAR').setArray(geom.indices).setBuffer(buffer);

    const prim = doc
      .createPrimitive()
      .setAttribute('POSITION', posAcc)
      .setAttribute('NORMAL', normAcc)
      .setIndices(idxAcc)
      .setMaterial(getMaterial(colorHex, roughness));

    const mesh = doc.createMesh(partId).addPrimitive(prim);
    const node = doc.createNode(partId).setMesh(mesh);
    scene.addChild(node);

    minX = Math.min(minX, geom.boundsMin[0]);
    minY = Math.min(minY, geom.boundsMin[1]);
    minZ = Math.min(minZ, geom.boundsMin[2]);
    maxX = Math.max(maxX, geom.boundsMax[0]);
    maxY = Math.max(maxY, geom.boundsMax[1]);
    maxZ = Math.max(maxZ, geom.boundsMax[2]);
    totalTris += geom.triangleCount;
    totalVerts += geom.vertexCount;
  }

  await doc.transform(
    dedup(),
    prune(),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
  );

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  await io.write(outPath, doc);
  const stat = fs.statSync(outPath);

  return {
    ...bundleMeta,
    byteSize: stat.size,
    meshCount: partsList.length,
    triangleCount: totalTris,
    vertexCount: totalVerts,
    compression: 'EXT_meshopt_compression + KHR_mesh_quantization',
    boundsMin: [+minX.toFixed(5), +minY.toFixed(5), +minZ.toFixed(5)],
    boundsMax: [+maxX.toFixed(5), +maxY.toFixed(5), +maxZ.toFixed(5)],
  };
}

async function compressAndInspectExternalGlb(io, inPath, outPath) {
  const doc = await io.read(inPath);

  // Measure exact float32 world-space bounds BEFORE KHR_mesh_quantization integer scaling
  let meshCount = 0;
  let triCount = 0;
  let vertCount = 0;
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  const nodeStats = new Map();

  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    meshCount++;
    let nTris = 0;
    const nMin = [Infinity, Infinity, Infinity];
    const nMax = [-Infinity, -Infinity, -Infinity];
    const wm = node.getWorldMatrix();

    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION');
      const idx = prim.getIndices();
      if (!pos) continue;
      const pCount = pos.getCount();
      vertCount += pCount;
      const tris = idx ? idx.getCount() / 3 : pCount / 3;
      triCount += tris;
      nTris += tris;

      const v = [0, 0, 0];
      for (let i = 0; i < pCount; i++) {
        pos.getElement(i, v);
        const wx = wm[0] * v[0] + wm[4] * v[1] + wm[8] * v[2] + wm[12];
        const wy = wm[1] * v[0] + wm[5] * v[1] + wm[9] * v[2] + wm[13];
        const wz = wm[2] * v[0] + wm[6] * v[1] + wm[10] * v[2] + wm[14];
        if (wx < nMin[0]) nMin[0] = wx;
        if (wy < nMin[1]) nMin[1] = wy;
        if (wz < nMin[2]) nMin[2] = wz;
        if (wx > nMax[0]) nMax[0] = wx;
        if (wy > nMax[1]) nMax[1] = wy;
        if (wz > nMax[2]) nMax[2] = wz;
      }
    }
    if (Number.isFinite(nMin[0])) {
      minX = Math.min(minX, nMin[0]);
      minY = Math.min(minY, nMin[1]);
      minZ = Math.min(minZ, nMin[2]);
      maxX = Math.max(maxX, nMax[0]);
      maxY = Math.max(maxY, nMax[1]);
      maxZ = Math.max(maxZ, nMax[2]);
      nodeStats.set(node.getName() || mesh.getName(), {
        triangleCount: Math.round(nTris),
        boundsMin: nMin.map((val) => +val.toFixed(5)),
        boundsMax: nMax.map((val) => +val.toFixed(5)),
      });
    }
  }

  await doc.transform(
    dedup(),
    prune(),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
  );
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  await io.write(outPath, doc);
  const stat = fs.statSync(outPath);

  return {
    byteSize: stat.size,
    meshCount,
    triangleCount: Math.round(triCount),
    vertexCount: vertCount,
    boundsMin: [
      Number.isFinite(minX) ? +minX.toFixed(5) : -0.1,
      Number.isFinite(minY) ? +minY.toFixed(5) : -0.1,
      Number.isFinite(minZ) ? +minZ.toFixed(5) : -0.1,
    ],
    boundsMax: [
      Number.isFinite(maxX) ? +maxX.toFixed(5) : 0.1,
      Number.isFinite(maxY) ? +maxY.toFixed(5) : 0.1,
      Number.isFinite(maxZ) ? +maxZ.toFixed(5) : 0.1,
    ],
    nodeStats,
  };
}

async function main() {
  console.log('HUMAN Asset & Intelligence Pipeline starting...');
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);

  const io = new NodeIO()
    .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
    .registerDependencies({
      'meshopt.decoder': MeshoptDecoder,
      'meshopt.encoder': MeshoptEncoder,
    });

  // Load BodyParts3D FMA.csv lookup for additional FMA hierarchy labels
  const fmaLabels = new Map();
  const fmaCsvPath = path.join(RAW_DIR, 'nirmitee-bp3d', 'catalog', 'BP3D_FMA.csv');
  if (fs.existsSync(fmaCsvPath)) {
    const lines = fs.readFileSync(fmaCsvPath, 'utf8').split(/\r?\n/);
    for (let i = 1; i < lines.length; i++) {
      const row = lines[i];
      if (!row) continue;
      const c1 = row.indexOf(',');
      const c2 = row.lastIndexOf(',');
      if (c1 > 0 && c2 > c1) {
        const id = `FMA${row.slice(0, c1).trim()}`;
        const label = row.slice(c1 + 1, c2).replace(/^"|"$/g, '').trim();
        fmaLabels.set(id, label);
      }
    }
  }

  const structuresMap = new Map(); // id -> AnatomicalStructure
  const allGroups = [];
  const bundleManifestEntries = [];

  // 1. Process Full-Body Macro Atlas layers
  const layerConfigs = [
    { layer: 'skeleton', system: 'skeletal', defaultBundle: 'atlas-skeletal' },
    { layer: 'muscles', system: 'muscular', defaultBundle: 'atlas-muscular' },
    { layer: 'organs', system: 'organs', defaultBundle: null },
    { layer: 'arteries', system: 'cardiovascular', defaultBundle: 'atlas-cardiovascular-arteries' },
    { layer: 'veins', system: 'cardiovascular', defaultBundle: 'atlas-cardiovascular-veins' },
    { layer: 'skin', system: 'integumentary', defaultBundle: 'atlas-integumentary' },
  ];

  const bundlePartBuckets = new Map(); // bundleId -> Array<{ partId, geom, colorHex, roughness }>

  const BUNDLE_SPECS = {
    'atlas-skeletal': {
      label: 'Skeletal System (Male)',
      mode: 'full-body-male',
      system: 'skeletal',
      sex: 'male',
      defaultVisible: true,
      defaultColorHex: SYSTEM_TISSUE_STYLE.skeletal.hex,
    },
    'atlas-skeletal-female': {
      label: 'Skeletal System (Female Reference)',
      mode: 'full-body-female',
      system: 'skeletal',
      sex: 'female',
      defaultVisible: true,
      defaultColorHex: SYSTEM_TISSUE_STYLE.skeletal.hex,
    },
    'atlas-muscular': {
      label: 'Muscular System',
      mode: 'full-body-male',
      system: 'muscular',
      sex: 'male',
      defaultVisible: false,
      defaultColorHex: SYSTEM_TISSUE_STYLE.muscular.hex,
    },
    'atlas-nervous': {
      label: 'Central & Cranial Nervous System',
      mode: 'full-body-male',
      system: 'nervous',
      sex: 'male',
      defaultVisible: true,
      defaultColorHex: SYSTEM_TISSUE_STYLE.nervous.hex,
    },
    'atlas-cardiovascular-heart': {
      label: 'Heart & Pericardial Structures',
      mode: 'full-body-male',
      system: 'cardiovascular',
      sex: 'male',
      defaultVisible: true,
      defaultColorHex: SYSTEM_TISSUE_STYLE.cardiovascular.hex,
    },
    'atlas-cardiovascular-arteries': {
      label: 'Systemic & Pulmonary Arterial Tree',
      mode: 'full-body-male',
      system: 'cardiovascular',
      sex: 'male',
      defaultVisible: false,
      defaultColorHex: SYSTEM_TISSUE_STYLE.cardiovascular.hex,
    },
    'atlas-cardiovascular-veins': {
      label: 'Systemic, Pulmonary & Portal Venous Tree',
      mode: 'full-body-male',
      system: 'cardiovascular',
      sex: 'male',
      defaultVisible: false,
      defaultColorHex: SYSTEM_TISSUE_STYLE['cardiovascular-deoxygenated'].hex,
    },
    'atlas-respiratory': {
      label: 'Respiratory System',
      mode: 'full-body-male',
      system: 'respiratory',
      sex: 'male',
      defaultVisible: true,
      defaultColorHex: SYSTEM_TISSUE_STYLE.respiratory.hex,
    },
    'atlas-digestive': {
      label: 'Digestive (Alimentary) System',
      mode: 'full-body-male',
      system: 'digestive',
      sex: 'male',
      defaultVisible: true,
      defaultColorHex: SYSTEM_TISSUE_STYLE.digestive.hex,
    },
    'atlas-urinary': {
      label: 'Urinary System',
      mode: 'full-body-male',
      system: 'urinary',
      sex: 'male',
      defaultVisible: true,
      defaultColorHex: SYSTEM_TISSUE_STYLE.urinary.hex,
    },
    'atlas-endocrine': {
      label: 'Endocrine Glands',
      mode: 'full-body-male',
      system: 'endocrine',
      sex: 'male',
      defaultVisible: true,
      defaultColorHex: SYSTEM_TISSUE_STYLE.endocrine.hex,
    },
    'atlas-lymphatic-immune': {
      label: 'Lymphatic & Immune Organs (Spleen & Thymus)',
      mode: 'full-body-male',
      system: 'lymphatic',
      sex: 'male',
      defaultVisible: true,
      defaultColorHex: SYSTEM_TISSUE_STYLE.lymphatic.hex,
    },
    'atlas-reproductive-male': {
      label: 'Reproductive System (Male)',
      mode: 'full-body-male',
      system: 'reproductive',
      sex: 'male',
      defaultVisible: false,
      defaultColorHex: SYSTEM_TISSUE_STYLE.reproductive.hex,
    },
    'atlas-sensory': {
      label: 'Special Sensory Organs',
      mode: 'full-body-male',
      system: 'sensory',
      sex: 'male',
      defaultVisible: true,
      defaultColorHex: SYSTEM_TISSUE_STYLE.sensory.hex,
    },
    'atlas-integumentary': {
      label: 'Integumentary System (Skin Envelope)',
      mode: 'full-body-male',
      system: 'integumentary',
      sex: 'male',
      defaultVisible: false,
      defaultColorHex: SYSTEM_TISSUE_STYLE.integumentary.hex,
    },
  };

  // Also extract Female Skeleton meshes upfront so skeletal records link both male & female meshes!
  console.log('Extracting female reference skeleton...');
  const femaleSkeletonGeoms = await extractPartsFromLayerGlb(
    io,
    path.join(RAW_DIR, 'nirmitee-bp3d', 'female', 'skeleton.glb'),
  );
  bundlePartBuckets.set(
    'atlas-skeletal-female',
    Array.from(femaleSkeletonGeoms.entries()).map(([partId, geom]) => ({
      partId,
      geom,
      colorHex: SYSTEM_TISSUE_STYLE.skeletal.hex,
      roughness: SYSTEM_TISSUE_STYLE.skeletal.roughness,
    })),
  );

  for (const cfg of layerConfigs) {
    console.log(`Extracting & classifying male/${cfg.layer}.glb...`);
    const catalog = parseCatalogTs(path.join(RAW_DIR, 'nirmitee-bp3d', 'catalog', `${cfg.layer}.ts`));
    const maleGeoms = await extractPartsFromLayerGlb(
      io,
      path.join(RAW_DIR, 'nirmitee-bp3d', 'male', `${cfg.layer}.glb`),
    );

    for (const g of catalog.groups || []) {
      let gSys = cfg.system === 'organs' ? 'digestive' : cfg.system;
      if (cfg.system === 'organs') {
        const fake = classifyOrganPart({ id: g.id, name: g.name, path: [...(g.path || []), g.id] });
        gSys = fake.system;
      }
      allGroups.push({
        id: g.id,
        name: g.name,
        system: gSys,
        parentGroupId: g.path && g.path.length > 0 ? g.path[g.path.length - 1] : null,
        childIds: g.childIds || [],
      });
    }

    for (const part of catalog.parts) {
      let system = cfg.system;
      let secondarySystems = undefined;
      let bundleId = cfg.defaultBundle;

      if (cfg.layer === 'organs') {
        const cls = classifyOrganPart(part);
        system = cls.system;
        secondarySystems = cls.secondarySystems;
        bundleId = cls.bundleKey;
      }

      const partPath = part.path || [];
      const isPulmonaryArtery =
        cfg.layer === 'arteries' &&
        (partPath.includes('FMA45842') || part.name.toLowerCase().includes('pulmonary'));
      const isPulmonaryVein =
        cfg.layer === 'veins' &&
        (partPath.includes('FMA49907') || part.name.toLowerCase().includes('pulmonary vein'));
      const isDeoxygenatedVessel =
        isPulmonaryArtery || (cfg.layer === 'veins' && !isPulmonaryVein);

      const styleKey = isDeoxygenatedVessel ? 'cardiovascular-deoxygenated' : system;
      const style = SYSTEM_TISSUE_STYLE[styleKey] || SYSTEM_TISSUE_STYLE.digestive;
      const colorHex = part.defaultColor || style.hex;

      const meshIds = [];
      const maleGeom = maleGeoms.get(part.id);
      if (maleGeom) {
        if (!bundlePartBuckets.has(bundleId)) bundlePartBuckets.set(bundleId, []);
        bundlePartBuckets.get(bundleId).push({
          partId: part.id,
          geom: maleGeom,
          colorHex,
          roughness: style.roughness,
        });
        meshIds.push({
          bundleId,
          nodeName: part.id,
          sex: 'male',
          boundsMin: maleGeom.boundsMin,
          boundsMax: maleGeom.boundsMax,
          triangleCount: maleGeom.triangleCount,
        });
      }

      if (cfg.layer === 'skeleton') {
        const femGeom = femaleSkeletonGeoms.get(part.id);
        if (femGeom) {
          meshIds.push({
            bundleId: 'atlas-skeletal-female',
            nodeName: part.id,
            sex: 'female',
            boundsMin: femGeom.boundsMin,
            boundsMax: femGeom.boundsMax,
            triangleCount: femGeom.triangleCount,
          });
        }
      }

      const fmaNum = part.id.replace(/^FMA/, '');
      const maleSrc = part.models?.male;
      const femSrc = part.models?.female;
      const primarySrc = maleSrc || femSrc;
      const curated = CURATED_ENRICHMENTS_BY_ID[part.id] || {};
      const parentGroupId = part.path && part.path.length > 0 ? [part.path[part.path.length - 1]] : [];

      const refs = [
        {
          source: 'Foundational Model of Anatomy (FMA)',
          identifier: `FMA:${fmaNum}`,
          title: fmaLabels.get(part.id) || part.name,
          url: `http://purl.org/sig/ont/fma/fma${fmaNum}`,
        },
        {
          source: 'BodyParts3D / Anatomography (DBCLS)',
          identifier: primarySrc?.sourceIds?.join(', ') || part.id,
          title: 'Mitsuhashi et al., Nucleic Acids Research (2009)',
          url: 'https://doi.org/10.1093/nar/gkn613',
        },
      ];

      structuresMap.set(part.id, {
        id: part.id,
        ontologyId: `FMA:${fmaNum}`,
        commonName: part.name,
        ...(curated.scientificName ? { scientificName: curated.scientificName } : {}),
        synonyms: Array.from(new Set([...(part.synonyms || []), ...(fmaLabels.get(part.id) && fmaLabels.get(part.id) !== part.name ? [fmaLabels.get(part.id)] : [])])),
        system,
        ...(secondarySystems ? { secondarySystems } : {}),
        region: mapRegion(part.region),
        laterality: part.side || 'midline',
        scaleCategory: 'macro',
        parentIds: parentGroupId,
        childIds: [],
        relatedIds: [],
        meshIds,
        ...(curated.deepOrganBundleId ? { deepOrganBundleId: curated.deepOrganBundleId } : {}),
        ...(curated.anatomicalLocation
          ? { anatomicalLocation: curated.anatomicalLocation }
          : part.region
            ? { anatomicalLocation: `${part.region} region (${part.side} aspect).` }
            : {}),
        ...(curated.functionSummary ? { functionSummary: curated.functionSummary } : {}),
        ...(part.description ? { structuralDescription: part.description } : {}),
        ...(curated.bloodSupply ? { bloodSupply: curated.bloodSupply } : {}),
        ...(curated.venousDrainage ? { venousDrainage: curated.venousDrainage } : {}),
        ...(curated.innervation ? { innervation: curated.innervation } : {}),
        ...(curated.tissueComposition ? { tissueComposition: curated.tissueComposition } : {}),
        ...(curated.physiologicalRole ? { physiologicalRole: curated.physiologicalRole } : {}),
        ...(curated.clinicalRelevance ? { clinicalRelevance: curated.clinicalRelevance } : {}),
        scientificReferences: refs,
        ...(primarySrc
          ? {
              provenance: {
                dataset: primarySrc.dataset,
                sourceUrl: 'https://dbarchive.biosciencedbc.jp/en/bodyparts3d/',
                version: '4.0 (curated unmerged FMA extraction)',
                license: 'CC-BY-4.0',
                attribution: BP3D_ATTRIBUTION,
                modifications:
                  'Extracted per-FMA structure into standalone glTF 2.0 Mesh node, normalized to metric Y-up meters (+Y Superior, +Z Anterior, +X Anatomical Left), and compressed with EXT_meshopt_compression.',
                originalMeshIds: primarySrc.sourceIds || [],
              },
            }
          : {}),
        reviewStatus: Object.keys(curated).length > 0 ? 'curated-enriched' : part.description ? 'ontology-verified' : 'mesh-mapped',
      });
    }
  }

  // Write all 15 Full-Body Macro Atlas system GLBs
  for (const [bundleId, spec] of Object.entries(BUNDLE_SPECS)) {
    const partsList = bundlePartBuckets.get(bundleId) || [];
    if (partsList.length === 0) continue;
    const relUrl = `/assets/models/atlas/${bundleId}.glb`;
    const outPath = path.join(OUT_MODELS_DIR, 'atlas', `${bundleId}.glb`);
    console.log(`Writing Meshopt system bundle ${bundleId}.glb (${partsList.length} structures)...`);
    const entry = await writeSystemBundleGlb(
      io,
      outPath,
      {
        bundleId,
        label: spec.label,
        mode: spec.mode,
        system: spec.system,
        sex: spec.sex,
        url: relUrl,
        defaultVisible: spec.defaultVisible,
        coordinateFrame: 'BodyParts3D Metric Y-Up (+Y Superior, +Z Anterior, +X Anatomical Left)',
        unitMeters: 1.0,
        defaultColorHex: spec.defaultColorHex,
        license: 'CC-BY-4.0',
        attribution: BP3D_ATTRIBUTION,
        sourceUrl: 'https://dbarchive.biosciencedbc.jp/en/bodyparts3d/',
      },
      partsList,
    );
    bundleManifestEntries.push(entry);
  }

  // Link bilateral Left <-> Right counterparts in Full-Body Macro Atlas
  const byStem = new Map();
  for (const s of structuresMap.values()) {
    const lower = s.commonName.toLowerCase();
    if (lower.startsWith('left ')) {
      const stem = lower.slice(5);
      if (!byStem.has(stem)) byStem.set(stem, {});
      byStem.get(stem).left = s.id;
    } else if (lower.startsWith('right ')) {
      const stem = lower.slice(6);
      if (!byStem.has(stem)) byStem.set(stem, {});
      byStem.get(stem).right = s.id;
    }
  }
  for (const pair of byStem.values()) {
    if (pair.left && pair.right) {
      structuresMap.get(pair.left).relatedIds.push(pair.right);
      structuresMap.get(pair.right).relatedIds.push(pair.left);
    }
  }

  // 2. Process HuBMAP HRA Deep Internal Reference Organs (Blender-decimated + Meshopt)
  const hraConfigs = [
    {
      bundleId: 'hra-heart-male',
      label: 'Heart — Internal Chambers, Valves & Papillary Muscles (HRA v1.3)',
      system: 'cardiovascular',
      region: 'Thorax',
      sex: 'male',
      parentMacroId: 'FMA7088',
      slug: 'heart-male/v1.3',
    },
    {
      bundleId: 'hra-brain-male',
      label: 'Brain — Allen Human Brain 108-Region Parcellation (HRA v1.4)',
      system: 'nervous',
      region: 'Head & Neck',
      sex: 'male',
      parentMacroId: 'FMA50801',
      slug: 'brain-male/v1.4',
    },
    {
      bundleId: 'hra-kidney-left-male',
      label: 'Left Kidney — Cortex, Medulla, Renal Columns & Papillae (HRA v1.3)',
      system: 'urinary',
      region: 'Abdomen',
      sex: 'male',
      parentMacroId: 'FMA7205',
      slug: 'kidney-male-left/v1.3',
    },
    {
      bundleId: 'hra-eye-left-male',
      label: 'Left Eye — Cornea, Iris, Retina, Macula & Fovea (HRA v1.3)',
      system: 'sensory',
      region: 'Head & Neck',
      sex: 'male',
      parentMacroId: 'FMA58236',
      slug: 'eye-male-left/v1.3',
    },
    {
      bundleId: 'hra-lymph-node-male',
      label: 'Lymph Node — Follicles, Paracortex & Lymphatics (HRA v1.4)',
      system: 'immune',
      region: 'Systemic',
      sex: 'male',
      parentMacroId: 'FMA7196',
      slug: 'lymph-node-male/v1.4',
    },
    {
      bundleId: 'hra-lung-male',
      label: 'Lungs — Bronchopulmonary Segments & Hilum (HRA v1.4)',
      system: 'respiratory',
      region: 'Thorax',
      sex: 'male',
      parentMacroId: 'FMA7310',
      slug: 'lung-male/v1.4',
    },
    {
      bundleId: 'hra-uterus-female',
      label: 'Uterus & Cervix — Female Internal Reference Organ (HRA v1.2)',
      system: 'reproductive',
      region: 'Pelvis & Perineum',
      sex: 'female',
      parentMacroId: null,
      slug: 'uterus-female/v1.2',
    },
  ];

  const blenderStageDir = path.join(RAW_DIR, 'blender-staged');
  for (const hcfg of hraConfigs) {
    const stagedGlb = path.join(blenderStageDir, `${hcfg.bundleId}.glb`);
    const rawGlb = path.join(RAW_DIR, 'hra-organs', `${hcfg.bundleId}.glb`);
    const srcGlb = fs.existsSync(stagedGlb) ? stagedGlb : rawGlb;
    const outGlb = path.join(OUT_MODELS_DIR, 'organs', `${hcfg.bundleId}.glb`);
    const relUrl = `/assets/models/organs/${hcfg.bundleId}.glb`;

    console.log(`Compressing HRA Deep Organ bundle ${hcfg.bundleId}.glb...`);
    const stats = await compressAndInspectExternalGlb(io, srcGlb, outGlb);
    const style = SYSTEM_TISSUE_STYLE[hcfg.system] || SYSTEM_TISSUE_STYLE.cardiovascular;

    bundleManifestEntries.push({
      bundleId: hcfg.bundleId,
      label: hcfg.label,
      mode: 'deep-organ',
      system: hcfg.system,
      sex: hcfg.sex,
      url: relUrl,
      byteSize: stats.byteSize,
      meshCount: stats.meshCount,
      triangleCount: stats.triangleCount,
      vertexCount: stats.vertexCount,
      defaultVisible: true,
      compression: 'Blender 5.3 LOD Cleanup + EXT_meshopt_compression',
      coordinateFrame: 'HuBMAP HRA Local Centered Organ Frame (1 unit = 1.0 m, Y-Up)',
      unitMeters: 1.0,
      boundsMin: stats.boundsMin,
      boundsMax: stats.boundsMax,
      defaultColorHex: style.hex,
      license: 'CC-BY-4.0',
      attribution: HRA_ATTRIBUTION,
      sourceUrl: `https://cdn.humanatlas.io/digital-objects/ref-organ/${hcfg.slug}/`,
    });

    // Parse official HRA graph.json to map every internal GLB mesh node to UBERON / FMA ontology IDs
    const graphPath = path.join(RAW_DIR, 'hra-organs', `${hcfg.bundleId}.graph.json`);
    if (fs.existsSync(graphPath)) {
      const graph = JSON.parse(fs.readFileSync(graphPath, 'utf8'));
      for (const entity of graph.data || []) {
        const subName = entity.object_reference?.file_subpath;
        if (!subName) continue;
        const nStat = stats.nodeStats.get(subName);
        if (!nStat) continue; // group wrapper node without direct mesh primitive

        const recId = `HRA_${subName}`;
        const ontId = entity.representation_of || 'UBERON:0000061';
        const curated = CURATED_ENRICHMENTS_BY_ID[recId] || {};
        const lat =
          subName.endsWith('_L') || entity.pref_label?.toLowerCase().includes('left')
            ? 'left'
            : subName.endsWith('_R') || entity.pref_label?.toLowerCase().includes('right')
              ? 'right'
              : 'midline';

        structuresMap.set(recId, {
          id: recId,
          ontologyId: ontId,
          commonName: entity.pref_label
            ? entity.pref_label.charAt(0).toUpperCase() + entity.pref_label.slice(1)
            : subName.replace(/_/g, ' '),
          ...(curated.scientificName ? { scientificName: curated.scientificName } : {}),
          synonyms: entity.label && entity.label !== entity.pref_label ? [entity.label] : [],
          system: hcfg.system,
          ...(hcfg.system === 'immune' ? { secondarySystems: ['lymphatic'] } : {}),
          region: hcfg.region,
          laterality: lat,
          scaleCategory: 'organ-internal',
          parentIds: hcfg.parentMacroId && structuresMap.has(hcfg.parentMacroId) ? [hcfg.parentMacroId] : [],
          childIds: [],
          relatedIds: [],
          meshIds: [
            {
              bundleId: hcfg.bundleId,
              nodeName: subName,
              sex: hcfg.sex,
              boundsMin: nStat.boundsMin,
              boundsMax: nStat.boundsMax,
              triangleCount: nStat.triangleCount,
            },
          ],
          ...(curated.anatomicalLocation
            ? { anatomicalLocation: curated.anatomicalLocation }
            : { anatomicalLocation: `Internal anatomical substructure within ${hcfg.label}.` }),
          ...(curated.functionSummary ? { functionSummary: curated.functionSummary } : {}),
          ...(curated.tissueComposition ? { tissueComposition: curated.tissueComposition } : {}),
          ...(curated.bloodSupply ? { bloodSupply: curated.bloodSupply } : {}),
          ...(curated.venousDrainage ? { venousDrainage: curated.venousDrainage } : {}),
          ...(curated.innervation ? { innervation: curated.innervation } : {}),
          ...(curated.physiologicalRole ? { physiologicalRole: curated.physiologicalRole } : {}),
          ...(curated.clinicalRelevance ? { clinicalRelevance: curated.clinicalRelevance } : {}),
          scientificReferences: [
            {
              source: 'HuBMAP Human Reference Atlas 3D Reference Object Library',
              identifier: ontId,
              title: `${hcfg.slug} (${subName})`,
              url: `https://cdn.humanatlas.io/digital-objects/ref-organ/${hcfg.slug}/`,
            },
            ...(hcfg.bundleId === 'hra-brain-male'
              ? [
                  {
                    source: 'Allen Human Brain Atlas',
                    identifier: subName,
                    url: 'https://portal.brain-map.org/',
                  },
                ]
              : []),
          ],
          provenance: {
            dataset: `HuBMAP HRA (${hcfg.slug})`,
            sourceUrl: `https://cdn.humanatlas.io/digital-objects/ref-organ/${hcfg.slug}/`,
            version: hcfg.slug.split('/')[1],
            license: 'CC-BY-4.0',
            attribution: HRA_ATTRIBUTION,
            modifications:
              'Processed via headless Blender 5.3.1 (vertex weld, curvature-preserving per-node LOD decimation, local origin centering) + glTF-Transform EXT_meshopt_compression.',
            originalMeshIds: [subName],
          },
          reviewStatus: Object.keys(curated).length > 0 ? 'curated-enriched' : 'ontology-verified',
        });

        if (hcfg.parentMacroId && structuresMap.has(hcfg.parentMacroId)) {
          structuresMap.get(hcfg.parentMacroId).childIds.push(recId);
        }
      }
    }
  }

  // 3. Process Experimental Macromolecular Benchmark (RCSB PDB: 2DN1 Human Oxyhemoglobin)
  const pdbStaged = path.join(blenderStageDir, 'molecular-hemoglobin-2dn1.glb');
  if (fs.existsSync(pdbStaged)) {
    const outMolGlb = path.join(OUT_MODELS_DIR, 'molecular', 'molecular-hemoglobin-2dn1.glb');
    console.log('Compressing Blender-generated PDB 2DN1 Human Oxyhemoglobin GLB...');
    const molStats = await compressAndInspectExternalGlb(io, pdbStaged, outMolGlb);

    bundleManifestEntries.push({
      bundleId: 'molecular-hemoglobin-2dn1',
      label: 'Human Oxyhemoglobin Tetramer (RCSB PDB: 2DN1, 1.25 Å)',
      mode: 'molecular',
      system: 'molecular',
      sex: 'molecular',
      url: '/assets/models/molecular/molecular-hemoglobin-2dn1.glb',
      byteSize: molStats.byteSize,
      meshCount: molStats.meshCount,
      triangleCount: molStats.triangleCount,
      vertexCount: molStats.vertexCount,
      defaultVisible: true,
      compression: 'Blender 5.3 mmCIF Synthesis + EXT_meshopt_compression',
      coordinateFrame: 'Nanometer Floating-Origin Stage (1 unit = 1.0 nm = 10^-9 m)',
      unitMeters: 1e-9,
      boundsMin: molStats.boundsMin,
      boundsMax: molStats.boundsMax,
      defaultColorHex: SYSTEM_TISSUE_STYLE.molecular.hex,
      license: 'CC0-1.0',
      attribution: PDB_ATTRIBUTION,
      sourceUrl: 'https://www.rcsb.org/structure/2DN1',
    });

    const complexCurated = CURATED_ENRICHMENTS_BY_ID.PDB_2DN1_COMPLEX;
    const molSubunitLabels = {
      PDB2DN1_HBA1_Alpha1_Subunit: ['Hemoglobin α-globin (assembly copy 1)', 'UniProt:P69905', '141-residue α-helical globin polypeptide fold binding Heme α1.'],
      PDB2DN1_HBA2_Alpha2_Subunit: ['Hemoglobin α-globin (assembly copy 2)', 'UniProt:P69905', 'Symmetry-paired α-globin subunit of the α2β2 heterotetramer.'],
      PDB2DN1_HBB_Beta1_Subunit: ['Hemoglobin β1-Globin Chain (HBB)', 'UniProt:P68871', '146-residue β-globin subunit forming the central 2,3-BPG allosteric pocket.'],
      PDB2DN1_HBB_Beta2_Subunit: ['Hemoglobin β2-Globin Chain (HBB)', 'UniProt:P68871', 'Symmetry-paired β-globin subunit participating in R/T quaternary shift.'],
      PDB2DN1_Heme_Alpha1: ['Heme b Prosthetic Group (α1 Pocket)', 'CHEBI:26355', 'Ferrous (Fe2+) protoporphyrin IX tetrapyrrole coordinated by proximal His87.'],
      PDB2DN1_Heme_Alpha2: ['Heme b Prosthetic Group (α2 Pocket)', 'CHEBI:26355', 'Ferrous (Fe2+) protoporphyrin IX prosthetic cofactor in α2 subunit.'],
      PDB2DN1_Heme_Beta1: ['Heme b Prosthetic Group (β1 Pocket)', 'CHEBI:26355', 'Ferrous (Fe2+) protoporphyrin IX coordinated by proximal His92 in β1 subunit.'],
      PDB2DN1_Heme_Beta2: ['Heme b Prosthetic Group (β2 Pocket)', 'CHEBI:26355', 'Ferrous (Fe2+) protoporphyrin IX prosthetic cofactor in β2 subunit.'],
      PDB2DN1_Bound_O2_Alpha1: ['Bound Dioxygen Ligand O2 (α1 Heme)', 'CHEBI:15379', 'Reversibly coordinated molecular O2 stabilized by distal His58 hydrogen bond.'],
      PDB2DN1_Bound_O2_Alpha2: ['Bound Dioxygen Ligand O2 (α2 Heme)', 'CHEBI:15379', 'Reversibly coordinated molecular O2 at α2 ferrous iron center.'],
      PDB2DN1_Bound_O2_Beta1: ['Bound Dioxygen Ligand O2 (β1 Heme)', 'CHEBI:15379', 'Reversibly coordinated molecular O2 stabilized by distal His63 in β1 pocket.'],
      PDB2DN1_Bound_O2_Beta2: ['Bound Dioxygen Ligand O2 (β2 Heme)', 'CHEBI:15379', 'Reversibly coordinated molecular O2 at β2 ferrous iron center.'],
    };

    for (const [nodeName, meta] of Object.entries(molSubunitLabels)) {
      const nStat = molStats.nodeStats.get(nodeName);
      if (!nStat) continue;
      structuresMap.set(nodeName, {
        id: nodeName,
        ontologyId: meta[1],
        commonName: meta[0],
        scientificName: complexCurated.scientificName,
        synonyms: ['Oxyhemoglobin 2DN1', nodeName],
        system: 'molecular',
        region: 'Molecular & Atomic',
        laterality: 'not-applicable',
        scaleCategory: 'molecular',
        parentIds: [],
        childIds: [],
        relatedIds: [],
        meshIds: [
          {
            bundleId: 'molecular-hemoglobin-2dn1',
            nodeName,
            sex: 'molecular',
            boundsMin: nStat.boundsMin,
            boundsMax: nStat.boundsMax,
            triangleCount: nStat.triangleCount,
          },
        ],
        anatomicalLocation: complexCurated.anatomicalLocation,
        functionSummary: meta[2],
        tissueComposition: complexCurated.tissueComposition,
        physiologicalRole: complexCurated.physiologicalRole,
        clinicalRelevance: complexCurated.clinicalRelevance,
        scientificReferences: [
          {
            source: 'RCSB Protein Data Bank (1.25 Å X-Ray Diffraction)',
            identifier: 'PDB:2DN1',
            title: 'Park et al. (2006) J. Mol. Biol. 360:690-701',
            url: 'https://doi.org/10.1016/j.jmb.2006.05.036',
          },
          {
            source: 'Human Protein Atlas — HBA1 / HBB',
            identifier: meta[1],
            url: 'https://www.proteinatlas.org/search/HBB',
          },
        ],
        provenance: {
          dataset: 'RCSB Protein Data Bank (2DN1)',
          sourceUrl: 'https://files.rcsb.org/download/2DN1.cif',
          version: '2DN1 (1.25 Å)',
          license: 'CC0-1.0',
          attribution: PDB_ATTRIBUTION,
          modifications:
            'Generated 3D C-alpha backbone spline tubes and CPK heme/O2 atomic spheres from experimental mmCIF coordinates in headless Blender 5.3.1 (1 unit = 1 nm) + EXT_meshopt_compression.',
          originalMeshIds: [nodeName],
        },
        reviewStatus: 'curated-enriched',
      });
    }
  }

  // 4. Seed Ontology-Verified Tissue, Cell (CL), and Organelle (GO) Records (honestly marked with 0 3D meshes where missing!)
  const microOntologySeeds = [
    {
      id: 'UBERON_0001439',
      ontologyId: 'UBERON:0001439',
      commonName: 'Compact (Cortical) Bone Tissue',
      scientificName: 'Textus osseus compactus',
      system: 'tissues',
      scaleCategory: 'tissue',
      region: 'Systemic',
      structuralDescription: 'Dense outer osseous tissue composed of concentric Haversian osteons surrounding central neurovascular canals.',
      refUrl: 'http://purl.obolibrary.org/obo/UBERON_0001439',
    },
    {
      id: 'UBERON_0002483',
      ontologyId: 'UBERON:0002483',
      commonName: 'Trabecular (Cancellous) Bone Tissue',
      scientificName: 'Textus osseus spongiosus',
      system: 'tissues',
      scaleCategory: 'tissue',
      region: 'Systemic',
      structuralDescription: 'Porous lattice of osseous spicules/trabeculae aligned along principal mechanical stress trajectories and housing hematopoietic bone marrow.',
      refUrl: 'http://purl.obolibrary.org/obo/UBERON_0002483',
    },
    {
      id: 'UBERON_0002385',
      ontologyId: 'UBERON:0002385',
      commonName: 'Striated Muscle Tissue',
      scientificName: 'Textus muscularis striatus',
      system: 'tissues',
      scaleCategory: 'tissue',
      region: 'Systemic',
      structuralDescription: 'Contractile tissue exhibiting repeating actin-myosin sarcomeric A- and I-bands across skeletal and cardiac myofibers.',
      refUrl: 'http://purl.obolibrary.org/obo/UBERON_0002385',
    },
    {
      id: 'CL_0000746',
      ontologyId: 'CL:0000746',
      commonName: 'Cardiac Muscle Cell (Cardiomyocyte)',
      scientificName: 'Cardiomyocytus',
      system: 'cells',
      scaleCategory: 'cellular',
      region: 'Cellular & Organellar',
      structuralDescription: 'Branched, mononucleated or binucleated striated muscle cell coupled electrically and mechanically via intercalated discs (connexin-43 gap junctions and desmosomes).',
      refUrl: 'http://purl.obolibrary.org/obo/CL_0000746',
    },
    {
      id: 'CL_0000232',
      ontologyId: 'CL:0000232',
      commonName: 'Erythrocyte (Red Blood Cell)',
      scientificName: 'Erythrocytus',
      system: 'cells',
      scaleCategory: 'cellular',
      region: 'Cellular & Organellar',
      structuralDescription: 'Anucleate biconcave discoid cell (~7.5–7.8 µm diameter) packed with ~270 million hemoglobin tetramers for O2 and CO2 transport.',
      refUrl: 'http://purl.obolibrary.org/obo/CL_0000232',
    },
    {
      id: 'CL_0000540',
      ontologyId: 'CL:0000540',
      commonName: 'Neuron',
      scientificName: 'Neuron',
      system: 'cells',
      scaleCategory: 'cellular',
      region: 'Cellular & Organellar',
      structuralDescription: 'Electrically excitable cell featuring receptive dendrites, soma, and action-potential-conducting axon terminating at chemical/electrical synapses.',
      refUrl: 'http://purl.obolibrary.org/obo/CL_0000540',
    },
    {
      id: 'CL_0002062',
      ontologyId: 'CL:0002062',
      commonName: 'Type I Pneumocyte (Alveolar Epithelial Cell)',
      scientificName: 'Pneumocytus typi I',
      system: 'cells',
      scaleCategory: 'cellular',
      region: 'Cellular & Organellar',
      structuralDescription: 'Squamous alveolar lining cell (~0.1–0.2 µm cytoplasmic thickness) covering ~95% of alveolar gas-exchange surface area.',
      refUrl: 'http://purl.obolibrary.org/obo/CL_0002062',
    },
    {
      id: 'GO_0005739',
      ontologyId: 'GO:0005739',
      commonName: 'Mitochondrion',
      scientificName: 'Mitochondrion',
      system: 'organelles',
      scaleCategory: 'organelle',
      region: 'Cellular & Organellar',
      structuralDescription: 'Double-membrane bioenergetic organelle housing cristae-embedded electron transport complexes (I–IV) and rotary F1Fo-ATP synthase.',
      refUrl: 'http://purl.obolibrary.org/obo/GO_0005739',
    },
    {
      id: 'GO_0005634',
      ontologyId: 'GO:0005634',
      commonName: 'Cell Nucleus',
      scientificName: 'Nucleus cellularis',
      system: 'organelles',
      scaleCategory: 'organelle',
      region: 'Cellular & Organellar',
      structuralDescription: 'Nuclear-envelope-bounded organelle perforated by nuclear pore complexes and organizing chromosomal chromatin and nucleolar rRNA transcription.',
      refUrl: 'http://purl.obolibrary.org/obo/GO_0005634',
    },
    {
      id: 'GO_0030017',
      ontologyId: 'GO:0030017',
      commonName: 'Sarcomere',
      scientificName: 'Sarcomerum',
      system: 'organelles',
      scaleCategory: 'organelle',
      region: 'Cellular & Organellar',
      structuralDescription: 'Fundamental ~2.2 µm Z-disc-to-Z-disc contractile myofibrillar unit driving ATP-dependent myosin II cross-bridge cycling along F-actin.',
      refUrl: 'http://purl.obolibrary.org/obo/GO_0030017',
    },
  ];

  for (const seed of microOntologySeeds) {
    structuresMap.set(seed.id, {
      id: seed.id,
      ontologyId: seed.ontologyId,
      commonName: seed.commonName,
      scientificName: seed.scientificName,
      synonyms: [],
      system: seed.system,
      region: seed.region,
      laterality: 'not-applicable',
      scaleCategory: seed.scaleCategory,
      parentIds: [],
      childIds: [],
      relatedIds: seed.id === 'CL_0000232' ? ['PDB2DN1_HBA1_Alpha1_Subunit'] : [],
      meshIds: [],
      structuralDescription: seed.structuralDescription,
      scientificReferences: [
        {
          source: 'EMBL-EBI Ontology Lookup Service (OLS4)',
          identifier: seed.ontologyId,
          url: seed.refUrl,
        },
      ],
      reviewStatus: 'ontology-verified',
    });
  }

  // 5. Compile Machine-Readable 17-Domain Coverage Matrix (`anatomy-coverage.json`)
  const DOMAIN_META = [
    {
      id: 'skeletal',
      name: 'Skeletal System',
      sex: 'male-and-female',
      internal: false,
      highlights: [
        '268 male & 270 female individually selectable FMA bones, costal cartilages, intervertebral discs, and teeth',
        'Includes cranial bones, axial vertebrae, ribcage, appendicular long bones, carpals, metacarpals, tarsals, and phalanges',
      ],
      gaps: [
        '6 bilateral middle-ear auditory ossicles (malleus, incus, stapes — FMA52751..FMA52756) absent in BodyParts3D 4.0',
        'Male coccyx absent in male BodyParts3D source (present in female reference skeleton)',
        'Internal trabecular/medullary marrow cross-section meshes not yet modeled per bone (planned for stencil dissection & HRA pelvis expansion)',
      ],
      sources: ['BodyParts3D 4.0 (CC BY 4.0)', 'HuBMAP HRA United Female v1.10 / Visible Human Female CT (CC BY 4.0)'],
    },
    {
      id: 'muscular',
      name: 'Muscular System',
      sex: 'male-only',
      internal: false,
      highlights: [
        '360+ individually selectable skeletal muscles, muscle heads, and tendons with FMA identifiers',
        'Covers head/facial expression, mastication, neck, rotator cuff, trunk, diaphragm, pelvic floor, and upper/lower extremities',
      ],
      gaps: [
        'Female reference musculature not yet available as unmerged individual FMA meshes',
        'Fascial retinacula, synovial tendon sheaths, and microscopic fascicle/sarcomere 3D meshes pending subsequent phases',
      ],
      sources: ['BodyParts3D 4.0 (CC BY 4.0)'],
    },
    {
      id: 'nervous',
      name: 'Nervous System',
      sex: 'male-only',
      internal: true,
      highlights: [
        '89 full-body CNS structures (gyri, sulci, brainstem, cerebellum, ventricles, basal nuclei) + 108-region Allen Human Brain 3D Deep Organ sub-atlas (hra-brain-male)',
      ],
      gaps: [
        'Distal peripheral limb nerve plexuses (brachial, lumbosacral cutaneous branches) and autonomic sympathetic chain ganglia incomplete in BodyParts3D',
        'Female brain HRA v1.4 available upstream for future comparative import',
      ],
      sources: ['BodyParts3D 4.0 (CC BY 4.0)', 'HuBMAP HRA Brain Male v1.4 / Allen Human Brain Atlas (CC BY 4.0)'],
    },
    {
      id: 'cardiovascular',
      name: 'Cardiovascular System',
      sex: 'male-only',
      internal: true,
      highlights: [
        'Macro heart + 500+ systemic/pulmonary arterial branches + 300+ systemic/pulmonary/portal venous tributaries',
        'Dedicated Deep Heart Studio (hra-heart-male v1.3) with all 4 chambers, interventricular septum, Mitral, Tricuspid, Aortic & Pulmonary valves, and 5 papillary muscles',
      ],
      gaps: [
        'Fine chordae tendineae filaments, SA/AV nodal conduction bundle geometry, and microcirculatory capillary beds pending physiological shader/mesh phase',
        'Female Heart HRA v1.3 available upstream for future sex-comparative import',
      ],
      sources: ['BodyParts3D 4.0 (CC BY 4.0)', 'HuBMAP HRA Heart Male v1.3 (CC BY 4.0)'],
    },
    {
      id: 'respiratory',
      name: 'Respiratory System',
      sex: 'male-only',
      internal: true,
      highlights: [
        '42 full-body upper/lower airway & lobar structures (nasal cartilages, larynx, trachea, main/lobar bronchi, lungs)',
        'Deep Lung Studio (hra-lung-male v1.4) with 65+ individual bronchopulmonary segments, hilum, and bronchial tree divisions',
      ],
      gaps: [
        'Microscopic terminal bronchiole and 200 µm alveolar-capillary gas-exchange sac 3D geometry not yet authored (scheduled for Microscopic World phase)',
      ],
      sources: ['BodyParts3D 4.0 (CC BY 4.0)', 'HuBMAP HRA Lung Male v1.4 (CC BY 4.0)'],
    },
    {
      id: 'digestive',
      name: 'Digestive System',
      sex: 'male-only',
      internal: false,
      highlights: [
        '54 alimentary & hepatobiliary structures: tongue, salivary glands, pharynx, esophagus, stomach, duodenum, jejunum/ileum, colon segments, liver segments, gallbladder, biliary ducts, and pancreas',
      ],
      gaps: [
        'Internal mucosal folds (gastric rugae, plicae circulares, intestinal villi) and microscopic hepatic lobule 3D portal-triad meshes not yet authored',
      ],
      sources: ['BodyParts3D 4.0 (CC BY 4.0)'],
    },
    {
      id: 'urinary',
      name: 'Urinary System',
      sex: 'male-only',
      internal: true,
      highlights: [
        'Full-body kidneys, ureters, urinary bladder, and urethra',
        'Deep Left Kidney Studio (hra-kidney-left-male v1.3) with 25+ internal structures: fibrous capsule, outer cortex, renal columns, medulla, individual renal papillae, minor/major calyces, and hilum',
      ],
      gaps: [
        'Microscopic nephron (glomerular capillary tuft, Bowman capsule, Loop of Henle, vasa recta) 3D geometry not yet authored',
      ],
      sources: ['BodyParts3D 4.0 (CC BY 4.0)', 'HuBMAP HRA Left Kidney Male v1.3 (CC BY 4.0)'],
    },
    {
      id: 'endocrine',
      name: 'Endocrine System',
      sex: 'male-only',
      internal: false,
      highlights: [
        'Thyroid gland, left and right adrenal (suprarenal) glands, plus cross-indexed pituitary gland (hypophysis), pineal body, pancreas, and gonads',
      ],
      gaps: [
        'Four parathyroid glands (~3–5 mm posterior thyroid bodies) and internal adrenal cortex/medulla zone meshes missing',
      ],
      sources: ['BodyParts3D 4.0 (CC BY 4.0)'],
    },
    {
      id: 'lymphatic',
      name: 'Lymphatic System',
      sex: 'male-only',
      internal: true,
      highlights: [
        'Primary/secondary lymphoid organs in full-body frame (Spleen and Thymus lobes) cross-linked to Deep Lymph Node Studio',
      ],
      gaps: [
        'Systemic lymphatic collecting trunks (thoracic duct, cisterna chyli, right lymphatic duct) and regional lymph node chains absent from BodyParts3D macro mesh set',
      ],
      sources: ['BodyParts3D 4.0 (CC BY 4.0)', 'HuBMAP HRA / NIH Lymph Node v1.4 (CC BY 4.0)'],
    },
    {
      id: 'immune',
      name: 'Immune System',
      sex: 'male-only',
      internal: true,
      highlights: [
        'Deep Lymph Node Immune Micro-Architecture Studio (hra-lymph-node-male v1.4): B-cell lymphoid follicles, T-cell paracortex domain, medulla, capsule, and afferent/efferent lymphatics',
      ],
      gaps: [
        'Red bone marrow hematopoietic niche 3D micro-environment, Peyer patches, and palatine tonsil internal crypt meshes not yet imported',
      ],
      sources: ['HuBMAP HRA / NIH Lymph Node v1.4 (CC BY 4.0)', 'BodyParts3D 4.0 Spleen & Thymus (CC BY 4.0)'],
    },
    {
      id: 'integumentary',
      name: 'Integumentary System',
      sex: 'male-only',
      internal: false,
      highlights: [
        'Full-body outer skin envelope and cranial hair reference meshes supporting variable opacity / X-ray ghosting',
      ],
      gaps: [
        '3D stratified histological skin block (epidermis layers, dermal papillae, eccrine/apocrine sweat glands, pilosebaceous units, Meissner/Pacinian corpuscles) not yet authored',
      ],
      sources: ['BodyParts3D 4.0 (CC BY 4.0)'],
    },
    {
      id: 'reproductive',
      name: 'Reproductive System',
      sex: 'male-and-female',
      internal: true,
      highlights: [
        '12 male reproductive structures in full-body frame (testes, epididymides, ductus deferens, seminal vesicles, prostate, bulbourethral glands)',
        'Deep Female Uterus & Cervix Studio (hra-uterus-female v1.2) with 9 internal zones: fundus, body, anterior/posterior wall, lower segment, cervix, internal & external os',
      ],
      gaps: [
        'Full-body female pelvis-integrated reproductive placement (combining uterus, ovaries, fallopian tubes, and mammary glands inside a complete female body shell) scheduled for dedicated female body assembly phase',
      ],
      sources: ['BodyParts3D 4.0 (CC BY 4.0)', 'HuBMAP HRA Uterus Female v1.2 (CC BY 4.0)'],
    },
    {
      id: 'sensory',
      name: 'Special Sensory Organs',
      sex: 'male-only',
      internal: true,
      highlights: [
        '29 full-body visual & external auditory structures (eyeballs, lenses, extraocular apparatus, external ear)',
        'Deep Left Eye Studio (hra-eye-left-male v1.3) with 22+ internal structures: cornea, iris, retina, macula lutea, fovea centralis, optic disc, vitreous humor, trabecular meshwork, conjunctiva',
      ],
      gaps: [
        'Inner-ear bony/membranous labyrinth (cochlea, organ of Corti, semicircular canals), gustatory taste bud micro-mesh, and olfactory bulb-epithelium cribriform plate fibers missing',
      ],
      sources: ['BodyParts3D 4.0 (CC BY 4.0)', 'HuBMAP HRA Left Eye Male v1.3 (CC BY 4.0)'],
    },
    {
      id: 'tissues',
      name: 'Tissues',
      sex: 'sex-neutral',
      internal: false,
      highlights: [
        'Ontology-verified UBERON tissue records seeded (compact cortical bone, trabecular cancellous bone, striated muscle)',
      ],
      gaps: [
        '0 standalone 3D histological tissue-block GLBs in Mission 01 (four canonical tissue micro-blocks — epithelium, connective, muscle, nervous — scheduled for Microscopic World phase)',
      ],
      sources: ['EMBL-EBI OLS4 UBERON (CC BY 3.0)'],
    },
    {
      id: 'cells',
      name: 'Cells',
      sex: 'sex-neutral',
      internal: false,
      highlights: [
        'Ontology-verified Cell Ontology (CL) records seeded (cardiomyocyte CL:0000746, erythrocyte CL:0000232, neuron CL:0000540, type I pneumocyte CL:0002062)',
      ],
      gaps: [
        '0 3D cellular GLB meshes in Mission 01 (instanced biconcave erythrocytes, cardiomyocytes, and synaptic neurons scheduled for Microscopic World phase)',
      ],
      sources: ['EMBL-EBI OLS4 Cell Ontology CL (CC BY 4.0)'],
    },
    {
      id: 'organelles',
      name: 'Organelles',
      sex: 'sex-neutral',
      internal: false,
      highlights: [
        'Ontology-verified Gene Ontology Cellular Component (GO) records seeded (mitochondrion GO:0005739, cell nucleus GO:0005634, sarcomere GO:0030017)',
      ],
      gaps: [
        '0 3D organelle GLB meshes in Mission 01 (cryo-ET / OpenOrganelle cristae, nuclear pore, ER, and Golgi meshes scheduled for Microscopic World phase)',
      ],
      sources: ['EMBL-EBI OLS4 Gene Ontology GO (CC BY 4.0)'],
    },
    {
      id: 'molecular',
      name: 'Molecular Structures',
      sex: 'sex-neutral',
      internal: true,
      highlights: [
        'Real experimental 1.25 Å Human Oxyhemoglobin heterotetramer (RCSB PDB: 2DN1) synthesized via headless Blender 5.3.1 into 12 individually selectable subunits (α1, α2, β1, β2 globin chains + 4 Heme b rings + 4 bound O2 ligands)',
      ],
      gaps: [
        'Additional macromolecular complexes (B-DNA 1BNA, F1Fo-ATP Synthase, Voltage-Gated Nav Channel, Actin-Myosin rigor complex, Phospholipid bilayer) pending subsequent phases',
      ],
      sources: ['RCSB Protein Data Bank 2DN1 (CC0 1.0)', 'Human Protein Atlas / UniProt P69905 & P68871'],
    },
  ];

  const structuresArray = Array.from(structuresMap.values());
  const coverageDomains = DOMAIN_META.map((dm) => {
    const sysStructs = structuresArray.filter(
      (s) => s.system === dm.id || (s.secondarySystems && s.secondarySystems.includes(dm.id)),
    );
    const mappedStructs = sysStructs.filter((s) => s.meshIds.length > 0);
    const sysBundles = bundleManifestEntries.filter((b) => b.system === dm.id);
    const totalPrims = sysBundles.reduce((acc, b) => acc + b.meshCount, 0);
    const totalTris = sysBundles.reduce((acc, b) => acc + b.triangleCount, 0);
    const totalBytes = sysBundles.reduce((acc, b) => acc + b.byteSize, 0);

    let tier = 'ontology-only-missing-3d';
    if (mappedStructs.length > 0) {
      if (dm.internal || mappedStructs.length >= 40) tier = dm.internal ? 'partial-3d-with-deep-organ' : 'comprehensive-3d';
      else tier = 'foundational-3d';
      if (dm.id === 'skeletal' || dm.id === 'muscular' || dm.id === 'digestive') tier = 'comprehensive-3d';
    }

    return {
      systemId: dm.id,
      displayName: dm.name,
      coverageTier: tier,
      databaseStructureCount: sysStructs.length,
      mapped3DStructureCount: mappedStructs.length,
      totalMeshPrimitives: totalPrims,
      totalTriangles: totalTris,
      compressedBytes: totalBytes,
      sexRepresentation: mappedStructs.length === 0 ? 'none' : dm.sex,
      internalOrganDepthAvailable: dm.internal,
      bundleIds: sysBundles.map((b) => b.bundleId),
      verifiedHighlights: dm.highlights,
      missingAssetsAndGaps: dm.gaps,
      primarySources: dm.sources,
    };
  });

  fs.mkdirSync(OUT_DATA_DIR, { recursive: true });

  const nowIso = new Date().toISOString();
  const manifestJson = {
    schemaVersion: '1.0.0',
    generatedAt: nowIso,
    totalBundles: bundleManifestEntries.length,
    totalCompressedBytes: bundleManifestEntries.reduce((a, b) => a + b.byteSize, 0),
    totalMeshes: bundleManifestEntries.reduce((a, b) => a + b.meshCount, 0),
    totalTriangles: bundleManifestEntries.reduce((a, b) => a + b.triangleCount, 0),
    bundles: bundleManifestEntries,
  };

  const databaseJson = {
    schemaVersion: '1.0.0',
    generatedAt: nowIso,
    structureCount: structuresArray.length,
    groups: allGroups,
    structures: structuresArray,
  };

  const coverageJson = {
    schemaVersion: '1.0.0',
    generatedAt: nowIso,
    totalStructuresInDatabase: structuresArray.length,
    totalStructuresWith3DGeometry: structuresArray.filter((s) => s.meshIds.length > 0).length,
    domains: coverageDomains,
  };

  fs.writeFileSync(path.join(OUT_DATA_DIR, 'asset-manifest.json'), JSON.stringify(manifestJson, null, 2));
  fs.writeFileSync(path.join(OUT_DATA_DIR, 'anatomy-database.json'), JSON.stringify(databaseJson));
  fs.writeFileSync(path.join(OUT_DATA_DIR, 'anatomy-coverage.json'), JSON.stringify(coverageJson, null, 2));

  console.log('=== PIPELINE COMPLETE ===');
  console.log(`Total Bundles: ${manifestJson.totalBundles}`);
  console.log(`Total Compressed GLB Size: ${(manifestJson.totalCompressedBytes / 1024 / 1024).toFixed(2)} MB`);
  console.log(`Total 3D Mesh Primitives: ${manifestJson.totalMeshes}`);
  console.log(`Total Triangles: ${manifestJson.totalTriangles.toLocaleString()}`);
  console.log(`Total Database Structures: ${databaseJson.structureCount}`);
  console.log(`Structures With 3D Geometry: ${coverageJson.totalStructuresWith3DGeometry}`);
}

main().catch((err) => {
  console.error('PIPELINE FAILED:', err);
  process.exit(1);
});
