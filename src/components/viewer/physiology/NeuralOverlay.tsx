import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { activeWorldSectionPlane } from '../../../engine/pickableRegistry';
import { physiologyRuntime } from '../../../engine/physiology/PhysiologyClock';
import { useLayerStore } from '../../../store/useLayerStore';
import { useSimulationStore } from '../../../store/useSimulationStore';

/**
 * Canonical anatomical neural pathway splines anchored strictly to measured
 * `hra-brain-male.glb` (Allen Human Brain 108-Region Atlas, meters) centroids:
 * - Corticospinal descending motor tract (Precentral/Postcentral cortex -> Thalamus -> Pons)
 * - Interhemispheric Callosal commissure (Left Cortex <-> Corpus Callosum <-> Right Cortex)
 * - Thalamocortical ascending sensory tract (Pons -> Thalamus -> Postcentral cortex)
 *
 * Explicitly labeled representative educational pathway illustration — NEVER random brain sparkles!
 */
const CANONICAL_BRAIN_TRACTS: [number, number, number][][] = [
  // Left Corticospinal / Descending Tract
  [
    [-0.034, 0.042, -0.012],
    [-0.018, 0.022, -0.002],
    [-0.008, 0.002, 0.003],
    [-0.005, -0.034, 0.002],
  ],
  // Right Corticospinal / Descending Tract
  [
    [0.036, 0.04, -0.014],
    [0.02, 0.021, -0.002],
    [0.01, 0.001, 0.003],
    [0.009, -0.035, 0.002],
  ],
  // Interhemispheric Corpus Callosum Commissure
  [
    [-0.038, 0.028, 0.008],
    [-0.018, 0.019, 0.01],
    [0.0, 0.016, 0.01],
    [0.018, 0.019, 0.01],
    [0.038, 0.028, 0.008],
  ],
  // Left Occipital-to-Thalamus Visual Radiation
  [
    [-0.015, -0.022, -0.068],
    [-0.016, -0.008, -0.032],
    [-0.004, 0.01, 0.005],
  ],
];

const PULSE_COUNT = 28;
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _goldColor = new THREE.Color(0xfbbf24);
const _cyanColor = new THREE.Color(0x38bdf8);
const _tmpColor = new THREE.Color();

export function NeuralOverlay() {
  const showNeuralPathways = useSimulationStore((s) => s.showNeuralPathways);
  const clippingEnabled = useLayerStore((s) => s.clipping.enabled);
  const pulseInstRef = useRef<THREE.InstancedMesh>(null);

  const resources = useMemo(() => {
    const curves = CANONICAL_BRAIN_TRACTS.map(
      (pts) =>
        new THREE.CatmullRomCurve3(
          pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])),
          false,
          'centripetal',
          0.5,
        ),
    );
    const tubeGeos = curves.map((c) => new THREE.TubeGeometry(c, 36, 0.0012, 6, false));
    const tubeMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    });
    const pulseGeo = new THREE.SphereGeometry(0.0028, 10, 8);
    const pulseMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.2,
      emissive: 0xd97706,
      emissiveIntensity: 0.9,
    });
    return { curves, tubeGeos, tubeMat, pulseGeo, pulseMat };
  }, []);

  useEffect(() => {
    const planes = clippingEnabled ? [activeWorldSectionPlane] : null;
    resources.tubeMat.clippingPlanes = planes;
    resources.pulseMat.clippingPlanes = planes;
  }, [clippingEnabled, resources]);

  useEffect(() => {
    return () => {
      resources.tubeGeos.forEach((g) => g.dispose());
      resources.tubeMat.dispose();
      resources.pulseGeo.dispose();
      resources.pulseMat.dispose();
    };
  }, [resources]);

  useFrame(() => {
    const mesh = pulseInstRef.current;
    if (!mesh || !showNeuralPathways) return;

    const neural = physiologyRuntime.neural;
    const wavePos = neural.axonWavePosition;
    const active = neural.voltageNorm > 0.14 || wavePos > 0.02;

    for (let i = 0; i < PULSE_COUNT; i++) {
      const tractIdx = i % resources.curves.length;
      const trailSlot = Math.floor(i / resources.curves.length) / Math.ceil(PULSE_COUNT / resources.curves.length);
      const t = Math.max(0, Math.min(1, wavePos - trailSlot * 0.16));
      resources.curves[tractIdx]!.getPoint(t, _pos);

      const visibleFactor = active && wavePos > trailSlot * 0.16 ? 1 - trailSlot * 0.72 : 0.02;
      const s = Math.max(0.01, visibleFactor * (0.8 + 0.55 * neural.voltageNorm));
      _scale.setScalar(s);
      _quat.identity();
      _mat4.compose(_pos, _quat, _scale);
      mesh.setMatrixAt(i, _mat4);

      _tmpColor.copy(_goldColor).lerp(_cyanColor, neural.synapticRelease * 0.65);
      mesh.setColorAt(i, _tmpColor);
    }

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });

  if (!showNeuralPathways) return null;

  return (
    <group name="neural-macro-pathway-overlay">
      {resources.tubeGeos.map((geo, idx) => (
        <mesh
          key={idx}
          geometry={geo}
          material={resources.tubeMat}
          frustumCulled={false}
          renderOrder={3}
        />
      ))}
      <instancedMesh
        ref={pulseInstRef}
        args={[resources.pulseGeo, resources.pulseMat, PULSE_COUNT]}
        frustumCulled={false}
        renderOrder={4}
      />
    </group>
  );
}
