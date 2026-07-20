import { describe, expect, it } from "vitest";
import {
  buildOutputStem,
  buildRenderChunks,
  buildRenderFrameChunks,
  resolveFinalRenderSize,
  resolveChunkSeconds,
  resolveRenderRange,
  resolveRenderWorkerCount
} from "../../scripts/render-plan.mjs";

describe("renderPlan", () => {
  it("splits a render into sequential chunks", () => {
    expect(buildRenderChunks(25, 12)).toEqual([
      { index: 0, start: 0, duration: 12, end: 12, label: "00m00s-00m12s" },
      { index: 1, start: 12, duration: 12, end: 24, label: "00m12s-00m24s" },
      { index: 2, start: 24, duration: 1, end: 25, label: "00m24s-00m25s" }
    ]);
  });

  it("keeps chunk times absolute for a non-zero render start", () => {
    const chunks = buildRenderChunks(15, 2, 106);

    expect(chunks).toHaveLength(8);
    expect(chunks[0]).toEqual({ index: 0, start: 106, duration: 2, end: 108, label: "01m46s-01m48s" });
    expect(chunks.at(-1)).toEqual({ index: 7, start: 120, duration: 1, end: 121, label: "02m00s-02m01s" });
  });

  it("plans exactly 900 integer frames for a 15-second 60fps range", () => {
    const chunks: Array<{ frameCount: number; startFrame: number; endFrame: number; start: number; end: number }> =
      buildRenderFrameChunks(15, 2, 60, 106);

    expect(chunks.map((chunk) => chunk.frameCount)).toEqual([120, 120, 120, 120, 120, 120, 120, 60]);
    expect(chunks.reduce((sum, chunk) => sum + chunk.frameCount, 0)).toBe(900);
    expect(chunks[0]).toMatchObject({ startFrame: 0, endFrame: 120, start: 106, end: 108 });
    expect(chunks.at(-1)).toMatchObject({ startFrame: 840, endFrame: 900, start: 120, end: 121 });
  });

  it("resolves final render sizes from VIS_RENDER_SIZE and defaults to 720p", () => {
    expect(resolveFinalRenderSize({})).toMatchObject({ width: 1280, height: 720, label: "720p" });
    expect(resolveFinalRenderSize({ VIS_RENDER_SIZE: "720p" })).toMatchObject({
      width: 1280,
      height: 720,
      label: "720p"
    });
    expect(resolveFinalRenderSize({ VIS_RENDER_SIZE: "4k" })).toMatchObject({
      width: 3840,
      height: 2160,
      label: "4k"
    });
  });

  it("defaults the render range to the full audio", () => {
    expect(resolveRenderRange({}, 121)).toEqual({ renderStart: 0, renderDuration: 121, renderEnd: 121 });
  });

  it("resolves an explicit render range", () => {
    expect(resolveRenderRange({ VIS_RENDER_START: "106", VIS_RENDER_DURATION: "15" }, 121)).toEqual({
      renderStart: 106,
      renderDuration: 15,
      renderEnd: 121
    });
  });

  it.each([
    [{ VIS_RENDER_START: "-1" }, "VIS_RENDER_START"],
    [{ VIS_RENDER_DURATION: "0" }, "VIS_RENDER_DURATION"],
    [{ VIS_RENDER_START: "120", VIS_RENDER_DURATION: "2" }, "source audio duration"]
  ])("rejects an invalid render range", (env, message) => {
    expect(() => resolveRenderRange(env, 121)).toThrow(message);
  });

  it("derives a bounded worker count from available CPU", () => {
    expect(resolveRenderWorkerCount({}, { availableParallelism: 128 })).toBe(12);
    expect(resolveRenderWorkerCount({ VIS_RENDER_WORKERS: "6" }, { availableParallelism: 128 })).toBe(6);
  });

  it("defaults chunk duration by render size and names output stems", () => {
    expect(resolveChunkSeconds({}, { width: 3840 })).toBe(12);
    expect(resolveChunkSeconds({}, { width: 1280 })).toBe(20);
    expect(
      buildOutputStem({
        outputName: "",
        versionLabel: "TV Size",
        renderSize: { label: "4k" },
        fps: 60
      })
    ).toBe("tv-size-4k-60fps");
  });

  it("rejects the commonly mistyped chunk env instead of silently defaulting", () => {
    expect(() => resolveChunkSeconds({ VIS_RENDER_CHUNK_SECONDS: "0.5" }, { width: 1280 })).toThrow(
      "VIS_RENDER_CHUNK_SECONDS is not supported; use VIS_CHUNK_SECONDS"
    );
  });
});
