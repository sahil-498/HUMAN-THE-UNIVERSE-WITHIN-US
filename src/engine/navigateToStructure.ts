import {
  BIOLOGICAL_SCALE_BY_ID,
  resolveUnifiedStructure,
} from './microscopic/biologicalScaleRegistry';
import { useAtlasDataStore } from '../store/useAtlasDataStore';
import { useCameraStore } from '../store/useCameraStore';
import { useLayerStore } from '../store/useLayerStore';
import { useMicroStore } from '../store/useMicroStore';
import { useObservatoryStore } from '../store/useObservatoryStore';
import { useSelectionStore } from '../store/useSelectionStore';

/**
 * Unified spatial navigation action across ALL 8 biological scales:
 * selects an anatomical, tissue, cellular, organelle, or molecular structure,
 * transitions smoothly out of the hero entrance into the explorer if needed,
 * opens the contextual inspector, activates its owning 3D mode / micro studio /
 * molecular dataset, and smoothly frames its metric bounds.
 */
export function navigateToStructure(
  structureId: string,
  options: { focusCamera?: boolean; openInspector?: boolean; stayInFreeInspect?: boolean } = {
    focusCamera: true,
    openInspector: true,
    stayInFreeInspect: false,
  },
): void {
  const { structureById, bundleById } = useAtlasDataStore.getState();
  const { structure, scaleEntry } = resolveUnifiedStructure(structureId, structureById);
  if (!structure) return;

  const layerStore = useLayerStore.getState();
  const selStore = useSelectionStore.getState();
  const uiStore = useObservatoryStore.getState();
  const microStore = useMicroStore.getState();

  if (uiStore.experienceView === 'hero' && !options.stayInFreeInspect) {
    uiStore.enterExplorer();
  }

  selStore.selectStructure(structure.id, structure.commonName);

  if (options.openInspector !== false) {
    if (uiStore.viewportWidth < 1024) {
      uiStore.setMobileSheet('inspector', 'half');
    } else if (!uiStore.focusMode) {
      uiStore.setRightInspectorOpen(true);
    }
  }

  // Clear isolation on another structure so the newly selected structure is visible
  if (selStore.isolatedStructureId && selStore.isolatedStructureId !== structure.id) {
    selStore.setIsolatedStructure(null);
  }

  // Handle Mission 05 Microscopic & Molecular Biological Scale Registry destinations
  const regEntry = scaleEntry ?? BIOLOGICAL_SCALE_BY_ID.get(structureId);
  if (regEntry?.targetMode === 'micro' && regEntry.targetMicroScene) {
    microStore.setActiveMicroScene(regEntry.targetMicroScene);
    if (layerStore.activeMode !== 'micro') {
      layerStore.setActiveMode('micro');
    }
    uiStore.setActiveNavSection('micro');
    return;
  }

  if (regEntry?.targetMode === 'molecular' && regEntry.targetMoleculeId) {
    microStore.setActiveMoleculeId(regEntry.targetMoleculeId);
    if (layerStore.activeMode !== 'molecular') {
      layerStore.setActiveMode('molecular');
    }
    uiStore.setActiveNavSection('micro');
    return;
  }

  if (structure.meshIds.length === 0) {
    // Organ-level parent concepts that own a Deep Organ Studio (e.g. Right eye, Left eye, Right middle & inner ear)
    const studioId =
      structure.deepOrganBundleId ?? structure.studioBundleIds?.[0];
    const studioBundle = studioId ? bundleById.get(studioId) : undefined;
    if (studioBundle && studioBundle.mode === 'deep-organ') {
      if (
        layerStore.activeMode !== 'deep-organ' ||
        layerStore.activeDeepOrganBundleId !== studioBundle.bundleId
      ) {
        layerStore.setActiveMode('deep-organ', studioBundle.bundleId);
      }
      if (options.focusCamera !== false) {
        const minB = studioBundle.boundsMin;
        const maxB = studioBundle.boundsMax;
        queueMicrotask(() => {
          useCameraStore.getState().focusBounds(minB, maxB);
        });
      }
    }
    return;
  }

  // Prefer binding matching the active Deep Organ Studio first, then active sex mode (or shared 'both')
  const preferredBinding =
    (layerStore.activeMode === 'deep-organ'
      ? structure.meshIds.find((m) => m.bundleId === layerStore.activeDeepOrganBundleId)
      : undefined) ??
    structure.meshIds.find((m) =>
      layerStore.activeMode === 'full-body-female'
        ? m.sex === 'female' || m.sex === 'both'
        : m.sex === 'male' || m.sex === 'both',
    ) ??
    structure.meshIds[0];
  if (!preferredBinding) return;

  if (preferredBinding.bundleId === 'du-lower-limb-female') {
    layerStore.showStructure(structure.id);
  }
  const targetBundle = bundleById.get(preferredBinding.bundleId);
  if (targetBundle) {
    if (targetBundle.mode === 'deep-organ') {
      if (
        layerStore.activeMode !== 'deep-organ' ||
        layerStore.activeDeepOrganBundleId !== targetBundle.bundleId
      ) {
        layerStore.setActiveMode('deep-organ', targetBundle.bundleId);
      }
    } else if (targetBundle.mode === 'molecular') {
      microStore.setActiveMoleculeId('2dn1');
      if (layerStore.activeMode !== 'molecular') {
        layerStore.setActiveMode('molecular');
      }
      return;
    } else if (targetBundle.mode !== layerStore.activeMode) {
      layerStore.setActiveMode(targetBundle.mode);
    }

    if (
      (targetBundle.mode === 'full-body-male' || targetBundle.mode === 'full-body-female') &&
      !useLayerStore.getState().bundleVisibility[targetBundle.bundleId]
    ) {
      useLayerStore.getState().setBundleVisibility(targetBundle.bundleId, true);
    }
  }

  if (options.focusCamera !== false && preferredBinding.boundsMin && preferredBinding.boundsMax) {
    const minB = preferredBinding.boundsMin;
    const maxB = preferredBinding.boundsMax;
    queueMicrotask(() => {
      useCameraStore.getState().focusBounds(minB, maxB);
    });
  }
}
