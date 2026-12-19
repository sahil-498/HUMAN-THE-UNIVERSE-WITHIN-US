import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { physiologyRuntime } from '../../../engine/physiology/PhysiologyClock';
import { useSimulationStore } from '../../../store/useSimulationStore';

/**
 * Verified Left Elbow Anatomy Landmarks measured from BodyParts3D v4.0 (`atlas-skeletal` & `atlas-muscular`, meters):
 * - Left Humeroulnar Hinge Axis: `[0.222, 1.116, -0.022]`
 * - Left Biceps Brachii Origin -> Radial Tuberosity Insertion (anterior agonist)
 * - Left Triceps Brachii Origin -> Olecranon Process Insertion (posterior antagonist)
 */
const ELBOW_PIVOT = new THREE.Vector3(0.222, 1.116, -0.022);
const BICEPS_ORIGIN = new THREE.Vector3(0.182, 1.385, -0.008);
const TRICEPS_ORIGIN = new THREE.Vector3(0.188, 1.365, -0.056);

const _bicepsIns = new THREE.Vector3();
const _tricepsIns = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();

/**
 * Muscular & Joint Physiology Educational 3D Overlay (Male Reference Left Elbow):
 * - Renders an anatomical hinge pivot ring at the left humeroulnar axis.
 * - Renders dynamic agonist (biceps brachii, glowing crimson-gold) & antagonist (triceps brachii, cool teal)
 *   tendon-tension lines-of-action anchored to measured bone attachments as the elbow flexes.
 */
export function MuscularOverlay() {
  const showMuscularVectors = useSimulationStore((s) => s.showMuscularVectors);
  const agonistRef = useRef<THREE.Mesh>(null);
  const antagonistRef = useRef<THREE.Mesh>(null);
  const pivotRef = useRef<THREE.Mesh>(null);

  const resources = useMemo(() => {
    const pivotGeo = new THREE.TorusGeometry(0.036, 0.0024, 10, 28);
    pivotGeo.rotateY(Math.PI * 0.5);
    const pivotMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });

    const rodGeo = new THREE.CylinderGeometry(0.0038, 0.0038, 1.0, 10);
    const agonistMat = new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0xe11d48,
      emissiveIntensity: 0.75,
      roughness: 0.3,
      transparent: true,
      opacity: 0.85,
    });
    const antagonistMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.55,
      roughness: 0.35,
      transparent: true,
      opacity: 0.65,
    });

    return { pivotGeo, pivotMat, rodGeo, agonistMat, antagonistMat };
  }, []);

  useEffect(() => {
    return () => {
      resources.pivotGeo.dispose();
      resources.pivotMat.dispose();
      resources.rodGeo.dispose();
      resources.agonistMat.dispose();
      resources.antagonistMat.dispose();
    };
  }, [resources]);

  useFrame(() => {
    if (!showMuscularVectors) return;
    const musc = physiologyRuntime.muscular;
    const rad = ((musc.elbowAngleDeg - 8) * Math.PI) / 180;

    // Rotate radial tuberosity insertion (+Z anterior flexion around -X axis)
    const rDist = 0.055;
    _bicepsIns.set(
      ELBOW_PIVOT.x + 0.012,
      ELBOW_PIVOT.y - Math.cos(rad) * rDist,
      ELBOW_PIVOT.z + 0.014 + Math.sin(rad) * rDist,
    );

    if (agonistRef.current) {
      _mid.addVectors(BICEPS_ORIGIN, _bicepsIns).multiplyScalar(0.5);
      _dir.subVectors(_bicepsIns, BICEPS_ORIGIN);
      const len = Math.max(0.05, _dir.length());
      _dir.normalize();
      _quat.setFromUnitVectors(_up, _dir);
      agonistRef.current.position.copy(_mid);
      agonistRef.current.quaternion.copy(_quat);
      const thickness = 0.9 + 0.95 * musc.agonistActivation;
      agonistRef.current.scale.set(thickness, len, thickness);
      resources.agonistMat.emissiveIntensity = 0.3 + 1.4 * musc.agonistActivation;
    }

    // Posterior olecranon insertion
    const oleDist = 0.032;
    _tricepsIns.set(
      ELBOW_PIVOT.x,
      ELBOW_PIVOT.y + Math.sin(rad) * oleDist * 0.45,
      ELBOW_PIVOT.z - 0.028 - Math.cos(rad) * oleDist * 0.3,
    );

    if (antagonistRef.current) {
      _mid.addVectors(TRICEPS_ORIGIN, _tricepsIns).multiplyScalar(0.5);
      _dir.subVectors(_tricepsIns, TRICEPS_ORIGIN);
      const len = Math.max(0.05, _dir.length());
      _dir.normalize();
      _quat.setFromUnitVectors(_up, _dir);
      antagonistRef.current.position.copy(_mid);
      antagonistRef.current.quaternion.copy(_quat);
      const thickness = 0.8 + 0.7 * musc.antagonistTension;
      antagonistRef.current.scale.set(thickness, len, thickness);
      resources.antagonistMat.emissiveIntensity = 0.25 + 1.1 * musc.antagonistTension;
    }

    if (pivotRef.current) {
      pivotRef.current.rotation.x = -rad;
    }
  });

  if (!showMuscularVectors) return null;

  return (
    <group name="muscular-elbow-overlay">
      <mesh
        ref={pivotRef}
        geometry={resources.pivotGeo}
        material={resources.pivotMat}
        position={[ELBOW_PIVOT.x, ELBOW_PIVOT.y, ELBOW_PIVOT.z]}
        renderOrder={4}
      />
      <mesh
        ref={agonistRef}
        geometry={resources.rodGeo}
        material={resources.agonistMat}
        renderOrder={4}
      />
      <mesh
        ref={antagonistRef}
        geometry={resources.rodGeo}
        material={resources.antagonistMat}
        renderOrder={4}
      />
    </group>
  );
}
