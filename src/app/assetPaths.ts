export type AssetPaths = {
  cover: string;
  background: string;
  features: string;
  lyrics: string;
};

export function mergeAssetPaths(base: AssetPaths, params: URLSearchParams): AssetPaths {
  return {
    cover: params.get("cover")?.trim() || base.cover,
    background: params.get("background")?.trim() || base.background,
    features: params.get("analysis")?.trim() || base.features,
    lyrics: params.get("lyrics")?.trim() || base.lyrics
  };
}
