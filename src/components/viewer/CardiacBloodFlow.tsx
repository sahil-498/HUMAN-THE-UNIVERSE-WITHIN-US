import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { activeWorldSectionPlane } from '../../engine/pickableRegistry';
import { physiologyRuntime } from '../../engine/physiology/PhysiologyClock';
import { useLayerStore } from '../../store/useLayerStore';
import { useSimulationStore } from '../../store/useSimulationStore';

const PULMONARY_COUNT = 48;
const SYSTEMIC_COUNT = 48;
const TOTAL_CORPUSCLES = PULMONARY_COUNT + SYSTEMIC_COUNT;

// Verified anatomical lumen waypoints measured directly from `hra-heart-male.glb` centroids (meters)
const PULMONARY_WAYPOINTS: [number, number, number][] = [
  [-0.041, 0.034, -0.005], // Superior vena cava ostium
  [-0.036, 0.006, -0.003], // Right atrium centroid
  [-0.0242, -0.0161, 0.0081], // Tricuspid valve centroid
  [-0.005, -0.024, 0.022], // Right ventricular apex
  [-0.002, 0.004, 0.018], // RV outflow tract (infundibulum)
  [-0.0015, 0.0324, 0.0047], // Pulmonary valve centroid
  [0.002, 0.044, 0.002], // Pulmonary trunk
];

const SYSTEMIC_WAYPOINTS: [number, number, number][] = [
  [-0.024, 0.022, -0.034], // Pulmonary venous inflow
  [-0.0135, 0.016, -0.0275], // Left atrium centroid
  [0.0042, 0.001, -0.024], // Mitral valve centroid
  [0.026, -0.021, 0.009], // Left ventricular cavity / apex
  [0.011, 0.002, 0.004], // LV outflow tract
  [-0.0119, 0.0231, -0.0089], // Aortic valve centroid
  [-0.014, 0.042, -0.011], // Ascending aorta
];

// Pre-allocated scratch buffers (ZERO heap allocations inside useFrame!)
const _pos = new THREE.Vector3();
const _tan = new THREE.Vector3();
const _side = new THREE.Vector3();
const _binormal = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();

interface CorpuscleSeed {
  circuit: 'pulmonary' | 'systemic';
  t: number;
  radialAngle: number;
  radialOffset: number;
  speedJitter: number;
}

/**
 * GPU-Instanced Educational Cardiac Blood-Flow Visualization:
 * - Renders 96 oblate corpuscles in a single `InstancedMesh` draw call along verified
 *   right-heart (deoxygenated pulmonary) and left-heart (oxygenated systemic) spline paths
 *   computed from measured `hra-heart-male.glb` chamber and valve centroids.
 * - Modulates inflow vs. outflow velocity strictly by AV and semilunar valve opening states
 *   from `physiologyRuntime.cardiac`.
 * - Clearly educational directional flow (never represented as patient CFD).
 */
export function CardiacBloodFlow() {
  const activeMode = useLayerStore((s) => s.activeMode);
  const activeDeepOrganBundleId = useLayerStore((s) => s.activeDeepOrganBundleId);
  const clippingEnabled = useLayerStore((s) => s.clipping.enabled);
  const showBloodFlow = useSimulationStore((s) => s.showBloodFlow);

  const isVisible =
    activeMode === 'deep-organ' &&
    (activeDeepOrganBundleId === 'hra-heart-male' ||
      activeDeepOrganBundleId === 'hra-heart-female') &&
    showBloodFlow;

  const instancedRef = useRef<THREE.InstancedMesh>(null);

  const resources = useMemo(() => {
    const pulmonaryCurve = new THREE.CatmullRomCurve3(
      PULMONARY_WAYPOINTS.map((p) => new THREE.Vector3(p[0], p[1], p[2])),
      false,
      'centripetal',
      0.5,
    );
    const systemicCurve = new THREE.CatmullRomCurve3(
      SYSTEMIC_WAYPOINTS.map((p) => new THREE.Vector3(p[0], p[1], p[2])),
      false,
      'centripetal',
      0.5,
    );

    // Smooth oblate biconcave-inspired corpuscle geometry (tiny, restrained 1.9mm scale)
    const corpuscleGeo = new THREE.SphereGeometry(0.0019, 10, 8);
    corpuscleGeo.scale(1.0, 0.56, 1.0);

    const corpuscleMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.28,
      metalness: 0.04,
      emissive: 0x16161a,
      emissiveIntensity: 0.28,
    });

    // Subtle directional lumen guide tubes (visible even when paused or reduced-motion)
    const pulmTubeGeo = new THREE.TubeGeometry(pulmonaryCurve, 44, 0.0011, 6, false);
    const sysTubeGeo = new THREE.TubeGeometry(systemicCurve, 44, 0.0011, 6, false);

    const pulmTubeMat = new THREE.MeshBasicMaterial({
      color: 0x4b82c8,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    const sysTubeMat = new THREE.MeshBasicMaterial({
      color: 0xe2495c,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });

    // Deterministic organic lumen distribution (< 3.4mm spread with golden-angle staggering)
    const seeds: CorpuscleSeed[] = [];
    for (let i = 0; i < PULMONARY_COUNT; i++) {
      const jitter = ((i * 37) % 19) / 19 - 0.5;
      seeds.push({
        circuit: 'pulmonary',
        t: (((i + jitter * 0.72) / PULMONARY_COUNT) + 1) % 1,
        radialAngle: i * 2.39996,
        radialOffset: Math.sqrt(((i * 13) % 17) / 17) * 0.0034,
        speedJitter: 0.88 + ((i % 7) / 7) * 0.24,
      });
    }
    for (let i = 0; i < SYSTEMIC_COUNT; i++) {
      const jitter = ((i * 41) % 19) / 19 - 0.5;
      seeds.push({
        circuit: 'systemic',
        t: (((i + jitter * 0.72) / SYSTEMIC_COUNT) + 1) % 1,
        radialAngle: i * 2.39996 + 0.7,
        radialOffset: Math.sqrt(((i * 11) % 17) / 17) * 0.0034,
        speedJitter: 0.88 + ((i % 7) / 7) * 0.24,
      });
    }

    return {
      pulmonaryCurve,
      systemicCurve,
      corpuscleGeo,
      corpuscleMat,
      pulmTubeGeo,
      sysTubeGeo,
      pulmTubeMat,
      sysTubeMat,
      seeds,
    };
  }, []);

  // Initialize per-instance oxygenated vs deoxygenated educational colors
  useEffect(() => {
    const mesh = instancedRef.current;
    if (!mesh) return;
    const venousColor = new THREE.Color(0x3b82f6);
    const arterialColor = new THREE.Color(0xf43f5e);

    for (let i = 0; i < TOTAL_CORPUSCLES; i++) {
      const seed = resources.seeds[i]!;
      mesh.setColorAt(i, seed.circuit === 'pulmonary' ? venousColor : arterialColor);
    }
    if (mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true;
    }
  }, [resources, isVisible]);

  // Synchronize clipping plane on blood-flow materials
  useEffect(() => {
    const planes = clippingEnabled ? [activeWorldSectionPlane] : null;
    resources.corpuscleMat.clippingPlanes = planes;
    resources.pulmTubeMat.clippingPlanes = planes;
    resources.sysTubeMat.clippingPlanes = planes;
  }, [clippingEnabled, resources]);

  // Deterministic GPU cleanup on unmount
  useEffect(() => {
    return () => {
      resources.corpuscleGeo.dispose();
      resources.corpuscleMat.dispose();
      resources.pulmTubeGeo.dispose();
      resources.sysTubeGeo.dispose();
      resources.pulmTubeMat.dispose();
      resources.sysTubeMat.dispose();
    };
  }, [resources]);

  useFrame((_, delta) => {
    if (!isVisible) return;
    const mesh = instancedRef.current;
    if (!mesh) return;

    const dt = Math.min(delta, 0.05);
    const sim = useSimulationStore.getState();
    const cardiac = physiologyRuntime.cardiac;
    const speedScale = sim.playing ? (sim.heartRateBpm / 72) * sim.playbackSpeed : 0;

    for (let i = 0; i < TOTAL_CORPUSCLES; i++) {
      const seed = resources.seeds[i]!;
      const curve =
        seed.circuit === 'pulmonary' ? resources.pulmonaryCurve : resources.systemicCurve;

      // Segment-coupled valve gating:
      // t in [0.00, 0.46): Atrium -> AV Valve -> Ventricle (driven by fillingFlux & avValveOpen)
      // t in [0.46, 1.00]: Ventricle -> Semilunar Valve -> Great Vessel (driven by ejectionFlux & semilunarValveOpen)
      if (speedScale > 0) {
        let localRate = 0.05;
        if (seed.t < 0.22) {
          // Venous atrial inflow stays gently continuous with diastolic acceleration
          localRate = 0.14 + 0.34 * cardiac.fillingFlux;
        } else if (seed.t < 0.46) {
          // Across Tricuspid / Mitral valve: strictly gated by AV valve opening!
          localRate = 0.015 + 0.56 * cardiac.avValveOpen * (0.4 + 0.6 * cardiac.fillingFlux);
        } else if (seed.t < 0.62) {
          // Ventricular apex turning toward outflow tract
          localRate = 0.06 + 0.32 * cardiac.fillingFlux + 0.48 * cardiac.ejectionFlux;
        } else if (seed.t < 0.88) {
          // Across Pulmonary / Aortic valve: strictly gated by semilunar valve opening!
          localRate = 0.01 + 0.72 * cardiac.semilunarValveOpen * (0.35 + 0.65 * cardiac.ejectionFlux);
        } else {
          // Great-vessel runoff
          localRate = 0.18 + 0.52 * cardiac.ejectionFlux;
        }

        seed.t = (seed.t + dt * speedScale * localRate * seed.speedJitter) % 1;
      }

      curve.getPoint(seed.t, _pos);
      curve.getTangent(seed.t, _tan).normalize();

      // Orthonormal cross-section basis for restrained radial lumen spread
      _side.crossVectors(_tan, _up);
      if (_side.lengthSq() < 1e-4) {
        _side.set(1, 0, 0);
      } else {
        _side.normalize();
      }
      _binormal.crossVectors(_side, _tan).normalize();

      const c = Math.cos(seed.radialAngle);
      const s = Math.sin(seed.radialAngle);
      _pos.addScaledVector(_side, c * seed.radialOffset);
      _pos.addScaledVector(_binormal, s * seed.radialOffset);

      _quat.setFromUnitVectors(_up, _tan);

      // Smooth fade-in/out at ostia boundaries (t near 0 or 1) so particles never pop abruptly
      const edgeFade =
        seed.t < 0.06
          ? seed.t / 0.06
          : seed.t > 0.94
            ? (1 - seed.t) / 0.06
            : 1.0;
      const pulseScale = 0.88 + 0.18 * (seed.t >= 0.6 ? cardiac.ejectionFlux : cardiac.fillingFlux);
      const finalScale = Math.max(0.01, edgeFade * pulseScale);
      _scale.set(finalScale, finalScale, finalScale);

      _mat4.compose(_pos, _quat, _scale);
      mesh.setMatrixAt(i, _mat4);
    }

    mesh.instanceMatrix.needsUpdate = true;
  });

  if (!isVisible) return null;

  return (
    <group name="cardiac-blood-flow-group">
      <instancedMesh
        ref={instancedRef}
        args={[resources.corpuscleGeo, resources.corpuscleMat, TOTAL_CORPUSCLES]}
        frustumCulled={false}
        renderOrder={4}
      />
      <mesh
        geometry={resources.pulmTubeGeo}
        material={resources.pulmTubeMat}
        frustumCulled={false}
        renderOrder={3}
      />
      <mesh
        geometry={resources.sysTubeGeo}
        material={resources.sysTubeMat}
        frustumCulled={false}
        renderOrder={3}
      />
    </group>
  );
}
