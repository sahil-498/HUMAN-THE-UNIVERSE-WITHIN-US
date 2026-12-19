import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import type { AnatomicalStructure } from '../../src/data/schema';
import {
  initialLevel, lessonsByStructure, levelExplanation, readingLevels, validLevel,
} from '../../src/components/ui/readingLevels';

const records = JSON.parse(readFileSync('public/data/anatomy-database.json', 'utf8')).structures as AnatomicalStructure[];
const index = new Map(records.map(record => [record.id, record]));

describe('inspector reading levels', () => {
  it('provides four distinct sourced explanations for each authored structure', () => {
    expect(readingLevels).toEqual(['school', 'college', 'professional', 'scientific']);
    expect(lessonsByStructure.size).toBe(28);
    for (const [id, lesson] of lessonsByStructure) {
      expect(index.has(id), id).toBe(true);
      expect(lesson.source).toMatch(/^https:\/\//);
      expect(new Set(readingLevels.map(level => levelExplanation(index.get(id)!, level))).size).toBe(4);
    }
    expect(levelExplanation(index.get('FMA24475')!, 'school')).toContain('thigh bone');
    expect(levelExplanation(index.get('FMA24475')!, 'scientific')).toContain('bone density');
  });

  it('keeps partial records usable without matching unrelated structures by name', () => {
    expect(lessonsByStructure.has('HRA_F_Allen_atrium_of_lateral_ventricle_L')).toBe(false);
    for (const record of records) {
      for (const level of readingLevels) {
        const text = levelExplanation(record, level);
        if (!text.trim() || text.includes('undefined')) throw Error(record.id + ' at ' + level);
      }
    }
  });

  it('ignores invalid or blocked browser storage', () => {
    expect(validLevel('lab')).toBe(false);
    try {
      vi.stubGlobal('localStorage', { getItem: () => 'scientific' });
      expect(initialLevel()).toBe('scientific');
      vi.stubGlobal('localStorage', { getItem: () => 'invalid' });
      expect(initialLevel()).toBe('college');
      vi.stubGlobal('localStorage', { getItem: () => { throw Error('blocked'); } });
      expect(initialLevel()).toBe('college');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
