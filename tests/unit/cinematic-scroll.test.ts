import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AssetBundleEntry } from '../../src/data/schema';
import {
  getPreloadStatus,
  preloadBundlesForChapter,
  resetPreloadCacheForTests,
} from '../../src/engine/cinematic/assetPreloader';
import {
  CINEMATIC_CHAPTERS,
  getChapterLandingProgress,
  resolveChapterByIdOrAlias,
} from '../../src/engine/cinematic/chapters';
import {
  scrollRuntime,
  setScrollProgressImmediate,
} from '../../src/engine/cinematic/scrollRuntime';
import {
  computeLookQuaternion,
  computeScaleSeamVeil,
  evaluateTimeline,
  resolveChapterAtProgress,
  smootherstep,
} from '../../src/engine/cinematic/timelineEvaluator';
import { stepPhysiologyClock } from '../../src/engine/physiology/PhysiologyClock';
import { useNarrativeStore } from '../../src/store/useNarrativeStore';

describe('Mission 04: Cinematic Timeline Engine, Splines & Chapter Boundaries', () => {
  it('tiles all 8 chapters contiguously across [0, 1] with deterministic forward & reverse resolution', () => {
    expect(CINEMATIC_CHAPTERS.length).toBe(8);
    expect(CINEMATIC_CHAPTERS[0]!.startProgress).toBe(0);
    expect(CINEMATIC_CHAPTERS[CINEMATIC_CHAPTERS.length - 1]!.endProgress).toBe(1);

    for (let i = 0; i < CINEMATIC_CHAPTERS.length - 1; i++) {
      expect(CINEMATIC_CHAPTERS[i]!.endProgress).toBeCloseTo(
        CINEMATIC_CHAPTERS[i + 1]!.startProgress,
        6,
      );
    }

    // Forward & reverse sweep produce identical deterministic chapter & camera evaluation
    const samples = [0, 0.06, 0.13, 0.22, 0.27, 0.34, 0.4, 0.48, 0.54, 0.62, 0.66, 0.72, 0.77, 0.84, 0.89, 0.96, 1.0];
    const forward = samples.map((p) => evaluateTimeline(p, false, false));
    const reverse = [...samples].reverse().map((p) => evaluateTimeline(p, false, false)).reverse();

    for (let i = 0; i < samples.length; i++) {
      expect(forward[i]!.chapter.id).toBe(reverse[i]!.chapter.id);
      expect(forward[i]!.subBeat.id).toBe(reverse[i]!.subBeat.id);
      expect(forward[i]!.eye[0]).toBeCloseTo(reverse[i]!.eye[0], 5);
      expect(forward[i]!.eye[1]).toBeCloseTo(reverse[i]!.eye[1], 5);
      expect(forward[i]!.eye[2]).toBeCloseTo(reverse[i]!.eye[2], 5);
    }

    expect(resolveChapterAtProgress(0.05).chapter.id).toBe('architecture-of-life');
    expect(resolveChapterAtProgress(0.2).chapter.id).toBe('beneath-the-surface');
    expect(resolveChapterAtProgress(0.34).chapter.id).toBe('electrical-universe');
    expect(resolveChapterAtProgress(0.46).chapter.id).toBe('rhythm-of-life');
    expect(resolveChapterAtProgress(0.6).chapter.id).toBe('into-the-bloodstream');
    expect(resolveChapterAtProgress(0.72).chapter.id).toBe('oxygen-carrier');
    expect(resolveChapterAtProgress(0.82).chapter.id).toBe('cellular-universe');
    expect(resolveChapterAtProgress(0.95).chapter.id).toBe('code-within');
  });

  it('maintains safe FOV, far/near depth precision <= 10,000, collision clearance, gimbal-free quaternions & responsive portrait framing', () => {
    const q = new THREE.Quaternion();
    const eye = new THREE.Vector3();
    const target = new THREE.Vector3();
    const up = new THREE.Vector3();

    for (let i = 0; i <= 100; i++) {
      const p = i / 100;
      const desktop = evaluateTimeline(p, false, false);
      const mobile = evaluateTimeline(p, true, false);

      for (const frame of [desktop, mobile]) {
        expect(frame.fov).toBeGreaterThanOrEqual(28);
        expect(frame.fov).toBeLessThanOrEqual(46);
        expect(frame.far / frame.near).toBeLessThanOrEqual(10_000);

        eye.fromArray(frame.eye);
        target.fromArray(frame.target);
        up.fromArray(frame.up);
        const dist = eye.distanceTo(target);
        expect(dist).toBeGreaterThanOrEqual(frame.chapter.minClearanceRadius - 1e-4);

        computeLookQuaternion(eye, target, up, q);
        expect(Number.isFinite(q.x) && Number.isFinite(q.y) && Number.isFinite(q.z) && Number.isFinite(q.w)).toBe(true);
        expect(q.length()).toBeCloseTo(1.0, 4);
      }

      // Portrait mobile cameras maintain wider clearance distance than desktop cameras at every beat
      const dDesktop = new THREE.Vector3(...desktop.eye).distanceTo(new THREE.Vector3(...desktop.target));
      const dMobile = new THREE.Vector3(...mobile.eye).distanceTo(new THREE.Vector3(...mobile.target));
      expect(dMobile).toBeGreaterThan(dDesktop * 1.08);
    }

    // Optical seam veil peaks smoothly only at scale-portal transitions (0.27, 0.40, 0.54, 0.66, 0.77, 0.89) and stays 0 at Ch 01->02 (0.13)
    expect(computeScaleSeamVeil(0.13)).toBe(0);
    expect(computeScaleSeamVeil(0.27)).toBeGreaterThan(0.7);
    expect(computeScaleSeamVeil(0.4)).toBeGreaterThan(0.7);
    expect(computeScaleSeamVeil(0.54)).toBeGreaterThan(0.7);
    expect(computeScaleSeamVeil(0.66)).toBeGreaterThan(0.7);
    expect(computeScaleSeamVeil(0.77)).toBeGreaterThan(0.7);
    expect(computeScaleSeamVeil(0.89)).toBeGreaterThan(0.7);
    expect(computeScaleSeamVeil(0.33)).toBe(0);
    expect(smootherstep(0, 1, 0)).toBe(0);
    expect(smootherstep(0, 1, 0.5)).toBe(0.5);
    expect(smootherstep(0, 1, 1)).toBe(1);
  });

  it('locks onto stable stationary camera viewpoints under prefers-reduced-motion: reduce', () => {
    for (const ch of CINEMATIC_CHAPTERS) {
      const span = ch.endProgress - ch.startProgress;
      const early = evaluateTimeline(ch.startProgress + span * 0.15, false, true);
      const late = evaluateTimeline(ch.startProgress + span * 0.85, false, true);

      expect(early.eye).toEqual(late.eye);
      expect(early.target).toEqual(late.target);
      expect(early.fov).toBe(late.fov);
    }
  });
});

describe('Mission 04: Narrative State Machine, Restoration, Physiology Independence & Race-Safe Preloading', () => {
  afterEach(() => {
    resetPreloadCacheForTests();
    vi.restoreAllMocks();
  });

  it('manages HERO -> NARRATIVE_RAIL -> FREE_INSPECT -> RE_DOCKING -> chapter jumps & preserves saved progress', () => {
    const nar = useNarrativeStore.getState();

    expect(resolveChapterByIdOrAlias('#rhythm-of-life')?.id).toBe('rhythm-of-life');
    expect(resolveChapterByIdOrAlias('chapter-4')?.id).toBe('oxygen-carrier');
    expect(resolveChapterByIdOrAlias('#universe-within')?.id).toBe('oxygen-carrier');
    expect(resolveChapterByIdOrAlias('#code-within')?.id).toBe('code-within');

    const jumped = nar.jumpToChapter('rhythm-of-life', true);
    expect(jumped).toBe(true);
    const heartLanding = getChapterLandingProgress(resolveChapterByIdOrAlias('rhythm-of-life')!);
    expect(useNarrativeStore.getState().activeChapterId).toBe('rhythm-of-life');
    expect(useNarrativeStore.getState().narrativeMode).toBe('NARRATIVE_RAIL');
    expect(scrollRuntime.smoothedProgress).toBeCloseTo(heartLanding, 4);

    // Detach into FREE_INSPECT preserves exact narrative progress
    useNarrativeStore.getState().enterFreeInspect();
    expect(useNarrativeStore.getState().narrativeMode).toBe('FREE_INSPECT');
    expect(useNarrativeStore.getState().savedJourneyProgress).toBeCloseTo(heartLanding, 4);

    // Resuming enters RE_DOCKING smoothly
    useNarrativeStore.getState().resumeJourney();
    expect(useNarrativeStore.getState().narrativeMode).toBe('RE_DOCKING');

    // User manual pause preference is preserved
    useNarrativeStore.getState().setUserPausedCardiac(true);
    expect(useNarrativeStore.getState().userPausedCardiac).toBe(true);
    useNarrativeStore.getState().setUserPausedCardiac(false);

    // Reversing scroll timeline NEVER reverses PhysiologyClock forward phase
    const pBefore = stepPhysiologyClock(0.04, true, 1.0, 72).state.phase;
    setScrollProgressImmediate(0.68); // scrub backward in Chapter 04
    const pAfter = stepPhysiologyClock(0.04, true, 1.0, 72).state.phase;
    expect(pAfter).toBeGreaterThan(pBefore);

    // Reset back to chapter 1
    useNarrativeStore.getState().jumpToChapter('architecture-of-life', true);
  });

  it('cancels stale in-flight chapter preloads cleanly on rapid multi-chapter scrubbing', async () => {
    const signals = new Map<string, AbortSignal>();
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string, init?: RequestInit) => {
        if (init?.signal) signals.set(url, init.signal);
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        });
      }),
    );

    const mockBundle = (id: string, url: string) =>
      ({ bundleId: id, url } as unknown as AssetBundleEntry);

    const bundleById = new Map<string, AssetBundleEntry>([
      ['hra-brain-male', mockBundle('hra-brain-male', '/assets/models/organs/hra-brain-male.glb')],
      ['hra-heart-male', mockBundle('hra-heart-male', '/assets/models/organs/hra-heart-male.glb')],
      ['molecular-hemoglobin-2dn1', mockBundle('molecular-hemoglobin-2dn1', '/assets/models/molecular/molecular-hemoglobin-2dn1.glb')],
    ]);

    // Visitor enters Ch 02 -> starts preloading Deep Brain
    preloadBundlesForChapter(['hra-brain-male'], bundleById, ['atlas-skeletal']);
    expect(getPreloadStatus('hra-brain-male')).toBe('preloading');
    expect(signals.get('/assets/models/organs/hra-brain-male.glb')?.aborted).toBe(false);

    // Visitor rapidly scrubs ahead to Ch 04 -> Deep Brain preload must abort cleanly while Molecular starts!
    preloadBundlesForChapter(['molecular-hemoglobin-2dn1'], bundleById, ['hra-heart-male']);
    expect(signals.get('/assets/models/organs/hra-brain-male.glb')?.aborted).toBe(true);
    expect(getPreloadStatus('hra-brain-male')).toBe('aborted');
    expect(getPreloadStatus('molecular-hemoglobin-2dn1')).toBe('preloading');
  });
});
