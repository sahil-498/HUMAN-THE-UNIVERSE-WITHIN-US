import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import {
  createCristaeRibbonGeometry,
  createCutawayCapsuleGeometry,
} from '../../../engine/microscopic/microGeometry';
import { useLayerStore } from '../../../store/useLayerStore';
import { useMicroStore } from '../../../store/useMicroStore';
import { useNarrativeStore } from '../../../store/useNarrativeStore';
import { useObservatoryStore } from '../../../store/useObservatoryStore';
import { useSelectionStore } from '../../../store/useSelectionStore';

const ATP_MARKER_COUNT = 36;
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();

function selectMitoPart(structureId: string, label: string): void {
  const ui = useObservatoryStore.getState();
  if (ui.experienceView === 'hero') {
    useNarrativeStore.getState().enterFreeInspect();
  }
  useSelectionStore.getState().selectStructure(structureId, label);
  if (ui.viewportWidth < 1024) {
    ui.setMobileSheet('inspector', 'half');
  } else if (!ui.focusMode) {
    ui.setRightInspectorOpen(true);
  }
}

/**
 * P2 — Interactive Mitochondrion Studio (`1 unit = 100 nm = 0.1 µm`, total ~1.2 µm length):
 * Warm amber & copper dark-field aesthetic with 5 individually selectable compartments:
 * - Outer Membrane (GO:0005741)
 * - Intermembrane Space (GO:0005758)
 * - Inner Membrane (GO:0005743)
 * - Cristae (GO:0030061) with subtle illustrative ATP synthase ridge markers linked to PDB 8H9E
 * - Mitochondrial Matrix (GO:0005759) with circular mtDNA nucleoid ring
 *
 * Explicitly labeled educational illustration (no unverified quantitative biochemical flux).
 */
export function MitochondrionScene() {
  const { gl } = useThree();
  const rootRef = useRef<THREE.Group>(null);
  const atpInstRef = useRef<THREE.InstancedMesh>(null);

  const reducedMotion = useLayerStore((s) => s.reducedMotion);
  const cutaway = useMicroStore((s) => s.mitochondrionCutaway);
  const selectedId = useSelectionStore((s) => s.selectedStructureId);
  const hoveredId = useSelectionStore((s) => s.hoveredStructureId);

  const resources = useMemo(() => {
    const outerCutawayGeo = createCutawayCapsuleGeometry(2.75, 6.2, 44, 16, true);
    const outerIntactGeo = createCutawayCapsuleGeometry(2.75, 6.2, 44, 16, false);
    const imsGeo = createCutawayCapsuleGeometry(2.48, 6.0, 36, 12, true);
    const innerMemGeo = createCutawayCapsuleGeometry(2.26, 5.75, 40, 14, true);
    const cristaeGeo = createCristaeRibbonGeometry();
    const matrixGeo = createCutawayCapsuleGeometry(1.88, 5.15, 28, 10, true);
    const mtDnaGeo = new THREE.TorusGeometry(0.62, 0.06, 8, 28);

    // Symbolic ATP synthase dimer ridge markers along cristae (clicking links directly to experimental PDB 8H9E!)
    const atpGeo = new THREE.ConeGeometry(0.11, 0.24, 8);
    const atpMat = new THREE.MeshPhysicalMaterial({
      color: 0x5eead4,
      roughness: 0.25,
      metalness: 0.15,
      emissive: new THREE.Color(0x16655c),
      emissiveIntensity: 0.45,
    });

    return {
      outerCutawayGeo,
      outerIntactGeo,
      imsGeo,
      innerMemGeo,
      cristaeGeo,
      matrixGeo,
      mtDnaGeo,
      atpGeo,
      atpMat,
    };
  }, []);

  useEffect(() => {
    return () => {
      resources.outerCutawayGeo.dispose();
      resources.outerIntactGeo.dispose();
      resources.imsGeo.dispose();
      resources.innerMemGeo.dispose();
      resources.cristaeGeo.dispose();
      resources.matrixGeo.dispose();
      resources.mtDnaGeo.dispose();
      resources.atpGeo.dispose();
      resources.atpMat.dispose();
    };
  }, [resources]);

  // Populate ATP synthase ridge markers along the cristae folds
  useEffect(() => {
    const inst = atpInstRef.current;
    if (!inst) return;
    for (let i = 0; i < ATP_MARKER_COUNT; i++) {
      const t = (i + 0.5) / ATP_MARKER_COUNT;
      const x = -3.8 + t * 7.6;
      const z = Math.sin(t * Math.PI * 6) * 1.15;
      const y = 0.72 + ((i % 3) - 1) * 0.12;
      _pos.set(x, y, z);
      _quat.identity();
      _scale.set(1, 1, 1);
      _mat4.compose(_pos, _quat, _scale);
      inst.setMatrixAt(i, _mat4);
    }
    inst.instanceMatrix.needsUpdate = true;
  }, [resources, cutaway]);

  useFrame((_, delta) => {
    if (!rootRef.current || reducedMotion) return;
    if (useObservatoryStore.getState().experienceView === 'explorer') {
      rootRef.current.rotation.y += Math.min(delta, 0.05) * 0.06;
    }
  });

  const getEmissive = (id: string, baseHex: number) => {
    if (selectedId === id) return 0x2dd4bf;
    if (hoveredId === id) return 0xf5b971;
    return baseHex;
  };

  const makeProps = (id: string, label: string) => ({
    onClick: (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      selectMitoPart(id, label);
    },
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      gl.domElement.style.cursor = 'pointer';
      useSelectionStore.getState().setHoveredStructure(id);
    },
    onPointerOut: () => {
      gl.domElement.style.cursor = 'grab';
      useSelectionStore.getState().setHoveredStructure(null);
    },
  });

  return (
    <group ref={rootRef} name="micro-scene-mitochondrion" rotation={[0.26, -0.22, 0.06]}>
      {/* 1. Outer Membrane (GO:0005741) */}
      <mesh
        geometry={cutaway ? resources.outerCutawayGeo : resources.outerIntactGeo}
        {...makeProps('GO_0005741', 'Mitochondrial Outer Membrane')}
      >
        <meshPhysicalMaterial
          color={0xb86634}
          roughness={0.32}
          metalness={0.06}
          clearcoat={0.72}
          clearcoatRoughness={0.16}
          side={THREE.DoubleSide}
          emissive={getEmissive('GO_0005741', 0x361608)}
          emissiveIntensity={selectedId === 'GO_0005741' ? 0.58 : 0.3}
        />
      </mesh>

      {cutaway && (
        <>
          {/* 2. Intermembrane Space (GO:0005758) */}
          <mesh
            geometry={resources.imsGeo}
            {...makeProps('GO_0005758', 'Mitochondrial Intermembrane Space')}
          >
            <meshPhysicalMaterial
              color={0xf0b865}
              roughness={0.28}
              transparent
              opacity={0.32}
              depthWrite={false}
              side={THREE.DoubleSide}
              emissive={getEmissive('GO_0005758', 0x4a2c0a)}
              emissiveIntensity={selectedId === 'GO_0005758' ? 0.65 : 0.35}
            />
          </mesh>

          {/* 3. Inner Membrane (GO:0005743) */}
          <mesh
            geometry={resources.innerMemGeo}
            {...makeProps('GO_0005743', 'Mitochondrial Inner Membrane')}
          >
            <meshPhysicalMaterial
              color={0xd98a4a}
              roughness={0.34}
              metalness={0.05}
              clearcoat={0.56}
              side={THREE.DoubleSide}
              emissive={getEmissive('GO_0005743', 0x3f200a)}
              emissiveIntensity={selectedId === 'GO_0005743' ? 0.6 : 0.3}
            />
          </mesh>

          {/* 4. Folded Lamellar Cristae (GO:0030061) */}
          <mesh
            geometry={resources.cristaeGeo}
            {...makeProps('GO_0030061', 'Mitochondrial Cristae')}
          >
            <meshPhysicalMaterial
              color={0xe6a15c}
              roughness={0.3}
              metalness={0.06}
              clearcoat={0.62}
              emissive={getEmissive('GO_0030061', 0x4a260a)}
              emissiveIntensity={selectedId === 'GO_0030061' ? 0.65 : 0.34}
            />
          </mesh>

          {/* 5. Mitochondrial Matrix + Circular mtDNA Nucleoid (GO:0005759) */}
          <mesh
            geometry={resources.matrixGeo}
            {...makeProps('GO_0005759', 'Mitochondrial Matrix')}
          >
            <meshPhysicalMaterial
              color={0x6e361c}
              roughness={0.55}
              transparent
              opacity={0.42}
              depthWrite={false}
              side={THREE.BackSide}
              emissive={getEmissive('GO_0005759', 0x2a1208)}
              emissiveIntensity={selectedId === 'GO_0005759' ? 0.6 : 0.28}
            />
          </mesh>

          <mesh
            geometry={resources.mtDnaGeo}
            position={[0.6, 0.25, 0.1]}
            rotation={[Math.PI * 0.46, 0.2, 0]}
            {...makeProps('GO_0005759', 'Mitochondrial Matrix (mtDNA)')}
          >
            <meshStandardMaterial
              color={0xa78bfa}
              roughness={0.32}
              emissive={0x4c1d95}
              emissiveIntensity={0.48}
            />
          </mesh>

          {/* ATP Synthase Cristae Ridge Markers (1 draw call, clicks straight to PDB 8H9E info!) */}
          <instancedMesh
            ref={atpInstRef}
            args={[resources.atpGeo, resources.atpMat, ATP_MARKER_COUNT]}
            frustumCulled={false}
            {...makeProps('PDB_8H9E_COMPLEX', 'Human Mitochondrial ATP Synthase F1 (RCSB PDB: 8H9E)')}
          />
        </>
      )}
    </group>
  );
}
