import { create } from 'zustand';
import type { AnatomicalStructure } from '../../data/schema';
import {
  initialLevel, lessonsByStructure, levelExplanation, levelKey, readingLevels, validLevel, type ReadingLevel,
} from './readingLevels';

const useReadingLevel = create<{ level: ReadingLevel; choose: (level: ReadingLevel) => void }>(set => ({
  level: initialLevel(),
  choose(level) {
    set({ level });
    try { localStorage.setItem(levelKey, level); } catch { /* Keep the session choice. */ }
  },
}));

export default function ReadingLevelDetails({ structure: s }: { structure: AnatomicalStructure }) {
  const { level, choose } = useReadingLevel();
  const lesson = lessonsByStructure.get(s.id);
  const summary = levelExplanation(s, level);
  const detail = level === 'professional';
  const research = level === 'scientific';
  const fields = [
    [level === 'school' ? 'Where to look' : 'Location', level === 'school' ? s.region : s.anatomicalLocation ?? s.region],
    ['Structure', level !== 'school' && s.structuralDescription],
    ['Function', level !== 'school' && s.functionSummary],
    ['Arterial supply', detail && s.bloodSupply],
    ['Innervation', detail && s.innervation],
    ['Variation', (detail || research) && s.anatomicalVariation],
    ['Composition', research && s.tissueComposition],
    ['Cell types', research && s.associatedCells?.join(', ')],
    ['Atlas identifier', research && s.ontologyId],
    ['Source records', research && s.scientificReferences.map(ref => ref.title).filter(Boolean).join(' · ')],
  ] as const;

  return <div className="space-y-3">
    <label className="flex flex-wrap items-center justify-between gap-2 font-medium">
      Reading level
      <select className="obs-select min-h-11 px-3 text-base lg:min-h-9 lg:text-sm" value={level}
        data-testid="reading-level" aria-label="Reading level"
        onChange={e => { if (validLevel(e.target.value)) choose(e.target.value); }}>
        {readingLevels.map(key => <option value={key} key={key}>{key.charAt(0).toUpperCase() + key.slice(1)}</option>)}
      </select>
    </label>
    <p data-testid="level-explanation" aria-live="polite" className="text-sm leading-relaxed"
      style={{ color: 'var(--ink-primary)' }}>{summary}</p>
    {lesson ? <a href={lesson.source} target="_blank" rel="noopener noreferrer"
      className="inline-block underline underline-offset-4" style={{ color: 'var(--accent-bio)' }}>
      Explanation source ↗
    </a> : <p style={{ color: 'var(--ink-secondary)' }}>
      Showing available atlas fields. A separate explanation for this level is still pending.
    </p>}
    <dl className="space-y-3">
      {fields.map(([label, value]) => value && value !== summary ? <div key={label}>
        <dt className="text-xs font-medium" style={{ color: 'var(--accent-bio)' }}>{label}</dt>
        <dd className="mt-1 leading-relaxed wrap-anywhere" style={{ color: 'var(--ink-secondary)' }}>{value}</dd>
      </div> : null)}
    </dl>
  </div>;
}
