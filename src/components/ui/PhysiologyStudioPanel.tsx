import {
  Activity,
  Atom,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Eye,
  Layers,
  Microscope,
  Pause,
  Play,
  RotateCcw,
  Scissors,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CARDIAC_MAX_BPM,
  CARDIAC_MIN_BPM,
} from '../../engine/physiology/cardiacModel';
import { evaluateCirculationCycle } from '../../engine/physiology/circulationModel';
import { evaluateDigestiveCycle } from '../../engine/physiology/digestiveModel';
import { evaluateEndocrineCycle } from '../../engine/physiology/endocrineModel';
import {
  evaluateMuscularCycle,
  MUSCULAR_MAX_EFFORT,
  MUSCULAR_MIN_EFFORT,
} from '../../engine/physiology/muscularModel';
import {
  evaluateNeuralCycle,
  NEURAL_MAX_STIMULUS_UA,
  NEURAL_MIN_STIMULUS_UA,
} from '../../engine/physiology/neuralModel';
import { physiologyRuntime } from '../../engine/physiology/PhysiologyClock';
import { PHYSIOLOGY_MODULE_REGISTRY } from '../../engine/physiology/registry';
import { evaluateRenalCycle } from '../../engine/physiology/renalModel';
import { evaluateReproductiveCycle } from '../../engine/physiology/reproductiveModel';
import {
  evaluateRespiratoryCycle,
  RESPIRATORY_MAX_BRPM,
  RESPIRATORY_MIN_BRPM,
} from '../../engine/physiology/respiratoryModel';
import {
  launchPhysiologyStudio,
  resolveActivePhysiologyModule,
} from '../../engine/physiology/studioLauncher';
import type { HumanLiveModuleId } from '../../engine/physiology/types';
import { useLayerStore } from '../../store/useLayerStore';
import { useMicroStore } from '../../store/useMicroStore';
import { useObservatoryStore } from '../../store/useObservatoryStore';
import { useSimulationStore } from '../../store/useSimulationStore';
import { HumanLiveSystemBar } from './HumanLiveSystemBar';

const SPEED_PRESETS = [0.25, 0.5, 1.0, 1.5] as const;
const CHART_WIDTH = 284;
const CHART_HEIGHT = 82;

interface ChartSeries {
  label: string;
  colorVar: string;
  dashed?: boolean;
  points: string;
}

interface BuiltChartData {
  title: string;
  series: ChartSeries[];
  xAxisHint: string;
}

function buildModuleChart(
  moduleId: Exclude<HumanLiveModuleId, 'cardiac'>,
  params: {
    heartRateBpm: number;
    respiratoryRateBrpm: number;
    respiratoryDepth: number;
    neuralStimulusUa: number;
    muscularEffort: number;
    endocrineBolusScale: number;
    endocrineSensitivityScale: number;
  },
): BuiltChartData {
  const samples = 76;
  const ptA: string[] = [];
  const ptB: string[] = [];
  const ptC: string[] = [];

  for (let i = 0; i <= samples; i++) {
    const p = i / samples;
    const clampedP = p >= 1 ? 0.9999 : p;
    const x = (p * CHART_WIDTH).toFixed(1);

    if (moduleId === 'respiratory') {
      const st = evaluateRespiratoryCycle(
        clampedP,
        params.respiratoryRateBrpm,
        params.respiratoryDepth,
      );
      ptA.push(`${x},${(72 - st.lungExpansion * 60).toFixed(1)}`);
      ptB.push(`${x},${(42 - st.airflowSigned * 30).toFixed(1)}`);
      ptC.push(`${x},${(72 - st.diaphragmDescent * 56).toFixed(1)}`);
    } else if (moduleId === 'neural') {
      const st = evaluateNeuralCycle(clampedP, params.neuralStimulusUa);
      ptA.push(`${x},${(72 - st.voltageNorm * 62).toFixed(1)}`);
      ptB.push(`${x},${(72 - st.gateM * 56).toFixed(1)}`);
      ptC.push(`${x},${(72 - st.gateN * 56).toFixed(1)}`);
    } else if (moduleId === 'muscular') {
      const st = evaluateMuscularCycle(clampedP, params.muscularEffort);
      ptA.push(`${x},${(72 - st.flexionNorm * 60).toFixed(1)}`);
      ptB.push(`${x},${(72 - st.agonistActivation * 58).toFixed(1)}`);
      ptC.push(`${x},${(72 - st.antagonistTension * 54).toFixed(1)}`);
    } else if (moduleId === 'circulation') {
      const st = evaluateCirculationCycle(clampedP, params.heartRateBpm);
      ptA.push(`${x},${(72 - st.aorticPulseNorm * 58).toFixed(1)}`);
      ptB.push(`${x},${(72 - st.pulmonaryFlowNorm * 54).toFixed(1)}`);
      ptC.push(`${x},${(72 - st.capillaryTransferNorm * 52).toFixed(1)}`);
    } else if (moduleId === 'digestive') {
      const st = evaluateDigestiveCycle(clampedP);
      ptA.push(`${x},${(72 - st.bolusProgress * 58).toFixed(1)}`);
      ptB.push(`${x},${(72 - st.biliaryPancreaticFlux * 56).toFixed(1)}`);
      ptC.push(`${x},${(72 - st.villusAbsorption * 56).toFixed(1)}`);
    } else if (moduleId === 'renal') {
      const st = evaluateRenalCycle(clampedP);
      ptA.push(`${x},${(72 - st.filtrationFlux * 58).toFixed(1)}`);
      ptB.push(`${x},${(72 - st.reabsorptionActivity * 58).toFixed(1)}`);
      ptC.push(`${x},${(72 - st.secretionActivity * 54).toFixed(1)}`);
    } else if (moduleId === 'reproductive') {
      const st = evaluateReproductiveCycle(clampedP);
      ptA.push(`${x},${(72 - st.lhNorm * 60).toFixed(1)}`);
      ptB.push(`${x},${(72 - st.estradiolNorm * 58).toFixed(1)}`);
      ptC.push(`${x},${(72 - st.progesteroneNorm * 58).toFixed(1)}`);
    } else {
      const st = evaluateEndocrineCycle(
        clampedP,
        params.endocrineBolusScale,
        params.endocrineSensitivityScale,
      );
      ptA.push(`${x},${(72 - st.glucoseNorm * 60).toFixed(1)}`);
      ptB.push(`${x},${(72 - st.insulinNorm * 60).toFixed(1)}`);
      ptC.push(`${x},${(72 - st.glucagonNorm * 56).toFixed(1)}`);
    }
  }

  switch (moduleId) {
    case 'respiratory':
      return {
        title: 'Model Lung Expansion & Airflow',
        xAxisHint: '1 Breath Cycle',
        series: [
          { label: 'Lung Vol.', colorVar: 'var(--sys-respiratory)', points: ptA.join(' ') },
          { label: 'Airflow', colorVar: 'var(--accent-bio)', dashed: true, points: ptB.join(' ') },
          { label: 'Diaphragm', colorVar: 'var(--accent-neural)', points: ptC.join(' ') },
        ],
      };
    case 'neural':
      return {
        title: 'Squid axon (Hodgkin–Huxley) Vm & Gates',
        xAxisHint: '0–22 ms ODE',
        series: [
          { label: 'Vm (mV)', colorVar: 'var(--accent-neural)', points: ptA.join(' ') },
          { label: 'Na+ (m)', colorVar: 'var(--accent-cardio)', dashed: true, points: ptB.join(' ') },
          { label: 'K+ (n)', colorVar: 'var(--accent-bio)', points: ptC.join(' ') },
        ],
      };
    case 'muscular':
      return {
        title: 'Elbow Flexion & Reciprocal Coupling',
        xAxisHint: 'Flexion Cycle',
        series: [
          { label: 'Angle', colorVar: 'var(--sys-muscular)', points: ptA.join(' ') },
          { label: 'Agonist', colorVar: 'var(--accent-cardio)', dashed: true, points: ptB.join(' ') },
          { label: 'Antagonist', colorVar: 'var(--accent-bio)', points: ptC.join(' ') },
        ],
      };
    case 'circulation':
      return {
        title: 'Coupled Pulmonary & Systemic Drive',
        xAxisHint: 'Dual Circuit',
        series: [
          { label: 'Aortic', colorVar: 'var(--accent-cardio)', points: ptA.join(' ') },
          { label: 'Pulmonary', colorVar: 'var(--sys-venous)', dashed: true, points: ptB.join(' ') },
          { label: 'Capillary', colorVar: 'var(--accent-bio)', points: ptC.join(' ') },
        ],
      };
    case 'digestive':
      return {
        title: 'Alimentary Motility & Secretion Sequence',
        xAxisHint: 'Esoph. → Colon',
        series: [
          { label: 'Transit', colorVar: 'var(--accent-neural)', points: ptA.join(' ') },
          { label: 'Bile/Panc.', colorVar: 'var(--accent-bio)', dashed: true, points: ptB.join(' ') },
          { label: 'Absorption', colorVar: 'var(--sys-digestive)', points: ptC.join(' ') },
        ],
      };
    case 'renal':
      return {
        title: 'Nephron Filtration & Tubular Transport',
        xAxisHint: 'Glom. → Duct',
        series: [
          { label: 'Filtration', colorVar: 'var(--accent-cardio)', points: ptA.join(' ') },
          { label: 'Reabsorp.', colorVar: 'var(--accent-bio)', dashed: true, points: ptB.join(' ') },
          { label: 'Secretion', colorVar: 'var(--accent-neural)', points: ptC.join(' ') },
        ],
      };
    case 'reproductive':
      return {
        title: 'Rep. 28-Day Hormones (Norm. 21–35 d)',
        xAxisHint: 'Days 1–28',
        series: [
          { label: 'LH Surge', colorVar: 'var(--accent-neural)', points: ptA.join(' ') },
          { label: 'Estradiol', colorVar: 'var(--accent-cardio)', dashed: true, points: ptB.join(' ') },
          { label: 'Progest.', colorVar: 'var(--accent-bio)', points: ptC.join(' ') },
        ],
      };
    case 'endocrine':
      return {
        title: 'Bergman-inspired meal model (0–240 min ODE)',
        xAxisHint: 'Postprandial',
        series: [
          { label: 'Glucose', colorVar: 'var(--accent-cardio)', points: ptA.join(' ') },
          { label: 'Insulin', colorVar: 'var(--accent-bio)', points: ptB.join(' ') },
          { label: 'Glucagon*', colorVar: 'var(--accent-neural)', dashed: true, points: ptC.join(' ') },
        ],
      };
  }
}

function getCurrentPhaseDisplay(
  moduleId: Exclude<HumanLiveModuleId, 'cardiac'>,
): {
  label: string;
  shortLabel: string;
  description: string;
  metricA: [string, string];
  metricB: [string, string];
} {
  switch (moduleId) {
    case 'respiratory': {
      const s = physiologyRuntime.respiratory;
      return {
        label: s.phaseLabel,
        shortLabel: s.phaseShortLabel,
        description: s.phaseDescription,
        metricA: ['Diaphragm', s.phaseId === 'early_inspiration' || s.phaseId === 'peak_inspiration' ? 'Descending' : 'Relaxing'],
        metricB: ['Airflow', s.phaseId === 'early_inspiration' ? 'Inward (O₂)' : s.phaseId === 'passive_expiration' ? 'Outward (CO₂)' : 'Equilibrium'],
      };
    }
    case 'neural': {
      const s = physiologyRuntime.neural;
      return {
        label: s.phaseLabel,
        shortLabel: s.phaseShortLabel,
        description: s.phaseDescription,
        metricA: ['HH-1952 Phase', s.phaseShortLabel],
        metricB: ['Synaptic Cleft', s.phaseId === 'synaptic_transmission' ? 'Vesicle Release' : 'Quiescent'],
      };
    }
    case 'muscular': {
      const s = physiologyRuntime.muscular;
      return {
        label: s.phaseLabel,
        shortLabel: s.phaseShortLabel,
        description: s.phaseDescription,
        metricA: ['Agonist (Biceps)', s.phaseId === 'concentric_flexion' || s.phaseId === 'isometric_hold' ? 'Contracting' : 'Relaxing'],
        metricB: ['Myosin A-Band', '1.6 µm Constant'],
      };
    }
    case 'circulation': {
      const s = physiologyRuntime.circulation;
      return {
        label: s.phaseLabel,
        shortLabel: s.phaseShortLabel,
        description: s.phaseDescription,
        metricA: ['Pulmonary Art.', 'Deoxygenated'],
        metricB: ['Pulmonary Veins', 'Oxygenated'],
      };
    }
    case 'digestive': {
      const s = physiologyRuntime.digestive;
      return {
        label: s.phaseLabel,
        shortLabel: s.phaseShortLabel,
        description: s.phaseDescription,
        metricA: ['Active Segment', s.phaseShortLabel],
        metricB: ['Motility Mode', s.phaseId === 'intestinal_absorption' ? 'Villus Uptake' : 'Peristalsis'],
      };
    }
    case 'renal': {
      const s = physiologyRuntime.renal;
      return {
        label: s.phaseLabel,
        shortLabel: s.phaseShortLabel,
        description: s.phaseDescription,
        metricA: ['Vascular Bed', 'Aff. → Eff. Art.'],
        metricB: ['Filtrate Stage', s.phaseShortLabel],
      };
    }
    case 'reproductive': {
      const s = physiologyRuntime.reproductive;
      return {
        label: s.phaseLabel,
        shortLabel: s.phaseShortLabel,
        description: s.phaseDescription,
        metricA: ['Rep. Cycle', s.phaseShortLabel],
        metricB: ['Normal Range', '21–35 Days'],
      };
    }
    case 'endocrine': {
      const s = physiologyRuntime.endocrine;
      return {
        label: s.phaseLabel,
        shortLabel: s.phaseShortLabel,
        description: s.phaseDescription,
        metricA: ['Primary Signal', s.phaseId === 'fasting_baseline' || s.phaseId === 'homeostatic_recovery' ? 'Glucagon Tone' : 'β-Cell Insulin'],
        metricB: ['Feedback Loop', 'Negative (ODE)'],
      };
    }
  }
}

export interface PhysiologyStudioPanelBodyProps {
  moduleId: Exclude<HumanLiveModuleId, 'cardiac'>;
  compact?: boolean;
}

export function PhysiologyStudioPanelBody({
  moduleId,
  compact = false,
}: PhysiologyStudioPanelBodyProps) {
  const activeMode = useLayerStore((s) => s.activeMode);
  const activeDeepOrganBundleId = useLayerStore((s) => s.activeDeepOrganBundleId);
  const clipping = useLayerStore((s) => s.clipping);
  const setClippingEnabled = useLayerStore((s) => s.setClippingEnabled);
  const setClippingAxis = useLayerStore((s) => s.setClippingAxis);
  const reducedMotion = useLayerStore((s) => s.reducedMotion);
  const activeMicroScene = useMicroStore((s) => s.activeMicroScene);

  const slice = useSimulationStore((s) => s.moduleStates[moduleId]);
  const heartRateBpm = useSimulationStore((s) => s.heartRateBpm);
  const respiratoryRateBrpm = useSimulationStore((s) => s.respiratoryRateBrpm);
  const respiratoryDepth = useSimulationStore((s) => s.respiratoryDepth);
  const neuralStimulusUa = useSimulationStore((s) => s.neuralStimulusUa);
  const muscularEffort = useSimulationStore((s) => s.muscularEffort);
  const endocrineBolusScale = useSimulationStore((s) => s.endocrineBolusScale);
  const endocrineSensitivityScale = useSimulationStore((s) => s.endocrineSensitivityScale);

  const showRespAirflow = useSimulationStore((s) => s.showRespAirflow);
  const showRespDiaphragm = useSimulationStore((s) => s.showRespDiaphragm);
  const showRespInternal = useSimulationStore((s) => s.showRespInternal);
  const showNeuralPathways = useSimulationStore((s) => s.showNeuralPathways);
  const showNeuralMyelin = useSimulationStore((s) => s.showNeuralMyelin);
  const showMuscularVectors = useSimulationStore((s) => s.showMuscularVectors);
  const showCircPulmonary = useSimulationStore((s) => s.showCircPulmonary);
  const showCircSystemic = useSimulationStore((s) => s.showCircSystemic);
  const showDigestiveBolus = useSimulationStore((s) => s.showDigestiveBolus);
  const showBiliarySecretions = useSimulationStore((s) => s.showBiliarySecretions);
  const showRenalVascular = useSimulationStore((s) => s.showRenalVascular);
  const showRenalUrinary = useSimulationStore((s) => s.showRenalUrinary);
  const showReproHormoneOverlay = useSimulationStore((s) => s.showReproHormoneOverlay);
  const showEndocrineArcs = useSimulationStore((s) => s.showEndocrineArcs);

  const toggleModulePlaying = useSimulationStore((s) => s.toggleModulePlaying);
  const setModulePlaying = useSimulationStore((s) => s.setModulePlaying);
  const setModulePlaybackSpeed = useSimulationStore((s) => s.setModulePlaybackSpeed);
  const seekModulePhase = useSimulationStore((s) => s.seekModulePhase);
  const restartModule = useSimulationStore((s) => s.restartModule);

  const setHeartRateBpm = useSimulationStore((s) => s.setHeartRateBpm);
  const setRespiratoryRateBrpm = useSimulationStore((s) => s.setRespiratoryRateBrpm);
  const setRespiratoryDepth = useSimulationStore((s) => s.setRespiratoryDepth);
  const setNeuralStimulusUa = useSimulationStore((s) => s.setNeuralStimulusUa);
  const setMuscularEffort = useSimulationStore((s) => s.setMuscularEffort);
  const setEndocrineBolusScale = useSimulationStore((s) => s.setEndocrineBolusScale);
  const setEndocrineSensitivityScale = useSimulationStore((s) => s.setEndocrineSensitivityScale);

  const setShowRespAirflow = useSimulationStore((s) => s.setShowRespAirflow);
  const setShowRespDiaphragm = useSimulationStore((s) => s.setShowRespDiaphragm);
  const setShowRespInternal = useSimulationStore((s) => s.setShowRespInternal);
  const setShowNeuralPathways = useSimulationStore((s) => s.setShowNeuralPathways);
  const setShowNeuralMyelin = useSimulationStore((s) => s.setShowNeuralMyelin);
  const setShowMuscularVectors = useSimulationStore((s) => s.setShowMuscularVectors);
  const setShowCircPulmonary = useSimulationStore((s) => s.setShowCircPulmonary);
  const setShowCircSystemic = useSimulationStore((s) => s.setShowCircSystemic);
  const setShowDigestiveBolus = useSimulationStore((s) => s.setShowDigestiveBolus);
  const setShowBiliarySecretions = useSimulationStore((s) => s.setShowBiliarySecretions);
  const setShowRenalVascular = useSimulationStore((s) => s.setShowRenalVascular);
  const setShowRenalUrinary = useSimulationStore((s) => s.setShowRenalUrinary);
  const setShowReproHormoneOverlay = useSimulationStore((s) => s.setShowReproHormoneOverlay);
  const setShowEndocrineArcs = useSimulationStore((s) => s.setShowEndocrineArcs);

  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [sliderPhase, setSliderPhase] = useState(slice.phase);
  const playheadRef = useRef<SVGLineElement>(null);
  const pctRef = useRef<HTMLSpanElement>(null);

  const def = PHYSIOLOGY_MODULE_REGISTRY[moduleId];

  useEffect(() => {
    setSliderPhase(slice.phase);
  }, [slice.phase, moduleId]);

  useEffect(() => {
    physiologyRuntime.chartPlayheadEl = playheadRef.current;
    physiologyRuntime.chartWidth = CHART_WIDTH;
    physiologyRuntime.modulePhasePctEl = pctRef.current;

    const p = physiologyRuntime.phases[moduleId] ?? 0;
    if (playheadRef.current) {
      const x = (p * CHART_WIDTH).toFixed(2);
      playheadRef.current.setAttribute('x1', x);
      playheadRef.current.setAttribute('x2', x);
    }
    if (pctRef.current) {
      pctRef.current.textContent = `${Math.round(p * 100)}%`;
    }

    return () => {
      if (physiologyRuntime.chartPlayheadEl === playheadRef.current) {
        physiologyRuntime.chartPlayheadEl = null;
      }
      if (physiologyRuntime.modulePhasePctEl === pctRef.current) {
        physiologyRuntime.modulePhasePctEl = null;
      }
    };
  }, [moduleId]);

  const chart = useMemo(
    () =>
      buildModuleChart(moduleId, {
        heartRateBpm,
        respiratoryRateBrpm,
        respiratoryDepth,
        neuralStimulusUa,
        muscularEffort,
        endocrineBolusScale,
        endocrineSensitivityScale,
      }),
    [
      moduleId,
      heartRateBpm,
      respiratoryRateBrpm,
      respiratoryDepth,
      neuralStimulusUa,
      muscularEffort,
      endocrineBolusScale,
      endocrineSensitivityScale,
    ],
  );

  // Re-evaluated cleanly on discrete phase transitions or parameter updates
  const phaseDisplay = getCurrentPhaseDisplay(moduleId);
  void slice.activePhaseId;

  const handleScrub = (nextPhase: number) => {
    if (slice.playing) setModulePlaying(moduleId, false);
    setSliderPhase(nextPhase);
    seekModulePhase(moduleId, nextPhase);
  };

  const handleChartPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const p = Math.max(0, Math.min(0.995, (e.clientX - rect.left) / rect.width));
    handleScrub(p);
  };

  const isMicroView = activeMode === 'micro';

  return (
    <div
      className={`observatory-scroll flex-1 space-y-3 overflow-y-auto text-xs ${
        compact ? 'p-3.5' : 'px-3.5 py-3'
      }`}
    >
      {/* Active Phase & Representation Disclosure */}
      <div
        className="rounded-lg border p-2.5"
        style={{
          backgroundColor: 'var(--surface-panel-subtle)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: def.accentCssVar }}
            />
            <span
              data-testid="physiology-phase-label"
              className="text-sm font-semibold leading-snug"
              style={{ color: 'var(--ink-primary)' }}
            >
              {phaseDisplay.label}
            </span>
          </div>
          <span
            ref={pctRef}
            data-testid="physiology-phase-pct"
            className="tabular-telemetry shrink-0 text-[11px]"
            style={{ color: 'var(--ink-tertiary)' }}
          >
            {Math.round(sliderPhase * 100)}%
          </span>
        </div>

        <p className="mt-1.5 text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
          {phaseDisplay.description}
        </p>

        <div className="mt-2 grid grid-cols-2 gap-1.5 text-xs">
          <div
            className="flex flex-col gap-1 rounded border px-2 py-1.5"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <span style={{ color: 'var(--ink-tertiary)' }}>{phaseDisplay.metricA[0]}</span>
            <span className="tabular-telemetry font-medium" style={{ color: 'var(--ink-primary)' }}>
              {phaseDisplay.metricA[1]}
            </span>
          </div>
          <div
            className="flex flex-col gap-1 rounded border px-2 py-1.5"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <span style={{ color: 'var(--ink-tertiary)' }}>{phaseDisplay.metricB[0]}</span>
            <span className="tabular-telemetry font-medium" style={{ color: 'var(--accent-bio)' }}>
              {phaseDisplay.metricB[1]}
            </span>
          </div>
        </div>
      </div>

      {/* Transport Controls */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="physiology-play-toggle"
            aria-pressed={slice.playing}
            onClick={() => toggleModulePlaying(moduleId)}
            className="obs-btn-primary touch-target flex-1 py-1.5 text-xs"
          >
            {slice.playing ? (
              <>
                <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Play Simulation</span>
              </>
            )}
          </button>
          <button
            type="button"
            data-testid="physiology-restart-btn"
            aria-label="Restart physiological cycle"
            onClick={() => {
              restartModule(moduleId);
              setSliderPhase(0);
            }}
            className="obs-btn touch-target px-2.5 py-1.5"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Restart</span>
          </button>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px]" style={{ color: 'var(--ink-tertiary)' }}>
            Playback Speed
          </span>
          <div className="flex items-center gap-1" role="group" aria-label="Simulation speed">
            {SPEED_PRESETS.map((spd) => {
              const active = Math.abs(slice.playbackSpeed - spd) < 0.01;
              return (
                <button
                  key={spd}
                  type="button"
                  data-testid={`physiology-speed-${spd}`}
                  aria-pressed={active}
                  onClick={() => setModulePlaybackSpeed(moduleId, spd)}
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

      {/* Synchronized 60Hz Physiological Waveform Chart & Timeline Scrubber */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[10px]">
          <span className="truncate font-medium" style={{ color: 'var(--ink-secondary)' }}>
            {chart.title}
          </span>
          <span className="shrink-0" style={{ color: 'var(--ink-tertiary)' }}>
            {chart.xAxisHint}
          </span>
        </div>

        <div
          className="overflow-hidden rounded-lg border p-1.5"
          style={{
            backgroundColor: 'var(--surface-void)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <svg
            viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
            className="h-[82px] w-full cursor-pointer select-none"
            role="img"
            aria-label={`${chart.title} interactive phase diagram`}
            onPointerDown={handleChartPointerDown}
          >
            <line
              x1="0"
              y1={CHART_HEIGHT * 0.5}
              x2={CHART_WIDTH}
              y2={CHART_HEIGHT * 0.5}
              stroke="var(--border-hairline)"
              strokeWidth="0.75"
              strokeDasharray="2 2"
            />
            {chart.series.map((s, idx) => (
              <polyline
                key={idx}
                fill="none"
                stroke={s.colorVar}
                strokeWidth={idx === 0 ? '2' : '1.45'}
                strokeDasharray={s.dashed ? '3 2' : undefined}
                strokeOpacity={idx === 0 ? '0.96' : '0.82'}
                points={s.points}
              />
            ))}
            <line
              ref={playheadRef}
              data-testid="physiology-chart-playhead"
              x1="0"
              y1="0"
              x2="0"
              y2={CHART_HEIGHT}
              stroke="var(--ink-primary)"
              strokeWidth="1.4"
            />
          </svg>
          <div
            className="mt-1 flex flex-wrap items-center justify-between gap-2 px-1 text-[9px]"
            style={{ color: 'var(--ink-tertiary)' }}
          >
            {chart.series.map((s) => (
              <span key={s.label} className="inline-flex items-center gap-1">
                <span className="h-1.5 w-2.5 rounded-sm" style={{ backgroundColor: s.colorVar }} />
                {s.label}
              </span>
            ))}
          </div>
        </div>

        <input
          type="range"
          min={0}
          max={0.995}
          step={0.005}
          value={sliderPhase}
          aria-label={`${def.shortName} cycle timeline`}
          data-testid="physiology-timeline-slider"
          onChange={(e) => handleScrub(Number(e.target.value))}
          className="human-range"
        />
      </div>

      {/* Domain-Specific Interactive Scientific Parameters */}
      {moduleId === 'respiratory' && (
        <div className="space-y-2 border-t pt-2.5" style={{ borderColor: 'var(--border-hairline)' }}>
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <label htmlFor="resp-rate-range" style={{ color: 'var(--ink-secondary)' }}>
                Breathing Rate (Educational)
              </label>
              <span className="tabular-telemetry font-medium" style={{ color: 'var(--ink-primary)' }}>
                {respiratoryRateBrpm} BrPM
              </span>
            </div>
            <input
              id="resp-rate-range"
              data-testid="resp-rate-slider"
              type="range"
              min={RESPIRATORY_MIN_BRPM}
              max={RESPIRATORY_MAX_BRPM}
              step={1}
              value={respiratoryRateBrpm}
              onChange={(e) => setRespiratoryRateBrpm(Number(e.target.value))}
              className="human-range"
            />
          </div>
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <label htmlFor="resp-depth-range" style={{ color: 'var(--ink-secondary)' }}>
                Inspiratory Depth
              </label>
              <span className="tabular-telemetry font-medium" style={{ color: 'var(--ink-primary)' }}>
                {respiratoryDepth.toFixed(2)}×
              </span>
            </div>
            <input
              id="resp-depth-range"
              type="range"
              min={0.6}
              max={1.5}
              step={0.05}
              value={respiratoryDepth}
              onChange={(e) => setRespiratoryDepth(Number(e.target.value))}
              className="human-range"
            />
          </div>
          <p className="text-[10px]" style={{ color: 'var(--ink-tertiary)' }}>
            Speed and breathing rate illustrate ventilation mechanics and are not validated medical spirometry measurements.
          </p>
        </div>
      )}

      {moduleId === 'neural' && (
        <div className="space-y-1.5 border-t pt-2.5" style={{ borderColor: 'var(--border-hairline)' }}>
          <div className="flex items-center justify-between text-[11px]">
            <label htmlFor="neural-stim-range" style={{ color: 'var(--ink-secondary)' }}>
              Stimulus Current (HH 1952)
            </label>
            <span className="tabular-telemetry font-medium" style={{ color: 'var(--ink-primary)' }}>
              {neuralStimulusUa} µA/cm²
            </span>
          </div>
          <input
            id="neural-stim-range"
            data-testid="neural-stimulus-slider"
            type="range"
            min={NEURAL_MIN_STIMULUS_UA}
            max={NEURAL_MAX_STIMULUS_UA}
            step={1}
            value={neuralStimulusUa}
            onChange={(e) => setNeuralStimulusUa(Number(e.target.value))}
            className="human-range"
          />
          <p className="text-[10px]" style={{ color: 'var(--ink-tertiary)' }}>
            Squid axon at 6.3 °C. A sufficiently strong pulse triggers a spike. Human pathways are illustrative.
          </p>
        </div>
      )}

      {moduleId === 'muscular' && (
        <div className="space-y-1.5 border-t pt-2.5" style={{ borderColor: 'var(--border-hairline)' }}>
          <div className="flex items-center justify-between text-[11px]">
            <label htmlFor="musc-effort-range" style={{ color: 'var(--ink-secondary)' }}>
              Flexion Amplitude (Model)
            </label>
            <span className="tabular-telemetry font-medium" style={{ color: 'var(--ink-primary)' }}>
              {Math.round(muscularEffort * 100)}%
            </span>
          </div>
          <input
            id="musc-effort-range"
            type="range"
            min={MUSCULAR_MIN_EFFORT}
            max={MUSCULAR_MAX_EFFORT}
            step={0.05}
            value={muscularEffort}
            onChange={(e) => setMuscularEffort(Number(e.target.value))}
            className="human-range"
          />
          <p className="text-[10px]" style={{ color: 'var(--ink-tertiary)' }}>
            Male reference · BodyParts3D. This isolated left elbow shows selected upper-arm muscles and bones. Attachment motion is schematic. This model cannot predict strength or injury.
          </p>
        </div>
      )}

      {moduleId === 'circulation' && (
        <div className="space-y-1.5 border-t pt-2.5" style={{ borderColor: 'var(--border-hairline)' }}>
          <div className="flex items-center justify-between text-[11px]">
            <label htmlFor="circ-bpm-range" style={{ color: 'var(--ink-secondary)' }}>
              Coupled Heart Rate
            </label>
            <span className="tabular-telemetry font-medium" style={{ color: 'var(--ink-primary)' }}>
              {heartRateBpm} BPM
            </span>
          </div>
          <input
            id="circ-bpm-range"
            type="range"
            min={CARDIAC_MIN_BPM}
            max={CARDIAC_MAX_BPM}
            step={1}
            value={heartRateBpm}
            onChange={(e) => setHeartRateBpm(Number(e.target.value))}
            className="human-range"
          />
        </div>
      )}

      {moduleId === 'endocrine' && (
        <div className="space-y-2 border-t pt-2.5" style={{ borderColor: 'var(--border-hairline)' }}>
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <label htmlFor="endo-bolus-range" style={{ color: 'var(--ink-secondary)' }}>
                Meal Glucose Challenge
              </label>
              <span className="tabular-telemetry font-medium" style={{ color: 'var(--ink-primary)' }}>
                {endocrineBolusScale.toFixed(1)}×
              </span>
            </div>
            <input
              id="endo-bolus-range"
              data-testid="endocrine-bolus-slider"
              type="range"
              min={0.5}
              max={1.5}
              step={0.1}
              value={endocrineBolusScale}
              onChange={(e) => setEndocrineBolusScale(Number(e.target.value))}
              className="human-range"
            />
          </div>
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <label htmlFor="endo-sens-range" style={{ color: 'var(--ink-secondary)' }}>
                Insulin Sensitivity (Model)
              </label>
              <span className="tabular-telemetry font-medium" style={{ color: 'var(--ink-primary)' }}>
                {endocrineSensitivityScale.toFixed(1)}×
              </span>
            </div>
            <input
              id="endo-sens-range"
              type="range"
              min={0.5}
              max={1.5}
              step={0.1}
              value={endocrineSensitivityScale}
              onChange={(e) => setEndocrineSensitivityScale(Number(e.target.value))}
              className="human-range"
            />
          </div>
          <p className="text-[10px]" style={{ color: 'var(--ink-tertiary)' }}>
            *Bergman-inspired meal model RK4 ODE + conceptual glucagon curve. Educational feedback demo—never clinical hormone prediction.
          </p>
        </div>
      )}

      {/* Domain-Specific Layer Toggles & Nested Journey Portals */}
      <div className="space-y-2 border-t pt-2.5" style={{ borderColor: 'var(--border-hairline)' }}>
        <div className="text-[10px] font-medium" style={{ color: 'var(--ink-tertiary)' }}>
          Studio Layers & Multiscale Journey
        </div>

        {moduleId === 'respiratory' && (
          <>
            {!isMicroView && (
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  data-testid="resp-airflow-toggle"
                  aria-pressed={showRespAirflow}
                  onClick={() => setShowRespAirflow(!showRespAirflow)}
                  className="obs-btn py-1.5 text-[11px]"
                >
                  <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Airflow</span>
                </button>
                <button
                  type="button"
                  data-testid="resp-diaphragm-toggle"
                  aria-pressed={showRespDiaphragm}
                  onClick={() => setShowRespDiaphragm(!showRespDiaphragm)}
                  className="obs-btn py-1.5 text-[11px]"
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Diaphragm</span>
                </button>
                <button
                  type="button"
                  data-testid="resp-internal-toggle"
                  aria-pressed={showRespInternal}
                  onClick={() => setShowRespInternal(!showRespInternal)}
                  className="obs-btn py-1.5 text-[11px]"
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Bronchial Tree</span>
                </button>
                <button
                  type="button"
                  aria-pressed={clipping.enabled}
                  onClick={() => {
                    if (!clipping.enabled) {
                      setClippingAxis('coronal');
                      setClippingEnabled(true);
                    } else {
                      setClippingEnabled(false);
                    }
                  }}
                  className="obs-btn py-1.5 text-[11px]"
                >
                  <Scissors className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Cross-Section</span>
                </button>
              </div>
            )}
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                data-testid="resp-goto-lungs"
                aria-pressed={!isMicroView}
                onClick={() => launchPhysiologyStudio('respiratory')}
                className="obs-btn py-1.5 text-[11px]"
              >
                <span>Lungs (58 parts)</span>
              </button>
              <button
                type="button"
                data-testid="resp-goto-alveolus"
                aria-pressed={isMicroView && activeMicroScene === 'alveolus'}
                onClick={() => launchPhysiologyStudio('respiratory', { microScene: 'alveolus' })}
                className="obs-btn py-1.5 text-[11px]"
              >
                <Microscope className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Alveolus Studio</span>
              </button>
            </div>
            <button
              type="button"
              onClick={() => launchPhysiologyStudio('respiratory', { microScene: 'bloodstream' })}
              className="obs-btn w-full py-1.5 text-[11px]"
            >
              <Atom className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Follow O₂ into Bloodstream & Hemoglobin</span>
            </button>
          </>
        )}

        {moduleId === 'neural' && (
          <>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                data-testid="neural-goto-brain"
                aria-pressed={!isMicroView}
                onClick={() => launchPhysiologyStudio('neural')}
                className="obs-btn py-1.5 text-[11px]"
              >
                <span>Brain (283 parts)</span>
              </button>
              <button
                type="button"
                data-testid="neural-goto-neuron"
                aria-pressed={isMicroView && activeMicroScene === 'neuron-synapse'}
                onClick={() => launchPhysiologyStudio('neural', { microScene: 'neuron-synapse' })}
                className="obs-btn py-1.5 text-[11px]"
              >
                <Microscope className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Neuron & Synapse</span>
              </button>
            </div>
            {!isMicroView ? (
              <button
                type="button"
                aria-pressed={showNeuralPathways}
                onClick={() => setShowNeuralPathways(!showNeuralPathways)}
                className="obs-btn w-full py-1.5 text-[11px]"
              >
                <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{showNeuralPathways ? 'Hide Tract Pathways' : 'Show Tract Pathways'}</span>
              </button>
            ) : (
              <button
                type="button"
                data-testid="neural-myelin-toggle"
                aria-pressed={showNeuralMyelin}
                onClick={() => setShowNeuralMyelin(!showNeuralMyelin)}
                className="obs-btn w-full py-1.5 text-[11px]"
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{showNeuralMyelin ? 'Myelinated (Saltatory)' : 'Unmyelinated Axon'}</span>
              </button>
            )}
          </>
        )}

        {moduleId === 'muscular' && (
          <>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                data-testid="muscular-goto-elbow"
                aria-pressed={!isMicroView}
                onClick={() => launchPhysiologyStudio('muscular')}
                className="obs-btn py-1.5 text-[11px]"
              >
                <span>Elbow Joint (3D)</span>
              </button>
              <button
                type="button"
                data-testid="muscular-goto-sarcomere"
                aria-pressed={isMicroView && activeMicroScene === 'sarcomere'}
                onClick={() => launchPhysiologyStudio('muscular', { microScene: 'sarcomere' })}
                className="obs-btn py-1.5 text-[11px]"
              >
                <Microscope className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sarcomere Unit</span>
              </button>
            </div>
            {!isMicroView && (
              <button
                type="button"
                aria-pressed={showMuscularVectors}
                onClick={() => setShowMuscularVectors(!showMuscularVectors)}
                className="obs-btn w-full py-1.5 text-[11px]"
              >
                <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{showMuscularVectors ? 'Hide Tendon Vectors' : 'Show Tendon Vectors'}</span>
              </button>
            )}
          </>
        )}

        {moduleId === 'circulation' && (
          <>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                aria-pressed={showCircPulmonary}
                onClick={() => setShowCircPulmonary(!showCircPulmonary)}
                className="obs-btn py-1.5 text-[11px]"
              >
                <span>Pulmonary Loop</span>
              </button>
              <button
                type="button"
                aria-pressed={showCircSystemic}
                onClick={() => setShowCircSystemic(!showCircSystemic)}
                className="obs-btn py-1.5 text-[11px]"
              >
                <span>Systemic Loop</span>
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => launchPhysiologyStudio('circulation', { microScene: 'bloodstream' })}
                className="obs-btn py-1.5 text-[11px]"
              >
                <Microscope className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Bloodstream</span>
              </button>
              <button
                type="button"
                onClick={() => launchPhysiologyStudio('circulation', { moleculeId: '2dn1' })}
                className="obs-btn py-1.5 text-[11px]"
              >
                <Atom className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Hemoglobin 2DN1</span>
              </button>
            </div>
          </>
        )}

        {moduleId === 'digestive' && (
          <>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                aria-pressed={!isMicroView}
                onClick={() => launchPhysiologyStudio('digestive')}
                className="obs-btn py-1.5 text-[11px]"
              >
                <span>GI Tract (3D)</span>
              </button>
              <button
                type="button"
                data-testid="digestive-goto-villus"
                aria-pressed={isMicroView && activeMicroScene === 'villus'}
                onClick={() => launchPhysiologyStudio('digestive', { microScene: 'villus' })}
                className="obs-btn py-1.5 text-[11px]"
              >
                <Microscope className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Intestinal Villus</span>
              </button>
            </div>
            {!isMicroView && (
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  aria-pressed={showDigestiveBolus}
                  onClick={() => setShowDigestiveBolus(!showDigestiveBolus)}
                  className="obs-btn py-1.5 text-[11px]"
                >
                  <span>Peristalsis Path</span>
                </button>
                <button
                  type="button"
                  aria-pressed={showBiliarySecretions}
                  onClick={() => setShowBiliarySecretions(!showBiliarySecretions)}
                  className="obs-btn py-1.5 text-[11px]"
                >
                  <span>Bile & Pancreas</span>
                </button>
              </div>
            )}
          </>
        )}

        {moduleId === 'renal' && (
          <>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  ['hra-kidney-left-male', 'Left Kidney (M)'],
                  ['hra-kidney-right-male', 'Right Kidney (M)'],
                  ['hra-kidney-left-female', 'Left Kidney (F)'],
                  ['hra-kidney-right-female', 'Right Kidney (F)'],
                ] as const
              ).map(([bid, label]) => (
                <button
                  key={bid}
                  type="button"
                  aria-pressed={!isMicroView && activeDeepOrganBundleId === bid}
                  onClick={() => launchPhysiologyStudio('renal', { deepOrganBundleId: bid })}
                  className="obs-btn py-1 text-[10px]"
                >
                  <span>{label}</span>
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                aria-pressed={showRenalVascular}
                onClick={() => setShowRenalVascular(!showRenalVascular)}
                className="obs-btn py-1.5 text-[11px]"
              >
                <span>Blood Vessels</span>
              </button>
              <button
                type="button"
                aria-pressed={showRenalUrinary}
                onClick={() => setShowRenalUrinary(!showRenalUrinary)}
                className="obs-btn py-1.5 text-[11px]"
              >
                <span>Urinary Drainage</span>
              </button>
            </div>
            <button
              type="button"
              data-testid="renal-goto-nephron"
              aria-pressed={isMicroView && activeMicroScene === 'nephron'}
              onClick={() => launchPhysiologyStudio('renal', { microScene: 'nephron' })}
              className="obs-btn w-full py-1.5 text-[11px]"
            >
              <Microscope className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Nephron & Glomerulus Studio (Illustrative)</span>
            </button>
          </>
        )}

        {moduleId === 'reproductive' && (
          <>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                aria-pressed={activeDeepOrganBundleId === 'hra-pelvis-reproductive-female'}
                onClick={() =>
                  launchPhysiologyStudio('reproductive', {
                    deepOrganBundleId: 'hra-pelvis-reproductive-female',
                  })
                }
                className="obs-btn py-1.5 text-[11px]"
              >
                <span>Pelvis & Ovaries</span>
              </button>
              <button
                type="button"
                aria-pressed={activeDeepOrganBundleId === 'hra-uterus-female'}
                onClick={() =>
                  launchPhysiologyStudio('reproductive', {
                    deepOrganBundleId: 'hra-uterus-female',
                  })
                }
                className="obs-btn py-1.5 text-[11px]"
              >
                <span>Uterus & Cervix</span>
              </button>
            </div>
            <button
              type="button"
              aria-pressed={showReproHormoneOverlay}
              onClick={() => setShowReproHormoneOverlay(!showReproHormoneOverlay)}
              className="obs-btn w-full py-1.5 text-[11px]"
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{showReproHormoneOverlay ? 'Hide Cycle Indicators' : 'Show Cycle Indicators'}</span>
            </button>
            <p className="text-[10px] leading-snug" style={{ color: 'var(--ink-tertiary)' }}>
              Representative 28-day cycle (normal healthy range: 21–35 days). Non-pregnant anatomy only; not for personal fertility prediction or diagnosis.
            </p>
          </>
        )}

        {moduleId === 'endocrine' && (
          <button
            type="button"
            aria-pressed={showEndocrineArcs}
            onClick={() => setShowEndocrineArcs(!showEndocrineArcs)}
            className="obs-btn w-full py-1.5 text-[11px]"
          >
            <Activity className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{showEndocrineArcs ? 'Hide Hormone Signaling Arcs' : 'Show Hormone Signaling Arcs'}</span>
          </button>
        )}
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
          Reduced-motion mode is active: automatic playback is paused. Scrub the chart above or press Play to step manually.
        </div>
      )}

      {/* Scientific Sources, Model Assumptions & Limitations */}
      <div className="border-t pt-2.5" style={{ borderColor: 'var(--border-hairline)' }}>
        <button
          type="button"
          data-testid="physiology-sources-toggle"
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
            <div className="rounded border p-2" style={{ borderColor: 'var(--border-hairline)' }}>
              <div className="font-semibold" style={{ color: 'var(--ink-primary)' }}>
                Model Provenance
              </div>
              <div style={{ color: 'var(--ink-secondary)' }}>ID: {def.modelIdentifier}</div>
              <div style={{ color: 'var(--ink-tertiary)' }}>
                Type: {def.representationBadge} · Context: {def.biologicalContext}
              </div>
            </div>

            <div className="space-y-1">
              <div className="font-semibold" style={{ color: 'var(--ink-primary)' }}>
                Key Assumptions
              </div>
              <ul className="list-disc space-y-1 pl-3" style={{ color: 'var(--ink-secondary)' }}>
                {def.assumptions.map((a, idx) => (
                  <li key={idx}>{a}</li>
                ))}
              </ul>
            </div>

            <div className="space-y-1">
              <div className="font-semibold" style={{ color: 'var(--ink-primary)' }}>
                Educational Scope & Limitations
              </div>
              <ul className="list-disc space-y-1 pl-3" style={{ color: 'var(--ink-secondary)' }}>
                {def.limitations.map((lim, idx) => (
                  <li key={idx}>{lim}</li>
                ))}
              </ul>
            </div>

            <div className="space-y-1.5">
              <div className="font-semibold" style={{ color: 'var(--ink-primary)' }}>
                Verified References
              </div>
              <ul className="space-y-1.5" style={{ color: 'var(--ink-secondary)' }}>
                {def.sources.map((src) => (
                  <li
                    key={src.id}
                    className="rounded border p-2"
                    style={{ borderColor: 'var(--border-hairline)' }}
                  >
                    <div className="font-medium" style={{ color: 'var(--ink-primary)' }}>
                      {src.title}
                    </div>
                    <div style={{ color: 'var(--ink-tertiary)' }}>
                      {src.authorsOrOrg} ({src.year}){src.license ? ` · ${src.license}` : ''}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Contextual HUMAN Live Physiology Console for all 8 non-cardiac living studios
 * (Living Heart continues using `CardiacControlPanel` with the shared `HumanLiveSystemBar`).
 */
export function PhysiologyStudioPanel() {
  const activeMode = useLayerStore((s) => s.activeMode);
  const activeDeepOrganBundleId = useLayerStore((s) => s.activeDeepOrganBundleId);
  const activeMicroScene = useMicroStore((s) => s.activeMicroScene);

  const viewportWidth = useObservatoryStore((s) => s.viewportWidth);
  const focusMode = useObservatoryStore((s) => s.focusMode);
  const leftDockOpen = useObservatoryStore((s) => s.leftDockOpen);
  const chapterDrawerOpen = useObservatoryStore((s) => s.chapterDrawerOpen);
  const setLeftDockOpen = useObservatoryStore((s) => s.setLeftDockOpen);
  const setChapterDrawerOpen = useObservatoryStore((s) => s.setChapterDrawerOpen);
  const setMobileSheet = useObservatoryStore((s) => s.setMobileSheet);
  const mobileSheet = useObservatoryStore((s) => s.mobileSheet);

  const liveStudioActive = useSimulationStore((s) => s.liveStudioActive);
  const selectedModuleId = useSimulationStore((s) => s.activeModuleId);
  const controlPanelExpanded = useSimulationStore((s) => s.controlPanelExpanded);
  const setControlPanelExpanded = useSimulationStore((s) => s.setControlPanelExpanded);
  const toggleModulePlaying = useSimulationStore((s) => s.toggleModulePlaying);
  const moduleStates = useSimulationStore((s) => s.moduleStates);

  const activeModule = resolveActivePhysiologyModule(
    activeMode,
    activeDeepOrganBundleId,
    activeMicroScene,
    liveStudioActive,
    selectedModuleId,
  );

  const nonCardiacModule =
    activeModule && activeModule !== 'cardiac' ? activeModule : null;

  useEffect(() => {
    if (nonCardiacModule && viewportWidth >= 1024) {
      setLeftDockOpen(false);
      setChapterDrawerOpen(false);
      setControlPanelExpanded(true);
    }
  }, [nonCardiacModule, viewportWidth, setLeftDockOpen, setChapterDrawerOpen, setControlPanelExpanded]);

  if (!nonCardiacModule || focusMode) return null;

  const def = PHYSIOLOGY_MODULE_REGISTRY[nonCardiacModule];
  const slice = moduleStates[nonCardiacModule];
  const display = getCurrentPhaseDisplay(nonCardiacModule);

  // Mobile (< 1024px): slim thumb-friendly status & play strip
  if (viewportWidth < 1024) {
    if (mobileSheet !== 'none') return null;
    return (
      <div
        data-testid="mobile-physiology-bar"
        className="hud-solid-panel fixed right-3 bottom-[calc(4.15rem+var(--safe-bottom))] left-3 flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs lg:hidden"
        style={{ zIndex: 'var(--z-hud-chrome)' }}
      >
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            data-testid="mobile-physiology-play-btn"
            aria-label={slice.playing ? `Pause ${def.shortName}` : `Play ${def.shortName}`}
            onClick={() => toggleModulePlaying(nonCardiacModule)}
            className="obs-btn-primary flex h-8 w-8 shrink-0 items-center justify-center rounded-lg p-0"
          >
            {slice.playing ? (
              <Pause className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
          <div className="min-w-0">
            <div className="text-sm font-semibold leading-snug" style={{ color: 'var(--ink-primary)' }}>
              {display.shortLabel}
            </div>
            <div className="tabular-telemetry truncate text-[10px]" style={{ color: 'var(--ink-tertiary)' }}>
              {def.shortName} · {def.representationBadge}
            </div>
          </div>
        </div>
        <button
          type="button"
          data-testid="mobile-physiology-expand-btn"
          onClick={() => setMobileSheet('physiology', 'half')}
          className="obs-btn shrink-0 px-2.5 py-1.5 text-[11px]"
        >
          Controls
        </button>
      </div>
    );
  }

  // Desktop collapsed chip
  if (!controlPanelExpanded || leftDockOpen || chapterDrawerOpen) {
    return (
      <button
        type="button"
        data-testid="reopen-physiology-console-btn"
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
        <Activity className="h-3.5 w-3.5" aria-hidden="true" style={{ color: def.accentCssVar }} />
        <span>
          {def.shortName} · {display.shortLabel}
        </span>
      </button>
    );
  }

  return (
    <aside
      aria-label={`${def.name} Physiology Console`}
      data-testid="physiology-studio-panel"
      data-module={nonCardiacModule}
      className="hud-solid-panel fixed top-[calc(var(--header-height)+0.75rem)] bottom-4 left-3 hidden w-[324px] flex-col overflow-hidden rounded-xl lg:flex"
      style={{ zIndex: 'var(--z-dock)' }}
    >
      {/* Header */}
      <div
        className="flex items-center justify-between border-b px-3.5 py-2.5"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
            style={{
              backgroundColor: 'var(--accent-bio-surface)',
              color: def.accentCssVar,
            }}
          >
            <Activity className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-xs font-semibold" style={{ color: 'var(--ink-primary)' }}>
              {def.name}
            </h2>
            <p className="truncate text-[10px]" style={{ color: 'var(--ink-tertiary)' }}>
              {def.representationBadge}
            </p>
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
            aria-label="Minimize Physiology Console"
            onClick={() => setControlPanelExpanded(false)}
            className="rounded p-1 transition-colors hover:bg-[var(--surface-control)]"
            style={{ color: 'var(--ink-tertiary)' }}
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* 9-System HUMAN Live Selector */}
      <HumanLiveSystemBar activeModule={nonCardiacModule} />

      <PhysiologyStudioPanelBody moduleId={nonCardiacModule} />
    </aside>
  );
}
