import type { QualityProfile } from '../store/useLayerStore';

export type QualityMode = 'auto' | 'low' | 'balanced' | 'high';

export interface AdaptiveQualityConfig {
  downgradeP95Ms: number;
  upgradeP95Ms: number;
  downgradeSustainMs: number;
  upgradeSustainMs: number;
  cooldownMs: number;
}

export const DEFAULT_ADAPTIVE_CONFIG: AdaptiveQualityConfig = {
  downgradeP95Ms: 22.0,
  upgradeP95Ms: 15.5,
  downgradeSustainMs: 1500,
  upgradeSustainMs: 4000,
  cooldownMs: 3500,
};

export interface AdaptiveQualityState {
  currentTier: QualityProfile;
  lastTransitionAt: number;
  highLoadSince: number | null;
  lowLoadSince: number | null;
}

export function createAdaptiveQualityState(initialTier: QualityProfile): AdaptiveQualityState {
  return {
    currentTier: initialTier,
    lastTransitionAt: 0,
    highLoadSince: null,
    lowLoadSince: null,
  };
}

export function resolveExplicitQualityProfile(mode: QualityMode): QualityProfile | null {
  switch (mode) {
    case 'low':
      return 'mobile';
    case 'balanced':
      return 'balanced';
    case 'high':
      return 'desktop-high';
    default:
      return null;
  }
}

export function getDprCeilingForProfile(profile: QualityProfile): number {
  switch (profile) {
    case 'mobile':
      return 1.1;
    case 'balanced':
      return 1.35;
    case 'desktop-high':
      return 2.0;
  }
}

/**
 * Evaluates sustained P95 frame times with hysteresis and cooldown to prevent rapid
 * resolution/shader oscillation on integrated GPUs.
 */
export function evaluateAdaptiveQualityStep(
  state: AdaptiveQualityState,
  p95Ms: number,
  nowMs: number,
  config: AdaptiveQualityConfig = DEFAULT_ADAPTIVE_CONFIG,
): QualityProfile | null {
  if (nowMs - state.lastTransitionAt < config.cooldownMs) {
    return null;
  }

  // Check downgrade trigger (sustained high frame time)
  if (p95Ms > config.downgradeP95Ms) {
    state.lowLoadSince = null;
    if (state.highLoadSince === null) {
      state.highLoadSince = nowMs;
      return null;
    }
    if (nowMs - state.highLoadSince >= config.downgradeSustainMs) {
      const nextTier: QualityProfile | null =
        state.currentTier === 'desktop-high'
          ? 'balanced'
          : state.currentTier === 'balanced'
            ? 'mobile'
            : null;
      if (nextTier) {
        state.currentTier = nextTier;
        state.lastTransitionAt = nowMs;
        state.highLoadSince = null;
        return nextTier;
      }
    }
    return null;
  }

  state.highLoadSince = null;

  // Check upgrade trigger (sustained headroom)
  if (p95Ms < config.upgradeP95Ms) {
    if (state.lowLoadSince === null) {
      state.lowLoadSince = nowMs;
      return null;
    }
    if (nowMs - state.lowLoadSince >= config.upgradeSustainMs) {
      const nextTier: QualityProfile | null =
        state.currentTier === 'mobile'
          ? 'balanced'
          : state.currentTier === 'balanced'
            ? 'desktop-high'
            : null;
      if (nextTier) {
        state.currentTier = nextTier;
        state.lastTransitionAt = nowMs;
        state.lowLoadSince = null;
        return nextTier;
      }
    }
    return null;
  }

  state.lowLoadSince = null;
  return null;
}
