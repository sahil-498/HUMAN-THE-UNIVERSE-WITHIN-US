import type { AnatomicalSystemId } from '../data/schema';
import type { MicroSceneId, MoleculeId } from '../engine/microscopic/biologicalScaleRegistry';
import type { HumanLiveModuleId } from '../engine/physiology/types';
import type { CameraPresetView } from '../store/useCameraStore';

export type StudySystem = AnatomicalSystemId | 'cell-molecular';
export type StudyMode = 'practice' | 'exam' | 'dissection' | 'physiology' | 'revision';
export type Difficulty = 'Foundations' | 'Intermediate';
export const review = 'Source-checked · specialist review pending' as const;

export interface Source { label: string; url: string }

export const textbook = (section: string, label: string): Source => ({
  label: 'OpenStax Anatomy and Physiology 2e · ' + label,
  url: 'https://openstax.org/books/anatomy-and-physiology-2e/pages/' + section,
});

export type Specimen =
  | { kind: 'body'; reference: 'male' | 'female'; bundles: readonly string[] }
  | { kind: 'organ'; bundle: string }
  | { kind: 'micro'; scene: MicroSceneId }
  | { kind: 'molecule'; molecule: MoleculeId }
  | { kind: 'physiology'; module: HumanLiveModuleId };

export interface LessonStep {
  title: string;
  explanation: string;
  action: string;
  specimen: Specimen;
  view?: CameraPresetView;
  highlight?: string;
}

export interface Lesson {
  id: string;
  title: string;
  objective: string;
  system: StudySystem;
  region: string;
  difficulty: Difficulty;
  minutes: number;
  sources: readonly Source[];
  review: typeof review;
  steps: readonly LessonStep[];
  knowledgeCheck: string;
  completion: 'all-stops-and-correct-check';
}

export function scaleOf(specimen: Specimen) {
  switch (specimen.kind) {
    case 'body': return 'Body';
    case 'micro': return 'Cell';
    case 'molecule': return 'Molecule';
    default: return 'Organ';
  }
}

export interface Choice { id: string; label: string }
interface QuestionBase {
  id: string;
  system: StudySystem;
  difficulty: Difficulty;
  objective: string;
  prompt: string;
  explanation: string;
  sources: readonly Source[];
  review: typeof review;
}

export interface IdentificationQuestion extends QuestionBase {
  kind: 'identification';
  specimen: Extract<Specimen, { kind: 'body' | 'organ' }>;
  candidates: readonly string[];
  correct: string;
  peelBundles?: readonly string[];
}

export interface ChoiceQuestion extends QuestionBase {
  kind: 'choice' | 'relationship' | 'physiology';
  choices: readonly Choice[];
  correct: string;
  specimen?: Specimen;
}

export interface OrderedQuestion extends QuestionBase {
  kind: 'sequence' | 'matching';
  choices: readonly Choice[];
  slots: readonly string[];
  correct: readonly string[];
  specimen?: Specimen;
}
export type Question = IdentificationQuestion | ChoiceQuestion | OrderedQuestion;
export type Answer = string | readonly string[];

export function isCorrect(question: Question, answer: Answer): boolean {
  if (typeof question.correct === 'string') return question.correct === answer;
  return typeof answer !== 'string' && question.correct.length === answer.length &&
    question.correct.every((id, index) => id === answer[index]);
}
