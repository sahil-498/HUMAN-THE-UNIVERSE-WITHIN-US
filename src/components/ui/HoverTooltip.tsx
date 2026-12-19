import { useLayoutEffect, useRef } from 'react';
import {
  REPRESENTATION_TYPE_LABELS,
  resolveUnifiedStructure,
} from '../../engine/microscopic/biologicalScaleRegistry';
import { hoverChipPositionBridge } from '../../engine/pickableRegistry';
import { useAtlasDataStore } from '../../store/useAtlasDataStore';
import { useMicroStore } from '../../store/useMicroStore';
import { useObservatoryStore } from '../../store/useObservatoryStore';
import { useSelectionStore } from '../../store/useSelectionStore';
import { positionHoverChipWithinViewport } from '../viewer/InteractionManager';
import {
  getVascularOxygenationBadge,
  PROVENANCE_CLASS_LABELS,
  SYSTEM_ACCENT_VAR,
  SYSTEM_DISPLAY_LABELS,
} from './systemTheme';

/**
 * Cursor-following anatomical, cellular, organelle & atomic identification label.
 * - Zero backdrop-filter, zero layout thrash (direct translate3d compositor positioning).
 * - Clamped inside viewport boundaries on both axes.
 * - Progressive dwell disclosure: reveals concise verified summary after 420ms calm hover.
 */
export function HoverTooltip() {
  const chipRef = useRef<HTMLDivElement>(null);
  const hoveredId = useSelectionStore((s) => s.hoveredStructureId);
  const hoveredAtomLabel = useMicroStore((s) => s.hoveredAtomLabel);
  const dwellId = useObservatoryStore((s) => s.hoverDwellStructureId);
  const inlineSearchOpen = useObservatoryStore((s) => s.inlineSearchOpen);
  const searchPaletteOpen = useObservatoryStore((s) => s.searchPaletteOpen);
  const structureById = useAtlasDataStore((s) => s.structureById);

  const { structure, scaleEntry } = resolveUnifiedStructure(hoveredId, structureById);

  useLayoutEffect(() => {
    const el = chipRef.current;
    hoverChipPositionBridge.element = el;
    if (el) {
      // Measure only when content changes, never on pointermove.
      el.dataset.chipHeight = String(el.offsetHeight);
      el.dataset.chipWidth = String(el.offsetWidth);
    }
    if (el && hoverChipPositionBridge.lastX > -1000) {
      positionHoverChipWithinViewport(
        el,
        hoverChipPositionBridge.lastX,
        hoverChipPositionBridge.lastY,
      );
    }
    return () => {
      if (hoverChipPositionBridge.element === el) {
        hoverChipPositionBridge.element = null;
      }
    };
  }, [hoveredId, hoveredAtomLabel, dwellId, inlineSearchOpen, searchPaletteOpen]);

  if ((!structure && !hoveredAtomLabel) || inlineSearchOpen || searchPaletteOpen) return null;

  // Lightweight atomic hover badge when hovering individual instanced PDB atoms
  if (!structure && hoveredAtomLabel) {
    return (
      <div
        ref={chipRef}
        data-testid="hover-tooltip"
        className="hud-solid-panel pointer-events-none fixed top-0 left-0 rounded-xl px-3 py-2 text-xs"
        style={{
          zIndex: 'var(--z-hover-chip)',
          boxShadow: 'var(--shadow-chip)',
          willChange: 'transform',
        }}
      >
        <div className="tabular-telemetry font-medium" style={{ color: 'var(--accent-micro)' }}>
          {hoveredAtomLabel}
        </div>
        <div className="mt-0.5 text-[10px]" style={{ color: 'var(--ink-tertiary)' }}>
          Click atom to inspect residue & coordinates
        </div>
      </div>
    );
  }

  if (!structure) return null;

  const vascBadge = getVascularOxygenationBadge(structure);
  const showDwell = dwellId === structure.id || Boolean(scaleEntry);
  const conciseSummary =
    scaleEntry?.briefSummary ??
    structure.functionSummary ??
    structure.structuralDescription ??
    structure.anatomicalLocation;

  return (
    <div
      ref={chipRef}
      data-testid="hover-tooltip"
      className="hud-solid-panel pointer-events-none fixed top-0 left-0 w-[276px] rounded-xl px-3.5 py-2.5"
      style={{
        zIndex: 'var(--z-hover-chip)',
        boxShadow: 'var(--shadow-chip)',
        willChange: 'transform',
      }}
    >
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="flex items-center gap-1.5 font-medium" style={{ color: 'var(--ink-secondary)' }}>
          <span
            className="inline-block h-2 w-2 shrink-0 rounded-full"
            style={{ backgroundColor: SYSTEM_ACCENT_VAR[structure.system] }}
          />
          <span>{SYSTEM_DISPLAY_LABELS[structure.system]}</span>
        </span>
        <span className="tabular-telemetry text-[10px]" style={{ color: 'var(--ink-tertiary)' }}>
          {structure.ontologyId}
        </span>
      </div>

      <div
        className="mt-1 text-sm font-semibold leading-snug"
        style={{ color: 'var(--ink-primary)' }}
      >
        {structure.commonName}
      </div>
      {!scaleEntry && (
        <div className="mt-1 text-xs" style={{ color: 'var(--ink-secondary)' }}>
          {structure.region}
          {['left', 'right'].includes(structure.laterality)
            ? " · Patient’s " + structure.laterality
            : structure.laterality !== 'not-applicable' ? ' · ' + structure.laterality : ''}
        </div>
      )}

      {structure.scientificName && (
        <div
          className="font-editorial text-xs italic"
          style={{ color: 'var(--ink-tertiary)' }}
        >
          {structure.scientificName}
        </div>
      )}

      {!scaleEntry && structure.referenceContext && (
        <div className="mt-1 flex items-center justify-between gap-2 text-[10px]">
          <span style={{ color: 'var(--accent-bio)' }}>
            {PROVENANCE_CLASS_LABELS[structure.referenceContext]}
          </span>
          {structure.reproductiveContext === 'pregnancy-reference' && (
            <span
              className="rounded px-1 py-0.5 font-medium"
              style={{
                backgroundColor: 'var(--accent-neural-surface)',
                color: 'var(--accent-neural)',
              }}
            >
              Pregnancy Ref
            </span>
          )}
        </div>
      )}

      {scaleEntry && (
        <div className="mt-1 flex items-center justify-between gap-2 text-[10px]">
          <span style={{ color: 'var(--accent-bio)' }}>
            {REPRESENTATION_TYPE_LABELS[scaleEntry.representationType]}
          </span>
          <span className="tabular-telemetry" style={{ color: 'var(--ink-tertiary)' }}>
            {scaleEntry.unit} scale
          </span>
        </div>
      )}

      {vascBadge && (
        <div
          className="mt-1.5 text-[11px] font-medium"
          style={{ color: vascBadge.colorVar }}
        >
          {vascBadge.label}
        </div>
      )}

      {showDwell && conciseSummary && (
        <p
          data-testid="hover-tooltip-dwell"
          className="mt-2 line-clamp-3 border-t pt-1.5 text-xs leading-relaxed"
          style={{
            borderColor: 'var(--border-hairline)',
            color: 'var(--ink-secondary)',
          }}
        >
          {conciseSummary}
        </p>
      )}

      <div
        className="mt-1.5 text-[10px]"
        style={{ color: 'var(--ink-tertiary)' }}
      >
        Click to inspect · Double-click to frame
      </div>
    </div>
  );
}
