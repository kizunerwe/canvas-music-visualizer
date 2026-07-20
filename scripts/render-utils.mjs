import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, rm } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

export const rootDir = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
export const workspaceDir = path.resolve(rootDir, "..");
export const previewDir = path.join(rootDir, "outputs", "previews");

export function ffmpegPath() {
  return process.env.FFMPEG_PATH || "ffmpeg";
}

export function ffprobePath() {
  return process.env.FFPROBE_PATH || "ffprobe";
}

export function run(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: options.cwd ?? rootDir,
      env: options.env ?? process.env,
      stdio: options.stdio ?? ["ignore", "pipe", "pipe"],
      shell: false
    });
    let stdout = "";
    let stderr = "";
    child.stdout?.on("data", (chunk) => {
      stdout += chunk.toString();
      if (options.echo) process.stdout.write(chunk);
    });
    child.stderr?.on("data", (chunk) => {
      stderr += chunk.toString();
      if (options.echo) process.stderr.write(chunk);
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) {
        resolve({ stdout, stderr });
      } else {
        reject(new Error(`${command} exited with ${code}\n${stderr || stdout}`));
      }
    });
  });
}

export async function ensureCleanDir(dir) {
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
}

export async function startVite(port = 5174) {
  const viteEntry = path.join(rootDir, "node_modules", "vite", "bin", "vite.js");
  const child = spawn(process.execPath, [viteEntry, "--host", "127.0.0.1", "--port", String(port)], {
    cwd: rootDir,
    stdio: ["ignore", "pipe", "pipe"],
    shell: false
  });

  child.stdout.on("data", (chunk) => process.stdout.write(chunk));
  child.stderr.on("data", (chunk) => process.stderr.write(chunk));

  const url = `http://127.0.0.1:${port}/`;
  await waitForHttp(url, 30000);
  return {
    url,
    stop: () => {
      if (!child.killed) {
        child.kill();
      }
    }
  };
}

export async function waitForHttp(url, timeoutMs) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(url);
      if (response.ok) {
        return;
      }
    } catch {
      // Server is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

export async function hasNvenc() {
  const forcedEncoder = process.env.VIS_FORCE_ENCODER?.trim().toLowerCase() || "";
  if (forcedEncoder === "libx264" || forcedEncoder === "cpu") {
    return false;
  }
  if (forcedEncoder === "h264_nvenc" || forcedEncoder === "nvenc") {
    return true;
  }

  try {
    const { stdout } = await run(ffmpegPath(), ["-hide_banner", "-encoders"]);
    const linuxCudaLibs =
      process.platform === "linux"
        ? await getLinuxCudaLibraryList()
        : "";
    return shouldUseNvenc({
      encoderList: stdout,
      platform: process.platform,
      linuxCudaLibraryList: linuxCudaLibs
    });
  } catch {
    return false;
  }
}

export function shouldUseNvenc({
  forcedEncoder = "",
  encoderList = "",
  platform = process.platform,
  linuxCudaLibraryList = ""
} = {}) {
  const normalizedForce = forcedEncoder.trim().toLowerCase();
  if (normalizedForce === "libx264" || normalizedForce === "cpu") {
    return false;
  }
  if (normalizedForce === "h264_nvenc" || normalizedForce === "nvenc") {
    return true;
  }

  if (!encoderList.includes("h264_nvenc")) {
    return false;
  }

  if (platform === "linux") {
    return linuxCudaLibraryList.includes("libcuda.so.1");
  }

  return true;
}

export function resolveScreenshotTimeoutMs(env = process.env, mode = "preview") {
  const requested = Number(env.VIS_SCREENSHOT_TIMEOUT_MS ?? "");
  if (Number.isFinite(requested) && requested > 0) {
    return Math.floor(requested);
  }

  return mode === "final" ? 120000 : 60000;
}

export function buildChromiumLaunchArgs(env = process.env, platform = process.platform) {
  const forceGpu = /^(1|true|yes)$/i.test(String(env.VIS_FORCE_GPU || ""));
  const baseArgs = ["--disable-dev-shm-usage"];
  if (forceGpu || platform !== "linux") {
    return [
      "--enable-gpu",
      "--ignore-gpu-blocklist",
      "--use-angle=d3d11",
      "--enable-features=CanvasOopRasterization",
      ...baseArgs
    ];
  }

  return baseArgs;
}

export function requireFile(filePath, hint) {
  if (!existsSync(filePath)) {
    throw new Error(`Missing required file: ${filePath}${hint ? `\n${hint}` : ""}`);
  }
}

async function getLinuxCudaLibraryList() {
  try {
    const { stdout } = await run("sh", ["-lc", "ldconfig -p | grep -F libcuda.so.1 || true"]);
    return stdout;
  } catch {
    return "";
  }
}
