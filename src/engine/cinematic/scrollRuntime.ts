import type Lenis from 'lenis';
import * as THREE from 'three';
import type { EvaluatedTimelineFrame } from './types';

export interface ReDockPose {
  active: boolean;
  elapsed: number;
  duration: number;
  startPos: THREE.Vector3;
  startTarget: THREE.Vector3;
  startQuat: THREE.Quaternion;
  startFov: number;
}

/**
 * Zero-GC mutable runtime bridge for 60–120 FPS cinematic scroll choreography.
 * Continuous progress (`0.000 -> 1.000`) NEVER enters React `useState`; it is damped
 * inside R3F `useFrame` and pushed directly to DOM progress indicators via refs.
 */
export interface ScrollRuntimeBridge {
  rawProgress: number;
  smoothedProgress: number;
  velocity: number;
  lastChapterId: string;
  lastSubBeatId: string;
  lastAppliedProgress: number;
  /** Single per-frame evaluated timeline cache shared by CameraDirector & AnatomyCanvas. */
  currentFrame: EvaluatedTimelineFrame | null;
  lenis: Lenis | null;
  reDock: ReDockPose;
  /** Direct DOM bridges (updated at 60Hz with zero React renders!) */
  progressBarEl: HTMLDivElement | null;
  progressPctEl: HTMLSpanElement | null;
  seamVeilEl: HTMLDivElement | null;
  /** Latest pointer NDC for restrained cinematic micro-parallax */
  pointerNdcX: number;
  pointerNdcY: number;
  /** Render-counter telemetry for proving zero per-frame React renders during scroll */
  scrollEventCount: number;
  discreteReactCommits: number;
}

export const scrollRuntime: ScrollRuntimeBridge = {
  rawProgress: 0,
  smoothedProgress: 0,
  velocity: 0,
  lastChapterId: 'architecture-of-life',
  lastSubBeatId: 'arch-hero',
  lastAppliedProgress: -1,
  currentFrame: null,
  lenis: null,
  reDock: {
    active: false,
    elapsed: 0,
    duration: 0.65,
    startPos: new THREE.Vector3(),
    startTarget: new THREE.Vector3(),
    startQuat: new THREE.Quaternion(),
    startFov: 34,
  },
  progressBarEl: null,
  progressPctEl: null,
  seamVeilEl: null,
  pointerNdcX: 0,
  pointerNdcY: 0,
  scrollEventCount: 0,
  discreteReactCommits: 0,
};

export function syncScrollDomIndicators(progress: number, seamVeilOpacity: number): void {
  if (scrollRuntime.progressBarEl) {
    scrollRuntime.progressBarEl.style.transform = `scaleY(${Math.max(0.01, Math.min(1, progress)).toFixed(4)})`;
  }
  if (scrollRuntime.progressPctEl) {
    scrollRuntime.progressPctEl.textContent = `${Math.round(progress * 100)}%`;
  }
  if (scrollRuntime.seamVeilEl) {
    scrollRuntime.seamVeilEl.style.opacity = seamVeilOpacity.toFixed(3);
  }
}

export function setScrollProgressImmediate(progress: number): void {
  const clamped = Math.max(0, Math.min(1, progress));
  scrollRuntime.rawProgress = clamped;
  scrollRuntime.smoothedProgress = clamped;
  scrollRuntime.velocity = 0;
  syncScrollDomIndicators(clamped, 0);
}
