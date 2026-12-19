import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import {
  registerPickableMeshes,
  unregisterPickableMeshes,
} from '../../../engine/pickableRegistry';
import { physiologyRuntime } from '../../../engine/physiology/PhysiologyClock';
import { useSimulationStore } from '../../../store/useSimulationStore';

const NODE_X_POSITIONS = [-3.6, 0.2, 4.0, 7.8] as const;
const MYELIN_CENTERS = [-5.5, -1.7, 2.1, 5.9] as const;
const NT_PARTICLE_COUNT = 42;

const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();

/**
 * Explicitly Labeled Educational Multipolar Neuron, Myelinated Axon & Chemical Synapse Studio:
 * - Dendritic arbor (`MICRO_NEURON_DENDRITES`), Soma & Axon Hillock (`MICRO_NEURON_SOMA`),
 *   Axon core (`MICRO_NEURON_AXON`), toggleable Myelin internodes + Nodes of Ranvier (`MICRO_NEURON_MYELIN`),
 *   and Chemical Synaptic Junction (`MICRO_SYNAPSE`) with vesicle release & postsynaptic receptors.
 * - Driven strictly by the Hodgkin-Huxley (1952) RK4 action-potential & saltatory conduction phase clock.
 */
export function NeuronSynapseScene() {
  const showNeuralMyelin = useSimulationStore((s) => s.showNeuralMyelin);

  const dendriteRef = useRef<THREE.Mesh>(null);
  const somaRef = useRef<THREE.Mesh>(null);
  const axonRef = useRef<THREE.Mesh>(null);
  const myelinGroupRef = useRef<THREE.Group>(null);
  const synapsePreRef = useRef<THREE.Mesh>(null);
  const synapsePostRef = useRef<THREE.Mesh>(null);
  const waveRingRef = useRef<THREE.Mesh>(null);
  const ntInstRef = useRef<THREE.InstancedMesh>(null);
  const nodeMatRefs = useRef<THREE.MeshStandardMaterial[]>([]);

  const resources = useMemo(() => {
    // 1. Soma (cell body at x = -9.5) + axon hillock taper
    const somaGeo = new THREE.SphereGeometry(2.55, 32, 24);
    somaGeo.scale(1.18, 0.92, 0.92);
    const somaMat = new THREE.MeshPhysicalMaterial({
      color: 0xd9a85e,
      roughness: 0.36,
      metalness: 0.04,
      clearcoat: 0.32,
      emissive: 0x3f2a0d,
      emissiveIntensity: 0.25,
    });

    // 2. Merged dendritic branches fanning out on the left (-X)
    const dendriteCurves = [
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-11.2, 0.5, 0),
        new THREE.Vector3(-13.2, 2.2, 0.8),
        new THREE.Vector3(-14.8, 3.8, 1.5),
      ]),
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-11.4, -0.4, 0.2),
        new THREE.Vector3(-13.6, -2.0, 1.1),
        new THREE.Vector3(-15.0, -3.5, 1.6),
      ]),
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-10.8, 1.4, -0.5),
        new THREE.Vector3(-12.4, 3.6, -1.5),
        new THREE.Vector3(-13.6, 4.9, -2.2),
      ]),
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-10.8, -1.2, -0.6),
        new THREE.Vector3(-12.5, -3.2, -1.7),
        new THREE.Vector3(-14.0, -4.4, -2.1),
      ]),
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-11.6, 0.0, -0.2),
        new THREE.Vector3(-14.2, 0.4, -0.6),
        new THREE.Vector3(-15.8, 0.8, -1.2),
      ]),
    ];
    const dendriteGeos = dendriteCurves.map((c) => new THREE.TubeGeometry(c, 16, 0.24, 8, false));
    const dendriteMat = new THREE.MeshPhysicalMaterial({
      color: 0xc99652,
      roughness: 0.42,
      clearcoat: 0.25,
    });

    // 3. Central continuous axon shaft from x = -7.2 to x = +9.8
    const axonGeo = new THREE.CylinderGeometry(0.42, 0.42, 17.2, 18, 1);
    axonGeo.rotateZ(Math.PI * 0.5);
    const axonMat = new THREE.MeshPhysicalMaterial({
      color: 0xe2b768,
      roughness: 0.34,
      emissive: 0x2b1d07,
      emissiveIntensity: 0.25,
    });

    // 4. Segmented Myelin Sheath internodes (lipid-rich pearl cyan-ivory cylinders)
    const myelinGeo = new THREE.CylinderGeometry(0.95, 0.95, 3.15, 22, 1);
    myelinGeo.rotateZ(Math.PI * 0.5);
    const myelinMat = new THREE.MeshPhysicalMaterial({
      color: 0xdbe6ef,
      roughness: 0.28,
      metalness: 0.04,
      clearcoat: 0.48,
      transparent: true,
      opacity: 0.88,
    });

    // 5. Nodes of Ranvier ion-channel rings
    const nodeGeo = new THREE.TorusGeometry(0.55, 0.14, 10, 20);
    nodeGeo.rotateY(Math.PI * 0.5);

    // 6. Presynaptic Axon Terminal Bouton (x = 10.6) & Postsynaptic Dendritic Spine (x = 13.8)
    const preGeo = new THREE.SphereGeometry(1.75, 24, 18);
    preGeo.scale(1.15, 0.95, 0.95);
    const preMat = new THREE.MeshPhysicalMaterial({
      color: 0xe0a54e,
      roughness: 0.32,
      clearcoat: 0.35,
      emissive: 0x382005,
      emissiveIntensity: 0.25,
    });

    const postGeo = new THREE.SphereGeometry(1.9, 24, 18, Math.PI * 0.48, Math.PI * 1.04);
    postGeo.rotateY(Math.PI);
    const postMat = new THREE.MeshPhysicalMaterial({
      color: 0x56a8c8,
      roughness: 0.34,
      clearcoat: 0.4,
      emissive: 0x0b3a4a,
      emissiveIntensity: 0.22,
      side: THREE.DoubleSide,
    });

    // 7. Action-potential depolarization halo ring & neurotransmitter spheres
    const waveRingGeo = new THREE.TorusGeometry(1.22, 0.16, 12, 28);
    waveRingGeo.rotateY(Math.PI * 0.5);
    const waveRingMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });

    const ntGeo = new THREE.SphereGeometry(0.16, 8, 6);
    const ntMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      roughness: 0.2,
      emissive: 0x0284c7,
      emissiveIntensity: 0.85,
    });

    const ntSeeds = Array.from({ length: NT_PARTICLE_COUNT }, (_, i) => ({
      y: (((i * 29) % 19) / 19 - 0.5) * 2.1,
      z: (((i * 41) % 17) / 17 - 0.5) * 1.9,
      delay: (i % 7) * 0.045,
    }));

    return {
      somaGeo,
      somaMat,
      dendriteGeos,
      dendriteMat,
      axonGeo,
      axonMat,
      myelinGeo,
      myelinMat,
      nodeGeo,
      preGeo,
      preMat,
      postGeo,
      postMat,
      waveRingGeo,
      waveRingMat,
      ntGeo,
      ntMat,
      ntSeeds,
    };
  }, []);

  useEffect(() => {
    const pickables: THREE.Mesh[] = [];
    if (somaRef.current) {
      somaRef.current.userData = { structureId: 'MICRO_NEURON_SOMA', pickable: true };
      pickables.push(somaRef.current);
    }
    if (dendriteRef.current) {
      dendriteRef.current.userData = { structureId: 'MICRO_NEURON_DENDRITES', pickable: true };
      pickables.push(dendriteRef.current);
    }
    if (axonRef.current) {
      axonRef.current.userData = { structureId: 'MICRO_NEURON_AXON', pickable: true };
      pickables.push(axonRef.current);
    }
    if (synapsePreRef.current) {
      synapsePreRef.current.userData = { structureId: 'MICRO_SYNAPSE', pickable: true };
      pickables.push(synapsePreRef.current);
    }
    if (synapsePostRef.current) {
      synapsePostRef.current.userData = { structureId: 'MICRO_SYNAPSE', pickable: true };
      pickables.push(synapsePostRef.current);
    }
    if (myelinGroupRef.current) {
      myelinGroupRef.current.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.userData = { structureId: 'MICRO_NEURON_MYELIN', pickable: true };
          pickables.push(obj);
        }
      });
    }
    registerPickableMeshes(pickables);
    return () => {
      unregisterPickableMeshes(pickables);
    };
  }, [showNeuralMyelin]);

  useEffect(() => {
    return () => {
      resources.somaGeo.dispose();
      resources.somaMat.dispose();
      resources.dendriteGeos.forEach((g) => g.dispose());
      resources.dendriteMat.dispose();
      resources.axonGeo.dispose();
      resources.axonMat.dispose();
      resources.myelinGeo.dispose();
      resources.myelinMat.dispose();
      resources.nodeGeo.dispose();
      resources.preGeo.dispose();
      resources.preMat.dispose();
      resources.postGeo.dispose();
      resources.postMat.dispose();
      resources.waveRingGeo.dispose();
      resources.waveRingMat.dispose();
      resources.ntGeo.dispose();
      resources.ntMat.dispose();
      nodeMatRefs.current.forEach((m) => m.dispose());
    };
  }, [resources]);

  useFrame(() => {
    const neural = physiologyRuntime.neural;
    const waveX = -7.2 + neural.axonWavePosition * 17.4;

    // 1. Soma depolarization glow during initial spike
    resources.somaMat.emissiveIntensity = 0.2 + 0.9 * neural.voltageNorm;

    // 2. Traveling action potential depolarization ring (saltatory stepping when myelinated!)
    if (waveRingRef.current) {
      const fired = neural.axonWavePosition > 0.01;
      waveRingRef.current.visible = fired;
      if (fired) {
        if (showNeuralMyelin) {
          // Emphasize discrete Nodes of Ranvier saltatory leaping
          let nearestNode: number = NODE_X_POSITIONS[0];
          let minDist = Infinity;
          for (const nx of NODE_X_POSITIONS) {
            const d = Math.abs(waveX - nx);
            if (d < minDist) {
              minDist = d;
              nearestNode = nx;
            }
          }
          const blendedX = THREE.MathUtils.lerp(waveX, nearestNode, 0.55);
          waveRingRef.current.position.set(blendedX, 0, 0);
        } else {
          waveRingRef.current.position.set(waveX, 0, 0);
        }
        const ringScale = 0.8 + 0.45 * Math.max(0.25, neural.voltageNorm);
        waveRingRef.current.scale.setScalar(ringScale);
      }
    }

    // 3. Illuminate each Node of Ranvier as the action potential passes
    for (let i = 0; i < NODE_X_POSITIONS.length; i++) {
      const mat = nodeMatRefs.current[i];
      if (!mat) continue;
      const dist = Math.abs(waveX - NODE_X_POSITIONS[i]!);
      const glow = Math.exp(-(dist * dist) / 2.2) * (neural.axonWavePosition > 0.01 ? 1 : 0);
      mat.emissiveIntensity = 0.25 + glow * 2.2;
    }

    // 4. Presynaptic bouton & postsynaptic receptor glow + neurotransmitter diffusion across synaptic cleft (x: 11.4 -> 13.6)
    resources.preMat.emissiveIntensity = 0.22 + 1.1 * neural.synapticRelease;
    resources.postMat.emissiveIntensity = 0.2 + 1.35 * neural.postsynapticResponse;

    const ntMesh = ntInstRef.current;
    if (ntMesh) {
      for (let i = 0; i < NT_PARTICLE_COUNT; i++) {
        const s = resources.ntSeeds[i]!;
        const localT = Math.max(0, Math.min(1, neural.synapticRelease * 1.25 - s.delay));
        // Inside presynaptic terminal at rest, diffusing across cleft during synaptic_transmission
        const x = 10.7 + localT * 2.95;
        const spread = 0.55 + localT * 0.55;
        _pos.set(x, s.y * spread, s.z * spread);
        _quat.identity();
        const sc = neural.synapticRelease > 0.03 ? 0.8 + 0.5 * Math.sin(localT * Math.PI) : 0.45;
        _scale.setScalar(sc);
        _mat4.compose(_pos, _quat, _scale);
        ntMesh.setMatrixAt(i, _mat4);
      }
      ntMesh.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group name="micro-neuron-synapse-studio">
      {/* Soma & Axon Hillock */}
      <mesh
        ref={somaRef}
        name="neuron-soma"
        geometry={resources.somaGeo}
        material={resources.somaMat}
        position={[-9.5, 0, 0]}
      />

      {/* Dendritic Arbor */}
      {resources.dendriteGeos.map((geo, idx) => (
        <mesh
          key={idx}
          ref={idx === 0 ? dendriteRef : undefined}
          name={`neuron-dendrite-${idx}`}
          geometry={geo}
          material={resources.dendriteMat}
        />
      ))}

      {/* Central Axon Core */}
      <mesh
        ref={axonRef}
        name="neuron-axon-core"
        geometry={resources.axonGeo}
        material={resources.axonMat}
        position={[1.4, 0, 0]}
      />

      {/* Segmented Myelin Internodes & Nodes of Ranvier */}
      {showNeuralMyelin && (
        <group ref={myelinGroupRef} name="neuron-myelin-sheaths">
          {MYELIN_CENTERS.map((mx, idx) => (
            <mesh
              key={idx}
              geometry={resources.myelinGeo}
              material={resources.myelinMat}
              position={[mx, 0, 0]}
            />
          ))}
          {NODE_X_POSITIONS.map((nx, idx) => (
            <mesh
              key={`node-${idx}`}
              geometry={resources.nodeGeo}
              position={[nx, 0, 0]}
            >
              <meshStandardMaterial
                ref={(el) => {
                  if (el) nodeMatRefs.current[idx] = el;
                }}
                color={0xfef08a}
                emissive={0xf59e0b}
                emissiveIntensity={0.3}
                roughness={0.25}
              />
            </mesh>
          ))}
        </group>
      )}

      {/* Action-Potential Traveling Wavefront */}
      <mesh
        ref={waveRingRef}
        geometry={resources.waveRingGeo}
        material={resources.waveRingMat}
        position={[-7.2, 0, 0]}
        visible={false}
      />

      {/* Presynaptic Axon Terminal Bouton */}
      <mesh
        ref={synapsePreRef}
        name="neuron-presynaptic-terminal"
        geometry={resources.preGeo}
        material={resources.preMat}
        position={[10.5, 0, 0]}
      />

      {/* Neurotransmitter Vesicles & Cleft Molecules */}
      <instancedMesh
        ref={ntInstRef}
        args={[resources.ntGeo, resources.ntMat, NT_PARTICLE_COUNT]}
        frustumCulled={false}
        renderOrder={4}
      />

      {/* Postsynaptic Receptor Membrane */}
      <mesh
        ref={synapsePostRef}
        name="neuron-postsynaptic-membrane"
        geometry={resources.postGeo}
        material={resources.postMat}
        position={[14.4, 0, 0]}
      />
    </group>
  );
}
