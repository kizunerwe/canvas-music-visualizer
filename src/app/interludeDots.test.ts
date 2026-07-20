import { describe, expect, it } from "vitest";
import { getInterludeDots } from "./interludeDots";
import type { LyricInterludeState } from "../lyrics/scroll";

const emptyState: LyricInterludeState = {
  phase: "empty",
  progress: 1,
  startedAt: 14.1,
  endsAt: 20.4
};

describe("getInterludeDots", () => {
  it("shows exactly four dots only during an empty interlude", () => {
    expect(getInterludeDots(emptyState, 15)).toHaveLength(4);
    expect(getInterludeDots({ phase: "normal", progress: 0 }, 15)).toEqual([]);
    expect(getInterludeDots({ phase: "exit", progress: 0.5 }, 15)).toEqual([]);
    expect(getInterludeDots({ phase: "enter", progress: 0.1 }, 20.5)).toEqual([]);
    expect(getInterludeDots({ phase: "ending-empty", progress: 1, startedAt: 14.1 }, 15)).toEqual([]);
  });

  it("is deterministic and offsets neighboring breathing phases", () => {
    const first = getInterludeDots(emptyState, 16.25);
    const repeated = getInterludeDots(emptyState, 16.25);

    expect(repeated).toEqual(first);
    expect(new Set(first.map((dot) => dot.radius.toFixed(4))).size).toBeGreaterThan(1);
    expect(first[1].x - first[0].x).toBeGreaterThanOrEqual(28);
    expect(first[1].x - first[0].x).toBeLessThanOrEqual(36);
  });

  it("fades in after the lyric exit instead of appearing abruptly", () => {
    const start = getInterludeDots(emptyState, emptyState.startedAt!);
    const middle = getInterludeDots(emptyState, emptyState.startedAt! + 0.18);
    const visible = getInterludeDots(emptyState, emptyState.startedAt! + 0.4);

    expect(start.every((dot) => dot.opacity === 0)).toBe(true);
    expect(middle[0].opacity).toBeGreaterThan(0);
    expect(visible[0].opacity).toBeGreaterThan(middle[0].opacity);
  });

  it("turns dots off from left to right before lyric entry", () => {
    const early = getInterludeDots(emptyState, 19.3);
    const later = getInterludeDots(emptyState, 19.8);
    const finished = getInterludeDots(emptyState, emptyState.endsAt!);

    expect(early[0].opacity).toBeLessThan(early[3].opacity);
    expect(later[0].opacity).toBe(0);
    expect(later[3].opacity).toBeGreaterThan(0);
    expect(finished.every((dot) => dot.opacity === 0)).toBe(true);
  });
});
