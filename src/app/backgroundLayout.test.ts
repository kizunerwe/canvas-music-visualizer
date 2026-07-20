import { describe, expect, it } from "vitest";
import { buildMirroredBackgroundLayout } from "./backgroundLayout";

describe("buildMirroredBackgroundLayout", () => {
  it("creates a full base image plus a mirrored overlay on the right", () => {
    const layout = buildMirroredBackgroundLayout({
      canvasWidth: 3840,
      canvasHeight: 2160,
      imageWidth: 2048,
      imageHeight: 1152
    });

    expect(layout.base.mirrorX).toBe(false);
    expect(layout.overlay.mirrorX).toBe(true);
    expect(layout.base.destWidth).toBe(3840);
    expect(layout.base.destHeight).toBe(2160);
    expect(layout.overlay.destX).toBeGreaterThan(2400);
    expect(layout.overlay.destWidth).toBeLessThan(1300);
    expect(layout.overlay.destHeight).toBe(2160);
    expect(layout.overlayOpacity).toBeGreaterThan(0.08);
    expect(layout.overlayOpacity).toBeLessThan(0.15);
  });

  it("uses a narrower left-side source area for the mirrored overlay", () => {
    const layout = buildMirroredBackgroundLayout({
      canvasWidth: 3840,
      canvasHeight: 2160,
      imageWidth: 2048,
      imageHeight: 1152
    });

    expect(layout.overlay.sourceX).toBe(0);
    expect(layout.overlay.sourceWidth).toBeGreaterThan(500);
    expect(layout.overlay.sourceWidth).toBeLessThan(820);
  });

  it("can flip the composition so the subject sits on the right side", () => {
    const layout = buildMirroredBackgroundLayout({
      canvasWidth: 3840,
      canvasHeight: 2160,
      imageWidth: 2048,
      imageHeight: 1152,
      subjectSide: "right"
    });

    expect(layout.base.mirrorX).toBe(true);
    expect(layout.overlay.destX).toBe(0);
    expect(layout.overlay.mirrorX).toBe(false);
    expect(layout.overlay.sourceX).toBeGreaterThan(1200);
  });
});
