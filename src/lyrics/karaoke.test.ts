import { describe, expect, it } from "vitest";
import type { LyricLine } from "./lrc";
import { getKaraokeHighlight, getKaraokeLineProgress, mergeKaraokeLines, parseKaraokeJson } from "./karaoke";

const karaokeJson = JSON.stringify([
  { start: 12.5, text: "Hello", tokens: [{ text: "He", start: 12.5, duration: 0.5 }, { text: "llo", start: 13.0, duration: 1.0 }] }
]);

describe("parseKaraokeJson", () => {
  it("parses per-token timing from karaoke JSON", () => {
    expect(parseKaraokeJson(karaokeJson)).toEqual([
      { start: 12.5, text: "Hello", tokens: [{ text: "He", start: 12.5, end: 13.0, duration: 0.5 }, { text: "llo", start: 13.0, end: 14.0, duration: 1.0 }] }
    ]);
  });
});

describe("mergeKaraokeLines", () => {
  it("attaches karaoke tokens to matching lyric lines", () => {
    const lines: LyricLine[] = [{ time: 12.5, text: "Hello" }];
    expect(mergeKaraokeLines(lines, parseKaraokeJson(karaokeJson))).toEqual([
      { time: 12.5, text: "Hello", tokens: [{ text: "He", start: 12.5, end: 13.0, duration: 0.5 }, { text: "llo", start: 13.0, end: 14.0, duration: 1.0 }] }
    ]);
  });

  it("matches karaoke lines after timed metadata rows shift the LRC indexes", () => {
    const lines: LyricLine[] = [{ time: 0.1, text: "Title: Demo Song" }, { time: 0.2, text: "Lyrics: Demo Lyricist" }, { time: 12.5, text: "Hello" }];
    expect(mergeKaraokeLines(lines, parseKaraokeJson(karaokeJson))).toEqual([
      { time: 0.1, text: "Title: Demo Song" },
      { time: 0.2, text: "Lyrics: Demo Lyricist" },
      { time: 12.5, text: "Hello", tokens: [{ text: "He", start: 12.5, end: 13.0, duration: 0.5 }, { text: "llo", start: 13.0, end: 14.0, duration: 1.0 }] }
    ]);
  });

  it("splits one lyric line into multiple display lines when there is a long silent gap", () => {
    const lines: LyricLine[] = [{ time: 28.858, text: "Bright morning say hello", sourceId: "line-1", sourceTime: 28.858 }];
    expect(mergeKaraokeLines(lines, [{
      start: 28.858,
      text: "Bright morning say hello",
      tokens: [
        { text: "Bright", start: 28.858, end: 29.5, duration: 0.642 },
        { text: " ", start: 29.5, end: 29.5, duration: 0 },
        { text: "morning", start: 29.5, end: 30.3, duration: 0.8 },
        { text: " ", start: 30.3, end: 30.3, duration: 0 },
        { text: "say", start: 40.984, end: 41.3, duration: 0.316 },
        { text: " ", start: 41.3, end: 41.3, duration: 0 },
        { text: "hello", start: 41.3, end: 42.0, duration: 0.7 }
      ]
    }])).toEqual([
      { time: 28.858, text: "Bright morning", tokens: [{ text: "Bright", start: 28.858, end: 29.5, duration: 0.642 }, { text: " ", start: 29.5, end: 29.5, duration: 0 }, { text: "morning", start: 29.5, end: 30.3, duration: 0.8 }] },
      { time: 40.984, text: "say hello", tokens: [{ text: "say", start: 40.984, end: 41.3, duration: 0.316 }, { text: " ", start: 41.3, end: 41.3, duration: 0 }, { text: "hello", start: 41.3, end: 42.0, duration: 0.7 }] }
    ]);
  });

  it("keeps source ownership on ordinary unsplit karaoke lines", () => {
    const [first, second] = mergeKaraokeLines([{ time: 10, text: "A" }, { time: 22, text: "B" }], [
      { start: 10, text: "A", tokens: [{ text: "A", start: 10, end: 12, duration: 2 }] },
      { start: 22, text: "B", tokens: [{ text: "B", start: 22, end: 23, duration: 1 }] }
    ]);
    expect(first.sourceId).toBeDefined();
    expect(second.sourceId).toBeDefined();
    expect(first.sourceId).not.toBe(second.sourceId);
  });

  it("keeps every split display segment attached to its original LRC line", () => {
    const [first, second] = mergeKaraokeLines([{ time: 10, text: "A B", sourceId: "original", sourceTime: 10 }], [{
      start: 10,
      text: "A B",
      tokens: [{ text: "A", start: 10, end: 10.5, duration: 0.5 }, { text: " ", start: 10.5, end: 10.5, duration: 0 }, { text: "B", start: 19, end: 19.5, duration: 0.5 }]
    }]);
    expect(first.sourceId).toBe("original");
    expect(second.sourceId).toBe("original");
    expect(first.sourceTime).toBe(10);
    expect(second.sourceTime).toBe(10);
  });
});

describe("getKaraokeLineProgress", () => {
  it("uses token timing instead of evenly spreading progress across the whole line", () => {
    const line: LyricLine = { time: 12.5, text: "Hello", tokens: [{ text: "He", start: 12.5, end: 13.0, duration: 0.5 }, { text: "llo", start: 13.0, end: 14.0, duration: 1.0 }] };
    expect(getKaraokeLineProgress(line, 12.75, 15)).toBeCloseTo(0.2, 5);
    expect(getKaraokeLineProgress(line, 13.5, 15)).toBeCloseTo(0.7, 5);
    expect(getKaraokeLineProgress(line, 14.0, 15)).toBeCloseTo(1, 5);
  });
});

describe("getKaraokeSweepWidth", () => {
  it("moves continuously inside a token and never retreats across token boundaries", async () => {
    const karaokeModule = await import("./karaoke");
    const getSweepWidth = karaokeModule.getKaraokeSweepWidth as (completedWidth: number, activeWidth: number, activeProgress: number) => number;
    expect(getSweepWidth(42, 51, 0.25)).toBeCloseTo(54.75);
    expect(getSweepWidth(42, 51, 0.75)).toBeCloseTo(80.25);
    expect(getSweepWidth(0, 42, 0.999)).toBeLessThanOrEqual(getSweepWidth(42, 51, 0.001));
  });
});

describe("getKaraokeHighlight", () => {
  it("returns the active token and partial progress for per-token highlighting", () => {
    const line: LyricLine = { time: 12.5, text: "Hello", tokens: [{ text: "He", start: 12.5, end: 13.0, duration: 0.5 }, { text: "llo", start: 13.0, end: 14.0, duration: 1.0 }] };
    expect(getKaraokeHighlight(line, 13.5)).toEqual({ completedText: "He", activeText: "llo", activeProgress: 0.5, pendingText: "" });
  });

  it("keeps the unsung tail separate so the renderer can dim it", () => {
    const line: LyricLine = { time: 28.858, text: "Bright morning", tokens: [{ text: "Bright", start: 28.858, end: 29.5, duration: 0.642 }, { text: " ", start: 29.5, end: 29.5, duration: 0 }, { text: "morning", start: 29.5, end: 30.3, duration: 0.8 }] };
    expect(getKaraokeHighlight(line, 29.7)).toEqual({ completedText: "Bright ", activeText: "morning", activeProgress: expect.any(Number), pendingText: "" });
  });
});
