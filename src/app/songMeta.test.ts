import { describe, expect, it } from "vitest";
import { buildInfoCardRows, formatDisplayTitle, mergeSongMeta, parseSongMetaParams, type SongMeta } from "./songMeta";

const baseMeta: SongMeta = {
  title: "Demo Song",
  artist: "Demo Artist",
  release: "2026",
  credit: "Visual edit by your name",
  lyricist: "Demo Lyricist",
  composer: "Demo Composer",
  arranger: "Demo Arranger",
  producer: "Demo Producer",
  lyricSource: "User supplied LRC"
};

describe("songMeta", () => {
  it("formats the title with a version label in parentheses", () => {
    expect(formatDisplayTitle({ title: "Demo Song", versionLabel: "Acoustic Ver." })).toBe("Demo Song (Acoustic Ver.)");
    expect(formatDisplayTitle({ title: "Demo Song" })).toBe("Demo Song");
  });

  it("merges explicit overrides over defaults", () => {
    expect(mergeSongMeta(baseMeta, { versionLabel: "Live 2026", renderLabel: "4K / 60 FPS", credit: "Edit by team" })).toEqual({
      title: "Demo Song",
      artist: "Demo Artist",
      release: "2026",
      versionLabel: "Live 2026",
      renderLabel: "4K / 60 FPS",
      credit: "Edit by team",
      lyricist: "Demo Lyricist",
      composer: "Demo Composer",
      arranger: "Demo Arranger",
      producer: "Demo Producer",
      lyricSource: "User supplied LRC"
    });
  });

  it("parses metadata overrides from URL params", () => {
    const params = new URLSearchParams("title=Demo%20Song&version=TV%20Size&render=4K%20%2F%2060%20FPS&credit=Visual%20edit");
    expect(parseSongMetaParams(params)).toEqual({ title: "Demo Song", versionLabel: "TV Size", renderLabel: "4K / 60 FPS", credit: "Visual edit", artist: undefined, release: undefined });
  });

  it("builds compact info card rows from playback state and credit", () => {
    expect(buildInfoCardRows({ versionLabel: "Acoustic Ver.", credit: "Visual edit by your name", lyricSource: "User supplied LRC" }, { time: 30, duration: 220, rms: 0.37, low: 0.58 })).toEqual([
      { label: "TIME", value: "00:30 / 03:40" },
      { label: "ENERGY", value: "37%", meter: 0.37 },
      { label: "BEAT", value: "58%", meter: 0.58 },
      { label: "VER", value: "Acoustic Ver." },
      { label: "LYRIC", value: "User supplied LRC" },
      { label: "EDIT", value: "Visual edit by your name" }
    ]);
  });
});
