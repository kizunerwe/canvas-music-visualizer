export function buildPreviewSections({ defaultSections, maxSections, overrideDuration, previewStarts }) {
  if (previewStarts?.trim()) {
    const fallbackDuration = overrideDuration ?? defaultSections[0]?.duration ?? 20;
    return parseStarts(previewStarts)
      .slice(0, maxSections)
      .map((start) => ({
        label: formatLabel(start, start + fallbackDuration),
        start,
        duration: fallbackDuration
      }));
  }

  return defaultSections.slice(0, maxSections).map((section) => {
    const duration = overrideDuration ?? section.duration;
    return {
      label: overrideDuration === undefined ? section.label : formatLabel(section.start, section.start + duration),
      start: section.start,
      duration
    };
  });
}

function parseStarts(value) {
  return value.split(",").map((rawValue) => {
    const start = Number(rawValue.trim());
    if (!Number.isFinite(start) || start < 0) {
      throw new Error(`Invalid VIS_PREVIEW_STARTS value: ${rawValue}`);
    }
    return start;
  });
}

function formatLabel(startSeconds, endSeconds) {
  return `${formatTime(startSeconds)}-${formatTime(endSeconds)}`;
}

function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(minutes).padStart(2, "0")}m${String(secs).padStart(2, "0")}s`;
}
