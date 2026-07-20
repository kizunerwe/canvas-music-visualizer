import { describe, expect, it } from "vitest";
import { buildLyricTrack } from "./scroll";
import type { LyricLine } from "./lrc";

const lines: LyricLine[] = [
  { time: 0, text: "A" },
  { time: 10, text: "B" },
  { time: 20, text: "C" }
];

const options = {
  centerY: 100,
  lineGap: 40,
  transitionDuration: 4,
  visibleRadius: 2
};

describe("buildLyricTrack", () => {
  it("fades the first lyric in before the first sung token", () => {
    const introLines: LyricLine[] = [
      { time: 1.25, text: "Intro", sourceId: "intro", tokens: [{ text: "Intro", start: 1.25, end: 2, duration: 0.75 }] },
      { time: 6, text: "Next", sourceId: "next", tokens: [{ text: "Next", start: 6, end: 7, duration: 1 }] }
    ];

    const start = buildLyricTrack(introLines, 0, options);
    const middle = buildLyricTrack(introLines, 0.7, options);
    const beforeBoundary = buildLyricTrack(introLines, 1.25 - 0.000001, options);
    const boundary = buildLyricTrack(introLines, 1.25, options);
    const recovered = buildLyricTrack(introLines, 1.65, options);

    expect(start.interlude.phase).toBe("enter");
    expect(start.items[0].opacity).toBe(0);
    expect(middle.items[0].opacity).toBeGreaterThan(start.items[0].opacity);
    expect(middle.items[0].y).toBeGreaterThan(options.centerY);
    expect(boundary.items[0].opacity).toBeCloseTo(beforeBoundary.items[0].opacity, 2);
    expect(boundary.items[0].highlightMix).toBe(0);
    expect(recovered.items[0].highlightMix).toBeCloseTo(1, 5);
  });

  it("hits every unique lyric timestamp at its exact integer index", () => {
    expect(buildLyricTrack(lines, 0, options).virtualIndex).toBe(0);
    expect(buildLyricTrack(lines, 10, options).virtualIndex).toBe(1);
    expect(buildLyricTrack(lines, 20, options).virtualIndex).toBe(2);
  });

  it("moves continuously throughout ordinary lyric intervals", () => {
    const shortLines: LyricLine[] = [
      { time: 0, text: "A" },
      { time: 4, text: "B" }
    ];
    const samples = [1, 2, 3].map((time) => buildLyricTrack(shortLines, time, options).virtualIndex);

    expect(samples[0]).toBeGreaterThan(0);
    expect(samples[1]).toBeGreaterThan(samples[0]);
    expect(samples[2]).toBeGreaterThan(samples[1]);
    expect(samples[2]).toBeLessThan(1);
  });

  it("uses at most the final four seconds of very long intervals", () => {
    expect(buildLyricTrack(lines, 5.99, options).virtualIndex).toBe(0);
    expect(buildLyricTrack(lines, 7, options).virtualIndex).toBeGreaterThan(0);
    expect(buildLyricTrack(lines, 9, options).virtualIndex).toBeGreaterThan(0.5);
  });

  it("is monotone and never overshoots an interval", () => {
    let previous = 0;
    for (let time = 0; time <= 10; time += 0.05) {
      const virtualIndex = buildLyricTrack(lines, time, options).virtualIndex;
      expect(virtualIndex).toBeGreaterThanOrEqual(previous - 1e-10);
      expect(virtualIndex).toBeGreaterThanOrEqual(0);
      expect(virtualIndex).toBeLessThanOrEqual(1);
      previous = virtualIndex;
    }
  });

  it("keeps velocity continuous at lyric timestamps", () => {
    const epsilon = 0.001;
    const before = buildLyricTrack(lines, 10 - epsilon, options).virtualIndex;
    const boundary = buildLyricTrack(lines, 10, options).virtualIndex;
    const after = buildLyricTrack(lines, 10 + epsilon, options).virtualIndex;
    const incomingVelocity = (boundary - before) / epsilon;
    const outgoingVelocity = (after - boundary) / epsilon;

    expect(incomingVelocity).toBeLessThan(0.001);
    expect(outgoingVelocity).toBeLessThan(0.001);
    expect(Math.abs(incomingVelocity - outgoingVelocity)).toBeLessThan(0.001);
  });

  it("crossfades lyric highlight identity around a timestamp boundary", () => {
    const before = buildLyricTrack(lines, 9.82, options);
    const boundary = buildLyricTrack(lines, 10, options);
    const after = buildLyricTrack(lines, 10.18, options);

    expect(before.items.find((item) => item.line.text === "A")?.highlightMix).toBeCloseTo(1, 2);
    expect(before.items.find((item) => item.line.text === "B")?.highlightMix).toBeCloseTo(0, 2);
    expect(boundary.items.find((item) => item.line.text === "A")?.highlightMix).toBeCloseTo(0.5, 2);
    expect(boundary.items.find((item) => item.line.text === "B")?.highlightMix).toBeCloseTo(0.5, 2);
    expect(after.items.find((item) => item.line.text === "A")?.highlightMix).toBeCloseTo(0, 2);
    expect(after.items.find((item) => item.line.text === "B")?.highlightMix).toBeCloseTo(1, 2);
  });

  it("keeps visual identity on the active line while positions move", () => {
    const moving = buildLyricTrack(lines, 8, options);
    const current = moving.items.find((item) => item.line.text === "A")!;
    const next = moving.items.find((item) => item.line.text === "B")!;

    expect(moving.virtualIndex).toBeGreaterThan(0);
    expect(current.highlightMix).toBe(1);
    expect(next.highlightMix).toBe(0);
    expect(current.fontSize).toBeGreaterThan(next.fontSize);
    expect(current.opacity).toBeGreaterThan(next.opacity);
  });

  it("hands visual emphasis over with the existing highlight transition", () => {
    const boundary = buildLyricTrack(lines, 10, options);
    const previous = boundary.items.find((item) => item.line.text === "A")!;
    const current = boundary.items.find((item) => item.line.text === "B")!;

    expect(previous.highlightMix).toBeCloseTo(0.5, 5);
    expect(current.highlightMix).toBeCloseTo(0.5, 5);
    expect(previous.fontSize).toBeCloseTo(current.fontSize, 5);
    expect(previous.opacity).toBeCloseTo(current.opacity, 5);
    expect(previous.weight).toBeCloseTo(current.weight, 5);
  });

  it("keeps the neighboring lyrics readable while the current line is active", () => {
    const active = buildLyricTrack(lines, 10.2, options);
    const previous = active.items.find((item) => item.line.text === "A");
    const next = active.items.find((item) => item.line.text === "C");

    expect(previous?.opacity).toBeGreaterThan(0.34);
    expect(next?.opacity).toBeGreaterThan(0.34);
  });

  it("uses karaoke token timing when the current line has per-token data", () => {
    const karaokeLines: LyricLine[] = [
      {
        time: 0,
        text: "AB",
        tokens: [
          { text: "A", start: 0, end: 1, duration: 1 },
          { text: "B", start: 1, end: 2, duration: 1 }
        ]
      },
      { time: 4, text: "C" }
    ];

    const track = buildLyricTrack(karaokeLines, 1.5, options);

    expect(track.progress).toBeCloseTo(0.75, 5);
  });

  it("handles repeated and extremely close timestamps without invalid positions", () => {
    const crowdedLines: LyricLine[] = [
      { time: 0, text: "A" },
      { time: 1, text: "B" },
      { time: 1, text: "C" },
      { time: 1.000001, text: "D" }
    ];

    for (const time of [0.999999, 1, 1.0000005, 1.000001]) {
      const track = buildLyricTrack(crowdedLines, time, options);
      expect(Number.isFinite(track.virtualIndex)).toBe(true);
      expect(track.items.every((item) => Number.isFinite(item.y))).toBe(true);
    }
    expect(buildLyricTrack(crowdedLines, 1, options).virtualIndex).toBe(2);
  });

  it("does not treat a long pause inside one original LRC line as an interlude", () => {
    const sameSource: LyricLine[] = [
      { time: 28.858, text: "Bright morning", sourceId: "line-1", sourceTime: 28.858, tokens: [{ text: "morning", start: 29.5, end: 30.3, duration: 0.8 }] },
      { time: 40.984, text: "say hello", sourceId: "line-1", sourceTime: 28.858, tokens: [{ text: "say", start: 40.984, end: 41.3, duration: 0.316 }] }
    ];

    expect(buildLyricTrack(sameSource, 36, options).interlude.phase).toBe("normal");
    expect(buildLyricTrack(sameSource, 36, options).items.length).toBeGreaterThan(0);
  });

  it("runs hold, dim, exit, empty, and pre-entry phases across a true long interlude", () => {
    const interludeLines: LyricLine[] = [
      { time: 10, text: "A", sourceId: "line-a", tokens: [{ text: "A", start: 10, end: 12, duration: 2 }] },
      { time: 22, text: "B", sourceId: "line-b", tokens: [{ text: "B", start: 22, end: 23, duration: 1 }] }
    ];

    const hold = buildLyricTrack(interludeLines, 12.5, options);
    const dim = buildLyricTrack(interludeLines, 13, options);
    const exit = buildLyricTrack(interludeLines, 13.7, options);
    const empty = buildLyricTrack(interludeLines, 17, options);
    const enteringStart = buildLyricTrack(interludeLines, 20.4, options);
    const enteringMiddle = buildLyricTrack(interludeLines, 21.75, options);
    const enteringReady = buildLyricTrack(interludeLines, 21.999, options);
    const boundary = buildLyricTrack(interludeLines, 22, options);

    expect(hold.interlude.phase).toBe("hold");
    expect(hold.items.find((item) => item.line.text === "A")?.highlightMix).toBe(1);
    expect(dim.interlude.phase).toBe("dim");
    expect(dim.items.find((item) => item.line.text === "A")?.highlightMix).toBeGreaterThan(0);
    expect(dim.items.find((item) => item.line.text === "A")?.highlightMix).toBeLessThan(1);
    expect(dim.items.find((item) => item.line.text === "A")?.dimMix).toBeGreaterThan(0);
    expect(exit.interlude.phase).toBe("exit");
    expect(exit.items.every((item) => item.opacity < hold.items.find((held) => held.index === item.index)!.opacity)).toBe(true);
    expect(exit.items.find((item) => item.line.text === "A")!.y).toBeLessThan(options.centerY);
    expect(empty.interlude.phase).toBe("empty");
    expect(empty.interlude.startedAt).toBeCloseTo(14.1);
    expect(empty.interlude.endsAt).toBeCloseTo(20.4);
    expect(empty.items).toEqual([]);
    expect(enteringStart.interlude.phase).toBe("enter");
    expect(enteringStart.items).toHaveLength(1);
    expect(enteringStart.items[0].line.text).toBe("B");
    expect(enteringStart.items[0].opacity).toBeCloseTo(0);
    expect(enteringStart.items[0].y).toBeCloseTo(options.centerY + 20);
    expect(enteringMiddle.items[0].opacity).toBeGreaterThan(0);
    expect(enteringMiddle.items[0].y).toBeLessThan(options.centerY + 20);
    expect(enteringReady.items[0].y).toBeCloseTo(options.centerY);
    expect(boundary.items.find((item) => item.line.text === "B")?.y).toBeCloseTo(options.centerY);
    expect(boundary.current?.text).toBe("B");
  });

  it("keeps the incoming lyric visually continuous at a long-interlude boundary", () => {
    const interludeLines: LyricLine[] = [
      { time: 10, text: "A", sourceId: "line-a", tokens: [{ text: "A", start: 10, end: 12, duration: 2 }] },
      { time: 22, text: "B", sourceId: "line-b", tokens: [{ text: "B", start: 22.004, end: 23, duration: 0.996 }] }
    ];
    const epsilon = 0.000001;
    const before = buildLyricTrack(interludeLines, 22.004 - epsilon, options);
    const atBoundary = buildLyricTrack(interludeLines, 22.004, options);
    const beforeItem = before.items.find((item) => item.line.text === "B")!;
    const boundaryItem = atBoundary.items.find((item) => item.line.text === "B")!;

    expect(before.interlude.phase).toBe("enter");
    expect(atBoundary.interlude.phase).toBe("normal");
    expect(Math.abs(before.virtualIndex - atBoundary.virtualIndex)).toBeLessThan(0.001);
    expect(Math.abs(beforeItem.y - boundaryItem.y)).toBeLessThan(0.5);
    expect(Math.abs(beforeItem.opacity - boundaryItem.opacity)).toBeLessThan(0.02);
    expect(Math.abs(beforeItem.fontSize - boundaryItem.fontSize)).toBeLessThan(1);
    expect(Math.abs(beforeItem.weight - boundaryItem.weight)).toBeLessThan(10);
    expect(Math.abs(beforeItem.shadowBlur - boundaryItem.shadowBlur)).toBeLessThan(1);
  });


  it("only reveals the incoming lyric during the final half-second before its first token", () => {
    const tokenStart = 22.004;
    const interludeLines: LyricLine[] = [
      { time: 10, text: "A", sourceId: "line-a", tokens: [{ text: "A", start: 10, end: 12, duration: 2 }] },
      { time: 22, text: "B", sourceId: "line-b", tokens: [{ text: "B", start: tokenStart, end: 23, duration: 0.996 }] }
    ];

    const hidden = buildLyricTrack(interludeLines, tokenStart - 0.6, options).items[0];
    const fading = buildLyricTrack(interludeLines, tokenStart - 0.25, options).items[0];

    expect(hidden.opacity).toBeCloseTo(0, 6);
    expect(fading.opacity).toBeGreaterThan(0);
    expect(fading.opacity).toBeLessThan(0.38);
  });

  it("keeps long-interlude highlight at zero before token start and raises it monotonically after", () => {
    const tokenStart = 22.004;
    const interludeLines: LyricLine[] = [
      { time: 10, text: "A", sourceId: "line-a", tokens: [{ text: "A", start: 10, end: 12, duration: 2 }] },
      { time: 22, text: "B", sourceId: "line-b", tokens: [{ text: "B", start: tokenStart, end: 23, duration: 0.996 }] },
      { time: 30, text: "C", sourceId: "line-c", tokens: [{ text: "C", start: 30, end: 31, duration: 1 }] }
    ];
    const sampleTimes = [tokenStart - 0.25, tokenStart - 0.001, tokenStart, tokenStart + 0.1, tokenStart + 0.2, tokenStart + 0.4];
    const mixes = sampleTimes.map((time) => buildLyricTrack(interludeLines, time, options).items.find((item) => item.line.text === "B")!.highlightMix);

    expect(mixes.slice(0, 3)).toEqual([0, 0, 0]);
    for (let index = 1; index < mixes.length; index += 1) {
      expect(mixes[index]).toBeGreaterThanOrEqual(mixes[index - 1]);
    }
    expect(mixes.at(-1)).toBeCloseTo(1, 5);
  });

  it("keeps entry geometry continuous and fades neighboring lines in after token start", () => {
    const tokenStart = 22.004;
    const epsilon = 0.000001;
    const interludeLines: LyricLine[] = [
      { time: 10, text: "A", sourceId: "line-a", tokens: [{ text: "A", start: 10, end: 12, duration: 2 }] },
      { time: 22, text: "B", sourceId: "line-b", tokens: [{ text: "B", start: tokenStart, end: 23, duration: 0.996 }] },
      { time: 30, text: "C", sourceId: "line-c", tokens: [{ text: "C", start: 30, end: 31, duration: 1 }] }
    ];
    const before = buildLyricTrack(interludeLines, tokenStart - epsilon, options);
    const boundary = buildLyricTrack(interludeLines, tokenStart, options);
    const after = buildLyricTrack(interludeLines, tokenStart + 0.2, options);
    const beforeCurrent = before.items.find((item) => item.line.text === "B")!;
    const boundaryCurrent = boundary.items.find((item) => item.line.text === "B")!;
    const boundaryNeighbor = boundary.items.find((item) => item.line.text === "A")!;
    const afterNeighbor = after.items.find((item) => item.line.text === "A")!;

    expect(Math.abs(beforeCurrent.y - boundaryCurrent.y)).toBeLessThan(0.01);
    expect(Math.abs(beforeCurrent.opacity - boundaryCurrent.opacity)).toBeLessThan(0.01);
    expect(Math.abs(beforeCurrent.fontSize - boundaryCurrent.fontSize)).toBeLessThan(0.01);
    expect(Math.abs(beforeCurrent.weight - boundaryCurrent.weight)).toBeLessThan(0.01);
    expect(boundaryNeighbor.opacity).toBeCloseTo(0, 6);
    expect(afterNeighbor.opacity).toBeGreaterThan(boundaryNeighbor.opacity);
    expect(afterNeighbor.opacity).toBeLessThan(0.38);
  });
  it("fades the final tokenized lyric after the song-ending hold", () => {
    const endingLines: LyricLine[] = [{ time: 10, text: "Last", sourceId: "last", tokens: [{ text: "Last", start: 10, end: 12, duration: 2 }] }];

    expect(buildLyricTrack(endingLines, 12.7, options).interlude.phase).toBe("ending-hold");
    const exiting = buildLyricTrack(endingLines, 13.25, options);
    expect(exiting.interlude.phase).toBe("ending-exit");
    expect(exiting.items[0].dimMix).toBeGreaterThan(0);
    expect(exiting.items[0].dimMix).toBeLessThan(1);
    expect(exiting.items[0].highlightMix).toBeGreaterThan(0);
    expect(exiting.items[0].opacity).toBeLessThan(1);
    expect(exiting.items[0].y).toBeLessThan(options.centerY);
    const rest = buildLyricTrack(endingLines, 14, options);
    expect(rest.interlude.phase).toBe("ending-empty");
    expect(rest.items).toEqual([]);
    expect(rest.interlude.progress).toBeGreaterThan(0);
    expect(buildLyricTrack(endingLines, 15, options).interlude.progress).toBe(1);
  });

  it("keeps ordinary gaps and untokenized lyrics on the existing scroll model", () => {
    const shortGap: LyricLine[] = [
      { time: 0, text: "A", sourceId: "a", tokens: [{ text: "A", start: 0, end: 2, duration: 2 }] },
      { time: 7.9, text: "B", sourceId: "b", tokens: [{ text: "B", start: 7.9, end: 8.5, duration: 0.6 }] }
    ];
    const mediumGap: LyricLine[] = [
      { time: 0, text: "A", sourceId: "a", tokens: [{ text: "A", start: 0, end: 2, duration: 2 }] },
      { time: 11.8, text: "B", sourceId: "b", tokens: [{ text: "B", start: 11.8, end: 12.4, duration: 0.6 }] }
    ];
    const untokenized: LyricLine[] = [{ time: 0, text: "A" }, { time: 20, text: "B" }];

    expect(buildLyricTrack(shortGap, 4, options).interlude.phase).toBe("normal");
    expect(buildLyricTrack(shortGap, 4, options).items.length).toBeGreaterThan(0);
    expect(buildLyricTrack(mediumGap, 6, options).interlude.phase).toBe("normal");
    expect(buildLyricTrack(mediumGap, 6, options).items.length).toBeGreaterThan(0);
    expect(buildLyricTrack(untokenized, 10, options).interlude.phase).toBe("normal");
    expect(buildLyricTrack(untokenized, 10, options).items.length).toBeGreaterThan(0);
  });
});
