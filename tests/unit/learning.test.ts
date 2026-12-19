import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AnatomyDatabaseFileSchema, AssetManifestSchema } from '../../src/data/schema';
import { HUMAN_LIVE_MODULE_ORDER, PHYSIOLOGY_MODULE_REGISTRY } from '../../src/engine/physiology/registry';
import { MICRO_SCENE_ENVELOPES, MOLECULAR_SCENE_ENVELOPES } from '../../src/engine/microscopic/microGeometry';
import { lessons } from '../../src/learning/lessons';
import { questionById, questions } from '../../src/learning/questions';
import { isCorrect, type Specimen } from '../../src/learning/schema';
import { bundlesOf } from '../../src/learning/viewport';
import { emptyStudyData, reviseIncorrect, useStudyStore } from '../../src/store/useStudyStore';

const database = AnatomyDatabaseFileSchema.parse(JSON.parse(fs.readFileSync('public/data/anatomy-database.json', 'utf8')));
const manifest = AssetManifestSchema.parse(JSON.parse(fs.readFileSync('public/data/asset-manifest.json', 'utf8')));
const structures = new Map(database.structures.map((item) => [item.id, item]));
const bundles = new Map(manifest.bundles.map((bundle) => [bundle.bundleId, bundle]));

function validateSpecimen(specimen: Specimen) {
  for (const id of bundlesOf(specimen)) {
    const mode = specimen.kind === 'organ' ? 'deep-organ'
      : specimen.kind === 'body' ? 'full-body-' + specimen.reference : undefined;
    expect(bundles.get(id)?.mode, id).toBe(mode);
  }
  if (specimen.kind === 'micro') expect(MICRO_SCENE_ENVELOPES[specimen.scene]).toBeDefined();
  if (specimen.kind === 'molecule') expect(MOLECULAR_SCENE_ENVELOPES[specimen.molecule]).toBeDefined();
  if (specimen.kind === 'physiology') expect(PHYSIOLOGY_MODULE_REGISTRY[specimen.module].status).toBe('active');
}

describe('Mission 09 learning content', () => {
  it('resolves each lesson’s check, specimen, highlight and source', () => {
    expect(lessons).toHaveLength(14);
    expect(new Set(lessons.map((lesson) => lesson.id)).size).toBe(14);
    expect(lessons.slice(-3).map((lesson) => lesson.system)).toEqual(['integumentary', 'lymphatic', 'immune']);
    for (const lesson of lessons) {
      expect(questionById.get(lesson.knowledgeCheck)?.system, lesson.id).toBe(lesson.system);
      expect(lesson.steps.length).toBeGreaterThanOrEqual(2);
      expect(lesson.sources.every((source) => source.url.startsWith('https://'))).toBe(true);
      for (const step of lesson.steps) {
        validateSpecimen(step.specimen);
        if (step.highlight) expect(structures.get(step.highlight)?.meshIds.some((binding) =>
          bundlesOf(step.specimen).includes(binding.bundleId)), step.highlight).toBe(true);
      }
    }
  });

  it('validates distinct answer keys, source metadata and all nine physiology modules', () => {
    expect(questions).toHaveLength(110);
    expect(questionById.size).toBe(questions.length);
    const modules = new Set<string>();
    for (const q of questions) {
      expect(isCorrect(q, q.correct), q.id).toBe(true);
      expect(isCorrect(q, 'unlisted-answer'), q.id).toBe(false);
      expect(q.sources.length, q.id).toBeGreaterThan(0);
      expect(q.sources.every((source) => source.url.startsWith('https://')), q.id).toBe(true);
      expect(q.objective.trim(), q.id).not.toBe('');
      if (q.specimen) validateSpecimen(q.specimen);
      if (q.kind === 'physiology' && q.specimen?.kind === 'physiology') modules.add(q.specimen.module);
      if ('choices' in q) {
        expect(new Set(q.choices.map((c) => c.label)).size, q.id).toBe(q.choices.length);
        const expected = typeof q.correct === 'string' ? [q.correct] : q.correct;
        for (const id of expected) expect(q.choices.some((choice) => choice.id === id), q.id).toBe(true);
        if ('slots' in q) {
          expect(expected.length, q.id).toBe(q.slots.length);
          expect(new Set(expected).size, q.id).toBe(expected.length);
          expect(isCorrect(q, [...expected].reverse()), q.id).toBe(false);
        }
      }
    }
    expect([...modules].sort()).toEqual([...HUMAN_LIVE_MODULE_ORDER].sort());
  });

  it('scores exact geometry IDs and verifies same-scene candidates and laterality', () => {
    for (const q of questions) {
      if (q.kind !== 'identification') continue;
      expect(q.candidates).toContain(q.correct);
      expect(new Set(q.candidates).size).toBe(q.candidates.length);
      for (const id of q.candidates) {
        const bindings = structures.get(id)?.meshIds;
        expect(bindings?.some((b) => bundlesOf(q.specimen).includes(b.bundleId) &&
          Boolean(b.boundsMin && b.boundsMax && b.triangleCount)), q.id + ': ' + id).toBe(true);
        expect(isCorrect(q, id)).toBe(id === q.correct);
      }
      for (const bundle of q.peelBundles ?? []) expect(bundles.has(bundle)).toBe(true);
    }
    for (const [key, label] of [['pick-left-fibula', 'Left fibula'], ['pick-incus', 'Right incus'], ['pick-cervix', 'Uterine cervix']] as const) {
      const question = questionById.get(key);
      if (question?.kind !== 'identification') throw Error(key);
      expect(structures.get(question.correct)?.commonName).toBe(label);
    }
    expect(structures.get('FMA7205')?.laterality).toBe('left');
    expect(structures.get('FMA7204')?.laterality).toBe('right');
    expect(isCorrect(questionById.get('pick-left-kidney')!, 'FMA7204')).toBe(false);
    expect(isCorrect(questionById.get('pick-right-optic')!, 'HRA_VH_F_left_optic_nerve')).toBe(false);
  });

  it('keeps a single revision item and clears it after a correct retry', () => {
    expect(reviseIncorrect(reviseIncorrect(['other'], 'kidney', false), 'kidney', false)).toEqual(['other', 'kidney']);
    expect(reviseIncorrect(['other', 'kidney'], 'kidney', true)).toEqual(['other']);
  });

  it('persists study changes and resets only learning data', () => {
    const study = useStudyStore.getState();
    study.reset();
    localStorage.setItem('unrelated', 'keep');
    study.save({ kind: 'structure', id: 'FMA24475' });
    study.favorite('skeleton');
    study.complete('skeleton');
    study.answer('pick-femur', false);
    const saved = JSON.parse(localStorage.getItem('human.learn.v1')!);
    expect(saved.completed).toEqual(['skeleton']);
    expect(saved.revision).toEqual(['pick-femur']);
    expect(saved.saved).toEqual([{ kind: 'structure', id: 'FMA24475' }]);
    study.reset();
    expect(useStudyStore.getState().data).toEqual(emptyStudyData());
    expect(localStorage.getItem('human.learn.v1')).toBeNull();
    expect(localStorage.getItem('unrelated')).toBe('keep');
    localStorage.removeItem('unrelated');
  });
});
