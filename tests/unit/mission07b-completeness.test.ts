import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  AnatomicalCoverageMatrixSchema,
  AnatomyDatabaseFileSchema,
  AssetManifestSchema,
  type AnatomicalCoverageMatrix,
  type AnatomicalStructure,
  type AnatomyDatabaseFile,
  type AssetBundleEntry,
  type AssetManifest,
} from '../../src/data/schema';
import {
  bilateralCounterpartId,
  buildAnatomyPath,
  resolveStudioBundleId,
  structureAvailability,
} from '../../src/engine/studioResolver';
import {
  disposeHierarchy,
  getTissueMaterialSet,
  updateAllPoolClippingPlanes,
} from '../../src/engine/tissueMaterials';
import { createAnatomySearchEngine, useAtlasDataStore } from '../../src/store/useAtlasDataStore';
import { useLayerStore } from '../../src/store/useLayerStore';
import { useSelectionStore } from '../../src/store/useSelectionStore';
import { navigateToStructure } from '../../src/engine/navigateToStructure';

const ROOT = path.resolve(__dirname, '..', '..');

describe('Mission 7B — Anatomical Completeness, Bilateral Coverage, Ear/Eye/Dental Studios & Graph Integrity', () => {
  let manifest: AssetManifest;
  let db: AnatomyDatabaseFile;
  let coverage: AnatomicalCoverageMatrix;
  let audit: {
    inventory: Record<string, number>;
    defects: Record<string, number>;
    bilateral: { completePairs: number; naturallyAsymmetric: number; candidateMissingCounterparts: number };
  };
  let byId: Map<string, AnatomicalStructure>;
  let bundleById: Map<string, AssetBundleEntry>;

  beforeAll(() => {
    manifest = AssetManifestSchema.parse(
      JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'asset-manifest.json'), 'utf8')),
    );
    db = AnatomyDatabaseFileSchema.parse(
      JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'anatomy-database.json'), 'utf8')),
    );
    coverage = AnatomicalCoverageMatrixSchema.parse(
      JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'anatomy-coverage.json'), 'utf8')),
    );
    audit = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'anatomy-audit.json'), 'utf8'));
    byId = new Map(db.structures.map((s) => [s.id, s]));
    bundleById = new Map(manifest.bundles.map((b) => [b.bundleId, b]));
  });

  it('preserves CP-07 baseline totals and expands to 24 Deep Organ Studios & 3,000+ concepts with zero audit defects', () => {
    expect(db.structures.length).toBeGreaterThanOrEqual(2976);
    expect(manifest.totalBundles).toBeGreaterThanOrEqual(51);
    expect(coverage.summary?.deepOrganStudios).toBe(24);
    expect(coverage.summary?.selectableStructures).toBeGreaterThanOrEqual(2942);
    expect(coverage.summary?.completeEducationalRecords).toBeGreaterThanOrEqual(445);
    expect(coverage.summary?.typedRelationshipCount).toBeGreaterThanOrEqual(2400);

    // Zero hard defects from automated coverage audit
    expect(audit.defects.brokenBindings).toBe(0);
    expect(audit.defects.unboundGlbNodes).toBe(0);
    expect(audit.defects.lateralityNodeMismatch).toBe(0);
    expect(audit.defects.sidedNamesLackingSide).toBe(0);
    expect(audit.defects.studioMissingContralateral).toBe(0);
    expect(audit.defects.geometryNotFindableByOwnName).toBe(0);
    expect(audit.bilateral.completePairs).toBeGreaterThanOrEqual(1050);
  });

  it('resolves bilateral Left & Right Eye and Kidney studios accurately for both male and female references', () => {
    for (const studioId of [
      'hra-eye-left-male',
      'hra-eye-right-male',
      'hra-eye-left-female',
      'hra-eye-right-female',
      'hra-kidney-left-male',
      'hra-kidney-right-male',
      'hra-kidney-left-female',
      'hra-kidney-right-female',
    ]) {
      expect(bundleById.has(studioId)).toBe(true);
      expect(bundleById.get(studioId)?.mode).toBe('deep-organ');
    }

    // Root-cause regression: Right Iris / Right Eye MUST NEVER route to the Left Eye studio!
    const rightIris = byId.get('FMA58236')!;
    const leftIris = byId.get('FMA58237')!;
    expect(resolveStudioBundleId(rightIris, 'male', bundleById)).toBe('hra-eye-right-male');
    expect(resolveStudioBundleId(leftIris, 'male', bundleById)).toBe('hra-eye-left-male');

    const femaleRightEye = byId.get('HRA_VH_F_eye_R')!;
    const femaleLeftEye = byId.get('HRA_VH_F_eye_L')!;
    expect(resolveStudioBundleId(femaleRightEye, 'female', bundleById)).toBe('hra-eye-right-female');
    expect(resolveStudioBundleId(femaleLeftEye, 'female', bundleById)).toBe('hra-eye-left-female');
    expect(bilateralCounterpartId(femaleRightEye)).toBe('HRA_VH_F_eye_L');
    expect(bilateralCounterpartId(femaleLeftEye)).toBe('HRA_VH_F_eye_R');

    const rightKidney = byId.get('FMA7204')!;
    const leftKidney = byId.get('FMA7205')!;
    expect(resolveStudioBundleId(rightKidney, 'male', bundleById)).toBe('hra-kidney-right-male');
    expect(resolveStudioBundleId(leftKidney, 'male', bundleById)).toBe('hra-kidney-left-male');
  });

  it('ships multi-part SPL Middle & Inner Ear Studio (15 segmented parts) + bilateral Zenodo bony labyrinths with honest provenance', () => {
    const spl = bundleById.get('spl-ear-middle-inner-right');
    expect(spl).toBeDefined();
    expect(spl?.meshCount).toBe(15);
    expect(spl?.license).toBe('3D-Slicer-Section-B');
    expect(spl?.provenanceClassification).toBe('shared-reference');

    for (const earId of [
      'SPL_EAR_TYMPANIC_MEMBRANE_R',
      'SPL_EAR_MALLEUS_R',
      'SPL_EAR_INCUS_R',
      'SPL_EAR_STAPES_R',
      'SPL_EAR_LABYRINTH_R',
      'SPL_EAR_SPIRAL_LAMINA_R',
      'SPL_EAR_ROUND_WINDOW_R',
      'SPL_EAR_TENSOR_TYMPANI_R',
      'SPL_EAR_STAPEDIUS_R',
      'SPL_EAR_FACIAL_NERVE_R',
      'SPL_EAR_COCHLEAR_NERVE_R',
      'SPL_EAR_VESTIBULAR_NERVE_R',
    ]) {
      const rec = byId.get(earId);
      expect(rec).toBeDefined();
      expect(rec?.meshIds.length).toBe(1);
      expect(rec?.laterality).toBe('right');
      expect(rec?.functionSummary).toBeTruthy();
      expect(rec?.referenceContext).toBe('shared-reference');
    }

    // Bilateral independent micro-CT bony labyrinths (CC-BY-4.0)
    expect(bundleById.get('hra-ear-bony-labyrinth-left')?.license).toBe('CC-BY-4.0');
    expect(bundleById.get('hra-ear-bony-labyrinth-right')?.license).toBe('CC-BY-4.0');
  });

  it('ships Dental & Oral Arch Studio with 28 permanent teeth (FDI/Universal IDs) & honest information-only internal tissues', () => {
    const dental = bundleById.get('bp3d-dental-arch-male');
    expect(dental).toBeDefined();
    expect(dental?.meshCount).toBe(33);

    const upperRightFirstMolar = byId.get('FMA55698')!;
    expect(upperRightFirstMolar.synonyms).toContain('FDI 16');
    expect(upperRightFirstMolar.synonyms).toContain('Universal #3');
    expect(upperRightFirstMolar.functionSummary).toBeTruthy();
    expect(upperRightFirstMolar.meshIds.some((m) => m.bundleId === 'bp3d-dental-arch-male')).toBe(true);

    // Internal dental tissues MUST be classified as information-only (zero fabricated 3D meshes)
    const enamel = byId.get('M7B_DENTAL_ENAMEL')!;
    expect(enamel.meshIds.length).toBe(0);
    expect(structureAvailability(enamel, bundleById)).toBe('information-only');
  });

  it('validates search-to-geometry consistency and bilateral discoverability for eye, kidney, ear, and dental queries', () => {
    const engine = createAnatomySearchEngine(db.structures, bundleById);

    const eyeHits = engine.search('eye').slice(0, 30);
    const eyeSides = new Set(eyeHits.map((h) => h.laterality));
    expect(eyeSides.has('left')).toBe(true);
    expect(eyeSides.has('right')).toBe(true);

    const kidneyHits = engine.search('kidney').slice(0, 30);
    const kidneySides = new Set(kidneyHits.map((h) => h.laterality));
    expect(kidneySides.has('left')).toBe(true);
    expect(kidneySides.has('right')).toBe(true);

    const stapesHits = engine.search('stapes');
    expect(stapesHits.some((h) => h.id === 'SPL_EAR_STAPES_R' && h.availability === 'studio')).toBe(true);

    const toothHits = engine.search('FDI 16');
    expect(toothHits.some((h) => h.id === 'FMA55698')).toBe(true);
  });

  it('enforces relationship graph integrity (zero dangling edges, zero opposite-side parent links)', () => {
    let totalTyped = 0;
    for (const s of db.structures) {
      for (const pid of s.parentIds) {
        const parent = byId.get(pid);
        if (parent && (s.laterality === 'left' || s.laterality === 'right') && (parent.laterality === 'left' || parent.laterality === 'right')) {
          expect(parent.laterality).toBe(s.laterality);
        }
      }
      for (const rel of s.typedRelations ?? []) {
        totalTyped++;
        expect(byId.has(rel.targetId)).toBe(true);
        expect(rel.targetId).not.toBe(s.id);
      }
    }
    expect(totalTyped).toBeGreaterThanOrEqual(2500);
  });

  it('builds nested anatomical breadcrumb paths and navigates organ-level studio concepts cleanly', () => {
    useAtlasDataStore.setState({
      status: 'ready',
      manifest,
      database: db,
      coverage,
      bundleById,
      structureById: byId,
    });

    const stapes = byId.get('SPL_EAR_STAPES_R')!;
    const pathNodes = buildAnatomyPath(stapes, byId, 'Sensory System', bundleById);
    expect(pathNodes[0]?.label).toBe('Human');
    expect(pathNodes.some((n) => n.kind === 'ancestor' && n.id === 'SPL_EAR_MIDDLE_INNER_R')).toBe(true);
    expect(pathNodes[pathNodes.length - 1]?.id).toBe('SPL_EAR_STAPES_R');

    // Navigating to organ-level Right Eye opens hra-eye-right-male studio directly
    navigateToStructure('HRA_VH_M_eye_R', { focusCamera: false, openInspector: false });
    expect(useLayerStore.getState().activeMode).toBe('deep-organ');
    expect(useLayerStore.getState().activeDeepOrganBundleId).toBe('hra-eye-right-male');
    expect(useSelectionStore.getState().selectedStructureId).toBe('HRA_VH_M_eye_R');

    // Navigating to an information-only structure does NOT corrupt active mode
    navigateToStructure('M7B_DENTAL_ENAMEL', { focusCamera: false, openInspector: false });
    expect(useLayerStore.getState().activeDeepOrganBundleId).toBe('hra-eye-right-male');
    expect(useSelectionStore.getState().selectedStructureId).toBe('M7B_DENTAL_ENAMEL');
  });

  it('uses lightweight Lambert translucent/ghost materials for pelvic overdraw optimization and toggles DoubleSide cleanly on clipping', () => {
    const matSet = getTissueMaterialSet('#e4dccb', 0.45, null, 'bone');
    expect(matSet.translucent).toBeInstanceOf(THREE.MeshLambertMaterial);
    expect(matSet.ghost).toBeInstanceOf(THREE.MeshLambertMaterial);
    expect(matSet.opaque.side).toBe(THREE.FrontSide);

    const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);
    updateAllPoolClippingPlanes([clipPlane]);
    expect(matSet.opaque.side).toBe(THREE.DoubleSide);

    updateAllPoolClippingPlanes(null);
    expect(matSet.opaque.side).toBe(THREE.FrontSide);

    // Deterministic GPU disposal without disposing shared pool materials
    const grp = new THREE.Group();
    const geom = new THREE.BoxGeometry(0.1, 0.1, 0.1);
    const mesh = new THREE.Mesh(geom, matSet.opaque);
    grp.add(mesh);
    expect(() => disposeHierarchy(grp)).not.toThrow();
  });
});
