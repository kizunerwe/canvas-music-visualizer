import { describe, expect, it } from "vitest";
import { buildFinalMuxArgs, buildVideoSegmentArgs } from "../../scripts/render-ffmpeg.mjs";

describe("final render ffmpeg plan", () => {
  it("encodes each PNG chunk as video-only CFR with an exact frame count", () => {
    const args = buildVideoSegmentArgs({
      fps: 60,
      frameCount: 120,
      framePattern: "frames/frame-%06d.png",
      outputPath: "segment.mp4",
      useNvenc: false
    });

    expect(args).toContain("-an");
    expect(args).toContain("-fps_mode");
    expect(args).toContain("cfr");
    expect(args).toContain("-frames:v");
    expect(args).toContain("120");
    expect(args).toContain("-video_track_timescale");
    expect(args).toContain("60000");
    expect(args).not.toContain("-shortest");
    expect(args.filter((value: string) => value === "-i")).toHaveLength(1);
  });

  it("muxes the source audio once after video concat without shortening video", () => {
    const args = buildFinalMuxArgs({
      audioPath: "source.m4a",
      renderStart: 106,
      renderDuration: 15,
      videoPath: "concat-video.mp4",
      outputPath: "final.mp4"
    });

    expect(args).toContain("-c:v");
    expect(args).toContain("copy");
    expect(args).toContain("-c:a");
    expect(args).toContain("aac");
    expect(args).toContain("-t");
    expect(args).toContain("15");
    expect(args).not.toContain("-shortest");
  });
});
