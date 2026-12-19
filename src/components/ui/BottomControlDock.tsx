import {
  Droplets,
  EyeOff,
  Focus,
  Layers,
  Maximize,
  Minimize,
  Redo2,
  RotateCcw,
  Scissors,
  SlidersHorizontal,
  Sparkles,
  Undo2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ClippingScope, SectionAxis } from '../../engine/clipping';
import { useAtlasDataStore } from '../../store/useAtlasDataStore';
import { useCameraStore } from '../../store/useCameraStore';
import { useLayerStore } from '../../store/useLayerStore';
import { useObservatoryStore } from '../../store/useObservatoryStore';
import { useSelectionStore } from '../../store/useSelectionStore';
import { useSimulationStore } from '../../store/useSimulationStore';

/**
 * Floating Desktop Bottom Contextual Instrument Bar:
 * Layers · Dissection · Isolation · Transparency · Cross-section · X-Ray · Reset · Fullscreen.
 * Every control maps directly to verified real-time 3D viewport functionality.
 */
export function BottomControlDock() {
  const structureById = useAtlasDataStore((s) => s.structureById);

  const globalOpacity = useLayerStore((s) => s.globalOpacity);
  const xrayMode = useLayerStore((s) => s.xrayMode);
  const explodedFactor = useLayerStore((s) => s.explodedFactor);
  const clipping = useLayerStore((s) => s.clipping);
  const hiddenStructureIds = useLayerStore((s) => s.hiddenStructureIds);
  const dissectionUndoStack = useLayerStore((s) => s.dissectionUndoStack);
  const dissectionRedoStack = useLayerStore((s) => s.dissectionRedoStack);

  const activeMode = useLayerStore((s) => s.activeMode);
  const activeDeepOrganBundleId = useLayerStore((s) => s.activeDeepOrganBundleId);
  const setGlobalOpacity = useLayerStore((s) => s.setGlobalOpacity);
  const toggleXrayMode = useLayerStore((s) => s.toggleXrayMode);
  const setExplodedFactor = useLayerStore((s) => s.setExplodedFactor);
  const setClippingEnabled = useLayerStore((s) => s.setClippingEnabled);
  const setClippingAxis = useLayerStore((s) => s.setClippingAxis);
  const setClippingOffset = useLayerStore((s) => s.setClippingOffset);
  const setClippingScope = useLayerStore((s) => s.setClippingScope);
  const toggleClippingInvert = useLayerStore((s) => s.toggleClippingInvert);
  const hideStructure = useLayerStore((s) => s.hideStructure);
  const undoDissection = useLayerStore((s) => s.undoDissection);
  const redoDissection = useLayerStore((s) => s.redoDissection);
  const restoreAllDissection = useLayerStore((s) => s.restoreAllDissection);
  const cardiacConsoleExpanded = useSimulationStore((s) => s.controlPanelExpanded);

  const selectedStructureId = useSelectionStore((s) => s.selectedStructureId);
  const isolatedStructureId = useSelectionStore((s) => s.isolatedStructureId);
  const toggleIsolateSelected = useSelectionStore((s) => s.toggleIsolateSelected);
  const setIsolatedStructure = useSelectionStore((s) => s.setIsolatedStructure);

  const requestPresetView = useCameraStore((s) => s.requestPresetView);

  const leftDockOpen = useObservatoryStore((s) => s.leftDockOpen);
  const chapterDrawerOpen = useObservatoryStore((s) => s.chapterDrawerOpen);
  const rightInspectorOpen = useObservatoryStore((s) => s.rightInspectorOpen);
  const toggleLeftDock = useObservatoryStore((s) => s.toggleLeftDock);
  const focusMode = useObservatoryStore((s) => s.focusMode);
  const setFocusMode = useObservatoryStore((s) => s.setFocusMode);
  const activeBottomPopover = useObservatoryStore((s) => s.activeBottomPopover);
  const toggleBottomPopover = useObservatoryStore((s) => s.toggleBottomPopover);
  const setActiveBottomPopover = useObservatoryStore((s) => s.setActiveBottomPopover);

  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      void document.exitFullscreen?.().catch(() => {});
    }
  };

  const hiddenCount = Object.keys(hiddenStructureIds).length;
  const selectedName = selectedStructureId
    ? structureById.get(selectedStructureId)?.commonName
    : undefined;

  if (focusMode) {
    return (
      <div
        className="pointer-events-auto fixed bottom-4 left-1/2 hidden -translate-x-1/2 items-center gap-3 rounded-full border px-4 py-2 lg:flex"
        style={{
          zIndex: 'var(--z-hud-chrome)',
          backgroundColor: 'var(--surface-panel-solid)',
          borderColor: 'var(--border-subtle)',
          boxShadow: 'var(--shadow-panel)',
        }}
      >
        <span className="text-xs font-medium" style={{ color: 'var(--ink-primary)' }}>
          {selectedName ? `Focus: ${selectedName}` : 'Anatomical Focus Mode'}
        </span>
        <button
          type="button"
          onClick={() => setFocusMode(false)}
          className="obs-btn rounded-full px-3 py-1 text-[11px]"
        >
          Exit Focus (F)
        </button>
      </div>
    );
  }

  const isMicroMode = activeMode === 'micro' || activeMode === 'molecular';
  const cardiacRailOpen =
    activeMode === 'deep-organ' &&
    activeDeepOrganBundleId === 'hra-heart-male' &&
    cardiacConsoleExpanded &&
    !leftDockOpen &&
    !chapterDrawerOpen;
  const leftOpen = leftDockOpen || chapterDrawerOpen || cardiacRailOpen || isMicroMode;
  const dockCenterClass =
    leftOpen && !rightInspectorOpen
      ? 'lg:left-[calc(50%+148px)]'
      : !leftOpen && rightInspectorOpen
        ? 'lg:left-[calc(50%-180px)]'
        : 'lg:left-1/2';

  return (
    <div
      data-testid="bottom-control-dock"
      className={`pointer-events-none fixed bottom-4 left-1/2 hidden -translate-x-1/2 flex-col items-center gap-2 transition-[left] duration-300 lg:flex ${dockCenterClass}`}
      style={{ zIndex: 'var(--z-hud-chrome)' }}
    >
      {/* Contextual Popover Drawer Above Dock (macro modes only) */}
      {!isMicroMode && activeBottomPopover !== 'none' && (
        <div
          role="dialog"
          aria-label={`${activeBottomPopover} controls`}
          className="hud-solid-panel pointer-events-auto w-80 rounded-xl p-3.5 text-xs"
        >
          <div className="mb-2.5 flex items-center justify-between">
            <span className="font-semibold capitalize" style={{ color: 'var(--ink-primary)' }}>
              {activeBottomPopover === 'section'
                ? 'Cross-Section Plane'
                : activeBottomPopover === 'transparency'
                  ? 'Specimen Transparency'
                  : 'Virtual Dissection'}
            </span>
            <button
              type="button"
              aria-label="Close contextual tool popover"
              onClick={() => setActiveBottomPopover('none')}
              className="rounded p-0.5"
              style={{ color: 'var(--ink-tertiary)' }}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {activeBottomPopover === 'dissection' && (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  data-testid="hide-selected-btn"
                  disabled={!selectedStructureId}
                  onClick={() => {
                    if (selectedStructureId) hideStructure(selectedStructureId);
                  }}
                  className="obs-btn py-1.5"
                >
                  <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Peel (H)</span>
                </button>
                <button
                  type="button"
                  data-testid="undo-dissection-btn"
                  disabled={dissectionUndoStack.length === 0}
                  onClick={undoDissection}
                  className="obs-btn py-1.5"
                >
                  <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Undo ({hiddenCount})</span>
                </button>
                <button
                  type="button"
                  data-testid="redo-dissection-btn"
                  disabled={dissectionRedoStack.length === 0}
                  onClick={redoDissection}
                  className="obs-btn py-1.5"
                >
                  <Redo2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Redo</span>
                </button>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <label htmlFor="exploded-view-range" style={{ color: 'var(--ink-secondary)' }}>
                    Exploded Assembly
                  </label>
                  <span className="tabular-telemetry" style={{ color: 'var(--ink-primary)' }}>
                    {Math.round(explodedFactor * 100)}%
                  </span>
                </div>
                <input
                  id="exploded-view-range"
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={explodedFactor}
                  data-testid="exploded-slider"
                  onChange={(e) => setExplodedFactor(Number(e.target.value))}
                  className="human-range"
                />
              </div>

              {(hiddenCount > 0 || explodedFactor > 0 || xrayMode || globalOpacity < 1) && (
                <button
                  type="button"
                  data-testid="restore-dissection-btn"
                  onClick={restoreAllDissection}
                  className="obs-btn w-full py-1.5"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Restore All Dissected Structures</span>
                </button>
              )}
            </div>
          )}

          {activeBottomPopover === 'transparency' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <label htmlFor="global-opacity-range" style={{ color: 'var(--ink-secondary)' }}>
                  Global Specimen Opacity
                </label>
                <span className="tabular-telemetry" style={{ color: 'var(--ink-primary)' }}>
                  {Math.round(globalOpacity * 100)}%
                </span>
              </div>
              <input
                id="global-opacity-range"
                type="range"
                min={0.1}
                max={1}
                step={0.05}
                value={globalOpacity}
                data-testid="global-opacity-slider"
                onChange={(e) => setGlobalOpacity(Number(e.target.value))}
                className="human-range"
              />
            </div>
          )}

          {activeBottomPopover === 'section' && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span style={{ color: 'var(--ink-secondary)' }}>Anatomical Plane</span>
                <button
                  type="button"
                  onClick={() => setClippingEnabled(!clipping.enabled)}
                  className="obs-btn px-2.5 py-1 text-[11px]"
                  aria-pressed={clipping.enabled}
                >
                  {clipping.enabled ? 'Enabled' : 'Disabled'}
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1">
                {(['coronal', 'sagittal', 'transverse'] as SectionAxis[]).map((ax) => (
                  <button
                    key={ax}
                    type="button"
                    aria-pressed={clipping.axis === ax}
                    onClick={() => {
                      setClippingAxis(ax);
                      if (!clipping.enabled) setClippingEnabled(true);
                    }}
                    className="obs-btn py-1 text-[11px] capitalize"
                  >
                    {ax}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={0.05}
                  max={0.95}
                  step={0.01}
                  value={clipping.offset}
                  aria-label="Cross-section slice depth"
                  data-testid="clipping-offset-slider"
                  onChange={(e) => {
                    if (!clipping.enabled) setClippingEnabled(true);
                    setClippingOffset(Number(e.target.value));
                  }}
                  className="human-range flex-1"
                />
                <button
                  type="button"
                  data-testid="clipping-flip-btn"
                  onClick={toggleClippingInvert}
                  className="obs-btn px-2 py-1 text-[10px]"
                >
                  Flip
                </button>
              </div>
              <div className="space-y-1 border-t pt-2" style={{ borderColor: 'var(--border-hairline)' }}>
                <div className="flex items-center justify-between text-[10px]">
                  <span style={{ color: 'var(--ink-tertiary)' }}>Section Scope</span>
                  {clipping.scope === 'selected' && !selectedStructureId && (
                    <span style={{ color: 'var(--accent-neural)' }}>Select a structure</span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-1">
                  {(
                    [
                      ['all', 'Entire Specimen'],
                      ['selected', 'Selected Only'],
                    ] as [ClippingScope, string][]
                  ).map(([scopeId, label]) => (
                    <button
                      key={scopeId}
                      type="button"
                      data-testid={`clipping-scope-${scopeId}`}
                      aria-pressed={clipping.scope === scopeId}
                      onClick={() => {
                        setClippingScope(scopeId);
                        if (!clipping.enabled) setClippingEnabled(true);
                      }}
                      className="obs-btn py-1 text-[10px]"
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Main Contextual Instrument Pill Bar */}
      <div
        role="toolbar"
        aria-label="3D Viewport Contextual Controls"
        className="pointer-events-auto flex items-center gap-1 rounded-full border p-1.5"
        style={{
          backgroundColor: 'var(--surface-panel-solid)',
          borderColor: 'var(--border-subtle)',
          boxShadow: 'var(--shadow-panel)',
        }}
      >
        {!isMicroMode && (
          <>
            <DockPillButton
              icon={<Layers className="h-3.5 w-3.5" aria-hidden="true" />}
              label="Layers"
              active={leftDockOpen}
              onClick={toggleLeftDock}
              testId="dock-layers-btn"
            />

            <DockPillButton
              icon={<SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />}
              label={hiddenCount > 0 ? `Dissect (${hiddenCount})` : 'Dissect'}
              active={activeBottomPopover === 'dissection' || hiddenCount > 0 || explodedFactor > 0}
              onClick={() => toggleBottomPopover('dissection')}
              testId="dock-dissection-btn"
            />

            <DockPillButton
              icon={<Focus className="h-3.5 w-3.5" aria-hidden="true" />}
              label={isolatedStructureId ? 'Unisolate' : 'Isolate'}
              active={Boolean(isolatedStructureId)}
              disabled={!selectedStructureId && !isolatedStructureId}
              onClick={() => {
                if (isolatedStructureId) {
                  setIsolatedStructure(null);
                } else {
                  toggleIsolateSelected(selectedName);
                }
              }}
              testId="isolate-selected-btn"
            />

            <DockPillButton
              icon={<Droplets className="h-3.5 w-3.5" aria-hidden="true" />}
              label={globalOpacity < 1 ? `${Math.round(globalOpacity * 100)}%` : 'Opacity'}
              active={activeBottomPopover === 'transparency' || globalOpacity < 1}
              onClick={() => toggleBottomPopover('transparency')}
              testId="dock-transparency-btn"
            />

            <DockPillButton
              icon={<Scissors className="h-3.5 w-3.5" aria-hidden="true" />}
              label="Section"
              active={clipping.enabled || activeBottomPopover === 'section'}
              onClick={() => {
                if (!clipping.enabled) {
                  setClippingEnabled(true);
                  setActiveBottomPopover('section');
                } else if (activeBottomPopover === 'section') {
                  setClippingEnabled(false);
                  setActiveBottomPopover('none');
                } else {
                  setActiveBottomPopover('section');
                }
              }}
              testId="clipping-toggle-btn"
            />

            <DockPillButton
              icon={<Sparkles className="h-3.5 w-3.5" aria-hidden="true" />}
              label="X-Ray"
              active={xrayMode}
              onClick={toggleXrayMode}
              testId="xray-toggle-btn"
            />

            <span
              aria-hidden="true"
              className="mx-0.5 h-5 w-px"
              style={{ backgroundColor: 'var(--border-hairline)' }}
            />
          </>
        )}

        <DockPillButton
          icon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
          label="Reset"
          onClick={() => requestPresetView('reset')}
          testId="camera-reset-btn"
        />

        <DockPillButton
          icon={
            isFullscreen ? (
              <Minimize className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Maximize className="h-3.5 w-3.5" aria-hidden="true" />
            )
          }
          label={isFullscreen ? 'Exit' : 'Full'}
          active={isFullscreen}
          onClick={toggleFullscreen}
          testId="dock-fullscreen-btn"
        />
      </div>
    </div>
  );
}

function DockPillButton({
  icon,
  label,
  active = false,
  disabled = false,
  onClick,
  testId,
}: {
  icon: React.ReactNode;
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  testId?: string;
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-35"
      style={{
        backgroundColor: active ? 'var(--accent-bio-surface)' : 'transparent',
        color: active ? 'var(--accent-bio)' : 'var(--ink-secondary)',
      }}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}
