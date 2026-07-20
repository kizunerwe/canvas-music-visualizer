import path from "node:path";

export function resolveExplicitRenderIdentity(env = process.env) {
  const outputName = String(env.VIS_OUTPUT_NAME || "").trim();
  const jobId = String(env.VIS_JOB_ID || "").trim();
  if (!outputName) throw new Error("VIS_OUTPUT_NAME must be set explicitly and uniquely");
  if (!jobId) throw new Error("VIS_JOB_ID must be set explicitly and uniquely");
  return { outputName, jobId };
}

export function assertSafeRecursiveTarget(targetPath, { outputDir, workDir }) {
  const target = path.resolve(targetPath);
  const outputRoot = path.resolve(outputDir);
  const jobRoot = path.resolve(workDir);
  const insideJob = target === jobRoot || isInside(target, jobRoot);
  const insideOutputs = isInside(target, outputRoot);
  if (!insideJob || !insideOutputs || target === outputRoot) {
    throw new Error(`Unsafe recursive removal target: ${target}`);
  }
  return target;
}

export function shouldRegisterSegments(keepFrames) {
  return Boolean(keepFrames);
}

export function buildFinalVerificationPlan(filePath) {
  return {
    probeArgs: [
      "-v", "error", "-count_frames", "-show_streams", "-show_format", "-of", "json", filePath
    ],
    decodeArgs: ["-v", "error", "-xerror", "-i", filePath, "-map", "0:v:0", "-f", "null", "-"]
  };
}

export function validateFinalMediaProbe(probe, expected) {
  const streams = Array.isArray(probe?.streams) ? probe.streams : [];
  const videos = streams.filter((stream) => stream.codec_type === "video");
  const audios = streams.filter((stream) => stream.codec_type === "audio");
  if (videos.length !== 1) throw new Error(`Final media must contain exactly 1 video stream; found ${videos.length}`);
  if (audios.length !== 1) throw new Error(`Final media must contain exactly 1 audio stream; found ${audios.length}`);

  const video = videos[0];
  const audio = audios[0];
  if (Number(video.width) !== expected.width || Number(video.height) !== expected.height) {
    throw new Error(`Final video must be ${expected.width}x${expected.height}; found ${video.width}x${video.height}`);
  }
  const actualFps = parseRate(video.avg_frame_rate || video.r_frame_rate);
  if (!Number.isFinite(actualFps) || Math.abs(actualFps - expected.fps) > 1e-3) {
    throw new Error(`Final video must be ${expected.fps} fps; found ${video.avg_frame_rate || video.r_frame_rate}`);
  }
  const frameCount = Number(video.nb_read_frames || video.nb_frames);
  if (!Number.isInteger(frameCount) || frameCount !== expected.totalFrames) {
    throw new Error(`Final video must contain ${expected.totalFrames} frames; found ${video.nb_read_frames || video.nb_frames}`);
  }
  if (Number(audio.sample_rate) !== 48000 || Number(audio.channels) !== 2) {
    throw new Error(`Final audio must be 48000 Hz stereo; found ${audio.sample_rate} Hz, ${audio.channels} channel(s)`);
  }

  const frameTolerance = 1 / expected.fps + 1e-3;
  const aacTolerance = Math.max(frameTolerance, 1024 / 48000 + 1e-3);
  assertDuration("video", readDuration(video), expected.duration, frameTolerance);
  assertDuration("audio", readDuration(audio), expected.duration, aacTolerance);
  assertDuration("container", readDuration(probe?.format), expected.duration, aacTolerance);
  return { frameCount, actualFps };
}

function isInside(target, root) {
  const relative = path.relative(root, target);
  return relative !== "" && !relative.startsWith("..") && !path.isAbsolute(relative);
}

function parseRate(value) {
  const [numerator, denominator = "1"] = String(value || "").split("/").map(Number);
  return denominator ? numerator / denominator : NaN;
}

function readDuration(value) {
  const duration = Number(value?.duration);
  return Number.isFinite(duration) ? duration : NaN;
}

function assertDuration(label, actual, expected, tolerance) {
  if (!Number.isFinite(actual) || Math.abs(actual - expected) > tolerance) {
    throw new Error(`Final ${label} duration ${actual} differs from planned ${expected} by more than ${tolerance.toFixed(4)}s`);
  }
}
