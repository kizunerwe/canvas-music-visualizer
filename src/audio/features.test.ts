import { describe, expect, it } from "vitest";
import { getFeatureAt, smoothFrames, type AudioFeatureData } from "./features";

const sampleFeatures: AudioFeatureData = {
  duration: 2,
  fps: 1,
  bandCount: 2,
  frames: [
    { time: 0, low: 0, mid: 0.2, high: 0.1, rms: 0.1, bands: [0, 0.5] },
    { time: 1, low: 1, mid: 0.6, high: 0.9, rms: 0.7, bands: [1, 0.1] }
  ]
};

describe("audio features", () => {
  it("interpolates feature frames at a timestamp", () => {
    const frame = getFeatureAt(sampleFeatures, 0.5);
    expect(frame.low).toBeCloseTo(0.5);
    expect(frame.mid).toBeCloseTo(0.4);
    expect(frame.high).toBeCloseTo(0.5);
    expect(frame.rms).toBeCloseTo(0.4);
    expect(frame.bands[0]).toBeCloseTo(0.5);
    expect(frame.bands[1]).toBeCloseTo(0.3);
  });

  it("clamps timestamps outside the frame range", () => {
    expect(getFeatureAt(sampleFeatures, -1).low).toBe(0);
    expect(getFeatureAt(sampleFeatures, 99).low).toBe(1);
  });

  it("smooths sudden high-band spikes", () => {
    const smoothed = smoothFrames(sampleFeatures.frames, 0.25);
    expect(smoothed[0].high).toBeCloseTo(0.1);
    expect(smoothed[1].high).toBeLessThan(0.9);
    expect(smoothed[1].high).toBeGreaterThan(0.1);
  });
});
