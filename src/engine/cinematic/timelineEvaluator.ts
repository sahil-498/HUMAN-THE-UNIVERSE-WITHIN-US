import * as THREE from 'three';
import { CINEMATIC_CHAPTERS } from './chapters';
import type {
  CameraKeyframe,
  ChapterSubBeat,
  CinematicChapter,
  EvaluatedTimelineFrame,
} from './types';

interface CompiledChapterRig {
  eyeCurve: THREE.CatmullRomCurve3;
  targetCurve: THREE.CatmullRomCurve3;
  keyframes: readonly CameraKeyframe[];
}

const desktopRigCache = new Map<string, CompiledChapterRig>();
const mobileRigCache = new Map<string, CompiledChapterRig>();

const _eye = new THREE.Vector3();
const _target = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _offset = new THREE.Vector3();
const _lookMat = new THREE.Matrix4();

/**
 * Paul Heckbert / Ken Perlin smootherstep (6t^5 - 15t^4 + 10t^3):
 * C2-continuous with zero first and second derivatives at endpoints.
 */
export function smootherstep(edge0: number, edge1: number, x: number): number {
  if (edge1 <= edge0) return x >= edge1 ? 1 : 0;
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function getCompiledRig(chapter: CinematicChapter, isMobile: boolean): CompiledChapterRig {
  const cache = isMobile ? mobileRigCache : desktopRigCache;
  let rig = cache.get(chapter.id);
  if (!rig) {
    const keyframes = isMobile ? chapter.mobileKeyframes : chapter.desktopKeyframes;
    const eyePts = keyframes.map((k) => new THREE.Vector3(k.position[0], k.position[1], k.position[2]));
    const tgtPts = keyframes.map((k) => new THREE.Vector3(k.target[0], k.target[1], k.target[2]));

    // Centripetal Catmull-Rom (alpha = 0.5) guarantees zero cusps or self-intersections
    const eyeCurve = new THREE.CatmullRomCurve3(eyePts, false, 'centripetal', 0.5);
    const targetCurve = new THREE.CatmullRomCurve3(tgtPts, false, 'centripetal', 0.5);
    rig = { eyeCurve, targetCurve, keyframes };
    cache.set(chapter.id, rig);
  }
  return rig;
}

function interpolateFov(keyframes: readonly CameraKeyframe[], u: number): number {
  if (keyframes.length === 0) return 34;
  if (keyframes.length === 1) return keyframes[0]!.fov;
  for (let i = 0; i < keyframes.length - 1; i++) {
    const a = keyframes[i]!;
    const b = keyframes[i + 1]!;
    if (u >= a.t && u <= b.t) {
      const span = Math.max(1e-5, b.t - a.t);
      const local = smootherstep(0, 1, (u - a.t) / span);
      return THREE.MathUtils.lerp(a.fov, b.fov, local);
    }
  }
  return keyframes[keyframes.length - 1]!.fov;
}

/**
 * Find the active chapter for any normalized global timeline progress in [0, 1].
 */
export function resolveChapterAtProgress(rawProgress: number): {
  chapter: CinematicChapter;
  chapterLocalT: number;
} {
  const p = Math.max(0, Math.min(1, rawProgress));
  for (let i = 0; i < CINEMATIC_CHAPTERS.length; i++) {
    const ch = CINEMATIC_CHAPTERS[i]!;
    const isLast = i === CINEMATIC_CHAPTERS.length - 1;
    if ((p >= ch.startProgress && p < ch.endProgress) || (isLast && p >= ch.startProgress)) {
      const span = Math.max(1e-5, ch.endProgress - ch.startProgress);
      const localT = Math.max(0, Math.min(1, (p - ch.startProgress) / span));
      return { chapter: ch, chapterLocalT: localT };
    }
  }
  const first = CINEMATIC_CHAPTERS[0]!;
  return { chapter: first, chapterLocalT: 0 };
}

export function resolveSubBeatAtLocalT(
  chapter: CinematicChapter,
  chapterLocalT: number,
): ChapterSubBeat {
  const t = Math.max(0, Math.min(1, chapterLocalT));
  for (let i = 0; i < chapter.subBeats.length; i++) {
    const beat = chapter.subBeats[i]!;
    const isLast = i === chapter.subBeats.length - 1;
    if ((t >= beat.startT && t < beat.endT) || (isLast && t >= beat.startT)) {
      return beat;
    }
  }
  return chapter.subBeats[0]!;
}

/**
 * Scale-portal seam boundaries where the underlying 3D specimen changes coordinate frames:
 * Ch 02 Full-Body -> Ch 03 Deep Brain (0.27) -> Ch 04 Living Heart (0.40) ->
 * Ch 05 Bloodstream/RBC (0.54) -> Ch 06 Oxyhemoglobin 2DN1 (0.66) ->
 * Ch 07 Nucleated Cell (0.77) -> Ch 08 B-DNA 1BNA (0.89).
 * Note: Ch 01 -> Ch 02 (0.13) is continuous in the SAME full-body coordinate frame -> NO seam veil!
 */
export const SCALE_PORTAL_SEAMS: readonly number[] = [0.27, 0.4, 0.54, 0.66, 0.77, 0.89];
const SEAM_HALF_WIDTH = 0.014;

export function computeScaleSeamVeil(progress: number): number {
  let maxVeil = 0;
  for (let i = 0; i < SCALE_PORTAL_SEAMS.length; i++) {
    const seam = SCALE_PORTAL_SEAMS[i]!;
    const dist = Math.abs(progress - seam);
    if (dist < SEAM_HALF_WIDTH) {
      const normalized = 1 - dist / SEAM_HALF_WIDTH;
      // Restrained optical veil peaking at 0.78 (never a harsh dead-black blink)
      const veil = smootherstep(0, 1, normalized) * 0.78;
      if (veil > maxVeil) maxVeil = veil;
    }
  }
  return maxVeil;
}

/**
 * Compute gimbal-free camera orientation quaternion from eye, target, and up hint.
 */
export function computeLookQuaternion(
  eye: THREE.Vector3,
  target: THREE.Vector3,
  up: THREE.Vector3,
  outQuat: THREE.Quaternion,
): THREE.Quaternion {
  _lookMat.lookAt(eye, target, up);
  outQuat.setFromRotationMatrix(_lookMat);
  return outQuat;
}

/**
 * Single authoritative deterministic evaluator mapping global progress `u in [0, 1]`
 * to arc-length-sampled centripetal Catmull-Rom camera pose, FOV, safe near/far planes,
 * active chapter/sub-beat, lighting, atmosphere, and scale-portal veil.
 */
export function evaluateTimeline(
  rawProgress: number,
  isMobile = false,
  reducedMotion = false,
): EvaluatedTimelineFrame {
  const globalProgress = Math.max(0, Math.min(1, rawProgress));
  const { chapter, chapterLocalT } = resolveChapterAtProgress(globalProgress);
  const subBeat = resolveSubBeatAtLocalT(chapter, chapterLocalT);

  let fov: number;
  if (reducedMotion) {
    const pose = isMobile ? chapter.reducedMotionPose.mobile : chapter.reducedMotionPose.desktop;
    _eye.set(pose.position[0], pose.position[1], pose.position[2]);
    _target.set(pose.target[0], pose.target[1], pose.target[2]);
    _up.set(pose.up?.[0] ?? 0, pose.up?.[1] ?? 1, pose.up?.[2] ?? 0);
    fov = pose.fov;
  } else {
    const rig = getCompiledRig(chapter, isMobile);
    // Arc-length uniform sampling (`getPointAt`) eliminates speed bursts across unequal control spacing
    // Preserve forward momentum through the middle, settle gently at each cut.
    const travel = chapterLocalT * 0.58 + smootherstep(0, 1, chapterLocalT) * 0.42;
    rig.eyeCurve.getPointAt(travel, _eye);
    rig.targetCurve.getPointAt(travel, _target);
    _up.set(0, 1, 0);
    fov = interpolateFov(rig.keyframes, travel);
  }

  if (!isMobile && (chapter.index === 5 || chapter.index === 7)) {
    // Keep the outer chains and terminal base pairs clear of the chapter rail.
    _eye.sub(_target).multiplyScalar(chapter.index === 7 ? 1.38 : 1.12).add(_target);
  }
  // Enforce collision-safe minimum clearance radius around anatomical focus target
  _offset.copy(_eye).sub(_target);
  if (isMobile) {
    // Reserve the bottom reading area without changing the world-space target.
    const opening = chapter.index === 0 ? 1 - smootherstep(0, 0.65, reducedMotion ? 0 : chapterLocalT) : 0;
    _offset.multiplyScalar(1.46 + 0.11 * opening);
    _eye.copy(_target).add(_offset);
  }
  const dist = _offset.length();
  if (dist < chapter.minClearanceRadius && dist > 1e-6) {
    _offset.multiplyScalar(chapter.minClearanceRadius / dist);
    _eye.copy(_target).add(_offset);
  }

  // Scale-appropriate depth precision keeping far / near <= 10,000 across all 8 biological scales
  const isMolecular = chapter.mode === 'molecular';
  const isMicro = chapter.mode === 'micro';
  const isDeepOrgan = chapter.mode === 'deep-organ';
  const near = isMolecular ? 0.05 : isMicro ? 0.05 : isDeepOrgan ? 0.002 : 0.015;
  const far = isMolecular ? 240 : isMicro ? 260 : isDeepOrgan ? 12 : 40;

  const scaleSeamVeil = computeScaleSeamVeil(globalProgress);

  return {
    globalProgress,
    chapter,
    chapterLocalT,
    subBeat,
    eye: [_eye.x, _eye.y, _eye.z],
    target: [_target.x, _target.y, _target.z],
    up: [_up.x, _up.y, _up.z],
    fov: Math.max(28, Math.min(46, fov)),
    near,
    far,
    lightingPreset: subBeat.lightingPreset ?? chapter.lightingPreset,
    atmosphereId: chapter.atmosphereId,
    scaleSeamVeil,
    pickingSuspended: scaleSeamVeil > 0.52,
  };
}
