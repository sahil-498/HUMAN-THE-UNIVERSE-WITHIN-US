import {
  Activity,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Droplets,
  Eye,
  Heart,
  Layers,
  Pause,
  Play,
  RotateCcw,
  Scissors,
  Tag,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CARDIAC_LIMITATIONS,
  CARDIAC_MAX_BPM,
  CARDIAC_MIN_BPM,
  CARDIAC_PHASE_METADATA,
  CARDIAC_SOURCES,
  evaluateCardiacCycle,
  getCardiacPhaseBoundaries,
} from '../../engine/physiology/cardiacModel';
import { PHYSIOLOGY_MODULE_REGISTRY } from '../../engine/physiology/registry';
import { physiologyRuntime } from '../../engine/physiology/PhysiologyClock';
import { useLayerStore } from '../../store/useLayerStore';
import { useObservatoryStore } from '../../store/useObservatoryStore';
import { useSimulationStore } from '../../store/useSimulationStore';
import { launchPhysiologyStudio } from '../../engine/physiology/studioLauncher';
import { HumanLiveSystemBar } from './HumanLiveSystemBar';

const SPEED_PRESETS = [0.25, 0.5, 1.0, 1.5] as const;
const WIGGERS_WIDTH = 284;
const WIGGERS_HEIGHT = 84;

function buildWiggersPaths(bpm: number) {
  const samples = 84;
  const lvPressPts: string[] = [];
  const aoPressPts: string[] = [];
  const lvVolPts: string[] = [];
  const ecgPts: string[] = [];

  for (let i = 0; i <= samples; i++) {
    const p = i / samples;
    const st = evaluateCardiacCycle(p >= 1 ? 0.9999 : p, bpm);
    const x = (p * WIGGERS_WIDTH).toFixed(1);

    // Upper band y in [8, 56] for pressure & volume
    const yLvP = (56 - st.lvPressureNorm * 46).toFixed(1);
    const yAoP = (56 - st.aorticPressureNorm * 46).toFixed(1);
    const yVol = (56 - st.lvVolumeNorm * 42).toFixed(1);
    // Lower baseline band y in [64, 80] for qualitative ECG envelope
    const yEcg = (75 - st.ecgNorm * 13).toFixed(1);

    lvPressPts.push(`${x},${yLvP}`);
    aoPressPts.push(`${x},${yAoP}`);
    lvVolPts.push(`${x},${yVol}`);
    ecgPts.push(`${x},${yEcg}`);
  }

  return {
    lvPress: lvPressPts.join(' '),
    aoPress: aoPressPts.join(' '),
    lvVol: lvVolPts.join(' '),
    ecg: ecgPts.join(' '),
    bounds: getCardiacPhaseBoundaries(bpm),
  };
}

export interface CardiacControlPanelBodyProps {
  compact?: boolean;
}

/**
 * Shared Living Heart Physiology Control Body used by both the desktop left-rail
 * Cardiac Studio Console and the mobile snap-point bottom sheet.
 */
export function CardiacControlPanelBody({ compact = false }: CardiacControlPanelBodyProps) {
  const playing = useSimulationStore((s) => s.playing);
  const phase = useSimulationStore((s) => s.phase);
  const activePhaseId = useSimulationStore((s) => s.activePhaseId);
  const playbackSpeed = useSimulationStore((s) => s.playbackSpeed);
  const heartRateBpm = useSimulationStore((s) => s.heartRateBpm);
  const showBloodFlow = useSimulationStore((s) => s.showBloodFlow);
  const showValvesOnly = useSimulationStore((s) => s.showValvesOnly);
  const showInternalView = useSimulationStore((s) => s.showInternalView);
  const showAnatomyLabels = useSimulationStore((s) => s.showAnatomyLabels);

  const togglePlaying = useSimulationStore((s) => s.togglePlaying);
  const setPlaying = useSimulationStore((s) => s.setPlaying);
  const setPlaybackSpeed = useSimulationStore((s) => s.setPlaybackSpeed);
  const seekPhase = useSimulationStore((s) => s.seekPhase);
  const restart = useSimulationStore((s) => s.restart);
  const setHeartRateBpm = useSimulationStore((s) => s.setHeartRateBpm);
  const setShowBloodFlow = useSimulationStore((s) => s.setShowBloodFlow);
  const setShowValvesOnly = useSimulationStore((s) => s.setShowValvesOnly);
  const setShowInternalView = useSimulationStore((s) => s.setShowInternalView);
  const setShowAnatomyLabels = useSimulationStore((s) => s.setShowAnatomyLabels);

  const clipping = useLayerStore((s) => s.clipping);
  const setClippingEnabled = useLayerStore((s) => s.setClippingEnabled);
  const setClippingAxis = useLayerStore((s) => s.setClippingAxis);
  const reducedMotion = useLayerStore((s) => s.reducedMotion);

  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [sliderPhase, setSliderPhase] = useState(phase);
  const playheadRef = useRef<SVGLineElement>(null);
  const pctRef = useRef<HTMLSpanElement>(null);

  // Sync slider when store phase changes (pause/seek/restart)
  useEffect(() => {
    setSliderPhase(phase);
  }, [phase]);

  // Connect zero-GC 60Hz DOM playhead bridge
  useEffect(() => {
    physiologyRuntime.wiggersPlayheadEl = playheadRef.current;
    physiologyRuntime.wiggersWidth = WIGGERS_WIDTH;
    physiologyRuntime.phasePctEl = pctRef.current;

    if (playheadRef.current) {
      const x = (physiologyRuntime.phase * WIGGERS_WIDTH).toFixed(2);
      playheadRef.current.setAttribute('x1', x);
      playheadRef.current.setAttribute('x2', x);
    }
    if (pctRef.current) {
      pctRef.current.textContent = `${Math.round(physiologyRuntime.phase * 100)}%`;
    }

    return () => {
      if (physiologyRuntime.wiggersPlayheadEl === playheadRef.current) {
        physiologyRuntime.wiggersPlayheadEl = null;
      }
      if (physiologyRuntime.phasePctEl === pctRef.current) {
        physiologyRuntime.phasePctEl = null;
      }
    };
  }, []);

  const wiggers = useMemo(() => buildWiggersPaths(heartRateBpm), [heartRateBpm]);
  const phaseMeta = CARDIAC_PHASE_METADATA[activePhaseId];
  const activeDeepOrganBundleId = useLayerStore((s) => s.activeDeepOrganBundleId);
  const activeLiveModules = useMemo(
    () => Object.values(PHYSIOLOGY_MODULE_REGISTRY).filter((m) => m.status === 'active' && m.id !== 'cellular'),
    [],
  );

  const handleScrub = (nextPhase: number) => {
    if (playing) setPlaying(false);
    setSliderPhase(nextPhase);
    seekPhase(nextPhase);
  };

  const handleWiggersPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const p = Math.max(0, Math.min(0.995, (e.clientX - rect.left) / rect.width));
    handleScrub(p);
  };

  return (
    <div
      className={`observatory-scroll flex-1 space-y-3.5 overflow-y-auto text-xs ${
        compact ? 'p-3.5' : 'px-3.5 py-3'
      }`}
    >
      {/* Active Phase & Valve Readout */}
      <div
        className="rounded-lg border p-2.5"
        style={{
          backgroundColor: 'var(--surface-panel-subtle)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{
                backgroundColor:
                  activePhaseId === 'ventricular_ejection'
                    ? 'var(--accent-cardio)'
                    : activePhaseId === 'atrial_systole'
                      ? 'var(--accent-neural)'
                      : 'var(--accent-bio)',
              }}
            />
            <span
              data-testid="cardiac-phase-label"
              className="text-sm font-semibold leading-snug"
              style={{ color: 'var(--ink-primary)' }}
            >
              {phaseMeta.label}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {phaseMeta.heartSound && (
              <span
                className="tabular-telemetry rounded px-1.5 py-0.5 text-[10px] font-semibold"
                style={{
                  backgroundColor: 'var(--accent-neural-surface)',
                  color: 'var(--accent-neural)',
                }}
              >
                {phaseMeta.heartSound}
              </span>
            )}
            <span
              ref={pctRef}
              data-testid="cardiac-phase-pct"
              className="tabular-telemetry text-[11px]"
              style={{ color: 'var(--ink-tertiary)' }}
            >
              {Math.round(sliderPhase * 100)}%
            </span>
          </div>
        </div>

        <p className="mt-1.5 text-[11px] leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
          {phaseMeta.description}
        </p>

        <div className="mt-2 grid grid-cols-2 gap-1.5 text-[10px]">
          <div
            className="flex items-center justify-between rounded border px-2 py-1"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <span style={{ color: 'var(--ink-tertiary)' }}>AV Valves</span>
            <span
              data-testid="cardiac-av-state"
              className="font-medium"
              style={{
                color:
                  phaseMeta.avValveState === 'Open' ? 'var(--accent-bio)' : 'var(--ink-secondary)',
              }}
            >
              {phaseMeta.avValveState}
            </span>
          </div>
          <div
            className="flex items-center justify-between rounded border px-2 py-1"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <span style={{ color: 'var(--ink-tertiary)' }}>Semilunar</span>
            <span
              data-testid="cardiac-sl-state"
              className="font-medium"
              style={{
                color:
                  phaseMeta.semilunarValveState === 'Open'
                    ? 'var(--accent-cardio)'
                    : 'var(--ink-secondary)',
              }}
            >
              {phaseMeta.semilunarValveState}
            </span>
          </div>
        </div>
      </div>

      {/* Transport Controls: Play/Pause, Restart, Playback Speed */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="cardiac-play-toggle"
            aria-pressed={playing}
            onClick={togglePlaying}
            className="obs-btn-primary touch-target flex-1 py-1.5 text-xs"
          >
            {playing ? (
              <>
                <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Play Cycle</span>
              </>
            )}
          </button>

          <button
            type="button"
            data-testid="cardiac-restart-btn"
            aria-label="Restart cardiac cycle at 0%"
            title="Restart cardiac cycle"
            onClick={() => {
              restart();
              setSliderPhase(0);
            }}
            className="obs-btn touch-target px-2.5 py-1.5"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Restart</span>
          </button>
        </div>

        {/* Playback Speed Multiplier */}
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px]" style={{ color: 'var(--ink-tertiary)' }}>
            Playback Speed
          </span>
          <div className="flex items-center gap-1" role="group" aria-label="Playback speed">
            {SPEED_PRESETS.map((spd) => {
              const active = Math.abs(playbackSpeed - spd) < 0.01;
              return (
                <button
                  key={spd}
                  type="button"
                  data-testid={`cardiac-speed-${spd}`}
                  aria-pressed={active}
                  onClick={() => setPlaybackSpeed(spd)}
                  className="tabular-telemetry rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--accent-bio-surface)' : 'var(--surface-control)',
                    color: active ? 'var(--accent-bio)' : 'var(--ink-secondary)',
                  }}
                >
                  {spd}×
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Synchronized Qualitative Wiggers Diagram & Timeline Scrubber */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[10px]">
          <span className="font-medium" style={{ color: 'var(--ink-secondary)' }}>
            Qualitative Wiggers Cycle
          </span>
          <span style={{ color: 'var(--ink-tertiary)' }}>Click or scrub timeline</span>
        </div>

        <div
          className="overflow-hidden rounded-lg border p-1.5"
          style={{
            backgroundColor: 'var(--surface-void)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <svg
            viewBox={`0 0 ${WIGGERS_WIDTH} ${WIGGERS_HEIGHT}`}
            className="h-[84px] w-full cursor-pointer select-none"
            role="img"
            aria-label="Qualitative educational Wiggers cardiac cycle diagram showing left ventricular pressure, aortic pressure, ventricular volume, and ECG envelope"
            onPointerDown={handleWiggersPointerDown}
          >
            {/* Subtle phase boundary guides */}
            {[
              wiggers.bounds.tAtrialEnd,
              wiggers.bounds.tIsovolContractEnd,
              wiggers.bounds.tEjectionEnd,
              wiggers.bounds.tIsovolRelaxEnd,
            ].map((t, idx) => (
              <line
                key={idx}
                x1={(t * WIGGERS_WIDTH).toFixed(1)}
                y1="2"
                x2={(t * WIGGERS_WIDTH).toFixed(1)}
                y2={WIGGERS_HEIGHT - 2}
                stroke="var(--border-hairline)"
                strokeWidth="1"
                strokeDasharray="2 2"
              />
            ))}

            {/* Baseline separator between pressure/volume and ECG */}
            <line
              x1="0"
              y1="61"
              x2={WIGGERS_WIDTH}
              y2="61"
              stroke="var(--border-hairline)"
              strokeWidth="0.75"
            />

            {/* Aortic Pressure (qualitative dashed neural gold) */}
            <polyline
              fill="none"
              stroke="var(--accent-neural)"
              strokeWidth="1.2"
              strokeDasharray="3 2"
              strokeOpacity="0.82"
              points={wiggers.aoPress}
            />

            {/* LV Volume (qualitative bioluminescent teal) */}
            <polyline
              fill="none"
              stroke="var(--accent-bio)"
              strokeWidth="1.25"
              strokeOpacity="0.82"
              points={wiggers.lvVol}
            />

            {/* LV Pressure (qualitative crimson) */}
            <polyline
              fill="none"
              stroke="var(--accent-cardio)"
              strokeWidth="1.65"
              points={wiggers.lvPress}
            />

            {/* Qualitative ECG envelope */}
            <polyline
              fill="none"
              stroke="var(--ink-secondary)"
              strokeWidth="1.1"
              points={wiggers.ecg}
            />

            {/* 60Hz Direct-DOM Sweeping Playhead */}
            <line
              ref={playheadRef}
              data-testid="wiggers-playhead"
              x1="0"
              y1="0"
              x2="0"
              y2={WIGGERS_HEIGHT}
              stroke="var(--ink-primary)"
              strokeWidth="1.4"
            />
          </svg>

          <div
            className="mt-1 flex flex-wrap items-center justify-between gap-2 px-1 text-[9px]"
            style={{ color: 'var(--ink-tertiary)' }}
          >
            <span className="inline-flex items-center gap-1">
              <span className="h-1.5 w-2.5 rounded-sm" style={{ backgroundColor: 'var(--accent-cardio)' }} />
              LV Press.
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-1.5 w-2.5 rounded-sm" style={{ backgroundColor: 'var(--accent-neural)' }} />
              Aortic
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-1.5 w-2.5 rounded-sm" style={{ backgroundColor: 'var(--accent-bio)' }} />
              LV Vol.
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-1.5 w-2.5 rounded-sm" style={{ backgroundColor: 'var(--ink-secondary)' }} />
              ECG
            </span>
          </div>
        </div>

        {/* Accessible Range Scrubber */}
        <input
          type="range"
          min={0}
          max={0.995}
          step={0.005}
          value={sliderPhase}
          aria-label="Cardiac cycle phase timeline"
          data-testid="cardiac-timeline-slider"
          onChange={(e) => handleScrub(Number(e.target.value))}
          className="human-range"
        />
      </div>

      {/* Educational Heart-Rate Control */}
      <div className="space-y-1">
        <div className="flex items-center justify-between text-[11px]">
          <label htmlFor="cardiac-bpm-range" style={{ color: 'var(--ink-secondary)' }}>
            Heart Rate (Model)
          </label>
          <span
            data-testid="cardiac-bpm-value"
            className="tabular-telemetry font-medium"
            style={{ color: 'var(--ink-primary)' }}
          >
            {heartRateBpm} BPM
          </span>
        </div>
        <input
          id="cardiac-bpm-range"
          type="range"
          min={CARDIAC_MIN_BPM}
          max={CARDIAC_MAX_BPM}
          step={1}
          value={heartRateBpm}
          data-testid="cardiac-bpm-slider"
          onChange={(e) => setHeartRateBpm(Number(e.target.value))}
          className="human-range"
        />
        <p className="text-[10px] leading-snug" style={{ color: 'var(--ink-tertiary)' }}>
          Educational timing model ({CARDIAC_MIN_BPM}–{CARDIAC_MAX_BPM} BPM); adjusting rate or speed is not a clinical hemodynamic simulation.
        </p>
      </div>

      {/* Anatomical & Flow Visualization Controls */}
      <div className="space-y-2 border-t pt-3" style={{ borderColor: 'var(--border-hairline)' }}>
        <div className="text-[10px] font-medium" style={{ color: 'var(--ink-tertiary)' }}>
          Heart Visualization Layers
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            data-testid="cardiac-bloodflow-toggle"
            aria-pressed={showBloodFlow}
            onClick={() => setShowBloodFlow(!showBloodFlow)}
            className="obs-btn touch-target py-1.5 text-[11px]"
          >
            <Droplets className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Blood Flow</span>
          </button>

          <button
            type="button"
            data-testid="cardiac-internal-toggle"
            aria-pressed={showInternalView}
            onClick={() => setShowInternalView(!showInternalView)}
            className="obs-btn touch-target py-1.5 text-[11px]"
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Internal View</span>
          </button>

          <button
            type="button"
            data-testid="cardiac-valves-toggle"
            aria-pressed={showValvesOnly}
            onClick={() => setShowValvesOnly(!showValvesOnly)}
            className="obs-btn touch-target py-1.5 text-[11px]"
          >
            <Activity className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Valves Focus</span>
          </button>

          <button
            type="button"
            data-testid="cardiac-section-toggle"
            aria-pressed={clipping.enabled}
            onClick={() => {
              if (!clipping.enabled) {
                setClippingAxis('coronal');
                setClippingEnabled(true);
              } else {
                setClippingEnabled(false);
              }
            }}
            className="obs-btn touch-target py-1.5 text-[11px]"
          >
            <Scissors className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Cross-Section</span>
          </button>
        </div>

        <button
          type="button"
          data-testid="cardiac-labels-toggle"
          aria-pressed={showAnatomyLabels}
          onClick={() => setShowAnatomyLabels(!showAnatomyLabels)}
          className="obs-btn touch-target w-full py-1.5 text-[11px]"
        >
          <Tag className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{showAnatomyLabels ? 'Hide 3D Anatomy Labels' : 'Show 3D Anatomy Labels'}</span>
        </button>

        {showBloodFlow && (
          <div
            className="flex items-center justify-between rounded-md border px-2.5 py-1.5 text-[10px]"
            style={{
              borderColor: 'var(--border-hairline)',
              color: 'var(--ink-secondary)',
            }}
          >
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: 'var(--sys-venous)' }} />
              Pulmonary (Deoxy.)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: 'var(--accent-cardio)' }} />
              Systemic (Oxy.)
            </span>
          </div>
        )}

        {/* Sex Reference & Interconnected Circulatory Portals */}
        <div className="grid grid-cols-2 gap-1.5 pt-1">
          <button
            type="button"
            aria-pressed={activeDeepOrganBundleId === 'hra-heart-male'}
            onClick={() => launchPhysiologyStudio('cardiac', { sex: 'male' })}
            className="obs-btn py-1 text-[10px]"
          >
            <span>Male Heart</span>
          </button>
          <button
            type="button"
            aria-pressed={activeDeepOrganBundleId === 'hra-heart-female'}
            onClick={() => launchPhysiologyStudio('cardiac', { sex: 'female' })}
            className="obs-btn py-1 text-[10px]"
          >
            <span>Female Heart</span>
          </button>
          <button
            type="button"
            onClick={() => launchPhysiologyStudio('circulation')}
            className="obs-btn py-1 text-[10px]"
          >
            <span>Full Circulation</span>
          </button>
          <button
            type="button"
            onClick={() => launchPhysiologyStudio('circulation', { moleculeId: '2dn1' })}
            className="obs-btn py-1 text-[10px]"
          >
            <span>Hemoglobin 2DN1</span>
          </button>
        </div>
      </div>

      {reducedMotion && (
        <div
          className="rounded-lg border px-2.5 py-2 text-[10px] leading-relaxed"
          style={{
            backgroundColor: 'var(--accent-neural-surface)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--accent-neural)',
          }}
        >
          Reduced-motion mode is active: automatic playback is paused. Scrub the timeline above or press Play to step manually.
        </div>
      )}

      {/* Scientific Sources, Limitations & Physiology Roadmap */}
      <div className="border-t pt-2.5" style={{ borderColor: 'var(--border-hairline)' }}>
        <button
          type="button"
          data-testid="cardiac-sources-toggle"
          aria-expanded={sourcesOpen}
          onClick={() => setSourcesOpen((v) => !v)}
          className="flex w-full items-center justify-between rounded-md py-1 text-left text-[11px] font-medium"
          style={{ color: 'var(--ink-secondary)' }}
        >
          <span className="inline-flex items-center gap-1.5">
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" style={{ color: 'var(--accent-bio)' }} />
            <span>Scientific Sources & Limitations</span>
          </span>
          {sourcesOpen ? (
            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </button>

        {sourcesOpen && (
          <div className="mt-2 space-y-2.5 text-[10px] leading-relaxed">
            <div className="space-y-1.5">
              <div className="font-semibold" style={{ color: 'var(--ink-primary)' }}>
                Educational Scope & Limitations
              </div>
              <ul className="space-y-1 pl-3 list-disc" style={{ color: 'var(--ink-secondary)' }}>
                {CARDIAC_LIMITATIONS.map((lim, idx) => (
                  <li key={idx}>{lim}</li>
                ))}
              </ul>
            </div>

            <div className="space-y-1.5">
              <div className="font-semibold" style={{ color: 'var(--ink-primary)' }}>
                Verified References
              </div>
              <ul className="space-y-1.5" style={{ color: 'var(--ink-secondary)' }}>
                {CARDIAC_SOURCES.map((src) => (
                  <li
                    key={src.id}
                    className="rounded border p-2"
                    style={{ borderColor: 'var(--border-hairline)' }}
                  >
                    <div className="font-medium" style={{ color: 'var(--ink-primary)' }}>
                      {src.title}
                    </div>
                    <div style={{ color: 'var(--ink-tertiary)' }}>
                      {src.authorsOrOrg} ({src.year})
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-1">
              <div className="font-semibold" style={{ color: 'var(--ink-primary)' }}>
                Active HUMAN Live Physiology Modules ({activeLiveModules.length})
              </div>
              <div className="flex flex-wrap gap-1">
                {activeLiveModules.map((mod) => (
                  <span
                    key={mod.id}
                    className="rounded border px-1.5 py-0.5 text-[9px]"
                    style={{
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--accent-bio)',
                    }}
                  >
                    {mod.shortName} · {mod.representationBadge}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Contextual Living Heart Physiology Console:
 * - Desktop (`>= 1024px`): cleanly anchors on the left rail when in Deep Heart Studio
 *   (`hra-heart-male`) without overlapping the central 3D viewport, right inspector, or bottom dock.
 * - Mobile (`< 1024px`): renders a slim floating play/phase pill right above the mobile dock
 *   that expands into the dedicated `'cardiac'` MobileBottomSheet.
 */
export function CardiacControlPanel() {
  const activeMode = useLayerStore((s) => s.activeMode);
  const activeDeepOrganBundleId = useLayerStore((s) => s.activeDeepOrganBundleId);

  const viewportWidth = useObservatoryStore((s) => s.viewportWidth);
  const focusMode = useObservatoryStore((s) => s.focusMode);
  const leftDockOpen = useObservatoryStore((s) => s.leftDockOpen);
  const chapterDrawerOpen = useObservatoryStore((s) => s.chapterDrawerOpen);
  const setLeftDockOpen = useObservatoryStore((s) => s.setLeftDockOpen);
  const setChapterDrawerOpen = useObservatoryStore((s) => s.setChapterDrawerOpen);
  const setMobileSheet = useObservatoryStore((s) => s.setMobileSheet);
  const mobileSheet = useObservatoryStore((s) => s.mobileSheet);

  const playing = useSimulationStore((s) => s.playing);
  const activePhaseId = useSimulationStore((s) => s.activePhaseId);
  const heartRateBpm = useSimulationStore((s) => s.heartRateBpm);
  const controlPanelExpanded = useSimulationStore((s) => s.controlPanelExpanded);
  const togglePlaying = useSimulationStore((s) => s.togglePlaying);
  const setControlPanelExpanded = useSimulationStore((s) => s.setControlPanelExpanded);

  const isHeartStudio =
    activeMode === 'deep-organ' &&
    (activeDeepOrganBundleId === 'hra-heart-male' ||
      activeDeepOrganBundleId === 'hra-heart-female');

  // When entering Deep Heart Studio on desktop, present the Living Heart Console cleanly on the left rail
  useEffect(() => {
    if (isHeartStudio && viewportWidth >= 1024) {
      setLeftDockOpen(false);
      setChapterDrawerOpen(false);
      setControlPanelExpanded(true);
    }
  }, [isHeartStudio, viewportWidth, setLeftDockOpen, setChapterDrawerOpen, setControlPanelExpanded]);

  if (!isHeartStudio || focusMode) return null;

  const phaseMeta = CARDIAC_PHASE_METADATA[activePhaseId];

  // Mobile (< 1024px): compact thumb-friendly status & play strip above MobileBottomSheet dock
  if (viewportWidth < 1024) {
    if (mobileSheet !== 'none') return null;
    return (
      <div
        data-testid="mobile-cardiac-bar"
        className="hud-solid-panel fixed right-3 bottom-[calc(4.15rem+var(--safe-bottom))] left-3 flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs lg:hidden"
        style={{ zIndex: 'var(--z-hud-chrome)' }}
      >
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            data-testid="mobile-cardiac-play-btn"
            aria-label={playing ? 'Pause cardiac cycle' : 'Play cardiac cycle'}
            onClick={togglePlaying}
            className="obs-btn-primary flex h-8 w-8 shrink-0 items-center justify-center rounded-lg p-0"
          >
            {playing ? (
              <Pause className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
          <div className="min-w-0">
            <div className="text-sm font-semibold leading-snug" style={{ color: 'var(--ink-primary)' }}>
              {phaseMeta.shortLabel}
            </div>
            <div className="tabular-telemetry text-[10px]" style={{ color: 'var(--ink-tertiary)' }}>
              Living Heart · {heartRateBpm} BPM
            </div>
          </div>
        </div>
        <button
          type="button"
          data-testid="mobile-cardiac-expand-btn"
          onClick={() => setMobileSheet('cardiac', 'half')}
          className="obs-btn shrink-0 px-2.5 py-1.5 text-[11px]"
        >
          Controls
        </button>
      </div>
    );
  }

  // Desktop: if user opened Layers/Chapters or minimized console, show sleek reopen chip
  if (!controlPanelExpanded || leftDockOpen || chapterDrawerOpen) {
    return (
      <button
        type="button"
        data-testid="reopen-cardiac-console-btn"
        onClick={() => {
          setLeftDockOpen(false);
          setChapterDrawerOpen(false);
          setControlPanelExpanded(true);
        }}
        className="hud-solid-panel fixed top-[calc(var(--header-height)+3.35rem)] left-3 hidden items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-medium lg:inline-flex"
        style={{
          zIndex: 'var(--z-dock)',
          color: 'var(--ink-primary)',
        }}
      >
        <Heart className="h-3.5 w-3.5" aria-hidden="true" style={{ color: 'var(--accent-cardio)' }} />
        <span>Living Heart · {phaseMeta.shortLabel}</span>
      </button>
    );
  }

  return (
    <aside
      aria-label="Living Heart Physiology Console"
      data-testid="cardiac-control-panel"
      className="hud-solid-panel fixed top-[calc(var(--header-height)+0.75rem)] bottom-4 left-3 hidden w-[324px] flex-col overflow-hidden rounded-xl lg:flex"
      style={{ zIndex: 'var(--z-dock)' }}
    >
      {/* Header */}
      <div
        className="flex items-center justify-between border-b px-3.5 py-2.5"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Heart className="h-4 w-4 shrink-0" aria-hidden="true" style={{ color: 'var(--accent-cardio)' }} />
          <div className="min-w-0">
            <h2 className="truncate text-xs font-semibold" style={{ color: 'var(--ink-primary)' }}>
              Living Heart Studio
            </h2>
            <div className="truncate text-[10px]" style={{ color: 'var(--ink-tertiary)' }}>
              Educational Cardiac Cycle · HRA v1.3
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            title="Switch to Anatomical Layers"
            aria-label="Switch left panel to Anatomical Layers"
            onClick={() => {
              setControlPanelExpanded(false);
              setLeftDockOpen(true);
            }}
            className="rounded p-1 transition-colors hover:bg-[var(--surface-control)]"
            style={{ color: 'var(--ink-tertiary)' }}
          >
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Minimize Living Heart console"
            onClick={() => setControlPanelExpanded(false)}
            className="rounded p-1 transition-colors hover:bg-[var(--surface-control)]"
            style={{ color: 'var(--ink-tertiary)' }}
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <HumanLiveSystemBar activeModule="cardiac" />

      <CardiacControlPanelBody />
    </aside>
  );
}
