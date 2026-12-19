import { useEffect, useRef } from 'react';
import { useCameraStore, type CameraPresetView } from '../../store/useCameraStore';
import { useLayerStore } from '../../store/useLayerStore';
import { useObservatoryStore } from '../../store/useObservatoryStore';
import { compassDomBridge } from '../viewer/CameraDirector';

const COMPASS_BUTTONS: readonly {
  axis: 'A' | 'P' | 'L' | 'R' | 'S' | 'I';
  preset: CameraPresetView;
  title: string;
  accentVar: string;
}[] = [
  { axis: 'A', preset: 'anterior', title: 'Anterior View (+Z)', accentVar: 'var(--accent-bio)' },
  { axis: 'P', preset: 'posterior', title: 'Posterior View (-Z)', accentVar: 'var(--ink-secondary)' },
  { axis: 'L', preset: 'left', title: 'Patient Anatomical Left (+X)', accentVar: 'var(--accent-cardio)' },
  { axis: 'R', preset: 'right', title: 'Patient Anatomical Right (-X)', accentVar: 'var(--ink-secondary)' },
  { axis: 'S', preset: 'superior', title: 'Superior Cranial View (+Y)', accentVar: 'var(--accent-neural)' },
  { axis: 'I', preset: 'reset', title: 'Reset Anterior Anatomical Pose', accentVar: 'var(--ink-tertiary)' },
];

/**
 * Single-context 3D-synced SVG Anatomical Orientation Compass.
 * Driven via direct DOM transforms from CameraDirector (0 React renders/frame, 0 extra WebGL canvases).
 * Strictly honors patient-centric axes (+X = Anatomical Left, +Z = Anterior, +Y = Superior).
 */
export function OrientationCompass() {
  const activeMode = useLayerStore((s) => s.activeMode);
  const requestPresetView = useCameraStore((s) => s.requestPresetView);
  const rightInspectorOpen = useObservatoryStore((s) => s.rightInspectorOpen);
  const focusMode = useObservatoryStore((s) => s.focusMode);

  const groupRefs = useRef<Record<'A' | 'P' | 'L' | 'R' | 'S' | 'I', SVGGElement | null>>({
    A: null,
    P: null,
    L: null,
    R: null,
    S: null,
    I: null,
  });
  const lineRefs = useRef<Record<'A' | 'P' | 'L' | 'R' | 'S' | 'I', SVGLineElement | null>>({
    A: null,
    P: null,
    L: null,
    R: null,
    S: null,
    I: null,
  });

  useEffect(() => {
    for (const ax of ['A', 'P', 'L', 'R', 'S', 'I'] as const) {
      compassDomBridge.nodes[ax] = {
        group: groupRefs.current[ax],
        line: lineRefs.current[ax],
      };
    }
    // Force immediate projection sync on next frame
    compassDomBridge.lastQx = 99;
    return () => {
      for (const ax of ['A', 'P', 'L', 'R', 'S', 'I'] as const) {
        compassDomBridge.nodes[ax] = { group: null, line: null };
      }
    };
  }, []);

  // Patient-centric anatomical directions (A/P/L/R/S/I) apply only to macro body & organ stages,
  // not to free-floating cellular, organelle, or molecular coordinate spaces.
  if (activeMode === 'micro' || activeMode === 'molecular') return null;

  const rightOffsetClass =
    !focusMode && rightInspectorOpen
      ? 'lg:right-[calc(var(--rail-right-width)+1.25rem)]'
      : 'lg:right-4';

  return (
    <div
      data-testid="orientation-compass"
      aria-label="Anatomical Orientation Compass"
      className={`pointer-events-auto fixed top-[calc(var(--header-height)+0.625rem)] right-3 hidden flex-col items-end gap-1.5 transition-[right] duration-300 md:flex ${rightOffsetClass}`}
      style={{ zIndex: 'var(--z-hud-chrome)' }}
    >
      <div
        className="flex items-center gap-2 rounded-full border py-1 pr-2.5 pl-1.5"
        style={{
          backgroundColor: 'var(--surface-panel)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <svg
          width="56"
          height="56"
          viewBox="0 0 56 56"
          role="img"
          aria-label="3D Anatomical Axes (+X Patient Left, +Y Superior, +Z Anterior)"
          className="shrink-0 overflow-visible"
        >
          <circle
            cx="28"
            cy="28"
            r="24"
            fill="none"
            stroke="var(--border-hairline)"
            strokeWidth="1"
          />
          <circle cx="28" cy="28" r="1.75" fill="var(--ink-tertiary)" />

          {COMPASS_BUTTONS.map((item) => (
            <line
              key={`line-${item.axis}`}
              ref={(el) => {
                lineRefs.current[item.axis] = el;
              }}
              x1="28"
              y1="28"
              x2="28"
              y2="28"
              stroke={item.accentVar}
              strokeWidth="1.15"
            />
          ))}

          {COMPASS_BUTTONS.map((item) => (
            <g
              key={item.axis}
              ref={(el) => {
                groupRefs.current[item.axis] = el;
              }}
              transform="translate(28, 28)"
              onClick={() => requestPresetView(item.preset)}
              style={{ cursor: 'pointer' }}
            >
              <circle
                r="7.5"
                fill="var(--surface-panel-solid)"
                stroke={item.accentVar}
                strokeWidth="1"
              />
              <text
                textAnchor="middle"
                dominantBaseline="central"
                fill="var(--ink-primary)"
                fontSize="8.5"
                fontFamily="var(--font-mono)"
                fontWeight="600"
              >
                {item.axis}
              </text>
            </g>
          ))}
        </svg>

        <div role="group" aria-label="Canonical Anatomical Camera Presets" className="grid grid-cols-2 gap-1">
          {(
            [
              ['anterior', 'Ant', 'Ant — Anterior View (+Z)'],
              ['posterior', 'Post', 'Post — Posterior View (-Z)'],
              ['left', 'Left', 'Left — Patient Anatomical Left (+X)'],
              ['right', 'Right', 'Right — Patient Anatomical Right (-X)'],
            ] as const
          ).map(([preset, label, title]) => (
            <button
              key={preset}
              type="button"
              title={title}
              aria-label={title}
              onClick={() => requestPresetView(preset)}
              className="tabular-telemetry flex min-h-6 min-w-6 items-center justify-center rounded px-1.5 py-1 text-[10px] font-medium transition-colors hover:bg-[var(--surface-control-hover)]"
              style={{ color: 'var(--ink-secondary)' }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
