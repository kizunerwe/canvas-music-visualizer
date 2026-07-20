import { copyFile, mkdir } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { chromium } from "playwright";
import {
  buildChromiumLaunchArgs,
  ensureCleanDir,
  ffmpegPath,
  hasNvenc,
  previewDir,
  requireFile,
  resolveScreenshotTimeoutMs,
  run,
  startVite
} from "./render-utils.mjs";
import { buildPreviewSections } from "./preview-sections.mjs";
import { buildRenderAssetOverrides, buildRenderPageUrl, getSongMetaOverridesFromEnv } from "./render-page-url.mjs";
import { getRenderSize } from "./render-size.mjs";
import { createRenderStatusTracker, toRootRelativePath } from "./render-status.mjs";
import { getVisualizerInputs } from "./visualizer-inputs.mjs";

const fps = Number(process.env.VIS_PREVIEW_FPS || "60");
const maxSections = Number(process.env.VIS_PREVIEW_SECTIONS || "2");
const overrideDuration = process.env.VIS_PREVIEW_DURATION ? Number(process.env.VIS_PREVIEW_DURATION) : undefined;
const renderSize = getRenderSize();
const songMeta = getSongMetaOverridesFromEnv(process.env);
const inputs = getVisualizerInputs(process.env);
const { audioPath, analysisPath, publicLyricsPath } = inputs;
const assetOverrides = buildRenderAssetOverrides(inputs);
const screenshotTimeoutMs = resolveScreenshotTimeoutMs(process.env, "preview");
const defaultSections = [
  { label: "00m28s-00m48s", start: 28, duration: 20 },
  { label: "02m45s-03m05s", start: 165, duration: 20 }
];
const sections = buildPreviewSections({
  defaultSections,
  maxSections,
  overrideDuration,
  previewStarts: process.env.VIS_PREVIEW_STARTS
});
const totalFrames = sections.reduce((sum, section) => sum + Math.round(section.duration * fps), 0);
const status = createRenderStatusTracker({
  jobId: process.env.VIS_JOB_ID || `preview-${Date.now()}`,
  type: "preview",
  title: songMeta.title || "Untitled Song",
  versionLabel: songMeta.versionLabel || "",
  renderSize,
  fps,
  audioPath
});

requireFile(audioPath);
requireFile(analysisPath, "Run `npm run analyze` first.");
requireFile(publicLyricsPath, "Run `npm run analyze` first.");

await mkdir(previewDir, { recursive: true });
const useNvenc = await hasNvenc();
console.log(`Encoder: ${useNvenc ? "h264_nvenc" : "libx264"}`);
console.log(`Render size: ${renderSize.width}x${renderSize.height} (${renderSize.label})`);
await status.init(
  {
    phase: "queued",
    totalFrames,
    completedFrames: 0,
    workerCount: 1,
    activeWorkers: 1,
    currentSectionLabel: sections[0]?.label || ""
  },
  `Preview queued with ${sections.length} section(s)`
);

let server;
let browser;
let completedFrames = 0;

try {
  server = await startVite();
  await status.update({ phase: "rendering" }, "Vite server ready");
  browser = await chromium.launch({
    headless: true,
    args: buildChromiumLaunchArgs(process.env)
  });
  for (const section of sections) {
    await renderSection(browser, server.url, section.label, section.start, section.duration, useNvenc, renderSize);
  }
  await status.complete({}, "Preview render completed");
} catch (error) {
  await status.fail(error);
  throw error;
} finally {
  await browser?.close();
  server?.stop();
  await status.flush();
}

async function renderSection(browser, serverUrl, label, start, duration, useNvenc, renderSize) {
  const frameCount = Math.round(duration * fps);
  const outputLabel = `${label}${renderSize.suffix}`;
  const sectionDir = path.join(previewDir, `frames-${outputLabel}`);
  const outPath = path.join(previewDir, `preview-${outputLabel}.mp4`);
  const audioSegment = path.join(previewDir, `audio-${outputLabel}.m4a`);
  await ensureCleanDir(sectionDir);
  await status.update({ currentSectionLabel: label }, `Rendering section ${label}`);

  const page = await browser.newPage({
    viewport: { width: renderSize.width, height: renderSize.height },
    deviceScaleFactor: 1
  });
  await page.goto(buildRenderPageUrl(serverUrl, { time: start, meta: songMeta, assets: assetOverrides }), {
    waitUntil: "networkidle"
  });
  await page.waitForFunction(() => window.__VISUALIZER_READY__ === true, null, { timeout: 30000 });

  console.log(`Rendering ${label}: ${frameCount} frames at ${fps}fps`);
  for (let frame = 0; frame < frameCount; frame += 1) {
    const time = start + frame / fps;
    await page.evaluate((value) => window.__VISUALIZER_RENDER_TIME__?.(value), time);
    const framePath = path.join(sectionDir, `frame-${String(frame + 1).padStart(6, "0")}.png`);
    await page.screenshot({
      path: framePath,
      fullPage: false,
      animations: "disabled",
      timeout: screenshotTimeoutMs
    });
    completedFrames += 1;
    if ((frame + 1) % 15 === 0 || frame + 1 === frameCount) {
      await status.update(
        {
          completedFrames,
          percent: totalFrames > 0 ? (completedFrames / totalFrames) * 100 : 0,
          currentSectionLabel: label
        },
        `${label}: ${frame + 1}/${frameCount} frames`
      );
    }
    if ((frame + 1) % 30 === 0 || frame + 1 === frameCount) {
      console.log(`${outputLabel}: ${frame + 1}/${frameCount}`);
    }
  }
  await page.close();

  await run(ffmpegPath(), [
    "-y",
    "-hide_banner",
    "-loglevel",
    "error",
    "-ss",
    String(start),
    "-t",
    String(duration),
    "-i",
    audioPath,
    "-vn",
    "-c:a",
    "aac",
    "-b:a",
    "384k",
    audioSegment
  ]);

  const videoArgs = [
    "-y",
    "-hide_banner",
    "-loglevel",
    "error",
    "-framerate",
    String(fps),
    "-i",
    path.join(sectionDir, "frame-%06d.png"),
    "-i",
    audioSegment,
    "-map",
    "0:v:0",
    "-map",
    "1:a:0",
    "-r",
    String(fps),
    "-pix_fmt",
    "yuv420p",
    "-shortest"
  ];

  if (useNvenc) {
    videoArgs.push("-c:v", "h264_nvenc", "-preset", "p7", "-tune", "hq", "-rc", "vbr", "-cq", "16", "-b:v", "60M", "-maxrate", "95M");
  } else {
    videoArgs.push("-c:v", "libx264", "-preset", "slow", "-crf", "16");
  }
  videoArgs.push("-c:a", "copy", outPath);

  await run(ffmpegPath(), videoArgs, { echo: true });

  const firstFrame = path.join(previewDir, `still-${outputLabel}.png`);
  await copyFile(path.join(sectionDir, "frame-000001.png"), firstFrame);
  await status.addFile({
    label: `Preview ${label}`,
    relativePath: toRootRelativePath(outPath)
  });
  await status.addFile({
    label: `Still ${label}`,
    relativePath: toRootRelativePath(firstFrame)
  });
  console.log(`Wrote ${outPath}`);
  console.log(`Wrote ${firstFrame}`);
}
