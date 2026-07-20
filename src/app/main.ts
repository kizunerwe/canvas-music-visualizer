import "../styles/app.css";
import { ASSET_PATHS, SONG_META } from "../config";
import { mergeKaraokeLines, parseKaraokeJson, toKaraokeSidecarPath } from "../lyrics/karaoke";
import { filterDisplayLyrics, parseLrc } from "../lyrics/lrc";
import type { AudioFeatureData } from "../audio/features";
import { mergeAssetPaths } from "./assetPaths";
import { mergeSongMeta, parseSongMetaParams } from "./songMeta";
import { PlayerVisualizer } from "./visualizer";

declare global {
  interface Window {
    __VISUALIZER_READY__?: boolean;
    __VISUALIZER_RENDER_TIME__?: (time: number) => void;
  }
}

async function main(): Promise<void> {
  const canvas = document.querySelector<HTMLCanvasElement>("#scene");
  if (!canvas) {
    throw new Error("Missing #scene canvas");
  }
  const params = new URLSearchParams(window.location.search);
  const assetPaths = mergeAssetPaths(ASSET_PATHS, params);
  const songMeta = mergeSongMeta(SONG_META, parseSongMetaParams(params));
  const karaokePath = toKaraokeSidecarPath(assetPaths.lyrics);

  const [cover, features, lyricText, karaokeText] = await Promise.all([
    loadImage(assetPaths.cover),
    loadJson<AudioFeatureData>(assetPaths.features),
    loadText(assetPaths.lyrics),
    loadOptionalText(karaokePath)
  ]);
  const background = await loadOptionalImage(assetPaths.background);
  const lyrics = mergeKaraokeLines(
    filterDisplayLyrics(parseLrc(lyricText)),
    karaokeText ? parseKaraokeJson(karaokeText) : []
  );

  const visualizer = new PlayerVisualizer(canvas, {
    cover,
    background: background ?? cover,
    features,
    lyrics,
    meta: songMeta
  });

  const fixedTime = parseOptionalNumber(params.get("time"));
  const previewStart = parseOptionalNumber(params.get("previewStart")) ?? 0;

  window.__VISUALIZER_RENDER_TIME__ = (time: number) => {
    visualizer.render(time);
  };

  if (fixedTime !== undefined) {
    visualizer.render(fixedTime);
    window.__VISUALIZER_READY__ = true;
    return;
  }

  const startedAt = performance.now();
  const tick = () => {
    const elapsed = (performance.now() - startedAt) / 1000;
    visualizer.render(previewStart + elapsed);
    window.__VISUALIZER_READY__ = true;
    requestAnimationFrame(tick);
  };
  tick();
}

async function loadJson<T>(path: string): Promise<T> {
  const response = await fetch(path);
  if (!response.ok) {
    throw new Error(`Failed to load JSON ${path}: ${response.status}`);
  }
  return response.json() as Promise<T>;
}

async function loadText(path: string): Promise<string> {
  const response = await fetch(path);
  if (!response.ok) {
    throw new Error(`Failed to load text ${path}: ${response.status}`);
  }
  return response.text();
}

async function loadOptionalText(path: string): Promise<string | undefined> {
  const response = await fetch(path);
  if (!response.ok) {
    return undefined;
  }
  return response.text();
}

function loadImage(path: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Failed to load image ${path}`));
    image.src = path;
  });
}

function loadOptionalImage(path: string): Promise<HTMLImageElement | undefined> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(undefined);
    image.src = path;
  });
}

function parseOptionalNumber(value: string | null): number | undefined {
  if (value === null || value.trim() === "") {
    return undefined;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

main().catch((error: unknown) => {
  console.error(error);
  const root = document.createElement("pre");
  root.textContent = error instanceof Error ? error.stack ?? error.message : String(error);
  root.style.color = "white";
  root.style.padding = "24px";
  document.body.append(root);
});
