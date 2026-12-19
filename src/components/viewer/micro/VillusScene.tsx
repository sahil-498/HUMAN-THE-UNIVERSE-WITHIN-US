import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import {
  registerPickableMeshes,
  unregisterPickableMeshes,
} from '../../../engine/pickableRegistry';
import { physiologyRuntime } from '../../../engine/physiology/PhysiologyClock';
import { useSimulationStore } from '../../../store/useSimulationStore';

const NUTRIENT_COUNT = 54;
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _sugarColor = new THREE.Color(0x38bdf8); // Monosaccharides / amino acids -> portal capillary
const _lipidColor = new THREE.Color(0xa3e635); // Chylomicrons -> central lacteal

/**
 * Explicitly Labeled Educational Small-Intestinal Villus Studio (`10^-4 m`, 1 unit = 50 µm):
 * - Cutaway finger-like villus epithelium (columnar enterocytes + brush border)
 * - Subepithelial arterial/venous capillary loop (crimson/blue) for glucose & amino acid uptake
 * - Central lymphatic lacteal (emerald-lime) for emulsified lipid transport
 * - Directional qualitative nutrient absorption particles synchronized to `physiologyRuntime.digestive`.
 */
export function VillusScene() {
  const epiRef = useRef<THREE.Mesh>(null);
  const lactealRef = useRef<THREE.Mesh>(null);
  const capRef = useRef<THREE.Mesh>(null);
  const nutInstRef = useRef<THREE.InstancedMesh>(null);

  const resources = useMemo(() => {
    // Cutaway finger-like villus epithelium shell (radius 4.6, height 14)
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= 20; i++) {
      const u = i / 20;
      const y = -7.5 + u * 11.5;
      const r = 4.6 - 0.55 * u;
      pts.push(new THREE.Vector2(r, y));
    }
    for (let i = 1; i <= 12; i++) {
      const theta = (i / 12) * (Math.PI * 0.5);
      const r = Math.max(0.05, Math.cos(theta) * 4.05);
      const y = 4.0 + Math.sin(theta) * 4.05;
      pts.push(new THREE.Vector2(r, y));
    }
    const epiGeo = new THREE.LatheGeometry(pts, 36, Math.PI * 0.2, Math.PI * 1.6);
    epiGeo.computeVertexNormals();
    const epiMat = new THREE.MeshPhysicalMaterial({
      color: 0xe6a18a,
      roughness: 0.44,
      clearcoat: 0.3,
      transparent: true,
      opacity: 0.84,
      side: THREE.DoubleSide,
    });

    // Central Lymphatic Lacteal (blind-ended green lymphatic vessel)
    const lactealGeo = new THREE.CapsuleGeometry(0.95, 11.2, 10, 16);
    const lactealMat = new THREE.MeshPhysicalMaterial({
      color: 0x84cc16,
      roughness: 0.34,
      clearcoat: 0.35,
      emissive: 0x365314,
      emissiveIntensity: 0.32,
    });

    // Subepithelial Capillary Loop wrapping the central lacteal
    const capCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-2.3, -7.8, 0.2),
      new THREE.Vector3(-2.6, -2.0, 1.2),
      new THREE.Vector3(-2.2, 3.8, 0.8),
      new THREE.Vector3(0.0, 6.4, 0.0),
      new THREE.Vector3(2.2, 3.8, -0.8),
      new THREE.Vector3(2.6, -2.0, -1.2),
      new THREE.Vector3(2.3, -7.8, -0.2),
    ]);
    const capGeo = new THREE.TubeGeometry(capCurve, 64, 0.48, 10, false);
    const capMat = new THREE.MeshPhysicalMaterial({
      color: 0xe14d5c,
      roughness: 0.32,
      clearcoat: 0.4,
      emissive: 0x4c1119,
      emissiveIntensity: 0.25,
    });

    const nutGeo = new THREE.SphereGeometry(0.24, 8, 6);
    const nutMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.2,
      emissive: 0x1e293b,
      emissiveIntensity: 0.6,
    });

    const nutSeeds = Array.from({ length: NUTRIENT_COUNT }, (_, i) => ({
      isLipid: i % 3 === 0,
      angle: i * 2.39996,
      y: -5.5 + ((i * 17) % 11),
      phaseOffset: (i * 0.17) % 1,
    }));

    return { epiGeo, epiMat, lactealGeo, lactealMat, capGeo, capMat, nutGeo, nutMat, nutSeeds };
  }, []);

  useEffect(() => {
    const pickables: THREE.Mesh[] = [];
    for (const ref of [epiRef, lactealRef, capRef]) {
      if (ref.current) {
        ref.current.userData = { structureId: 'MICRO_VILLUS', pickable: true };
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
      resources.epiGeo.dispose();
      resources.epiMat.dispose();
      resources.lactealGeo.dispose();
      resources.lactealMat.dispose();
      resources.capGeo.dispose();
      resources.capMat.dispose();
      resources.nutGeo.dispose();
      resources.nutMat.dispose();
    };
  }, [resources]);

  const timeRef = useRef(0);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const dig = physiologyRuntime.digestive;
    const slice = useSimulationStore.getState().moduleStates.digestive;
    if (slice.playing) {
      timeRef.current += dt * slice.playbackSpeed;
    }

    const mesh = nutInstRef.current;
    if (!mesh) return;

    const rate = 0.25 + 0.35 * dig.villusAbsorption;
    for (let i = 0; i < NUTRIENT_COUNT; i++) {
      const s = resources.nutSeeds[i]!;
      const p = (s.phaseOffset + timeRef.current * rate) % 1;
      // Outer luminal surface (r = 5.6) -> enterocyte brush border -> capillary (r = 2.4) or lacteal (r = 0.6)
      const targetR = s.isLipid ? 0.65 : 2.35;
      const r = 5.6 - p * (5.6 - targetR);
      const y = s.y - p * 1.4;
      _pos.set(Math.cos(s.angle) * r, y, Math.sin(s.angle) * r);
      _quat.identity();
      const sc = Math.sin(p * Math.PI) * (0.85 + 0.35 * dig.villusAbsorption);
      _scale.setScalar(Math.max(0.05, sc));
      _mat4.compose(_pos, _quat, _scale);
      mesh.setMatrixAt(i, _mat4);
      mesh.setColorAt(i, s.isLipid ? _lipidColor : _sugarColor);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });

  return (
    <group name="micro-villus-studio">
      <mesh ref={epiRef} geometry={resources.epiGeo} material={resources.epiMat} />
      <mesh
        ref={lactealRef}
        geometry={resources.lactealGeo}
        material={resources.lactealMat}
        position={[0, -0.8, 0]}
      />
      <mesh ref={capRef} geometry={resources.capGeo} material={resources.capMat} />
      <instancedMesh
        ref={nutInstRef}
        args={[resources.nutGeo, resources.nutMat, NUTRIENT_COUNT]}
        frustumCulled={false}
        renderOrder={4}
      />
    </group>
  );
}
