import {
  CubeTexture, DataTexture, HalfFloatType, LinearMipmapLinearFilter, LinearSRGBColorSpace,
} from 'three';

const size = 256;
const levels = 6;
const faceCount = 6;
const rgbaChannels = 4;

/** Pre-filtered RoomEnvironment from scripts/bake-nocturne-room.mjs. */
export async function loadStudioEnvironment(signal: AbortSignal): Promise<CubeTexture> {
  const response = await fetch('/assets/nocturne-room-256.rgba16f.gz', { signal });
  if (!response.ok || !response.body) throw new Error('Nocturne reflection map unavailable');
  const decompressed = response.body.pipeThrough(new DecompressionStream('gzip'));
  const pixels = new Uint16Array(await new Response(decompressed).arrayBuffer());
  const expected = Array.from({ length: levels }, (_, mip) => (size >> mip) ** 2)
    .reduce((sum, texels) => sum + texels, 0) * faceCount * rgbaChannels;
  if (pixels.length !== expected) throw new Error('Invalid Nocturne reflection map length');

  const mips: CubeTexture[] = [];
  let offset = 0;
  for (let mip = 0; mip < levels; mip++) {
    const width = size >> mip;
    const length = width * width * rgbaChannels;
    const image = [];
    for (let face = 0; face < faceCount; face++) {
      image.push(new DataTexture(pixels.subarray(offset, offset + length), width, width));
      offset += length;
    }
    mips.push(new CubeTexture(image));
  }

  const texture = mips[0]!;
  texture.name = 'Nocturne RoomEnvironment PMREM';
  texture.mipmaps = mips.slice(1);
  texture.type = HalfFloatType;
  texture.colorSpace = LinearSRGBColorSpace;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = false;
  texture.isPMREMTexture = true;
  texture.needsUpdate = true;
  return texture;
}
