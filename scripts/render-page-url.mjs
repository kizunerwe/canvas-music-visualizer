export function getSongMetaOverridesFromEnv(env = process.env) {
  return compact({
    title: env.VIS_TITLE,
    artist: env.VIS_ARTIST,
    release: env.VIS_RELEASE,
    versionLabel: env.VIS_VERSION_LABEL,
    renderLabel: env.VIS_RENDER_LABEL,
    credit: env.VIS_CREDIT
  });
}

export function buildRenderAssetOverrides(inputs = {}) {
  return compact({
    analysis: inputs.analysisPath ? toViteServePath(inputs.analysisPath) : undefined,
    lyrics: inputs.publicLyricsPath ? toViteServePath(inputs.publicLyricsPath) : undefined,
    cover: inputs.coverPath ? toViteServePath(inputs.coverPath) : undefined,
    background: inputs.backgroundPath ? toViteServePath(inputs.backgroundPath) : undefined
  });
}

export function buildRenderPageUrl(baseUrl, { time, previewStart, meta = {}, assets = {} } = {}) {
  const url = new URL(baseUrl);
  if (time !== undefined) {
    url.searchParams.set("time", String(time));
  }
  if (previewStart !== undefined) {
    url.searchParams.set("previewStart", String(previewStart));
  }
  if (meta.title) {
    url.searchParams.set("title", meta.title);
  }
  if (meta.artist) {
    url.searchParams.set("artist", meta.artist);
  }
  if (meta.release) {
    url.searchParams.set("release", meta.release);
  }
  if (meta.versionLabel) {
    url.searchParams.set("version", meta.versionLabel);
  }
  if (meta.renderLabel) {
    url.searchParams.set("render", meta.renderLabel);
  }
  if (meta.credit) {
    url.searchParams.set("credit", meta.credit);
  }
  if (assets.analysis) {
    url.searchParams.set("analysis", assets.analysis);
  }
  if (assets.lyrics) {
    url.searchParams.set("lyrics", assets.lyrics);
  }
  if (assets.cover) {
    url.searchParams.set("cover", assets.cover);
  }
  if (assets.background) {
    url.searchParams.set("background", assets.background);
  }
  return url.toString();
}

export function buildCapturePageUrl(baseUrl, { time, meta = {}, assets = {} } = {}) {
  return buildRenderPageUrl(baseUrl, { time, meta, assets });
}

function compact(values) {
  return Object.fromEntries(
    Object.entries(values)
      .map(([key, value]) => [key, typeof value === "string" ? value.trim() : value])
      .filter(([, value]) => value)
  );
}

function toViteServePath(filePath) {
  return `/@fs/${filePath.replace(/\\/g, "/")}`;
}
