import { create } from 'zustand';
import type { StudyMode } from '../learning/schema';

const storageKey = 'human.learn.v1';
export type StudyEntry = { kind: 'structure' | 'studio'; id: string };
type Collection = { id: string; title: string; entries: StudyEntry[] };
type Result = { mode: StudyMode; date: string; total: number; correct: number };

interface StudyData {
  saved: StudyEntry[];
  recent: StudyEntry[];
  collections: Collection[];
  favorites: string[];
  completed: string[];
  results: Result[];
  revision: string[];
  marked: string[];
}

export const emptyStudyData = (): StudyData => ({
  saved: [], recent: [], collections: [], favorites: [], completed: [], results: [], revision: [], marked: [],
});

export function loadStudyData(): StudyData {
  try {
    const parsed = JSON.parse(localStorage.getItem(storageKey) ?? 'null') as Partial<StudyData> | null;
    const initial = emptyStudyData();
    if (!parsed) return initial;
    const stringList = (value: unknown) =>
      Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
    const entries = (value: unknown): StudyEntry[] => Array.isArray(value) ? value.filter((entry) =>
      entry && (entry.kind === 'structure' || entry.kind === 'studio') && typeof entry.id === 'string') : [];
    return {
      saved: entries(parsed.saved), recent: entries(parsed.recent).slice(0, 40),
      favorites: stringList(parsed.favorites), completed: stringList(parsed.completed),
      revision: stringList(parsed.revision), marked: stringList(parsed.marked),
      collections: Array.isArray(parsed.collections) ? parsed.collections.filter((c) =>
        c && typeof c.id === 'string' && typeof c.title === 'string').map((c) => ({ ...c, entries: entries(c.entries) })) : [],
      results: Array.isArray(parsed.results) ? parsed.results.filter((r) =>
        r && typeof r.date === 'string' && Number.isFinite(Date.parse(r.date)) &&
        ['practice', 'exam', 'dissection', 'physiology', 'revision'].includes(r.mode) &&
        r.total > 0 && r.correct >= 0 && r.correct <= r.total &&
        Number.isInteger(r.total) && Number.isInteger(r.correct)).slice(0, 60) : [],
    };
  } catch {
    return emptyStudyData();
  }
}

export const entryKey = (entry: StudyEntry) => entry.kind + ':' + entry.id;
const toggle = (values: string[], id: string) => values.includes(id) ? values.filter((v) => v !== id) : [...values, id];

export function reviseIncorrect(previous: string[], id: string, correct: boolean) {
  if (correct) return previous.filter((v) => v !== id);
  return previous.includes(id) ? previous : [...previous, id];
}

interface StudyState {
  data: StudyData;
  storageFailed: boolean;
  save: (entry: StudyEntry) => void;
  visit: (entry: StudyEntry) => void;
  favorite: (id: string) => void;
  complete: (id: string) => void;
  answer: (id: string, correct: boolean) => void;
  mark: (id: string) => void;
  record: (mode: StudyMode, total: number, correct: number) => void;
  createCollection: (title: string) => void;
  toggleInCollection: (collectionId: string, entry: StudyEntry) => void;
  removeCollection: (collectionId: string) => void;
  reset: () => void;
}

export const useStudyStore = create<StudyState>((set, get) => {
  function update(edit: (data: StudyData) => StudyData) {
    const data = edit(get().data);
    let storageFailed = false;
    try { localStorage.setItem(storageKey, JSON.stringify(data)); }
    catch { storageFailed = true; }
    set({ data, storageFailed });
  }
  return {
    data: loadStudyData(), storageFailed: false,
    save: (entry) => update((data) => {
      const key = entryKey(entry);
      const saved = data.saved.some((candidate) => entryKey(candidate) === key)
        ? data.saved.filter((candidate) => entryKey(candidate) !== key)
        : [...data.saved, entry];
      return { ...data, saved };
    }),
    visit: (entry) => update((data) => ({
      ...data, recent: [entry, ...data.recent.filter((candidate) => entryKey(candidate) !== entryKey(entry))].slice(0, 40),
    })),
    favorite: (id) => update((data) => ({ ...data, favorites: toggle(data.favorites, id) })),
    complete: (id) => update((data) => ({ ...data, completed: [...new Set([...data.completed, id])] })),
    answer: (id, correct) => update((data) => ({ ...data, revision: reviseIncorrect(data.revision, id, correct) })),
    mark: (id) => update((data) => ({ ...data, marked: toggle(data.marked, id) })),
    record: (mode, total, correct) => update((data) => ({
      ...data, results: [{ mode, total, correct, date: new Date().toISOString() }, ...data.results].slice(0, 60),
    })),
    createCollection: (title) => {
      const name = title.trim().slice(0, 70);
      if (name) update((data) => ({ ...data, collections: [...data.collections, {
        id: crypto.randomUUID(), title: name, entries: [],
      }] }));
    },
    toggleInCollection: (collectionId, entry) => update((data) => ({
      ...data,
      collections: data.collections.map((c) => {
        if (c.id !== collectionId) return c;
        const key = entryKey(entry);
        return { ...c, entries: c.entries.some((e) => entryKey(e) === key)
          ? c.entries.filter((e) => entryKey(e) !== key) : [...c.entries, entry] };
      }),
    })),
    removeCollection: (collectionId) => update((data) => ({
      ...data, collections: data.collections.filter((c) => c.id !== collectionId),
    })),
    reset: () => {
      try {
        localStorage.removeItem(storageKey);
        set({ data: emptyStudyData(), storageFailed: false });
      } catch {
        set({ data: emptyStudyData(), storageFailed: true });
      }
    },
  };
});
