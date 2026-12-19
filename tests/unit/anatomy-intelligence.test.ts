import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { getVascularOxygenationBadge } from '../../src/components/ui/systemTheme';
import {
  AnatomicalCoverageMatrixSchema,
  AnatomyDatabaseFileSchema,
  AssetManifestSchema,
} from '../../src/data/schema';
import { createAnatomySearchEngine } from '../../src/store/useAtlasDataStore';

const ROOT = path.resolve(__dirname, '..', '..');
const DATA_DIR = path.join(ROOT, 'public', 'data');

describe('Anatomy Intelligence Layer & Compiled Asset Schemas', () => {
  const rawManifest = JSON.parse(
    fs.readFileSync(path.join(DATA_DIR, 'asset-manifest.json'), 'utf8'),
  );
  const rawDb = JSON.parse(
    fs.readFileSync(path.join(DATA_DIR, 'anatomy-database.json'), 'utf8'),
  );
  const rawCoverage = JSON.parse(
    fs.readFileSync(path.join(DATA_DIR, 'anatomy-coverage.json'), 'utf8'),
  );

  it('validates asset-manifest.json, anatomy-database.json, and anatomy-coverage.json against Zod schemas', () => {
    const manifest = AssetManifestSchema.parse(rawManifest);
    const db = AnatomyDatabaseFileSchema.parse(rawDb);
    const coverage = AnatomicalCoverageMatrixSchema.parse(rawCoverage);

    expect(manifest.totalBundles).toBeGreaterThanOrEqual(41);
    expect(db.structureCount).toBe(db.structures.length);
    expect(db.structureCount).toBeGreaterThanOrEqual(2700);
    expect(coverage.domains).toHaveLength(17);
    expect(coverage.totalStructuresWith3DGeometry).toBeGreaterThanOrEqual(2700);
  });

  it('enforces patient-centric anatomical coordinates (+X = Left, -X = Right) and bilateral pairing', () => {
    const db = AnatomyDatabaseFileSchema.parse(rawDb);
    const byId = new Map(db.structures.map((s) => [s.id, s]));

    const leftFemur = byId.get('FMA24475');
    const rightFemur = byId.get('FMA24474');
    expect(leftFemur).toBeDefined();
    expect(rightFemur).toBeDefined();

    const lfMin = leftFemur!.meshIds[0]!.boundsMin!;
    const lfMax = leftFemur!.meshIds[0]!.boundsMax!;
    const rfMin = rightFemur!.meshIds[0]!.boundsMin!;
    const rfMax = rightFemur!.meshIds[0]!.boundsMax!;

    expect((lfMin[0] + lfMax[0]) * 0.5).toBeGreaterThan(0.05);
    expect((rfMin[0] + rfMax[0]) * 0.5).toBeLessThan(-0.05);
    expect(leftFemur!.relatedIds).toContain('FMA24474');
    expect(rightFemur!.relatedIds).toContain('FMA24475');
  });

  it('classifies pulmonary arterial vs pulmonary venous blood oxygenation accurately', () => {
    const db = AnatomyDatabaseFileSchema.parse(rawDb);
    const byId = new Map(db.structures.map((s) => [s.id, s]));

    const pulmonaryTrunk = byId.get('FMA8612')!;
    const ascendingAorta = byId.get('FMA3736')!;
    const pulmonarySegVein = byId.get('FMA8662')!;
    const superiorVenaCava = byId.get('FMA4720')!;

    expect(getVascularOxygenationBadge(pulmonaryTrunk)?.label).toContain('Deoxygenated');
    expect(getVascularOxygenationBadge(ascendingAorta)?.label).toContain('Oxygenated');
    expect(getVascularOxygenationBadge(pulmonarySegVein)?.label).toContain('Oxygenated');
    expect(getVascularOxygenationBadge(superiorVenaCava)?.label).toContain('Deoxygenated');
  });

  it('indexes English names, Latin TA2 nomenclature, FMA/UniProt IDs, and molecular subunits in MiniSearch', () => {
    const db = AnatomyDatabaseFileSchema.parse(rawDb);
    const engine = createAnatomySearchEngine(db.structures);

    const mitralHits = engine.search('Valva atrioventricularis sinistra');
    expect(mitralHits.length).toBeGreaterThan(0);
    expect(mitralHits[0]?.id).toBe('HRA_VH_M_mitral_valve');

    const femurHits = engine.search('FMA:24475');
    expect(femurHits[0]?.id).toBe('FMA24475');

    const hbHits = engine.search('Oxyhemoglobin');
    expect(hbHits.length).toBeGreaterThanOrEqual(4);
  });
});
