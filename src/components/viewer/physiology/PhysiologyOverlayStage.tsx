import { lazy, Suspense } from 'react';
import { resolveActivePhysiologyModule } from '../../../engine/physiology/studioLauncher';
import { useLayerStore } from '../../../store/useLayerStore';
import { useMicroStore } from '../../../store/useMicroStore';
import { useSimulationStore } from '../../../store/useSimulationStore';

const RespiratoryOverlay = lazy(() =>
  import('./RespiratoryOverlay').then((m) => ({ default: m.RespiratoryOverlay })),
);
const NeuralOverlay = lazy(() =>
  import('./NeuralOverlay').then((m) => ({ default: m.NeuralOverlay })),
);
const MuscularOverlay = lazy(() =>
  import('./MuscularOverlay').then((m) => ({ default: m.MuscularOverlay })),
);
const CirculationOverlay = lazy(() =>
  import('./CirculationOverlay').then((m) => ({ default: m.CirculationOverlay })),
);
const DigestiveOverlay = lazy(() =>
  import('./DigestiveOverlay').then((m) => ({ default: m.DigestiveOverlay })),
);
const RenalOverlay = lazy(() =>
  import('./RenalOverlay').then((m) => ({ default: m.RenalOverlay })),
);
const ReproductiveOverlay = lazy(() =>
  import('./ReproductiveOverlay').then((m) => ({ default: m.ReproductiveOverlay })),
);
const EndocrineOverlay = lazy(() =>
  import('./EndocrineOverlay').then((m) => ({ default: m.EndocrineOverlay })),
);

/**
 * Lazy-Loaded Single-Active Physiology Overlay Stage:
 * Mounts strictly ONE active macro/deep-organ physiological visualization overlay
 * at a time inside the single persistent WebGL2 canvas so inactive modules allocate
 * zero GPU buffers and perform zero per-frame work.
 */
export function PhysiologyOverlayStage() {
  const activeMode = useLayerStore((s) => s.activeMode);
  const activeDeepOrganBundleId = useLayerStore((s) => s.activeDeepOrganBundleId);
  const activeMicroScene = useMicroStore((s) => s.activeMicroScene);
  const liveStudioActive = useSimulationStore((s) => s.liveStudioActive);
  const selectedModuleId = useSimulationStore((s) => s.activeModuleId);

  if (activeMode === 'micro' || activeMode === 'molecular') return null;

  const activeModule = resolveActivePhysiologyModule(
    activeMode,
    activeDeepOrganBundleId,
    activeMicroScene,
    liveStudioActive,
    selectedModuleId,
  );

  if (!activeModule || activeModule === 'cardiac') return null;

  return (
    <Suspense fallback={null}>
      {activeModule === 'respiratory' && activeDeepOrganBundleId === 'hra-lung-male' && (
        <RespiratoryOverlay />
      )}
      {activeModule === 'neural' && activeDeepOrganBundleId === 'hra-brain-male' && (
        <NeuralOverlay />
      )}
      {activeModule === 'muscular' && activeMode === 'full-body-male' && <MuscularOverlay />}
      {activeModule === 'circulation' && activeMode === 'full-body-male' && <CirculationOverlay />}
      {activeModule === 'digestive' && activeMode === 'full-body-male' && <DigestiveOverlay />}
      {activeModule === 'renal' && activeDeepOrganBundleId.startsWith('hra-kidney-') && (
        <RenalOverlay />
      )}
      {activeModule === 'reproductive' &&
        (activeDeepOrganBundleId === 'hra-pelvis-reproductive-female' ||
          activeDeepOrganBundleId === 'hra-uterus-female') && <ReproductiveOverlay />}
      {activeModule === 'endocrine' && activeMode === 'full-body-male' && <EndocrineOverlay />}
    </Suspense>
  );
}
