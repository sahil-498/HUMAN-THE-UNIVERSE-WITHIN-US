import * as THREE from 'three';
import type { AnatomicalSystemId } from '../data/schema';
import {
  attachBiologicalShader,
  type BiologicalShaderParams,
} from './biologicalShaders';

export type BiologicalTissueType =
  | 'bone'
  | 'muscle'
  | 'myocardium'
  | 'valve'
  | 'artery'
  | 'vein'
  | 'nervous'
  | 'lung'
  | 'viscera'
  | 'skin'
  | 'molecular';

export interface BiologicalMaterialPreset {
  id: BiologicalTissueType;
  label: string;
  roughness: number;
  metalness: number;
  clearcoat: number;
  clearcoatRoughness: number;
  sheen: number;
  sheenRoughness: number;
  sheenColorHex: number;
  albedoScale: number;
  colorBiasHex?: number;
  colorBiasAmount?: number;
  shader: {
    sssColorHex: number;
    sssWrap: number;
    sssStrength: number;
    translucencyStrength: number;
    fresnelColorHex: number;
    fresnelStrength: number;
    fresnelPower: number;
    microScale: number;
    microStrength: number;
    grainPattern: number;
  };
  capColorHex: number;
  educationalNote: string;
}

/**
 * Reusable biological material presets tuned for Nocturne Observatory + AgX tone mapping.
 * Illustrative optical approximations—never represented as measured patient histology.
 */
export const BIOLOGICAL_MATERIAL_PRESETS: Record<BiologicalTissueType, BiologicalMaterialPreset> = {
  bone: {
    id: 'bone',
    label: 'Cortical Bone',
    roughness: 0.64,
    metalness: 0.0,
    clearcoat: 0.14,
    clearcoatRoughness: 0.42,
    sheen: 0.16,
    sheenRoughness: 0.72,
    sheenColorHex: 0xf7eedc,
    albedoScale: 0.90,
    colorBiasHex: 0xe8dec8,
    colorBiasAmount: 0.18,
    shader: {
      sssColorHex: 0xd9a87a,
      sssWrap: 0.22,
      sssStrength: 0.22,
      translucencyStrength: 0.10,
      fresnelColorHex: 0xc2d8ea,
      fresnelStrength: 0.12,
      fresnelPower: 3.6,
      microScale: 42.0,
      microStrength: 0.08,
      grainPattern: 2,
    },
    capColorHex: 0xc8b594,
    educationalNote: 'Ivory cortical periosteum shading with subtle procedural porosity variation.',
  },
  muscle: {
    id: 'muscle',
    label: 'Striated Skeletal Muscle',
    roughness: 0.52,
    metalness: 0.01,
    clearcoat: 0.24,
    clearcoatRoughness: 0.30,
    sheen: 0.28,
    sheenRoughness: 0.58,
    sheenColorHex: 0xe6988a,
    albedoScale: 0.88,
    colorBiasHex: 0x9c3632,
    colorBiasAmount: 0.18,
    shader: {
      sssColorHex: 0xd9382c,
      sssWrap: 0.42,
      sssStrength: 0.48,
      translucencyStrength: 0.18,
      fresnelColorHex: 0xd9a29c,
      fresnelStrength: 0.16,
      fresnelPower: 3.1,
      microScale: 36.0,
      microStrength: 0.14,
      grainPattern: 1,
    },
    capColorHex: 0x7e2a28,
    educationalNote: 'Directional longitudinal fascicle grain and hemoglobin terminator subsurface wrap.',
  },
  myocardium: {
    id: 'myocardium',
    label: 'Perfused Myocardium',
    roughness: 0.46,
    metalness: 0.0,
    clearcoat: 0.22,
    clearcoatRoughness: 0.38,
    sheen: 0.26,
    sheenRoughness: 0.62,
    sheenColorHex: 0xe68f8a,
    albedoScale: 0.72,
    colorBiasHex: 0x7a1c22,
    colorBiasAmount: 0.54,
    shader: {
      sssColorHex: 0xcf292c,
      sssWrap: 0.46,
      sssStrength: 0.44,
      translucencyStrength: 0.20,
      fresnelColorHex: 0xd9928c,
      fresnelStrength: 0.16,
      fresnelPower: 3.3,
      microScale: 78.0,
      microStrength: 0.14,
      grainPattern: 1,
    },
    capColorHex: 0x5c181d,
    educationalNote: 'Moist epicardial shading with deep perfused myocardial crimson subsurface wrap.',
  },
  valve: {
    id: 'valve',
    label: 'Fibrous Heart Valve / Endocardium',
    roughness: 0.42,
    metalness: 0.0,
    clearcoat: 0.24,
    clearcoatRoughness: 0.32,
    sheen: 0.32,
    sheenRoughness: 0.48,
    sheenColorHex: 0xfff2e8,
    albedoScale: 0.92,
    colorBiasHex: 0xe8d7c5,
    colorBiasAmount: 0.58,
    shader: {
      sssColorHex: 0xe39682,
      sssWrap: 0.50,
      sssStrength: 0.36,
      translucencyStrength: 0.34,
      fresnelColorHex: 0xd4eef5,
      fresnelStrength: 0.20,
      fresnelPower: 2.9,
      microScale: 68.0,
      microStrength: 0.07,
      grainPattern: 0,
    },
    capColorHex: 0xc9ada2,
    educationalNote: 'Translucent pale collagenous valve leaflet shading distinct from muscular chambers.',
  },
  artery: {
    id: 'artery',
    label: 'Arterial Vessel (Educational Convention)',
    roughness: 0.36,
    metalness: 0.01,
    clearcoat: 0.58,
    clearcoatRoughness: 0.20,
    sheen: 0.28,
    sheenRoughness: 0.50,
    sheenColorHex: 0xffa6a0,
    albedoScale: 0.92,
    shader: {
      sssColorHex: 0xe63535,
      sssWrap: 0.46,
      sssStrength: 0.52,
      translucencyStrength: 0.28,
      fresnelColorHex: 0xf0b2b8,
      fresnelStrength: 0.20,
      fresnelPower: 3.0,
      microScale: 44.0,
      microStrength: 0.07,
      grainPattern: 0,
    },
    capColorHex: 0xa62a2e,
    educationalNote: 'Atlas vascular colors encode oxygenation convention rather than natural post-mortem hue.',
  },
  vein: {
    id: 'vein',
    label: 'Venous Vessel (Educational Convention)',
    roughness: 0.38,
    metalness: 0.01,
    clearcoat: 0.54,
    clearcoatRoughness: 0.22,
    sheen: 0.26,
    sheenRoughness: 0.55,
    sheenColorHex: 0x9fa8db,
    albedoScale: 0.96,
    shader: {
      sssColorHex: 0x5c4f99,
      sssWrap: 0.44,
      sssStrength: 0.42,
      translucencyStrength: 0.24,
      fresnelColorHex: 0x99b8e6,
      fresnelStrength: 0.22,
      fresnelPower: 2.9,
      microScale: 44.0,
      microStrength: 0.07,
      grainPattern: 0,
    },
    capColorHex: 0x3b3d69,
    educationalNote: 'Deoxygenated venous convention with CVD-safe luminance separation from arterial vessels.',
  },
  nervous: {
    id: 'nervous',
    label: 'Brain & Myelinated Nervous Tissue',
    roughness: 0.46,
    metalness: 0.0,
    clearcoat: 0.36,
    clearcoatRoughness: 0.26,
    sheen: 0.24,
    sheenRoughness: 0.60,
    sheenColorHex: 0xf7ecd2,
    albedoScale: 0.91,
    colorBiasHex: 0xdfd0b4,
    colorBiasAmount: 0.16,
    shader: {
      sssColorHex: 0xe3b888,
      sssWrap: 0.36,
      sssStrength: 0.34,
      translucencyStrength: 0.16,
      fresnelColorHex: 0xdbe6f0,
      fresnelStrength: 0.18,
      fresnelPower: 3.2,
      microScale: 52.0,
      microStrength: 0.09,
      grainPattern: 0,
    },
    capColorHex: 0xcab89d,
    educationalNote: 'Restrained organic neural shading emphasizing cortical gyri and sulcal depth.',
  },
  lung: {
    id: 'lung',
    label: 'Pulmonary Parenchyma',
    roughness: 0.52,
    metalness: 0.0,
    clearcoat: 0.30,
    clearcoatRoughness: 0.34,
    sheen: 0.30,
    sheenRoughness: 0.62,
    sheenColorHex: 0xf0c2bd,
    albedoScale: 0.88,
    colorBiasHex: 0xc27c7a,
    colorBiasAmount: 0.20,
    shader: {
      sssColorHex: 0xd96e68,
      sssWrap: 0.50,
      sssStrength: 0.46,
      translucencyStrength: 0.30,
      fresnelColorHex: 0xd0e2eb,
      fresnelStrength: 0.18,
      fresnelPower: 3.0,
      microScale: 48.0,
      microStrength: 0.12,
      grainPattern: 0,
    },
    capColorHex: 0x9c5e5c,
    educationalNote: 'Soft spongy pulmonary tissue shading with pleural translucency wrap.',
  },
  viscera: {
    id: 'viscera',
    label: 'Wet Serous Viscera',
    roughness: 0.38,
    metalness: 0.01,
    clearcoat: 0.54,
    clearcoatRoughness: 0.22,
    sheen: 0.26,
    sheenRoughness: 0.56,
    sheenColorHex: 0xf0bba8,
    albedoScale: 0.88,
    shader: {
      sssColorHex: 0xd45238,
      sssWrap: 0.44,
      sssStrength: 0.44,
      translucencyStrength: 0.20,
      fresnelColorHex: 0xd8c6be,
      fresnelStrength: 0.16,
      fresnelPower: 3.1,
      microScale: 38.0,
      microStrength: 0.10,
      grainPattern: 0,
    },
    capColorHex: 0x8c4d3e,
    educationalNote: 'Serous-coated visceral organ shading (digestive, renal, endocrine, lymphatic).',
  },
  skin: {
    id: 'skin',
    label: 'Integumentary Tissue',
    roughness: 0.58,
    metalness: 0.0,
    clearcoat: 0.12,
    clearcoatRoughness: 0.48,
    sheen: 0.24,
    sheenRoughness: 0.70,
    sheenColorHex: 0xf2ccb2,
    albedoScale: 0.90,
    shader: {
      sssColorHex: 0xd96846,
      sssWrap: 0.52,
      sssStrength: 0.48,
      translucencyStrength: 0.22,
      fresnelColorHex: 0xe6d4c8,
      fresnelStrength: 0.14,
      fresnelPower: 3.4,
      microScale: 46.0,
      microStrength: 0.07,
      grainPattern: 0,
    },
    capColorHex: 0xb38a72,
    educationalNote: 'Soft dermal scatter approximation for translucent outer integumentary reference.',
  },
  molecular: {
    id: 'molecular',
    label: 'Macromolecular Ribbon & Prosthetic Complex',
    roughness: 0.30,
    metalness: 0.06,
    clearcoat: 0.46,
    clearcoatRoughness: 0.22,
    sheen: 0.32,
    sheenRoughness: 0.45,
    sheenColorHex: 0xd4c8ff,
    albedoScale: 0.94,
    shader: {
      sssColorHex: 0x8b7ad6,
      sssWrap: 0.32,
      sssStrength: 0.24,
      translucencyStrength: 0.18,
      fresnelColorHex: 0xa78bfa,
      fresnelStrength: 0.30,
      fresnelPower: 2.5,
      microScale: 12.0,
      microStrength: 0.0,
      grainPattern: 0,
    },
    capColorHex: 0x6f5ea8,
    educationalNote: 'Dark-field molecular Fresnel ribbon shading for RCSB PDB 2DN1 Oxyhemoglobin.',
  },
};

/**
 * Resolves the canonical biological tissue archetype from system, bundleId, and optional node/structure ID.
 */
export function resolveTissueType(
  system?: AnatomicalSystemId,
  bundleId?: string,
  structureOrNodeName?: string,
): BiologicalTissueType {
  const nameLower = (structureOrNodeName ?? '').toLowerCase();
  const bundleLower = (bundleId ?? '').toLowerCase();

  if (bundleLower.includes('molecular') || system === 'molecular') return 'molecular';
  if (bundleLower.includes('hra-heart') || bundleLower.includes('cardiovascular-heart')) {
    if (nameLower.includes('valve')) return 'valve';
    return 'myocardium';
  }
  if (bundleLower.includes('arteries')) return 'artery';
  if (bundleLower.includes('veins')) return 'vein';

  switch (system) {
    case 'skeletal':
      return 'bone';
    case 'muscular':
      return 'muscle';
    case 'nervous':
      return 'nervous';
    case 'respiratory':
      return 'lung';
    case 'integumentary':
      return 'skin';
    case 'cardiovascular':
      if (nameLower.includes('valve')) return 'valve';
      if (nameLower.includes('vein') || nameLower.includes('vena')) return 'vein';
      if (nameLower.includes('artery') || nameLower.includes('aorta')) return 'artery';
      return 'myocardium';
    case 'digestive':
    case 'urinary':
    case 'endocrine':
    case 'lymphatic':
    case 'immune':
    case 'reproductive':
    case 'sensory':
    default:
      return 'viscera';
  }
}

export interface TissueMaterialVariantSet {
  key: string;
  tissueType: BiologicalTissueType;
  capColorHex: number;
  opaque: THREE.MeshPhysicalMaterial;
  translucent: THREE.MeshLambertMaterial;
  ghost: THREE.MeshLambertMaterial;
  hover: THREE.MeshPhysicalMaterial;
  selected: THREE.MeshPhysicalMaterial;
}

const pool = new Map<string, TissueMaterialVariantSet>();
const sharedMaterialsSet = new Set<THREE.Material>();

/**
 * Shared zero-clone biological `MeshPhysicalMaterial` archetype pool.
 * Preserves O(1) material reference swaps across 2,291+ meshes while enriching
 * opaque, hover, and selected variants with modular biological GLSL shading.
 */
export function getTissueMaterialSet(
  colorHex: string,
  roughness = 0.44,
  clippingPlanes: THREE.Plane[] | null = null,
  tissueType: BiologicalTissueType = 'viscera',
): TissueMaterialVariantSet {
  const normKey = `${tissueType}_${colorHex.toLowerCase()}_${roughness.toFixed(2)}`;
  let set = pool.get(normKey);
  if (!set) {
    const preset = BIOLOGICAL_MATERIAL_PRESETS[tissueType];
    const rawColor = new THREE.Color(colorHex);
    const baseColor = rawColor.clone().multiplyScalar(preset.albedoScale);
    if (preset.colorBiasHex !== undefined && preset.colorBiasAmount !== undefined) {
      baseColor.lerp(new THREE.Color(preset.colorBiasHex), preset.colorBiasAmount);
    }

    const effRoughness = THREE.MathUtils.clamp(
      (roughness + preset.roughness) * 0.5,
      0.22,
      0.86,
    );

    const selectedColor = baseColor.clone().lerp(new THREE.Color(0x5eead4), 0.34);
    const selectedEmissive = new THREE.Color(0x195e5c);

    const shaderParams: BiologicalShaderParams = {
      sssColor: new THREE.Color(preset.shader.sssColorHex),
      sssWrap: preset.shader.sssWrap,
      sssStrength: preset.shader.sssStrength,
      translucencyStrength: preset.shader.translucencyStrength,
      fresnelColor: new THREE.Color(preset.shader.fresnelColorHex),
      fresnelStrength: preset.shader.fresnelStrength,
      fresnelPower: preset.shader.fresnelPower,
      microScale: preset.shader.microScale,
      microStrength: preset.shader.microStrength,
      grainPattern: preset.shader.grainPattern,
    };

    const opaque = new THREE.MeshPhysicalMaterial({
      name: `human_opaque_${normKey}`,
      color: baseColor,
      roughness: effRoughness,
      metalness: preset.metalness,
      clearcoat: preset.clearcoat,
      clearcoatRoughness: preset.clearcoatRoughness,
      sheen: preset.sheen,
      sheenRoughness: preset.sheenRoughness,
      sheenColor: new THREE.Color(preset.sheenColorHex),
      side: clippingPlanes && clippingPlanes.length > 0 ? THREE.DoubleSide : THREE.FrontSide,
    });
    attachBiologicalShader(opaque, shaderParams);

    // Lightweight Lambert materials for translucent architectural shells & ghost context
    // (avoids full physical IBL/clearcoat/sheen/noise overdraw on pelvic bone shells and X-ray views!)
    const translucent = new THREE.MeshLambertMaterial({
      name: `human_trans_${normKey}`,
      color: baseColor,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      side: THREE.FrontSide,
    });

    const ghost = new THREE.MeshLambertMaterial({
      name: `human_ghost_${normKey}`,
      color: baseColor.clone().lerp(new THREE.Color(0x88b0c8), 0.52),
      transparent: true,
      opacity: 0.11,
      depthWrite: false,
      side: THREE.FrontSide,
    });

    // Preserve the tissue's face and concentrate the pointer cue at grazing
    // angles. The existing Fresnel lobe follows the actual surface, including
    // deformations, without an outline mesh, postprocess pass or animation.
    const hover = new THREE.MeshPhysicalMaterial({
      name: `human_hover_${normKey}`,
      color: baseColor,
      emissive: baseColor,
      emissiveIntensity: 0.12,
      roughness: effRoughness,
      metalness: preset.metalness,
      clearcoat: preset.clearcoat,
      clearcoatRoughness: preset.clearcoatRoughness,
      sheen: preset.sheen,
      sheenRoughness: preset.sheenRoughness,
      sheenColor: opaque.sheenColor,
      side: THREE.DoubleSide,
    });
    attachBiologicalShader(hover, {
      ...shaderParams,
      fresnelColor: new THREE.Color(0x74ffeb),
      fresnelStrength: 1.65,
      fresnelPower: 3.3,
    });

    const selected = new THREE.MeshPhysicalMaterial({
      name: `human_selected_${normKey}`,
      color: selectedColor,
      emissive: selectedEmissive,
      emissiveIntensity: 0.84,
      roughness: 0.26,
      metalness: 0.04,
      clearcoat: 0.52,
      clearcoatRoughness: 0.20,
      sheen: 0.42,
      sheenColor: new THREE.Color(0x5eead4),
      side: THREE.DoubleSide,
    });
    attachBiologicalShader(selected, {
      ...shaderParams,
      fresnelColor: new THREE.Color(0x5eead4),
      fresnelStrength: 0.44,
    });

    for (const m of [opaque, translucent, ghost, hover, selected]) {
      sharedMaterialsSet.add(m);
    }

    set = {
      key: normKey,
      tissueType,
      capColorHex: preset.capColorHex,
      opaque,
      translucent,
      ghost,
      hover,
      selected,
    };
    pool.set(normKey, set);
  }

  for (const m of [set.opaque, set.translucent, set.ghost, set.hover, set.selected]) {
    m.clippingPlanes = clippingPlanes;
  }

  return set;
}

export function getMaterialPoolSize(): number {
  return pool.size;
}

export function markSharedMaterial(mat: THREE.Material): void {
  sharedMaterialsSet.add(mat);
}

export function updateAllPoolClippingPlanes(planes: THREE.Plane[] | null): void {
  const activeClip = Boolean(planes && planes.length > 0);
  const targetSide = activeClip ? THREE.DoubleSide : THREE.FrontSide;
  for (const set of pool.values()) {
    set.opaque.clippingPlanes = planes;
    if (set.opaque.side !== targetSide) {
      set.opaque.side = targetSide;
      set.opaque.needsUpdate = true;
    }
    set.translucent.clippingPlanes = planes;
    set.ghost.clippingPlanes = planes;
    set.hover.clippingPlanes = planes;
    set.selected.clippingPlanes = planes;
  }
}

/**
 * Deterministically disposes non-shared GPU BufferGeometries (+ BVH bounds trees),
 * non-shared materials, and textures when unloading an anatomical bundle.
 */
export function disposeHierarchy(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const geom = obj.geometry as THREE.BufferGeometry & { disposeBoundsTree?: () => void };
    if (geom) {
      if (typeof geom.disposeBoundsTree === 'function') {
        geom.disposeBoundsTree();
      }
      geom.dispose();
    }
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (mat && !sharedMaterialsSet.has(mat)) {
        for (const val of Object.values(mat)) {
          if (val instanceof THREE.Texture) {
            val.dispose();
          }
        }
        mat.dispose();
      }
    }
  });
}
