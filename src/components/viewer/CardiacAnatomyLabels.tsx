import { useEffect } from 'react';
import { navigateToStructure } from '../../engine/navigateToStructure';
import { useLayerStore } from '../../store/useLayerStore';
import { useObservatoryStore } from '../../store/useObservatoryStore';
import { useSelectionStore } from '../../store/useSelectionStore';
import { useSimulationStore } from '../../store/useSimulationStore';
import { CARDIAC_LABEL_ANCHORS, cardiacLabelDomBridge } from './PhysiologyDriver';

/**
 * Optional 3D-Projected Anatomical Landmark Pins for Living Heart Studio:
 * - Zero per-frame React re-renders: DOM transforms are driven directly inside
 *   `PhysiologyDriver`'s `useFrame` loop via `cardiacLabelDomBridge`.
 * - Every pin is keyboard-focusable and directly selects & inspects the verified structure.
 */
export function CardiacAnatomyLabels() {
  const activeMode = useLayerStore((s) => s.activeMode);
  const activeDeepOrganBundleId = useLayerStore((s) => s.activeDeepOrganBundleId);
  const showAnatomyLabels = useSimulationStore((s) => s.showAnatomyLabels);
  const focusMode = useObservatoryStore((s) => s.focusMode);
  const selectedStructureId = useSelectionStore((s) => s.selectedStructureId);

  const visible =
    activeMode === 'deep-organ' &&
    activeDeepOrganBundleId === 'hra-heart-male' &&
    showAnatomyLabels &&
    !focusMode;

  useEffect(() => {
    if (!visible) {
      cardiacLabelDomBridge.clear();
    }
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      aria-label="Living Heart Anatomical Callout Pins"
      data-testid="cardiac-anatomy-labels"
      className="pointer-events-none fixed inset-0 overflow-hidden"
      style={{ zIndex: 'var(--z-spatial-anchors)' }}
    >
      {CARDIAC_LABEL_ANCHORS.map((anchor) => {
        const isSelected = selectedStructureId === anchor.structureId;
        return (
          <button
            key={anchor.id}
            type="button"
            data-testid={`cardiac-pin-${anchor.id}`}
            ref={(el) => {
              if (el) {
                cardiacLabelDomBridge.set(anchor.id, el);
              } else {
                cardiacLabelDomBridge.delete(anchor.id);
              }
            }}
            onClick={() => navigateToStructure(anchor.structureId, { focusCamera: false })}
            className="pointer-events-auto fixed top-0 left-0 flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-medium whitespace-nowrap transition-opacity"
            style={{
              opacity: 0,
              backgroundColor: isSelected
                ? 'var(--accent-bio-surface)'
                : 'var(--surface-panel-solid)',
              borderColor: isSelected
                ? 'var(--accent-bio-border)'
                : anchor.role === 'valve'
                  ? 'var(--accent-neural)'
                  : 'var(--border-subtle)',
              color: isSelected ? 'var(--accent-bio)' : 'var(--ink-primary)',
              boxShadow: 'var(--shadow-subtle)',
            }}
          >
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{
                backgroundColor:
                  anchor.role === 'valve' ? 'var(--accent-neural)' : 'var(--accent-cardio)',
              }}
            />
            <span>{anchor.shortLabel}</span>
          </button>
        );
      })}
    </div>
  );
}
