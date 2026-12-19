import { expect, it } from 'vitest';
import { Plane } from 'three';
import { getTissueMaterialSet } from '../../src/engine/tissueMaterials';

it('keeps tissue color and clipping intact while concentrating hover light near the silhouette', () => {
  const planes = [new Plane()];
  for (const tissue of ['myocardium', 'bone', 'artery', 'vein'] as const) {
    const set = getTissueMaterialSet('#a34f59', 0.49, planes, tissue);
    const { hover, opaque, selected } = set;
    expect(hover.color.equals(opaque.color)).toBe(true);
    expect(hover.color.equals(selected.color)).toBe(false);
    expect(hover.clippingPlanes).toBe(planes);
    expect(hover.customProgramCacheKey()).toBe(opaque.customProgramCacheKey());

    const uniforms = hover.userData.bioUniforms;
    const gain = uniforms.uBioFresnelStrength.value;
    const power = uniforms.uBioFresnelPower.value;
    // The shader weights the rim by (1 - |N · V|)^power before directional lighting.
    expect(gain * 0.9 ** power).toBeGreaterThan(selected.userData.bioUniforms.uBioFresnelStrength.value);
    expect(gain * 0.25 ** power).toBeLessThan(0.04);
    expect(getTissueMaterialSet('#a34f59', 0.49, null, tissue).hover).toBe(hover);
    expect(hover.clippingPlanes).toBeNull();
  }
});
