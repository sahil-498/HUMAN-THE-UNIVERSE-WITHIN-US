import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { computeSectionPlaneTransform } from '../../engine/clipping';
import { auditGeometryManifold } from '../../engine/manifoldAudit';
import {
  activeWorldSectionPlane,
  collectActivePickableMeshes,
} from '../../engine/pickableRegistry';
import { useAtlasDataStore } from '../../store/useAtlasDataStore';
import { useLayerStore } from '../../store/useLayerStore';
import { useSelectionStore } from '../../store/useSelectionStore';

const _capPos = new THREE.Vector3();
const _capQuat = new THREE.Quaternion();
const _activeMeshes: THREE.Mesh[] = [];
const _seenStencilMeshes = new Set<THREE.Mesh>();

/**
 * Two-Pass WebGL Stencil-Buffer Solid Cross-Section Capper + Optical Section Frame:
 * - Writes stencil increments/decrements strictly for verified watertight closed 2-manifold
 *   meshes (`mesh.userData.isWatertight === true`) so open-ostia / decimated non-watertight
 *   meshes never leak full-screen stencil artifacts.
 * - Shades the coplanar cap quad with a subtle procedural world-space triplanar cut surface
 *   (clearly an illustrative solid cross-section cap, never fabricated histological layers).
 * - Renders an ultra-fine 1px architectural hairline frame around the active cut plane.
 */
export function StencilCapGroup() {
  const stencilRootRef = useRef<THREE.Group>(null);
  const capMeshRef = useRef<THREE.Mesh>(null);
  const frameMeshRef = useRef<THREE.LineLoop>(null);
  const stencilPoolRef = useRef<
    Map<
      THREE.Mesh,
      {
        back: THREE.Mesh;
        front: THREE.Mesh;
      }
    >
  >(new Map());

  const clipping = useLayerStore((s) => s.clipping);
  const activeMode = useLayerStore((s) => s.activeMode);
  const activeDeepOrganBundleId = useLayerStore((s) => s.activeDeepOrganBundleId);
  const manifest = useAtlasDataStore((s) => s.manifest);

  // Shared stencil-write back/front materials + lit triplanar cap ShaderMaterial
  const materials = useMemo(() => {
    const backStencil = new THREE.MeshBasicMaterial({
      depthWrite: false,
      depthTest: false,
      colorWrite: false,
      stencilWrite: true,
      stencilFunc: THREE.AlwaysStencilFunc,
      side: THREE.BackSide,
      stencilFail: THREE.IncrementWrapStencilOp,
      stencilZFail: THREE.IncrementWrapStencilOp,
      stencilZPass: THREE.IncrementWrapStencilOp,
      clippingPlanes: [activeWorldSectionPlane],
    });

    const frontStencil = new THREE.MeshBasicMaterial({
      depthWrite: false,
      depthTest: false,
      colorWrite: false,
      stencilWrite: true,
      stencilFunc: THREE.AlwaysStencilFunc,
      side: THREE.FrontSide,
      stencilFail: THREE.DecrementWrapStencilOp,
      stencilZFail: THREE.DecrementWrapStencilOp,
      stencilZPass: THREE.DecrementWrapStencilOp,
      clippingPlanes: [activeWorldSectionPlane],
    });

    const capShader = new THREE.ShaderMaterial({
      uniforms: {
        uBaseColor: { value: new THREE.Color(0x7c2d30) },
        uLightDir: { value: new THREE.Vector3(2.2, 3.0, 2.5).normalize() },
        uPlaneNormal: { value: new THREE.Vector3(0, 0, -1) },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uBaseColor;
        uniform vec3 uLightDir;
        uniform vec3 uPlaneNormal;
        varying vec3 vWorldPos;

        float capHash(vec3 p) {
          p = fract(p * 0.3183099 + vec3(0.11, 0.17, 0.23));
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }

        float capNoise(vec3 x) {
          vec3 i = floor(x);
          vec3 f = fract(x);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(mix(capHash(i + vec3(0,0,0)), capHash(i + vec3(1,0,0)), f.x),
                mix(capHash(i + vec3(0,1,0)), capHash(i + vec3(1,1,0)), f.x), f.y),
            mix(mix(capHash(i + vec3(0,0,1)), capHash(i + vec3(1,0,1)), f.x),
                mix(capHash(i + vec3(0,1,1)), capHash(i + vec3(1,1,1)), f.x), f.y),
            f.z
          );
        }

        void main() {
          // Subtle illustrative parenchymal solid cross-section grain (world-space, seamless)
          float n1 = capNoise(vWorldPos * 85.0);
          float n2 = capNoise(vWorldPos * 210.0 + vec3(3.1, 7.4, 1.9));
          float n3 = capNoise(vec3(vWorldPos.x * 160.0, vWorldPos.y * 45.0, vWorldPos.z * 160.0));
          float grain = (n1 * 0.48 + n2 * 0.24 + n3 * 0.28 - 0.5) * 0.24;

          vec3 N = normalize(uPlaneNormal);
          float ndl = clamp(dot(N, normalize(uLightDir)) * 0.5 + 0.5, 0.28, 1.0);
          vec3 warmInner = uBaseColor * vec3(1.06, 0.88, 0.86);
          vec3 col = mix(uBaseColor, warmInner, clamp(n1, 0.0, 1.0)) * (0.68 + 0.44 * ndl) * (1.0 + grain);
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
      side: THREE.DoubleSide,
      stencilWrite: true,
      stencilRef: 0,
      stencilFunc: THREE.NotEqualStencilFunc,
      stencilFail: THREE.ZeroStencilOp,
      stencilZFail: THREE.ZeroStencilOp,
      stencilZPass: THREE.ZeroStencilOp,
    });

    const frameMaterial = new THREE.LineBasicMaterial({
      color: 0x5eead4,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    });

    const capGeometry = new THREE.PlaneGeometry(1, 1);
    const frameGeometry = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-0.5, -0.5, 0),
      new THREE.Vector3(0.5, -0.5, 0),
      new THREE.Vector3(0.5, 0.5, 0),
      new THREE.Vector3(-0.5, 0.5, 0),
    ]);

    return {
      backStencil,
      frontStencil,
      capShader,
      frameMaterial,
      capGeometry,
      frameGeometry,
    };
  }, []);

  // Deterministic GPU cleanup on unmount
  useEffect(() => {
    const pool = stencilPoolRef.current;
    return () => {
      materials.backStencil.dispose();
      materials.frontStencil.dispose();
      materials.capShader.dispose();
      materials.frameMaterial.dispose();
      materials.capGeometry.dispose();
      materials.frameGeometry.dispose();
      pool.clear();
    };
  }, [materials]);

  // Compute active bounds & dominant cap color
  const activeBounds = useMemo(() => {
    if (!manifest) {
      return {
        min: [-0.35, 0, -0.22] as [number, number, number],
        max: [0.35, 1.75, 0.22] as [number, number, number],
        capColorHex: 0x7c2d30,
      };
    }
    const matching = manifest.bundles.filter((b) =>
      activeMode === 'deep-organ'
        ? b.bundleId === activeDeepOrganBundleId
        : b.mode === activeMode,
    );
    if (matching.length === 0) {
      return {
        min: [-0.35, 0, -0.22] as [number, number, number],
        max: [0.35, 1.75, 0.22] as [number, number, number],
        capColorHex: 0x7c2d30,
      };
    }
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    for (const b of matching) {
      minX = Math.min(minX, b.boundsMin[0]);
      minY = Math.min(minY, b.boundsMin[1]);
      minZ = Math.min(minZ, b.boundsMin[2]);
      maxX = Math.max(maxX, b.boundsMax[0]);
      maxY = Math.max(maxY, b.boundsMax[1]);
      maxZ = Math.max(maxZ, b.boundsMax[2]);
    }
    const primarySys = matching[0]?.system;
    const capColorHex =
      primarySys === 'skeletal'
        ? 0xc8b594
        : primarySys === 'nervous'
          ? 0xc9b89c
          : primarySys === 'molecular'
            ? 0x6f5ea8
            : 0x5c191f;
    return {
      min: [minX, minY, minZ] as [number, number, number],
      max: [maxX, maxY, maxZ] as [number, number, number],
      capColorHex,
    };
  }, [manifest, activeMode, activeDeepOrganBundleId]);

  useFrame(() => {
    const root = stencilRootRef.current;
    const capMesh = capMeshRef.current;
    const frameMesh = frameMeshRef.current;
    if (!root || !capMesh || !frameMesh) return;

    const clipCfg = useLayerStore.getState().clipping;
    if (!clipCfg.enabled) {
      root.visible = false;
      capMesh.visible = false;
      frameMesh.visible = false;
      return;
    }

    const scopeSelected = clipCfg.scope === 'selected';
    const selId = useSelectionStore.getState().selectedStructureId;

    collectActivePickableMeshes(_activeMeshes);

    const pool = stencilPoolRef.current;
    _seenStencilMeshes.clear();
    let activeWatertightCount = 0;

    for (let i = 0; i < _activeMeshes.length; i++) {
      const src = _activeMeshes[i]!;
      if (!src.visible && src.userData.batched !== true) continue;
      if (src.userData.isWatertight === undefined && src.geometry) {
        src.userData.isWatertight = auditGeometryManifold(src.geometry).watertight;
      }
      if (src.userData.isWatertight !== true) continue;
      if (scopeSelected && (!selId || src.userData.structureId !== selId)) continue;

      _seenStencilMeshes.add(src);
      activeWatertightCount++;

      let pair = pool.get(src);
      if (!pair) {
        const back = new THREE.Mesh(src.geometry, materials.backStencil);
        back.renderOrder = 1;
        back.frustumCulled = false;
        back.matrixAutoUpdate = false;

        const front = new THREE.Mesh(src.geometry, materials.frontStencil);
        front.renderOrder = 1;
        front.frustumCulled = false;
        front.matrixAutoUpdate = false;

        root.add(back);
        root.add(front);
        pair = { back, front };
        pool.set(src, pair);
      }

      pair.back.visible = true;
      pair.front.visible = true;
      pair.back.matrix.copy(src.matrixWorld);
      pair.back.matrixWorld.copy(src.matrixWorld);
      pair.front.matrix.copy(src.matrixWorld);
      pair.front.matrixWorld.copy(src.matrixWorld);
    }

    // Hide/prune stencil proxies for meshes no longer visible or mounted
    for (const [src, pair] of pool.entries()) {
      if (!_seenStencilMeshes.has(src)) {
        if (!src.parent) {
          root.remove(pair.back);
          root.remove(pair.front);
          pool.delete(src);
        } else {
          pair.back.visible = false;
          pair.front.visible = false;
        }
      }
    }

    const { width, height } = computeSectionPlaneTransform(
      activeWorldSectionPlane,
      activeBounds.min,
      activeBounds.max,
      _capPos,
      _capQuat,
    );

    // Subtle optical section plane boundary frame
    frameMesh.visible = true;
    frameMesh.position.copy(_capPos);
    frameMesh.quaternion.copy(_capQuat);
    frameMesh.scale.set(width, height, 1);

    // Render lit stencil cap only when at least one closed 2-manifold mesh is sliced
    root.visible = activeWatertightCount > 0;
    capMesh.visible = activeWatertightCount > 0;
    if (activeWatertightCount > 0) {
      capMesh.position.copy(_capPos);
      capMesh.quaternion.copy(_capQuat);
      capMesh.scale.set(width, height, 1);
      materials.capShader.uniforms.uBaseColor!.value.setHex(activeBounds.capColorHex);
      materials.capShader.uniforms.uPlaneNormal!.value.copy(activeWorldSectionPlane.normal);
    }
  });

  if (!clipping.enabled) {
    return (
      <group name="stencil-dissection-group">
        <group ref={stencilRootRef} visible={false} />
        <mesh ref={capMeshRef} geometry={materials.capGeometry} material={materials.capShader} renderOrder={2} visible={false} />
        <lineLoop ref={frameMeshRef} geometry={materials.frameGeometry} material={materials.frameMaterial} renderOrder={3} visible={false} />
      </group>
    );
  }

  return (
    <group name="stencil-dissection-group">
      <group ref={stencilRootRef} />
      <mesh
        ref={capMeshRef}
        geometry={materials.capGeometry}
        material={materials.capShader}
        renderOrder={2}
        frustumCulled={false}
      />
      <lineLoop
        ref={frameMeshRef}
        geometry={materials.frameGeometry}
        material={materials.frameMaterial}
        renderOrder={3}
        frustumCulled={false}
      />
    </group>
  );
}
