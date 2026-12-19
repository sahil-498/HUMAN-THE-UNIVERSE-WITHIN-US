import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import {
  createEvansFungErythrocyteGeometry,
  createNeutrophilGeometry,
  createPlateletGeometry,
} from '../../../engine/microscopic/microGeometry';
import { useLayerStore } from '../../../store/useLayerStore';
import { useMicroStore } from '../../../store/useMicroStore';
import { useNarrativeStore } from '../../../store/useNarrativeStore';
import { useObservatoryStore } from '../../../store/useObservatoryStore';
import { useSelectionStore } from '../../../store/useSelectionStore';

const RBC_COUNT = 34;
const NEUTROPHIL_COUNT = 4;
const PLATELET_COUNT = 16;
const LUMEN_HALF_LEN = 24; // 48 µm vessel segment
const LUMEN_RADIUS = 11.4; // ~22.8 µm arteriole inner lumen

// Pre-allocated scratch buffers (ZERO heap allocations inside useFrame)
const _pos = new THREE.Vector3();
const _euler = new THREE.Euler();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();

interface BloodCellSeed {
  z: number;
  radialDist: number;
  radialAngle: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  tumbleX: number;
  tumbleY: number;
  speedFactor: number;
  scaleJitter: number;
}

function selectMicroStructure(structureId: string, label: string): void {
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
 * P0 — Microscopic Bloodstream Environment (`1 unit = 1 µm`):
 * Real-time cutaway interior of a ~23 µm arterial microvessel carrying:
 * - 34 GPU-instanced Evans-Fung (1972) biconcave erythrocytes (7.82 µm)
 * - 4 GPU-instanced circulating neutrophils (~12 µm)
 * - 16 GPU-instanced discoid platelets (~2.5 µm)
 * - Endothelial vessel wall & translucent plasma optical depth cue
 *
 * Explicitly educational parabolic laminar flow visualization (NOT CFD).
 * Total draw calls: 5 (3 InstancedMesh + 1 cutaway wall + 1 subtle plasma cue).
 */
export function BloodstreamScene() {
  const { gl } = useThree();
  const rbcRef = useRef<THREE.InstancedMesh>(null);
  const wbcRef = useRef<THREE.InstancedMesh>(null);
  const pltRef = useRef<THREE.InstancedMesh>(null);

  const selectedId = useSelectionStore((s) => s.selectedStructureId);
  const hoveredId = useSelectionStore((s) => s.hoveredStructureId);

  const resources = useMemo(() => {
    // 1. Evans-Fung biconcave erythrocyte (7.82 µm diameter)
    const rbcGeo = createEvansFungErythrocyteGeometry(3.91, 32, 20, false);
    const rbcMat = new THREE.MeshPhysicalMaterial({
      color: 0xb8222e,
      roughness: 0.4,
      metalness: 0.02,
      clearcoat: 0.42,
      clearcoatRoughness: 0.28,
      sheen: 0.35,
      sheenRoughness: 0.55,
      sheenColor: new THREE.Color(0xf26470),
      emissive: new THREE.Color(0x2a060a),
      emissiveIntensity: 0.38,
    });

    // 2. Smooth microvilli neutrophil (~11 µm diameter, radius 4.3 µm for uncluttered laminar spacing)
    const wbcGeo = createNeutrophilGeometry(4.3);
    const wbcMat = new THREE.MeshPhysicalMaterial({
      color: 0xd9dee8,
      roughness: 0.44,
      metalness: 0.02,
      clearcoat: 0.45,
      clearcoatRoughness: 0.24,
      sheen: 0.5,
      sheenColor: new THREE.Color(0xb8d8f5),
      emissive: new THREE.Color(0x141b26),
      emissiveIntensity: 0.22,
    });

    // 3. Discoid unactivated platelet (~2.5 µm diameter)
    const pltGeo = createPlateletGeometry(1.25);
    const pltMat = new THREE.MeshPhysicalMaterial({
      color: 0xd9a86c,
      roughness: 0.38,
      metalness: 0.04,
      clearcoat: 0.4,
      clearcoatRoughness: 0.22,
      emissive: new THREE.Color(0x241608),
      emissiveIntensity: 0.28,
    });

    // 4. Cutaway arteriole endothelial lumen wall:
    // After rotateX(+pi/2): x'=r*sin(theta), y'=-r*cos(theta).
    // With group rotation Y=-0.62, viewer looks from local (+X, +Y, +Z) => theta ~ 109 deg.
    // Span solid back/floor cradle across [1.18*pi, 2.22*pi] (212 deg..400 deg),
    // keeping the entire front-upper 172 deg window 100% open toward the camera.
    const wallGeo = new THREE.CylinderGeometry(
      LUMEN_RADIUS,
      LUMEN_RADIUS,
      LUMEN_HALF_LEN * 2,
      44,
      16,
      true,
      Math.PI * 1.18,
      Math.PI * 1.04,
    );
    wallGeo.rotateX(Math.PI * 0.5);
    // Subtle organic endothelial cell relief along the lumen wall
    const wPos = wallGeo.attributes.position as THREE.BufferAttribute;
    const tmp = new THREE.Vector3();
    for (let i = 0; i < wPos.count; i++) {
      tmp.fromBufferAttribute(wPos, i);
      const ang = Math.atan2(tmp.y, tmp.x);
      const wave = Math.sin(ang * 9.0 + tmp.z * 0.25) * 0.24 + Math.cos(tmp.z * 0.42) * 0.16;
      const lenXY = Math.hypot(tmp.x, tmp.y);
      if (lenXY > 1e-4) {
        const s = (lenXY + wave) / lenXY;
        wPos.setXYZ(i, tmp.x * s, tmp.y * s, tmp.z);
      }
    }
    wallGeo.computeVertexNormals();

    const wallMat = new THREE.MeshPhysicalMaterial({
      color: 0x5c1824,
      roughness: 0.46,
      metalness: 0.02,
      clearcoat: 0.55,
      clearcoatRoughness: 0.24,
      side: THREE.DoubleSide,
      emissive: new THREE.Color(0x1f060c),
      emissiveIntensity: 0.36,
    });

    // 5. Subtle outer tunica depth rim + plasma optical guide aligned to open cradle
    const plasmaGeo = new THREE.CylinderGeometry(
      LUMEN_RADIUS * 0.96,
      LUMEN_RADIUS * 0.96,
      LUMEN_HALF_LEN * 1.94,
      32,
      1,
      true,
      Math.PI * 1.2,
      Math.PI * 1.0,
    );
    plasmaGeo.rotateX(Math.PI * 0.5);
    const plasmaMat = new THREE.MeshBasicMaterial({
      color: 0x7c1d2c,
      transparent: true,
      opacity: 0.11,
      side: THREE.BackSide,
      depthWrite: false,
    });

    // Deterministic non-overlapping organic cell seeds (kept within safe radial clearance)
    const rbcSeeds: BloodCellSeed[] = [];
    for (let i = 0; i < RBC_COUNT; i++) {
      const z = -LUMEN_HALF_LEN + ((i + 0.5) / RBC_COUNT) * (LUMEN_HALF_LEN * 2);
      const radialNorm = Math.sqrt(((i * 19 + 5) % 29) / 29);
      const radialDist = 0.8 + radialNorm * (LUMEN_RADIUS - 5.2);
      const radialAngle = i * 2.39996;
      // Parabolic Poiseuille-inspired velocity profile (faster near centerline, slower near endothelium)
      const normR = radialDist / LUMEN_RADIUS;
      const parabolic = Math.max(0.35, 1.0 - 0.65 * normR * normR);
      rbcSeeds.push({
        z,
        radialDist,
        radialAngle,
        rotX: (i * 0.91) % (Math.PI * 2),
        rotY: (i * 1.37) % (Math.PI * 2),
        rotZ: (i * 0.63) % (Math.PI * 2),
        tumbleX: 0.28 + ((i % 5) * 0.08),
        tumbleY: 0.22 + ((i % 7) * 0.06),
        speedFactor: 4.8 * parabolic,
        scaleJitter: 0.94 + ((i % 5) / 5) * 0.12,
      });
    }

    const wbcSeeds: BloodCellSeed[] = [
      { z: -15.0, radialDist: 5.2, radialAngle: 0.55, rotX: 0.2, rotY: 0.5, rotZ: 0.1, tumbleX: 0.12, tumbleY: 0.16, speedFactor: 2.3, scaleJitter: 0.98 },
      { z: -2.5, radialDist: 5.6, radialAngle: 3.15, rotX: 1.1, rotY: 0.2, rotZ: 0.4, tumbleX: 0.14, tumbleY: 0.12, speedFactor: 2.1, scaleJitter: 0.94 },
      { z: 11.0, radialDist: 5.2, radialAngle: 4.9, rotX: 0.6, rotY: 1.4, rotZ: 0.2, tumbleX: 0.11, tumbleY: 0.15, speedFactor: 2.4, scaleJitter: 1.0 },
      { z: 20.5, radialDist: 5.0, radialAngle: 1.85, rotX: 0.9, rotY: 0.8, rotZ: 0.7, tumbleX: 0.13, tumbleY: 0.13, speedFactor: 2.2, scaleJitter: 0.96 },
    ];

    const pltSeeds: BloodCellSeed[] = [];
    for (let i = 0; i < PLATELET_COUNT; i++) {
      const z = -LUMEN_HALF_LEN + ((i + 0.3) / PLATELET_COUNT) * (LUMEN_HALF_LEN * 2);
      // Platelets naturally marginate slightly closer to the endothelial wall
      const radialDist = 4.6 + ((i * 7) % 11) / 11 * (LUMEN_RADIUS - 6.6);
      pltSeeds.push({
        z,
        radialDist,
        radialAngle: i * 2.39996 + 1.1,
        rotX: (i * 1.1) % 6.28,
        rotY: (i * 0.7) % 6.28,
        rotZ: (i * 0.4) % 6.28,
        tumbleX: 0.52,
        tumbleY: 0.44,
        speedFactor: 3.4 + ((i % 4) * 0.35),
        scaleJitter: 0.9 + ((i % 4) / 4) * 0.24,
      });
    }

    return {
      rbcGeo,
      rbcMat,
      wbcGeo,
      wbcMat,
      pltGeo,
      pltMat,
      wallGeo,
      wallMat,
      plasmaGeo,
      plasmaMat,
      rbcSeeds,
      wbcSeeds,
      pltSeeds,
    };
  }, []);

  // Deterministic GPU cleanup on unmount
  useEffect(() => {
    return () => {
      resources.rbcGeo.dispose();
      resources.rbcMat.dispose();
      resources.wbcGeo.dispose();
      resources.wbcMat.dispose();
      resources.pltGeo.dispose();
      resources.pltMat.dispose();
      resources.wallGeo.dispose();
      resources.wallMat.dispose();
      resources.plasmaGeo.dispose();
      resources.plasmaMat.dispose();
    };
  }, [resources]);

  // Subtle selection / hover feedback on each blood component material
  useEffect(() => {
    resources.rbcMat.emissive.setHex(
      selectedId === 'CL_0000232' ? 0x2dd4bf : hoveredId === 'CL_0000232' ? 0x7c2d3a : 0x2a060a,
    );
    resources.rbcMat.emissiveIntensity = selectedId === 'CL_0000232' ? 0.5 : 0.38;

    resources.wbcMat.emissive.setHex(
      selectedId === 'CL_0000775' ? 0x2dd4bf : hoveredId === 'CL_0000775' ? 0x3b6088 : 0x141b26,
    );
    resources.wbcMat.emissiveIntensity = selectedId === 'CL_0000775' ? 0.45 : 0.22;

    resources.pltMat.emissive.setHex(
      selectedId === 'CL_0000233' ? 0x2dd4bf : hoveredId === 'CL_0000233' ? 0x6b4a1e : 0x241608,
    );
    resources.pltMat.emissiveIntensity = selectedId === 'CL_0000233' ? 0.5 : 0.28;

    resources.wallMat.emissive.setHex(
      selectedId === 'MICRO_VESSEL_ENDOTHELIUM' ? 0x2a4e58 : 0x1f060c,
    );
  }, [selectedId, hoveredId, resources]);

  // Subtle per-instance erythrocyte crimson tonal richness
  useEffect(() => {
    const mesh = rbcRef.current;
    if (!mesh) return;
    const c = new THREE.Color();
    for (let i = 0; i < RBC_COUNT; i++) {
      // Oxygenated arterial crimson variation
      const hueShift = ((i % 7) - 3) * 0.004;
      const lumShift = ((i % 5) - 2) * 0.022;
      c.setHSL(0.985 + hueShift, 0.72, 0.41 + lumShift);
      mesh.setColorAt(i, c);
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [resources]);

  // Zero-allocation laminar flow animation loop
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const reduced = useLayerStore.getState().reducedMotion;
    const micro = useMicroStore.getState();
    const step = !reduced && micro.bloodstreamPlaying ? dt * micro.bloodstreamSpeed : 0;

    const updatePool = (mesh: THREE.InstancedMesh | null, seeds: BloodCellSeed[]) => {
      if (!mesh) return;
      for (let i = 0; i < seeds.length; i++) {
        const s = seeds[i]!;
        if (step > 0) {
          s.z += step * s.speedFactor;
          if (s.z > LUMEN_HALF_LEN) {
            s.z -= LUMEN_HALF_LEN * 2;
          }
          s.rotX += step * s.tumbleX;
          s.rotY += step * s.tumbleY;
        }
        const x = Math.cos(s.radialAngle) * s.radialDist;
        const y = Math.sin(s.radialAngle) * s.radialDist;
        // Gentle smooth scale-in/out at upstream/downstream portal edges so cells never pop
        const edgeDist = LUMEN_HALF_LEN - Math.abs(s.z);
        const fade = edgeDist < 3.5 ? Math.max(0.01, edgeDist / 3.5) : 1.0;
        const sc = s.scaleJitter * fade;

        _pos.set(x, y, s.z);
        _euler.set(s.rotX, s.rotY, s.rotZ);
        _quat.setFromEuler(_euler);
        _scale.set(sc, sc, sc);
        _mat4.compose(_pos, _quat, _scale);
        mesh.setMatrixAt(i, _mat4);
      }
      mesh.instanceMatrix.needsUpdate = true;
    };

    updatePool(rbcRef.current, resources.rbcSeeds);
    updatePool(wbcRef.current, resources.wbcSeeds);
    updatePool(pltRef.current, resources.pltSeeds);
  });

  const makeHoverHandlers = (id: string) => ({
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
    <group name="micro-scene-bloodstream" rotation={[0.14, -0.62, 0.08]}>
      {/* Cutaway Arteriole Endothelial Lumen Wall */}
      <mesh
        geometry={resources.wallGeo}
        material={resources.wallMat}
        onClick={(e) => {
          e.stopPropagation();
          selectMicroStructure('MICRO_VESSEL_ENDOTHELIUM', 'Arteriole Endothelial Wall');
        }}
        {...makeHoverHandlers('MICRO_VESSEL_ENDOTHELIUM')}
      />

      {/* Translucent Plasma Depth Cue */}
      <mesh geometry={resources.plasmaGeo} material={resources.plasmaMat} />

      {/* 34 GPU-Instanced Biconcave Erythrocytes (7.82 µm) */}
      <instancedMesh
        ref={rbcRef}
        args={[resources.rbcGeo, resources.rbcMat, RBC_COUNT]}
        frustumCulled={false}
        onClick={(e) => {
          e.stopPropagation();
          selectMicroStructure('CL_0000232', 'Erythrocyte (Mature Red Blood Cell)');
        }}
        {...makeHoverHandlers('CL_0000232')}
      />

      {/* 4 GPU-Instanced Neutrophils (~12 µm) */}
      <instancedMesh
        ref={wbcRef}
        args={[resources.wbcGeo, resources.wbcMat, NEUTROPHIL_COUNT]}
        frustumCulled={false}
        onClick={(e) => {
          e.stopPropagation();
          selectMicroStructure('CL_0000775', 'Neutrophil (Circulating Leukocyte)');
        }}
        {...makeHoverHandlers('CL_0000775')}
      />

      {/* 16 GPU-Instanced Discoid Platelets (~2.5 µm) */}
      <instancedMesh
        ref={pltRef}
        args={[resources.pltGeo, resources.pltMat, PLATELET_COUNT]}
        frustumCulled={false}
        onClick={(e) => {
          e.stopPropagation();
          selectMicroStructure('CL_0000233', 'Platelet (Thrombocyte)');
        }}
        {...makeHoverHandlers('CL_0000233')}
      />
    </group>
  );
}
