import { useAtlasDataStore } from '../../store/useAtlasDataStore';
import { useCameraStore } from '../../store/useCameraStore';
import { useLayerStore } from '../../store/useLayerStore';
import { useMicroStore } from '../../store/useMicroStore';
import { useObservatoryStore } from '../../store/useObservatoryStore';
import { useSelectionStore } from '../../store/useSelectionStore';
import { useSimulationStore } from '../../store/useSimulationStore';
import type { MicroSceneId, MoleculeId } from '../microscopic/biologicalScaleRegistry';
import { PHYSIOLOGY_MODULE_REGISTRY } from './registry';
import type { HumanLiveModuleId } from './types';

export interface LaunchStudioOptions {
  /** Optional explicit sex override (e.g. male vs female heart or kidney). */
  sex?: 'male' | 'female';
  /** Optional explicit deep organ bundle ID (e.g. hra-kidney-right-female). */
  deepOrganBundleId?: string;
  /** Optional jump directly into one of the module's microscopic stages. */
  microScene?: MicroSceneId;
  /** Optional jump directly into a linked molecular PDB structure. */
  moleculeId?: MoleculeId;
}

/**
 * Configures the Observatory mode, anatomical layers, camera framing, and active
 * physiology module cleanly for any of the 9 HUMAN Live biological studios.
 *
 * Guarantees:
 * - Preserves male/female provenance (never fabricates missing female somatic musculature).
 * - Keeps pregnancy context (`hra-placenta-female`) strictly separate from non-pregnant reproductive cycle.
 * - Pauses previously running inactive modules so zero background simulations consume CPU.
 */
export function launchPhysiologyStudio(
  moduleId: HumanLiveModuleId,
  options: LaunchStudioOptions = {},
): void {
  const ui = useObservatoryStore.getState();
  const layer = useLayerStore.getState();
  const sim = useSimulationStore.getState();
  const sel = useSelectionStore.getState();
  const micro = useMicroStore.getState();
  const atlas = useAtlasDataStore.getState();
  const cam = useCameraStore.getState();

  if (ui.experienceView === 'hero') {
    ui.enterExplorer({ openLeftDock: false });
  }

  // Stop any other active physiology module before switching
  sim.pauseAllModules();
  sim.setActiveModuleId(moduleId);
  sim.setLiveStudioActive(true);
  sim.setControlPanelExpanded(true);

  ui.setLeftDockOpen(false);
  ui.setChapterDrawerOpen(false);
  ui.setPhysiologyPreviewOpen(false);
  ui.setActiveNavSection('physiology');
  sel.selectStructure(null);

  // Optional direct molecular destination (e.g., Hemoglobin PDB 2DN1 from Circulation/Lungs)
  if (options.moleculeId) {
    micro.setActiveMoleculeId(options.moleculeId);
    layer.setActiveMode('molecular');
    ui.setActiveNavSection('micro');
    return;
  }

  // Optional direct microscopic studio destination (e.g., Alveolus, Neuron & Synapse, Sarcomere, Villus, Nephron)
  if (options.microScene) {
    micro.setActiveMicroScene(options.microScene);
    layer.setActiveMode('micro');
    return;
  }

  const def = PHYSIOLOGY_MODULE_REGISTRY[moduleId];
  const bundles = atlas.manifest?.bundles ?? [];

  const setFullBodyLayers = (
    mode: 'full-body-male' | 'full-body-female',
    visibleBundleIds: string[],
    opacities: Record<string, number> = {},
  ) => {
    layer.setActiveMode(mode);
    const visSet = new Set(visibleBundleIds);
    for (const b of bundles) {
      if (b.mode === mode) {
        layer.setBundleVisibility(b.bundleId, visSet.has(b.bundleId));
        layer.setBundleOpacity(b.bundleId, opacities[b.bundleId] ?? 1.0);
      }
    }
  };

  switch (moduleId) {
    case 'cardiac': {
      const target =
        options.deepOrganBundleId ??
        (options.sex === 'female' ? 'hra-heart-female' : 'hra-heart-male');
      layer.setActiveMode('deep-organ', target);
      break;
    }

    case 'respiratory': {
      const target = options.deepOrganBundleId ?? 'hra-lung-male';
      layer.setActiveMode('deep-organ', target);
      break;
    }

    case 'neural': {
      const target = options.deepOrganBundleId ?? 'hra-brain-male';
      layer.setActiveMode('deep-organ', target);
      break;
    }

    case 'muscular': {
      // Strictly male reference for elbow musculature (no fabricated female upper-limb muscles)
      setFullBodyLayers(
        'full-body-male',
        ['atlas-skeletal', 'atlas-muscular'],
        { 'atlas-skeletal': 1.0, 'atlas-muscular': 0.96 },
      );
      // Frame the left elbow & biceps/triceps cleanly
      cam.focusBounds([0.11, 0.88, -0.1], [0.31, 1.42, 0.25]);
      break;
    }

    case 'circulation': {
      setFullBodyLayers(
        'full-body-male',
        [
          'atlas-skeletal',
          'atlas-cardiovascular-heart',
          'atlas-cardiovascular-arteries',
          'atlas-cardiovascular-veins',
          'atlas-respiratory',
        ],
        {
          'atlas-skeletal': 0.24,
          'atlas-respiratory': 0.32,
          'atlas-cardiovascular-heart': 1.0,
          'atlas-cardiovascular-arteries': 1.0,
          'atlas-cardiovascular-veins': 1.0,
        },
      );
      cam.focusBounds([-0.24, 0.85, -0.15], [0.24, 1.62, 0.15]);
      break;
    }

    case 'digestive': {
      setFullBodyLayers(
        'full-body-male',
        ['atlas-skeletal', 'atlas-digestive'],
        { 'atlas-skeletal': 0.22, 'atlas-digestive': 1.0 },
      );
      cam.focusBounds([-0.16, 0.82, -0.12], [0.16, 1.48, 0.12]);
      break;
    }

    case 'renal': {
      const target =
        options.deepOrganBundleId ??
        (options.sex === 'female' ? 'hra-kidney-left-female' : 'hra-kidney-left-male');
      layer.setActiveMode('deep-organ', target);
      break;
    }

    case 'reproductive': {
      // Strictly non-pregnant female pelvic & reproductive reference studio
      const target = options.deepOrganBundleId ?? 'hra-pelvis-reproductive-female';
      layer.setActiveMode('deep-organ', target);
      break;
    }

    case 'endocrine': {
      setFullBodyLayers(
        'full-body-male',
        [
          'atlas-skeletal',
          'atlas-endocrine',
          'atlas-digestive',
          'atlas-cardiovascular-heart',
          'atlas-muscular',
        ],
        {
          'atlas-skeletal': 0.2,
          'atlas-muscular': 0.25,
          'atlas-digestive': 0.82,
          'atlas-cardiovascular-heart': 0.72,
          'atlas-endocrine': 1.0,
        },
      );
      cam.focusBounds([-0.24, 0.92, -0.14], [0.24, 1.64, 0.14]);
      break;
    }

    default: {
      if (def.targetBundleId) {
        layer.setActiveMode(def.targetMode, def.targetBundleId);
      } else {
        layer.setActiveMode(def.targetMode);
      }
      break;
    }
  }
}

/**
 * Resolves which HUMAN Live module naturally corresponds to the current viewport mode/bundle/micro scene,
 * returning null if the user is browsing general static anatomy without an active live studio.
 */
export function resolveActivePhysiologyModule(
  activeMode: string,
  activeDeepOrganBundleId: string,
  activeMicroScene: MicroSceneId,
  liveStudioActive: boolean,
  selectedModuleId: string,
): HumanLiveModuleId | null {
  if (activeMode === 'deep-organ') {
    if (activeDeepOrganBundleId === 'hra-heart-male' || activeDeepOrganBundleId === 'hra-heart-female') {
      return 'cardiac';
    }
    if (activeDeepOrganBundleId === 'hra-lung-male') {
      return 'respiratory';
    }
    if (activeDeepOrganBundleId === 'hra-brain-male' && liveStudioActive && selectedModuleId === 'neural') {
      return 'neural';
    }
    if (
      (activeDeepOrganBundleId.startsWith('hra-kidney-') && liveStudioActive && selectedModuleId === 'renal')
    ) {
      return 'renal';
    }
    if (
      (activeDeepOrganBundleId === 'hra-pelvis-reproductive-female' ||
        activeDeepOrganBundleId === 'hra-uterus-female') &&
      liveStudioActive &&
      selectedModuleId === 'reproductive'
    ) {
      return 'reproductive';
    }
    if (
      activeDeepOrganBundleId === 'hra-liver-biliary-female' &&
      liveStudioActive &&
      selectedModuleId === 'digestive'
    ) {
      return 'digestive';
    }
    return null;
  }

  if (activeMode === 'micro') {
    if (activeMicroScene === 'alveolus') return 'respiratory';
    if (activeMicroScene === 'neuron-synapse') return 'neural';
    if (activeMicroScene === 'sarcomere') return 'muscular';
    if (activeMicroScene === 'villus') return 'digestive';
    if (activeMicroScene === 'nephron') return 'renal';
    return null;
  }

  if (
    liveStudioActive &&
    (activeMode === 'full-body-male' || activeMode === 'full-body-female') &&
    (selectedModuleId === 'muscular' ||
      selectedModuleId === 'circulation' ||
      selectedModuleId === 'digestive' ||
      selectedModuleId === 'endocrine' ||
      selectedModuleId === 'respiratory')
  ) {
    return selectedModuleId;
  }

  return null;
}
