import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { createEvansFungErythrocyteGeometry } from '../../../engine/microscopic/microGeometry';
import {
  registerPickableMeshes,
  unregisterPickableMeshes,
} from '../../../engine/pickableRegistry';
import { physiologyRuntime } from '../../../engine/physiology/PhysiologyClock';
import { useSimulationStore } from '../../../store/useSimulationStore';

const RBC_COUNT = 26;
const GAS_PARTICLE_COUNT = 64;

const _pos = new THREE.Vector3();
const _tan = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _deoxyColor = new THREE.Color(0x5276b8);
const _oxyColor = new THREE.Color(0xe64556);
const _rbcColor = new THREE.Color();
const _o2Color = new THREE.Color(0x38bdf8);
const _co2Color = new THREE.Color(0xf59e0b);

/**
 * Explicitly Labeled Educational Alveolus & Capillary Gas Exchange Studio (`10^-4 m`, 1 unit = 10 µm):
 * - Cutaway alveolar epithelial wall (Type I squamous + Type II surfactant pneumocytes, pickable `MICRO_ALVEOLUS_WALL`)
 * - Wrapping pulmonary capillary network (`MICRO_ALVEOLUS_CAPILLARY`) with single-file biconcave erythrocytes
 *   shifting progressively from deoxygenated pulmonary-arterial inflow to oxygenated pulmonary-venous outflow
 * - Directional O2 (alveolar lumen -> capillary) and CO2 (capillary -> alveolar lumen) diffusion particles
 * - Synchronized to the shared Respiratory physiology clock (`physiologyRuntime.respiratory`).
 */
export function AlveolusScene() {
  const alveolusGroupRef = useRef<THREE.Group>(null);
  const wallMeshRef = useRef<THREE.Mesh>(null);
  const capMeshRef = useRef<THREE.Mesh>(null);
  const rbcInstRef = useRef<THREE.InstancedMesh>(null);
  const gasInstRef = useRef<THREE.InstancedMesh>(null);

  const resources = useMemo(() => {
    // Cutaway alveolar sac (~160 µm diameter = radius 8.0 units) opening directly toward the +Z viewer!
    const wallGeo = new THREE.SphereGeometry(7.8, 42, 28, Math.PI * 0.72, Math.PI * 1.56);
    const wallMat = new THREE.MeshPhysicalMaterial({
      color: 0xe6a8a2,
      roughness: 0.44,
      metalness: 0.02,
      clearcoat: 0.35,
      clearcoatRoughness: 0.3,
      transparent: true,
      opacity: 0.86,
      side: THREE.DoubleSide,
    });

    // Wrapping pulmonary capillary loop hugging the outer alveolar membrane
    const capPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 40; i++) {
      const u = i / 40;
      const theta = -Math.PI * 0.85 + u * Math.PI * 2.1;
      const phi = Math.PI * 0.25 + Math.sin(u * Math.PI * 3) * 0.42;
      const r = 8.45;
      capPts.push(
        new THREE.Vector3(
          r * Math.sin(phi) * Math.cos(theta),
          r * Math.cos(phi) - 0.8,
          r * Math.sin(phi) * Math.sin(theta),
        ),
      );
    }
    const capCurve = new THREE.CatmullRomCurve3(capPts, false, 'centripetal', 0.5);
    const capGeo = new THREE.TubeGeometry(capCurve, 96, 0.72, 12, false);
    const capMat = new THREE.MeshPhysicalMaterial({
      color: 0xb05c72,
      roughness: 0.32,
      metalness: 0.04,
      clearcoat: 0.4,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });

    // Type II surfactant-secreting pneumocyte clusters nestled inside wall
    const type2Geo = new THREE.SphereGeometry(0.68, 12, 10);
    const type2Mat = new THREE.MeshStandardMaterial({
      color: 0x5eead4,
      roughness: 0.38,
      emissive: 0x0f766e,
      emissiveIntensity: 0.35,
    });

    // Single-file Evans-Fung erythrocytes (~7.8 µm => radius 0.39 units at 1 unit = 10 µm, magnified 1.4x for legibility)
    const rbcGeo = createEvansFungErythrocyteGeometry(0.54, 18, 12, false);
    const rbcMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.35,
      metalness: 0.05,
    });

    // Directional O2 & CO2 diffusion indicators
    const gasGeo = new THREE.SphereGeometry(0.22, 8, 6);
    const gasMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.22,
      emissive: 0x1e293b,
      emissiveIntensity: 0.6,
    });

    const gasSeeds = Array.from({ length: GAS_PARTICLE_COUNT }, (_, i) => ({
      isO2: i % 2 === 0,
      capT: 0.1 + ((i * 19) % 80) / 100,
      phaseOffset: (i * 0.137) % 1,
    }));

    return {
      wallGeo,
      wallMat,
      capCurve,
      capGeo,
      capMat,
      type2Geo,
      type2Mat,
      rbcGeo,
      rbcMat,
      gasGeo,
      gasMat,
      gasSeeds,
    };
  }, []);

  useEffect(() => {
    const pickables: THREE.Mesh[] = [];
    if (wallMeshRef.current) {
      wallMeshRef.current.userData = { structureId: 'MICRO_ALVEOLUS_WALL', pickable: true };
      pickables.push(wallMeshRef.current);
    }
    if (capMeshRef.current) {
      capMeshRef.current.userData = { structureId: 'MICRO_ALVEOLUS_CAPILLARY', pickable: true };
      pickables.push(capMeshRef.current);
    }
    registerPickableMeshes(pickables);
    return () => {
      unregisterPickableMeshes(pickables);
    };
  }, []);

  useEffect(() => {
    return () => {
      resources.wallGeo.dispose();
      resources.wallMat.dispose();
      resources.capGeo.dispose();
      resources.capMat.dispose();
      resources.type2Geo.dispose();
      resources.type2Mat.dispose();
      resources.rbcGeo.dispose();
      resources.rbcMat.dispose();
      resources.gasGeo.dispose();
      resources.gasMat.dispose();
    };
  }, [resources]);

  const timeRef = useRef(0);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const resp = physiologyRuntime.respiratory;
    const slice = useSimulationStore.getState().moduleStates.respiratory;

    if (slice.playing) {
      timeRef.current += dt * slice.playbackSpeed;
    }

    // Gentle compliant alveolar expansion synchronized to respiratory lungExpansion
    if (alveolusGroupRef.current) {
      const expand = 1.0 + 0.065 * resp.lungExpansion;
      alveolusGroupRef.current.scale.setScalar(expand);
    }

    // Single-file erythrocytes moving from deoxygenated pulmonary arterial end -> oxygenated venous end
    const rbcMesh = rbcInstRef.current;
    if (rbcMesh) {
      for (let i = 0; i < RBC_COUNT; i++) {
        const u = (i / RBC_COUNT + timeRef.current * 0.085) % 1;
        resources.capCurve.getPoint(u, _pos);
        resources.capCurve.getTangent(u, _tan).normalize();
        _quat.setFromUnitVectors(_up, _tan);
        _scale.set(1, 1, 1);
        _mat4.compose(_pos, _quat, _scale);
        rbcMesh.setMatrixAt(i, _mat4);

        // Smooth oxygenation transition along capillary bed (0 -> 1)
        const oxy = Math.max(0, Math.min(1, (u - 0.12) / 0.72));
        _rbcColor.copy(_deoxyColor).lerp(_oxyColor, oxy);
        rbcMesh.setColorAt(i, _rbcColor);
      }
      rbcMesh.instanceMatrix.needsUpdate = true;
      if (rbcMesh.instanceColor) rbcMesh.instanceColor.needsUpdate = true;
    }

    // Directional O2 (alveolar air -> capillary) & CO2 (capillary -> alveolar air) diffusion across respiratory membrane
    const gasMesh = gasInstRef.current;
    if (gasMesh) {
      const rate = 0.22 + 0.25 * resp.gasExchangeDrive;
      for (let i = 0; i < GAS_PARTICLE_COUNT; i++) {
        const s = resources.gasSeeds[i]!;
        const progress = (s.phaseOffset + timeRef.current * rate) % 1;
        resources.capCurve.getPoint(s.capT, _pos);
        // Unit radial vector pointing from alveolus center toward capillary
        const len = _pos.length() || 1;
        const nx = _pos.x / len;
        const ny = _pos.y / len;
        const nz = _pos.z / len;

        // O2 diffuses outward from alveolar lumen (r = 5.4) into capillary (r = 8.45)
        // CO2 diffuses inward from capillary (r = 8.45) into alveolar lumen (r = 5.4)
        const r = s.isO2 ? 5.2 + progress * 3.25 : 8.45 - progress * 3.25;
        _pos.set(nx * r, ny * r, nz * r);

        const fade = Math.sin(progress * Math.PI);
        _scale.setScalar(Math.max(0.05, fade * (0.85 + 0.3 * resp.gasExchangeDrive)));
        _quat.identity();
        _mat4.compose(_pos, _quat, _scale);
        gasMesh.setMatrixAt(i, _mat4);
        gasMesh.setColorAt(i, s.isO2 ? _o2Color : _co2Color);
      }
      gasMesh.instanceMatrix.needsUpdate = true;
      if (gasMesh.instanceColor) gasMesh.instanceColor.needsUpdate = true;
    }
  });

  return (
    <group ref={alveolusGroupRef} name="micro-alveolus-studio">
      <mesh
        ref={wallMeshRef}
        name="alveolus-epithelium-wall"
        geometry={resources.wallGeo}
        material={resources.wallMat}
      />
      <mesh
        ref={capMeshRef}
        name="alveolus-capillary-network"
        geometry={resources.capGeo}
        material={resources.capMat}
        renderOrder={3}
      />
      {/* Type II surfactant pneumocyte landmarks */}
      {[
        [-4.8, 3.2, -4.6],
        [4.5, -2.8, -5.2],
        [0.4, 5.2, -5.0],
        [-3.6, -4.8, -4.4],
      ].map((pos, idx) => (
        <mesh
          key={idx}
          geometry={resources.type2Geo}
          material={resources.type2Mat}
          position={pos as [number, number, number]}
        />
      ))}
      <instancedMesh
        ref={rbcInstRef}
        args={[resources.rbcGeo, resources.rbcMat, RBC_COUNT]}
        frustumCulled={false}
        renderOrder={2}
      />
      <instancedMesh
        ref={gasInstRef}
        args={[resources.gasGeo, resources.gasMat, GAS_PARTICLE_COUNT]}
        frustumCulled={false}
        renderOrder={4}
      />
    </group>
  );
}
