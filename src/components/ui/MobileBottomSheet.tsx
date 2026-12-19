import { lazy } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Compass,
  EyeOff,
  Focus,
  Layers,
  RotateCcw,
  Scissors,
  SlidersHorizontal,
  Sparkles,
  Undo2,
  X,
} from 'lucide-react';
import type { ClippingScope, SectionAxis } from '../../engine/clipping';
import { useAtlasDataStore } from '../../store/useAtlasDataStore';
import { useCameraStore } from '../../store/useCameraStore';
import { useLayerStore } from '../../store/useLayerStore';
import { useObservatoryStore, type MobileSheetId } from '../../store/useObservatoryStore';
import { useSelectionStore } from '../../store/useSelectionStore';
import { ChapterNavigatorBody } from './ChapterNavigator';
import { HumanLiveSystemBar } from './HumanLiveSystemBar';
import { StructureInspectorBody } from './StructureInspector';
import { SystemNavigatorBody } from './SystemLayerDock';
import { resolveActivePhysiologyModule } from '../../engine/physiology/studioLauncher';
import { useMicroStore } from '../../store/useMicroStore';
import { useSimulationStore } from '../../store/useSimulationStore';

const CardiacControlPanelBody = lazy(() => import('./CardiacControlPanel').then((module) => ({ default: module.CardiacControlPanelBody })));
const MicroControlPanelBody = lazy(() => import('./MicroControlPanel').then((module) => ({ default: module.MicroControlPanelBody })));
const PhysiologyStudioPanelBody = lazy(() => import('./PhysiologyStudioPanel').then((module) => ({ default: module.PhysiologyStudioPanelBody })));

/**
 * Touch-First Mobile & Tablet Explorer Architecture (< 1024px):
 * - Dedicated thumb-zone bottom bar with >= 44px touch targets.
 * - Accessible 3-detent snap bottom sheet (peek / half / full) with strict scroll isolation
 *   so scrolling inside panels never accidentally rotates the 3D WebGL viewport.
 */
export function MobileBottomSheet() {
  const viewportWidth = useObservatoryStore((s) => s.viewportWidth);
  const mobileSheet = useObservatoryStore((s) => s.mobileSheet);
  const detent = useObservatoryStore((s) => s.mobileSheetDetent);
  const setMobileSheet = useObservatoryStore((s) => s.setMobileSheet);
  const setMobileSheetDetent = useObservatoryStore((s) => s.setMobileSheetDetent);

  const selectedId = useSelectionStore((s) => s.selectedStructureId);
  const isolatedId = useSelectionStore((s) => s.isolatedStructureId);
  const toggleIsolateSelected = useSelectionStore((s) => s.toggleIsolateSelected);
  const setIsolatedStructure = useSelectionStore((s) => s.setIsolatedStructure);

  const structureById = useAtlasDataStore((s) => s.structureById);
  const requestPresetView = useCameraStore((s) => s.requestPresetView);

  const globalOpacity = useLayerStore((s) => s.globalOpacity);
  const xrayMode = useLayerStore((s) => s.xrayMode);
  const explodedFactor = useLayerStore((s) => s.explodedFactor);
  const clipping = useLayerStore((s) => s.clipping);
  const hiddenStructureIds = useLayerStore((s) => s.hiddenStructureIds);
  const dissectionUndoStack = useLayerStore((s) => s.dissectionUndoStack);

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
  const restoreAllDissection = useLayerStore((s) => s.restoreAllDissection);

  const activeMode = useLayerStore((s) => s.activeMode);
  const activeDeepOrganBundleId = useLayerStore((s) => s.activeDeepOrganBundleId);
  const activeMicroScene = useMicroStore((s) => s.activeMicroScene);
  const liveStudioActive = useSimulationStore((s) => s.liveStudioActive);
  const selectedModuleId = useSimulationStore((s) => s.activeModuleId);
  const activePhysiologyModule = resolveActivePhysiologyModule(
    activeMode,
    activeDeepOrganBundleId,
    activeMicroScene,
    liveStudioActive,
    selectedModuleId,
  );

  const selectedName = selectedId ? structureById.get(selectedId)?.commonName : undefined;
  const hiddenCount = Object.keys(hiddenStructureIds).length;

  if (viewportWidth >= 1024) return null;

  const toggleSheet = (id: Exclude<MobileSheetId, 'none'>) => {
    if (mobileSheet === id) {
      setMobileSheet('none');
    } else {
      setMobileSheet(id, 'half');
    }
  };

  const sheetHeightClass =
    detent === 'full' ? 'h-[82dvh]' : detent === 'peek' ? 'h-[26dvh]' : 'h-[48dvh]';

  const sheetTitle =
    mobileSheet === 'systems'
      ? 'Anatomical Systems'
      : mobileSheet === 'inspector'
        ? selectedName ?? 'Anatomical Inspector'
        : mobileSheet === 'tools'
          ? 'Dissection & View Tools'
          : mobileSheet === 'cardiac'
            ? 'Living Heart Studio'
            : mobileSheet === 'physiology'
              ? 'HUMAN Live Physiology'
              : mobileSheet === 'micro'
                ? 'Micro & Molecular Observatory'
                : 'Guided Journey';

  return (
    <>
      {/* Snap-Point Bottom Sheet */}
      {mobileSheet !== 'none' && (
        <section
          aria-label={sheetTitle}
          data-testid={`mobile-sheet-${mobileSheet}`}
          onPointerDown={(e) => e.stopPropagation()}
          onTouchMove={(e) => e.stopPropagation()}
          onWheel={(e) => e.stopPropagation()}
          className={`hud-solid-panel fixed right-0 bottom-[calc(3.75rem+var(--safe-bottom))] left-0 flex flex-col overflow-hidden rounded-t-2xl border-x-0 border-b-0 transition-[height] duration-300 lg:hidden ${sheetHeightClass}`}
          style={{
            zIndex: 'var(--z-inspector)',
            transitionTimingFunction: 'var(--ease-instrument)',
          }}
        >
          {/* Sheet Detent Handle + Header */}
          <div
            className="flex items-center justify-between border-b px-4 py-2"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <h2 className="truncate text-xs font-semibold" style={{ color: 'var(--ink-primary)' }}>
              {sheetTitle}
            </h2>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label={detent === 'full' ? 'Shrink panel to half height' : 'Expand panel height'}
                onClick={() =>
                  setMobileSheetDetent(
                    detent === 'peek' ? 'half' : detent === 'half' ? 'full' : 'half',
                  )
                }
                className="touch-target flex h-8 w-8 items-center justify-center rounded-lg"
                style={{ color: 'var(--ink-secondary)' }}
              >
                {detent === 'full' ? (
                  <ChevronDown className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <ChevronUp className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                aria-label="Close bottom sheet"
                onClick={() => setMobileSheet('none')}
                className="touch-target flex h-8 w-8 items-center justify-center rounded-lg"
                style={{ color: 'var(--ink-secondary)' }}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Sheet Content */}
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            {mobileSheet === 'systems' && (
              <SystemNavigatorBody onStructureChosen={() => setMobileSheet('inspector', 'half')} />
            )}

            {mobileSheet === 'inspector' && (
              <StructureInspectorBody onClose={() => setMobileSheet('none')} />
            )}

            {mobileSheet === 'chapters' && (
              <ChapterNavigatorBody onAction={() => setMobileSheet('none')} />
            )}

            {mobileSheet === 'cardiac' && (
              <>
                <HumanLiveSystemBar activeModule="cardiac" />
                <CardiacControlPanelBody compact />
              </>
            )}

            {mobileSheet === 'physiology' &&
              activePhysiologyModule &&
              activePhysiologyModule !== 'cardiac' && (
                <>
                  <HumanLiveSystemBar activeModule={activePhysiologyModule} />
                  <PhysiologyStudioPanelBody moduleId={activePhysiologyModule} compact />
                </>
              )}

            {mobileSheet === 'micro' && <MicroControlPanelBody compact />}

            {mobileSheet === 'tools' && (
              <div className="observatory-scroll flex-1 space-y-4 overflow-y-auto p-4 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    aria-pressed={xrayMode}
                    onClick={toggleXrayMode}
                    className="obs-btn touch-target py-2"
                  >
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                    <span>X-Ray</span>
                  </button>
                  <button
                    type="button"
                    disabled={!selectedId && !isolatedId}
                    aria-pressed={Boolean(isolatedId)}
                    onClick={() => {
                      if (isolatedId) setIsolatedStructure(null);
                      else toggleIsolateSelected(selectedName);
                    }}
                    className="obs-btn touch-target py-2"
                  >
                    <Focus className="h-4 w-4" aria-hidden="true" />
                    <span>{isolatedId ? 'Unisolate' : 'Isolate'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={!selectedId}
                    onClick={() => {
                      if (selectedId) hideStructure(selectedId);
                    }}
                    className="obs-btn touch-target py-2"
                  >
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                    <span>Peel Selected</span>
                  </button>
                  <button
                    type="button"
                    disabled={dissectionUndoStack.length === 0}
                    onClick={undoDissection}
                    className="obs-btn touch-target py-2"
                  >
                    <Undo2 className="h-4 w-4" aria-hidden="true" />
                    <span>Undo ({hiddenCount})</span>
                  </button>
                </div>

                {/* Global Opacity */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label htmlFor="mobile-opacity" style={{ color: 'var(--ink-secondary)' }}>
                      Global Opacity
                    </label>
                    <span className="tabular-telemetry">{Math.round(globalOpacity * 100)}%</span>
                  </div>
                  <input
                    id="mobile-opacity"
                    type="range"
                    min={0.1}
                    max={1}
                    step={0.05}
                    value={globalOpacity}
                    onChange={(e) => setGlobalOpacity(Number(e.target.value))}
                    className="human-range"
                  />
                </div>

                {/* Exploded Assembly */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label htmlFor="mobile-explode" style={{ color: 'var(--ink-secondary)' }}>
                      Exploded Assembly
                    </label>
                    <span className="tabular-telemetry">{Math.round(explodedFactor * 100)}%</span>
                  </div>
                  <input
                    id="mobile-explode"
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={explodedFactor}
                    onChange={(e) => setExplodedFactor(Number(e.target.value))}
                    className="human-range"
                  />
                </div>

                {/* Cross-Section Plane */}
                <div className="space-y-2 border-t pt-3" style={{ borderColor: 'var(--border-hairline)' }}>
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <Scissors className="h-3.5 w-3.5" aria-hidden="true" style={{ color: 'var(--accent-bio)' }} />
                      <span>Cross-Section Plane</span>
                    </span>
                    <button
                      type="button"
                      aria-pressed={clipping.enabled}
                      onClick={() => setClippingEnabled(!clipping.enabled)}
                      className="obs-btn px-3 py-1"
                    >
                      {clipping.enabled ? 'Active' : 'Off'}
                    </button>
                  </div>
                  {clipping.enabled && (
                    <>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['coronal', 'sagittal', 'transverse'] as SectionAxis[]).map((ax) => (
                          <button
                            key={ax}
                            type="button"
                            aria-pressed={clipping.axis === ax}
                            onClick={() => setClippingAxis(ax)}
                            className="obs-btn py-1.5 capitalize"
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
                          aria-label="Mobile section slice depth"
                          onChange={(e) => setClippingOffset(Number(e.target.value))}
                          className="human-range flex-1"
                        />
                        <button type="button" onClick={toggleClippingInvert} className="obs-btn px-2.5 py-1">
                          Flip
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {(
                          [
                            ['all', 'Entire Specimen'],
                            ['selected', 'Selected Only'],
                          ] as [ClippingScope, string][]
                        ).map(([scopeId, label]) => (
                          <button
                            key={scopeId}
                            type="button"
                            aria-pressed={clipping.scope === scopeId}
                            onClick={() => setClippingScope(scopeId)}
                            className="obs-btn py-1.5 text-[11px]"
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>

                {(hiddenCount > 0 || explodedFactor > 0 || xrayMode || globalOpacity < 1) && (
                  <button type="button" onClick={restoreAllDissection} className="obs-btn touch-target w-full py-2">
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Restore Specimen</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Thumb-Friendly Bottom Action Dock (< 1024px) */}
      <nav
        aria-label="Mobile Explorer Controls"
        data-testid="mobile-bottom-dock"
        onPointerDown={(e) => e.stopPropagation()}
        className="fixed right-0 bottom-0 left-0 grid grid-cols-5 border-t px-1 py-1 lg:hidden"
        style={{
          zIndex: 'var(--z-inspector)',
          backgroundColor: 'var(--surface-panel-solid)',
          borderColor: 'var(--border-hairline)',
          paddingBottom: 'calc(0.25rem + var(--safe-bottom))',
        }}
      >
        <MobileDockItem
          icon={<Layers className="h-4 w-4" aria-hidden="true" />}
          label="Systems"
          active={mobileSheet === 'systems'}
          onClick={() => toggleSheet('systems')}
        />
        <MobileDockItem
          icon={<BookOpen className="h-4 w-4" aria-hidden="true" />}
          label="Inspect"
          active={mobileSheet === 'inspector'}
          badge={Boolean(selectedId)}
          onClick={() => toggleSheet('inspector')}
        />
        <MobileDockItem
          icon={<SlidersHorizontal className="h-4 w-4" aria-hidden="true" />}
          label="Tools"
          active={mobileSheet === 'tools' || xrayMode || clipping.enabled}
          onClick={() => toggleSheet('tools')}
        />
        <MobileDockItem
          icon={<Compass className="h-4 w-4" aria-hidden="true" />}
          label="Journey"
          active={mobileSheet === 'chapters'}
          onClick={() => toggleSheet('chapters')}
        />
        <MobileDockItem
          icon={<RotateCcw className="h-4 w-4" aria-hidden="true" />}
          label="Reset"
          active={false}
          onClick={() => requestPresetView('reset')}
        />
      </nav>
    </>
  );
}

function MobileDockItem({
  icon,
  label,
  active,
  badge = false,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  active: boolean;
  badge?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className="touch-target relative flex flex-col items-center justify-center gap-0.5 rounded-lg py-1 text-[10px] font-medium transition-colors"
      style={{
        color: active ? 'var(--accent-bio)' : 'var(--ink-secondary)',
        backgroundColor: active ? 'var(--accent-bio-surface)' : 'transparent',
      }}
    >
      <span className="relative">
        {icon}
        {badge && (
          <span
            aria-hidden="true"
            className="absolute -top-0.5 -right-1 h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: 'var(--accent-bio)' }}
          />
        )}
      </span>
      <span>{label}</span>
    </button>
  );
}
