import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import {
  registerPickableMeshes,
  unregisterPickableMeshes,
} from '../../../engine/pickableRegistry';
import { physiologyRuntime } from '../../../engine/physiology/PhysiologyClock';

/**
 * Explicitly Labeled Educational Sliding-Filament Sarcomere Studio (`10^-6 m`, 1 unit = 100 nm):
 * - Preserves Huxley (1957) invariant myosin A-band length (`16 units = 1.6 µm`) throughout contraction.
 * - Z-discs slide inward from ±11.0 units (`2.2 µm` resting) to ±8.5 units (`1.7 µm` contracted),
 *   pulling thin actin filaments inward so I-band and H-zone visibly narrow while thick myosin stays constant!
 * - Synchronized directly with `physiologyRuntime.muscular`.
 */
const MYOSIN_ROWS: [number, number][] = [
  [0, 0],
  [0, 2.2],
  [0, -2.2],
  [2.2, 0],
  [-2.2, 0],
];

const ACTIN_ROWS: [number, number][] = [
  [1.1, 1.1],
  [-1.1, 1.1],
  [1.1, -1.1],
  [-1.1, -1.1],
  [1.1, 2.9],
  [-1.1, -2.9],
];

const HEAD_COUNT = 60;
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _euler = new THREE.Euler();

export function SarcomereScene() {
  const leftAssemblyRef = useRef<THREE.Group>(null);
  const rightAssemblyRef = useRef<THREE.Group>(null);
  const mLineRef = useRef<THREE.Mesh>(null);
  const headInstRef = useRef<THREE.InstancedMesh>(null);

  const resources = useMemo(() => {
    // Z-Disc plates (α-actinin structural anchors)
    const zDiscGeo = new THREE.CylinderGeometry(3.8, 3.8, 0.36, 28);
    zDiscGeo.rotateZ(Math.PI * 0.5);
    const zDiscMat = new THREE.MeshPhysicalMaterial({
      color: 0x64748b,
      roughness: 0.35,
      metalness: 0.15,
      clearcoat: 0.3,
    });

    // Central M-line structural disc
    const mLineGeo = new THREE.CylinderGeometry(3.5, 3.5, 0.22, 24);
    mLineGeo.rotateZ(Math.PI * 0.5);
    const mLineMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.4,
      transparent: true,
      opacity: 0.55,
    });

    // Thick Myosin filaments (INVARIANT length = 15.6 units = 1.56 µm A-band!)
    const myosinGeo = new THREE.CylinderGeometry(0.24, 0.24, 15.6, 14);
    myosinGeo.rotateZ(Math.PI * 0.5);
    const myosinMat = new THREE.MeshPhysicalMaterial({
      color: 0xd94b5b,
      roughness: 0.32,
      clearcoat: 0.35,
      emissive: 0x4c1119,
      emissiveIntensity: 0.25,
    });

    // Thin Actin filaments (fixed length = 8.4 units each side, anchored to Z-disc)
    const actinGeo = new THREE.CylinderGeometry(0.11, 0.11, 8.4, 10);
    actinGeo.rotateZ(Math.PI * 0.5);
    const actinMat = new THREE.MeshPhysicalMaterial({
      color: 0x5eead4,
      roughness: 0.3,
      clearcoat: 0.3,
      emissive: 0x0f5156,
      emissiveIntensity: 0.28,
    });

    // Myosin S1 cross-bridge heads (60 GPU-instanced rowing heads!)
    const headGeo = new THREE.CapsuleGeometry(0.11, 0.38, 6, 8);
    const headMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      roughness: 0.28,
      emissive: 0x92400e,
      emissiveIntensity: 0.45,
    });

    const headSeeds = Array.from({ length: HEAD_COUNT }, (_, i) => {
      const row = MYOSIN_ROWS[i % MYOSIN_ROWS.length]!;
      const side = i % 2 === 0 ? 1 : -1;
      const slot = Math.floor(i / (MYOSIN_ROWS.length * 2));
      const x = side * (1.8 + slot * 1.15);
      const angle = (i * 1.618) % (Math.PI * 2);
      return { x, y: row[0], z: row[1], side, angle, phaseOffset: (i % 6) * 0.16 };
    });

    return {
      zDiscGeo,
      zDiscMat,
      mLineGeo,
      mLineMat,
      myosinGeo,
      myosinMat,
      actinGeo,
      actinMat,
      headGeo,
      headMat,
      headSeeds,
    };
  }, []);

  useEffect(() => {
    const pickables: THREE.Mesh[] = [];
    if (mLineRef.current) {
      mLineRef.current.userData = { structureId: 'MICRO_SARCOMERE', pickable: true };
      pickables.push(mLineRef.current);
    }
    if (leftAssemblyRef.current) {
      leftAssemblyRef.current.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.userData = { structureId: 'MICRO_SARCOMERE', pickable: true };
          pickables.push(o);
        }
      });
    }
    if (rightAssemblyRef.current) {
      rightAssemblyRef.current.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.userData = { structureId: 'MICRO_SARCOMERE', pickable: true };
          pickables.push(o);
        }
      });
    }
    registerPickableMeshes(pickables);
    return () => {
      unregisterPickableMeshes(pickables);
    };
  }, []);

  useEffect(() => {
    return () => {
      resources.zDiscGeo.dispose();
      resources.zDiscMat.dispose();
      resources.mLineGeo.dispose();
      resources.mLineMat.dispose();
      resources.myosinGeo.dispose();
      resources.myosinMat.dispose();
      resources.actinGeo.dispose();
      resources.actinMat.dispose();
      resources.headGeo.dispose();
      resources.headMat.dispose();
    };
  }, [resources]);

  useFrame(() => {
    const musc = physiologyRuntime.muscular;
    const shorten = musc.sarcomereShortening; // 0 = relaxed (2.2 um), 1 = contracted (1.7 um)
    const zHalf = 11.0 - shorten * 2.45;

    if (leftAssemblyRef.current) {
      leftAssemblyRef.current.position.x = -zHalf;
    }
    if (rightAssemblyRef.current) {
      rightAssemblyRef.current.position.x = zHalf;
    }

    // Animate myosin cross-bridge rowing tilt proportional to crossBridgeActivity
    const heads = headInstRef.current;
    if (heads) {
      const cycle = musc.phase * Math.PI * 10;
      const act = musc.crossBridgeActivity;
      for (let i = 0; i < HEAD_COUNT; i++) {
        const s = resources.headSeeds[i]!;
        const stroke = act * Math.sin(cycle + s.phaseOffset * Math.PI * 2);
        const radial = 0.34 + 0.14 * Math.max(0, stroke);
        _pos.set(
          s.x - s.side * 0.12 * stroke,
          s.y + Math.cos(s.angle) * radial,
          s.z + Math.sin(s.angle) * radial,
        );
        _euler.set(0, 0, s.side * (0.45 + 0.45 * stroke));
        _quat.setFromEuler(_euler);
        _scale.setScalar(0.85 + 0.25 * act);
        _mat4.compose(_pos, _quat, _scale);
        heads.setMatrixAt(i, _mat4);
      }
      heads.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group name="micro-sarcomere-studio">
      {/* Central M-Line & Invariant A-Band Thick Myosin Filaments */}
      <mesh ref={mLineRef} geometry={resources.mLineGeo} material={resources.mLineMat} />
      {MYOSIN_ROWS.map(([y, z], idx) => (
        <mesh
          key={`myo-${idx}`}
          geometry={resources.myosinGeo}
          material={resources.myosinMat}
          position={[0, y, z]}
        />
      ))}
      <instancedMesh
        ref={headInstRef}
        args={[resources.headGeo, resources.headMat, HEAD_COUNT]}
        frustumCulled={false}
      />

      {/* Left Z-Disc + Thin Actin Filaments extending +X toward M-line */}
      <group ref={leftAssemblyRef} position={[-11.0, 0, 0]}>
        <mesh geometry={resources.zDiscGeo} material={resources.zDiscMat} />
        {ACTIN_ROWS.map(([y, z], idx) => (
          <mesh
            key={`act-l-${idx}`}
            geometry={resources.actinGeo}
            material={resources.actinMat}
            position={[4.2, y, z]}
          />
        ))}
      </group>

      {/* Right Z-Disc + Thin Actin Filaments extending -X toward M-line */}
      <group ref={rightAssemblyRef} position={[11.0, 0, 0]}>
        <mesh geometry={resources.zDiscGeo} material={resources.zDiscMat} />
        {ACTIN_ROWS.map(([y, z], idx) => (
          <mesh
            key={`act-r-${idx}`}
            geometry={resources.actinGeo}
            material={resources.actinMat}
            position={[-4.2, y, z]}
          />
        ))}
      </group>
    </group>
  );
}
