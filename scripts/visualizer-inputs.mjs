import path from "node:path";
import { rootDir, workspaceDir } from "./render-utils.mjs";

const defaultAudioPath = path.join(workspaceDir, "assets", "audio.wav");
const defaultLyricsPath = path.join(workspaceDir, "assets", "lyrics.lrc");
const defaultAnalysisPath = path.join(rootDir, "public", "analysis", "features.json");
const defaultPublicLyricsPath = path.join(rootDir, "public", "lyrics", "lyrics.lrc");
const defaultCoverPath = path.join(rootDir, "public", "assets", "cover.png");
const defaultBackgroundPath = path.join(rootDir, "public", "assets", "background.png");

export function getVisualizerInputs(env = process.env) {
  return {
    audioPath: resolveInputPath(env.VIS_AUDIO_PATH, defaultAudioPath),
    lyricsPath: resolveInputPath(env.VIS_LYRICS_PATH, defaultLyricsPath),
    analysisPath: resolveInputPath(env.VIS_ANALYSIS_PATH, defaultAnalysisPath, rootDir),
    publicLyricsPath: resolveInputPath(env.VIS_PUBLIC_LYRICS_PATH, defaultPublicLyricsPath, rootDir),
    coverPath: resolveInputPath(env.VIS_COVER_PATH, defaultCoverPath, rootDir),
    backgroundPath: resolveInputPath(env.VIS_BACKGROUND_PATH, defaultBackgroundPath, rootDir)
  };
}

function resolveInputPath(rawPath, defaultPath, baseDir = workspaceDir) {
  if (!rawPath || rawPath.trim() === "") {
    return defaultPath;
  }

  const normalized = rawPath.trim();
  return path.isAbsolute(normalized) || path.win32.isAbsolute(normalized)
    ? normalized
    : path.resolve(baseDir, normalized);
}
