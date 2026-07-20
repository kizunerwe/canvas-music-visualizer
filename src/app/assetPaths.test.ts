import { describe, expect, it } from "vitest";
import { mergeAssetPaths, type AssetPaths } from "./assetPaths";

const basePaths: AssetPaths = {
  cover: "/assets/cover.png",
  background: "/assets/background.png",
  features: "/analysis/default.json",
  lyrics: "/lyrics/default.lrc"
};

describe("assetPaths", () => {
  it("keeps defaults when there are no query overrides", () => {
    expect(mergeAssetPaths(basePaths, new URLSearchParams())).toEqual(basePaths);
  });

  it("overrides individual asset paths from query params", () => {
    const params = new URLSearchParams(
      "analysis=/@fs/C:/work/song-a.json&lyrics=/@fs/C:/work/song-a.lrc&background=/@fs/C:/work/bg.png"
    );
    expect(mergeAssetPaths(basePaths, params)).toEqual({
      cover: "/assets/cover.png",
      background: "/@fs/C:/work/bg.png",
      features: "/@fs/C:/work/song-a.json",
      lyrics: "/@fs/C:/work/song-a.lrc"
    });
  });
});
