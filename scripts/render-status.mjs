import path from "node:path";
import { mkdir, writeFile } from "node:fs/promises";
import { previewDir, rootDir, workspaceDir } from "./render-utils.mjs";

export function getStatusDir(env = process.env) {
  return path.resolve(env.VIS_STATUS_DIR || path.join(previewDir, "..", "status"));
}

export function sanitizeJobId(value) {
  return String(value)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function toRootRelativePath(filePath) {
  const relative = path.relative(rootDir, filePath);
  return relative.replace(/\\/g, "/");
}

export function createRenderStatusTracker({
  jobId,
  type,
  title,
  versionLabel,
  renderSize,
  fps,
  audioPath
}) {
  const statusDir = getStatusDir();
  const normalizedJobId = sanitizeJobId(jobId || `${type}-${Date.now()}`);
  const filePath = path.join(statusDir, `job-${normalizedJobId}.json`);
  const state = {
    schemaVersion: 1,
    jobId: normalizedJobId,
    type,
    title,
    versionLabel: versionLabel || "",
    renderSize,
    fps,
    audioPath,
    phase: "starting",
    percent: 0,
    totalFrames: 0,
    completedFrames: 0,
    startedAt: now(),
    updatedAt: now(),
    logs: [],
    files: []
  };
  let writeChain = Promise.resolve();

  const persist = () => {
    state.updatedAt = now();
    const payload = `${JSON.stringify(state, null, 2)}\n`;
    writeChain = writeChain.then(async () => {
      await mkdir(statusDir, { recursive: true });
      await writeFile(filePath, payload, "utf8");
    });
    return writeChain;
  };

  const pushLog = (message) => {
    state.logs.push({ ts: now(), message });
    if (state.logs.length > 120) {
      state.logs.splice(0, state.logs.length - 120);
    }
  };

  return {
    filePath,
    async init(initialState = {}, message) {
      Object.assign(state, initialState);
      if (message) {
        pushLog(message);
      }
      await persist();
    },
    async update(patch = {}, message) {
      Object.assign(state, patch);
      if (message) {
        pushLog(message);
      }
      await persist();
    },
    async addFile(file) {
      state.files = [...state.files, file];
      await persist();
    },
    async complete(patch = {}, message = "Render completed") {
      Object.assign(state, patch, {
        phase: "completed",
        percent: 100,
        completedAt: now()
      });
      pushLog(message);
      await persist();
    },
    async fail(error, patch = {}) {
      Object.assign(state, patch);
      state.phase = "failed";
      state.error = formatError(error);
      state.completedAt = now();
      pushLog(`Failed: ${state.error}`);
      await persist();
    },
    flush() {
      return writeChain;
    }
  };
}

function now() {
  return new Date().toISOString();
}

function formatError(error) {
  if (error instanceof Error) {
    return error.stack || error.message;
  }
  return String(error);
}
