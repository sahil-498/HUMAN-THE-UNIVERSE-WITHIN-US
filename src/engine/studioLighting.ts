import * as THREE from 'three';
import type { AnatomicalSystemId } from '../data/schema';
import type { ObservatoryMode } from '../store/useLayerStore';

export type LightingPresetId =
  | 'full-body'
  | 'skeletal'
  | 'muscular'
  | 'cardiovascular'
  | 'deep-heart'
  | 'nervous'
  | 'respiratory'
  | 'bloodstream'
  | 'cellular'
  | 'mitochondrial'
  | 'tissue'
  | 'molecular';

export interface StudioLightingPreset {
  id: LightingPresetId;
  label: string;
  exposure: number;
  environmentIntensity: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  hemiIntensity: number;
  keyColorHex: number;
  keyIntensity: number;
  keyPosition: readonly [number, number, number];
  rimColorHex: number;
  rimIntensity: number;
  rimPosition: readonly [number, number, number];
  fillColorHex: number;
  fillIntensity: number;
  fillPosition: readonly [number, number, number];
  bounceColorHex: number;
  bounceIntensity: number;
  bouncePosition: readonly [number, number, number];
}

export const STUDIO_BACKGROUND_COLOR = new THREE.Color(0x050608);
export const STUDIO_HEMI_SKY = new THREE.Color(0xb8cde8);
export const STUDIO_HEMI_GROUND = new THREE.Color(0x0d1017);
export const STUDIO_KEY_LIGHT = new THREE.Color(0xfff1e0);
export const STUDIO_RIM_LIGHT = new THREE.Color(0x88c4e8);
export const STUDIO_FILL_LIGHT = new THREE.Color(0xcbd9eb);
export const STUDIO_WARM_BOUNCE = new THREE.Color(0xd99e90);

/**
 * Eight domain-calibrated Nocturne Observatory museum lighting rigs.
 * Transitioned via smooth damped scalar/color updates in useFrame (0 shader recompiles).
 */
export const STUDIO_LIGHTING_PRESETS: Record<LightingPresetId, StudioLightingPreset> = {
  'full-body': {
    id: 'full-body',
    label: 'Full-Body Museum Gallery',
    exposure: 1.04,
    environmentIntensity: 0.22,
    hemiSkyHex: 0xb8cde8,
    hemiGroundHex: 0x0b0e15,
    hemiIntensity: 0.25,
    keyColorHex: 0xfff0de,
    keyIntensity: 2.7,
    keyPosition: [-2.8, 3.1, 2.1],
    rimColorHex: 0x86c5eb,
    rimIntensity: 2.55,
    rimPosition: [3.2, 1.4, -2.6],
    fillColorHex: 0xc2d4ea,
    fillIntensity: 0.32,
    fillPosition: [-1.8, 0.4, 2.2],
    bounceColorHex: 0xd99b8c,
    bounceIntensity: 0.38,
    bouncePosition: [1.8, -1.2, -1.8],
  },
  skeletal: {
    id: 'skeletal',
    label: 'Osteology Raking Studio',
    exposure: 1.02,
    environmentIntensity: 0.30,
    hemiSkyHex: 0xc8d8eb,
    hemiGroundHex: 0x0c0f16,
    hemiIntensity: 0.32,
    keyColorHex: 0xfff5e8,
    keyIntensity: 2.35,
    keyPosition: [2.9, 3.6, 2.0],
    rimColorHex: 0x9cd0f2,
    rimIntensity: 1.55,
    rimPosition: [-2.8, 2.2, -2.4],
    fillColorHex: 0xb8cce4,
    fillIntensity: 0.28,
    fillPosition: [-2.0, 0.3, 2.1],
    bounceColorHex: 0xc9b498,
    bounceIntensity: 0.30,
    bouncePosition: [1.4, -1.4, -1.4],
  },
  muscular: {
    id: 'muscular',
    label: 'Myology Sculptural Key',
    exposure: 1.06,
    environmentIntensity: 0.22,
    hemiSkyHex: 0xb6c7de,
    hemiGroundHex: 0x120c0e,
    hemiIntensity: 0.34,
    keyColorHex: 0xffe9d6,
    keyIntensity: 2.1,
    keyPosition: [2.8, 3.0, 2.2],
    rimColorHex: 0x8bc2e6,
    rimIntensity: 1.5,
    rimPosition: [-2.6, 1.6, -2.6],
    fillColorHex: 0xd1b8b4,
    fillIntensity: 0.30,
    fillPosition: [-1.9, 0.2, 2.0],
    bounceColorHex: 0xd67e72,
    bounceIntensity: 0.46,
    bouncePosition: [1.6, -1.3, -1.6],
  },
  cardiovascular: {
    id: 'cardiovascular',
    label: 'Vascular Dark-Field',
    exposure: 1.06,
    environmentIntensity: 0.36,
    hemiSkyHex: 0xb4c6e0,
    hemiGroundHex: 0x120b0f,
    hemiIntensity: 0.34,
    keyColorHex: 0xffece0,
    keyIntensity: 2.35,
    keyPosition: [2.3, 3.1, 2.5],
    rimColorHex: 0x92ccf0,
    rimIntensity: 1.6,
    rimPosition: [-2.5, 1.9, -2.6],
    fillColorHex: 0xd0bfd2,
    fillIntensity: 0.34,
    fillPosition: [-1.7, 0.3, 2.1],
    bounceColorHex: 0xe07878,
    bounceIntensity: 0.50,
    bouncePosition: [1.5, -1.1, -1.6],
  },
  'deep-heart': {
    id: 'deep-heart',
    label: 'Macro Cardiac Studio',
    exposure: 1.08,
    environmentIntensity: 0.29,
    hemiSkyHex: 0xc2d2e8,
    hemiGroundHex: 0x170b0f,
    hemiIntensity: 0.38,
    keyColorHex: 0xffede0,
    keyIntensity: 2.25,
    keyPosition: [1.9, 2.8, 2.4],
    rimColorHex: 0x8cd2f2,
    rimIntensity: 2.10,
    rimPosition: [-2.2, 1.8, -2.4],
    fillColorHex: 0xd8c4cc,
    fillIntensity: 0.38,
    fillPosition: [-1.6, -0.2, 2.1],
    bounceColorHex: 0xe87a70,
    bounceIntensity: 0.58,
    bouncePosition: [1.4, -1.4, -1.3],
  },
  nervous: {
    id: 'nervous',
    label: 'Neuro-Anatomical Studio',
    exposure: 1.03,
    environmentIntensity: 0.22,
    hemiSkyHex: 0xd0dcf0,
    hemiGroundHex: 0x101118,
    hemiIntensity: 0.38,
    keyColorHex: 0xfff3de,
    keyIntensity: 1.9,
    keyPosition: [2.2, 3.5, 2.3],
    rimColorHex: 0x9ad4f5,
    rimIntensity: 1.48,
    rimPosition: [-2.4, 2.0, -2.6],
    fillColorHex: 0xc8d4e8,
    fillIntensity: 0.36,
    fillPosition: [-1.8, 0.4, 2.2],
    bounceColorHex: 0xe0c490,
    bounceIntensity: 0.38,
    bouncePosition: [1.5, -1.2, -1.5],
  },
  respiratory: {
    id: 'respiratory',
    label: 'Pulmonary Diffused Studio',
    exposure: 1.05,
    environmentIntensity: 0.38,
    hemiSkyHex: 0xc8dcf0,
    hemiGroundHex: 0x101318,
    hemiIntensity: 0.42,
    keyColorHex: 0xfff2e8,
    keyIntensity: 1.85,
    keyPosition: [2.0, 3.2, 2.8],
    rimColorHex: 0x8ed4eb,
    rimIntensity: 1.42,
    rimPosition: [-2.5, 1.8, -2.5],
    fillColorHex: 0xcfe0ec,
    fillIntensity: 0.42,
    fillPosition: [-1.9, 0.5, 2.3],
    bounceColorHex: 0xdba09c,
    bounceIntensity: 0.40,
    bouncePosition: [1.6, -1.1, -1.7],
  },
  bloodstream: {
    id: 'bloodstream',
    label: 'Microscopic Bloodstream Dark-Field',
    exposure: 1.06,
    environmentIntensity: 0.36,
    hemiSkyHex: 0xd8a8b0,
    hemiGroundHex: 0x16070a,
    hemiIntensity: 0.42,
    keyColorHex: 0xffe6dc,
    keyIntensity: 2.15,
    keyPosition: [2.2, 2.8, 2.5],
    rimColorHex: 0xf08c98,
    rimIntensity: 2.10,
    rimPosition: [-2.4, 1.8, -2.5],
    fillColorHex: 0xd6b0b8,
    fillIntensity: 0.38,
    fillPosition: [-1.8, -0.3, 2.2],
    bounceColorHex: 0xc8464c,
    bounceIntensity: 0.62,
    bouncePosition: [1.4, -1.6, -1.2],
  },
  cellular: {
    id: 'cellular',
    label: 'Confocal Cellular Interior',
    exposure: 1.06,
    environmentIntensity: 0.29,
    hemiSkyHex: 0xbce6e2,
    hemiGroundHex: 0x091116,
    hemiIntensity: 0.40,
    keyColorHex: 0xf2fbff,
    keyIntensity: 2.0,
    keyPosition: [2.4, 3.1, 2.6],
    rimColorHex: 0x6ee7d8,
    rimIntensity: 1.72,
    rimPosition: [-2.5, 2.0, -2.4],
    fillColorHex: 0xaad4e6,
    fillIntensity: 0.42,
    fillPosition: [-1.8, 0.2, 2.1],
    bounceColorHex: 0x7cb8d8,
    bounceIntensity: 0.36,
    bouncePosition: [1.6, -1.4, -1.6],
  },
  mitochondrial: {
    id: 'mitochondrial',
    label: 'Mitochondrial Amber & Copper',
    exposure: 1.07,
    environmentIntensity: 0.38,
    hemiSkyHex: 0xebd2b0,
    hemiGroundHex: 0x160e08,
    hemiIntensity: 0.38,
    keyColorHex: 0xfff0d6,
    keyIntensity: 2.15,
    keyPosition: [2.3, 3.0, 2.4],
    rimColorHex: 0xf0a862,
    rimIntensity: 2.10,
    rimPosition: [-2.5, 1.9, -2.5],
    fillColorHex: 0xd8c4b0,
    fillIntensity: 0.36,
    fillPosition: [-1.8, -0.2, 2.1],
    bounceColorHex: 0xc87a48,
    bounceIntensity: 0.54,
    bouncePosition: [1.6, -1.4, -1.4],
  },
  tissue: {
    id: 'tissue',
    label: 'Calibrated Histology Microscopy',
    exposure: 1.02,
    environmentIntensity: 0.26,
    hemiSkyHex: 0xf4f6f8,
    hemiGroundHex: 0x14171d,
    hemiIntensity: 0.58,
    keyColorHex: 0xffffff,
    keyIntensity: 1.55,
    keyPosition: [0.6, 1.4, 3.2],
    rimColorHex: 0xb8d4e8,
    rimIntensity: 0.55,
    rimPosition: [-1.6, 1.2, -2.0],
    fillColorHex: 0xe6ecf4,
    fillIntensity: 0.48,
    fillPosition: [-1.0, -0.4, 2.4],
    bounceColorHex: 0xd8d0c8,
    bounceIntensity: 0.22,
    bouncePosition: [0.8, -1.0, 1.0],
  },
  molecular: {
    id: 'molecular',
    label: 'Dark-Field Confocal Molecular',
    exposure: 1.08,
    environmentIntensity: 0.42,
    hemiSkyHex: 0xc8c8f5,
    hemiGroundHex: 0x0b0b16,
    hemiIntensity: 0.25,
    keyColorHex: 0xf4f2ff,
    keyIntensity: 2.1,
    keyPosition: [2.4, 3.0, 2.6],
    rimColorHex: 0xa78bfa,
    rimIntensity: 2.2,
    rimPosition: [-2.6, 2.0, -2.6],
    fillColorHex: 0x8cd9d2,
    fillIntensity: 0.42,
    fillPosition: [-1.8, -0.5, 2.0],
    bounceColorHex: 0xd99e82,
    bounceIntensity: 0.34,
    bouncePosition: [1.8, -1.4, -1.6],
  },
};

export function resolveLightingPresetId(
  activeMode: ObservatoryMode,
  activeDeepOrganBundleId: string,
  selectedSystem?: AnatomicalSystemId,
  activeMicroScene?: string,
): LightingPresetId {
  if (activeMode === 'molecular') return 'molecular';
  if (activeMode === 'micro') {
    if (activeMicroScene === 'bloodstream' || activeMicroScene === 'erythrocyte') {
      return 'bloodstream';
    }
    if (activeMicroScene === 'mitochondrion') return 'mitochondrial';
    if (activeMicroScene === 'cardiac-tissue') return 'tissue';
    return 'cellular';
  }
  if (activeMode === 'deep-organ') {
    if (activeDeepOrganBundleId.includes('heart')) return 'deep-heart';
    if (activeDeepOrganBundleId.includes('brain')) return 'nervous';
    if (activeDeepOrganBundleId.includes('lung')) return 'respiratory';
    if (activeDeepOrganBundleId.includes('pelvis') || activeDeepOrganBundleId.includes('mammary')) {
      return 'full-body';
    }
    return 'cardiovascular';
  }
  if (selectedSystem === 'skeletal') return 'skeletal';
  if (selectedSystem === 'muscular') return 'muscular';
  if (selectedSystem === 'cardiovascular') return 'cardiovascular';
  if (selectedSystem === 'nervous') return 'nervous';
  if (selectedSystem === 'respiratory') return 'respiratory';
  return 'full-body';
}
