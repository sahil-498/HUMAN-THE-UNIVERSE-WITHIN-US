import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { createCutawayCapsuleGeometry } from '../../../engine/microscopic/microGeometry';
import { useLayerStore } from '../../../store/useLayerStore';
import { useMicroStore } from '../../../store/useMicroStore';
import { useNarrativeStore } from '../../../store/useNarrativeStore';
import { useObservatoryStore } from '../../../store/useObservatoryStore';
import { useSelectionStore } from '../../../store/useSelectionStore';

const RIBOSOME_COUNT = 160;
const NUCLEAR_PORE_COUNT = 42;

const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _up = new THREE.Vector3(0, 1, 0);
const _dir = new THREE.Vector3();

function selectCellOrganelle(structureId: string, label: string): void {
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
 * P1 — Interactive Nucleated Human Cell Studio (`1 unit = 1 µm`, ~20 µm diameter):
 * Explicitly labeled source-backed educational composite of a generalized nucleated human somatic cell
 * (NOT a single hiPSC or cardiomyocyte dataset).
 *
 * Includes 11 individually selectable, toggleable, isolatable organelles:
 * Plasma Membrane (GO:0005886), Cytoplasm (GO:0005737), Nucleus (GO:0005634),
 * Nuclear Envelope (GO:0005635), Nucleolus (GO:0005730), Mitochondria (GO:0005739),
 * Endoplasmic Reticulum (GO:0005783), Golgi Apparatus (GO:0005794),
 * Ribosomes (GO:0005840), Lysosomes (GO:0005764), Cytoskeleton (GO:0005856).
 */
export function NucleatedCellScene() {
  const { gl } = useThree();
  const rootRef = useRef<THREE.Group>(null);
  const riboRef = useRef<THREE.InstancedMesh>(null);
  const poreRef = useRef<THREE.InstancedMesh>(null);

  const reducedMotion = useLayerStore((s) => s.reducedMotion);
  const cellCutaway = useMicroStore((s) => s.cellCutaway);
  const membraneOpacity = useMicroStore((s) => s.cellMembraneOpacity);
  const hiddenOrganelles = useMicroStore((s) => s.hiddenOrganelleIds);

  const selectedId = useSelectionStore((s) => s.selectedStructureId);
  const hoveredId = useSelectionStore((s) => s.hoveredStructureId);
  const isolatedId = useSelectionStore((s) => s.isolatedStructureId);

  const resources = useMemo(() => {
    // 1. Plasma Membrane (~20 µm diameter, radius 9.8 µm) — intact & cutaway shells
    const pmIntactGeo = new THREE.SphereGeometry(9.8, 48, 36);
    const pmCutawayGeo = new THREE.SphereGeometry(9.8, 48, 36, Math.PI * 0.22, Math.PI * 1.48);

    // 2. Cytoplasm translucent interior sphere
    const cytoGeo = new THREE.SphereGeometry(9.35, 36, 28, Math.PI * 0.24, Math.PI * 1.44);

    // 3. Nuclear Envelope (radius 3.35 µm) cutaway double-wall shell + nuclear pores
    const nucEnvGeo = new THREE.SphereGeometry(3.35, 36, 28, Math.PI * 0.25, Math.PI * 1.44);
    const nucCoreGeo = new THREE.SphereGeometry(3.05, 32, 24, Math.PI * 0.28, Math.PI * 1.38);
    const nucleolusGeo = new THREE.SphereGeometry(1.05, 24, 18);
    const poreGeo = new THREE.TorusGeometry(0.18, 0.055, 8, 12);

    // 4. Endoplasmic Reticulum (3 undulating perinuclear lamellar cisternal arcs wrapping beside/behind nucleus)
    const erGeos: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 3; i++) {
      const r = 4.05 + i * 0.62;
      const pts: THREE.Vector3[] = [];
      const steps = 28;
      for (let s = 0; s <= steps; s++) {
        const u = s / steps;
        // Wrap around the posterior-left flank of the nucleus so the anterior nuclear cutaway stays completely unobstructed
        const ang = Math.PI * 0.68 + u * Math.PI * 1.12;
        const undulateR = r + Math.sin(u * Math.PI * 5 + i * 1.2) * 0.24;
        const yWave = Math.sin(u * Math.PI * 3 + i * 0.8) * 1.35 + (i - 1) * 0.92;
        pts.push(new THREE.Vector3(Math.cos(ang) * undulateR, yWave, Math.sin(ang) * undulateR));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const g = new THREE.TubeGeometry(curve, 44, 0.26 - i * 0.02, 10, false);
      g.scale(1.0, 1.85, 1.0);
      g.computeVertexNormals();
      erGeos.push(g);
    }

    // 5. Golgi Apparatus (5 curved stacked cisternae + secretory vesicles)
    const golgiGeos: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 5; i++) {
      const r = 1.65 + i * 0.26;
      const g = new THREE.TorusGeometry(r, 0.15, 10, 24, Math.PI * 0.68);
      g.scale(1.0, 0.55, 1.35);
      g.translate(4.8 + i * 0.34, -1.6 + i * 0.18, 1.8 - i * 0.15);
      golgiGeos.push(g);
    }

    // 6. Mitochondria (7 sculpted bean organelles distributed through cytoplasm)
    const mitoGeo = createCutawayCapsuleGeometry(0.68, 1.45, 20, 8, false);
    const mitoTransforms: { pos: [number, number, number]; rot: [number, number, number] }[] = [
      { pos: [-5.6, 2.4, 2.2], rot: [0.3, 0.7, 0.4] },
      { pos: [-4.8, -3.5, 3.1], rot: [-0.4, 1.1, 0.6] },
      { pos: [5.4, 3.4, -1.6], rot: [0.5, -0.8, 0.2] },
      { pos: [3.6, -4.8, -2.8], rot: [0.2, 0.5, -0.7] },
      { pos: [-2.2, 5.8, -2.1], rot: [0.8, 0.3, 0.5] },
      { pos: [1.8, 5.2, 3.4], rot: [-0.6, 0.4, 0.9] },
      { pos: [-6.1, -0.6, -3.2], rot: [0.4, 1.4, -0.3] },
    ];

    // 7. Lysosomes (8 smooth acidic vesicles)
    const lysoGeo = new THREE.SphereGeometry(0.46, 16, 12);
    const lysoPositions: [number, number, number][] = [
      [5.8, -3.6, 2.6],
      [4.2, -4.1, 4.2],
      [-3.5, -5.2, 1.8],
      [-5.9, 0.8, 4.4],
      [2.6, -5.6, 1.5],
      [-1.8, -6.1, -2.5],
      [6.4, 0.8, 2.8],
      [-4.2, 4.4, 3.6],
    ];

    // 8. Cytoskeleton (10 radiating tubular microtubule filaments)
    const cytoTracks: THREE.BufferGeometry[] = [];
    const trackTargets: [number, number, number][] = [
      [8.6, 2.2, 1.4],
      [-8.4, 3.1, -1.6],
      [6.5, -5.8, 2.4],
      [-6.8, -4.9, 3.2],
      [2.2, 8.2, -2.4],
      [-3.1, 7.6, 2.8],
      [7.4, -1.5, -4.8],
      [-7.2, 1.8, 4.6],
      [1.8, -8.1, -1.8],
      [-2.4, -7.8, 3.4],
    ];
    const origin = new THREE.Vector3(1.6, 1.4, 0.8); // Centrosome near nucleus
    for (const tgt of trackTargets) {
      const mid = new THREE.Vector3(
        (origin.x + tgt[0]) * 0.5 + (tgt[1] > 0 ? 0.8 : -0.8),
        (origin.y + tgt[1]) * 0.5,
        (origin.z + tgt[2]) * 0.5 + (tgt[0] > 0 ? -0.7 : 0.7),
      );
      const curve = new THREE.CatmullRomCurve3([origin, mid, new THREE.Vector3(...tgt)]);
      cytoTracks.push(new THREE.TubeGeometry(curve, 18, 0.055, 6, false));
    }

    // 9. Ribosomes (160 GPU-instanced 80S particles)
    const riboGeo = new THREE.IcosahedronGeometry(0.125, 1);
    const riboMat = new THREE.MeshStandardMaterial({
      color: 0xe6e0c8,
      roughness: 0.4,
      metalness: 0.08,
      emissive: new THREE.Color(0x282418),
      emissiveIntensity: 0.3,
    });
    const poreMat = new THREE.MeshStandardMaterial({
      color: 0x99f6e4,
      roughness: 0.35,
      metalness: 0.15,
      emissive: new THREE.Color(0x164e63),
      emissiveIntensity: 0.35,
    });

    return {
      pmIntactGeo,
      pmCutawayGeo,
      cytoGeo,
      nucEnvGeo,
      nucCoreGeo,
      nucleolusGeo,
      poreGeo,
      erGeos,
      golgiGeos,
      mitoGeo,
      mitoTransforms,
      lysoGeo,
      lysoPositions,
      cytoTracks,
      riboGeo,
      riboMat,
      poreMat,
    };
  }, []);

  useEffect(() => {
    return () => {
      resources.pmIntactGeo.dispose();
      resources.pmCutawayGeo.dispose();
      resources.cytoGeo.dispose();
      resources.nucEnvGeo.dispose();
      resources.nucCoreGeo.dispose();
      resources.nucleolusGeo.dispose();
      resources.poreGeo.dispose();
      resources.erGeos.forEach((g) => g.dispose());
      resources.golgiGeos.forEach((g) => g.dispose());
      resources.mitoGeo.dispose();
      resources.lysoGeo.dispose();
      resources.cytoTracks.forEach((g) => g.dispose());
      resources.riboGeo.dispose();
      resources.riboMat.dispose();
      resources.poreMat.dispose();
    };
  }, [resources]);

  // Populate 160 GPU-instanced ribosomes (ER-bound + free cytosolic) & 42 nuclear pore complexes
  useEffect(() => {
    const ribo = riboRef.current;
    if (ribo) {
      for (let i = 0; i < RIBOSOME_COUNT; i++) {
        const isErDocked = i < 95;
        const phi = i * 2.39996;
        const cosTheta = 1 - (2 * (i + 0.5)) / RIBOSOME_COUNT;
        const sinTheta = Math.sqrt(Math.max(0, 1 - cosTheta * cosTheta));
        const r = isErDocked ? 3.8 + (i % 3) * 0.55 : 5.6 + ((i * 7) % 13) / 13 * 2.8;
        _pos.set(r * sinTheta * Math.cos(phi), r * cosTheta * 0.85, r * sinTheta * Math.sin(phi));
        _quat.identity();
        const sc = isErDocked ? 1.0 : 0.88;
        _scale.set(sc, sc, sc);
        _mat4.compose(_pos, _quat, _scale);
        ribo.setMatrixAt(i, _mat4);
      }
      ribo.instanceMatrix.needsUpdate = true;
    }

    const pores = poreRef.current;
    if (pores) {
      let placed = 0;
      for (let i = 0; i < NUCLEAR_PORE_COUNT * 2 && placed < NUCLEAR_PORE_COUNT; i++) {
        const y = 1 - (2 * (i + 0.5)) / (NUCLEAR_PORE_COUNT * 2);
        const r = Math.sqrt(Math.max(0, 1 - y * y));
        const theta = i * 2.39996;
        const x = Math.cos(theta) * r;
        const z = Math.sin(theta) * r;
        // Skip pores inside the cutaway window facing front-right
        if (x > 0.25 && z > 0.25) continue;
        _dir.set(x, y, z).normalize();
        _pos.copy(_dir).multiplyScalar(3.38);
        _quat.setFromUnitVectors(_up, _dir);
        _scale.set(1, 1, 1);
        _mat4.compose(_pos, _quat, _scale);
        pores.setMatrixAt(placed, _mat4);
        placed++;
      }
      pores.count = placed;
      pores.instanceMatrix.needsUpdate = true;
    }
  }, [resources]);

  useFrame((_, delta) => {
    if (!rootRef.current || reducedMotion) return;
    if (useObservatoryStore.getState().experienceView === 'explorer') {
      rootRef.current.rotation.y += Math.min(delta, 0.05) * 0.045;
    }
  });

  const isVisible = (id: string) => {
    if (hiddenOrganelles[id]) return false;
    if (isolatedId && isolatedId !== id && isolatedId !== 'MICRO_NUCLEATED_CELL') return false;
    return true;
  };

  const getEmissive = (id: string, baseHex: number) => {
    if (selectedId === id) return 0x2dd4bf;
    if (hoveredId === id) return 0x67e8f9;
    return baseHex;
  };

  const makeProps = (id: string, label: string) => ({
    onClick: (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      selectCellOrganelle(id, label);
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
    <group ref={rootRef} name="micro-scene-nucleated-cell" rotation={[0.18, -0.35, 0.04]}>
      {/* 1. Plasma Membrane (GO:0005886) */}
      {isVisible('GO_0005886') && (
        <mesh
          geometry={cellCutaway ? resources.pmCutawayGeo : resources.pmIntactGeo}
          renderOrder={6}
          {...makeProps('GO_0005886', 'Plasma Membrane')}
        >
          <meshPhysicalMaterial
            color={0x52b8c4}
            roughness={0.29}
            metalness={0.04}
            clearcoat={0.85}
            clearcoatRoughness={0.08}
            transparent
            opacity={membraneOpacity}
            depthWrite={false}
            side={THREE.DoubleSide}
            emissive={getEmissive('GO_0005886', 0x0c2d36)}
            emissiveIntensity={selectedId === 'GO_0005886' ? 0.55 : 0.28}
          />
        </mesh>
      )}

      {/* 2. Cytoplasm Optical Volume (GO:0005737) */}
      {isVisible('GO_0005737') && (
        <mesh
          geometry={resources.cytoGeo}
          renderOrder={5}
          {...makeProps('GO_0005737', 'Cytoplasm (Cytosol)')}
        >
          <meshPhysicalMaterial
            color={0x1b4554}
            roughness={0.35}
            transparent
            opacity={Math.min(0.12, membraneOpacity * 0.26)}
            depthWrite={false}
            side={THREE.BackSide}
            emissive={getEmissive('GO_0005737', 0x081a24)}
            emissiveIntensity={selectedId === 'GO_0005737' ? 0.45 : 0.16}
          />
        </mesh>
      )}

      {/* 3. Nuclear Envelope + 42 Nuclear Pores (GO:0005635) */}
      {isVisible('GO_0005635') && (
        <group>
          <mesh
            geometry={resources.nucEnvGeo}
            {...makeProps('GO_0005635', 'Nuclear Envelope & Nuclear Pores')}
          >
            <meshPhysicalMaterial
              color={0x6d54a8}
              roughness={0.32}
              metalness={0.05}
              clearcoat={0.65}
              clearcoatRoughness={0.18}
              side={THREE.DoubleSide}
              emissive={getEmissive('GO_0005635', 0x1e1338)}
              emissiveIntensity={selectedId === 'GO_0005635' ? 0.55 : 0.28}
            />
          </mesh>
          <instancedMesh
            ref={poreRef}
            args={[resources.poreGeo, resources.poreMat, NUCLEAR_PORE_COUNT]}
            frustumCulled={false}
            {...makeProps('GO_0005635', 'Nuclear Envelope & Nuclear Pores')}
          />
        </group>
      )}

      {/* 4. Cell Nucleus / Chromatin Interior (GO:0005634) */}
      {isVisible('GO_0005634') && (
        <mesh
          geometry={resources.nucCoreGeo}
          {...makeProps('GO_0005634', 'Cell Nucleus')}
        >
          <meshPhysicalMaterial
            color={0x4e3c82}
            roughness={0.48}
            metalness={0.04}
            transparent
            opacity={0.78}
            side={THREE.DoubleSide}
            emissive={getEmissive('GO_0005634', 0x1a1236)}
            emissiveIntensity={selectedId === 'GO_0005634' ? 0.6 : 0.3}
          />
        </mesh>
      )}

      {/* 5. Nucleolus (GO:0005730) */}
      {isVisible('GO_0005730') && (
        <mesh
          geometry={resources.nucleolusGeo}
          position={[-0.45, 0.25, -0.35]}
          {...makeProps('GO_0005730', 'Nucleolus')}
        >
          <meshPhysicalMaterial
            color={0xeab86a}
            roughness={0.28}
            metalness={0.08}
            clearcoat={0.5}
            emissive={getEmissive('GO_0005730', 0x5c3e12)}
            emissiveIntensity={selectedId === 'GO_0005730' ? 0.65 : 0.42}
          />
        </mesh>
      )}

      {/* 6. Endoplasmic Reticulum (GO:0005783) */}
      {isVisible('GO_0005783') && (
        <group>
          {resources.erGeos.map((geo, idx) => (
            <mesh
              key={idx}
              geometry={geo}
              {...makeProps('GO_0005783', 'Endoplasmic Reticulum (Rough & Smooth)')}
            >
              <meshPhysicalMaterial
                color={0x4b8fb8}
                roughness={0.34}
                metalness={0.04}
                clearcoat={0.52}
                emissive={getEmissive('GO_0005783', 0x102a3c)}
                emissiveIntensity={selectedId === 'GO_0005783' ? 0.55 : 0.25}
              />
            </mesh>
          ))}
        </group>
      )}

      {/* 7. Golgi Apparatus (GO:0005794) */}
      {isVisible('GO_0005794') && (
        <group>
          {resources.golgiGeos.map((geo, idx) => (
            <mesh
              key={idx}
              geometry={geo}
              {...makeProps('GO_0005794', 'Golgi Apparatus')}
            >
              <meshPhysicalMaterial
                color={0x5eb898}
                roughness={0.32}
                metalness={0.05}
                clearcoat={0.55}
                emissive={getEmissive('GO_0005794', 0x10362a)}
                emissiveIntensity={selectedId === 'GO_0005794' ? 0.55 : 0.28}
              />
            </mesh>
          ))}
        </group>
      )}

      {/* 8. Mitochondria (GO:0005739) — 7 sculpted bioenergetic organelles */}
      {isVisible('GO_0005739') && (
        <group>
          {resources.mitoTransforms.map((t, idx) => (
            <mesh
              key={idx}
              geometry={resources.mitoGeo}
              position={t.pos}
              rotation={t.rot}
              {...makeProps('GO_0005739', 'Mitochondrion')}
            >
              <meshPhysicalMaterial
                color={0xd47842}
                roughness={0.32}
                metalness={0.06}
                clearcoat={0.62}
                clearcoatRoughness={0.18}
                emissive={getEmissive('GO_0005739', 0x421c0a)}
                emissiveIntensity={selectedId === 'GO_0005739' ? 0.62 : 0.34}
              />
            </mesh>
          ))}
        </group>
      )}

      {/* 9. Lysosomes (GO:0005764) */}
      {isVisible('GO_0005764') && (
        <group>
          {resources.lysoPositions.map((p, idx) => (
            <mesh
              key={idx}
              geometry={resources.lysoGeo}
              position={p}
              {...makeProps('GO_0005764', 'Lysosomes')}
            >
              <meshPhysicalMaterial
                color={0xd46078}
                roughness={0.26}
                metalness={0.05}
                clearcoat={0.7}
                emissive={getEmissive('GO_0005764', 0x3b121c)}
                emissiveIntensity={selectedId === 'GO_0005764' ? 0.6 : 0.32}
              />
            </mesh>
          ))}
        </group>
      )}

      {/* 10. GPU-Instanced Ribosomes (GO:0005840) — 1 draw call for 160 complexes */}
      {isVisible('GO_0005840') && (
        <instancedMesh
          ref={riboRef}
          args={[resources.riboGeo, resources.riboMat, RIBOSOME_COUNT]}
          frustumCulled={false}
          {...makeProps('GO_0005840', 'Ribosomes (80S Eukaryotic)')}
        />
      )}

      {/* 11. Cytoskeleton Microtubule Tracks (GO:0005856) */}
      {isVisible('GO_0005856') && (
        <group>
          {resources.cytoTracks.map((geo, idx) => (
            <mesh
              key={idx}
              geometry={geo}
              {...makeProps('GO_0005856', 'Cytoskeleton (Microtubules & Actin Filaments)')}
            >
              <meshStandardMaterial
                color={0x89b4cc}
                roughness={0.42}
                metalness={0.1}
                transparent
                opacity={0.72}
                emissive={getEmissive('GO_0005856', 0x162b38)}
                emissiveIntensity={selectedId === 'GO_0005856' ? 0.55 : 0.24}
              />
            </mesh>
          ))}
        </group>
      )}
    </group>
  );
}
