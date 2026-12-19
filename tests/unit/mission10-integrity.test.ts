import { it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadStudyData } from '../../src/store/useStudyStore';
import { AssetBundleEntrySchema, ScientificReferenceSchema } from '../../src/data/schema';
import { comparisons } from '../../src/learning/comparison';
import { questions } from '../../src/learning/questions';
import { CINEMATIC_CHAPTERS } from '../../src/engine/cinematic/chapters';
import { MICRO_SCENE_ENVELOPES, MOLECULAR_SCENE_ENVELOPES } from '../../src/engine/microscopic/microGeometry';
import { BIOLOGICAL_SCALE_REGISTRY } from '../../src/engine/microscopic/biologicalScaleRegistry';

it('counts authored destinations separately from registry entries', () => {
  expect([comparisons.length, questions.length, CINEMATIC_CHAPTERS.length]).toEqual([5,110,8]);
  expect(Object.keys(MICRO_SCENE_ENVELOPES).length + Object.keys(MOLECULAR_SCENE_ENVELOPES).length).toBe(13);
  expect(new Set(BIOLOGICAL_SCALE_REGISTRY.map(r => r.id)).size).toBe(BIOLOGICAL_SCALE_REGISTRY.length);
  console.log('Scale records', BIOLOGICAL_SCALE_REGISTRY.length);
  for (const q of questions) {
    expect(q.explanation.trim().length).toBeGreaterThan(10);
    expect(['Foundations','Intermediate']).toContain(q.difficulty);
  }
});

it('discards impossible scores and invalid session metadata during hydration', () => {
  const valid = { mode: 'exam', date: new Date().toISOString(), correct: 2, total: 3 };
  localStorage.setItem('human.learn.v1', JSON.stringify({results: [valid, {...valid, correct: 4},
    {...valid, correct: -1}, {...valid, date: 'bad'}, {...valid, mode: 'unknown'}]}));
  try { expect(loadStudyData().results).toEqual([valid]); }
  finally { localStorage.removeItem('human.learn.v1'); }
});

it('constrains reference and model destinations', () => {
  const bundle = JSON.parse(readFileSync('public/data/asset-manifest.json','utf8')).bundles[0];
  expect(AssetBundleEntrySchema.safeParse(bundle).success).toBe(true);
  for (const url of ['https://example.org/test.glb', '/assets/models/../test.glb','//example.org/test.glb'])
    expect(AssetBundleEntrySchema.safeParse({...bundle,url}).success).toBe(false);
  expect(ScientificReferenceSchema.safeParse({source:'external',url:'data:text/html,example'}).success).toBe(false);
  expect(ScientificReferenceSchema.parse({source:'OLS',url:'UBERON:0003023'}).url).toMatch(/^https:/);
});

it('keeps organ templates out of unrelated records and derives coverage from the resulting fields', () => {
  const db = JSON.parse(readFileSync('public/data/anatomy-database.json','utf8'));
  const coverage = JSON.parse(readFileSync('public/data/anatomy-coverage.json','utf8'));
  let enriched = 0;
  let colliculi = 0;
  for (const r of db.structures) {
    if (r.system === 'nervous' && /colliculus/i.test(r.commonName)) {
      expect(JSON.stringify(r)).not.toMatch(/prostat/i);
      if (!/brachium/i.test(r.commonName)) {
        expect(r.functionSummary).toMatch(/gaze|auditory/);
        colliculi++;
      }
    }
    if (/deltoid branch/i.test(r.commonName)) expect(r.muscleAction).toBeUndefined();
    if (r.id === 'FMA7204') expect(r.functionSummary).not.toContain('180 L');
    if (r.functionSummary && (r.structuralDescription || r.bloodSupply || r.innervation || r.muscleAction)) enriched++;
  }
  expect(colliculi).toBe(12);
  expect(coverage.summary.completeEducationalRecords).toBe(enriched);
  expect(coverage.summary.partialEducationalRecords).toBe(db.structures.length - enriched);
});
