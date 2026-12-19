import { useEffect, useRef, useState } from 'react';
import { navigateToStructure } from '../engine/navigateToStructure';
import { physiologyRuntime } from '../engine/physiology/PhysiologyClock';
import { PHYSIOLOGY_MODULE_REGISTRY } from '../engine/physiology/registry';
import type { HumanLiveModuleId } from '../engine/physiology/types';
import { useMicroStore } from '../store/useMicroStore';
import { useAtlasDataStore } from '../store/useAtlasDataStore';
import { useCameraStore } from '../store/useCameraStore';
import { useLayerStore } from '../store/useLayerStore';
import { useSimulationStore } from '../store/useSimulationStore';
import { useStudyStore } from '../store/useStudyStore';
import { type Answer, type Question, type Source, type StudyMode, isCorrect, review } from './schema';
import { bundlesOf, canUseIdentification, currentStudyModule, openSpecimen,
  selectStudyStructure, stopDemonstrations, useLearnViewport } from './viewport';

export function References({ sources }: { sources: readonly Source[] }) {
  return <details className="learn-references">
    <summary>Scientific references</summary>
    <p>{review}</p>
    <ul>{sources.map(({ label, url }) => <li key={url}>
      <a href={url} target="_blank" rel="noreferrer">{label}</a>
    </li>)}</ul>
  </details>;
}

function modelReadout(module: HumanLiveModuleId): string | null {
  switch (module) {
    case 'cardiac': {
      const heart = physiologyRuntime.cardiac;
      return `Relative LV pressure ${heart.lvPressureNorm.toFixed(2)} · volume ${heart.lvVolumeNorm.toFixed(2)}`;
    }
    case 'respiratory':
      return `Relative alveolar pressure ${physiologyRuntime.respiratory.alveolarPressureSigned.toFixed(2)}`;
    case 'muscular':
      return `Relative sarcomere shortening ${physiologyRuntime.muscular.sarcomereShortening.toFixed(2)}`;
    case 'neural':
      return `Model membrane potential ${physiologyRuntime.neural.membranePotentialMv.toFixed(1)} mV`;
    case 'endocrine':
      return `Model glucose ${physiologyRuntime.endocrine.glucoseMgDl.toFixed(0)} mg/dL`;
    case 'reproductive':
      return `Model day ${physiologyRuntime.reproductive.cycleDay.toFixed(1)}`;
    default:
      return null;
  }
}

export function Playback() {
  useLayerStore((state) => state.activeMode);
  useLayerStore((state) => state.activeDeepOrganBundleId);
  useMicroStore((state) => state.activeMicroScene);
  useSimulationStore((state) => state.activeModuleId);
  useSimulationStore((state) => state.liveStudioActive);
  const module = currentStudyModule();
  const playback = useSimulationStore((state) => module ? state.moduleStates[module] : null);
  if (!module || !playback) return null;
  const definition = PHYSIOLOGY_MODULE_REGISTRY[module];
  const sim = useSimulationStore.getState();
  const phase = physiologyRuntime[module];
  const phaseMetrics = modelReadout(module);
  return <div className="learn-playback">
    <strong>{definition.name}</strong>
    <p>{definition.educationalLabel}</p>
    <button type="button" onClick={() => sim.toggleModulePlaying(module)}>{playback.playing ? 'Pause' : 'Play'} simulation</button>
    <label className="learn-field">Scrub simulation
      <input type="range" min="0" max="1000" value={Math.round(playback.phase * 1000)}
        onChange={(event) => { sim.setModulePlaying(module, false); sim.seekModulePhase(module, Number(event.target.value) / 1000); }} />
    </label>
    <p className="learn-mono">{phase.phaseLabel}</p>
    {phaseMetrics && <p>{phaseMetrics}</p>}
    <details className="learn-references"><summary>Model assumptions and limitations</summary>
      <p>{definition.representationBadge}</p>
      <ul>{[...definition.assumptions, ...definition.limitations].map((note) => <li key={note}>{note}</li>)}</ul>
      <ul>{definition.sources.map((source) => <li key={source.id}>
        {source.url ? <a href={source.url} target="_blank" rel="noreferrer">{source.title}</a> : source.title}
      </li>)}</ul>
    </details>
  </div>;
}

type Attempt = { question: Question; answer: Answer | null; correct: boolean };
export interface QuizRun {
  mode: StudyMode;
  questions: readonly Question[];
  seconds?: number;
  lessonId?: string;
}

const modeName: Record<StudyMode, string> = {
  practice: 'Practice', exam: 'Study exam', dissection: 'Dissection challenge',
  physiology: 'Physiology challenge', revision: 'Revision',
};

export function Quiz({ run, onBack, onInspect }: {
  run: QuizRun; onBack: () => void; onInspect: (destination: () => void) => void;
}) {
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [feedback, setFeedback] = useState<Attempt | null>(null);
  const [results, setResults] = useState<Attempt[] | null>(null);
  const [seconds, setSeconds] = useState(run.seconds ?? 0);
  const heading = useRef<HTMLHeadingElement>(null);
  const finished = useRef(false);
  const deadline = useRef(Infinity);
  const recorded = useRef<Attempt[]>([]);
  const current = run.questions[attempts.length];
  const exam = run.mode === 'exam';
  const active = feedback?.question ?? current;

  function finish(all: Attempt[]) {
    if (finished.current) return;
    finished.current = true;
    const study = useStudyStore.getState();
    if (exam) for (const a of all) if (a.answer !== null) study.answer(a.question.id, a.correct);
    study.record(run.mode, all.length, all.filter((a) => a.correct).length);
    if (run.lessonId && all.every((a) => a.correct)) study.complete(run.lessonId);
    useLearnViewport.setState({ intercept: null });
    stopDemonstrations();
    setFeedback(null);
    setResults(all);
  }

  const expire = useRef(() => {
    const all = recorded.current;
    finish([...all, ...run.questions.slice(all.length).map((question) => ({ question, answer: null, correct: false }))]);
  });

  useEffect(() => {
    if (!run.seconds) return;
    deadline.current = Date.now() + run.seconds * 1000;
    const timer = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000));
      setSeconds(remaining);
      if (remaining === 0) {
        window.clearInterval(timer);
        expire.current();
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, [run.seconds]);

  useEffect(() => { heading.current?.focus(); }, [active?.id, results]);
  useEffect(() => () => {
    useLearnViewport.setState({ intercept: null });
    stopDemonstrations();
  }, []);

  function submit(answer: Answer) {
    if (finished.current || !current || feedback || recorded.current.length !== attempts.length) return;
    if (Date.now() >= deadline.current) { expire.current(); return; }
    const attempt = { question: current, answer, correct: isCorrect(current, answer) };
    const next = [...recorded.current, attempt];
    recorded.current = next;
    if (!exam) {
      useStudyStore.getState().answer(current.id, attempt.correct);
      if (current.kind === 'identification') selectStudyStructure(current.correct);
      setFeedback(attempt);
    } else if (next.length === run.questions.length) {
      finish(next);
    }
    setAttempts(next);
  }

  function advance() {
    if (attempts.length === run.questions.length) finish(attempts);
    else setFeedback(null);
  }

  if (results) {
    const score = results.filter((attempt) => attempt.correct).length;
    return <>
      <p className="learn-kicker">{modeName[run.mode]}</p>
      <h1 ref={heading} tabIndex={-1}>Study results</h1>
      <p className="learn-score">{score} <small>/ {results.length} correct</small></p>
      {run.lessonId && <p>{score === results.length ? 'Lesson complete.' : 'Repeat the check to complete this lesson.'}</p>}
      <ol className="learn-results">{results.map((attempt) => <li key={attempt.question.id}>
        <strong>{attempt.correct ? 'Correct' : attempt.answer === null ? 'Unanswered' : 'Incorrect'}</strong>
        <p>{attempt.question.prompt}</p>
        <p>{attempt.question.explanation}</p>
        {attempt.question.kind === 'identification' && <button type="button"
          onClick={() => {
            const question = attempt.question;
            if (question.kind === 'identification') onInspect(() => navigateToStructure(question.correct, { focusCamera: true }));
          }}>
          Open answer in Atlas
        </button>}
        <References sources={attempt.question.sources} />
      </li>)}</ol>
      <button className="learn-primary" type="button" onClick={onBack}>Return to Learn</button>
    </>;
  }

  if (!active) return <p role="status">No questions in this set.</p>;
  return <>
    <p className="learn-kicker">{modeName[run.mode]} · {feedback ? attempts.length : attempts.length + 1} / {run.questions.length}</p>
    <h1 ref={heading} tabIndex={-1}>{active.kind === 'identification' ? 'Identify the structure' : 'Knowledge check'}</h1>
    {exam && run.seconds && <p className="learn-timer" aria-label="Time remaining">
      {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
    </p>}
    <progress aria-label="Questions answered" max={run.questions.length} value={attempts.length} />
    <QuestionPanel key={active.id} question={active} feedback={feedback} onAnswer={submit} onInspect={onInspect} />
    {feedback && <button type="button" className="learn-primary" onClick={advance}>
      {attempts.length === run.questions.length ? 'View results' : 'Next question'}
    </button>}
    <button type="button" className="learn-text-button" onClick={onBack}>End session</button>
  </>;
}

function QuestionPanel({ question, feedback, onAnswer, onInspect }: {
  question: Question; feedback: Attempt | null; onAnswer: (answer: Answer) => void;
  onInspect: (destination: () => void) => void;
}) {
  const atlas = useAtlasDataStore((state) => state.structureById);
  const loadStatus = useLayerStore((state) => state.bundleLoadStatus);
  const [selected, setSelected] = useState('');
  const [order, setOrder] = useState<string[]>([]);
  const [peeled, setPeeled] = useState(false);
  const [message, setMessage] = useState('');
  const submit = useRef(onAnswer);
  submit.current = onAnswer;
  const isIdentify = question.kind === 'identification';
  const valid = !isIdentify || canUseIdentification(question);
  const cover = isIdentify ? question.peelBundles : undefined;
  const ready = !isIdentify || bundlesOf(question.specimen).every((id) => loadStatus[id] === 'ready');
  const assetFailed = isIdentify && bundlesOf(question.specimen).some((id) => loadStatus[id] === 'error');
  const blocked = Boolean(cover?.length && !peeled);
  const locked = Boolean(feedback);

  useEffect(() => {
    if (isIdentify && valid) {
      openSpecimen(question.specimen, { frameIds: question.candidates,
        restrictTo: question.candidates, extraBundles: question.peelBundles });
    } else if (question.specimen) openSpecimen(question.specimen);
    else {
      stopDemonstrations();
      selectStudyStructure(null);
    }
    return () => {
      useLearnViewport.setState({ intercept: null });
      if (isIdentify && useLearnViewport.getState().active) {
        const layer = useLayerStore.getState();
        for (const id of question.peelBundles ?? []) layer.setBundleVisibility(id, false);
        layer.restoreAllDissection();
      }
    };
  }, [question, isIdentify, valid]);

  useEffect(() => {
    if (!isIdentify) return;
    const intercept = (id: string | null) => {
      if (locked || blocked || !ready || !window.__HUMAN_STATUS__?.ready) return;
      if (!id || !question.candidates.includes(id)) {
        setMessage('No answer selected. Rotate the specimen or use the structure list.');
        return;
      }
      submit.current(id);
    };
    useLearnViewport.setState({ intercept });
    return () => {
      if (useLearnViewport.getState().intercept === intercept) useLearnViewport.setState({ intercept: null });
    };
  }, [question, locked, blocked, ready, isIdentify]);

  const record = useStudyStore((state) => state.data.marked.includes(question.id));
  const failure = !valid || assetFailed;
  return <div className="learn-question">
    <p className="learn-prompt">{question.prompt}</p>
    {question.specimen?.kind === 'physiology' && <Playback />}
    {isIdentify && <>
      {failure ? <p role="status">The geometry is unavailable. End this session to choose another question.</p>
        : <p>{ready ? 'Click or tap a visible structure, or answer from the list.' : 'Loading the study specimen…'}</p>}
      {cover && <button type="button" aria-pressed={peeled} disabled={locked} onClick={() => {
        for (const id of cover) useLayerStore.getState().setBundleVisibility(id, peeled);
        setPeeled(!peeled);
      }}>{peeled ? 'Restore superficial layer' : 'Remove superficial layer'}</button>}
      {ready && <button type="button" disabled={locked} onClick={() => {
        openSpecimen(question.specimen, { frameIds: question.candidates, restrictTo: question.candidates,
          extraBundles: peeled ? [] : question.peelBundles });
      }}>Reframe specimen</button>}
      <p role="status">{message}</p>
    </>}
    {!locked && !failure && (question.kind === 'sequence' || question.kind === 'matching'
      ? <fieldset className="learn-options">
        <legend>{question.kind === 'sequence' ? 'Order the steps' : 'Match each role'}</legend>
        {question.slots.map((slot, index) => <label className="learn-field" key={slot}>{slot}
          <select value={order[index] ?? ''} onChange={(event) => {
            const value = event.target.value;
            setOrder(question.slots.map((_, i) => i === index ? value : order[i] ?? ''));
          }}>
            <option value="">Choose an answer</option>
            {question.choices.map((option) => <option key={option.id} value={option.id}
              disabled={order.includes(option.id) && order[index] !== option.id}>{option.label}</option>)}
          </select>
        </label>)}
        <button className="learn-primary" type="button" disabled={order.filter(Boolean).length !== question.slots.length}
          onClick={() => onAnswer(order)}>Submit answer</button>
      </fieldset>
      : <fieldset className="learn-options" disabled={!ready || blocked}>
        <legend>{isIdentify ? 'Structure list' : 'Choose an answer'}</legend>
        {(question.kind === 'identification'
          ? question.candidates.map((id) => ({ id, label: atlas.get(id)?.commonName ?? id }))
          : 'choices' in question ? question.choices : []).map((option) =>
          <label key={option.id} className="learn-option">
            <input type="radio" name={question.id} value={option.id} checked={selected === option.id}
              onChange={() => setSelected(option.id)} />
            {option.label}
          </label>)}
        <button className="learn-primary" type="button" disabled={!selected} onClick={() => onAnswer(selected)}>Submit answer</button>
      </fieldset>)}
    <div role="status" aria-live="polite" aria-atomic="true" data-correct={feedback?.correct} className={feedback ? 'learn-feedback' : undefined}>
      {feedback && <>
        <strong>{feedback.correct ? 'Correct' : 'Incorrect'}</strong>
        <p>{question.explanation}</p>
      </>}
    </div>
    {feedback && <div className="learn-answer-links">
      {question.kind === 'identification' && <>
        <button type="button" onClick={() => useCameraStore.getState().requestPresetView('anterior')}>Anterior view</button>
        <button type="button" onClick={() => onInspect(() => navigateToStructure(question.correct, { focusCamera: true }))}>
          Open answer in Atlas
        </button>
      </>}
      <References sources={question.sources} />
    </div>}
    <button type="button" className="learn-text-button" aria-pressed={record}
      onClick={() => useStudyStore.getState().mark(question.id)}>{record ? 'Remove from revision' : 'Mark for revision'}</button>
  </div>;
}
