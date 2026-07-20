import { describe, expect, it } from "vitest";
import {
  buildCapturePageUrl,
  buildRenderAssetOverrides,
  buildRenderPageUrl,
  getSongMetaOverridesFromEnv
} from "../../scripts/render-page-url.mjs";

describe("renderPageUrl", () => {
  it("builds a render URL with timing and metadata params", () => {
    const url = buildRenderPageUrl("http://127.0.0.1:5174/", {
      previewStart: 30,
      meta: {
        title: "Demo Song",
        versionLabel: "Live 2026",
        renderLabel: "4K / 60 FPS",
        credit: "Visual edit by your name"
      },
      assets: {
        analysis: "/@fs/C:/work/analysis.json"
      }
    });

    expect(url).toContain("previewStart=30");
    expect(url).toContain("title=Demo+Song");
    expect(url).toContain("version=Live+2026");
    expect(url).toContain("render=4K+%2F+60+FPS");
    expect(url).toContain("credit=Visual+edit+by+your+name");
    expect(url).toContain("analysis=%2F%40fs%2FC%3A%2Fwork%2Fanalysis.json");
  });

  it("builds a capture URL that pins time instead of previewStart", () => {
    const url = buildCapturePageUrl("http://127.0.0.1:5174/", {
      time: 165,
      meta: {
        title: "Demo Song",
        versionLabel: "Original"
      }
    });

    expect(url).toContain("time=165");
    expect(url).not.toContain("previewStart=");
    expect(url).toContain("version=Original");
  });

  it("reads metadata overrides from env vars", () => {
    expect(
      getSongMetaOverridesFromEnv({
        VIS_TITLE: "Demo Song",
        VIS_VERSION_LABEL: "TV Size",
        VIS_RENDER_LABEL: "4K / 60 FPS",
        VIS_CREDIT: "Visual edit by your name"
      })
    ).toEqual({
      title: "Demo Song",
      versionLabel: "TV Size",
      renderLabel: "4K / 60 FPS",
      credit: "Visual edit by your name"
    });
  });

  it("converts local asset paths into vite file URLs", () => {
    expect(
      buildRenderAssetOverrides({
        analysisPath: "C:\\work\\analysis.json",
        publicLyricsPath: "C:\\work\\lyrics.lrc"
      })
    ).toEqual({
      analysis: "/@fs/C:/work/analysis.json",
      lyrics: "/@fs/C:/work/lyrics.lrc"
    });
  });
});
