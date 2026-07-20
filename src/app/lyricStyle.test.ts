import { describe, expect, it } from "vitest";
import { getLyricLayerAlpha, mixLyricColor } from "./lyricStyle";

describe("getLyricLayerAlpha", () => {
  it("keeps the base layer stable while only the sweep layer crossfades", () => {
    const before = getLyricLayerAlpha(0.82, 0);
    const middle = getLyricLayerAlpha(0.82, 0.5);
    const after = getLyricLayerAlpha(0.82, 1);

    expect(before.base).toBeCloseTo(middle.base);
    expect(middle.base).toBeCloseTo(after.base);
    expect(before.sweep).toBe(0);
    expect(middle.sweep).toBeCloseTo(0.5);
    expect(after.sweep).toBe(1);
  });
});


describe("mixLyricColor", () => {
  it("moves gradually from the normal lyric color toward deep gray", () => {
    expect(mixLyricColor([112, 124, 146], [20, 22, 28], 0)).toEqual([112, 124, 146]);
    expect(mixLyricColor([112, 124, 146], [20, 22, 28], 0.5)).toEqual([66, 73, 87]);
    expect(mixLyricColor([112, 124, 146], [20, 22, 28], 1)).toEqual([20, 22, 28]);
  });
});
