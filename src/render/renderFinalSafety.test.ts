import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  assertSafeRecursiveTarget,
  buildFinalVerificationPlan,
  resolveExplicitRenderIdentity,
  shouldRegisterSegments,
  validateFinalMediaProbe
} from "../../scripts/render-final-safety.mjs";

describe("final render safety", () => {
  it("requires explicit unique output and job names", () => {
    expect(() => resolveExplicitRenderIdentity({})).toThrow("VIS_OUTPUT_NAME");
    expect(() => resolveExplicitRenderIdentity({ VIS_OUTPUT_NAME: "stress-8" })).toThrow("VIS_JOB_ID");
    expect(resolveExplicitRenderIdentity({ VIS_OUTPUT_NAME: "stress-8", VIS_JOB_ID: "stress-8-job" })).toEqual({
      outputName: "stress-8",
      jobId: "stress-8-job"
    });
  });

  it("only allows recursive cleanup inside the job work directory or outputs root", () => {
    const outputDir = path.resolve("C:/render/outputs");
    const workDir = path.join(outputDir, "job-work");
    expect(assertSafeRecursiveTarget(path.join(workDir, "frames-001"), { outputDir, workDir })).toBeTruthy();
    expect(assertSafeRecursiveTarget(workDir, { outputDir, workDir })).toBeTruthy();
    expect(() => assertSafeRecursiveTarget(path.resolve("C:/render"), { outputDir, workDir })).toThrow(
      "Unsafe recursive removal target"
    );
    expect(() => assertSafeRecursiveTarget(outputDir, { outputDir, workDir })).toThrow(
      "Unsafe recursive removal target"
    );
  });

  it("does not advertise temporary segments unless frames are retained", () => {
    expect(shouldRegisterSegments(false)).toBe(false);
    expect(shouldRegisterSegments(true)).toBe(true);
  });

  it("builds a full decode verification command", () => {
    expect(buildFinalVerificationPlan("final.mp4").decodeArgs).toEqual([
      "-v", "error", "-xerror", "-i", "final.mp4", "-map", "0:v:0", "-f", "null", "-"
    ]);
  });

  it("accepts exact planned video and AAC audio metadata", () => {
    expect(() => validateFinalMediaProbe(validProbe(), expectedPlan())).not.toThrow();
  });

  it.each([
    [{ streams: [{ codec_type: "video" }, { codec_type: "video" }, { codec_type: "audio" }], format: {} }, "exactly 1 video stream"],
    [{ ...validProbe(), streams: [{ ...validProbe().streams[0], width: 1920, height: 1080 }, validProbe().streams[1]] }, "1280x720"],
    [{ ...validProbe(), streams: [{ ...validProbe().streams[0], avg_frame_rate: "30/1" }, validProbe().streams[1]] }, "60 fps"],
    [{ ...validProbe(), streams: [validProbe().streams[0], { ...validProbe().streams[1], sample_rate: "44100", channels: 1 }] }, "48000 Hz stereo"]
  ])("rejects invalid final media metadata", (probe, message) => {
    expect(() => validateFinalMediaProbe(probe, expectedPlan())).toThrow(message);
  });
});

function expectedPlan() {
  return { width: 1280, height: 720, fps: 60, totalFrames: 240, duration: 4 };
}

function validProbe() {
  return {
    streams: [
      { codec_type: "video", width: 1280, height: 720, avg_frame_rate: "60/1", nb_read_frames: "240", duration: "4.000000" },
      { codec_type: "audio", sample_rate: "48000", channels: 2, duration: "4.010667" }
    ],
    format: { duration: "4.010667" }
  };
}
