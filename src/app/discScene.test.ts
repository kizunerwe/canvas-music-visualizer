import { describe, expect, it } from "vitest";
import type { AudioFeatureFrame } from "../audio/features";
import { getDiscSceneState } from "./discScene";

function createFeature(overrides: Partial<AudioFeatureFrame> = {}): AudioFeatureFrame {
  return {
    time: 0,
    low: 0.2,
    mid: 0.3,
    high: 0.25,
    rms: 0.35,
    bands: new Array(48).fill(0.2),
    ...overrides
  };
}

describe("getDiscSceneState", () => {
  it("keeps the artwork slower than the record layers while still rotating", () => {
    const state = getDiscSceneState(createFeature(), 60);

    expect(state.artRotation).toBeGreaterThan(3);
    expect(state.recordRotation).toBeGreaterThan(30);
    expect(Math.abs(state.sheenRotation)).toBeGreaterThan(20);
  });

  it("keeps rotation independent from audio energy while preserving breathing scale", () => {
    const quiet = getDiscSceneState(createFeature({ low: 0.05, mid: 0.1, rms: 0.08 }), 12);
    const energetic = getDiscSceneState(createFeature({ low: 0.95, mid: 0.9, rms: 0.92 }), 12);

    expect(energetic.artRotation).toBe(quiet.artRotation);
    expect(energetic.recordRotation).toBe(quiet.recordRotation);
    expect(energetic.sheenRotation).toBe(quiet.sheenRotation);
    expect(energetic.scale).toBeGreaterThan(quiet.scale);
    expect(energetic.glowAlpha).toBeGreaterThan(quiet.glowAlpha);
    expect(energetic.haloPulse).toBeGreaterThan(quiet.haloPulse);
  });
});
