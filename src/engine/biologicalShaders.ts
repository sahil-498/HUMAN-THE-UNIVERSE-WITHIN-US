import * as THREE from 'three';

export type BiologicalShaderTier = 'desktop-high' | 'balanced' | 'mobile';

export interface BiologicalShaderParams {
  sssColor: THREE.Color;
  sssWrap: number;
  sssStrength: number;
  translucencyStrength: number;
  fresnelColor: THREE.Color;
  fresnelStrength: number;
  fresnelPower: number;
  microScale: number;
  microStrength: number;
  /** 0 = isotropic/organic, 1 = longitudinal striated fiber grain (muscle/myocardium), 2 = porous cortical bone grain */
  grainPattern: number;
}

/**
 * Shared global shader uniforms updated O(1) per frame across ALL biological materials
 * without triggering material clones or shader recompilation.
 */
export const globalBioShaderUniforms = {
  uBioKeyLightDir: { value: new THREE.Vector3(2.4, 3.4, 2.6).normalize() },
  uBioRimLightDir: { value: new THREE.Vector3(-2.6, 1.8, -2.8).normalize() },
  uBioClipEnabled: { value: 0.0 },
  uBioClipPlane: { value: new THREE.Vector4(0, 0, -1, 0) },
  uBioQualityLevel: { value: 2.0 }, // 2 = desktop-high, 1 = balanced, 0 = mobile
};

export function syncBioShaderQualityTier(tier: BiologicalShaderTier): void {
  globalBioShaderUniforms.uBioQualityLevel.value =
    tier === 'desktop-high' ? 2.0 : tier === 'balanced' ? 1.0 : 0.0;
}

export function syncBioShaderLightingDirs(
  keyPos: readonly [number, number, number],
  rimPos: readonly [number, number, number],
): void {
  globalBioShaderUniforms.uBioKeyLightDir.value.set(keyPos[0], keyPos[1], keyPos[2]).normalize();
  globalBioShaderUniforms.uBioRimLightDir.value.set(rimPos[0], rimPos[1], rimPos[2]).normalize();
}

export function syncBioShaderClipPlane(plane: THREE.Plane | null, enabled: boolean): void {
  globalBioShaderUniforms.uBioClipEnabled.value = enabled && plane ? 1.0 : 0.0;
  if (plane) {
    globalBioShaderUniforms.uBioClipPlane.value.set(
      plane.normal.x,
      plane.normal.y,
      plane.normal.z,
      plane.constant,
    );
  }
}

const BIO_VERTEX_DECLARATIONS = /* glsl */ `
varying vec3 vBioWorldPos;
varying vec3 vBioWorldNormal;
varying vec3 vBioLocalPos;
`;

const BIO_VERTEX_BODY = /* glsl */ `
vec4 bioWorldPos = modelMatrix * vec4( transformed, 1.0 );
vBioWorldPos = bioWorldPos.xyz;
vBioWorldNormal = normalize( mat3( modelMatrix ) * objectNormal );
vBioLocalPos = transformed;
`;

const BIO_FRAGMENT_DECLARATIONS = /* glsl */ `
uniform vec3 uBioKeyLightDir;
uniform vec3 uBioRimLightDir;
uniform float uBioClipEnabled;
uniform vec4 uBioClipPlane;
uniform float uBioQualityLevel;

uniform vec3 uBioSssColor;
uniform float uBioSssWrap;
uniform float uBioSssStrength;
uniform float uBioTranslucency;
uniform vec3 uBioFresnelColor;
uniform float uBioFresnelStrength;
uniform float uBioFresnelPower;
uniform float uBioMicroScale;
uniform float uBioMicroStrength;
uniform float uBioGrainPattern;

varying vec3 vBioWorldPos;
varying vec3 vBioWorldNormal;
varying vec3 vBioLocalPos;

// Fast seamless 3D procedural value noise (no UV seams, zero texture fetches)
float bioHash3(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

float bioNoise3(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(bioHash3(i + vec3(0,0,0)), bioHash3(i + vec3(1,0,0)), f.x),
        mix(bioHash3(i + vec3(0,1,0)), bioHash3(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(bioHash3(i + vec3(0,0,1)), bioHash3(i + vec3(1,0,1)), f.x),
        mix(bioHash3(i + vec3(0,1,1)), bioHash3(i + vec3(1,1,1)), f.x), f.y),
    f.z
  );
}
`;

const BIO_FRAGMENT_COLOR_MOD = /* glsl */ `
#include <color_fragment>
// World-space / local-space procedural micro-surface variation (illustrative optical shading, quality-tiered)
if (uBioQualityLevel > 0.5 && uBioMicroStrength > 0.001) {
  vec3 pSample = vBioLocalPos * uBioMicroScale;
  if (uBioGrainPattern > 0.5 && uBioGrainPattern < 1.5) {
    // Directional longitudinal muscle/myocardium fascicle alignment
    pSample = vec3(pSample.x * 2.4, pSample.y * 0.55, pSample.z * 2.4);
  } else if (uBioGrainPattern >= 1.5) {
    // Subtle cortical bone mineral porosity variation
    pSample *= 1.35;
  }
  float n1 = bioNoise3(pSample);
  float microVal = n1;
  if (uBioQualityLevel > 1.5) {
    float n2 = bioNoise3(pSample * 2.15 + vec3(7.3, 2.1, 4.7));
    microVal = n1 * 0.65 + n2 * 0.35;
  }
  float shadeDelta = (microVal - 0.5) * uBioMicroStrength;
  diffuseColor.rgb *= (1.0 + shadeDelta);
}
`;

const BIO_FRAGMENT_LIGHTING = /* glsl */ `
#include <lights_fragment_end>
{
  vec3 N = normalize(vBioWorldNormal);
  if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(cameraPosition - vBioWorldPos);
  vec3 Lkey = normalize(uBioKeyLightDir);
  vec3 Lrim = normalize(uBioRimLightDir);

  float NdotL = dot(N, Lkey);
  float wrap = max(0.05, uBioSssWrap);
  float wrappedDiff = clamp((NdotL + wrap) / (1.0 + wrap), 0.0, 1.0);
  // Chromatic hemoglobin scatter peaking softly across the shadow terminator
  float terminatorBand = pow(wrappedDiff, 1.55) * (1.0 - smoothstep(0.0, 0.72, max(0.0, NdotL)));
  vec3 sssContrib = uBioSssColor * diffuseColor.rgb * terminatorBand * uBioSssStrength;

  // Backlit thin-tissue translucency (illuminates valves, septa, lung margins from rim key)
  vec3 backScatterDir = normalize(Lrim + N * 0.35);
  float backLight = pow(clamp(dot(V, -backScatterDir), 0.0, 1.0), 3.0);
  float fresnelEdge = 1.0 - abs(dot(N, V));
  vec3 transContrib = uBioSssColor * backLight * uBioTranslucency * (0.32 + 0.68 * fresnelEdge);

  // Dark-field Fresnel edge separation against obsidian void
  float fresnel = pow(1.0 - clamp(abs(dot(N, V)), 0.0, 1.0), uBioFresnelPower);
  vec3 rimContrib = uBioFresnelColor * fresnel * uBioFresnelStrength * (0.45 + 0.95 * max(dot(N, Lrim), 0.0));

  if (!gl_FrontFacing && uBioClipEnabled > 0.5) {
    // Interior cut-cavity fallback shading: calm darker parenchyma tone, prevents harsh white backfaces
    reflectedLight.directDiffuse *= 0.42;
    reflectedLight.indirectDiffuse *= 0.48;
    reflectedLight.directSpecular *= 0.18;
    reflectedLight.indirectSpecular *= 0.18;
    reflectedLight.indirectDiffuse += diffuseColor.rgb * 0.16;
  } else {
    reflectedLight.directDiffuse += sssContrib + transContrib;
    reflectedLight.indirectSpecular += rimContrib;
  }

  // Subtle architectural cut-plane edge contour highlight on clipped geometry
  if (uBioClipEnabled > 0.5) {
    float planeDist = abs(dot(vBioWorldPos, uBioClipPlane.xyz) + uBioClipPlane.w);
    float edgeGlow = 1.0 - smoothstep(0.0, 0.0028, planeDist);
    reflectedLight.indirectDiffuse += mix(diffuseColor.rgb, vec3(0.75, 0.96, 0.92), 0.35) * edgeGlow * 0.42;
  }
}
`;

/**
 * Enhances a pooled MeshPhysicalMaterial with modular biological GLSL shading
 * (approximate SSS wrap, backlit translucency, dark-field Fresnel, world-space micro-detail,
 * and cut-plane interior shading). Shares ONE cached WebGL program across all opaque/interactive
 * biological materials via `customProgramCacheKey`.
 */
export function attachBiologicalShader(
  material: THREE.MeshPhysicalMaterial,
  params: BiologicalShaderParams,
): void {
  const matUniforms = {
    uBioSssColor: { value: params.sssColor.clone() },
    uBioSssWrap: { value: params.sssWrap },
    uBioSssStrength: { value: params.sssStrength },
    uBioTranslucency: { value: params.translucencyStrength },
    uBioFresnelColor: { value: params.fresnelColor.clone() },
    uBioFresnelStrength: { value: params.fresnelStrength },
    uBioFresnelPower: { value: params.fresnelPower },
    uBioMicroScale: { value: params.microScale },
    uBioMicroStrength: { value: params.microStrength },
    uBioGrainPattern: { value: params.grainPattern },
  };

  material.userData.bioUniforms = matUniforms;
  material.customProgramCacheKey = () => 'human_bio_physical_v1';

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uBioKeyLightDir = globalBioShaderUniforms.uBioKeyLightDir;
    shader.uniforms.uBioRimLightDir = globalBioShaderUniforms.uBioRimLightDir;
    shader.uniforms.uBioClipEnabled = globalBioShaderUniforms.uBioClipEnabled;
    shader.uniforms.uBioClipPlane = globalBioShaderUniforms.uBioClipPlane;
    shader.uniforms.uBioQualityLevel = globalBioShaderUniforms.uBioQualityLevel;

    Object.assign(shader.uniforms, matUniforms);

    shader.vertexShader = BIO_VERTEX_DECLARATIONS + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>\n${BIO_VERTEX_BODY}`,
    );

    shader.fragmentShader = BIO_FRAGMENT_DECLARATIONS + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      BIO_FRAGMENT_COLOR_MOD,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_fragment_end>',
      BIO_FRAGMENT_LIGHTING,
    );
  };
}
