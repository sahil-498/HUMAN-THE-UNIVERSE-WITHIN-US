import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { physiologyRuntime } from '../../../engine/physiology/PhysiologyClock';
import { useSimulationStore } from '../../../store/useSimulationStore';

/**
 * Verified Endocrine Glucose-Insulin-Glucagon Signaling Pathways anchored to measured
 * BodyParts3D v4.0 Male Reference centroids (meters):
 * - Pancreas (`FMA7198`): `[0.013, 1.119, 0.020]`
 * - Liver (`FMA15743`): `[-0.065, 1.159, 0.052]`
 * - Heart / Systemic Circulation (`FMA13884`): `[0.028, 1.298, 0.029]`
 * - Left & Right Skeletal Muscle Target Receptors (GLUT4 uptake): `[±0.185, 1.24, -0.01]`
 *
 * Driven directly by the deterministic RK4 Bergman-inspired meal model (`physiologyRuntime.endocrine`).
 */
const SIGNAL_ARCS: { kind: 'insulin' | 'glucagon'; pts: [number, number, number][] }[] = [
  // Pancreas -> Hepatic Portal Vein -> Liver (Insulin glycogen storage)
  {
    kind: 'insulin',
    pts: [
      [0.013, 1.119, 0.02],
      [-0.024, 1.142, 0.048],
      [-0.065, 1.159, 0.052],
    ],
  },
  // Pancreas -> Systemic Circulation -> Left Skeletal Muscle Target Receptors
  {
    kind: 'insulin',
    pts: [
      [0.013, 1.119, 0.02],
      [0.028, 1.298, 0.032],
      [0.11, 1.32, 0.015],
      [0.184, 1.245, -0.01],
    ],
  },
  // Pancreas -> Systemic Circulation -> Right Skeletal Muscle Target Receptors
  {
    kind: 'insulin',
    pts: [
      [0.013, 1.119, 0.02],
      [0.028, 1.298, 0.032],
      [-0.105, 1.32, 0.015],
      [-0.184, 1.245, -0.01],
    ],
  },
  // Counter-regulatory Glucagon Loop: Pancreas α-cells -> Liver (Glycogenolysis during fasting)
  {
    kind: 'glucagon',
    pts: [
      [0.013, 1.119, 0.02],
      [-0.022, 1.112, 0.058],
      [-0.065, 1.159, 0.052],
    ],
  },
];

const HORMONE_PARTICLES = 64;
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _insulinColor = new THREE.Color(0x38bdf8); // Cool cyan-teal insulin signaling
const _glucagonColor = new THREE.Color(0xf59e0b); // Warm amber counter-regulatory glucagon

export function EndocrineOverlay() {
  const showEndocrineArcs = useSimulationStore((s) => s.showEndocrineArcs);
  const instRef = useRef<THREE.InstancedMesh>(null);
  const pancreasHaloRef = useRef<THREE.Mesh>(null);
  const liverHaloRef = useRef<THREE.Mesh>(null);

  const resources = useMemo(() => {
    const curves = SIGNAL_ARCS.map((a) => ({
      kind: a.kind,
      curve: new THREE.CatmullRomCurve3(
        a.pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])),
        false,
        'centripetal',
        0.5,
      ),
    }));

    const tubeGeos = curves.map((c) => new THREE.TubeGeometry(c.curve, 36, 0.0028, 6, false));
    const insTubeMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    const gluTubeMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });

    const beadGeo = new THREE.SphereGeometry(0.0068, 8, 6);
    const beadMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.22,
      emissive: 0x0f172a,
      emissiveIntensity: 0.7,
    });

    const haloGeo = new THREE.RingGeometry(0.026, 0.036, 28);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    return { curves, tubeGeos, insTubeMat, gluTubeMat, beadGeo, beadMat, haloGeo, haloMat };
  }, []);

  useEffect(() => {
    return () => {
      resources.tubeGeos.forEach((g) => g.dispose());
      resources.insTubeMat.dispose();
      resources.gluTubeMat.dispose();
      resources.beadGeo.dispose();
      resources.beadMat.dispose();
      resources.haloGeo.dispose();
      resources.haloMat.dispose();
    };
  }, [resources]);

  const timeRef = useRef(0);

  useFrame((_, delta) => {
    if (!showEndocrineArcs) return;
    const dt = Math.min(delta, 0.05);
    const endo = physiologyRuntime.endocrine;
    const slice = useSimulationStore.getState().moduleStates.endocrine;

    if (slice.playing) {
      timeRef.current += dt * slice.playbackSpeed;
    }

    if (pancreasHaloRef.current) {
      const s = 0.8 + 0.65 * endo.insulinNorm;
      pancreasHaloRef.current.scale.setScalar(s);
    }
    if (liverHaloRef.current) {
      const s = 0.8 + 0.65 * Math.max(endo.insulinActionNorm, endo.glucagonNorm * 0.6);
      liverHaloRef.current.scale.setScalar(s);
    }

    const mesh = instRef.current;
    if (!mesh) return;

    for (let i = 0; i < HORMONE_PARTICLES; i++) {
      const entry = resources.curves[i % resources.curves.length]!;
      const intensity = entry.kind === 'insulin' ? endo.insulinNorm : endo.glucagonNorm;
      const speed = 0.16 + 0.24 * intensity;
      const t = (i / HORMONE_PARTICLES + timeRef.current * speed) % 1;

      entry.curve.getPoint(t, _pos);
      _quat.identity();
      const s = Math.sin(t * Math.PI) * (0.35 + 1.05 * intensity);
      _scale.setScalar(Math.max(0.05, s));
      _mat4.compose(_pos, _quat, _scale);
      mesh.setMatrixAt(i, _mat4);
      mesh.setColorAt(i, entry.kind === 'insulin' ? _insulinColor : _glucagonColor);
    }

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });

  if (!showEndocrineArcs) return null;

  return (
    <group name="endocrine-glucose-insulin-overlay">
      {resources.curves.map((c, idx) => (
        <mesh
          key={idx}
          geometry={resources.tubeGeos[idx]}
          material={c.kind === 'insulin' ? resources.insTubeMat : resources.gluTubeMat}
          renderOrder={3}
        />
      ))}
      <mesh
        ref={pancreasHaloRef}
        geometry={resources.haloGeo}
        material={resources.haloMat}
        position={[0.013, 1.119, 0.055]}
        renderOrder={4}
      />
      <mesh
        ref={liverHaloRef}
        geometry={resources.haloGeo}
        material={resources.haloMat}
        position={[-0.065, 1.159, 0.088]}
        renderOrder={4}
      />
      <instancedMesh
        ref={instRef}
        args={[resources.beadGeo, resources.beadMat, HORMONE_PARTICLES]}
        frustumCulled={false}
        renderOrder={4}
      />
    </group>
  );
}
