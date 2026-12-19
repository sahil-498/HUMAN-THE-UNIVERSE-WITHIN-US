import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  CPK_ELEMENT_HEX,
  getCachedMolecularDataset,
  loadMolecularDataset,
  VDW_RADIUS_NM,
  type MolecularDataset,
} from '../../engine/molecular/molecularLoader';
import {
  registerPickableMeshes,
  unregisterPickableMeshes,
} from '../../engine/pickableRegistry';
import { useLayerStore } from '../../store/useLayerStore';
import { useMicroStore, type MolecularColorMode } from '../../store/useMicroStore';
import { useObservatoryStore } from '../../store/useObservatoryStore';
import { useSelectionStore } from '../../store/useSelectionStore';

// Pre-allocated math scratch objects (zero per-frame allocations)
const _pA = new THREE.Vector3();
const _pB = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _color = new THREE.Color();

function getAtomColor(
  dataset: MolecularDataset,
  atomIndex: number,
  colorMode: MolecularColorMode,
  chainHexMap: Map<string, number>,
  out: THREE.Color,
): THREE.Color {
  const elem = dataset.atoms.elements[atomIndex] ?? 'C';
  const isHet = dataset.atoms.isHet[atomIndex] === 1;
  const resName = dataset.atoms.resNames[atomIndex] ?? '';

  if (colorMode === 'element') {
    out.setHex(CPK_ELEMENT_HEX[elem] ?? 0x9aa4b2);
    return out;
  }

  // Chain mode with distinct high-contrast ligand accents (HEM gold, OXY crimson, ATP/ADP/MG bright catalytic hues)
  if (isHet) {
    if (resName === 'OXY') return out.setHex(0xf43f5e);
    if (resName === 'HEM') return out.setHex(elem === 'FE' ? 0xf59e0b : 0xdba43b);
    if (resName === 'ATP') return out.setHex(0xfbbf24);
    if (resName === 'ADP') return out.setHex(0x38bdf8);
    if (resName === 'MG') return out.setHex(0x4ade80);
  }

  const ch = dataset.atoms.chains[atomIndex] ?? 'A';
  out.setHex(chainHexMap.get(ch) ?? 0xa78bfa);
  return out;
}

/**
 * Single-Canvas Interactive Experimental Molecular Visualization Engine:
 * Renders official CC0-1.0 RCSB PDB datasets (`2DN1` Human Oxyhemoglobin,
 * `1BNA` Synthetic B-DNA Dodecamer, `8H9E` Human Mitochondrial ATP Synthase F1)
 * with zero extra WebGL canvases and GPU-instanced draw budgets (`<= 18` draw calls):
 * - Ribbons (experimental Cα / C4' backbone splines + ligands / Watson-Crick base rungs)
 * - Ball-and-Stick (all experimental heavy atoms + distance-validated covalent bonds)
 * - Space-Filling (true Bondi van der Waals radii in nm)
 * - Molecular Surface (dark-field translucent solvent-envelope shell)
 * - Color by Chain or Color by Element (CPK)
 * - Interactive Chain, Nucleotide/Residue, Base-Pair, and Atom Picking
 */
export function MolecularStage({ onCommit }: { onCommit: (id: string | null) => void }) {
  const activeMode = useLayerStore((s) => s.activeMode);
  const reducedMotion = useLayerStore((s) => s.reducedMotion);
  const activeMoleculeId = useMicroStore((s) => s.activeMoleculeId);
  const representation = useMicroStore((s) => s.molecularRepresentation);
  const colorMode = useMicroStore((s) => s.molecularColorMode);
  const dnaHighlightBackbone = useMicroStore((s) => s.dnaHighlightBackbone);
  const dnaSelectedBasePair = useMicroStore((s) => s.dnaSelectedBasePair);
  const selectedAtom = useMicroStore((s) => s.selectedAtom);
  const setSelectedAtom = useMicroStore((s) => s.setSelectedAtom);
  const setMolecularLoadStatus = useMicroStore((s) => s.setMolecularLoadStatus);

  const selectedStructureId = useSelectionStore((s) => s.selectedStructureId);
  const hoveredStructureId = useSelectionStore((s) => s.hoveredStructureId);
  const { gl } = useThree();

  const [loaded, setDataset] = useState<MolecularDataset | null>(null);
  const rootGroupRef = useRef<THREE.Group>(null);
  const atomsInstRef = useRef<THREE.InstancedMesh>(null);
  const bondsInstRef = useRef<THREE.InstancedMesh>(null);
  const surfaceInstRef = useRef<THREE.InstancedMesh>(null);
  const ribbonMeshRefs = useRef<THREE.Mesh[]>([]);

  const isActive = activeMode === 'molecular';
  // Never build the previous molecule under the incoming camera or representation.
  const dataset = !isActive ? null : loaded?.id === activeMoleculeId
    ? loaded : getCachedMolecularDataset(activeMoleculeId) ?? null;

  // Race-safe lazy JSON loading with AbortController cancellation
  useEffect(() => {
    if (!isActive) return;
    const controller = new AbortController();
    setMolecularLoadStatus(activeMoleculeId, 'loading', null);

    loadMolecularDataset(activeMoleculeId, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setDataset(data);
        setMolecularLoadStatus(activeMoleculeId, 'ready', null);
      })
      .catch((err) => {
        if (controller.signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
          return;
        }
        const msg = err instanceof Error ? err.message : 'Failed to load molecular structure';
        setMolecularLoadStatus(activeMoleculeId, 'error', msg);
      });

    return () => {
      controller.abort();
      if (useMicroStore.getState().molecularLoadStatus[activeMoleculeId] === 'loading') {
        setMolecularLoadStatus(activeMoleculeId, 'idle', null);
      }
    };
  }, [isActive, activeMoleculeId, setMolecularLoadStatus]);

  // Build chain lookup maps + ribbon TubeGeometries + shared instanced unit geometries
  const resources = useMemo(() => {
    if (!dataset) return null;

    const chainHexMap = new Map<string, number>();
    const chainById = new Map<string, MolecularDataset['chains'][number]>();
    for (const c of dataset.chains) {
      chainHexMap.set(c.id, parseInt(c.colorHex.replace('#', ''), 16));
      chainById.set(c.id, c);
    }

    // Build smooth backbone ribbon tubes strictly through experimental Cα / C4' coordinates
    const ribbonEntries: {
      chainId: string;
      structureId: string;
      label: string;
      colorHex: number;
      geometry: THREE.BufferGeometry;
    }[] = [];

    const isDna = dataset.id === '1bna';
    const tubeRadius = isDna ? 0.115 : dataset.id === '8h9e' ? 0.145 : 0.155;

    for (const ch of dataset.chains) {
      const nodes = dataset.backbones[ch.id];
      if (!nodes || nodes.length < 2) continue;
      const pts = nodes.map((n) => new THREE.Vector3(n.pos[0], n.pos[1], n.pos[2]));
      const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.5);
      const tubularSegments = Math.min(360, Math.max(40, pts.length * (isDna ? 6 : 2)));
      const geo = new THREE.TubeGeometry(curve, tubularSegments, tubeRadius, 8, false);
      geo.computeBoundingBox();
      geo.computeBoundingSphere();
      ribbonEntries.push({
        chainId: ch.id,
        structureId: ch.structureId,
        label: ch.label,
        colorHex: chainHexMap.get(ch.id) ?? 0xa78bfa,
        geometry: geo,
      });
    }

    // Base-pair rung geometries for 1BNA (experimental Watson-Crick pairing across strands A & B)
    const basePairRungs: {
      pairIndex: number;
      pairType: string;
      hBonds: number;
      resA: string;
      resB: string;
      seqA: number;
      seqB: number;
      anchorAtomA: number;
      posA: THREE.Vector3;
      posB: THREE.Vector3;
      midpoint: THREE.Vector3;
      quaternion: THREE.Quaternion;
      length: number;
      colorHex: number;
    }[] = [];

    for (const bp of dataset.basePairs) {
      const iA = bp.chainA.backboneAtom * 3;
      const iB = bp.chainB.backboneAtom * 3;
      const a = new THREE.Vector3(
        dataset.atoms.positions[iA]!,
        dataset.atoms.positions[iA + 1]!,
        dataset.atoms.positions[iA + 2]!,
      );
      const b = new THREE.Vector3(
        dataset.atoms.positions[iB]!,
        dataset.atoms.positions[iB + 1]!,
        dataset.atoms.positions[iB + 2]!,
      );
      const dir = new THREE.Vector3().subVectors(b, a);
      const len = dir.length();
      const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
      const q = new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        dir.normalize(),
      );
      // G-C (3 H-bonds) warm amber-gold; A-T (2 H-bonds) bioluminescent cyan-teal
      const hex = bp.hBonds === 3 ? 0xeab86a : 0x5eead4;
      basePairRungs.push({
        pairIndex: bp.pairIndex,
        pairType: bp.pairType,
        hBonds: bp.hBonds,
        resA: bp.chainA.resName,
        resB: bp.chainB.resName,
        seqA: bp.chainA.resSeq,
        seqB: bp.chainB.resSeq,
        anchorAtomA: bp.chainA.anchorAtom,
        posA: a,
        posB: b,
        midpoint: mid,
        quaternion: q,
        length: len,
        colorHex: hex,
      });
    }

    // Shared unit primitives for instanced atoms, covalent bonds, and molecular surface blobs
    const atomGeo = new THREE.IcosahedronGeometry(1, dataset.atoms.count > 2000 ? 1 : 2);
    const bondGeo = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true);
    const rungGeo = new THREE.CylinderGeometry(0.048, 0.048, 1, 8, 1);

    const atomMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.38,
      metalness: 0.06,
      clearcoat: 0.28,
      clearcoatRoughness: 0.2,
    });

    const bondMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.42,
      metalness: 0.12,
    });

    const surfaceMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.22,
      metalness: 0.02,
      clearcoat: 0.72,
      clearcoatRoughness: 0.14,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
    });

    const selectedHaloGeo = new THREE.SphereGeometry(0.24, 16, 12);
    const selectedHaloMat = new THREE.MeshBasicMaterial({
      color: 0x5eead4,
      wireframe: true,
      transparent: true,
      opacity: 0.9,
    });

    return {
      chainHexMap,
      chainById,
      ribbonEntries,
      basePairRungs,
      atomGeo,
      bondGeo,
      rungGeo,
      atomMat,
      bondMat,
      surfaceMat,
      selectedHaloGeo,
      selectedHaloMat,
    };
  }, [dataset]);

  // Deterministic GPU cleanup on molecule change or unmount
  useEffect(() => {
    return () => {
      if (!resources) return;
      for (const r of resources.ribbonEntries) {
        r.geometry.dispose();
      }
      resources.atomGeo.dispose();
      resources.bondGeo.dispose();
      resources.rungGeo.dispose();
      resources.atomMat.dispose();
      resources.bondMat.dispose();
      resources.surfaceMat.dispose();
      resources.selectedHaloGeo.dispose();
      resources.selectedHaloMat.dispose();
    };
  }, [resources]);

  // Register ribbon meshes into the global pickable registry so hover/click tooltips work seamlessly
  useEffect(() => {
    if (!isActive || !resources) return;
    const meshes = ribbonMeshRefs.current.filter(Boolean);
    registerPickableMeshes(meshes);
    return () => {
      unregisterPickableMeshes(meshes);
    };
  }, [isActive, resources, representation]);

  // Populate GPU-instanced atom matrices & chain/CPK colors whenever dataset, representation, or colorMode changes
  useEffect(() => {
    if (!dataset || !resources) return;
    const count = dataset.atoms.count;
    const pos = dataset.atoms.positions;
    const elems = dataset.atoms.elements;
    const isHet = dataset.atoms.isHet;

    const showAllAtoms =
      representation === 'ball-and-stick' || representation === 'space-filling';
    const showHetOnlyInRibbon = representation === 'ribbon' || representation === 'surface';

    const atomMesh = atomsInstRef.current;
    if (atomMesh) {
      for (let i = 0; i < count; i++) {
        const het = isHet[i] === 1;
        const visible = showAllAtoms || (showHetOnlyInRibbon && het);
        if (!visible) {
          _scale.set(0, 0, 0);
          _pA.set(0, 0, 0);
        } else {
          const elem = elems[i] ?? 'C';
          const vdw = VDW_RADIUS_NM[elem] ?? 0.165;
          let rad = vdw;
          if (representation === 'ball-and-stick') {
            rad = het ? vdw * 0.56 : dataset.id === '8h9e' ? 0.16 : vdw * 0.42;
          } else if (representation === 'space-filling') {
            rad = dataset.id === '8h9e' && !het ? 0.28 : vdw;
          } else {
            // Highlighted ligands inside ribbon / surface mode
            rad = vdw * 0.72;
          }
          _pA.set(pos[i * 3]!, pos[i * 3 + 1]!, pos[i * 3 + 2]!);
          _scale.set(rad, rad, rad);
        }
        _quat.identity();
        _mat4.compose(_pA, _quat, _scale);
        atomMesh.setMatrixAt(i, _mat4);
        getAtomColor(dataset, i, colorMode, resources.chainHexMap, _color);
        atomMesh.setColorAt(i, _color);
      }
      atomMesh.instanceMatrix.needsUpdate = true;
      if (atomMesh.instanceColor) atomMesh.instanceColor.needsUpdate = true;
    }

    // Populate real covalent bond cylinders
    const bondMesh = bondsInstRef.current;
    const bondCount = Math.floor(dataset.bonds.length / 2);
    if (bondMesh && bondCount > 0) {
      const showBonds = representation === 'ball-and-stick' || (representation === 'ribbon' && dataset.id !== '1bna');
      for (let b = 0; b < bondCount; b++) {
        const i0 = dataset.bonds[b * 2]!;
        const i1 = dataset.bonds[b * 2 + 1]!;
        const isHetBond = isHet[i0] === 1 || isHet[i1] === 1;
        if (!showBonds || (representation === 'ribbon' && !isHetBond)) {
          _scale.set(0, 0, 0);
          _mat4.compose(_pA.set(0, 0, 0), _quat.identity(), _scale);
          bondMesh.setMatrixAt(b, _mat4);
          continue;
        }
        _pA.set(pos[i0 * 3]!, pos[i0 * 3 + 1]!, pos[i0 * 3 + 2]!);
        _pB.set(pos[i1 * 3]!, pos[i1 * 3 + 1]!, pos[i1 * 3 + 2]!);
        _mid.addVectors(_pA, _pB).multiplyScalar(0.5);
        _dir.subVectors(_pB, _pA);
        const len = _dir.length();
        if (len > 1e-5) {
          _dir.multiplyScalar(1 / len);
          _quat.setFromUnitVectors(_up, _dir);
          const bondRad = isHetBond ? 0.036 : 0.026;
          _scale.set(bondRad, len, bondRad);
          _mat4.compose(_mid, _quat, _scale);
        } else {
          _scale.set(0, 0, 0);
          _mat4.compose(_mid, _quat.identity(), _scale);
        }
        bondMesh.setMatrixAt(b, _mat4);
        getAtomColor(dataset, i0, colorMode, resources.chainHexMap, _color);
        bondMesh.setColorAt(b, _color);
      }
      bondMesh.instanceMatrix.needsUpdate = true;
      if (bondMesh.instanceColor) bondMesh.instanceColor.needsUpdate = true;
    }

    // Populate translucent molecular solvent-excluded envelope in 'surface' mode
    const surfMesh = surfaceInstRef.current;
    if (surfMesh) {
      const isSurface = representation === 'surface';
      for (let i = 0; i < count; i++) {
        if (!isSurface) {
          _scale.set(0, 0, 0);
          _mat4.compose(_pA.set(0, 0, 0), _quat.identity(), _scale);
        } else {
          const elem = elems[i] ?? 'C';
          const vdw = VDW_RADIUS_NM[elem] ?? 0.17;
          const rad = dataset.id === '8h9e' ? 0.44 : vdw + 0.14; // +1.4 Å water probe radius!
          _pA.set(pos[i * 3]!, pos[i * 3 + 1]!, pos[i * 3 + 2]!);
          _scale.set(rad, rad, rad);
          _mat4.compose(_pA, _quat.identity(), _scale);
        }
        surfMesh.setMatrixAt(i, _mat4);
        getAtomColor(dataset, i, colorMode, resources.chainHexMap, _color);
        surfMesh.setColorAt(i, _color);
      }
      surfMesh.instanceMatrix.needsUpdate = true;
      if (surfMesh.instanceColor) surfMesh.instanceColor.needsUpdate = true;
    }
  }, [dataset, resources, representation, colorMode]);

  // Signal after instance population, never on JSON receipt alone.
  useEffect(() => {
    if (!dataset) return;
    onCommit(dataset.id);
    return () => onCommit(null);
  }, [dataset, onCommit]);

  // Subtle calm dark-field museum rotation when viewing DNA or ATP synthase (paused under reducedMotion)
  useFrame((_, delta) => {
    if (!isActive || !rootGroupRef.current) return;
    if (!reducedMotion && useObservatoryStore.getState().experienceView === 'explorer') {
      rootGroupRef.current.rotation.y += Math.min(delta, 0.05) * 0.055;
    }
  });

  if (!isActive || !dataset || !resources) return null;

  const handleAtomPick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    const idx = e.instanceId;
    if (idx === undefined || idx < 0 || idx >= dataset.atoms.count) return;
    const ch = dataset.atoms.chains[idx] ?? 'A';
    const chainRec = resources.chainById.get(ch);
    const resName = dataset.atoms.resNames[idx] ?? '';
    const resSeq = dataset.atoms.resSeqs[idx] ?? 0;
    const atomName = dataset.atoms.atomNames[idx] ?? '';
    const element = dataset.atoms.elements[idx] ?? 'C';
    const isHet = dataset.atoms.isHet[idx] === 1;
    const posNm: [number, number, number] = [
      dataset.atoms.positions[idx * 3]!,
      dataset.atoms.positions[idx * 3 + 1]!,
      dataset.atoms.positions[idx * 3 + 2]!,
    ];

    const matchingBp = dataset.basePairs.find(
      (bp) =>
        (ch === 'A' && bp.chainA.resSeq === resSeq) ||
        (ch === 'B' && bp.chainB.resSeq === resSeq),
    );

    setSelectedAtom({
      moleculeId: dataset.id,
      atomIndex: idx,
      atomName,
      element,
      resName,
      resSeq,
      chain: ch,
      chainLabel: chainRec?.label ?? `Chain ${ch}`,
      isHet,
      positionNm: posNm,
      basePairIndex: matchingBp?.pairIndex,
      basePairType: matchingBp?.pairType,
    });

    const targetStructureId =
      chainRec?.structureId ??
      (dataset.id === '1bna'
        ? 'PDB_1BNA_COMPLEX'
        : dataset.id === '8h9e'
          ? 'PDB_8H9E_COMPLEX'
          : 'PDB_2DN1_COMPLEX');

    useSelectionStore
      .getState()
      .selectStructure(
        targetStructureId,
        `${resName} ${resSeq} · ${atomName} (${element}) in ${dataset.pdbId}`,
      );
    const ui = useObservatoryStore.getState();
    if (ui.viewportWidth < 1024) {
      ui.setMobileSheet('inspector', 'half');
    } else if (!ui.focusMode) {
      ui.setRightInspectorOpen(true);
    }
  };

  const handleChainClick = (
    e: ThreeEvent<MouseEvent>,
    chainId: string,
    structureId: string,
    label: string,
  ) => {
    e.stopPropagation();
    const nodes = dataset.backbones[chainId];
    if (nodes && nodes.length > 0) {
      const midNode = nodes[Math.floor(nodes.length / 2)]!;
      setSelectedAtom({
        moleculeId: dataset.id,
        atomIndex: midNode.atomIndex,
        atomName: dataset.id === '1bna' ? "C4'" : 'CA',
        element: 'C',
        resName: midNode.resName,
        resSeq: midNode.resSeq,
        chain: chainId,
        chainLabel: label,
        isHet: false,
        positionNm: [...midNode.pos],
      });
    }
    useSelectionStore.getState().selectStructure(structureId, label);
    const ui = useObservatoryStore.getState();
    if (ui.viewportWidth < 1024) {
      ui.setMobileSheet('inspector', 'half');
    } else if (!ui.focusMode) {
      ui.setRightInspectorOpen(true);
    }
  };

  const showRibbons =
    representation === 'ribbon' ||
    (dataset.id === '1bna' && dnaHighlightBackbone && representation === 'ball-and-stick');
  const bondCount = Math.floor(dataset.bonds.length / 2);

  ribbonMeshRefs.current = [];

  return (
    <group ref={rootGroupRef} name={`molecular-stage-${dataset.id}`}>
      {/* Experimental Backbone Ribbons (Cα for proteins, C4' sugar-phosphate strands for 1BNA B-DNA) */}
      {showRibbons &&
        resources.ribbonEntries.map((entry, i) => {
          const isChainSelected = selectedStructureId === entry.structureId;
          const isChainHovered = hoveredStructureId === entry.structureId;
          return (
            <mesh
              key={entry.chainId}
              ref={(el) => {
                if (el) ribbonMeshRefs.current[i] = el;
              }}
              geometry={entry.geometry}
              userData={{
                structureId: entry.structureId,
                pickable: true,
                bundleId: `molecular-${dataset.id}`,
              }}
              onClick={(e) => handleChainClick(e, entry.chainId, entry.structureId, entry.label)}
              onPointerOver={(e) => {
                e.stopPropagation();
                gl.domElement.style.cursor = 'pointer';
                useSelectionStore.getState().setHoveredStructure(entry.structureId);
              }}
              onPointerOut={() => {
                gl.domElement.style.cursor = 'grab';
                useSelectionStore.getState().setHoveredStructure(null);
              }}
            >
              <meshPhysicalMaterial
                color={
                  colorMode === 'element'
                    ? dataset.id === '1bna'
                      ? 0xf59e38
                      : 0x9aa4b2
                    : entry.colorHex
                }
                roughness={0.43}
                metalness={0.02}
                clearcoat={0.28}
                clearcoatRoughness={0.3}
                emissive={isChainSelected ? 0x2dd4bf : entry.colorHex}
                emissiveIntensity={isChainSelected ? 0.35 : isChainHovered ? 0.24 : 0}
                transparent={representation === 'ball-and-stick'}
                opacity={representation === 'ball-and-stick' ? 0.42 : 1.0}
              />
            </mesh>
          );
        })}

      {/* Watson-Crick Base-Pair Rungs for Experimental B-DNA (PDB: 1BNA) */}
      {dataset.id === '1bna' &&
        (representation === 'ribbon' || representation === 'ball-and-stick') &&
        resources.basePairRungs.map((bp) => {
          const isSelectedBp = dnaSelectedBasePair === bp.pairIndex;
          return (
            <mesh
              key={bp.pairIndex}
              geometry={resources.rungGeo}
              position={bp.midpoint}
              quaternion={bp.quaternion}
              scale={[isSelectedBp ? 1.85 : 1.0, bp.length * 0.92, isSelectedBp ? 1.85 : 1.0]}
              onClick={(e) => {
                e.stopPropagation();
                useMicroStore.getState().setDnaSelectedBasePair(bp.pairIndex);
                setSelectedAtom({
                  moleculeId: '1bna',
                  atomIndex: bp.anchorAtomA,
                  atomName: 'Base Pair',
                  element: 'N',
                  resName: `${bp.resA}/${bp.resB}`,
                  resSeq: bp.seqA,
                  chain: 'A↔B',
                  chainLabel: `Base Pair #${bp.pairIndex} (${bp.pairType}, ${bp.hBonds} H-bonds)`,
                  isHet: false,
                  positionNm: [bp.midpoint.x, bp.midpoint.y, bp.midpoint.z],
                  basePairIndex: bp.pairIndex,
                  basePairType: bp.pairType,
                });
                useSelectionStore
                  .getState()
                  .selectStructure(
                    'PDB_1BNA_COMPLEX',
                    `B-DNA Base Pair ${bp.pairIndex}: ${bp.pairType} (${bp.hBonds} hydrogen bonds)`,
                  );
              }}
            >
              <meshPhysicalMaterial
                color={isSelectedBp ? 0x5eead4 : bp.colorHex}
                roughness={0.28}
                metalness={0.1}
                emissive={isSelectedBp ? 0x5eead4 : bp.colorHex}
                emissiveIntensity={isSelectedBp ? 0.55 : 0.14}
              />
            </mesh>
          );
        })}

      {/* GPU-Instanced Experimental Atoms (1 Draw Call for all heavy atoms / ligands) */}
      <instancedMesh
        ref={atomsInstRef}
        args={[resources.atomGeo, resources.atomMat, dataset.atoms.count]}
        frustumCulled={false}
        onClick={handleAtomPick}
        onPointerOver={(e) => {
          e.stopPropagation();
          if (e.instanceId === undefined) return;
          gl.domElement.style.cursor = 'pointer';
          const idx = e.instanceId;
          const resName = dataset.atoms.resNames[idx] ?? '';
          const resSeq = dataset.atoms.resSeqs[idx] ?? 0;
          const atomName = dataset.atoms.atomNames[idx] ?? '';
          const elem = dataset.atoms.elements[idx] ?? '';
          const ch = dataset.atoms.chains[idx] ?? '';
          useMicroStore
            .getState()
            .setHoveredAtomLabel(`${dataset.pdbId} · Chain ${ch} · ${resName}${resSeq} · ${atomName} (${elem})`);
        }}
        onPointerOut={() => {
          gl.domElement.style.cursor = 'grab';
          useMicroStore.getState().setHoveredAtomLabel(null);
        }}
      />

      {/* GPU-Instanced Real Covalent Bonds (1 Draw Call) */}
      {bondCount > 0 && (
        <instancedMesh
          ref={bondsInstRef}
          args={[resources.bondGeo, resources.bondMat, bondCount]}
          frustumCulled={false}
        />
      )}

      {/* GPU-Instanced Solvent-Excluded Molecular Surface Envelope (1 Draw Call when 'surface' active) */}
      <instancedMesh
        ref={surfaceInstRef}
        args={[resources.atomGeo, resources.surfaceMat, dataset.atoms.count]}
        frustumCulled={false}
        renderOrder={2}
      />

      {/* Crisp Wireframe Halo around the Currently Selected Experimental Atom / Nucleotide */}
      {selectedAtom && selectedAtom.moleculeId === dataset.id && (
        <mesh
          geometry={resources.selectedHaloGeo}
          material={resources.selectedHaloMat}
          position={selectedAtom.positionNm}
          renderOrder={5}
        />
      )}
    </group>
  );
}
