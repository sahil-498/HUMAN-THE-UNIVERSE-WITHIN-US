import { create } from 'zustand';

export type CameraOwnershipMode = 'free-orbit' | 'transition' | 'scroll-timeline';

export type CameraPresetView =
  | 'anterior'
  | 'posterior'
  | 'left'
  | 'right'
  | 'superior'
  | 'reset';

export interface FocusBoundsRequest {
  center: [number, number, number];
  radius: number;
  seq: number;
}

export interface CameraPresetRequest {
  preset: CameraPresetView;
  seq: number;
}

export interface CameraState {
  ownershipMode: CameraOwnershipMode;
  focusRequest: FocusBoundsRequest | null;
  presetRequest: CameraPresetRequest | null;
  scrollTimelineProgress: number;

  setOwnershipMode: (mode: CameraOwnershipMode) => void;
  focusBounds: (boundsMin: readonly [number, number, number], boundsMax: readonly [number, number, number]) => void;
  focusSphere: (center: [number, number, number], radius: number) => void;
  requestPresetView: (preset: CameraPresetView) => void;
  setScrollTimelineProgress: (progress: number) => void;
}

let requestSeq = 1;

export const useCameraStore = create<CameraState>((set) => ({
  ownershipMode: 'free-orbit',
  focusRequest: null,
  presetRequest: null,
  scrollTimelineProgress: 0,

  setOwnershipMode: (mode) => set({ ownershipMode: mode }),

  focusBounds: (boundsMin, boundsMax) => {
    const cx = (boundsMin[0] + boundsMax[0]) * 0.5;
    const cy = (boundsMin[1] + boundsMax[1]) * 0.5;
    const cz = (boundsMin[2] + boundsMax[2]) * 0.5;
    const dx = boundsMax[0] - boundsMin[0];
    const dy = boundsMax[1] - boundsMin[1];
    const dz = boundsMax[2] - boundsMin[2];
    const radius = Math.max(0.012, Math.hypot(dx, dy, dz) * 0.5);

    set({
      ownershipMode: 'transition',
      focusRequest: {
        center: [cx, cy, cz],
        radius,
        seq: requestSeq++,
      },
    });
  },

  focusSphere: (center, radius) =>
    set({
      ownershipMode: 'transition',
      focusRequest: {
        center,
        radius: Math.max(0.012, radius),
        seq: requestSeq++,
      },
    }),

  requestPresetView: (preset) =>
    set({
      ownershipMode: 'transition',
      presetRequest: {
        preset,
        seq: requestSeq++,
      },
    }),

  setScrollTimelineProgress: (progress) =>
    set({ scrollTimelineProgress: Math.max(0, Math.min(1, progress)) }),
}));
