import { describe, expect, it } from "vitest";
// Render scripts are Node modules outside frontend source.
import { getRenderSize } from "../../scripts/render-size.mjs";

describe("getRenderSize", () => {
  it("defaults to 720p output for quick local previews", () => {
    expect(getRenderSize({})).toEqual({
      width: 1280,
      height: 720,
      label: "720p",
      suffix: "-720p"
    });
  });

  it("uses common preview presets", () => {
    expect(getRenderSize({ VIS_PREVIEW_SIZE: "720p" })).toEqual({
      width: 1280,
      height: 720,
      label: "720p",
      suffix: "-720p"
    });
    expect(getRenderSize({ VIS_PREVIEW_SIZE: "480p" })).toEqual({
      width: 854,
      height: 480,
      label: "480p",
      suffix: "-480p"
    });
  });

  it("accepts explicit width by height sizes", () => {
    expect(getRenderSize({ VIS_PREVIEW_SIZE: "960x540" })).toEqual({
      width: 960,
      height: 540,
      label: "960x540",
      suffix: "-960x540"
    });
  });
});
