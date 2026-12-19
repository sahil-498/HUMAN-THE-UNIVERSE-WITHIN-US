import { ArrowDown, ArrowLeft, ArrowRight, Bookmark, Columns2, Library, RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { navigateToStructure } from '../engine/navigateToStructure';
import { HUMAN_LIVE_MODULE_ORDER } from '../engine/physiology/registry';
import { useAtlasDataStore } from '../store/useAtlasDataStore';
import { useCameraStore } from '../store/useCameraStore';
import { useLayerStore } from '../store/useLayerStore';
import { useSelectionStore } from '../store/useSelectionStore';
import { entryKey, type StudyEntry, useStudyStore } from '../store/useStudyStore';
import { SYSTEM_DISPLAY_LABELS } from '../components/ui/systemTheme';
import { comparisons, setComparisonContext, switchComparison } from './comparison';
import { lessonById, lessons, skeleton } from './lessons';
import { questions, questionById } from './questions';
import { Playback, Quiz, References, type QuizRun } from './Quiz';
import { type Lesson, type Specimen, type StudyMode, type StudySystem, scaleOf } from './schema';
import { canUseIdentification, openLessonStep, openSpecimen, selectStudyStructure, stopDemonstrations, useLearnViewport } from './viewport';
import './learn.css';

type Page = 'catalog' | 'guided' | 'quiz' | 'library' | 'compare';

function systemLabel(system: StudySystem) {
  return system === 'cell-molecular' ? 'Cell & molecular biology' : SYSTEM_DISPLAY_LABELS[system];
}

function specimenLabel(specimen: Specimen) {
  switch (specimen.kind) {
    case 'body': return specimen.reference === 'male' ? 'Male reference atlas' : 'Female reference atlas';
    case 'organ': return useAtlasDataStore.getState().bundleById.get(specimen.bundle)?.label ?? 'Organ studio';
    case 'micro': return 'Illustrative microscopic scene';
    case 'molecule': return 'Experimental structure · PDB ' + specimen.molecule.toUpperCase();
    case 'physiology': return 'HUMAN Live';
  }
}

export default function HumanLearn({ initialView, onClose }: {
  initialView: 'catalog' | 'compare';
  onClose: (destination?: () => void) => void;
}) {
  const [page, setPage] = useState<Page>(initialView);
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [run, setRun] = useState<QuizRun | null>(null);
  const [runId, setRunId] = useState(0);
  const [system, setSystem] = useState('All');
  const [region, setRegion] = useState('All');
  const [scale, setScale] = useState('All');
  const [timer, setTimer] = useState(false);
  const status = useAtlasDataStore((state) => state.status);
  const data = useStudyStore((state) => state.data);
  const storageFailed = useStudyStore((state) => state.storageFailed);
  const first = useRef<HTMLElement>(null);
  const available = status === 'ready'
    ? questions.filter((q) => q.kind !== 'identification' || canUseIdentification(q))
    : questions.filter((q) => q.kind !== 'identification');
  const systemQuestions = available.filter((q) => system === 'All' || q.system === system);
  const studySystems = [...new Set([...lessons.map((item) => item.system), ...questions.map((q) => q.system)])];
  const revisionIds = [...new Set([...data.revision, ...data.marked])];
  const revision = available.filter((q) => revisionIds.includes(q.id));

  useEffect(() => {
    first.current?.focus();
    useLearnViewport.setState({ catalogue: page === 'catalog' || page === 'library' });
    if (page === 'catalog' || page === 'library') {
      if (status === 'ready') openSpecimen(skeleton);
      else stopDemonstrations();
    }
  }, [page, status]);

  useEffect(() => () => stopDemonstrations(), []);

  function launch(next: QuizRun) {
    if (!next.questions.length) return;
    setRun(next);
    setRunId((id) => id + 1);
    setPage('quiz');
  }

  function openLesson(item: Lesson) {
    setLesson(item);
    setPage('guided');
  }

  function reopen(entry: StudyEntry) {
    onClose(() => {
      useStudyStore.getState().visit(entry);
      if (entry.kind === 'structure') navigateToStructure(entry.id, { focusCamera: true });
      else if (useAtlasDataStore.getState().bundleById.get(entry.id)?.mode === 'deep-organ') {
        useLayerStore.getState().setActiveMode('deep-organ', entry.id);
        selectStudyStructure(null);
      }
    });
  }

  function start(mode: StudyMode) {
    switch (mode) {
      case 'practice': launch({ mode, questions: systemQuestions.filter((q) =>
        !(q.kind === 'identification' && q.peelBundles)).sort((a, b) =>
        Number(b.kind === 'identification') - Number(a.kind === 'identification')) }); break;
      case 'exam': {
        const all = systemQuestions.filter((q) => !(q.kind === 'identification' && q.peelBundles));
        const questionSet = system === 'All'
          ? lessons.flatMap((item) => all.find((q) => q.system === item.system && q.kind !== 'physiology') ?? [])
          : all.slice(0, 12);
        launch({ mode, questions: questionSet, seconds: timer ? questionSet.length * 45 : undefined });
        break;
      }
      case 'physiology': launch({ mode, questions: HUMAN_LIVE_MODULE_ORDER.flatMap((id) =>
        available.filter((q) => q.kind === 'physiology' &&
          q.specimen?.kind === 'physiology' && q.specimen.module === id)) }); break;
      case 'dissection': launch({ mode, questions: available.filter((q) => q.kind === 'identification' && q.peelBundles) }); break;
      case 'revision': launch({ mode, questions: revision }); break;
    }
  }

  const catalogue = page === 'catalog' || page === 'library';
  const visibleLessons = lessons.filter((item) => (system === 'All' || item.system === system) &&
    (region === 'All' || item.region === region) &&
    (scale === 'All' || item.steps.some((step) => scaleOf(step.specimen) === scale)));

  return <section className={catalogue ? 'learn-shell learn-catalogue' : 'learn-shell learn-lab'}
    onKeyDown={(event) => { if (event.key === 'Escape') onClose(); }}>
    <header className="learn-header">
      <button type="button" className="learn-brand" onClick={() => setPage('catalog')}><img src="/brand/symbol.svg" width="24" height="24" alt="" /> HUMAN <span>Learn</span></button>
      <nav aria-label="Learning navigation">
        <button type="button" aria-current={page === 'catalog' ? 'page' : undefined} onClick={() => setPage('catalog')}>Lessons</button>
        <button type="button" aria-current={page === 'library' ? 'page' : undefined} onClick={() => setPage('library')}><Library size={16} aria-hidden="true" /> Library</button>
        <button type="button" aria-current={page === 'compare' ? 'page' : undefined} onClick={() => setPage('compare')}><Columns2 size={16} aria-hidden="true" /> Compare</button>
      </nav>
      <button type="button" onClick={() => onClose()}><ArrowLeft size={15} aria-hidden="true" /> Atlas</button>
    </header>
    <section id="learn-content" ref={first} tabIndex={-1} aria-label="Learning content"
      className={catalogue ? 'learn-scroll' : 'learn-rail'}>
      {storageFailed && <p role="status" className="learn-storage-warning">Local storage is unavailable. Progress may be lost when this page closes.</p>}
      {page === 'catalog' && <>
        <div className="learn-hero">
          <div className="learn-intro">
            <p className="learn-kicker">The anatomy laboratory</p>
            <h1>Study the <br />human body.</h1>
            <p>Explore a specimen, trace a physiological process, then test what you can recognize in three dimensions.</p>
            <a className="learn-primary" href="#learn-lessons">Browse lessons <ArrowDown size={17} aria-hidden="true" /></a>
          </div>
          <span className="learn-specimen-label">Skeletal system · Male reference</span>
        </div>
        <div className="learn-directory" id="learn-lessons" tabIndex={-1}>
          <div className="learn-directory-heading"><h2>Guided lessons</h2>
            <span>{data.completed.length} of {lessons.length} complete</span>
          </div>
          <div className="learn-filters">
            <label className="learn-field">System<select value={system} onChange={(e) => setSystem(e.target.value)}>
              <option value="All">All systems</option>
              {studySystems.map((value) => <option key={value} value={value}>{systemLabel(value)}</option>)}
            </select></label>
            <label className="learn-field">Region<select value={region} onChange={(e) => setRegion(e.target.value)}>
              <option value="All">All regions</option>
              {[...new Set(lessons.map((item) => item.region))].map((value) => <option key={value}>{value}</option>)}
            </select></label>
            <label className="learn-field">Scale<select value={scale} onChange={(e) => setScale(e.target.value)}>
              <option value="All">All scales</option>
              {['Body', 'Organ', 'Cell', 'Molecule'].map((value) => <option key={value}>{value}</option>)}
            </select></label>
          </div>
          <ul className="learn-index">
            {visibleLessons.map((item) => <li key={item.id}>
              <button type="button" data-testid={'lesson-' + item.id} onClick={() => openLesson(item)}>
                <span><small>{systemLabel(item.system)} · {item.minutes} min{data.completed.includes(item.id) ? ' · Complete' : ''}</small>
                  <strong>{item.title}</strong></span><ArrowRight size={19} aria-hidden="true" />
              </button>
            </li>)}
          </ul>
          {!visibleLessons.length && <p>No lessons match these filters.</p>}
          <p>Dedicated integumentary and lymphatic lessons are pending. Both systems remain available in the Atlas.</p>
          <div className="learn-directory-heading"><h2>Study activities</h2></div>
          <p>Practice and exams use the selected system. Physiology and dissection have dedicated question sets.</p>
          <div className="learn-actions">
            <button type="button" onClick={() => start('practice')} disabled={!systemQuestions.length}>Start practice</button>
            <button type="button" onClick={() => start('dissection')} disabled={status !== 'ready'}>Dissection challenge</button>
            <button type="button" onClick={() => start('physiology')}>Physiology challenge</button>
            <button type="button" onClick={() => start('exam')} disabled={!systemQuestions.length}>Start study exam</button>
            <label className="learn-option"><input type="checkbox" checked={timer} onChange={(event) => setTimer(event.target.checked)} /> Timed exam</label>
          </div>
          <p>For education and self-assessment. No formal accreditation.</p>
        </div>
      </>}
      {page === 'guided' && lesson && <Guided key={lesson.id} lesson={lesson}
        onCheck={() => {
          const check = questionById.get(lesson.knowledgeCheck);
          if (check) launch({ mode: 'practice', questions: [check], lessonId: lesson.id });
        }}
        onInspect={onClose} />}
      {page === 'quiz' && run && <Quiz key={runId} run={run} onBack={() => setPage('catalog')} onInspect={onClose} />}
      {page === 'library' && <LibraryPage openLesson={openLesson} reopen={reopen} reviewCount={revision.length} startRevision={() => start('revision')} />}
      {page === 'compare' && <ComparisonPage />}
    </section>
    {!catalogue && <div className="learn-view-tools" aria-label="Specimen camera">
      <button type="button" onClick={() => useCameraStore.getState().requestPresetView('anterior')}>Front</button>
      <button type="button" onClick={() => useCameraStore.getState().requestPresetView('posterior')}>Back</button>
    </div>}
  </section>;
}

function Guided({ lesson, onCheck, onInspect }: {
  lesson: Lesson; onCheck: () => void; onInspect: (destination: () => void) => void;
}) {
  const [index, setIndex] = useState(0);
  const favorite = useStudyStore((state) => state.data.favorites.includes(lesson.id));
  const heading = useRef<HTMLHeadingElement>(null);
  const step = lesson.steps[index]!;
  useEffect(() => {
    openLessonStep(step);
    heading.current?.focus();
  }, [step]);

  const structure = useAtlasDataStore((state) => step.highlight ? state.structureById.get(step.highlight) : undefined);
  const entry: StudyEntry | null = structure ? { kind: 'structure', id: structure.id }
    : step.specimen.kind === 'organ' ? { kind: 'studio', id: step.specimen.bundle } : null;

  return <>
    <p className="learn-kicker">{systemLabel(lesson.system)} · {lesson.minutes} min · {lesson.difficulty}</p>
    <h1 ref={heading} tabIndex={-1}>{lesson.title}</h1>
    <p>{lesson.objective}</p>
    <progress aria-label="Lesson progress" max={lesson.steps.length} value={index + 1} />
    <p className="learn-mono">Stop {index + 1} / {lesson.steps.length} · {specimenLabel(step.specimen)}</p>
    <h2>{step.title}</h2>
    <p>{step.explanation}</p>
    <p className="learn-task">{step.action}</p>
    {step.specimen.kind !== 'molecule' && <Playback />}
    <div className="learn-actions">
      {index > 0 && <button type="button" onClick={() => setIndex(index - 1)}>Previous stop</button>}
      {index + 1 < lesson.steps.length
        ? <button type="button" className="learn-primary" onClick={() => setIndex(index + 1)}>Next stop <ArrowRight size={16} aria-hidden="true" /></button>
        : <button type="button" className="learn-primary" onClick={onCheck}>Check understanding</button>}
      <button type="button" aria-pressed={favorite} onClick={() => useStudyStore.getState().favorite(lesson.id)}>
        <Bookmark size={16} aria-hidden="true" />{favorite ? 'Favorited' : 'Favorite lesson'}
      </button>
      {entry && <SaveEntry entry={entry} />}
      {structure && step.specimen.kind === 'organ' && <SaveEntry entry={{ kind: 'studio', id: step.specimen.bundle }} />}
      {structure && <button type="button" onClick={() => onInspect(() => navigateToStructure(structure.id, { focusCamera: true }))}>Open in Atlas</button>}
    </div>
    <References sources={lesson.sources} />
  </>;
}

export function SaveEntry({ entry }: { entry: StudyEntry }) {
  const saved = useStudyStore((state) => state.data.saved.some((e) => entryKey(e) === entryKey(entry)));
  return <button type="button" aria-pressed={saved} onClick={() => useStudyStore.getState().save(entry)}>
    {saved ? 'Saved' : entry.kind === 'studio' ? 'Bookmark studio' : 'Save structure'}
  </button>;
}

function LibraryPage({ openLesson, reopen, reviewCount, startRevision }: {
  openLesson: (lesson: Lesson) => void; reopen: (entry: StudyEntry) => void; reviewCount: number; startRevision: () => void;
}) {
  const [title, setTitle] = useState('');
  const [reset, setReset] = useState(false);
  const study = useStudyStore();
  const atlas = useAtlasDataStore();
  const label = (entry: StudyEntry) => entry.kind === 'structure'
    ? atlas.structureById.get(entry.id)?.commonName ?? entry.id
    : atlas.bundleById.get(entry.id)?.label ?? entry.id;
  const entries = (items: readonly StudyEntry[]) => <ul className="learn-library-list">
    {items.map((item) => <li key={entryKey(item)}>
      <button type="button" onClick={() => reopen(item)}>{label(item)} <ArrowRight size={15} aria-hidden="true" /></button>
    </li>)}
  </ul>;

  return <div className="learn-directory learn-library">
    <p className="learn-kicker">Personal study</p><h1>Study library</h1>
    <p>Saved on this browser. An account is not required.</p>
    <h2>Revision</h2>
    <p>{reviewCount} {reviewCount === 1 ? 'question' : 'questions'} marked for revision or answered incorrectly.</p>
    <button type="button" className="learn-primary" disabled={!reviewCount} onClick={startRevision}>Review questions</button>
    <h2>Progress by system</h2>
    <ul className="learn-progress-list">{lessons.map((item) => <li key={item.id}>
      <span>{systemLabel(item.system)}</span><span>{study.data.completed.includes(item.id) ? 'Complete' : '0 / 1 complete'}</span>
    </li>)}</ul>
    <h2>Favorite lessons</h2>
    {study.data.favorites.length ? <ul className="learn-library-list">{study.data.favorites.map((id) => {
      const item = lessonById.get(id);
      return item && <li key={id}><button type="button" onClick={() => openLesson(item)}>{item.title}</button></li>;
    })}</ul> : <p>No favorite lessons yet.</p>}
    <h2>Saved anatomy and studios</h2>
    {study.data.saved.length ? entries(study.data.saved) : <p>Save specimens from a lesson or the Atlas inspector.</p>}
    <h2>Collections</h2>
    <form className="learn-actions" onSubmit={(event) => {
      event.preventDefault();
      study.createCollection(title);
      setTitle('');
    }}>
      <label className="learn-field">Collection name<input value={title} maxLength={70} onChange={(event) => setTitle(event.target.value)} /></label>
      <button type="submit" disabled={!title.trim()}>Create collection</button>
    </form>
    {study.data.collections.map((collection) => <details key={collection.id} className="learn-references">
      <summary>{collection.title} · {collection.entries.length} saved</summary>
      {entries(collection.entries)}
      {[...new Map([...study.data.saved, ...collection.entries].map((item) => [entryKey(item), item])).values()]
        .map((item) => <label key={entryKey(item)} className="learn-option">
        <input type="checkbox" checked={collection.entries.some((entry) => entryKey(entry) === entryKey(item))}
          onChange={() => study.toggleInCollection(collection.id, item)} /> {label(item)}
      </label>)}
      <button type="button" onClick={() => study.removeCollection(collection.id)}>Remove collection</button>
    </details>)}
    <h2>Recent exploration</h2>
    {study.data.recent.length ? entries(study.data.recent) : <p>Specimens you explore in the Atlas appear here.</p>}
    <h2>Completed quizzes</h2>
    {study.data.results.length ? <ul className="learn-progress-list">{study.data.results.map((result, index) =>
      <li key={result.date + index}><span>{result.mode} · {new Date(result.date).toLocaleDateString()}</span>
        <span>{result.correct} / {result.total} correct</span></li>)}</ul> : <p>No completed quizzes yet.</p>}
    <h2>Local data</h2>
    {reset ? <div className="learn-actions">
      <p>Delete saved lessons, collections, quiz results and history on this browser?</p>
      <button type="button" onClick={() => { study.reset(); setReset(false); }}>Delete local study data</button>
      <button type="button" onClick={() => setReset(false)}>Cancel</button>
    </div> : <button type="button" onClick={() => setReset(true)}>Reset study data</button>}
  </div>;
}

function ComparisonPage() {
  const [topic, setTopic] = useState(0);
  const [side, setSide] = useState<0 | 1>(0);
  const [context, setContext] = useState(false);
  const [missing, setMissing] = useState(false);
  const selected = useSelectionStore((state) => state.selectedStructureId);
  const atlas = useAtlasDataStore((state) => state.structureById);
  const comparison = comparisons[topic]!;
  const current = comparison.sides[side];

  useEffect(() => { openSpecimen(comparison.sides[0].specimen); }, [comparison]);

  return <>
    <p className="learn-kicker">Reference comparison</p>
    <h1>Compare specimens</h1>
    <label className="learn-field">Comparison topic
      <select value={topic} onChange={(event) => {
        setSide(0); setContext(false); setMissing(false); setTopic(Number(event.target.value));
      }}>
        {comparisons.map((item, index) => <option key={item.id} value={index}>{item.title}</option>)}
      </select>
    </label>
    <div className="learn-switch" role="group" aria-label="Reference specimen">
      {comparison.sides.map((item, index) => <button key={item.label} type="button" aria-pressed={side === index}
        onClick={() => {
          const next = index === 0 ? 0 : 1;
          if (side === next) return;
          setMissing(switchComparison(comparison, side, next, context));
          setSide(next);
        }}>{item.label}</button>)}
    </div>
    <p className="learn-mono" role="status">{current.label}{missing ? ' · No corresponding selection in this view' : ''}</p>
    <p>{comparison.note}</p>
    {comparison.preserveCamera && <p>Orbit and zoom carry across when you switch specimens.</p>}
    {comparison.contextualLayers && <label className="learn-option"><input type="checkbox" checked={context}
      onChange={(event) => { setContext(event.target.checked); setComparisonContext(comparison, side, event.target.checked); }} /> Show urinary context</label>}
    {current.landmarks && <label className="learn-field">Linked landmark
      <select value={selected && current.landmarks.includes(selected) ? selected : ''} onChange={(event) => {
        setMissing(false);
        selectStudyStructure(event.target.value || null);
      }}>
        <option value="">Choose a structure</option>
        {current.landmarks.map((id) => <option key={id} value={id}>{atlas.get(id)?.commonName ?? id}</option>)}
      </select>
    </label>}
    <div className="learn-actions">
      <button type="button" onClick={() => useCameraStore.getState().requestPresetView('reset')}><RotateCcw size={15} aria-hidden="true" /> Reset view</button>
      {current.specimen.kind === 'organ' && <SaveEntry entry={{ kind: 'studio', id: current.specimen.bundle }} />}
    </div>
  </>;
}
