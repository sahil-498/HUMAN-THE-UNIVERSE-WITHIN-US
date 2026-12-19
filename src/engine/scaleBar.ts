export interface ScaleBarComputation {
  /** Clean metric physical value in meters (e.g. 0.1 for 10 cm, 1e-9 for 1 nm). */
  physicalMeters: number;
  /** Width of the scale bar on screen in CSS pixels (typically 60..145 px). */
  widthPx: number;
  /** Formatted scientific unit label (e.g., "20 cm", "5 mm", "100 µm", "2 nm"). */
  label: string;
}

const MANTISSAS = [1, 2, 5];

/**
 * Computes a live power-of-10 (1-2-5 series) metric scale reticle calibrated to
 * the exact perspective focal plane distance `distanceWorld`, vertical `fovDeg`,
 * viewport CSS pixel height, and the active scene's `unitMeters` factor.
 */
export function computeScaleBar(
  distanceWorld: number,
  fovDeg: number,
  viewportHeightPx: number,
  unitMeters = 1.0,
  targetMinPx = 60,
  targetMaxPx = 148,
): ScaleBarComputation {
  const safeDist = Math.max(1e-6, distanceWorld);
  const safeHeight = Math.max(120, viewportHeightPx);
  const fovRad = (Math.max(5, Math.min(120, fovDeg)) * Math.PI) / 180;

  const worldVisibleHeight = 2 * safeDist * Math.tan(fovRad / 2);
  const metersPerPixel = (worldVisibleHeight / safeHeight) * unitMeters;
  const idealMeters = metersPerPixel * ((targetMinPx + targetMaxPx) * 0.5);

  const exp = Math.floor(Math.log10(idealMeters));
  let bestMeters = Math.pow(10, exp);
  let bestDiff = Infinity;

  for (let e = exp - 1; e <= exp + 1; e++) {
    const base = Math.pow(10, e);
    for (const m of MANTISSAS) {
      const candidate = m * base;
      const px = candidate / metersPerPixel;
      const inBand = px >= targetMinPx && px <= targetMaxPx;
      const diff = inBand ? Math.abs(px - 96) : Math.abs(px - 96) + 500;
      if (diff < bestDiff) {
        bestDiff = diff;
        bestMeters = candidate;
      }
    }
  }

  const widthPx = Math.max(24, Math.min(220, bestMeters / metersPerPixel));
  return {
    physicalMeters: bestMeters,
    widthPx,
    label: formatMetricLength(bestMeters),
  };
}

export function formatMetricLength(meters: number): string {
  if (meters >= 1) {
    return `${trimFloat(meters)} m`;
  }
  if (meters >= 1e-2) {
    return `${trimFloat(meters * 100)} cm`;
  }
  if (meters >= 1e-3) {
    return `${trimFloat(meters * 1e3)} mm`;
  }
  if (meters >= 1e-6) {
    return `${trimFloat(meters * 1e6)} µm`;
  }
  if (meters >= 1e-9) {
    return `${trimFloat(meters * 1e9)} nm`;
  }
  return `${trimFloat(meters * 1e10)} Å`;
}

function trimFloat(val: number): string {
  const rounded = Number(val.toPrecision(3));
  return String(rounded);
}
