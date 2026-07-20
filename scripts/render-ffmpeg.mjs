const RENDER_FORMATS = new Map([
  ["mp4", { outputExtension: "mp4", segmentExtension: "mp4" }],
  ["prores", { outputExtension: "mov", segmentExtension: "mov" }],
  ["ffv1", { outputExtension: "mkv", segmentExtension: "mkv" }]
]);

const AUDIO_CODECS = new Set(["aac", "alac", "flac", "pcm_s16le", "pcm_s24le", "copy"]);

export function resolveRenderFormat(env = process.env) {
  const format = String(env.VIS_RENDER_FORMAT || "mp4").trim().toLowerCase();
  if (!RENDER_FORMATS.has(format)) {
    throw new Error(`Invalid VIS_RENDER_FORMAT value: ${env.VIS_RENDER_FORMAT}`);
  }
  return format;
}

export function resolveAudioCodec(env = process.env, renderFormat = resolveRenderFormat(env)) {
  const requested = String(env.VIS_AUDIO_CODEC || "").trim().toLowerCase();
  const codec = requested || defaultAudioCodecForFormat(renderFormat);
  if (!AUDIO_CODECS.has(codec)) {
    throw new Error(`Invalid VIS_AUDIO_CODEC value: ${env.VIS_AUDIO_CODEC}`);
  }
  return codec;
}

export function getRenderOutputExtension(renderFormat) {
  return getRenderFormatConfig(renderFormat).outputExtension;
}

export function getRenderSegmentExtension(renderFormat) {
  return getRenderFormatConfig(renderFormat).segmentExtension;
}

export function usesMovFaststart(renderFormat) {
  return renderFormat === "mp4" || renderFormat === "prores";
}

export function buildVideoSegmentArgs({ fps, frameCount, framePattern, outputPath, useNvenc, renderFormat = "mp4" }) {
  const args = [
    "-y",
    "-hide_banner",
    "-loglevel",
    "error",
    "-framerate",
    String(fps),
    "-start_number",
    "1",
    "-i",
    framePattern,
    "-frames:v",
    String(frameCount),
    "-an",
    "-fps_mode",
    "cfr",
    "-r",
    String(fps)
  ];

  if (renderFormat === "prores") {
    args.push(
      "-c:v",
      "prores_ks",
      "-profile:v",
      "3",
      "-pix_fmt",
      "yuv422p10le",
      "-vendor",
      "apl0",
      "-bits_per_mb",
      "8000"
    );
  } else if (renderFormat === "ffv1") {
    args.push(
      "-c:v",
      "ffv1",
      "-level",
      "3",
      "-g",
      "1",
      "-slices",
      "24",
      "-slicecrc",
      "1",
      "-pix_fmt",
      "rgb24"
    );
  } else if (useNvenc) {
    args.push(
      "-c:v",
      "h264_nvenc",
      "-preset",
      "p7",
      "-tune",
      "hq",
      "-rc",
      "vbr",
      "-cq",
      "16",
      "-b:v",
      "80M",
      "-maxrate",
      "120M",
      "-pix_fmt",
      "yuv420p",
      "-video_track_timescale",
      String(Math.round(fps * 1000))
    );
  } else {
    args.push(
      "-c:v",
      "libx264",
      "-preset",
      "slow",
      "-crf",
      "16",
      "-pix_fmt",
      "yuv420p",
      "-video_track_timescale",
      String(Math.round(fps * 1000))
    );
  }

  args.push(outputPath);
  return args;
}

export function buildFinalMuxArgs({
  audioPath,
  renderStart,
  renderDuration,
  videoPath,
  outputPath,
  renderFormat = "mp4",
  audioCodec = defaultAudioCodecForFormat(renderFormat)
}) {
  const args = [
    "-y",
    "-hide_banner",
    "-loglevel",
    "error",
    "-i",
    videoPath,
    "-ss",
    String(renderStart),
    "-t",
    String(renderDuration),
    "-i",
    audioPath,
    "-map",
    "0:v:0",
    "-map",
    "1:a:0",
    "-c:v",
    "copy",
    ...buildAudioArgs(audioCodec),
    "-t",
    String(renderDuration)
  ];
  if (usesMovFaststart(renderFormat)) {
    args.push("-movflags", "+faststart");
  }
  args.push(outputPath);
  return args;
}

function defaultAudioCodecForFormat(renderFormat) {
  if (renderFormat === "mp4") return "aac";
  if (renderFormat === "prores") return "pcm_s24le";
  if (renderFormat === "ffv1") return "flac";
  return "aac";
}

function buildAudioArgs(audioCodec) {
  if (audioCodec === "copy") {
    return ["-c:a", "copy"];
  }
  if (audioCodec === "aac") {
    return ["-c:a", "aac", "-b:a", "384k", "-ar", "48000", "-ac", "2"];
  }
  return ["-c:a", audioCodec, "-ar", "48000", "-ac", "2"];
}

function getRenderFormatConfig(renderFormat) {
  const config = RENDER_FORMATS.get(renderFormat);
  if (!config) {
    throw new Error(`Invalid render format: ${renderFormat}`);
  }
  return config;
}
