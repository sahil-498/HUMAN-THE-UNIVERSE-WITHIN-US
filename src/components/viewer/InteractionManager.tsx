import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { scrollRuntime } from '../../engine/cinematic/scrollRuntime';
import { computeScaleSeamVeil } from '../../engine/cinematic/timelineEvaluator';
import { isPointUnclipped } from '../../engine/clipping';
import {
  activeWorldSectionPlane,
  collectActivePickableMeshes,
  hoverChipPositionBridge,
} from '../../engine/pickableRegistry';
import { useAtlasDataStore } from '../../store/useAtlasDataStore';
import { useCameraStore } from '../../store/useCameraStore';
import { useLayerStore } from '../../store/useLayerStore';
import { useNarrativeStore } from '../../store/useNarrativeStore';
import { useObservatoryStore } from '../../store/useObservatoryStore';
import { useSelectionStore } from '../../store/useSelectionStore';
import { useLearnViewport } from '../../learning/viewport';

// Module-scoped pre-allocated scratch instances (ZERO heap allocations inside useFrame!)
const _raycaster = new THREE.Raycaster() as THREE.Raycaster & { firstHitOnly?: boolean };
const _ndc = new THREE.Vector2();
const _candidateMeshes: THREE.Mesh[] = [];
const _intersections: THREE.Intersection[] = [];

const HOVER_HYSTERESIS_MS = 32;
const HOVER_DWELL_MS = 420;

export function positionHoverChipWithinViewport(
  el: HTMLDivElement,
  clientX: number,
  clientY: number,
): void {
  const estWidth = Number(el.dataset.chipWidth) || 288;
  const estHeight = Number(el.dataset.chipHeight) || 152;
  const margin = 16;

  let x = clientX + 18;
  if (x + estWidth > window.innerWidth - margin) {
    x = Math.max(margin, clientX - estWidth - 14);
  }
  let y = clientY - 16;
  if (y + estHeight > window.innerHeight - margin) {
    y = Math.max(margin, window.innerHeight - estHeight - margin);
  }
  y = Math.max(60, y);

  el.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
}

/**
 * Frame-throttled BVH anatomical mesh picking controller:
 * - Executes <= 1 raycast per rendered frame in `useFrame` (never inside raw `pointermove`).
 * - Applies 32ms hover hysteresis to prevent neighbor-mesh flickering across dense ribs/vessels.
 * - Triggers 420ms hover dwell disclosure for concise verified descriptions.
 * - Hover never moves the camera; touch pointers use clean tap selection without floating hover chips.
 */
export function InteractionManager({ holdingSpecimen }: { holdingSpecimen: boolean }) {
  const { gl, camera } = useThree();

  const pointerState = useRef({
    ndcX: 0,
    ndcY: 0,
    dirty: false,
    inside: false,
    isDown: false,
    isDraggingOrbit: false,
    downX: 0,
    downY: 0,
    downTime: 0,
    pointerType: 'mouse',
    pendingHoverId: null as string | null,
    pendingHoverSince: 0,
    committedHoverSince: 0,
    dwellFiredForId: null as string | null,
    studyPick: null as ((id: string | null) => void) | null,
    studyPickX: 0,
    studyPickY: 0,
  });

  const performPickAtNdc = (ndcX: number, ndcY: number): string | null => {
    if (holdingSpecimen) return null;
    // Suspend picking strictly during peak discontinuous scale-portal crossfade
    if (
      useObservatoryStore.getState().experienceView === 'hero' &&
      useNarrativeStore.getState().narrativeMode !== 'FREE_INSPECT' &&
      computeScaleSeamVeil(scrollRuntime.smoothedProgress) > 0.52
    ) {
      return null;
    }

    collectActivePickableMeshes(_candidateMeshes);
    if (_candidateMeshes.length === 0) return null;

    const clipCfg = useLayerStore.getState().clipping;
    const clippingEnabled = clipCfg.enabled;
    const selectedId = useSelectionStore.getState().selectedStructureId;
    _ndc.set(ndcX, ndcY);
    _raycaster.setFromCamera(_ndc, camera);
    _raycaster.firstHitOnly = !clippingEnabled;

    _intersections.length = 0;
    _raycaster.intersectObjects(_candidateMeshes, false, _intersections);
    if (_intersections.length === 0) return null;

    for (let i = 0; i < _intersections.length; i++) {
      const hit = _intersections[i];
      if (!hit) continue;
      const sid = hit.object.userData?.structureId;
      const meshIsClipped =
        clippingEnabled &&
        (clipCfg.scope === 'all' || (Boolean(selectedId) && sid === selectedId));
      if (!meshIsClipped || isPointUnclipped(hit.point, activeWorldSectionPlane, true)) {
        if (typeof sid === 'string' && sid.length > 0) {
          return sid;
        }
      }
    }
    return null;
  };

  useEffect(() => {
    const dom = gl.domElement;

    const updateNdcFromEvent = (e: PointerEvent) => {
      const rect = dom.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      pointerState.current.ndcX = x;
      pointerState.current.ndcY = y;
      pointerState.current.inside = true;
      pointerState.current.pointerType = e.pointerType || 'mouse';
      scrollRuntime.pointerNdcX = x;
      scrollRuntime.pointerNdcY = y;
    };

    const onPointerMove = (e: PointerEvent) => {
      updateNdcFromEvent(e);

      // Avoid hover-dependent floating tooltips on touch pointers
      if (e.pointerType !== 'touch') {
        pointerState.current.dirty = true;
        hoverChipPositionBridge.lastX = e.clientX;
        hoverChipPositionBridge.lastY = e.clientY;
        if (hoverChipPositionBridge.element) {
          positionHoverChipWithinViewport(hoverChipPositionBridge.element, e.clientX, e.clientY);
        }
      }

      if (pointerState.current.isDown) {
        const dist = Math.hypot(
          e.clientX - pointerState.current.downX,
          e.clientY - pointerState.current.downY,
        );
        const dragThreshold = pointerState.current.pointerType === 'touch' ? 12 : 6;
        if (dist > dragThreshold) {
          pointerState.current.isDraggingOrbit = true;
          dom.style.cursor = 'grabbing';
          // Seamless canvas drag detaches from NARRATIVE_RAIL / HERO into FREE_INSPECT without losing scroll progress
          const ui = useObservatoryStore.getState();
          const nar = useNarrativeStore.getState();
          if (
            ui.experienceView === 'hero' &&
            (nar.narrativeMode === 'HERO' || nar.narrativeMode === 'NARRATIVE_RAIL')
          ) {
            nar.enterFreeInspect();
          }
        }
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      updateNdcFromEvent(e);
      pointerState.current.isDown = true;
      pointerState.current.isDraggingOrbit = false;
      pointerState.current.downX = e.clientX;
      pointerState.current.downY = e.clientY;
      pointerState.current.downTime = performance.now();
      pointerState.current.pointerType = e.pointerType || 'mouse';
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.button !== 0) return;
      const st = pointerState.current;
      if (!st.isDown) return;
      const dist = Math.hypot(e.clientX - st.downX, e.clientY - st.downY);
      const dt = performance.now() - st.downTime;
      const maxDist = st.pointerType === 'touch' ? 12 : 5;

      st.isDown = false;
      const wasDragging = st.isDraggingOrbit;
      st.isDraggingOrbit = false;

      if (!wasDragging && dist <= maxDist && dt <= 500) {
        updateNdcFromEvent(e);
        const learning = useLearnViewport.getState();
        if (learning.intercept) {
          st.studyPick = learning.intercept;
          st.studyPickX = st.ndcX;
          st.studyPickY = st.ndcY;
          return;
        }
        const hitId = performPickAtNdc(st.ndcX, st.ndcY);
        const structureById = useAtlasDataStore.getState().structureById;
        const rec = hitId ? structureById.get(hitId) : undefined;
        const uiStore = useObservatoryStore.getState();

        useSelectionStore.getState().selectStructure(hitId, rec?.commonName);
        if (learning.active) return;

        if (hitId) {
          if (uiStore.experienceView === 'hero') {
            // Preserve narrative journey progress by entering FREE_INSPECT instead of abandoning the journey
            useNarrativeStore.getState().enterFreeInspect();
          }
          if (uiStore.viewportWidth < 1024) {
            uiStore.setMobileSheet('inspector', 'half');
          } else if (!uiStore.focusMode) {
            uiStore.setRightInspectorOpen(true);
          }
        }
      } else {
        dom.style.cursor = useSelectionStore.getState().hoveredStructureId ? 'pointer' : 'grab';
      }
    };

    const onDoubleClick = (e: MouseEvent) => {
      if (useLearnViewport.getState().active) return;
      const rect = dom.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const ndcX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ndcY = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      const hitId = performPickAtNdc(ndcX, ndcY);
      if (!hitId) return;

      const rec = useAtlasDataStore.getState().structureById.get(hitId);
      if (!rec) return;

      const uiStore = useObservatoryStore.getState();
      if (uiStore.experienceView === 'hero') {
        useNarrativeStore.getState().enterFreeInspect();
      }
      useSelectionStore.getState().selectStructure(hitId, rec.commonName);
      if (uiStore.viewportWidth < 1024) {
        uiStore.setMobileSheet('inspector', 'half');
      } else if (!uiStore.focusMode) {
        uiStore.setRightInspectorOpen(true);
      }

      const activeMode = useLayerStore.getState().activeMode;
      const matchingBinding =
        rec.meshIds.find((m) =>
          activeMode === 'full-body-female'
            ? m.sex === 'female' || m.sex === 'both'
            : m.sex === 'male' || m.sex === 'both',
        ) ?? rec.meshIds[0];
      if (matchingBinding?.boundsMin && matchingBinding?.boundsMax) {
        useCameraStore
          .getState()
          .focusBounds(matchingBinding.boundsMin, matchingBinding.boundsMax);
      }
    };

    const onPointerLeave = () => {
      const st = pointerState.current;
      st.inside = false;
      st.dirty = false;
      st.isDown = false;
      st.isDraggingOrbit = false;
      st.pendingHoverId = null;
      st.dwellFiredForId = null;
      useSelectionStore.getState().setHoveredStructure(null);
      useObservatoryStore.getState().setHoverDwellStructureId(null);
      dom.style.cursor = 'grab';
    };

    dom.style.cursor = 'grab';
    dom.addEventListener('pointermove', onPointerMove, { passive: true });
    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('dblclick', onDoubleClick);
    dom.addEventListener('pointerleave', onPointerLeave);
    dom.addEventListener('pointercancel', onPointerLeave);

    return () => {
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('dblclick', onDoubleClick);
      dom.removeEventListener('pointerleave', onPointerLeave);
      dom.removeEventListener('pointercancel', onPointerLeave);
    };
  }, [gl, camera]);

  useFrame(() => {
    const st = pointerState.current;
    const learning = useLearnViewport.getState();
    const studyPick = st.studyPick;
    st.studyPick = null;
    if (learning.active) {
      if (studyPick && studyPick === learning.intercept) {
        studyPick(performPickAtNdc(st.studyPickX, st.studyPickY));
      }
      return;
    }
    if (!st.inside || st.isDraggingOrbit || st.pointerType === 'touch') return;

    const now = performance.now();
    const prevId = useSelectionStore.getState().hoveredStructureId;

    if (st.dirty) {
      st.dirty = false;
      const hitId = performPickAtNdc(st.ndcX, st.ndcY);
      if (hitId !== st.pendingHoverId) {
        st.pendingHoverId = hitId;
        st.pendingHoverSince = now;
      }
    }

    // Commit hover change after subtle hysteresis (immediate when entering from null -> hit!)
    const requiredWait = prevId === null && st.pendingHoverId !== null ? 0 : HOVER_HYSTERESIS_MS;
    if (st.pendingHoverId !== prevId && now - st.pendingHoverSince >= requiredWait) {
      useSelectionStore.getState().setHoveredStructure(st.pendingHoverId);
      st.committedHoverSince = now;
      st.dwellFiredForId = null;
      useObservatoryStore.getState().setHoverDwellStructureId(null);
      gl.domElement.style.cursor = st.pendingHoverId ? 'pointer' : 'grab';
    }

    // Trigger concise hover dwell description after calm hover
    const curHoverId = useSelectionStore.getState().hoveredStructureId;
    if (
      curHoverId &&
      st.dwellFiredForId !== curHoverId &&
      now - st.committedHoverSince >= HOVER_DWELL_MS
    ) {
      st.dwellFiredForId = curHoverId;
      useObservatoryStore.getState().setHoverDwellStructureId(curHoverId);
    }
  });

  return null;
}
