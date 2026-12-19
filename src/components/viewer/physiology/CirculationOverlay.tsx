import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { physiologyRuntime } from '../../../engine/physiology/PhysiologyClock';
import { useSimulationStore } from '../../../store/useSimulationStore';

/**
 * Verified Dual-Circuit Circulatory Pathway Waypoints anchored to measured Full-Body Male
 * organ centroids (BodyParts3D v4.0, meters; +X = Patient Left, +Y = Superior):
 * - Pulmonary Circuit: Right Heart -> Pulmonary Trunk (deoxygenated blue) -> Bilateral Lungs
 *   (gas-exchange oxygenation transition) -> Pulmonary Veins -> Left Heart (oxygenated crimson).
 * - Systemic Circuit: Left Heart -> Aortic Arch -> Carotid/Cerebral + Descending Aorta ->
 *   Systemic Capillary Exchange (crimson -> blue) -> Venae Cavae -> Right Heart.
 *
 * Explicitly labeled schematic educational circuit (never inferred vessel-proximity CFD).
 */
const PULMONARY_LEFT_LOOP: [number, number, number][] = [
  [0.006, 1.308, 0.036], // Right ventricle outflow
  [0.016, 1.345, 0.018], // Pulmonary trunk bifurcation
  [0.068, 1.348, -0.008], // Left pulmonary artery (deoxygenated)
  [0.095, 1.325, -0.018], // Left pulmonary capillary bed (gas exchange!)
  [0.056, 1.305, 0.004], // Left pulmonary veins (oxygenated!)
  [0.018, 1.302, 0.02], // Left atrium
];

const PULMONARY_RIGHT_LOOP: [number, number, number][] = [
  [0.006, 1.308, 0.036],
  [-0.008, 1.344, 0.014],
  [-0.065, 1.342, -0.01], // Right pulmonary artery (deoxygenated)
  [-0.092, 1.318, -0.018], // Right pulmonary capillary bed (gas exchange!)
  [-0.045, 1.302, 0.002], // Right pulmonary veins (oxygenated!)
  [0.018, 1.302, 0.02],
];

const SYSTEMIC_UPPER_LOOP: [number, number, number][] = [
  [0.022, 1.312, 0.026], // Left ventricle / ascending aorta
  [0.012, 1.375, 0.008], // Aortic arch
  [0.024, 1.505, 0.002], // Left carotid artery (oxygenated)
  [0.0, 1.615, -0.005], // Cerebral capillary exchange
  [-0.026, 1.505, 0.004], // Right internal jugular vein (deoxygenated)
  [-0.018, 1.355, 0.012], // Superior vena cava
  [-0.014, 1.308, 0.022], // Right atrium
];

const SYSTEMIC_LOWER_LOOP: [number, number, number][] = [
  [0.022, 1.312, 0.026], // Ascending aorta
  [0.012, 1.372, -0.018], // Aortic arch -> thoracic aorta
  [0.006, 1.175, -0.028], // Abdominal aorta (oxygenated)
  [0.012, 0.96, -0.016], // Systemic visceral / pelvic capillary bed
  [-0.022, 1.045, -0.012], // Inferior vena cava (deoxygenated)
  [-0.02, 1.245, -0.004], // IVC thoracic entry
  [-0.014, 1.308, 0.022], // Right atrium
];

const CORPUSCLE_COUNT = 120;
const _pos = new THREE.Vector3();
const _tan = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _deoxy = new THREE.Color(0x3b82f6);
const _oxy = new THREE.Color(0xf43f5e);
const _col = new THREE.Color();

export function CirculationOverlay() {
  const showCircPulmonary = useSimulationStore((s) => s.showCircPulmonary);
  const showCircSystemic = useSimulationStore((s) => s.showCircSystemic);
  const instRef = useRef<THREE.InstancedMesh>(null);

  const resources = useMemo(() => {
    const mkCurve = (pts: [number, number, number][]) =>
      new THREE.CatmullRomCurve3(
        pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])),
        false,
        'centripetal',
        0.5,
      );

    const curves = [
      { id: 'pulm-l', kind: 'pulmonary' as const, curve: mkCurve(PULMONARY_LEFT_LOOP) },
      { id: 'pulm-r', kind: 'pulmonary' as const, curve: mkCurve(PULMONARY_RIGHT_LOOP) },
      { id: 'sys-u', kind: 'systemic' as const, curve: mkCurve(SYSTEMIC_UPPER_LOOP) },
      { id: 'sys-l', kind: 'systemic' as const, curve: mkCurve(SYSTEMIC_LOWER_LOOP) },
    ];

    const tubeGeos = curves.map((c) => new THREE.TubeGeometry(c.curve, 48, 0.0032, 6, false));
    const pulmTubeMat = new THREE.MeshBasicMaterial({
      color: 0x60a5fa,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    const sysTubeMat = new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });

    const beadGeo = new THREE.SphereGeometry(0.0068, 10, 8);
    beadGeo.scale(1.0, 0.62, 1.0);
    const beadMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.25,
      emissive: 0x1e1b24,
      emissiveIntensity: 0.45,
    });

    const seeds = Array.from({ length: CORPUSCLE_COUNT }, (_, i) => ({
      curveIdx: i % curves.length,
      t: (i / CORPUSCLE_COUNT + (i % 7) * 0.03) % 1,
      speedJitter: 0.9 + ((i % 5) / 5) * 0.2,
    }));

    return { curves, tubeGeos, pulmTubeMat, sysTubeMat, beadGeo, beadMat, seeds };
  }, []);

  useEffect(() => {
    return () => {
      resources.tubeGeos.forEach((g) => g.dispose());
      resources.pulmTubeMat.dispose();
      resources.sysTubeMat.dispose();
      resources.beadGeo.dispose();
      resources.beadMat.dispose();
    };
  }, [resources]);

  useFrame((_, delta) => {
    const mesh = instRef.current;
    if (!mesh) return;

    const dt = Math.min(delta, 0.05);
    const sim = useSimulationStore.getState();
    const slice = sim.moduleStates.circulation;
    const circ = physiologyRuntime.circulation;
    const speed = slice.playing ? (sim.heartRateBpm / 72) * slice.playbackSpeed * 0.34 : 0;

    for (let i = 0; i < CORPUSCLE_COUNT; i++) {
      const s = resources.seeds[i]!;
      const entry = resources.curves[s.curveIdx]!;
      const visible =
        (entry.kind === 'pulmonary' && showCircPulmonary) ||
        (entry.kind === 'systemic' && showCircSystemic);

      if (!visible) {
        _scale.setScalar(0.0001);
        _pos.set(0, -10, 0);
        _quat.identity();
        _mat4.compose(_pos, _quat, _scale);
        mesh.setMatrixAt(i, _mat4);
        continue;
      }

      if (speed > 0) {
        const pulsatileBoost = 0.65 + 0.75 * circ.pulmonaryFlowNorm;
        s.t = (s.t + dt * speed * pulsatileBoost * s.speedJitter) % 1;
      }

      entry.curve.getPoint(s.t, _pos);
      entry.curve.getTangent(s.t, _tan).normalize();
      _quat.setFromUnitVectors(_up, _tan);
      const pulse = 0.85 + 0.35 * circ.aorticPulseNorm;
      _scale.setScalar(pulse);
      _mat4.compose(_pos, _quat, _scale);
      mesh.setMatrixAt(i, _mat4);

      // Scientifically accurate oxygenation shift:
      // Pulmonary circuit: blue (deoxygenated pulmonary artery, t < 0.5) -> crimson (oxygenated pulmonary vein, t > 0.5)
      // Systemic circuit: crimson (oxygenated aorta/arteries, t < 0.52) -> blue (deoxygenated venae cavae, t > 0.52)
      const oxyLevel =
        entry.kind === 'pulmonary'
          ? Math.max(0, Math.min(1, (s.t - 0.38) / 0.24))
          : 1 - Math.max(0, Math.min(1, (s.t - 0.42) / 0.24));
      _col.copy(_deoxy).lerp(_oxy, oxyLevel);
      mesh.setColorAt(i, _col);
    }

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });

  return (
    <group name="circulation-dual-circuit-overlay">
      {resources.curves.map((c, idx) => {
        const vis =
          (c.kind === 'pulmonary' && showCircPulmonary) ||
          (c.kind === 'systemic' && showCircSystemic);
        if (!vis) return null;
        return (
          <mesh
            key={c.id}
            geometry={resources.tubeGeos[idx]}
            material={c.kind === 'pulmonary' ? resources.pulmTubeMat : resources.sysTubeMat}
            renderOrder={3}
          />
        );
      })}
      <instancedMesh
        ref={instRef}
        args={[resources.beadGeo, resources.beadMat, CORPUSCLE_COUNT]}
        frustumCulled={false}
        renderOrder={4}
      />
    </group>
  );
}
