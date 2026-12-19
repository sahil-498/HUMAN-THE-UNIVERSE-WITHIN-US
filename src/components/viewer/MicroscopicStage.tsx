import { lazy } from 'react';
import { useMicroStore } from '../../store/useMicroStore';
import { BloodstreamScene } from './micro/BloodstreamScene';
import { CardiacTissueScene } from './micro/CardiacTissueScene';
import { ErythrocyteScene } from './micro/ErythrocyteScene';
import { MitochondrionScene } from './micro/MitochondrionScene';
import { NucleatedCellScene } from './micro/NucleatedCellScene';

const AlveolusScene = lazy(() =>
  import('./micro/AlveolusScene').then((m) => ({ default: m.AlveolusScene })),
);
const NeuronSynapseScene = lazy(() =>
  import('./micro/NeuronSynapseScene').then((m) => ({ default: m.NeuronSynapseScene })),
);
const SarcomereScene = lazy(() =>
  import('./micro/SarcomereScene').then((m) => ({ default: m.SarcomereScene })),
);
const VillusScene = lazy(() =>
  import('./micro/VillusScene').then((m) => ({ default: m.VillusScene })),
);
const NephronScene = lazy(() =>
  import('./micro/NephronScene').then((m) => ({ default: m.NephronScene })),
);

/**
 * Single-Canvas Microscopic Stage Orchestrator:
 * Mounts strictly ONE active microscopic biological scale scene at a time inside
 * the persistent WebGL2 canvas so inactive stages dispose all GPU resources deterministically.
 */
export function MicroscopicStage() {
  const activeMicroScene = useMicroStore((s) => s.activeMicroScene);

  // AnatomyCanvas also retains this stage during cold molecular entry.

  switch (activeMicroScene) {
    case 'bloodstream':
      return <BloodstreamScene />;
    case 'erythrocyte':
      return <ErythrocyteScene />;
    case 'nucleated-cell':
      return <NucleatedCellScene />;
    case 'mitochondrion':
      return <MitochondrionScene />;
    case 'cardiac-tissue':
      return <CardiacTissueScene />;
    case 'alveolus':
      return <AlveolusScene />;
    case 'neuron-synapse':
      return <NeuronSynapseScene />;
    case 'sarcomere':
      return <SarcomereScene />;
    case 'villus':
      return <VillusScene />;
    case 'nephron':
      return <NephronScene />;
    default:
      return null;
  }
}
