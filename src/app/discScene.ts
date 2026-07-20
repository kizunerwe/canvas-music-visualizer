import type { AudioFeatureFrame } from "../audio/features";

export interface DiscSceneState {
  artRotation: number;
  recordRotation: number;
  sheenRotation: number;
  scale: number;
  glowAlpha: number;
  haloPulse: number;
}

export function getDiscSceneState(feature: AudioFeatureFrame, time: number): DiscSceneState {
  const low = clamp01(feature.low);
  const mid = clamp01(feature.mid);
  const rms = clamp01(feature.rms);

  return {
    artRotation: time * 0.056 + Math.sin(time * 0.12) * 0.02,
    recordRotation: time * 0.6,
    sheenRotation: -time * 0.38 + Math.sin(time * 0.45) * 0.06,
    scale: 1 + low * 0.02 + rms * 0.008 + Math.sin(time * 0.55) * 0.003,
    glowAlpha: 0.34 + low * 0.34 + rms * 0.12,
    haloPulse: 0.16 + low * 0.22 + mid * 0.08
  };
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}
