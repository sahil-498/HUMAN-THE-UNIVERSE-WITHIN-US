import { create } from 'zustand';
import { useAtlasDataStore } from '../store/useAtlasDataStore';
import { useCameraStore } from '../store/useCameraStore';
import { useLayerStore } from '../store/useLayerStore';
import { useMicroStore } from '../store/useMicroStore';
import { useObservatoryStore } from '../store/useObservatoryStore';
import { useSelectionStore } from '../store/useSelectionStore';
import { useSimulationStore } from '../store/useSimulationStore';
import { resolveActivePhysiologyModule, launchPhysiologyStudio } from '../engine/physiology/studioLauncher';
import type { CameraPresetView } from '../store/useCameraStore';
import type { IdentificationQuestion, LessonStep, Specimen } from './schema';

export const useLearnViewport = create<{
  active: boolean;
  catalogue: boolean;
  intercept: ((id: string | null) => void) | null;
}>(() => ({ active: false, catalogue: false, intercept: null }));

export function prepareLearning() {
  const { activeMode, activeDeepOrganBundleId, bundleVisibility, bundleOpacity, globalOpacity,
    xrayMode, clipping, hiddenStructureIds, explodedFactor, dissectionUndoStack, dissectionRedoStack } = useLayerStore.getState();
  const { activeMicroScene, activeMoleculeId, bloodstreamPlaying } = useMicroStore.getState();
  const { showAnatomyLabels, showValvesOnly, showInternalView, controlPanelExpanded } = useSimulationStore.getState();
  const { selectedStructureId, isolatedStructureId } = useSelectionStore.getState();
  const { leftDockOpen, rightInspectorOpen, mobileSheet, mobileSheetDetent, focusMode } = useObservatoryStore.getState();
  const restore = () => {
    stopDemonstrations();
    useObservatoryStore.getState().enterExplorer();
    useLayerStore.setState({ activeMode, activeDeepOrganBundleId, bundleVisibility, bundleOpacity,
      globalOpacity, xrayMode, clipping, hiddenStructureIds, explodedFactor, dissectionUndoStack, dissectionRedoStack });
    useMicroStore.setState({ activeMicroScene, activeMoleculeId, bloodstreamPlaying });
    useSimulationStore.setState({ showAnatomyLabels, showValvesOnly, showInternalView, controlPanelExpanded });
    useSelectionStore.getState().selectStructure(selectedStructureId,
      selectedStructureId ? useAtlasDataStore.getState().structureById.get(selectedStructureId)?.commonName : undefined);
    useSelectionStore.getState().setIsolatedStructure(isolatedStructureId);
    useObservatoryStore.setState({ leftDockOpen, rightInspectorOpen, mobileSheet, mobileSheetDetent, focusMode });
    useCameraStore.getState().requestPresetView('reset');
    useLearnViewport.setState({ active: false, catalogue: false, intercept: null });
  };
  stopDemonstrations();
  useObservatoryStore.getState().enterExplorer({ openLeftDock: false });
  useObservatoryStore.setState({ activeNavSection: 'learning', focusMode: false, rightInspectorOpen: false,
    mobileSheet: 'none', searchPaletteOpen: false, inlineSearchOpen: false, activeBottomPopover: 'none' });
  useLearnViewport.setState({ active: true, intercept: null });
  return restore;
}

export function stopDemonstrations() {
  const sim = useSimulationStore.getState();
  sim.pauseAllModules();
  sim.setLiveStudioActive(false);
  sim.setShowAnatomyLabels(false);
  useMicroStore.getState().setBloodstreamPlaying(false);
}

export function bundlesOf(specimen: Specimen): readonly string[] {
  if (specimen.kind === 'body') return specimen.bundles;
  if (specimen.kind === 'organ') return [specimen.bundle];
  return [];
}

export function studyBounds(ids: readonly string[], bundles: readonly string[]) {
  const source = useAtlasDataStore.getState().structureById;
  const bounds = ids.flatMap((id) => source.get(id)?.meshIds.filter((m) => bundles.includes(m.bundleId)) ?? []);
  if (!bounds.length) return null;
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const binding of bounds) {
    if (!binding.boundsMin || !binding.boundsMax) continue;
    for (const axis of [0, 1, 2] as const) {
      min[axis] = Math.min(min[axis], binding.boundsMin[axis]);
      max[axis] = Math.max(max[axis], binding.boundsMax[axis]);
    }
  }
  return Number.isFinite(min[0]) ? { min, max } : null;
}

export function selectStudyStructure(id: string | null) {
  useSelectionStore.getState().selectStructure(id,
    id ? useAtlasDataStore.getState().structureById.get(id)?.commonName : undefined);
}

export function openSpecimen(specimen: Specimen, options: {
  highlight?: string; frameIds?: readonly string[]; restrictTo?: readonly string[];
  extraBundles?: readonly string[]; view?: CameraPresetView; keepPose?: boolean;
} = {}) {
  stopDemonstrations();
  selectStudyStructure(null);
  useSelectionStore.getState().setHoveredStructure(null);
  useSelectionStore.getState().setIsolatedStructure(null);
  const layer = useLayerStore.getState();
  const sim = useSimulationStore.getState();
  const micro = useMicroStore.getState();
  const atlas = useAtlasDataStore.getState();
  layer.setGlobalOpacity(1);
  layer.setXrayMode(false);
  layer.restoreAllDissection();
  layer.setClippingEnabled(false);
  sim.setShowValvesOnly(false);
  sim.setShowInternalView(false);

  if (specimen.kind === 'physiology') {
    launchPhysiologyStudio(specimen.module);
    sim.restartModule(specimen.module);
    sim.setModulePlaying(specimen.module, false);
    useObservatoryStore.getState().setActiveNavSection('learning');
  } else if (specimen.kind === 'micro') {
    micro.setActiveMicroScene(specimen.scene);
    layer.setActiveMode('micro');
  } else if (specimen.kind === 'molecule') {
    micro.setActiveMoleculeId(specimen.molecule);
    layer.setActiveMode('molecular');
  } else {
    const bundleIds = [...bundlesOf(specimen), ...(options.extraBundles ?? [])];
    if (specimen.kind === 'organ') {
      layer.setActiveMode('deep-organ', specimen.bundle);
      layer.setBundleOpacity(specimen.bundle, 1);
    } else {
      const mode = specimen.reference === 'male' ? 'full-body-male' : 'full-body-female';
      layer.setActiveMode(mode);
      for (const bundle of atlas.manifest?.bundles ?? []) {
        if (bundle.mode !== mode) continue;
        layer.setBundleVisibility(bundle.bundleId, bundleIds.includes(bundle.bundleId));
        if (bundleIds.includes(bundle.bundleId)) layer.setBundleOpacity(bundle.bundleId, 1);
      }
    }
    if (options.restrictTo) {
      const allowed = new Set(options.restrictTo);
      const hidden = Object.fromEntries((atlas.database?.structures ?? [])
        .filter((structure) => !allowed.has(structure.id) &&
          structure.meshIds.some((binding) => bundlesOf(specimen).includes(binding.bundleId)))
        .map((structure) => [structure.id, true]));
      useLayerStore.setState({ hiddenStructureIds: hidden });
    }
  }
  if (options.highlight) selectStudyStructure(options.highlight);
  const bounds = studyBounds(options.frameIds ?? (options.highlight ? [options.highlight] : []), bundlesOf(specimen));
  const camera = useCameraStore.getState();
  if (options.keepPose) return;
  if (specimen.kind !== 'physiology') camera.requestPresetView(options.view ?? 'anterior');
  if (bounds) camera.focusBounds(bounds.min, bounds.max);
}

export function openLessonStep(step: LessonStep) {
  openSpecimen(step.specimen, { highlight: step.highlight, view: step.view });
}

export function boundTo(specimen: Specimen, id: string) {
  return useAtlasDataStore.getState().structureById.get(id)?.meshIds
    .some((binding) => bundlesOf(specimen).includes(binding.bundleId)) ?? false;
}

export function canUseIdentification(question: IdentificationQuestion) {
  return question.candidates.includes(question.correct) &&
    question.candidates.every((id) => boundTo(question.specimen, id));
}

export function currentStudyModule() {
  const layer = useLayerStore.getState();
  const sim = useSimulationStore.getState();
  return resolveActivePhysiologyModule(layer.activeMode, layer.activeDeepOrganBundleId,
    useMicroStore.getState().activeMicroScene, sim.liveStudioActive, sim.activeModuleId);
}
