import os from "node:os";
import path from "node:path";
import process from "node:process";
import { readdir, readFile, writeFile, mkdir } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { getStatusDir } from "./render-status.mjs";
import { workspaceDir } from "./render-utils.mjs";

const execFileAsync = promisify(execFile);
const statusDir = getStatusDir(process.env);
const intervalMs = Math.max(1000, Number(process.env.VIS_MONITOR_INTERVAL_MS || "2000"));
const watchPath = path.resolve(process.env.VIS_MONITOR_PATH || workspaceDir);

let lastCpuSample;

await mkdir(statusDir, { recursive: true });
await updateSnapshots();

if (!/^(1|true)$/i.test(process.env.VIS_MONITOR_ONCE || "")) {
  setInterval(() => {
    updateSnapshots().catch((error) => {
      console.error(error);
    });
  }, intervalMs);
}

async function updateSnapshots() {
  const [system, jobs] = await Promise.all([collectSystemStatus(), collectJobs()]);
  await writeFile(path.join(statusDir, "system.json"), `${JSON.stringify(system, null, 2)}\n`, "utf8");
  await writeFile(
    path.join(statusDir, "index.json"),
    `${JSON.stringify({ updatedAt: new Date().toISOString(), jobs }, null, 2)}\n`,
    "utf8"
  );
}

async function collectJobs() {
  const entries = await readdir(statusDir, { withFileTypes: true });
  const jobs = [];
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.startsWith("job-") || !entry.name.endsWith(".json")) {
      continue;
    }
    try {
      const payload = JSON.parse(await readFile(path.join(statusDir, entry.name), "utf8"));
      jobs.push(payload);
    } catch {
      // Ignore partially written or corrupt files and try again next interval.
    }
  }
  return jobs.sort((left, right) => String(right.updatedAt).localeCompare(String(left.updatedAt)));
}

async function collectSystemStatus() {
  const cpu = await getCpuStatus();
  const memory = getMemoryStatus();
  const disk = await getDiskStatus();
  const processes = await getRenderProcesses();
  return {
    updatedAt: new Date().toISOString(),
    hostname: os.hostname(),
    platform: os.platform(),
    arch: os.arch(),
    uptimeSec: os.uptime(),
    loadAverage: os.loadavg(),
    cpu,
    memory,
    disk,
    processes
  };
}

async function getCpuStatus() {
  if (process.platform === "linux") {
    try {
      const contents = await readFile("/proc/stat", "utf8");
      const line = contents.split("\n")[0] || "";
      const values = line
        .trim()
        .split(/\s+/)
        .slice(1)
        .map((value) => Number(value));
      const idle = (values[3] || 0) + (values[4] || 0);
      const total = values.reduce((sum, value) => sum + value, 0);
      const sample = { idle, total };
      if (!lastCpuSample) {
        lastCpuSample = sample;
        return { usagePercent: null };
      }
      const idleDelta = sample.idle - lastCpuSample.idle;
      const totalDelta = sample.total - lastCpuSample.total;
      lastCpuSample = sample;
      const usagePercent = totalDelta > 0 ? Math.round((1 - idleDelta / totalDelta) * 1000) / 10 : null;
      return { usagePercent };
    } catch {
      return { usagePercent: null };
    }
  }

  return { usagePercent: null };
}

function getMemoryStatus() {
  const totalBytes = os.totalmem();
  const freeBytes = os.freemem();
  const usedBytes = totalBytes - freeBytes;
  return {
    totalBytes,
    freeBytes,
    usedBytes,
    usedPercent: totalBytes > 0 ? Math.round((usedBytes / totalBytes) * 1000) / 10 : 0
  };
}

async function getDiskStatus() {
  try {
    const { stdout } = await execFileAsync("df", ["-kP", watchPath]);
    const lines = stdout.trim().split("\n");
    const row = lines[1]?.trim().split(/\s+/);
    if (!row || row.length < 6) {
      return null;
    }
    const totalKb = Number(row[1]);
    const usedKb = Number(row[2]);
    const availableKb = Number(row[3]);
    const percent = Number(String(row[4]).replace("%", ""));
    return {
      mount: row[5],
      totalBytes: totalKb * 1024,
      usedBytes: usedKb * 1024,
      availableBytes: availableKb * 1024,
      usedPercent: percent
    };
  } catch {
    return null;
  }
}

async function getRenderProcesses() {
  if (process.platform !== "linux") {
    return [];
  }

  try {
    const { stdout } = await execFileAsync("ps", [
      "-eo",
      "pid=,pcpu=,pmem=,etime=,args=",
      "--sort=-pcpu"
    ]);
    return stdout
      .trim()
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map(parseProcessLine)
      .filter(Boolean)
      .filter((item) =>
        /node|ffmpeg|chromium|chrome|python3 -m http\.server/i.test(item.command)
      )
      .slice(0, 12);
  } catch {
    return [];
  }
}

function parseProcessLine(line) {
  const match = line.match(/^(\d+)\s+([\d.]+)\s+([\d.]+)\s+(\S+)\s+(.+)$/);
  if (!match) {
    return null;
  }
  return {
    pid: Number(match[1]),
    cpuPercent: Number(match[2]),
    memPercent: Number(match[3]),
    elapsed: match[4],
    command: match[5]
  };
}
