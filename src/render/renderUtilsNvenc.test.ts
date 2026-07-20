import { describe, expect, it } from "vitest";
import { buildChromiumLaunchArgs, resolveScreenshotTimeoutMs, shouldUseNvenc } from "../../scripts/render-utils.mjs";

describe("shouldUseNvenc", () => {
  it("disables nvenc when forced to cpu", () => {
    expect(
      shouldUseNvenc({
        forcedEncoder: "libx264",
        encoderList: " h264_nvenc "
      })
    ).toBe(false);
  });

  it("requires libcuda on linux even if ffmpeg lists nvenc", () => {
    expect(
      shouldUseNvenc({
        encoderList: " V....D h264_nvenc ",
        platform: "linux",
        linuxCudaLibraryList: ""
      })
    ).toBe(false);
  });

  it("accepts nvenc on linux when libcuda is present", () => {
    expect(
      shouldUseNvenc({
        encoderList: " V....D h264_nvenc ",
        platform: "linux",
        linuxCudaLibraryList: "libcuda.so.1 (libc6,x86-64)"
      })
    ).toBe(true);
  });

  it("accepts nvenc on non-linux hosts when ffmpeg exposes it", () => {
    expect(
      shouldUseNvenc({
        encoderList: " V....D h264_nvenc ",
        platform: "win32"
      })
    ).toBe(true);
  });

  it("uses longer default screenshot timeouts for final renders", () => {
    expect(resolveScreenshotTimeoutMs({}, "preview")).toBe(60000);
    expect(resolveScreenshotTimeoutMs({}, "final")).toBe(120000);
  });

  it("accepts an explicit screenshot timeout override", () => {
    expect(resolveScreenshotTimeoutMs({ VIS_SCREENSHOT_TIMEOUT_MS: "45000" }, "final")).toBe(45000);
  });

  it("uses cpu-safe Chromium args on linux by default", () => {
    expect(buildChromiumLaunchArgs({}, "linux")).toEqual(["--disable-dev-shm-usage"]);
  });

  it("keeps gpu-oriented Chromium args on non-linux hosts", () => {
    expect(buildChromiumLaunchArgs({}, "win32")).toContain("--enable-gpu");
    expect(buildChromiumLaunchArgs({}, "win32")).toContain("--use-angle=d3d11");
  });

  it("allows forcing gpu args on linux", () => {
    expect(buildChromiumLaunchArgs({ VIS_FORCE_GPU: "true" }, "linux")).toContain("--enable-gpu");
  });
});
