import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { AnatomyDatabaseFileSchema } from '../../src/data/schema';
import { useLayerStore } from '../../src/store/useLayerStore';

it('keeps native Denver surfaces separate and preserves both sides and dissection history', () => {
  const { structures } = AnatomyDatabaseFileSchema.parse(JSON.parse(readFileSync('public/data/anatomy-database.json','utf8')));
  const entries = structures.flatMap(s => s.meshIds.filter(m => m.bundleId === 'du-lower-limb-female').map(m => ({s,m})));
  expect(new Set(entries.map(({s}) => s.id)).size).toBe(128);
  for (const [group,total] of Object.entries({ Muscle:76, Bone:28, Cartilage:16, Ligament:8 })) {
    const parts = entries.filter(({m}) => m.nodeName.includes('_'+group+'_'));
    expect(parts).toHaveLength(total);
    for (const {s,m} of parts) {
      expect(m.sex).toBe('female');
      if (s.laterality === 'midline') continue;
      expect(m.nodeName.toLowerCase()).toContain('_'+s.laterality+'_');
      expect((m.boundsMax![0]+m.boundsMin![0])*(s.laterality==='left'?1:-1)).toBeGreaterThan(0);
      if (group==='Muscle') expect(s.meshIds.some(x=>x.bundleId==='atlas-muscular-female')).toBe(false);
    }
  }
  const state=useLayerStore.getState;
  state().restoreAllDissection();
  state().hideStructure('a');
  state().hideStructures(['a','b']);
  state().undoDissection();
  expect(state().hiddenStructureIds).toEqual({a:true});
  state().redoDissection();
  expect(state().hiddenStructureIds).toEqual({a:true,b:true});
  state().showStructure('b');
  expect(state().hiddenStructureIds).toEqual({a:true});
  state().undoDissection();
  expect(state().hiddenStructureIds).toEqual({a:true,b:true});
  state().redoDissection();
  expect(state().hiddenStructureIds).toEqual({a:true});
  state().restoreAllDissection();
});
