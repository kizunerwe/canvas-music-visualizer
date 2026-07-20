export type SongMetaOverrides = {
  title?: string;
  artist?: string;
  release?: string;
  versionLabel?: string;
  renderLabel?: string;
  credit?: string;
};

export type RenderAssetOverrides = {
  analysis?: string;
  lyrics?: string;
  cover?: string;
  background?: string;
};

export type RenderPageOptions = {
  time?: number;
  previewStart?: number;
  meta?: SongMetaOverrides;
  assets?: RenderAssetOverrides;
};

export function getSongMetaOverridesFromEnv(env?: NodeJS.ProcessEnv): SongMetaOverrides;

export function buildRenderAssetOverrides(inputs?: {
  analysisPath?: string;
  publicLyricsPath?: string;
  coverPath?: string;
  backgroundPath?: string;
}): RenderAssetOverrides;

export function buildRenderPageUrl(baseUrl: string, options?: RenderPageOptions): string;

export function buildCapturePageUrl(
  baseUrl: string,
  options?: Omit<RenderPageOptions, "previewStart">
): string;
