import os from "node:os";
import { getRenderSize } from "./render-size.mjs";

export function resolveRenderWorkerCount(env = process.env, options = {}) {
  const requested = Number(env.VIS_RENDER_WORKERS ?? "");
  if (Number.isFinite(requested) && requested > 0) {
    return Math.floor(requested);
  }

  const available = options.availableParallelism ?? getAvailableParallelism();
  const maxReasonable = options.maxReasonable ?? 12;
  return Math.max(2, Math.min(maxReasonable, Math.floor(available / 4) || 1));
}

export function resolveChunkSeconds(env = process.env, renderSize) {
  if (String(env.VIS_RENDER_CHUNK_SECONDS ?? "").trim()) {
    throw new Error("VIS_RENDER_CHUNK_SECONDS is not supported; use VIS_CHUNK_SECONDS");
  }
  const requested = Number(env.VIS_CHUNK_SECONDS ?? "");
  if (Number.isFinite(requested) && requested > 0) {
    return requested;
  }
  return renderSize.width >= 3840 ? 12 : 20;
}

export function resolveRenderRange(env = process.env, sourceDuration, tolerance = 1e-3) {
  const renderStart = readRangeNumber(env.VIS_RENDER_START, 0, "VIS_RENDER_START");
  if (renderStart < 0) {
    throw new Error("VIS_RENDER_START must be greater than or equal to 0");
  }
  if (renderStart > sourceDuration + tolerance) {
    throw new Error("Render range exceeds source audio duration");
  }

  const clampedStart = Math.min(renderStart, sourceDuration);
  const defaultDuration = sourceDuration - clampedStart;
  const renderDuration = readRangeNumber(env.VIS_RENDER_DURATION, defaultDuration, "VIS_RENDER_DURATION");
  if (renderDuration <= 0) {
    throw new Error("VIS_RENDER_DURATION must be greater than 0");
  }

  const requestedEnd = clampedStart + renderDuration;
  if (requestedEnd > sourceDuration + tolerance) {
    throw new Error("Render range exceeds source audio duration");
  }

  const renderEnd = Math.min(requestedEnd, sourceDuration);
  return {
    renderStart: roundSeconds(clampedStart),
    renderDuration: roundSeconds(renderEnd - clampedStart),
    renderEnd: roundSeconds(renderEnd)
  };
}

export function buildRenderChunks(durationSeconds, chunkSeconds, startOffset = 0) {
  const chunks = [];
  let elapsed = 0;
  let index = 0;
  while (elapsed < durationSeconds - 1e-6) {
    const duration = Math.min(chunkSeconds, durationSeconds - elapsed);
    const start = startOffset + elapsed;
    chunks.push({
      index,
      start: roundSeconds(start),
      duration: roundSeconds(duration),
      end: roundSeconds(start + duration),
      label: formatLabel(start, start + duration)
    });
    elapsed += duration;
    index += 1;
  }
  return chunks;
}

export function buildRenderFrameChunks(durationSeconds, chunkSeconds, fps, startOffset = 0) {
  if (!Number.isFinite(fps) || fps <= 0) {
    throw new Error("fps must be greater than 0");
  }
  const totalFrames = Math.round(durationSeconds * fps);
  const chunkFrames = Math.max(1, Math.round(chunkSeconds * fps));
  const chunks = [];
  for (let startFrame = 0, index = 0; startFrame < totalFrames; startFrame += chunkFrames, index += 1) {
    const endFrame = Math.min(startFrame + chunkFrames, totalFrames);
    const start = startOffset + startFrame / fps;
    const end = startOffset + endFrame / fps;
    chunks.push({
      index,
      startFrame,
      endFrame,
      frameCount: endFrame - startFrame,
      start: roundSeconds(start),
      duration: roundSeconds((endFrame - startFrame) / fps),
      end: roundSeconds(end),
      label: formatLabel(start, end)
    });
  }
  return chunks;
}

export function resolveFinalRenderSize(env = process.env) {
  return getRenderSize({ VIS_PREVIEW_SIZE: env.VIS_RENDER_SIZE?.trim() || "720p" });
}

export function buildOutputStem({ outputName, versionLabel, renderSize, fps }) {
  const base = sanitizeFilePart(outputName || versionLabel || "visualizer-final");
  return `${base}-${renderSize.label}-${fps}fps`;
}

function readRangeNumber(value, fallback, name) {
  if (value === undefined || String(value).trim() === "") {
    return fallback;
  }
  const number = Number(value);
  if (!Number.isFinite(number)) {
    throw new Error(`${name} must be a finite number`);
  }
  return number;
}

function getAvailableParallelism() {
  return typeof os.availableParallelism === "function" ? os.availableParallelism() : os.cpus().length;
}

function formatLabel(startSeconds, endSeconds) {
  return `${formatTime(startSeconds)}-${formatTime(endSeconds)}`;
}

function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(minutes).padStart(2, "0")}m${String(secs).padStart(2, "0")}s`;
}

function roundSeconds(value) {
  return Math.round(value * 1000) / 1000;
}

function sanitizeFilePart(value) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
