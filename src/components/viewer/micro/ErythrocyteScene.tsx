import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { createEvansFungErythrocyteGeometry } from '../../../engine/microscopic/microGeometry';
import { useLayerStore } from '../../../store/useLayerStore';
import { useMicroStore } from '../../../store/useMicroStore';
import { useNarrativeStore } from '../../../store/useNarrativeStore';
import { useObservatoryStore } from '../../../store/useObservatoryStore';
import { useSelectionStore } from '../../../store/useSelectionStore';

const CYTOSOL_DOT_COUNT = 120;
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();

function selectErythrocytePart(structureId: string, label: string): void {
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
 * P0 — Interactive Red Blood Cell (Erythrocyte) Studio (`1 unit = 1 µm`):
 * - Empirical Evans & Fung (1972) biconcave discocyte (7.82 µm diameter, 2.58 µm rim, 0.81 µm center).
 * - Explicitly labeled as a source-backed educational model.
 * - Toggleable membrane cutaway exposing the uniform, organelle-free hemoglobin-rich cytosol
 *   and inner spectrin cortex — strictly ZERO nucleus, ZERO mitochondria, ZERO nuclear DNA.
 */
export function ErythrocyteScene() {
  const { gl } = useThree();
  const groupRef = useRef<THREE.Group>(null);
  const hbDotsRef = useRef<THREE.InstancedMesh>(null);

  const cutaway = useMicroStore((s) => s.erythrocyteCutaway);
  const reducedMotion = useLayerStore((s) => s.reducedMotion);
  const selectedId = useSelectionStore((s) => s.selectedStructureId);
  const hoveredId = useSelectionStore((s) => s.hoveredStructureId);

  const resources = useMemo(() => {
    const intactGeo = createEvansFungErythrocyteGeometry(3.91, 64, 40, false);
    const cutawayShellGeo = createEvansFungErythrocyteGeometry(3.91, 64, 40, true);
    const innerCytosolGeo = createEvansFungErythrocyteGeometry(3.62, 52, 32, true);

    const membraneMat = new THREE.MeshPhysicalMaterial({
      color: 0xc42432,
      roughness: 0.4,
      metalness: 0.02,
      clearcoat: 0.78,
      clearcoatRoughness: 0.14,
      sheen: 0.45,
      sheenRoughness: 0.48,
      sheenColor: new THREE.Color(0xff7d8a),
      side: THREE.DoubleSide,
      emissive: new THREE.Color(0x28060a),
      emissiveIntensity: 0.34,
    });

    const cytosolMat = new THREE.MeshPhysicalMaterial({
      color: 0x861822,
      roughness: 0.56,
      metalness: 0.0,
      clearcoat: 0.22,
      side: THREE.DoubleSide,
      emissive: new THREE.Color(0x3a0c12),
      emissiveIntensity: 0.42,
    });

    // Subtle symbolic hemoglobin-density packing beads visible ONLY inside the cutaway cytosol
    const hbGeo = new THREE.IcosahedronGeometry(0.11, 1);
    const hbMat = new THREE.MeshStandardMaterial({
      color: 0xe87b75,
      roughness: 0.35,
      metalness: 0.12,
      emissive: new THREE.Color(0x5c181e),
      emissiveIntensity: 0.35,
    });

    return {
      intactGeo,
      cutawayShellGeo,
      innerCytosolGeo,
      membraneMat,
      cytosolMat,
      hbGeo,
      hbMat,
    };
  }, []);

  useEffect(() => {
    return () => {
      resources.intactGeo.dispose();
      resources.cutawayShellGeo.dispose();
      resources.innerCytosolGeo.dispose();
      resources.membraneMat.dispose();
      resources.cytosolMat.dispose();
      resources.hbGeo.dispose();
      resources.hbMat.dispose();
    };
  }, [resources]);

  // Populate cutaway cytosolic hemoglobin-density markers inside the biconcave volume
  useEffect(() => {
    const inst = hbDotsRef.current;
    if (!inst || !cutaway) return;
    for (let i = 0; i < CYTOSOL_DOT_COUNT; i++) {
      // Distribute inside the open cutaway wedge angle [0.35..5.0] rad
      const u = (i + 0.5) / CYTOSOL_DOT_COUNT;
      const phi = 0.55 + ((i * 2.39996) % 4.1);
      const r = 0.4 + Math.sqrt(u) * 3.05;
      const ratio = r / 3.91;
      const maxH = 0.5 * 3.91 * Math.sqrt(Math.max(0.05, 1 - ratio * ratio)) * (0.207 + 2.003 * ratio * ratio - 1.123 * ratio * ratio * ratio * ratio) * 0.72;
      const y = (((i * 17) % 19) / 19 - 0.5) * 2 * maxH;
      _pos.set(Math.sin(phi) * r, y, Math.cos(phi) * r);
      _quat.identity();
      const s = 0.8 + ((i % 4) * 0.12);
      _scale.set(s, s, s);
      _mat4.compose(_pos, _quat, _scale);
      inst.setMatrixAt(i, _mat4);
    }
    inst.instanceMatrix.needsUpdate = true;
  }, [cutaway, resources]);

  useEffect(() => {
    const memSelected = selectedId === 'MICRO_RBC_MEMBRANE' || selectedId === 'CL_0000232';
    const memHovered = hoveredId === 'MICRO_RBC_MEMBRANE' || hoveredId === 'CL_0000232';
    resources.membraneMat.emissive.setHex(
      memSelected ? 0x2a6f68 : memHovered ? 0x6b1e2c : 0x28060a,
    );
    resources.cytosolMat.emissive.setHex(
      selectedId === 'MICRO_RBC_CYTOSOL' ? 0x2a6f68 : 0x3a0c12,
    );
  }, [selectedId, hoveredId, resources]);

  useFrame((_, delta) => {
    if (!groupRef.current || reducedMotion) return;
    if (useObservatoryStore.getState().experienceView === 'explorer') {
      groupRef.current.rotation.y += Math.min(delta, 0.05) * 0.12;
    }
  });

  const hoverProps = (id: string) => ({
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
    <group ref={groupRef} name="micro-scene-erythrocyte" rotation={[0.38, 0.25, -0.14]}>
      {/* Plasma Membrane & Spectrin Cortex (Intact or Quarter-Cutaway) */}
      <mesh
        geometry={cutaway ? resources.cutawayShellGeo : resources.intactGeo}
        material={resources.membraneMat}
        onClick={(e) => {
          e.stopPropagation();
          selectErythrocytePart(
            cutaway ? 'MICRO_RBC_MEMBRANE' : 'CL_0000232',
            cutaway ? 'Erythrocyte Plasma Membrane & Spectrin Cortex' : 'Erythrocyte (Mature Red Blood Cell)',
          );
        }}
        {...hoverProps(cutaway ? 'MICRO_RBC_MEMBRANE' : 'CL_0000232')}
      />

      {/* Cutaway Anucleate Cytosol (ZERO nucleus, ZERO mitochondria!) */}
      {cutaway && (
        <>
          <mesh
            geometry={resources.innerCytosolGeo}
            material={resources.cytosolMat}
            onClick={(e) => {
              e.stopPropagation();
              selectErythrocytePart('MICRO_RBC_CYTOSOL', 'Hemoglobin-Rich Erythrocyte Cytosol');
            }}
            {...hoverProps('MICRO_RBC_CYTOSOL')}
          />
          <instancedMesh
            ref={hbDotsRef}
            args={[resources.hbGeo, resources.hbMat, CYTOSOL_DOT_COUNT]}
            frustumCulled={false}
            onClick={(e) => {
              e.stopPropagation();
              selectErythrocytePart('PDB_2DN1_COMPLEX', 'Human Oxyhemoglobin (RCSB PDB: 2DN1)');
            }}
            {...hoverProps('PDB_2DN1_COMPLEX')}
          />
        </>
      )}
    </group>
  );
}
