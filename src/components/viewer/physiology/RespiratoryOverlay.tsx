import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { activeWorldSectionPlane } from '../../../engine/pickableRegistry';
import { physiologyRuntime } from '../../../engine/physiology/PhysiologyClock';
import { useLayerStore } from '../../../store/useLayerStore';
import { useSimulationStore } from '../../../store/useSimulationStore';

/**
 * Verified airway waypoints measured directly from `hra-lung-male.glb` (HuBMAP HRA v1.4, meters):
 * +X = Patient Left, -X = Patient Right, +Y = Superior.
 */
const AIRWAY_BRANCHES: [number, number, number][][] = [
  // Trachea -> Left Main Bronchus -> Left Apical Bronchus
  [
    [0.0, 0.118, -0.014],
    [0.0, 0.056, -0.015],
    [0.042, 0.015, -0.011],
    [0.056, 0.058, -0.02],
  ],
  // Trachea -> Left Main Bronchus -> Left Basal Bronchus
  [
    [0.0, 0.118, -0.014],
    [0.0, 0.056, -0.015],
    [0.045, -0.003, -0.031],
    [0.072, -0.042, -0.036],
  ],
  // Trachea -> Left Main Bronchus -> Lingular Bronchus
  [
    [0.0, 0.118, -0.014],
    [0.0, 0.056, -0.015],
    [0.044, 0.008, -0.01],
    [0.078, -0.026, 0.022],
  ],
  // Trachea -> Right Main Bronchus -> Right Apical Bronchus
  [
    [0.0, 0.118, -0.014],
    [0.0, 0.056, -0.015],
    [-0.039, 0.032, -0.013],
    [-0.058, 0.064, -0.016],
  ],
  // Trachea -> Right Main Bronchus -> Right Middle Bronchus
  [
    [0.0, 0.118, -0.014],
    [0.0, 0.056, -0.015],
    [-0.048, -0.005, -0.004],
    [-0.074, -0.018, 0.028],
  ],
  // Trachea -> Right Main Bronchus -> Right Basal Bronchus
  [
    [0.0, 0.118, -0.014],
    [0.0, 0.056, -0.015],
    [-0.046, -0.007, -0.021],
    [-0.082, -0.044, -0.042],
  ],
];

const AIR_PARTICLE_COUNT = 84;

const _pos = new THREE.Vector3();
const _tan = new THREE.Vector3();
const _side = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _inhaleColor = new THREE.Color(0x5eead4);
const _exhaleColor = new THREE.Color(0xfbbf24);
const _tmpColor = new THREE.Color();

interface AirParticleSeed {
  branchIdx: number;
  t: number;
  radialOffset: number;
  angle: number;
  jitter: number;
}

/**
 * Respiratory Studio 3D Educational Overlay for `hra-lung-male`:
 * - Anatomically grounded illustrative diaphragm dome positioned inferior to bilateral lung bases
 *   (descends and flattens during active inspiration, domes upward during passive expiration).
 * - GPU-instanced directional bronchial airflow particles traveling down measured airway paths
 *   on inhalation (bioluminescent cyan-teal O2-rich) and reversing on exhalation (warm amber CO2-rich).
 * - Single InstancedMesh draw call + lightweight diaphragm dome mesh (zero per-frame allocations).
 */
export function RespiratoryOverlay() {
  const showRespAirflow = useSimulationStore((s) => s.showRespAirflow);
  const showRespDiaphragm = useSimulationStore((s) => s.showRespDiaphragm);
  const clippingEnabled = useLayerStore((s) => s.clipping.enabled);

  const particlesRef = useRef<THREE.InstancedMesh>(null);
  const diaphragmRef = useRef<THREE.Mesh>(null);

  const resources = useMemo(() => {
    const curves = AIRWAY_BRANCHES.map(
      (pts) =>
        new THREE.CatmullRomCurve3(
          pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])),
          false,
          'centripetal',
          0.5,
        ),
    );

    const particleGeo = new THREE.SphereGeometry(0.0022, 8, 6);
    const particleMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.25,
      metalness: 0.05,
      emissive: 0x164e63,
      emissiveIntensity: 0.55,
    });

    const tubeGeos = curves.map((c) => new THREE.TubeGeometry(c, 28, 0.001, 5, false));
    const tubeMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });

    // Illustrative double-domed thoracic diaphragm surface positioned inferior to `hra-lung-male` (y ≈ -0.118 m)
    const diaphragmGeo = new THREE.SphereGeometry(0.118, 36, 18, 0, Math.PI * 2, 0, Math.PI * 0.48);
    diaphragmGeo.scale(1.16, 0.34, 0.82);
    // Sculpt physiological double dome (right hemidiaphragm slightly higher above liver, central tendon depressed)
    const dPos = diaphragmGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < dPos.count; i++) {
      const x = dPos.getX(i);
      const y = dPos.getY(i);
      const z = dPos.getZ(i);
      const centralDip = -0.009 * Math.exp(-(x * x) / 0.0018);
      const rightLiverLift = x < 0 ? 0.006 * Math.exp(-((x + 0.065) ** 2) / 0.0025) : 0;
      dPos.setXYZ(i, x, y + centralDip + rightLiverLift, z);
    }
    diaphragmGeo.computeVertexNormals();

    const diaphragmMat = new THREE.MeshPhysicalMaterial({
      color: 0x8f434a,
      roughness: 0.55,
      metalness: 0.02,
      clearcoat: 0.22,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    });

    const seeds: AirParticleSeed[] = [];
    for (let i = 0; i < AIR_PARTICLE_COUNT; i++) {
      seeds.push({
        branchIdx: i % curves.length,
        t: (i / AIR_PARTICLE_COUNT + (i % 5) * 0.07) % 1,
        radialOffset: ((i % 7) / 7) * 0.0032,
        angle: i * 2.39996,
        jitter: 0.85 + ((i % 5) / 5) * 0.3,
      });
    }

    return { curves, particleGeo, particleMat, tubeGeos, tubeMat, diaphragmGeo, diaphragmMat, seeds };
  }, []);

  useEffect(() => {
    const planes = clippingEnabled ? [activeWorldSectionPlane] : null;
    resources.particleMat.clippingPlanes = planes;
    resources.tubeMat.clippingPlanes = planes;
    resources.diaphragmMat.clippingPlanes = planes;
  }, [clippingEnabled, resources]);

  useEffect(() => {
    return () => {
      resources.particleGeo.dispose();
      resources.particleMat.dispose();
      resources.tubeGeos.forEach((g) => g.dispose());
      resources.tubeMat.dispose();
      resources.diaphragmGeo.dispose();
      resources.diaphragmMat.dispose();
    };
  }, [resources]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const resp = physiologyRuntime.respiratory;
    const sim = useSimulationStore.getState();
    const slice = sim.moduleStates.respiratory;

    // 1. Anatomically grounded diaphragm dome flattening & inferior descent
    if (diaphragmRef.current && showRespDiaphragm) {
      const descent = resp.diaphragmDescent * resp.depthScale;
      // Quiet inspiration descends ~1.5 cm (-0.015 m), deep up to ~2.4 cm; dome flattens vertically
      diaphragmRef.current.position.set(0, -0.118 - 0.017 * descent, -0.012);
      diaphragmRef.current.scale.set(1 + 0.04 * descent, 1 - 0.32 * descent, 1 + 0.03 * descent);
    }

    // 2. Directional bronchial airflow particles (bi-directional with respiratory airflowSigned)
    const mesh = particlesRef.current;
    if (!mesh || !showRespAirflow) return;

    const flowVel = slice.playing ? resp.airflowSigned * slice.playbackSpeed * 0.85 : 0;
    const isExhaling = resp.airflowSigned < -0.05;
    _tmpColor.copy(isExhaling ? _exhaleColor : _inhaleColor);
    const speedMag = Math.abs(resp.airflowSigned);

    for (let i = 0; i < AIR_PARTICLE_COUNT; i++) {
      const seed = resources.seeds[i]!;
      const curve = resources.curves[seed.branchIdx]!;

      if (Math.abs(flowVel) > 1e-4) {
        seed.t = (seed.t + dt * flowVel * seed.jitter + 1) % 1;
      }

      curve.getPoint(seed.t, _pos);
      curve.getTangent(seed.t, _tan).normalize();
      _side.crossVectors(_tan, _up);
      if (_side.lengthSq() < 1e-4) _side.set(1, 0, 0);
      else _side.normalize();

      _pos.addScaledVector(_side, Math.cos(seed.angle) * seed.radialOffset);
      _quat.setFromUnitVectors(_up, _tan);

      const edgeFade =
        seed.t < 0.08 ? seed.t / 0.08 : seed.t > 0.92 ? (1 - seed.t) / 0.08 : 1.0;
      const s = Math.max(0.01, edgeFade * (0.72 + 0.42 * speedMag));
      _scale.set(s, s * (1 + 0.4 * speedMag), s);

      _mat4.compose(_pos, _quat, _scale);
      mesh.setMatrixAt(i, _mat4);
      mesh.setColorAt(i, _tmpColor);
    }

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });

  return (
    <group name="respiratory-physiology-overlay">
      {showRespDiaphragm && (
        <mesh
          ref={diaphragmRef}
          name="illustrative-diaphragm-dome"
          geometry={resources.diaphragmGeo}
          material={resources.diaphragmMat}
          position={[0, -0.118, -0.012]}
          renderOrder={2}
        />
      )}

      {showRespAirflow && (
        <>
          <instancedMesh
            ref={particlesRef}
            args={[resources.particleGeo, resources.particleMat, AIR_PARTICLE_COUNT]}
            frustumCulled={false}
            renderOrder={4}
          />
          {resources.tubeGeos.map((geo, idx) => (
            <mesh
              key={idx}
              geometry={geo}
              material={resources.tubeMat}
              frustumCulled={false}
              renderOrder={3}
            />
          ))}
        </>
      )}
    </group>
  );
}
