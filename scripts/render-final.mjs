import { copyFile, mkdir, rename, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { chromium } from "playwright";
import {
  buildOutputStem,
  buildRenderFrameChunks,
  resolveChunkSeconds,
  resolveFinalRenderSize,
  resolveRenderRange,
  resolveRenderWorkerCount
} from "./render-plan.mjs";
import {
  buildFinalMuxArgs,
  buildVideoSegmentArgs,
  getRenderOutputExtension,
  getRenderSegmentExtension,
  resolveAudioCodec,
  resolveRenderFormat,
  usesMovFaststart
} from "./render-ffmpeg.mjs";
import { buildCapturePageUrl, buildRenderAssetOverrides, getSongMetaOverridesFromEnv } from "./render-page-url.mjs";
import { buildFinalRenderRuntimePlan } from "./render-runtime.mjs";
import {
  buildChromiumLaunchArgs,
  ffmpegPath,
  ffprobePath,
  hasNvenc,
  previewDir,
  requireFile,
  resolveScreenshotTimeoutMs,
  run,
  startVite
} from "./render-utils.mjs";
import { createRenderStatusTracker, toRootRelativePath } from "./render-status.mjs";
import {
  assertSafeRecursiveTarget,
  buildFinalVerificationPlan,
  resolveExplicitRenderIdentity,
  shouldRegisterSegments,
  validateFinalMediaProbe
} from "./render-final-safety.mjs";
import { getVisualizerInputs } from "./visualizer-inputs.mjs";

const fps = Number(process.env.VIS_RENDER_FPS || "60");
const renderSize = resolveFinalRenderSize(process.env);
const workerCount = resolveRenderWorkerCount(process.env);
const renderFormat = resolveRenderFormat(process.env);
const audioCodec = resolveAudioCodec(process.env, renderFormat);
const songMeta = getSongMetaOverridesFromEnv(process.env);
const dryRun = process.argv.includes("--dry-run") || /^(1|true)$/i.test(process.env.VIS_DRY_RUN || "");
const keepFrames = /^(1|true)$/i.test(process.env.VIS_KEEP_FRAMES || "");
const keepFailedWork = /^(1|true)$/i.test(process.env.VIS_KEEP_FAILED_WORK || "");
const overwrite = /^(1|true)$/i.test(process.env.VIS_OVERWRITE || "");
const { outputName, jobId } = resolveExplicitRenderIdentity(process.env);
const outputDir = path.resolve(process.env.VIS_OUTPUT_DIR || path.join(previewDir, "..", "final-renders"));
const inputs = getVisualizerInputs(process.env);
const { audioPath, analysisPath, publicLyricsPath } = inputs;
const assetOverrides = buildRenderAssetOverrides(inputs);
const screenshotTimeoutMs = resolveScreenshotTimeoutMs(process.env, "final");

requireFile(audioPath);
requireFile(analysisPath, "Run `npm run analyze` first.");
requireFile(publicLyricsPath, "Run `npm run analyze` first.");

const duration = await getAudioDuration(audioPath);
const { renderStart, renderDuration, renderEnd } = resolveRenderRange(process.env, duration);
const chunkSeconds = resolveChunkSeconds(process.env, renderSize);
const chunks = buildRenderFrameChunks(renderDuration, chunkSeconds, fps, renderStart);
const activeWorkers = Math.min(workerCount, chunks.length);
const outputStem = buildOutputStem({
  outputName,
  versionLabel: songMeta.versionLabel || "",
  renderSize,
  fps
});
const outputExtension = getRenderOutputExtension(renderFormat);
const segmentExtension = getRenderSegmentExtension(renderFormat);
const workDir = path.join(outputDir, `${outputStem}-work`);
const segmentDir = path.join(workDir, "segments");
const concatVideoOutput = path.join(workDir, `${outputStem}-video.${outputExtension}`);
const finalOutput = path.join(outputDir, `${outputStem}.${outputExtension}`);
const pendingFinalOutput = path.join(workDir, `${outputStem}.pending.${outputExtension}`);
const stillOutput = path.join(outputDir, `${outputStem}-still.png`);
const totalFrames = chunks.reduce((sum, chunk) => sum + chunk.frameCount, 0);
const status = createRenderStatusTracker({
  jobId,
  type: "final",
  title: songMeta.title || "Untitled Song",
  versionLabel: songMeta.versionLabel || "",
  renderSize,
  fps,
  audioPath
});

await mkdir(outputDir, { recursive: true });
assertOutputAvailability();

if (dryRun) {
  console.log(
    JSON.stringify(
      {
        audioPath,
        duration,
        renderStart,
        renderDuration,
        renderEnd,
        renderSize,
        fps,
        renderFormat,
        audioCodec,
        workerCount: activeWorkers,
        effectiveWorkerCount: activeWorkers,
        chunkSeconds,
        chunkCount: chunks.length,
        chunks,
        outputStem,
        finalOutput,
        stillOutput
      },
      null,
      2
    )
  );
  process.exit(0);
}

if (overwrite) {
  await rm(finalOutput, { force: true });
  await rm(stillOutput, { force: true });
}
if (existsSync(workDir)) {
  await safeRemoveTree(workDir);
}
await mkdir(segmentDir, { recursive: true });

const useNvenc = await hasNvenc();
const encoderLabel =
  renderFormat === "prores" ? "prores_ks"
  : renderFormat === "ffv1" ? "ffv1"
  : useNvenc ? "h264_nvenc"
  : "libx264";
console.log(`Encoder: ${encoderLabel}`);
console.log(`Render format: ${renderFormat}, audio: ${audioCodec}`);
console.log(`Render size: ${renderSize.width}x${renderSize.height} (${renderSize.label})`);
console.log(`Final render chunks: ${chunks.length}, workers: ${activeWorkers}, chunkSeconds: ${chunkSeconds}`);
await status.init(
  {
    phase: "queued",
    totalFrames,
    completedFrames: 0,
    workerCount: activeWorkers,
    activeWorkers
  },
  `Final render queued with ${chunks.length} chunk(s)`
);

let server;
const segmentOutputs = new Array(chunks.length);
let nextChunkIndex = 0;
let completedFrames = 0;
let lastStatusWriteAt = 0;
const workerPlans = buildFinalRenderRuntimePlan(activeWorkers);
const chromiumLaunchArgs = buildChromiumLaunchArgs(process.env);

try {
  server = await startVite();
  await status.update({ phase: "rendering" }, "Vite server ready");
  await Promise.all(workerPlans.map((plan) => runWorker(plan, server.url)));
  await concatSegments(segmentOutputs, concatVideoOutput);
  await muxFinalAudio(concatVideoOutput, pendingFinalOutput);
  await verifyFinalMedia(pendingFinalOutput);
  await rename(pendingFinalOutput, finalOutput);
  await status.addFile({
    label: "Final render",
    relativePath: toRootRelativePath(finalOutput)
  });
  await status.addFile({
    label: "Still frame",
    relativePath: toRootRelativePath(stillOutput)
  });
  await status.complete(
    {
      completedFrames: totalFrames,
      currentChunkLabel: "",
      activeWorkers: 0
    },
    "Final render completed"
  );
  console.log(`Wrote ${finalOutput}`);
  console.log(`Wrote ${stillOutput}`);
} catch (error) {
  await rm(finalOutput, { force: true });
  if (keepFailedWork) {
    if (existsSync(pendingFinalOutput)) {
      await rename(pendingFinalOutput, path.join(workDir, `${outputStem}.invalid.mp4`));
    }
    await status.fail(error, { failedWorkPath: toRootRelativePath(workDir), failedWorkRetained: true });
  } else {
    await rm(stillOutput, { force: true });
    if (existsSync(workDir)) await safeRemoveTree(workDir);
    await status.fail(error, { failedWorkRetained: false });
  }
  throw error;
} finally {
  server?.stop();
  await status.flush();
}

async function runWorker(plan, serverUrl) {
  const browser = await chromium.launch({
    headless: true,
    args: chromiumLaunchArgs
  });
  const page = await browser.newPage({
    viewport: { width: renderSize.width, height: renderSize.height },
    deviceScaleFactor: 1
  });
  try {
    await page.goto(
      buildCapturePageUrl(serverUrl, {
        time: chunks[0]?.start ?? 0,
        meta: songMeta,
        assets: assetOverrides
      }),
      { waitUntil: "networkidle" }
    );
    await page.waitForFunction(() => window.__VISUALIZER_READY__ === true, null, { timeout: 30000 });

    while (true) {
      const chunkIndex = nextChunkIndex;
      nextChunkIndex += 1;
      if (chunkIndex >= chunks.length) {
        break;
      }
      const chunk = chunks[chunkIndex];
      await status.update({ currentChunkLabel: chunk.label }, `Worker ${plan.workerIndex + 1} started ${chunk.label}`);
      segmentOutputs[chunkIndex] = await renderChunk(plan.workerIndex, page, chunk);
    }
  } finally {
    await page.close();
    await browser.close();
  }
}

async function renderChunk(workerIndex, page, chunk) {
  const chunkStartedAt = Date.now();
  const chunkTag = `${String(chunk.index + 1).padStart(3, "0")}-${chunk.label}`;
  const frameDir = path.join(workDir, `frames-${chunkTag}`);
  const videoSegment = path.join(segmentDir, `segment-${chunkTag}.${segmentExtension}`);
  const frameCount = chunk.frameCount;

  if (existsSync(frameDir)) await safeRemoveTree(frameDir);
  await mkdir(frameDir, { recursive: true });

  console.log(`Worker ${workerIndex + 1}: ${chunk.label} -> ${frameCount} frames`);
  for (let frame = 0; frame < frameCount; frame += 1) {
    const time = chunk.start + frame / fps;
    await page.evaluate((value) => window.__VISUALIZER_RENDER_TIME__?.(value), time);
    const framePath = path.join(frameDir, `frame-${String(frame + 1).padStart(6, "0")}.png`);
    await page.screenshot({
      path: framePath,
      fullPage: false,
      animations: "disabled",
      timeout: screenshotTimeoutMs
    });
    completedFrames += 1;
    const now = Date.now();
    if (now - lastStatusWriteAt >= 3000 || frame + 1 === frameCount) {
      lastStatusWriteAt = now;
      await status.update(
        {
          completedFrames,
          percent: totalFrames > 0 ? (completedFrames / totalFrames) * 100 : 0,
          currentChunkLabel: chunk.label
        },
        `${chunk.label}: ${frame + 1}/${frameCount} frames`
      );
    }
    if (frame === 0 && chunk.index === 0) {
      await copyFile(framePath, stillOutput);
    }
    if ((frame + 1) % 60 === 0 || frame + 1 === frameCount) {
      console.log(`${chunkTag}: ${frame + 1}/${frameCount}`);
    }
  }

  await run(
    ffmpegPath(),
    buildVideoSegmentArgs({
      fps,
      frameCount,
      framePattern: path.join(frameDir, "frame-%06d.png"),
      outputPath: videoSegment,
      useNvenc,
      renderFormat
    }),
    { echo: true }
  );
  const encodedFrames = await getVideoFrameCount(videoSegment);
  if (encodedFrames !== frameCount) {
    throw new Error(`${chunkTag} encoded ${encodedFrames} frames; expected ${frameCount}`);
  }
  const elapsedSeconds = (Date.now() - chunkStartedAt) / 1000;
  console.log(`${chunkTag}: encoded ${encodedFrames} frames in ${elapsedSeconds.toFixed(2)}s`);
  if (shouldRegisterSegments(keepFrames)) {
    await status.addFile({
      label: `Chunk ${chunk.label}`,
      relativePath: toRootRelativePath(videoSegment)
    });
  }

  if (!keepFrames) {
    await safeRemoveTree(frameDir);
  }
  return videoSegment;
}

async function muxFinalAudio(videoPath, outputPath) {
  await run(
    ffmpegPath(),
    buildFinalMuxArgs({
      audioPath,
      renderStart,
      renderDuration,
      videoPath,
      outputPath,
      renderFormat,
      audioCodec
    }),
    { echo: true }
  );
  if (!keepFrames) {
    await rm(videoPath, { force: true });
  }
}

async function getVideoFrameCount(filePath) {
  const { stdout } = await run(ffprobePath(), [
    "-v",
    "error",
    "-select_streams",
    "v:0",
    "-count_frames",
    "-show_entries",
    "stream=nb_read_frames",
    "-of",
    "default=noprint_wrappers=1:nokey=1",
    filePath
  ]);
  const frameCount = Number(stdout.trim());
  if (!Number.isInteger(frameCount) || frameCount < 1) {
    throw new Error(`Unable to determine video frame count for ${filePath}`);
  }
  return frameCount;
}

async function concatSegments(segments, outputPath) {
  const concatListPath = path.join(segmentDir, "segments.txt");
  const concatList = segments
    .map((segment) => `file '${segment.replace(/'/g, "'\\''")}'`)
    .join("\n");
  await writeFile(concatListPath, concatList, "utf8");
  const args = [
    "-y",
    "-hide_banner",
    "-loglevel",
    "error",
    "-f",
    "concat",
    "-safe",
    "0",
    "-i",
    concatListPath,
    "-c",
    "copy"
  ];
  if (usesMovFaststart(renderFormat)) {
    args.push("-movflags", "+faststart");
  }
  args.push(outputPath);
  await run(ffmpegPath(), args, { echo: true });

  if (!keepFrames) {
    for (const segment of segments) {
      await rm(segment, { force: true });
    }
    await rm(concatListPath, { force: true });
  }
}

async function getAudioDuration(filePath) {
  const { stdout } = await run(ffprobePath(), [
    "-v",
    "error",
    "-show_entries",
    "format=duration",
    "-of",
    "default=noprint_wrappers=1:nokey=1",
    filePath
  ]);
  const duration = Number(stdout.trim());
  if (!Number.isFinite(duration) || duration <= 0) {
    throw new Error(`Unable to determine audio duration for ${filePath}`);
  }
  return duration;
}


async function verifyFinalMedia(filePath) {
  const verification = buildFinalVerificationPlan(filePath);
  const { stdout } = await run(ffprobePath(), verification.probeArgs);
  let probe;
  try {
    probe = JSON.parse(stdout);
  } catch (error) {
    throw new Error(`Unable to parse ffprobe output for ${filePath}: ${error.message}`);
  }
  validateFinalMediaProbe(probe, {
    width: renderSize.width,
    height: renderSize.height,
    fps,
    totalFrames,
    duration: renderDuration
  });
  await run(ffmpegPath(), verification.decodeArgs, { echo: true });
}

function assertOutputAvailability() {
  const conflicts = [finalOutput, stillOutput, workDir, status.filePath].filter((filePath) => existsSync(filePath));
  if (conflicts.length > 0 && !overwrite) {
    throw new Error(`Render output/job already exists; set unique VIS_OUTPUT_NAME and VIS_JOB_ID, or VIS_OVERWRITE=1:\n${conflicts.join("\n")}`);
  }
}

async function safeRemoveTree(targetPath) {
  const safeTarget = assertSafeRecursiveTarget(targetPath, { outputDir, workDir });
  await rm(safeTarget, { recursive: true, force: true });
}
