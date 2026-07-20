import { describe, expect, it } from "vitest";
import type { LyricLine } from "./lrc";
import { buildLyricTrack } from "./scroll";
import { buildLyricMarkers, getLyricMarkerProgressWidth } from "./marker";

const lines: LyricLine[] = [
  { time: 0, text: "A" },
  { time: 10, text: "B" },
  { time: 20, text: "C" }
];

const layouts = [
  { index: 0, y: 60, width: 280, fontSize: 64 },
  { index: 1, y: 100, width: 340, fontSize: 72 },
  { index: 2, y: 140, width: 300, fontSize: 60 }
];

describe("buildLyricMarkers", () => {
  it("keeps the incoming marker nearly continuous across a lyric boundary", () => {
    const beforeTrack = buildLyricTrack(lines, 9.99, {
      centerY: 100,
      lineGap: 40,
      transitionDuration: 1,
      visibleRadius: 2
    });
    const afterTrack = buildLyricTrack(lines, 10.01, {
      centerY: 100,
      lineGap: 40,
      transitionDuration: 1,
      visibleRadius: 2
    });

    const beforeB = buildLyricMarkers(beforeTrack, layouts).find((marker) => marker.index === 1);
    const afterB = buildLyricMarkers(afterTrack, layouts).find((marker) => marker.index === 1);

    expect(beforeB).toBeDefined();
    expect(afterB).toBeDefined();
    expect(Math.abs(beforeB!.y - afterB!.y)).toBeLessThan(3);
    expect(Math.abs(beforeB!.width - afterB!.width)).toBeLessThan(1);
    expect(Math.abs(beforeB!.progress - afterB!.progress)).toBeLessThan(0.05);
  });

  it("keeps one marker at a long-interlude entry boundary", () => {
    const interludeLines: LyricLine[] = [
      { time: 10, text: "A", sourceId: "line-a", tokens: [{ text: "A", start: 10, end: 12, duration: 2 }] },
      { time: 22, text: "B", sourceId: "line-b", tokens: [{ text: "B", start: 22.004, end: 23, duration: 0.996 }] }
    ];
    const track = buildLyricTrack(interludeLines, 22.004, {
      centerY: 100,
      lineGap: 40,
      transitionDuration: 4,
      visibleRadius: 2
    });
    const markers = buildLyricMarkers(track, [
      { index: 0, y: 60, width: 280, fontSize: 64 },
      { index: 1, y: 100, width: 340, fontSize: 72 }
    ]);

    expect(markers).toHaveLength(1);
    expect(markers[0].index).toBe(1);

    const recoveringMarkers = buildLyricMarkers(buildLyricTrack(interludeLines, 22.014, {
      centerY: 100,
      lineGap: 40,
      transitionDuration: 4,
      visibleRadius: 2
    }), [
      { index: 0, y: 60, width: 280, fontSize: 64 },
      { index: 1, y: 100, width: 340, fontSize: 72 }
    ]);
    expect(recoveringMarkers).toHaveLength(1);
    expect(recoveringMarkers[0].index).toBe(1);
  });

  it("keeps one active marker while lyric positions are already moving", () => {
    const track = buildLyricTrack(lines, 8, {
      centerY: 100,
      lineGap: 40,
      transitionDuration: 4,
      visibleRadius: 2
    });

    const markers = buildLyricMarkers(track, layouts);

    expect(track.virtualIndex).toBeGreaterThan(0);
    expect(markers).toHaveLength(1);
    expect(markers[0].index).toBe(0);
  });

  it("does not force the current marker to start partially filled", () => {
    const karaokeLines: LyricLine[] = [
      {
        time: 10,
        text: "AB",
        tokens: [
          { text: "A", start: 10, end: 11, duration: 1 },
          { text: "B", start: 11, end: 12, duration: 1 }
        ]
      },
      { time: 20, text: "C" }
    ];

    const track = buildLyricTrack(karaokeLines, 10, {
      centerY: 100,
      lineGap: 40,
      transitionDuration: 1,
      visibleRadius: 2
    });

    const markers = buildLyricMarkers(track, [
      { index: 0, y: 100, width: 340, fontSize: 72 },
      { index: 1, y: 140, width: 300, fontSize: 60 }
    ]);

    expect(markers).toHaveLength(1);
    expect(markers[0].progress).toBe(0);
    expect(getLyricMarkerProgressWidth(markers[0])).toBe(0);
  });
});
