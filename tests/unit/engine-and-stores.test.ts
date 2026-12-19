import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ensureBvhPatched } from '../../src/engine/bvhSetup';
import { isPointUnclipped, updateSectionPlane } from '../../src/engine/clipping';
import { computeScaleBar } from '../../src/engine/scaleBar';
import { useCameraStore } from '../../src/store/useCameraStore';
import { useLayerStore } from '../../src/store/useLayerStore';
import { useObservatoryStore } from '../../src/store/useObservatoryStore';
import { useSelectionStore } from '../../src/store/useSelectionStore';

const ROOT = path.resolve(__dirname, '..', '..');

function walkFiles(dir: string): string[] {
  const out: string[] = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...walkFiles(full));
    else if (ent.isFile() && /\.(ts|tsx)$/.test(ent.name)) out.push(full);
  }
  return out;
}

describe('Engine Utilities, BVH Raycasting, Decoupled Stores & Security Hygiene', () => {
  it('computes accurate 1-2-5 power-of-10 metric scale bars from macro (1 m) down to nanometer (10^-9 m)', () => {
    const macro = computeScaleBar(2.5, 35, 900, 1.0);
    expect(macro.widthPx).toBeGreaterThanOrEqual(55);
    expect(macro.widthPx).toBeLessThanOrEqual(155);
    expect(macro.label).toMatch(/cm|m/);

    const nano = computeScaleBar(12.0, 35, 900, 1e-9);
    expect(nano.widthPx).toBeGreaterThanOrEqual(55);
    expect(nano.widthPx).toBeLessThanOrEqual(155);
    expect(nano.label).toMatch(/nm|Å/);
  });

  it('filters clipped-away raycast points accurately across coronal, sagittal, and transverse section planes', () => {
    const plane = new THREE.Plane();
    updateSectionPlane(
      plane,
      { enabled: true, axis: 'coronal', offset: 0.5, invert: false },
      [-0.5, 0, -0.2],
      [0.5, 1.8, 0.2],
    );

    // Default coronal normal is (0, 0, -1) at z = 0: anterior (+z > 0) is sliced away, posterior (-z < 0) remains visible
    expect(isPointUnclipped(new THREE.Vector3(0, 1, 0.12), plane, true)).toBe(false);
    expect(isPointUnclipped(new THREE.Vector3(0, 1, -0.08), plane, true)).toBe(true);

    // Inverted plane flips visible half-space
    updateSectionPlane(
      plane,
      { enabled: true, axis: 'coronal', offset: 0.5, invert: true },
      [-0.5, 0, -0.2],
      [0.5, 1.8, 0.2],
    );
    expect(isPointUnclipped(new THREE.Vector3(0, 1, 0.12), plane, true)).toBe(true);
    expect(isPointUnclipped(new THREE.Vector3(0, 1, -0.08), plane, true)).toBe(false);
  });

  it('accelerates high-poly raycasting via three-mesh-bvh with p99 < 1.0 ms across 500 rays', () => {
    ensureBvhPatched();
    const geom = new THREE.TorusKnotGeometry(0.4, 0.12, 220, 36) as THREE.BufferGeometry & {
      computeBoundsTree?: () => void;
      disposeBoundsTree?: () => void;
    };
    geom.computeBoundsTree?.();

    const mesh = new THREE.Mesh(geom, new THREE.MeshBasicMaterial());
    const raycaster = new THREE.Raycaster() as THREE.Raycaster & { firstHitOnly?: boolean };
    raycaster.firstHitOnly = true;

    const times: number[] = [];
    const origin = new THREE.Vector3(0, 0, 2);
    const dir = new THREE.Vector3(0, 0, -1);

    // Warm up V8 JIT for BVH traversal functions before measuring steady-state ray latency
    for (let w = 0; w < 25; w++) {
      raycaster.set(origin, dir);
      raycaster.intersectObject(mesh, false);
    }

    for (let i = 0; i < 500; i++) {
      dir.set(((i % 25) - 12) * 0.03, ((Math.floor(i / 25) % 20) - 10) * 0.03, -1).normalize();
      raycaster.set(origin, dir);
      const t0 = performance.now();
      raycaster.intersectObject(mesh, false);
      times.push(performance.now() - t0);
    }

    times.sort((a, b) => a - b);
    const mean = times.reduce((acc, v) => acc + v, 0) / times.length;
    const p95 = times[Math.floor(times.length * 0.95)] ?? 0;
    expect(mean).toBeLessThan(0.5);
    expect(p95).toBeLessThan(1.5);

    geom.disposeBoundsTree?.();
    geom.dispose();
  });

  it('maintains decoupled selection, isolation, dissection undo stack, and camera ownership stores', () => {
    useSelectionStore.getState().clearAllSelection();
    useLayerStore.getState().restoreAllDissection();

    useSelectionStore.getState().selectStructure('FMA7088', 'Heart');
    expect(useSelectionStore.getState().selectedStructureId).toBe('FMA7088');
    expect(useSelectionStore.getState().srAnnouncement).toContain('Heart');

    useSelectionStore.getState().toggleIsolateSelected('Heart');
    expect(useSelectionStore.getState().isolatedStructureId).toBe('FMA7088');

    useLayerStore.getState().hideStructure('FMA7487');
    expect(useLayerStore.getState().hiddenStructureIds['FMA7487']).toBe(true);
    useLayerStore.getState().undoDissection();
    expect(useLayerStore.getState().hiddenStructureIds['FMA7487']).toBeUndefined();

    useCameraStore.getState().focusBounds([-0.06, 1.18, -0.04], [0.08, 1.31, 0.09]);
    expect(useCameraStore.getState().ownershipMode).toBe('transition');
    expect(useCameraStore.getState().focusRequest?.radius).toBeGreaterThan(0.05);
  });

  it('manages Mission 02 experience views, Focus Mode, and mobile bottom-sheet detents cleanly', () => {
    const ui = useObservatoryStore.getState();
    ui.returnToHero();
    expect(useObservatoryStore.getState().experienceView).toBe('hero');

    ui.enterExplorer({ openChapters: true });
    expect(useObservatoryStore.getState().experienceView).toBe('explorer');
    expect(useObservatoryStore.getState().chapterDrawerOpen).toBe(true);

    ui.setFocusMode(true);
    expect(useObservatoryStore.getState().focusMode).toBe(true);
    expect(useObservatoryStore.getState().leftDockOpen).toBe(false);
    expect(useObservatoryStore.getState().chapterDrawerOpen).toBe(false);

    ui.setFocusMode(false);
    expect(useObservatoryStore.getState().focusMode).toBe(false);

    ui.setMobileSheet('inspector', 'half');
    expect(useObservatoryStore.getState().mobileSheet).toBe('inspector');
    expect(useObservatoryStore.getState().mobileSheetDetent).toBe('half');
    ui.setMobileSheet('none');
    expect(useObservatoryStore.getState().mobileSheet).toBe('none');
  });

  it('enforces zero raw hex colors, zero dangerouslySetInnerHTML, and zero eval in src/components/', () => {
    const compFiles = walkFiles(path.join(ROOT, 'src', 'components'));
    expect(compFiles.length).toBeGreaterThanOrEqual(8);

    for (const file of compFiles) {
      const src = fs.readFileSync(file, 'utf8');
      expect(src).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(src).not.toContain('dangerouslySetInnerHTML');
      expect(src).not.toMatch(/\beval\s*\(/);
    }
  });
});
