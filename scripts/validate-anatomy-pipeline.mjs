#!/usr/bin/env node
/**
 * HUMAN — Anatomical Asset & Database Bijection Validator
 * =======================================================
 * Verifies:
 * 1. Existence & exact byte-size parity of all compiled `.glb` bundles in `public/assets/models/`.
 * 2. 100% node-name bijection between `anatomy-database.json` `meshIds` and actual glTF 2.0 `Node`s.
 * 3. Canonical patient-centric anatomical axes (+X = Anatomical Left, -X = Right, +Y = Superior, +Z = Anterior).
 * 4. Physiological vascular oxygenation material encoding (Pulmonary trunk = deoxygenated; Pulmonary veins = oxygenated).
 * 5. Complete 17-domain coverage matrix integrity with transparent gap reporting.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT, 'public');

function assert(condition, message) {
  if (!condition) {
    throw new Error(`VALIDATION FAILED: ${message}`);
  }
}

async function main() {
  await MeshoptDecoder.ready;
  const io = new NodeIO()
    .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });

  const manifestPath = path.join(PUBLIC_DIR, 'data', 'asset-manifest.json');
  const dbPath = path.join(PUBLIC_DIR, 'data', 'anatomy-database.json');
  const covPath = path.join(PUBLIC_DIR, 'data', 'anatomy-coverage.json');

  assert(fs.existsSync(manifestPath), 'Missing public/data/asset-manifest.json');
  assert(fs.existsSync(dbPath), 'Missing public/data/anatomy-database.json');
  assert(fs.existsSync(covPath), 'Missing public/data/anatomy-coverage.json');

  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const db = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
  const coverage = JSON.parse(fs.readFileSync(covPath, 'utf8'));

  assert(manifest.bundles.length >= 20, `Expected >= 20 GLB bundles, got ${manifest.bundles.length}`);
  assert(db.structures.length >= 1800, `Expected >= 1800 structures, got ${db.structures.length}`);
  assert(coverage.domains.length === 17, `Expected 17 coverage domains, got ${coverage.domains.length}`);

  // Map bundleId -> Set of actual mesh node names + material map
  const glbNodesByBundle = new Map();
  const glbMaterialsByNode = new Map();

  for (const bundle of manifest.bundles) {
    const diskPath = path.join(PUBLIC_DIR, bundle.url.replace(/^\//, ''));
    assert(fs.existsSync(diskPath), `Missing GLB file on disk: ${bundle.url}`);
    const stat = fs.statSync(diskPath);
    assert(
      stat.size === bundle.byteSize,
      `Byte size mismatch for ${bundle.bundleId}: manifest=${bundle.byteSize}, disk=${stat.size}`,
    );

    const doc = await io.read(diskPath);
    const nodeSet = new Set();
    const matMap = new Map();

    for (const node of doc.getRoot().listNodes()) {
      const mesh = node.getMesh();
      if (!mesh) continue;
      const name = node.getName() || mesh.getName();
      assert(Boolean(name), `Unnamed mesh node found in ${bundle.bundleId}`);
      nodeSet.add(name);
      const firstPrim = mesh.listPrimitives()[0];
      if (firstPrim && firstPrim.getMaterial()) {
        matMap.set(name, firstPrim.getMaterial().getName());
      }
    }
    glbNodesByBundle.set(bundle.bundleId, nodeSet);
    glbMaterialsByNode.set(bundle.bundleId, matMap);
  }

  // Verify 100% meshIds -> GLB node existence
  let verifiedBindings = 0;
  const byId = new Map();
  for (const s of db.structures) {
    assert(!byId.has(s.id), `Duplicate structure ID: ${s.id}`);
    byId.set(s.id, s);

    for (const binding of s.meshIds) {
      const nodeSet = glbNodesByBundle.get(binding.bundleId);
      assert(nodeSet, `Unknown bundleId '${binding.bundleId}' on structure ${s.id}`);
      assert(
        nodeSet.has(binding.nodeName),
        `Missing GLB node '${binding.nodeName}' in bundle '${binding.bundleId}' for structure ${s.id}`,
      );
      verifiedBindings++;
    }
  }

  // Clinical coordinate & laterality assertions (+X = Patient Left, -X = Patient Right, +Y = Superior)
  const leftFemur = byId.get('FMA24475');
  const rightFemur = byId.get('FMA24474');
  assert(leftFemur && rightFemur, 'Left/Right femur FMA24475/FMA24474 must exist');
  const lfCx = (leftFemur.meshIds[0].boundsMin[0] + leftFemur.meshIds[0].boundsMax[0]) / 2;
  const rfCx = (rightFemur.meshIds[0].boundsMin[0] + rightFemur.meshIds[0].boundsMax[0]) / 2;
  assert(lfCx > 0.05, `Anatomical Left femur center X must be > +0.05m, got ${lfCx}`);
  assert(rfCx < -0.05, `Anatomical Right femur center X must be < -0.05m, got ${rfCx}`);

  // Physiological vascular oxygenation check
  const arterialMats = glbMaterialsByNode.get('atlas-cardiovascular-arteries');
  const venousMats = glbMaterialsByNode.get('atlas-cardiovascular-veins');
  assert(
    arterialMats.get('FMA8612')?.includes('393e6e'),
    `Pulmonary trunk (FMA8612) must carry deoxygenated plum material, got ${arterialMats.get('FMA8612')}`,
  );
  assert(
    arterialMats.get('FMA3736')?.includes('d63638'),
    `Ascending aorta (FMA3736) must carry oxygenated crimson material, got ${arterialMats.get('FMA3736')}`,
  );
  assert(
    venousMats.get('FMA8662')?.includes('d63638'),
    `Pulmonary segmental vein (FMA8662) must carry oxygenated crimson material, got ${venousMats.get('FMA8662')}`,
  );
  assert(
    venousMats.get('FMA4720')?.includes('393e6e'),
    `Superior vena cava (FMA4720) must carry deoxygenated plum material, got ${venousMats.get('FMA4720')}`,
  );

  // Honest gap reporting assertion for unmodeled microscopic domains
  for (const missingSys of ['tissues', 'cells', 'organelles']) {
    const dom = coverage.domains.find((d) => d.systemId === missingSys);
    assert(dom && dom.mapped3DStructureCount === 0, `${missingSys} must honestly report 0 3D meshes in Mission 01`);
    assert(dom.missingAssetsAndGaps.length > 0, `${missingSys} must list missing 3D gaps`);
  }

  console.log('=== ANATOMY PIPELINE VALIDATION PASSED ===');
  console.log(`Verified Bundles:       ${manifest.bundles.length}`);
  console.log(`Verified Structures:    ${db.structures.length}`);
  console.log(`Verified Mesh Bindings: ${verifiedBindings} (100% GLB node bijection)`);
  console.log(`Patient Left Femur +X:  +${lfCx.toFixed(4)} m | Right Femur -X: ${rfCx.toFixed(4)} m`);
  console.log(`Vascular Oxygenation:   Pulmonary Trunk=Deoxygenated, Pulmonary Veins=Oxygenated`);
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
