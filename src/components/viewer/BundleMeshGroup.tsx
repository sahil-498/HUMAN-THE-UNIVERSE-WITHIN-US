import { useFrame } from '@react-three/fiber';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import type { AssetBundleEntry } from '../../data/schema';
import { ensureBvhPatched } from '../../engine/bvhSetup';
import {
  buildBundleBatches,
  disposeBundleBatches,
  updateBatchInstanceExplodedMatrix,
  type BatchableMeshEntry,
  type BundleBatchGroup,
} from '../../engine/meshBatching';
import { physiologyRuntime } from '../../engine/physiology/PhysiologyClock';
import {
  activeWorldSectionPlane,
  registerPickableMeshes,
  unregisterPickableMeshes,
} from '../../engine/pickableRegistry';
import {
  disposeHierarchy,
  getTissueMaterialSet,
  markSharedMaterial,
  resolveTissueType,
  type TissueMaterialVariantSet,
} from '../../engine/tissueMaterials';
import { useAtlasDataStore } from '../../store/useAtlasDataStore';
import { useLayerStore } from '../../store/useLayerStore';
import { useSelectionStore } from '../../store/useSelectionStore';
import { useSimulationStore } from '../../store/useSimulationStore';

ensureBvhPatched();

let sharedGltfLoader: GLTFLoader | null = null;
function getGltfLoader(): GLTFLoader {
  if (!sharedGltfLoader) {
    sharedGltfLoader = new GLTFLoader();
    sharedGltfLoader.setMeshoptDecoder(MeshoptDecoder);
  }
  return sharedGltfLoader;
}

// One speculative studio. A foreground request can claim it even while decoding.
let warmStudio: { url: string; promise: Promise<GLTF> } | undefined;

export function prepareStudio(url?: string) {
  if (warmStudio?.url === url) return;
  if (warmStudio) {
    void warmStudio.promise.then((gltf) => disposeHierarchy(gltf.scene), () => undefined);
  }
  warmStudio = undefined;
  if (!url) return;
  const entry = { url, promise: getGltfLoader().loadAsync(url) };
  warmStudio = entry;
  void entry.promise.catch(() => {
    if (warmStudio === entry) warmStudio = undefined;
  });
}

function loadBundle(url: string, ready: (scene: GLTF) => void, fail: (error: unknown) => void) {
  if (warmStudio?.url === url) {
    const pending = warmStudio.promise;
    warmStudio = undefined;
    void pending.then(ready, () => getGltfLoader().load(url, ready, undefined, fail));
    return;
  }
  getGltfLoader().load(url, ready, undefined, fail);
}

const quantizedTranslucentCache = new Map<string, THREE.MeshLambertMaterial>();

function getQuantizedTranslucentMaterial(
  baseSet: TissueMaterialVariantSet,
  opacity: number,
  clippingPlanes: THREE.Plane[] | null,
): THREE.MeshLambertMaterial {
  const step = Math.max(1, Math.min(19, Math.round(opacity * 20)));
  const qOpacity = step / 20;
  const key = `${baseSet.key}_q${step}`;
  let mat = quantizedTranslucentCache.get(key);
  if (!mat) {
    mat = baseSet.translucent.clone();
    mat.opacity = qOpacity;
    mat.transparent = true;
    mat.depthWrite = false;
    markSharedMaterial(mat);
    quantizedTranslucentCache.set(key, mat);
  }
  mat.clippingPlanes = clippingPlanes;
  return mat;
}

type CardiacKinematicRole =
  | 'none'
  | 'left-ventricle'
  | 'right-ventricle'
  | 'septum'
  | 'left-atrium'
  | 'right-atrium'
  | 'av-valve'
  | 'semilunar-valve'
  | 'papillary';

type RespiratoryKinematicRole =
  | 'none'
  | 'lung-bronchus-hilum'
  | 'lung-upper-segment'
  | 'lung-middle-segment'
  | 'lung-basal-segment';

type MuscularKinematicRole =
  | 'none'
  | 'elbow-forearm'
  | 'elbow-agonist'
  | 'elbow-antagonist';

function classifyCardiacRole(bundleId: string, nameOrId: string): CardiacKinematicRole {
  if (bundleId !== 'hra-heart-male' && bundleId !== 'hra-heart-female') return 'none';
  const k = nameOrId.toLowerCase();
  if (k.includes('left_ventricle')) return 'left-ventricle';
  if (k.includes('right_ventricle')) return 'right-ventricle';
  if (k.includes('septum')) return 'septum';
  if (k.includes('left_cardiac_atrium')) return 'left-atrium';
  if (k.includes('right_cardiac_atrium')) return 'right-atrium';
  if (k.includes('mitral_valve') || k.includes('tricuspid_valve')) return 'av-valve';
  if (k.includes('aortic_valve') || k.includes('pulmonary_valve')) return 'semilunar-valve';
  if (k.includes('papillary')) return 'papillary';
  return 'none';
}

function classifyRespiratoryRole(bundleId: string, nameOrId: string): RespiratoryKinematicRole {
  if (bundleId !== 'hra-lung-male') return 'none';
  const k = nameOrId.toLowerCase();
  if (k.includes('hilum') || k.includes('bronchus') || k.includes('cartilage') || k.includes('trachea')) {
    return 'lung-bronchus-hilum';
  }
  if (k.includes('basal') || k.includes('lower')) return 'lung-basal-segment';
  if (k.includes('lingula') || k.includes('middle') || k.includes('lateral') || k.includes('medial')) {
    return 'lung-middle-segment';
  }
  return 'lung-upper-segment';
}

const ELBOW_FOREARM_IDS = new Set(['FMA23465', 'FMA23468']);
// The brachioradialis spans the moving forearm and needs a separate rig.
const ELBOW_AGONIST_IDS = new Set(['FMA37685', 'FMA37687', 'FMA37669']);
const ELBOW_ANTAGONIST_IDS = new Set(['FMA37696', 'FMA37698', 'FMA37700']);

function classifyMuscularRole(bundleId: string, structureId: string | null): MuscularKinematicRole {
  if (!structureId) return 'none';
  if (bundleId === 'atlas-skeletal' && ELBOW_FOREARM_IDS.has(structureId)) return 'elbow-forearm';
  if (bundleId === 'atlas-muscular') {
    if (ELBOW_AGONIST_IDS.has(structureId)) return 'elbow-agonist';
    if (ELBOW_ANTAGONIST_IDS.has(structureId)) return 'elbow-antagonist';
  }
  return 'none';
}

interface PreparedMeshRecord extends BatchableMeshEntry {
  localCentroid: THREE.Vector3;
  cardiacRole: CardiacKinematicRole;
  respRole: RespiratoryKinematicRole;
  muscularRole: MuscularKinematicRole;
}

const ELBOW_HINGE_WORLD = new THREE.Vector3(0.222, 1.116, -0.022);

// Pre-allocated scratch math objects (ZERO allocations inside useFrame!)
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _deltaQuat = new THREE.Quaternion();
const _pivotOffset = new THREE.Vector3();
const _transformedPivot = new THREE.Vector3();
const _targetScale = new THREE.Vector3();

function resolveMeshStructureId(
  mesh: THREE.Object3D,
  rootScene: THREE.Object3D,
  bundleId: string,
  nodeKeyToStructureId: Map<string, string>,
): string | null {
  let cur: THREE.Object3D | null = mesh;
  while (cur && cur !== rootScene) {
    const rawName = cur.name;
    if (rawName) {
      const exact = nodeKeyToStructureId.get(`${bundleId}::${rawName}`);
      if (exact) return exact;
      const stripped = rawName.replace(/\.\d+$/, '');
      if (stripped !== rawName) {
        const strippedMatch = nodeKeyToStructureId.get(`${bundleId}::${stripped}`);
        if (strippedMatch) return strippedMatch;
      }
    }
    cur = cur.parent;
  }
  return null;
}

export interface BundleMeshGroupProps {
  bundle: AssetBundleEntry;
  visible: boolean;
  display: boolean;
}

export function BundleMeshGroup({ bundle, visible, display }: BundleMeshGroupProps) {
  const groupRef = useRef<THREE.Group>(null);
  const recordsRef = useRef<PreparedMeshRecord[]>([]);
  const batchesRef = useRef<BundleBatchGroup[]>([]);
  const prevExplodedRef = useRef<number>(-1);
  const loadedRootRef = useRef<THREE.Group | null>(null);
  const [hasRequestedLoad, setHasRequestedLoad] = useState(visible);
  const [loadVersion, setLoadVersion] = useState(0);

  const setBundleLoadStatus = useLayerStore((s) => s.setBundleLoadStatus);
  const batchingEnabled = useLayerStore((s) => s.batchingEnabled);
  const bundleOpacity = useLayerStore((s) => s.bundleOpacity[bundle.bundleId] ?? 1);
  const globalOpacity = useLayerStore((s) => s.globalOpacity);
  const xrayMode = useLayerStore((s) => s.xrayMode);
  const explodedFactor = useLayerStore((s) => s.explodedFactor);
  const clippingEnabled = useLayerStore((s) => s.clipping.enabled);
  const clippingScope = useLayerStore((s) => s.clipping.scope);
  const translucentIds = useLayerStore((s) => s.translucentIds);
  const hiddenStructureIds = useLayerStore((s) => s.hiddenStructureIds);

  const hoveredStructureId = useSelectionStore((s) => s.hoveredStructureId);
  const selectedStructureId = useSelectionStore((s) => s.selectedStructureId);
  const isolatedStructureId = useSelectionStore((s) => s.isolatedStructureId);
  const isolationContextMode = useSelectionStore((s) => s.isolationContextMode);

  const isHeartBundle =
    bundle.bundleId === 'hra-heart-male' || bundle.bundleId === 'hra-heart-female';
  const isLungBundle = bundle.bundleId === 'hra-lung-male';
  const isElbowCandidateBundle =
    bundle.bundleId === 'atlas-muscular' || bundle.bundleId === 'atlas-skeletal';

  const showInternalView = useSimulationStore((s) => (isHeartBundle ? s.showInternalView : false));
  const showValvesOnly = useSimulationStore((s) => (isHeartBundle ? s.showValvesOnly : false));
  const showRespInternal = useSimulationStore((s) => (isLungBundle ? s.showRespInternal : false));
  const muscularLiveActive = useSimulationStore(
    (s) => isElbowCandidateBundle && s.liveStudioActive && s.activeModuleId === 'muscular',
  );

  useEffect(() => {
    if (visible && !hasRequestedLoad) {
      setHasRequestedLoad(true);
    }
  }, [visible, hasRequestedLoad]);

  // Progressive lazy GLB download + BVH acceleration tree build + manifold audit + deterministic disposal
  useEffect(() => {
    if (!hasRequestedLoad) return;

    let cancelled = false;
    setBundleLoadStatus(bundle.bundleId, 'loading');

    loadBundle(
      bundle.url,
      (gltf) => {
        if (cancelled) {
          disposeHierarchy(gltf.scene);
          return;
        }

        const nodeMap = useAtlasDataStore.getState().nodeKeyToStructureId;
        const bundleCenter = new THREE.Vector3(
          (bundle.boundsMin[0] + bundle.boundsMax[0]) * 0.5,
          (bundle.boundsMin[1] + bundle.boundsMax[1]) * 0.5,
          (bundle.boundsMin[2] + bundle.boundsMax[2]) * 0.5,
        );
        const bundleSpan = Math.max(
          0.05,
          Math.hypot(
            bundle.boundsMax[0] - bundle.boundsMin[0],
            bundle.boundsMax[1] - bundle.boundsMin[1],
            bundle.boundsMax[2] - bundle.boundsMin[2],
          ),
        );

        const prepared: PreparedMeshRecord[] = [];
        const rawMeshes: THREE.Mesh[] = [];

        gltf.scene.updateMatrixWorld(true);

        gltf.scene.traverse((obj) => {
          if (!(obj instanceof THREE.Mesh)) return;
          const geom = obj.geometry as THREE.BufferGeometry & {
            computeBoundsTree?: () => void;
          };
          if (!geom) return;

          if (typeof geom.computeBoundsTree === 'function') {
            geom.computeBoundsTree();
          }
          if (!geom.boundingBox) {
            geom.computeBoundingBox();
          }

          let hex = bundle.defaultColorHex;
          let roughness = 0.42;
          const origMat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
          if (origMat && 'color' in origMat && origMat.color instanceof THREE.Color) {
            hex = `${String.fromCharCode(35)}${origMat.color.getHexString()}`;
          }
          if (origMat && 'roughness' in origMat && typeof origMat.roughness === 'number') {
            roughness = origMat.roughness;
          }

          // Dispose one-off imported material instance immediately after reading its color/roughness
          if (origMat) {
            origMat.dispose();
          }

          const structureId = resolveMeshStructureId(
            obj,
            gltf.scene,
            bundle.bundleId,
            nodeMap,
          );
          const tissueType = resolveTissueType(
            bundle.system,
            bundle.bundleId,
            structureId ?? obj.name,
          );
          const matSet = getTissueMaterialSet(
            hex,
            roughness,
            clippingEnabled ? [activeWorldSectionPlane] : null,
            tissueType,
          );

          const localCentroid = new THREE.Vector3();
          if (geom.boundingBox) {
            geom.boundingBox.getCenter(localCentroid);
          }

          // Compute radial explosion vector in world space from mesh bounding box centroid
          const worldBoxCenter = localCentroid.clone().applyMatrix4(obj.matrixWorld);
          const radial = worldBoxCenter.sub(bundleCenter);
          const distFromCenter = radial.length();
          const explodeDir =
            distFromCenter > 1e-5 ? radial.normalize() : new THREE.Vector3(0, 1, 0);

          const cardiacRole = classifyCardiacRole(bundle.bundleId, structureId ?? obj.name);
          const respRole = classifyRespiratoryRole(bundle.bundleId, structureId ?? obj.name);
          const muscularRole = classifyMuscularRole(bundle.bundleId, structureId);

          obj.material = matSet.opaque;
          obj.userData.bundleId = bundle.bundleId;
          obj.userData.structureId = structureId;
          obj.userData.pickable = Boolean(structureId);
          obj.userData.isWatertight = undefined;
          obj.userData.tissueType = tissueType;
          obj.userData.batched = false;
          obj.matrixAutoUpdate = true;

          prepared.push({
            mesh: obj,
            structureId,
            materialSet: matSet,
            basePosition: obj.position.clone(),
            baseQuaternion: obj.quaternion.clone(),
            baseScale: obj.scale.clone(),
            baseLocalMatrix: obj.matrixWorld.clone(),
            localCentroid,
            explodeDir,
            explodeDistance: Math.min(
              bundleSpan * 0.38,
              Math.max(bundleSpan * 0.06, distFromCenter * 0.65),
            ),
            cardiacRole,
            respRole,
            muscularRole,
            batchGroupIndex: -1,
            batchInstanceId: -1,
          });
          if (structureId) {
            rawMeshes.push(obj);
          }
        });

        loadedRootRef.current = gltf.scene;
        recordsRef.current = prepared;

        // Hybrid rendering: build BatchedMesh groups for static multi-mesh bundles (excludes Heart & Lung kinematics)
        const batches = !isHeartBundle && !isLungBundle
          ? buildBundleBatches(prepared, bundle.bundleId, bundle.system)
          : [];
        batchesRef.current = batches;

        if (groupRef.current) {
          groupRef.current.add(gltf.scene);
          for (const batch of batches) {
            groupRef.current.add(batch.batchedMesh);
          }
        }
        registerPickableMeshes(rawMeshes);
        setBundleLoadStatus(bundle.bundleId, 'ready');
        setLoadVersion((v) => v + 1);
      },
      (err) => {
        if (cancelled) return;
        const message =
          err instanceof Error ? err.message : `Failed to load GLB bundle ${bundle.url}`;
        setBundleLoadStatus(bundle.bundleId, 'error', message);
      },
    );

    return () => {
      cancelled = true;
      if (useLayerStore.getState().bundleLoadStatus[bundle.bundleId] !== 'idle') {
        setBundleLoadStatus(bundle.bundleId, 'idle');
      }
      const meshes = recordsRef.current.map((r) => r.mesh);
      unregisterPickableMeshes(meshes);
      if (groupRef.current) {
        for (const batch of batchesRef.current) {
          groupRef.current.remove(batch.batchedMesh);
        }
      }
      disposeBundleBatches(batchesRef.current);
      if (loadedRootRef.current) {
        if (groupRef.current) {
          groupRef.current.remove(loadedRootRef.current);
        }
        disposeHierarchy(loadedRootRef.current);
        loadedRootRef.current = null;
      }
      recordsRef.current = [];
    };
  }, [hasRequestedLoad, bundle, setBundleLoadStatus]);

  // Synchronize zero-clone material states, isolation, hiding, opacity, X-ray, clipping & explosion
  useEffect(() => {
    const records = recordsRef.current;
    if (records.length === 0) return;

    const effectiveOpacity = bundleOpacity * globalOpacity;
    const batches = batchesRef.current;
    const useBatches = batchingEnabled && batches.length > 0;
    const allClipPlanes = clippingEnabled && clippingScope === 'all' ? [activeWorldSectionPlane] : null;
    const explodedDirty = prevExplodedRef.current !== explodedFactor;
    prevExplodedRef.current = explodedFactor;

    // Synchronize BatchedMesh group-level visibility & shared material state
    for (const batch of batches) {
      batch.batchedMesh.visible = visible && useBatches;
      if (!batch.batchedMesh.visible) continue;

      if (isolatedStructureId && isolationContextMode === 'ghost') {
        batch.materialSet.ghost.clippingPlanes = allClipPlanes;
        batch.batchedMesh.material = batch.materialSet.ghost;
      } else if (xrayMode) {
        batch.materialSet.ghost.clippingPlanes = allClipPlanes;
        batch.batchedMesh.material = batch.materialSet.ghost;
      } else if (effectiveOpacity < 0.98) {
        batch.batchedMesh.material = getQuantizedTranslucentMaterial(
          batch.materialSet,
          effectiveOpacity,
          allClipPlanes,
        );
      } else {
        batch.materialSet.opaque.clippingPlanes = allClipPlanes;
        batch.batchedMesh.material = batch.materialSet.opaque;
      }
    }

    for (const rec of records) {
      const {
        mesh,
        structureId,
        materialSet,
        basePosition,
        baseQuaternion,
        baseScale,
        explodeDir,
        explodeDistance,
        cardiacRole,
        respRole,
        muscularRole,
        batchGroupIndex,
        batchInstanceId,
      } = rec;

      const isAnimatedElbowMesh = muscularLiveActive && muscularRole !== 'none';
      const isInActiveBatch = useBatches && batchGroupIndex >= 0 && batchInstanceId >= 0;
      const batch = isInActiveBatch ? batches[batchGroupIndex] : undefined;
      mesh.userData.batched = Boolean(batch && !isAnimatedElbowMesh);

      // Exploded view displacement (for static bundles; animated heart/lung/elbow apply kinematics in useFrame)
      if (!isHeartBundle && !isLungBundle && !isAnimatedElbowMesh && (explodedDirty || !muscularLiveActive)) {
        if (explodedFactor > 0.001) {
          mesh.position.set(
            basePosition.x + explodeDir.x * explodeDistance * explodedFactor,
            basePosition.y + explodeDir.y * explodeDistance * explodedFactor,
            basePosition.z + explodeDir.z * explodeDistance * explodedFactor,
          );
        } else {
          mesh.position.copy(basePosition);
        }
        mesh.quaternion.copy(baseQuaternion);
        mesh.scale.copy(baseScale);
        mesh.updateMatrixWorld();

        if (batch && explodedDirty) {
          updateBatchInstanceExplodedMatrix(batch.batchedMesh, rec, explodedFactor);
        }
      }

      // Limit the joint study to its animated structures and the stationary humerus.
      // The rest of the hand and arm have no articulated rig in this module.
      const outsideElbow = muscularLiveActive && !isAnimatedElbowMesh && structureId !== 'FMA23131';
      if (!visible || outsideElbow || (clippingEnabled && mesh.userData.sectionExcluded)) {
        mesh.visible = false;
        mesh.userData.pickable = false;
        if (batch) batch.batchedMesh.setVisibleAt(batchInstanceId, false);
        continue;
      }

      if (structureId && hiddenStructureIds[structureId]) {
        mesh.visible = false;
        mesh.userData.pickable = false;
        if (batch) batch.batchedMesh.setVisibleAt(batchInstanceId, false);
        continue;
      }

      const isSelected = Boolean(structureId && structureId === selectedStructureId);
      const isHovered = Boolean(structureId && structureId === hoveredStructureId);

      // Selected-structure sectioning scope support
      const shouldClipThisMesh =
        clippingEnabled &&
        (clippingScope === 'all' || (Boolean(selectedStructureId) && isSelected));
      const meshClipPlanes = shouldClipThisMesh ? [activeWorldSectionPlane] : null;

      // Living Heart Internal Structure / Valve Visibility modes
      const isHeartOuterWall =
        cardiacRole === 'left-ventricle' ||
        cardiacRole === 'right-ventricle' ||
        cardiacRole === 'left-atrium' ||
        cardiacRole === 'right-atrium';
      const isHeartValve = cardiacRole === 'av-valve' || cardiacRole === 'semilunar-valve';

      if (
        isHeartBundle &&
        !isolatedStructureId &&
        ((showInternalView && isHeartOuterWall) || (showValvesOnly && !isHeartValve))
      ) {
        mesh.visible = true;
        mesh.userData.pickable = false;
        materialSet.ghost.clippingPlanes = meshClipPlanes;
        mesh.material = materialSet.ghost;
        continue;
      }

      // Respiratory Internal Bronchial Tree View: ghost outer bronchopulmonary parenchyma so inner bronchi shine
      if (
        isLungBundle &&
        showRespInternal &&
        !isolatedStructureId &&
        respRole !== 'lung-bronchus-hilum'
      ) {
        mesh.visible = true;
        mesh.userData.pickable = false;
        materialSet.ghost.clippingPlanes = meshClipPlanes;
        mesh.material = materialSet.ghost;
        continue;
      }

      // Isolation handling
      const isIsolatedTarget = Boolean(isolatedStructureId && structureId === isolatedStructureId);
      if (isolatedStructureId && !isIsolatedTarget) {
        if (isolationContextMode === 'solo') {
          mesh.visible = false;
          mesh.userData.pickable = false;
          if (batch) batch.batchedMesh.setVisibleAt(batchInstanceId, false);
          continue;
        }
        // Ghost context shell: visible at 11% opacity, depthWrite=false, bypassed by raycaster!
        mesh.userData.pickable = false;
        if (batch) {
          batch.batchedMesh.setVisibleAt(batchInstanceId, true);
          mesh.visible = false;
        } else {
          mesh.visible = true;
          materialSet.ghost.clippingPlanes = meshClipPlanes;
          mesh.material = materialSet.ghost;
        }
        continue;
      }

      // Lightweight translucent architectural clarity for outer envelopes in Mammary, Pelvic, Eye & Ear Studios
      // (uses lightweight MeshLambertMaterial with depthWrite=false to minimize fragment overdraw on Intel UHD GPUs)
      const isEyeOpticalEnvelope =
        bundle.bundleId.startsWith('hra-eye-') &&
        /(cornea|aqueous_humor|vitreous_humor|conjunctiva)/i.test(mesh.name);
      const isEarBoneHousing =
        bundle.bundleId === 'spl-ear-middle-inner-right' &&
        /temporal_bone/i.test(mesh.name);
      const isPelvicContextBone =
        (bundle.bundleId === 'hra-pelvis-reproductive-female' ||
          bundle.bundleId === 'hra-prostate-pelvis-male') &&
        /(pelvis|sacrum|coccyx|ilium|ischium|pubis)/i.test(mesh.name);
      const isMammaryFatEnvelope =
        (bundle.bundleId === 'atlas-mammary-female' || bundle.bundleId === 'hra-mammary-female') &&
        /fat_[lr]/i.test(mesh.name);

      const isTranslucentEnvelope =
        !isSelected &&
        !isHovered &&
        !isIsolatedTarget &&
        !xrayMode &&
        (isMammaryFatEnvelope || isPelvicContextBone || isEyeOpticalEnvelope || isEarBoneHousing);
      const envelopeOpacity = isPelvicContextBone || isEarBoneHousing ? 0.18 : isEyeOpticalEnvelope ? 0.28 : 0.24;

      // Promote hovered / selected / isolated-target / translucent-envelope / live-animated structures out of the batch
      const translucent = structureId && translucentIds[structureId];
      const needsIndividualPromotion = translucent ||
        isSelected || isHovered || isIsolatedTarget || isTranslucentEnvelope || isAnimatedElbowMesh;

      if (batch && !needsIndividualPromotion) {
        batch.batchedMesh.setVisibleAt(batchInstanceId, true);
        mesh.visible = false;
        mesh.userData.pickable = Boolean(
          structureId && (xrayMode || effectiveOpacity >= 0.18),
        );
        continue;
      }

      if (batch) {
        batch.batchedMesh.setVisibleAt(batchInstanceId, false);
      }
      mesh.visible = true;

      if (translucent && !isHovered) {
        mesh.material = getQuantizedTranslucentMaterial(materialSet, 0.3, meshClipPlanes);
        mesh.userData.pickable = true;
      } else if (isSelected) {
        materialSet.selected.clippingPlanes = meshClipPlanes;
        mesh.material = materialSet.selected;
        mesh.userData.pickable = Boolean(structureId);
      } else if (isHovered) {
        materialSet.hover.clippingPlanes = meshClipPlanes;
        mesh.material = materialSet.hover;
        mesh.userData.pickable = Boolean(structureId);
      } else if (isTranslucentEnvelope) {
        if (isEarBoneHousing) {
          materialSet.ghost.clippingPlanes = meshClipPlanes;
          mesh.material = materialSet.ghost;
          // Bypass contextual temporal bone housing during raycasting so inner ossicles, labyrinth & nerves are directly clickable
          mesh.userData.pickable = false;
        } else {
          mesh.material = getQuantizedTranslucentMaterial(materialSet, envelopeOpacity, meshClipPlanes);
          mesh.userData.pickable = Boolean(structureId);
        }
      } else if (xrayMode) {
        materialSet.ghost.clippingPlanes = meshClipPlanes;
        mesh.material = materialSet.ghost;
        mesh.userData.pickable = Boolean(structureId);
      } else if (effectiveOpacity < 0.98) {
        mesh.material = getQuantizedTranslucentMaterial(
          materialSet,
          effectiveOpacity,
          meshClipPlanes,
        );
        mesh.userData.pickable = Boolean(structureId && effectiveOpacity >= 0.18);
      } else {
        materialSet.opaque.clippingPlanes = meshClipPlanes;
        mesh.material = materialSet.opaque;
        mesh.userData.pickable = Boolean(structureId);
      }
    }
  }, [
    loadVersion,
    visible,
    batchingEnabled,
    isHeartBundle,
    isLungBundle,
    bundleOpacity,
    globalOpacity,
    xrayMode,
    explodedFactor,
    clippingEnabled,
    clippingScope,
    translucentIds,
    hiddenStructureIds,
    hoveredStructureId,
    selectedStructureId,
    isolatedStructureId,
    isolationContextMode,
    showInternalView,
    showValvesOnly,
    showRespInternal,
    muscularLiveActive,
  ]);

  // Anatomically constrained per-mesh physiological kinematics (Heart, Lungs, Elbow — ZERO uniform inflation, ZERO GC)
  useFrame(() => {
    if (!visible) return;
    if (!isHeartBundle && !isLungBundle && !muscularLiveActive) return;
    const records = recordsRef.current;
    if (records.length === 0) return;

    const explode = useLayerStore.getState().explodedFactor;

    // 1. Respiratory Constrained Hilum-Anchored Lobar Kinematics (`hra-lung-male`)
    if (isLungBundle) {
      const resp = physiologyRuntime.respiratory;
      const exp = resp.lungExpansion * resp.depthScale;
      const rib = resp.ribElevation * resp.depthScale;
      const dia = resp.diaphragmDescent * resp.depthScale;

      for (let i = 0; i < records.length; i++) {
        const rec = records[i]!;
        const { mesh, basePosition, baseQuaternion, baseScale, localCentroid, respRole } = rec;
        const sideSign = localCentroid.x >= 0 ? 1 : -1;

        let sx = 1;
        let sy = 1;
        let sz = 1;
        let tx = 0;
        let ty = 0;
        let tz = 0;

        switch (respRole) {
          case 'lung-bronchus-hilum':
            // Hilum and cartilaginous bronchi remain anchored at the mediastinal root
            sx = 1 + 0.012 * exp;
            sy = 1 + 0.01 * exp;
            sz = 1 + 0.012 * exp;
            break;
          case 'lung-basal-segment':
            // Lower lobes expand predominantly inferiorly (following diaphragm) and laterally (bucket-handle ribs)
            sx = 1 + 0.048 * exp;
            sy = 1 + 0.072 * dia;
            sz = 1 + 0.042 * exp;
            tx = sideSign * 0.0045 * exp;
            ty = -0.0085 * dia;
            tz = 0.0028 * rib;
            break;
          case 'lung-middle-segment':
            // Middle/lingular segments expand laterally & anteriorly
            sx = 1 + 0.044 * exp;
            sy = 1 + 0.036 * exp;
            sz = 1 + 0.052 * rib;
            tx = sideSign * 0.004 * exp;
            ty = -0.0025 * dia;
            tz = 0.0048 * rib;
            break;
          case 'lung-upper-segment':
            // Apical lobes stay near thoracic inlet with subtle pump-handle anterior lift
            sx = 1 + 0.026 * exp;
            sy = 1 + 0.022 * exp;
            sz = 1 + 0.045 * rib;
            tx = sideSign * 0.0022 * exp;
            ty = 0.0018 * rib;
            tz = 0.0042 * rib;
            break;
          default:
            break;
        }

        mesh.quaternion.copy(baseQuaternion);
        _targetScale.set(baseScale.x * sx, baseScale.y * sy, baseScale.z * sz);
        mesh.scale.copy(_targetScale);

        _pivotOffset.copy(localCentroid);
        _transformedPivot.copy(localCentroid).multiply(_targetScale);
        mesh.position.set(
          basePosition.x + (_pivotOffset.x - _transformedPivot.x) + tx,
          basePosition.y + (_pivotOffset.y - _transformedPivot.y) + ty,
          basePosition.z + (_pivotOffset.z - _transformedPivot.z) + tz,
        );

        if (explode > 0.001) {
          mesh.position.x += rec.explodeDir.x * rec.explodeDistance * explode;
          mesh.position.y += rec.explodeDir.y * rec.explodeDistance * explode;
          mesh.position.z += rec.explodeDir.z * rec.explodeDistance * explode;
        }
        mesh.updateMatrixWorld();
      }
      return;
    }

    // 2. Muscular & Elbow Joint Flexion Kinematics (Male Reference Left Elbow)
    if (muscularLiveActive) {
      const musc = physiologyRuntime.muscular;
      const rad = ((musc.elbowAngleDeg - 8) * Math.PI) / 180;
      const flex = musc.flexionNorm;
      const ag = musc.agonistActivation;

      for (let i = 0; i < records.length; i++) {
        const rec = records[i]!;
        if (rec.muscularRole === 'none') continue;
        const { mesh, basePosition, baseQuaternion, baseScale, localCentroid, muscularRole } = rec;

        if (muscularRole === 'elbow-forearm') {
          // Rotate Left Radius & Left Ulna anteriorly (+Z) around the measured humeroulnar hinge axis
          _euler.set(-rad, 0, 0);
          _deltaQuat.setFromEuler(_euler);
          mesh.quaternion.copy(_deltaQuat).multiply(baseQuaternion);
          mesh.scale.copy(baseScale);
          // Meshopt nodes already carry a translation. Rotate that origin about the hinge.
          mesh.position.copy(basePosition).sub(ELBOW_HINGE_WORLD)
            .applyQuaternion(_deltaQuat).add(ELBOW_HINGE_WORLD);
        } else if (muscularRole === 'elbow-agonist') {
          // Biceps brachii & brachialis shorten longitudinally and bulge radially during concentric contraction
          const sx = 1 + 0.14 * ag;
          const sy = 1 - 0.11 * flex;
          const sz = 1 + 0.16 * ag;
          mesh.quaternion.copy(baseQuaternion);
          _targetScale.set(baseScale.x * sx, baseScale.y * sy, baseScale.z * sz);
          mesh.scale.copy(_targetScale);

          _pivotOffset.copy(localCentroid);
          _transformedPivot.copy(localCentroid).multiply(_targetScale);
          mesh.position.set(
            basePosition.x + (_pivotOffset.x - _transformedPivot.x),
            basePosition.y + (_pivotOffset.y - _transformedPivot.y) + 0.016 * flex,
            basePosition.z + (_pivotOffset.z - _transformedPivot.z) + 0.008 * ag,
          );
        } else if (muscularRole === 'elbow-antagonist') {
          // Triceps brachii reciprocally elongates and thins slightly during flexion
          const sx = 1 - 0.05 * flex;
          const sy = 1 + 0.045 * flex;
          const sz = 1 - 0.05 * flex;
          mesh.quaternion.copy(baseQuaternion);
          _targetScale.set(baseScale.x * sx, baseScale.y * sy, baseScale.z * sz);
          mesh.scale.copy(_targetScale);

          _pivotOffset.copy(localCentroid);
          _transformedPivot.copy(localCentroid).multiply(_targetScale);
          mesh.position.set(
            basePosition.x + (_pivotOffset.x - _transformedPivot.x),
            basePosition.y + (_pivotOffset.y - _transformedPivot.y) - 0.006 * flex,
            basePosition.z + (_pivotOffset.z - _transformedPivot.z),
          );
        }

        mesh.updateMatrixWorld();
      }
      return;
    }

    // 3. Living Heart Wiggers Kinematics (`hra-heart-male` & `hra-heart-female`)
    const cardiac = physiologyRuntime.cardiac;
    const v = cardiac.ventricularContraction;
    const a = cardiac.atrialContraction;
    const av = cardiac.avValveOpen;
    const sl = cardiac.semilunarValveOpen;
    const twist = cardiac.ventricularTwistRad;

    for (let i = 0; i < records.length; i++) {
      const rec = records[i]!;
      const { mesh, basePosition, baseQuaternion, baseScale, localCentroid, cardiacRole } = rec;

      let sx = 1;
      let sy = 1;
      let sz = 1;
      let rotX = 0;
      let rotY = 0;
      let rotZ = 0;
      let tx = 0;
      let ty = 0;
      let tz = 0;

      switch (cardiacRole) {
        case 'left-ventricle':
          // Base-anchored radial contraction, longitudinal shortening & apical counterclockwise twist
          sx = 1 - 0.068 * v;
          sy = 1 - 0.044 * v;
          sz = 1 - 0.064 * v;
          rotY = twist;
          rotZ = 0.026 * v;
          ty = 0.0022 * v;
          tx = -0.0008 * v;
          break;
        case 'right-ventricle':
          // Crescentic bellows compression toward interventricular septum
          sx = 1 - 0.056 * v;
          sy = 1 - 0.036 * v;
          sz = 1 - 0.072 * v;
          rotY = twist * 0.78;
          rotZ = 0.018 * v;
          ty = 0.0018 * v;
          tz = -0.0012 * v;
          break;
        case 'septum':
          // Systolic stiffening and coordinated leftward shift with LV torsion
          sx = 1 + 0.028 * v;
          sy = 1 - 0.032 * v;
          sz = 1 - 0.035 * v;
          rotY = twist * 0.65;
          tx = 0.0011 * v;
          ty = 0.0014 * v;
          break;
        case 'left-atrium':
          // Out-of-phase atrial kick during late diastole + gentle passive filling during systole
          sx = 1 - 0.062 * a + 0.022 * v;
          sy = 1 - 0.056 * a + 0.018 * v;
          sz = 1 - 0.058 * a + 0.02 * v;
          ty = -0.0018 * a + 0.0007 * v;
          break;
        case 'right-atrium':
          sx = 1 - 0.064 * a + 0.022 * v;
          sy = 1 - 0.054 * a + 0.018 * v;
          sz = 1 - 0.06 * a + 0.02 * v;
          ty = -0.0018 * a + 0.0007 * v;
          break;
        case 'av-valve':
          // Illustrative anatomically anchored mitral/tricuspid articulation (open in diastole, taut in systole)
          sx = 1 + 0.075 * av - 0.035 * v;
          sy = 1 - 0.055 * av + 0.03 * v;
          sz = 1 + 0.075 * av - 0.035 * v;
          ty = -0.0014 * av + 0.0012 * v;
          break;
        case 'semilunar-valve':
          // Strictly out-of-phase aortic/pulmonary articulation (open only during ventricular ejection)
          sx = 1 + 0.088 * sl;
          sy = 1 + 0.045 * sl;
          sz = 1 + 0.088 * sl;
          ty = 0.0016 * sl;
          break;
        case 'papillary':
          // Systolic longitudinal tensioning preventing AV valve prolapse
          sx = 1 + 0.03 * v;
          sy = 1 - 0.068 * v;
          sz = 1 + 0.03 * v;
          rotY = twist * 0.55;
          ty = 0.0015 * v;
          break;
        default:
          break;
      }

      _euler.set(rotX, rotY, rotZ);
      _deltaQuat.setFromEuler(_euler);
      mesh.quaternion.copy(baseQuaternion).multiply(_deltaQuat);

      _targetScale.set(baseScale.x * sx, baseScale.y * sy, baseScale.z * sz);
      mesh.scale.copy(_targetScale);

      // Pivot compensation around each mesh's own anatomical localCentroid so neighbors stay locked
      _pivotOffset.copy(localCentroid);
      _transformedPivot
        .copy(localCentroid)
        .multiply(_targetScale)
        .applyQuaternion(_deltaQuat);

      mesh.position.set(
        basePosition.x + (_pivotOffset.x - _transformedPivot.x) + tx,
        basePosition.y + (_pivotOffset.y - _transformedPivot.y) + ty,
        basePosition.z + (_pivotOffset.z - _transformedPivot.z) + tz,
      );

      if (explode > 0.001) {
        mesh.position.x += rec.explodeDir.x * rec.explodeDistance * explode;
        mesh.position.y += rec.explodeDir.y * rec.explodeDistance * explode;
        mesh.position.z += rec.explodeDir.z * rec.explodeDistance * explode;
      }

      mesh.updateMatrixWorld();
    }
  });

  return <group ref={groupRef} name={`bundle-${bundle.bundleId}`} visible={display} />;
}
