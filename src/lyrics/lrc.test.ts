import { describe, expect, it } from "vitest";
import { filterDisplayLyrics, findLyricWindow, parseLrc } from "./lrc";

describe("parseLrc", () => {
  it("parses minute timestamps into seconds", () => {
    const lines = parseLrc("[00:00.76]Sample lyric line");
    expect(lines).toEqual([{ time: 0.76, text: "Sample lyric line" }]);
  });

  it("parses hour timestamps and ignores metadata rows", () => {
    const lines = parseLrc("[ar:Demo Artist]\n[01:02:03.45]Hello, demo song");
    expect(lines).toEqual([{ time: 3723.45, text: "Hello, demo song" }]);
  });

  it("filters timed song credits out of the scrolling lyric track", () => {
    const lines = parseLrc(
      "[00:00.00]Title: Demo Song\n" +
      "[00:00.45]Lyrics: Demo Lyricist\n" +
      "[00:00.58]Composer: Demo Composer\n" +
      "[00:00.89]Arranger: Demo Arranger\n" +
      "[00:01.07]Producer: Demo Producer\n" +
      "[00:01.26]Sample lyric line"
    );

    expect(filterDisplayLyrics(lines)).toEqual([{ time: 1.26, text: "Sample lyric line" }]);
  });

  it("returns previous current and next lyric lines for a timestamp", () => {
    const lines = parseLrc("[00:01.00]A\n[00:04.00]B\n[00:09.00]C");
    expect(findLyricWindow(lines, 5)).toEqual({
      previous: { time: 1, text: "A" },
      current: { time: 4, text: "B" },
      next: { time: 9, text: "C" }
    });
  });
});
