import type { ObservatoryMode } from '../../store/useLayerStore';
import type { MicroSceneId, MoleculeId } from '../microscopic/biologicalScaleRegistry';
import type { MolecularRepresentation } from '../../store/useMicroStore';
import type { HumanLiveModuleId } from '../physiology/types';
import type { LightingPresetId } from '../studioLighting';

export type NarrativeMode =
  | 'HERO'
  | 'NARRATIVE_RAIL'
  | 'FREE_INSPECT'
  | 'RE_DOCKING'
  | 'ATLAS';

export type ChapterAtmosphereId =
  | 'obsidian-museum'
  | 'architectural-ivory'
  | 'neural-amber'
  | 'cardiac-crimson'
  | 'bloodstream-crimson'
  | 'cellular-teal'
  | 'mitochondrial-amber'
  | 'histology-obsidian'
  | 'molecular-violet';

export interface CameraKeyframe {
  /** Normalized chapter-local progress in [0, 1]. */
  t: number;
  /** World-space eye position calibrated from verified asset bounds. */
  position: readonly [number, number, number];
  /** World-space anatomical focus target. */
  target: readonly [number, number, number];
  /** Perspective vertical FOV in degrees (clamped safely in [28, 46]). */
  fov: number;
  /** Optional world up hint for gimbal-free quaternion basis construction. */
  up?: readonly [number, number, number];
}

export interface ChapterLayerDirective {
  /** Bundle visibility overrides applied when this sub-beat is active (full-body-male only). */
  bundleVisibility?: Record<string, boolean>;
  /** Optional bundle opacity overrides. */
  bundleOpacity?: Record<string, number>;
  /** Optional global X-ray toggle. */
  xrayMode?: boolean;
  /** Optional cross-section clipping state. */
  clipping?: {
    enabled: boolean;
    axis: 'coronal' | 'sagittal' | 'transverse';
    offset: number;
    invert?: boolean;
  };
}

export interface ChapterCardiacDirective {
  showBloodFlow: boolean;
  showInternalView: boolean;
  showValvesOnly: boolean;
  showAnatomyLabels: boolean;
  /** Desired playback state when user hasn't manually paused and reducedMotion is false. */
  autoPlay: boolean;
}

export interface ChapterMicroDirective {
  microScene?: MicroSceneId;
  moleculeId?: MoleculeId;
  molecularRepresentation?: MolecularRepresentation;
  erythrocyteCutaway?: boolean;
  cellCutaway?: boolean;
  mitochondrionCutaway?: boolean;
}

export interface ChapterOptionalBranch {
  label: string;
  description: string;
  targetMode: ObservatoryMode;
  targetMicroScene?: MicroSceneId;
  targetMoleculeId?: MoleculeId;
  targetPhysiologyModule?: HumanLiveModuleId;
  selectStructureId?: string;
}

export interface ChapterSubBeat {
  id: string;
  /** Chapter-local range [startT, endT]. */
  startT: number;
  endT: number;
  kicker: string;
  headline: string;
  body: string;
  factLabel: string;
  factValue: string;
  lightingPreset: LightingPresetId;
  layers?: ChapterLayerDirective;
  cardiac?: ChapterCardiacDirective;
  micro?: ChapterMicroDirective;
}

export interface ChapterSourceBadge {
  label: string;
  detail: string;
}

export interface CinematicChapter {
  id: string;
  index: number;
  numberLabel: string;
  title: string;
  subtitle: string;
  description: string;
  /** Normalized global journey range [startProgress, endProgress] within [0, 1]. */
  startProgress: number;
  endProgress: number;
  /** Biological scale metadata for breadcrumb & scale continuity indicators. */
  scaleLabel: string;
  scaleExponentMeters: number;
  scaleTransitionNote?: string;
  /** Target specimen mode & bundle IDs required for this chapter. */
  mode: ObservatoryMode;
  deepOrganBundleId?: string;
  microSceneId?: MicroSceneId;
  moleculeId?: MoleculeId;
  optionalBranches?: readonly ChapterOptionalBranch[];
  requiredBundleIds: readonly string[];
  preloadBundleIds: readonly string[];
  /** Default lighting & background atmosphere mood. */
  lightingPreset: LightingPresetId;
  atmosphereId: ChapterAtmosphereId;
  accentCssVar: string;
  /** Desktop (>= 1024px) & Portrait Mobile (< 1024px) verified camera splines. */
  desktopKeyframes: readonly CameraKeyframe[];
  mobileKeyframes: readonly CameraKeyframe[];
  /** Stable pre-composed camera pose used under prefers-reduced-motion: reduce. */
  reducedMotionPose: {
    desktop: CameraKeyframe;
    mobile: CameraKeyframe;
  };
  /** Minimum safe radial distance from specimen center to prevent organ clipping. */
  minClearanceRadius: number;
  /** Whether BVH mesh interaction is active during this chapter. */
  interactionEnabled: boolean;
  /** Featured structure ID for quick "Inspect landmark" action. */
  featuredStructureId: string;
  featuredStructureLabel: string;
  /** Staged editorial & anatomical sub-beats within this chapter. */
  subBeats: readonly ChapterSubBeat[];
  sources: readonly ChapterSourceBadge[];
}

export interface EvaluatedTimelineFrame {
  globalProgress: number;
  chapter: CinematicChapter;
  chapterLocalT: number;
  subBeat: ChapterSubBeat;
  eye: [number, number, number];
  target: [number, number, number];
  up: [number, number, number];
  fov: number;
  near: number;
  far: number;
  lightingPreset: LightingPresetId;
  atmosphereId: ChapterAtmosphereId;
  /** Smooth [0..1] optical crossfade veil strictly at discontinuous scale-portal seams. */
  scaleSeamVeil: number;
  /** True only during peak seam crossfade (> 0.65) when picking should temporarily pause. */
  pickingSuspended: boolean;
}
