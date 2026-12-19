import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import {
  registerPickableMeshes,
  unregisterPickableMeshes,
} from '../../../engine/pickableRegistry';
import { physiologyRuntime } from '../../../engine/physiology/PhysiologyClock';
import { useSimulationStore } from '../../../store/useSimulationStore';

const BLOOD_PARTICLES = 36;
const FILTRATE_PARTICLES = 44;

const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();

/**
 * Explicitly Labeled Educational Nephron & Glomerulus Studio (`10^-4 m`, 1 unit = 50 µm):
 * - Strictly distinguishes Vascular Blood Vessels (Afferent Arteriole -> Glomerular Capillary Tuft ->
 *   Efferent Arteriole -> Peritubular Capillaries, crimson) from Urinary Tubules (Bowman's Capsule ->
 *   Proximal Convoluted Tubule -> Loop of Henle -> Distal Convoluted Tubule -> Collecting Duct, amber-gold).
 * - Avoids any invented clinical GFR or filtration-pressure calculations.
 */
export function NephronScene() {
  const bowmanRef = useRef<THREE.Mesh>(null);
  const tubuleRef = useRef<THREE.Mesh>(null);
  const glomerulusRef = useRef<THREE.Mesh>(null);
  const bloodInstRef = useRef<THREE.InstancedMesh>(null);
  const filtInstRef = useRef<THREE.InstancedMesh>(null);

  const resources = useMemo(() => {
    // 1. Vascular Path: Afferent Arteriole -> Glomerular Capillary Tuft -> Efferent Arteriole -> Peritubular Loop
    const vascCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-11.5, 6.2, 0), // Afferent arteriole entry
      new THREE.Vector3(-8.4, 5.4, 0.2),
      new THREE.Vector3(-7.0, 5.8, 0.8), // Glomerular capillary tuft loops
      new THREE.Vector3(-6.2, 4.4, -0.7),
      new THREE.Vector3(-7.3, 4.1, 0.9),
      new THREE.Vector3(-6.4, 5.3, -0.3),
      new THREE.Vector3(-8.2, 3.8, -0.4), // Efferent arteriole exit (arteriole -> arteriole!)
      new THREE.Vector3(-4.5, 2.2, 1.4), // Peritubular capillaries wrapping PCT/Loop
      new THREE.Vector3(-1.0, -4.5, 1.5),
      new THREE.Vector3(3.2, -5.0, -1.2),
      new THREE.Vector3(4.5, 3.2, 1.2),
      new THREE.Vector3(-11.0, -6.5, 0), // Renal venule drainage
    ]);
    const vascGeo = new THREE.TubeGeometry(vascCurve, 128, 0.36, 10, false);
    const vascMat = new THREE.MeshPhysicalMaterial({
      color: 0xe1485c,
      roughness: 0.3,
      clearcoat: 0.4,
      emissive: 0x4c1119,
      emissiveIntensity: 0.28,
    });

    // 2. Bowman's Capsule cutaway cup enveloping the glomerulus at (-6.9, 4.9, 0)
    const bowmanGeo = new THREE.SphereGeometry(2.15, 28, 20, Math.PI * 0.25, Math.PI * 1.5);
    const bowmanMat = new THREE.MeshPhysicalMaterial({
      color: 0xe2c786,
      roughness: 0.42,
      clearcoat: 0.28,
      transparent: true,
      opacity: 0.56,
      side: THREE.DoubleSide,
    });

    // 3. Urinary Tubule: Bowman's outlet -> PCT -> Loop of Henle -> DCT -> Collecting Duct
    const tubuleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-5.0, 4.8, 0), // Bowman's outlet
      new THREE.Vector3(-3.2, 6.2, 0.5), // PCT loop 1
      new THREE.Vector3(-1.8, 4.4, -0.5), // PCT loop 2
      new THREE.Vector3(-1.4, 1.0, 0), // Descending limb of Loop of Henle
      new THREE.Vector3(-1.2, -8.5, 0), // Hairpin turn of Loop of Henle (medulla)
      new THREE.Vector3(0.4, -9.4, 0),
      new THREE.Vector3(1.6, -8.2, 0), // Ascending limb of Loop of Henle
      new THREE.Vector3(1.8, 1.2, 0),
      new THREE.Vector3(3.0, 5.2, 0.6), // Distal convoluted tubule (DCT)
      new THREE.Vector3(5.2, 4.4, -0.4),
      new THREE.Vector3(7.4, 5.0, 0), // Junction into Collecting Duct
      new THREE.Vector3(7.6, -1.0, 0), // Collecting Duct descending to papilla
      new THREE.Vector3(7.6, -9.8, 0),
    ]);
    const tubuleGeo = new THREE.TubeGeometry(tubuleCurve, 140, 0.44, 10, false);
    const tubuleMat = new THREE.MeshPhysicalMaterial({
      color: 0xf5c85b,
      roughness: 0.36,
      clearcoat: 0.3,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
    });

    const beadGeo = new THREE.SphereGeometry(0.24, 8, 6);
    const bloodBeadMat = new THREE.MeshStandardMaterial({
      color: 0xfb7185,
      emissive: 0xe11d48,
      emissiveIntensity: 0.8,
      roughness: 0.25,
    });
    const filtBeadMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xd97706,
      emissiveIntensity: 0.8,
      roughness: 0.25,
    });

    return {
      vascCurve,
      vascGeo,
      vascMat,
      bowmanGeo,
      bowmanMat,
      tubuleCurve,
      tubuleGeo,
      tubuleMat,
      beadGeo,
      bloodBeadMat,
      filtBeadMat,
    };
  }, []);

  useEffect(() => {
    const pickables: THREE.Mesh[] = [];
    for (const ref of [bowmanRef, tubuleRef, glomerulusRef]) {
      if (ref.current) {
        ref.current.userData = { structureId: 'MICRO_NEPHRON', pickable: true };
        pickables.push(ref.current);
      }
    }
    registerPickableMeshes(pickables);
    return () => {
      unregisterPickableMeshes(pickables);
    };
  }, []);

  useEffect(() => {
    return () => {
      resources.vascGeo.dispose();
      resources.vascMat.dispose();
      resources.bowmanGeo.dispose();
      resources.bowmanMat.dispose();
      resources.tubuleGeo.dispose();
      resources.tubuleMat.dispose();
      resources.beadGeo.dispose();
      resources.bloodBeadMat.dispose();
      resources.filtBeadMat.dispose();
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

    if (bloodInstRef.current) {
      for (let i = 0; i < BLOOD_PARTICLES; i++) {
        const t = (i / BLOOD_PARTICLES + timeRef.current * 0.16) % 1;
        resources.vascCurve.getPoint(t, _pos);
        _quat.identity();
        _scale.setScalar(0.85 + 0.28 * renal.filtrationFlux);
        _mat4.compose(_pos, _quat, _scale);
        bloodInstRef.current.setMatrixAt(i, _mat4);
      }
      bloodInstRef.current.instanceMatrix.needsUpdate = true;
    }

    if (filtInstRef.current) {
      for (let i = 0; i < FILTRATE_PARTICLES; i++) {
        const t = (i / FILTRATE_PARTICLES + timeRef.current * 0.11) % 1;
        resources.tubuleCurve.getPoint(t, _pos);
        _quat.identity();
        _scale.setScalar(0.8 + 0.35 * renal.reabsorptionActivity);
        _mat4.compose(_pos, _quat, _scale);
        filtInstRef.current.setMatrixAt(i, _mat4);
      }
      filtInstRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group name="micro-nephron-studio">
      <mesh ref={glomerulusRef} geometry={resources.vascGeo} material={resources.vascMat} />
      <mesh
        ref={bowmanRef}
        geometry={resources.bowmanGeo}
        material={resources.bowmanMat}
        position={[-6.8, 4.9, 0]}
        renderOrder={2}
      />
      <mesh ref={tubuleRef} geometry={resources.tubuleGeo} material={resources.tubuleMat} renderOrder={2} />
      <instancedMesh
        ref={bloodInstRef}
        args={[resources.beadGeo, resources.bloodBeadMat, BLOOD_PARTICLES]}
        frustumCulled={false}
        renderOrder={4}
      />
      <instancedMesh
        ref={filtInstRef}
        args={[resources.beadGeo, resources.filtBeadMat, FILTRATE_PARTICLES]}
        frustumCulled={false}
        renderOrder={4}
      />
    </group>
  );
}
