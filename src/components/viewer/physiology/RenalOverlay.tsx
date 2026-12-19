import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { activeWorldSectionPlane } from '../../../engine/pickableRegistry';
import { physiologyRuntime } from '../../../engine/physiology/PhysiologyClock';
import { useLayerStore } from '../../../store/useLayerStore';
import { useSimulationStore } from '../../../store/useSimulationStore';

/**
 * Renal Physiology 3D Overlay for Bilateral Male & Female HRA Kidney Studios
 * (`hra-kidney-left-male`, `hra-kidney-right-male`, `hra-kidney-left-female`, `hra-kidney-right-female`):
 * - Clearly distinguishes Crimson Vascular Blood Supply (hilum -> interlobar -> cortical glomeruli)
 *   from Golden-Amber Urinary Filtrate/Drainage (medullary pyramids -> papillae -> renal pelvis -> ureter).
 * - Automatically mirrors X orientation for Right vs Left kidney specimens.
 */
const VASCULAR_COUNT = 36;
const URINARY_COUNT = 36;

const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();

export function RenalOverlay() {
  const activeDeepOrganBundleId = useLayerStore((s) => s.activeDeepOrganBundleId);
  const clippingEnabled = useLayerStore((s) => s.clipping.enabled);
  const showRenalVascular = useSimulationStore((s) => s.showRenalVascular);
  const showRenalUrinary = useSimulationStore((s) => s.showRenalUrinary);

  const vascInstRef = useRef<THREE.InstancedMesh>(null);
  const urinInstRef = useRef<THREE.InstancedMesh>(null);

  const isRightKidney = activeDeepOrganBundleId.includes('right');
  const xSign = isRightKidney ? -1 : 1;

  const resources = useMemo(() => {
    const mk = (pts: [number, number, number][]) =>
      new THREE.CatmullRomCurve3(
        pts.map((p) => new THREE.Vector3(p[0] * xSign, p[1], p[2])),
        false,
        'centripetal',
        0.5,
      );

    // Arterial inflow from hilum -> cortical filtration zone (crimson)
    const vascCurves = [
      mk([
        [-0.026, 0.002, 0.012],
        [-0.005, 0.008, 0.004],
        [0.012, 0.028, -0.008],
        [0.022, 0.036, -0.012],
      ]),
      mk([
        [-0.026, 0.002, 0.012],
        [-0.004, 0.002, 0.006],
        [0.016, 0.004, -0.004],
        [0.028, -0.004, -0.008],
      ]),
      mk([
        [-0.026, 0.002, 0.012],
        [-0.004, -0.008, 0.01],
        [0.012, -0.026, 0.012],
        [0.022, -0.036, 0.016],
      ]),
    ];

    // Filtrate & urinary drainage from renal pyramids -> papillae -> renal pelvis -> ureter (golden amber)
    const urinCurves = [
      mk([
        [0.018, 0.03, -0.01],
        [0.005, 0.022, -0.01],
        [-0.005, 0.003, 0.011],
        [-0.014, -0.026, 0.016],
        [-0.018, -0.058, 0.018],
      ]),
      mk([
        [0.022, 0.002, -0.004],
        [0.008, 0.002, 0.002],
        [-0.005, 0.001, 0.011],
        [-0.014, -0.026, 0.016],
        [-0.018, -0.058, 0.018],
      ]),
      mk([
        [0.018, -0.028, 0.014],
        [0.007, -0.018, 0.013],
        [-0.005, -0.002, 0.012],
        [-0.014, -0.026, 0.016],
        [-0.018, -0.058, 0.018],
      ]),
    ];

    const vascTubeGeos = vascCurves.map((c) => new THREE.TubeGeometry(c, 28, 0.0011, 6, false));
    const urinTubeGeos = urinCurves.map((c) => new THREE.TubeGeometry(c, 32, 0.0012, 6, false));

    const vascTubeMat = new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const urinTubeMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
    });

    const beadGeo = new THREE.SphereGeometry(0.0022, 8, 6);
    const vascBeadMat = new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0xe11d48,
      emissiveIntensity: 0.7,
      roughness: 0.25,
    });
    const urinBeadMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xd97706,
      emissiveIntensity: 0.7,
      roughness: 0.25,
    });

    return {
      vascCurves,
      urinCurves,
      vascTubeGeos,
      urinTubeGeos,
      vascTubeMat,
      urinTubeMat,
      beadGeo,
      vascBeadMat,
      urinBeadMat,
    };
  }, [xSign]);

  useEffect(() => {
    const planes = clippingEnabled ? [activeWorldSectionPlane] : null;
    resources.vascTubeMat.clippingPlanes = planes;
    resources.urinTubeMat.clippingPlanes = planes;
    resources.vascBeadMat.clippingPlanes = planes;
    resources.urinBeadMat.clippingPlanes = planes;
  }, [clippingEnabled, resources]);

  useEffect(() => {
    return () => {
      resources.vascTubeGeos.forEach((g) => g.dispose());
      resources.urinTubeGeos.forEach((g) => g.dispose());
      resources.vascTubeMat.dispose();
      resources.urinTubeMat.dispose();
      resources.beadGeo.dispose();
      resources.vascBeadMat.dispose();
      resources.urinBeadMat.dispose();
    };
  }, [resources]);

  const timeRef = useRef(0);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const renal = physiologyRuntime.renal;
    const slice = useSimulationStore.getState().moduleStates.renal;

    if (slice.playing) {
      timeRef.current += dt * slice.playbackSpeed;
    }

    if (vascInstRef.current && showRenalVascular) {
      for (let i = 0; i < VASCULAR_COUNT; i++) {
        const curve = resources.vascCurves[i % resources.vascCurves.length]!;
        const t = (i / VASCULAR_COUNT + timeRef.current * 0.26) % 1;
        curve.getPoint(t, _pos);
        _quat.identity();
        const sc = Math.sin(t * Math.PI) * (0.8 + 0.35 * renal.filtrationFlux);
        _scale.setScalar(Math.max(0.05, sc));
        _mat4.compose(_pos, _quat, _scale);
        vascInstRef.current.setMatrixAt(i, _mat4);
      }
      vascInstRef.current.instanceMatrix.needsUpdate = true;
    }

    if (urinInstRef.current && showRenalUrinary) {
      for (let i = 0; i < URINARY_COUNT; i++) {
        const curve = resources.urinCurves[i % resources.urinCurves.length]!;
        const t = (i / URINARY_COUNT + timeRef.current * 0.18) % 1;
        curve.getPoint(t, _pos);
        _quat.identity();
        const sc = Math.sin(t * Math.PI) * (0.8 + 0.35 * renal.reabsorptionActivity);
        _scale.setScalar(Math.max(0.05, sc));
        _mat4.compose(_pos, _quat, _scale);
        urinInstRef.current.setMatrixAt(i, _mat4);
      }
      urinInstRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group name="renal-physiology-overlay">
      {showRenalVascular && (
        <>
          {resources.vascTubeGeos.map((g, idx) => (
            <mesh key={`rv-${idx}`} geometry={g} material={resources.vascTubeMat} renderOrder={3} />
          ))}
          <instancedMesh
            ref={vascInstRef}
            args={[resources.beadGeo, resources.vascBeadMat, VASCULAR_COUNT]}
            frustumCulled={false}
            renderOrder={4}
          />
        </>
      )}
      {showRenalUrinary && (
        <>
          {resources.urinTubeGeos.map((g, idx) => (
            <mesh key={`ru-${idx}`} geometry={g} material={resources.urinTubeMat} renderOrder={3} />
          ))}
          <instancedMesh
            ref={urinInstRef}
            args={[resources.beadGeo, resources.urinBeadMat, URINARY_COUNT]}
            frustumCulled={false}
            renderOrder={4}
          />
        </>
      )}
    </group>
  );
}
