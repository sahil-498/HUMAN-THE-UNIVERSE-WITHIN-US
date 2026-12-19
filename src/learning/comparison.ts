import { comparisonCamera } from '../components/viewer/CameraDirector';
import { useSelectionStore } from '../store/useSelectionStore';
import { useLayerStore } from '../store/useLayerStore';
import { body, heart, organ, skeleton } from './lessons';
import type { Specimen } from './schema';
import { boundTo, openSpecimen, selectStudyStructure } from './viewport';

interface ComparisonSide {
  label: string;
  specimen: Specimen;
  landmarks?: readonly string[];
}
interface Comparison {
  id: string;
  title: string;
  sides: readonly [ComparisonSide, ComparisonSide];
  note: string;
  contextualLayers?: readonly [readonly string[], readonly string[]];
  preserveCamera: boolean;
}

export const comparisons: readonly Comparison[] = [
  {
    id: 'skeletal-frame', title: 'Reference skeletons', preserveCamera: true,
    sides: [
      { label: 'Male reference', specimen: skeleton, landmarks: ['FMA24475', 'FMA24474'] },
      { label: 'Female reference', specimen: body('female', 'atlas-skeletal-female'), landmarks: ['FMA24475', 'FMA24474'] },
    ],
    contextualLayers: [['atlas-urinary'], ['atlas-urinary-female']],
    note: 'The skeletons come from different reference individuals. Stature, shape, pose and segmentation vary by donor and dataset. Differences here cannot establish a population-level sex difference.',
  },
  {
    id: 'kidney-bilateral', title: 'Left and right kidney studios', preserveCamera: true,
    sides: [
      { label: 'Left kidney', specimen: organ('hra-kidney-left-male'), landmarks: ['HRA_VH_M_kidney_capsule_L'] },
      { label: 'Right kidney', specimen: organ('hra-kidney-right-male'), landmarks: ['HRA_VH_M_kidney_capsule_R'] },
    ],
    note: 'The two HRA organ scenes have separate local origins. Linked framing uses each model’s bounds. The scenes are independently centered and are not overlaid in full-body coordinates.',
  },
  {
    id: 'kidney-reference', title: 'Left kidney reference specimens', preserveCamera: true,
    sides: [
      { label: 'Male reference', specimen: organ('hra-kidney-left-male'), landmarks: ['HRA_VH_M_kidney_capsule_L'] },
      { label: 'Female reference', specimen: organ('hra-kidney-left-female'), landmarks: ['HRA_VH_F_kidney_capsule_L'] },
    ],
    note: 'Both are left kidney specimens from HRA. Differences in visible surfaces and internal segments reflect the donors and the source segmentation.',
  },
  {
    id: 'heart-reference', title: 'Heart valves across references', preserveCamera: true,
    sides: [
      { label: 'Male reference', specimen: heart, landmarks: ['HRA_VH_M_mitral_valve', 'HRA_VH_M_aortic_valve'] },
      { label: 'Female reference', specimen: organ('hra-heart-female'), landmarks: ['HRA_VH_F_mitral_valve', 'HRA_VH_F_aortic_valve'] },
    ],
    note: 'The valve landmarks correspond across two HRA specimens. Missing or differently segmented meshes do not imply that a structure is absent in a population.',
  },
  {
    id: 'renal-scale', title: 'Kidney to nephron', preserveCamera: false,
    sides: [
      { label: 'Kidney specimen', specimen: organ('hra-kidney-left-male'), landmarks: ['HRA_VH_M_kidney_capsule_L'] },
      { label: 'Illustrative nephron', specimen: { kind: 'micro', scene: 'nephron' } },
    ],
    note: 'The nephron is a separate educational illustration. Each stage uses its own physical scale and framing.',
  },
];

export function switchComparison(comparison: Comparison, from: 0 | 1, to: 0 | 1, showContext: boolean) {
  const previous = comparison.sides[from];
  const next = comparison.sides[to];
  const selected = useSelectionStore.getState().selectedStructureId;
  const linkedIndex = selected ? previous.landmarks?.indexOf(selected) ?? -1 : -1;
  const mapped = linkedIndex >= 0 ? next.landmarks?.[linkedIndex] : undefined;
  const equivalent = mapped ?? (selected && boundTo(next.specimen, selected) ? selected : undefined);
  comparisonCamera.pending = comparison.preserveCamera ? comparisonCamera.capture?.() ?? null : null;
  openSpecimen(next.specimen, { keepPose: comparison.preserveCamera, extraBundles: showContext ? comparison.contextualLayers?.[to] : [] });
  selectStudyStructure(equivalent ?? null);
  return Boolean(selected && !equivalent);
}

export function setComparisonContext(comparison: Comparison, side: 0 | 1, visible: boolean) {
  for (const id of comparison.contextualLayers?.[side] ?? []) {
    useLayerStore.getState().setBundleVisibility(id, visible);
  }
}
