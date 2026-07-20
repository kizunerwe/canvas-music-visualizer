import { describe, expect, it } from "vitest";
import type { AudioFeatureFrame } from "../audio/features";
import { shapeSpectrumBands } from "./spectrumShape";

function createFeature(overrides: Partial<AudioFeatureFrame> = {}): AudioFeatureFrame {
  return {
    time: 0,
    low: 0.2,
    mid: 0.25,
    high: 0.25,
    rms: 0.3,
    bands: new Array(48).fill(0.2),
    ...overrides
  };
}

describe("shapeSpectrumBands", () => {
  it("keeps quiet frames on a shorter baseline than loud frames", () => {
    const quiet = shapeSpectrumBands(
      createFeature({
        low: 0.05,
        mid: 0.08,
        high: 0.08,
        rms: 0.08,
        bands: new Array(48).fill(0.05)
      }),
      10
    );
    const loud = shapeSpectrumBands(
      createFeature({
        low: 0.9,
        mid: 0.6,
        high: 0.45,
        rms: 0.72,
        bands: new Array(48).fill(0.45)
      }),
      10
    );

    expect(Math.max(...quiet)).toBeLessThan(Math.max(...loud));
    expect(average(quiet)).toBeLessThan(average(loud));
  });

  it("weights broad low-band punch more than a narrow high spike", () => {
    const lowDriven = shapeSpectrumBands(
      createFeature({
        low: 0.92,
        mid: 0.45,
        high: 0.16,
        rms: 0.68,
        bands: [...new Array(16).fill(0.88), ...new Array(32).fill(0.14)]
      }),
      40
    );
    const narrowHighSpike = shapeSpectrumBands(
      createFeature({
        low: 0.14,
        mid: 0.28,
        high: 0.92,
        rms: 0.42,
        bands: [...new Array(39).fill(0.12), 1]
      }),
      40
    );

    expect(average(lowDriven)).toBeGreaterThan(average(narrowHighSpike));
    expect(Math.max(...lowDriven)).toBeGreaterThan(0.7);
  });
});

function average(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}
