import type { AudioFeatureFrame } from "../audio/features";

export function shapeSpectrumBands(feature: AudioFeatureFrame, time: number): number[] {
  const source = feature.bands.length > 0 ? feature.bands : new Array(48).fill(feature.mid);
  const globalPunch = clamp01(feature.low * 0.58 + feature.mid * 0.2 + feature.rms * 0.34);
  const quietFloor = 0.05 + globalPunch * 0.08;

  return source.map((rawBand, index) => {
    const band = clamp01(rawBand);
    const normalizedIndex = source.length <= 1 ? 0 : index / (source.length - 1);
    const lowWeight = 1 - normalizedIndex;
    const midWeight = 1 - Math.abs(normalizedIndex - 0.5) * 2;
    const highWeight = normalizedIndex;
    const emphasis =
      feature.low * (0.72 * lowWeight) +
      feature.mid * (0.28 + 0.22 * midWeight) +
      feature.high * (0.1 + 0.24 * highWeight);
    const spread = Math.pow(band, 0.74) * (0.48 + globalPunch * 0.52 + emphasis * 0.36);
    const movement = Math.sin(time * (1.4 + normalizedIndex * 0.7) + index * 0.52) * 0.018;
    return clamp01(quietFloor + spread + movement);
  });
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}
