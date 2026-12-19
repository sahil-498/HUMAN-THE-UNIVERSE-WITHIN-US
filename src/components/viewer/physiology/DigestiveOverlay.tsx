import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { physiologyRuntime } from '../../../engine/physiology/PhysiologyClock';
import { useSimulationStore } from '../../../store/useSimulationStore';

/**
 * Verified Digestive Tract Progression Waypoints measured directly from BodyParts3D v4.0
 * (`atlas-digestive`, meters): Esophagus -> Stomach -> Duodenum -> Jejunum -> Ileum ->
 * Ascending Colon -> Transverse Colon -> Descending Colon -> Rectum.
 */
const GI_TRACT_WAYPOINTS: [number, number, number][] = [
  [0.008, 1.455, -0.006], // Upper esophagus
  [0.008, 1.32, -0.005], // Mid thoracic esophagus
  [0.014, 1.21, 0.012], // Lower esophageal sphincter
  [0.044, 1.182, 0.042], // Stomach fundus / body
  [0.018, 1.132, 0.042], // Pyloric antrum
  [-0.016, 1.109, 0.03], // Duodenum (receives bile & pancreatic juice)
  [0.052, 1.062, 0.053], // Proximal jejunum
  [-0.018, 1.043, 0.05], // Distal jejunum
  [0.013, 0.982, 0.051], // Proximal ileum
  [-0.012, 0.924, 0.041], // Distal ileum / ileocecal junction
  [-0.092, 0.96, 0.022], // Cecum
  [-0.095, 1.055, 0.018], // Ascending colon
  [0.005, 1.107, 0.051], // Transverse colon
  [0.056, 1.02, -0.004], // Descending colon
  [0.006, 0.894, -0.056], // Rectum
];

const BILIARY_WAYPOINTS: [number, number, number][] = [
  [-0.064, 1.159, 0.052], // Liver segment V / hepatic duct
  [-0.044, 1.149, 0.054], // Gallbladder
  [-0.024, 1.124, 0.038], // Common bile duct
  [-0.016, 1.109, 0.03], // Duodenal ampulla
];

const PANCREATIC_WAYPOINTS: [number, number, number][] = [
  [0.055, 1.13, 0.018], // Pancreas tail
  [0.013, 1.119, 0.02], // Pancreas body
  [-0.016, 1.109, 0.03], // Duodenal ampulla
];

const SECRETORY_COUNT = 24;
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _bileColor = new THREE.Color(0x84cc16);
const _pancreasColor = new THREE.Color(0x38bdf8);

export function DigestiveOverlay() {
  const showDigestiveBolus = useSimulationStore((s) => s.showDigestiveBolus);
  const showBiliarySecretions = useSimulationStore((s) => s.showBiliarySecretions);
  const bolusRef = useRef<THREE.Mesh>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const secInstRef = useRef<THREE.InstancedMesh>(null);

  const resources = useMemo(() => {
    const mk = (pts: [number, number, number][]) =>
      new THREE.CatmullRomCurve3(
        pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])),
        false,
        'centripetal',
        0.5,
      );

    const tractCurve = mk(GI_TRACT_WAYPOINTS);
    const biliaryCurve = mk(BILIARY_WAYPOINTS);
    const pancreaticCurve = mk(PANCREATIC_WAYPOINTS);

    const tractTubeGeo = new THREE.TubeGeometry(tractCurve, 96, 0.0026, 6, false);
    const tractTubeMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });

    const bolusGeo = new THREE.SphereGeometry(0.014, 18, 14);
    const bolusMat = new THREE.MeshPhysicalMaterial({
      color: 0xfbbf24,
      emissive: 0xd97706,
      emissiveIntensity: 0.85,
      roughness: 0.3,
      clearcoat: 0.4,
    });

    const ringGeo = new THREE.TorusGeometry(0.022, 0.0028, 10, 24);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });

    const secGeo = new THREE.SphereGeometry(0.0055, 8, 6);
    const secMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.25,
      emissive: 0x1e293b,
      emissiveIntensity: 0.65,
    });

    return {
      tractCurve,
      biliaryCurve,
      pancreaticCurve,
      tractTubeGeo,
      tractTubeMat,
      bolusGeo,
      bolusMat,
      ringGeo,
      ringMat,
      secGeo,
      secMat,
    };
  }, []);

  useEffect(() => {
    return () => {
      resources.tractTubeGeo.dispose();
      resources.tractTubeMat.dispose();
      resources.bolusGeo.dispose();
      resources.bolusMat.dispose();
      resources.ringGeo.dispose();
      resources.ringMat.dispose();
      resources.secGeo.dispose();
      resources.secMat.dispose();
    };
  }, [resources]);

  const secTimeRef = useRef(0);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const dig = physiologyRuntime.digestive;
    const slice = useSimulationStore.getState().moduleStates.digestive;

    if (slice.playing) {
      secTimeRef.current += dt * slice.playbackSpeed;
    }

    if (showDigestiveBolus && bolusRef.current && ringRef.current) {
      resources.tractCurve.getPoint(dig.bolusProgress, _pos);
      bolusRef.current.position.copy(_pos);
      const pulse = 0.88 + 0.24 * dig.peristalsisWave;
      bolusRef.current.scale.setScalar(pulse);

      // Peristaltic constriction ring trailing immediately behind bolus
      const ringT = Math.max(0, dig.bolusProgress - 0.025);
      resources.tractCurve.getPoint(ringT, _pos);
      ringRef.current.position.copy(_pos);
      ringRef.current.scale.setScalar(0.8 + 0.35 * (1 - dig.peristalsisWave));
    }

    const secMesh = secInstRef.current;
    if (secMesh && showBiliarySecretions) {
      const activeFlux = 0.35 + 0.65 * dig.biliaryPancreaticFlux;
      for (let i = 0; i < SECRETORY_COUNT; i++) {
        const isBile = i % 2 === 0;
        const curve = isBile ? resources.biliaryCurve : resources.pancreaticCurve;
        const t = (i / SECRETORY_COUNT + secTimeRef.current * 0.28 * activeFlux) % 1;
        curve.getPoint(t, _pos);
        _quat.identity();
        const s = (0.55 + 0.65 * dig.biliaryPancreaticFlux) * Math.sin(t * Math.PI);
        _scale.setScalar(Math.max(0.05, s));
        _mat4.compose(_pos, _quat, _scale);
        secMesh.setMatrixAt(i, _mat4);
        secMesh.setColorAt(i, isBile ? _bileColor : _pancreasColor);
      }
      secMesh.instanceMatrix.needsUpdate = true;
      if (secMesh.instanceColor) secMesh.instanceColor.needsUpdate = true;
    }
  });

  return (
    <group name="digestive-peristalsis-overlay">
      {showDigestiveBolus && (
        <>
          <mesh geometry={resources.tractTubeGeo} material={resources.tractTubeMat} renderOrder={3} />
          <mesh ref={bolusRef} geometry={resources.bolusGeo} material={resources.bolusMat} renderOrder={4} />
          <mesh ref={ringRef} geometry={resources.ringGeo} material={resources.ringMat} renderOrder={4} />
        </>
      )}
      {showBiliarySecretions && (
        <instancedMesh
          ref={secInstRef}
          args={[resources.secGeo, resources.secMat, SECRETORY_COUNT]}
          frustumCulled={false}
          renderOrder={4}
        />
      )}
    </group>
  );
}
