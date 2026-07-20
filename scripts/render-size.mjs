const PRESETS = new Map([
  ["4k", { width: 3840, height: 2160, label: "4k", suffix: "" }],
  ["2160p", { width: 3840, height: 2160, label: "4k", suffix: "" }],
  ["1080p", { width: 1920, height: 1080, label: "1080p", suffix: "-1080p" }],
  ["720p", { width: 1280, height: 720, label: "720p", suffix: "-720p" }],
  ["480p", { width: 854, height: 480, label: "480p", suffix: "-480p" }]
]);

export function getRenderSize(env = process.env) {
  const rawSize = env.VIS_PREVIEW_SIZE?.trim().toLowerCase() || "720p";
  const preset = PRESETS.get(rawSize);
  if (preset) {
    return preset;
  }

  const custom = rawSize.match(/^(\d{3,5})x(\d{3,5})$/);
  if (custom) {
    const width = Number(custom[1]);
    const height = Number(custom[2]);
    return {
      width,
      height,
      label: `${width}x${height}`,
      suffix: `-${width}x${height}`
    };
  }

  throw new Error(`Invalid VIS_PREVIEW_SIZE value: ${env.VIS_PREVIEW_SIZE}`);
}
