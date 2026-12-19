import { useEffect, useRef } from 'react';
import {
  MICRO_SCENE_ENVELOPES,
  MOLECULAR_SCENE_ENVELOPES,
} from '../../engine/microscopic/microGeometry';
import { resolveActivePhysiologyModule } from '../../engine/physiology/studioLauncher';
import { useLayerStore } from '../../store/useLayerStore';
import { useMicroStore } from '../../store/useMicroStore';
import { useObservatoryStore } from '../../store/useObservatoryStore';
import { useSimulationStore } from '../../store/useSimulationStore';
import { scaleBarDomBridge } from '../viewer/CameraDirector';

/**
 * Calibrated physical metric scale reticle synced at 60Hz via direct DOM updates.
 * Automatically calibrates across m, cm, mm, µm, nm, and Å from active scene unitMeters.
 */
export function ScaleReticle() {
  const barRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);
  const activeMode = useLayerStore((s) => s.activeMode);
  const activeDeepOrganBundleId = useLayerStore((s) => s.activeDeepOrganBundleId);
  const activeMicroScene = useMicroStore((s) => s.activeMicroScene);
  const activeMoleculeId = useMicroStore((s) => s.activeMoleculeId);
  const rightInspectorOpen = useObservatoryStore((s) => s.rightInspectorOpen);
  const focusMode = useObservatoryStore((s) => s.focusMode);
  const mobileSheet = useObservatoryStore((s) => s.mobileSheet);
  const liveStudioActive = useSimulationStore((s) => s.liveStudioActive);
  const selectedModuleId = useSimulationStore((s) => s.activeModuleId);

  useEffect(() => {
    scaleBarDomBridge.barElement = barRef.current;
    scaleBarDomBridge.labelElement = labelRef.current;
    scaleBarDomBridge.lastDist = -1;
    return () => {
      scaleBarDomBridge.barElement = null;
      scaleBarDomBridge.labelElement = null;
    };
  }, []);

  // Force immediate scale bar recomputation whenever scene scale changes
  useEffect(() => {
    scaleBarDomBridge.lastDist = -1;
  }, [activeMode, activeDeepOrganBundleId, activeMicroScene, activeMoleculeId]);

  const stageTag =
    activeMode === 'molecular'
      ? MOLECULAR_SCENE_ENVELOPES[activeMoleculeId].stageTag
      : activeMode === 'micro'
        ? MICRO_SCENE_ENVELOPES[activeMicroScene].stageTag
        : activeMode === 'deep-organ'
          ? 'Organ Studio'
          : '+X Patient Left';

  const activePhysModule = resolveActivePhysiologyModule(
    activeMode,
    activeDeepOrganBundleId,
    activeMicroScene,
    liveStudioActive,
    selectedModuleId,
  );

  const isMobileFloatingBarVisible =
    mobileSheet === 'none' &&
    (Boolean(activePhysModule) || activeMode === 'micro' || activeMode === 'molecular');

  const mobilePositionClass = isMobileFloatingBarVisible
    ? 'top-[calc(var(--header-height)+0.625rem)] bottom-auto'
    : 'bottom-[4.75rem]';

  const desktopRightClass =
    !focusMode && rightInspectorOpen
      ? 'lg:right-[calc(var(--rail-right-width)+1.25rem)]'
      : 'lg:right-4';

  const desktopTopClass =
    activeMode === 'micro' || activeMode === 'molecular'
      ? 'lg:top-[calc(var(--header-height)+5.0rem)]'
      : 'lg:top-[calc(var(--header-height)+5.25rem)]';

  return (
    <div
      className={`pointer-events-none fixed right-3 flex items-center gap-2.5 rounded-full border px-3 py-1 text-[11px] transition-[right] duration-300 lg:bottom-auto ${desktopTopClass} ${mobilePositionClass} ${desktopRightClass}`}
      style={{
        zIndex: 'var(--z-hud-chrome)',
        backgroundColor: 'var(--surface-panel)',
        borderColor: 'var(--border-hairline)',
      }}
      aria-label="Live physical scale bar"
    >
      <div className="flex items-center gap-2">
        <div
          ref={barRef}
          data-testid="metric-scale-bar"
          className="relative h-1.5 border-x border-b"
          style={{
            width: '88px',
            borderColor:
              activeMode === 'molecular' ? 'var(--accent-micro)' : 'var(--accent-bio)',
          }}
        />
        <span
          ref={labelRef}
          data-testid="metric-scale-label"
          className="tabular-telemetry min-w-[5ch] font-medium"
          style={{ color: 'var(--ink-primary)' }}
        >
          20 cm
        </span>
      </div>
      <span
        className="tabular-telemetry hidden border-l pl-2 text-[10px] xl:inline"
        style={{
          borderColor: 'var(--border-hairline)',
          color: 'var(--ink-tertiary)',
        }}
      >
        {stageTag}
      </span>
    </div>
  );
}
