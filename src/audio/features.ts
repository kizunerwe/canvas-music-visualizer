export interface AudioFeatureFrame {
  time: number;
  low: number;
  mid: number;
  high: number;
  rms: number;
  bands: number[];
}

export interface AudioFeatureData {
  duration: number;
  fps: number;
  bandCount: number;
  frames: AudioFeatureFrame[];
}

const interpolate = (a: number, b: number, amount: number): number =>
  a + (b - a) * amount;

const interpolateFrame = (
  left: AudioFeatureFrame,
  right: AudioFeatureFrame,
  amount: number
): AudioFeatureFrame => {
  const bandCount = Math.max(left.bands.length, right.bands.length);
  const bands = Array.from({ length: bandCount }, (_, index) =>
    interpolate(left.bands[index] ?? 0, right.bands[index] ?? 0, amount)
  );

  return {
    time: interpolate(left.time, right.time, amount),
    low: interpolate(left.low, right.low, amount),
    mid: interpolate(left.mid, right.mid, amount),
    high: interpolate(left.high, right.high, amount),
    rms: interpolate(left.rms, right.rms, amount),
    bands
  };
};

export const getFeatureAt = (
  data: AudioFeatureData,
  time: number
): AudioFeatureFrame => {
  const { frames } = data;

  if (frames.length === 0) {
    throw new Error("Cannot read audio features from an empty frame list.");
  }

  if (frames.length === 1 || time <= frames[0].time) {
    return { ...frames[0], bands: [...frames[0].bands] };
  }

  const lastFrame = frames[frames.length - 1];
  if (time >= lastFrame.time) {
    return { ...lastFrame, bands: [...lastFrame.bands] };
  }

  let low = 0;
  let high = frames.length - 1;

  while (low <= high) {
    const middle = Math.floor((low + high) / 2);
    const frameTime = frames[middle].time;

    if (frameTime === time) {
      return { ...frames[middle], bands: [...frames[middle].bands] };
    }

    if (frameTime < time) {
      low = middle + 1;
    } else {
      high = middle - 1;
    }
  }

  const left = frames[Math.max(0, high)];
  const right = frames[Math.min(frames.length - 1, low)];
  const span = right.time - left.time;
  const amount = span === 0 ? 0 : (time - left.time) / span;

  return interpolateFrame(left, right, amount);
};

export const smoothFrames = (
  frames: AudioFeatureFrame[],
  alpha: number
): AudioFeatureFrame[] => {
  if (frames.length === 0) {
    return [];
  }

  const clampedAlpha = Math.min(1, Math.max(0, alpha));
  const smoothed: AudioFeatureFrame[] = [
    { ...frames[0], bands: [...frames[0].bands] }
  ];

  for (let index = 1; index < frames.length; index += 1) {
    const previous = smoothed[index - 1];
    const current = frames[index];
    const bandCount = Math.max(previous.bands.length, current.bands.length);

    smoothed.push({
      time: current.time,
      low: interpolate(previous.low, current.low, clampedAlpha),
      mid: interpolate(previous.mid, current.mid, clampedAlpha),
      high: interpolate(previous.high, current.high, clampedAlpha),
      rms: interpolate(previous.rms, current.rms, clampedAlpha),
      bands: Array.from({ length: bandCount }, (_, bandIndex) =>
        interpolate(
          previous.bands[bandIndex] ?? 0,
          current.bands[bandIndex] ?? 0,
          clampedAlpha
        )
      )
    });
  }

  return smoothed;
};
