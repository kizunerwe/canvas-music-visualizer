import { describe, expect, it } from "vitest";
// The render helper is a Node script module, not frontend source.
import { buildPreviewSections } from "../../scripts/preview-sections.mjs";

const defaultSections = [
  { label: "00m28s-00m48s", start: 28, duration: 20 },
  { label: "02m45s-03m05s", start: 165, duration: 20 }
];

describe("buildPreviewSections", () => {
  it("uses explicit preview starts before applying the section limit", () => {
    expect(
      buildPreviewSections({
        defaultSections,
        maxSections: 1,
        overrideDuration: 6,
        previewStarts: "151"
      })
    ).toEqual([{ label: "02m31s-02m37s", start: 151, duration: 6 }]);
  });

  it("accepts multiple comma-separated explicit preview starts", () => {
    expect(
      buildPreviewSections({
        defaultSections,
        maxSections: 2,
        overrideDuration: 4,
        previewStarts: "79,151"
      })
    ).toEqual([
      { label: "01m19s-01m23s", start: 79, duration: 4 },
      { label: "02m31s-02m35s", start: 151, duration: 4 }
    ]);
  });
});
