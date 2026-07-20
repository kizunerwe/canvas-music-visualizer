import path from "node:path";
import { describe, expect, it } from "vitest";
import { getVisualizerInputs } from "../../scripts/visualizer-inputs.mjs";

describe("getVisualizerInputs", () => {
  it("uses generic local defaults for user-supplied assets", () => {
    const inputs = getVisualizerInputs({});
    expect(inputs.audioPath).toContain(path.join("assets", "audio.wav"));
    expect(inputs.lyricsPath).toContain(path.join("assets", "lyrics.lrc"));
    expect(inputs.analysisPath).toContain(path.join("public", "analysis", "features.json"));
    expect(inputs.publicLyricsPath).toContain(path.join("public", "lyrics", "lyrics.lrc"));
    expect(inputs.coverPath).toContain(path.join("public", "assets", "cover.png"));
    expect(inputs.backgroundPath).toContain(path.join("public", "assets", "background.png"));
  });

  it("accepts explicit input override paths", () => {
    const customAudioPath = "D:/UserData/Audio/source-audio.wav";
    const inputs = getVisualizerInputs({ VIS_AUDIO_PATH: customAudioPath });
    expect(path.normalize(inputs.audioPath)).toBe(path.normalize(customAudioPath));
  });
});
