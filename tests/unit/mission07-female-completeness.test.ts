import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { getVascularOxygenationBadge } from '../../src/components/ui/systemTheme';
import {
  AnatomicalCoverageMatrixSchema,
  AnatomyDatabaseFileSchema,
  AssetManifestSchema,
} from '../../src/data/schema';
import {
  ANATOMICAL_COMPARISON_TOPICS,
  findEquivalentStructureForSexMode,
} from '../../src/engine/referenceSwitching';
import { createAnatomySearchEngine } from '../../src/store/useAtlasDataStore';
import { useLayerStore } from '../../src/store/useLayerStore';

const ROOT = path.resolve(__dirname, '..', '..');
const DATA_DIR = path.join(ROOT, 'public', 'data');

describe('Mission 07: Female Reference Completeness, Deep Organ Studios & Knowledge Graph', () => {
  const manifest = AssetManifestSchema.parse(
    JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'asset-manifest.json'), 'utf8')),
  );
  const db = AnatomyDatabaseFileSchema.parse(
    JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'anatomy-database.json'), 'utf8')),
  );
  const coverage = AnatomicalCoverageMatrixSchema.parse(
    JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'anatomy-coverage.json'), 'utf8')),
  );
  const byId = new Map(db.structures.map((s) => [s.id, s]));

  it('ships comprehensive genuine female full-body bundles across all major HRA v1.10 systems', () => {
    const femaleFullBody = manifest.bundles.filter((b) => b.mode === 'full-body-female');
    const femaleIds = new Set(femaleFullBody.map((b) => b.bundleId));

    expect(femaleFullBody.length).toBeGreaterThanOrEqual(13);
    for (const required of [
      'atlas-skeletal-female',
      'atlas-cardiovascular-heart-female',
      'atlas-cardiovascular-vessels-female',
      'atlas-nervous-female',
      'atlas-respiratory-female',
      'atlas-digestive-female',
      'atlas-urinary-female',
      'atlas-lymphatic-immune-female',
      'atlas-reproductive-female',
      'atlas-mammary-female',
      'atlas-muscular-female',
      'atlas-sensory-female',
      'atlas-integumentary-female',
    ]) {
      expect(femaleIds.has(required)).toBe(true);
    }
  });

  it('strictly isolates pregnancy-context placenta/umbilical structures from the non-pregnant female full-body atlas', () => {
    const placentaBundle = manifest.bundles.find((b) => b.bundleId === 'hra-placenta-female');
    expect(placentaBundle).toBeDefined();
    expect(placentaBundle?.mode).toBe('deep-organ');
    expect(placentaBundle?.reproductiveContext).toBe('pregnancy-reference');

    const nonPregnantFemaleBundles = new Set(
      manifest.bundles.filter((b) => b.mode === 'full-body-female').map((b) => b.bundleId),
    );
    for (const s of db.structures) {
      const isGravid = /placenta|umbilical|amnion|chorionic|basal_plate/i.test(
        `${s.id} ${s.commonName}`,
      );
      if (isGravid) {
        expect(s.reproductiveContext).toBe('pregnancy-reference');
        for (const m of s.meshIds) {
          expect(nonPregnantFemaleBundles.has(m.bundleId)).toBe(false);
        }
      }
    }

    // Verify fetal placental oxygenation (umbilical artery = deoxygenated, umbilical vein = oxygenated)
    const umbArt = db.structures.find((s) => /umbilical_artery/i.test(s.id));
    const umbVein = db.structures.find((s) => /umbilical_vein/i.test(s.id));
    expect(umbArt).toBeDefined();
    expect(umbVein).toBeDefined();
    expect(getVascularOxygenationBadge(umbArt!)?.label).toContain('Deoxygenated');
    expect(getVascularOxygenationBadge(umbVein!)?.label).toContain('Oxygenated');
  });

  it('prevents duplicate mesh bindings and duplicate concept inflation across all 41 bundles', () => {
    const seenBindings = new Set<string>();
    const seenIds = new Set<string>();

    for (const s of db.structures) {
      expect(seenIds.has(s.id)).toBe(false);
      seenIds.add(s.id);
      for (const m of s.meshIds) {
        const key = `${m.bundleId}::${m.nodeName}`;
        expect(seenBindings.has(key)).toBe(false);
        seenBindings.add(key);
      }
    }

    // Shared female concept (e.g. mammary lobes) maps cleanly into both full-body and deep studio without inflating concepts
    const mammaryLobesL = byId.get('HRA_VH_F_mammary_lobes_L');
    expect(mammaryLobesL).toBeDefined();
    const bundleSet = new Set(mammaryLobesL!.meshIds.map((m) => m.bundleId));
    expect(bundleSet.has('atlas-mammary-female')).toBe(true);
    expect(bundleSet.has('hra-mammary-female')).toBe(true);

    // Patient-centric laterality on female bilateral mammary glands (+X Left, -X Right)
    const mammaryLobesR = byId.get('HRA_VH_F_mammary_lobes_R');
    expect(mammaryLobesR).toBeDefined();
    const lBind = mammaryLobesL!.meshIds.find((m) => m.bundleId === 'atlas-mammary-female')!;
    const rBind = mammaryLobesR!.meshIds.find((m) => m.bundleId === 'atlas-mammary-female')!;
    expect((lBind.boundsMin![0] + lBind.boundsMax![0]) * 0.5).toBeGreaterThan(0.02);
    expect((rBind.boundsMin![0] + rBind.boundsMax![0]) * 0.5).toBeLessThan(-0.02);
  });

  it('preserves all 7 CP-06 Deep Organ Studios and ships 6 new Female & Male studios (13 total)', () => {
    const deepIds = new Set(
      manifest.bundles.filter((b) => b.mode === 'deep-organ').map((b) => b.bundleId),
    );
    expect(deepIds.size).toBeGreaterThanOrEqual(13);
    for (const expected of [
      'hra-heart-male',
      'hra-brain-male',
      'hra-kidney-left-male',
      'hra-eye-left-male',
      'hra-lymph-node-male',
      'hra-lung-male',
      'hra-uterus-female',
      'hra-pelvis-reproductive-female',
      'hra-mammary-female',
      'hra-prostate-pelvis-male',
      'hra-liver-biliary-female',
      'hra-heart-female',
      'hra-placenta-female',
    ]) {
      expect(deepIds.has(expected)).toBe(true);
    }
  });

  it('enforces sex-aware male/female switching without mislabeling sex-specific organs', () => {
    const hipBone = byId.get('FMA16587'); // Left hip bone (exists in both male & female skeletons)
    const maleSwitch = findEquivalentStructureForSexMode(hipBone, 'full-body-female', db.structures);
    expect(maleSwitch.equivalent?.id).toBe('FMA16587');

    // Male prostate MUST NEVER resolve to a female structure
    const prostate = byId.get('HRA_VH_M_base_of_prostate');
    expect(prostate).toBeDefined();
    const badFemale = findEquivalentStructureForSexMode(prostate, 'full-body-female', db.structures);
    expect(badFemale.equivalent).toBeNull();
    expect(badFemale.reason.toLowerCase()).toContain('sex-specific');

    // Female cervix MUST NEVER resolve to a male structure
    const cervix = byId.get('HRA_VH_F_cervix');
    expect(cervix).toBeDefined();
    const badMale = findEquivalentStructureForSexMode(cervix, 'full-body-male', db.structures);
    expect(badMale.equivalent).toBeNull();

    // Comparison topics explicitly distinguish reference individuals from population variation
    expect(ANATOMICAL_COMPARISON_TOPICS.length).toBeGreaterThanOrEqual(5);
  });

  it('indexes female reproductive, mammary, male prostate, typed relations, and muscle biomechanics', () => {
    const engine = createAnatomySearchEngine(db.structures);
    expect(engine.search('mammary lobe').length).toBeGreaterThan(0);
    expect(engine.search('prostate').length).toBeGreaterThan(0);
    expect(engine.search('fallopian').length).toBeGreaterThan(0);
    expect(engine.search('uterosacral').length).toBeGreaterThan(0);

    // Typed anatomical relationships verified
    expect(coverage.summary?.typedRelationshipCount).toBeGreaterThanOrEqual(100);
    const heart = byId.get('FMA13884');
    expect(heart?.typedRelations?.some((r) => r.category === 'connected-to' && r.certainty === 'verified')).toBe(true);
    const uterusBody = byId.get('HRA_VH_F_body_of_uterus');
    expect(uterusBody?.typedRelations?.some((r) => r.targetId === 'HRA_VH_F_cervix' && r.certainty === 'verified')).toBe(true);

    // Muscle biomechanics curated on major muscles
    const rectusFemoris = db.structures.find((s) => /rectus femoris/i.test(s.commonName));
    expect(rectusFemoris?.muscleOrigin).toBeTruthy();
    expect(rectusFemoris?.muscleInsertion).toBeTruthy();
    expect(rectusFemoris?.muscleAction).toBeTruthy();
  });

  it('supports reversible dissection undo and redo stacks', () => {
    const store = useLayerStore.getState();
    store.restoreAllDissection();
    store.hideStructure('HRA_VH_F_uterus');
    expect(useLayerStore.getState().hiddenStructureIds['HRA_VH_F_uterus']).toBe(true);
    store.undoDissection();
    expect(useLayerStore.getState().hiddenStructureIds['HRA_VH_F_uterus']).toBeUndefined();
    expect(useLayerStore.getState().dissectionRedoStack.length).toBe(1);
    store.redoDissection();
    expect(useLayerStore.getState().hiddenStructureIds['HRA_VH_F_uterus']).toBe(true);
    store.restoreAllDissection();
  });
});
