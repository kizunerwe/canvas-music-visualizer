import type { LyricLine } from "./lrc";
import { getKaraokeLineProgress } from "./karaoke";

export type LyricTrackOptions = {
  centerY: number;
  lineGap: number;
  transitionDuration: number;
  visibleRadius: number;
};

export type LyricTrackItem = {
  line: LyricLine;
  index: number;
  isCurrent: boolean;
  y: number;
  distance: number;
  opacity: number;
  fontSize: number;
  weight: number;
  shadowBlur: number;
  highlightMix: number;
  dimMix: number;
};

export type LyricInterludePhase = "normal" | "hold" | "dim" | "exit" | "empty" | "enter" | "ending-hold" | "ending-exit" | "ending-empty";

export type LyricInterludeState = {
  phase: LyricInterludePhase;
  progress: number;
  startedAt?: number;
  endsAt?: number;
  fadeStartedAt?: number;
  isEntryBoundary?: boolean;
  entryRecoveryProgress?: number;
};

export type LyricTrack = {
  current?: LyricLine;
  next?: LyricLine;
  currentIndex: number;
  progress: number;
  virtualIndex: number;
  items: LyricTrackItem[];
  interlude: LyricInterludeState;
};

export function buildLyricTrack(lines: LyricLine[], time: number, options: LyricTrackOptions): LyricTrack {
  if (lines.length === 0) {
    return {
      currentIndex: -1,
      progress: 0,
      virtualIndex: 0,
      items: [],
      interlude: { phase: "normal", progress: 0 }
    };
  }

  const currentIndex = findCurrentIndex(lines, time);
  const safeCurrentIndex = Math.max(0, currentIndex);
  const current = currentIndex >= 0 ? lines[currentIndex] : undefined;
  const nextIndex = findNextTimestampIndex(lines, safeCurrentIndex);
  const next = nextIndex >= 0 ? lines[nextIndex] : (currentIndex < 0 ? lines[0] : undefined);
  const initialEntry = getInitialEntryState(lines[0], time);
  if (currentIndex < 0) {
    if (initialEntry.phase === "enter") {
      return buildInterludeTrack(lines, -1, 0, time, options, 0, initialEntry);
    }
    return {
      current,
      next,
      currentIndex,
      progress: 0,
      virtualIndex: 0,
      items: [],
      interlude: initialEntry
    };
  }
  const progress = getKaraokeLineProgress(current, time, next?.time);
  const interludeCurrentIndex = getInterludeCurrentIndex(lines, currentIndex, time);
  const interludeNextIndex = findNextTimestampIndex(lines, Math.max(0, interludeCurrentIndex));
  const entryRecoveryProgress = getLongInterludeEntryRecoveryProgress(lines, currentIndex, time)
    ?? getInitialEntryRecoveryProgress(lines, currentIndex, time);
  const interlude = {
    ...getInterludeState(lines, interludeCurrentIndex, time),
    isEntryBoundary: isLongInterludeEntryBoundary(lines, currentIndex, time),
    entryRecoveryProgress
  };
  if (interlude.phase !== "normal") {
    return buildInterludeTrack(lines, interludeCurrentIndex, interludeNextIndex, time, options, progress, interlude);
  }
  if (entryRecoveryProgress !== undefined) {
    return buildLongInterludeRecoveryTrack(lines, safeCurrentIndex, time, options, progress, interlude, entryRecoveryProgress);
  }
  const virtualIndex = getVirtualIndex(lines, currentIndex, time, options.transitionDuration);
  const start = Math.max(0, Math.min(Math.floor(virtualIndex), safeCurrentIndex) - options.visibleRadius);
  const end = Math.min(lines.length - 1, Math.max(Math.ceil(virtualIndex), safeCurrentIndex) + options.visibleRadius);
  const items: LyricTrackItem[] = [];
  const highlightMixes = getHighlightMixes(lines, safeCurrentIndex, time, 0.36);

  for (let index = start; index <= end; index += 1) {
    items.push(buildTrackItem(lines[index], index, safeCurrentIndex, virtualIndex, highlightMixes, options));
  }

  return {
    current,
    next,
    currentIndex,
    progress,
    virtualIndex,
    items,
    interlude
  };
}

function buildTrackItem(
  line: LyricLine,
  index: number,
  currentIndex: number,
  virtualIndex: number,
  highlightMixes: Map<number, number>,
  options: LyricTrackOptions
): LyricTrackItem {
  const distance = index - virtualIndex;
  const identityDistance = Math.abs(index - currentIndex);
  const emphasis = highlightMixes.get(index) ?? 0;
  const nearbyBoost = identityDistance <= 1 || emphasis > 0 ? 1 : 0;
  return {
    line,
    index,
    isCurrent: index === currentIndex,
    y: options.centerY + distance * options.lineGap,
    distance,
    opacity: 0.24 + nearbyBoost * 0.14 + emphasis * 0.58,
    fontSize: 48 + nearbyBoost * 6 + emphasis * 26,
    weight: 420 + nearbyBoost * 60 + emphasis * 150,
    shadowBlur: 8 + nearbyBoost * 8 + emphasis * 16,
    highlightMix: emphasis,
    dimMix: 0
  };
}

function getInterludeCurrentIndex(lines: LyricLine[], currentIndex: number, time: number): number {
  if (currentIndex <= 0) {
    return currentIndex;
  }
  const current = lines[currentIndex];
  const firstTokenStart = getFirstSungTokenStart(current);
  if (firstTokenStart === undefined || time >= firstTokenStart) {
    return currentIndex;
  }
  const previousIndex = findPreviousTimestampIndex(lines, currentIndex);
  if (previousIndex < 0) {
    return currentIndex;
  }
  const previous = lines[previousIndex];
  const previousTokenEnd = getLastSungTokenEnd(previous);
  if (previousTokenEnd === undefined || !isDifferentSource(previous, current) || current.time - previousTokenEnd < LONG_INTERLUDE_SECONDS) {
    return currentIndex;
  }
  return previousIndex;
}

function getFirstSungTokenStart(line: LyricLine | undefined): number | undefined {
  return line?.tokens?.find((token) => token.text.trim().length > 0)?.start;
}

function isLongInterludeEntryBoundary(lines: LyricLine[], currentIndex: number, time: number): boolean {
  return getLongInterludeEntryStart(lines, currentIndex) !== undefined
    && Math.abs(time - getLongInterludeEntryStart(lines, currentIndex)!) <= 0.000001;
}

function getLongInterludeEntryRecoveryProgress(lines: LyricLine[], currentIndex: number, time: number): number | undefined {
  const entryStart = getLongInterludeEntryStart(lines, currentIndex);
  if (entryStart === undefined || time < entryStart || time > entryStart + INTERLUDE_RECOVERY_SECONDS) {
    return undefined;
  }
  return smootherstep(entryStart, entryStart + INTERLUDE_RECOVERY_SECONDS, time);
}

function getLongInterludeEntryStart(lines: LyricLine[], currentIndex: number): number | undefined {
  if (currentIndex <= 0) {
    return undefined;
  }
  const current = lines[currentIndex];
  const firstTokenStart = getFirstSungTokenStart(current);
  const previousIndex = findPreviousTimestampIndex(lines, currentIndex);
  if (firstTokenStart === undefined || previousIndex < 0) {
    return undefined;
  }
  const previous = lines[previousIndex];
  const previousTokenEnd = getLastSungTokenEnd(previous);
  if (previousTokenEnd === undefined || !isDifferentSource(previous, current) || firstTokenStart - previousTokenEnd < LONG_INTERLUDE_SECONDS) {
    return undefined;
  }
  return firstTokenStart;
}

function getInitialEntryState(firstLine: LyricLine | undefined, time: number): LyricInterludeState {
  if (!firstLine) {
    return { phase: "normal", progress: 0 };
  }
  const firstVisualStart = getFirstSungTokenStart(firstLine) ?? firstLine.time;
  if (time >= firstVisualStart) {
    return { phase: "normal", progress: 0 };
  }
  const startedAt = Math.max(0, firstVisualStart - INITIAL_ENTRY_SECONDS);
  if (time < startedAt) {
    return { phase: "normal", progress: 0 };
  }
  return {
    phase: "enter",
    progress: clamp01((time - startedAt) / Math.max(0.000001, firstVisualStart - startedAt)),
    startedAt,
    fadeStartedAt: startedAt
  };
}

function getInitialEntryRecoveryProgress(lines: LyricLine[], currentIndex: number, time: number): number | undefined {
  if (currentIndex !== 0) {
    return undefined;
  }
  const firstVisualStart = getFirstSungTokenStart(lines[0]) ?? lines[0].time;
  if (time < firstVisualStart || time > firstVisualStart + INTERLUDE_RECOVERY_SECONDS) {
    return undefined;
  }
  return smootherstep(firstVisualStart, firstVisualStart + INTERLUDE_RECOVERY_SECONDS, time);
}
const LONG_INTERLUDE_SECONDS = 10;
const INITIAL_ENTRY_SECONDS = 1.25;
const INTERLUDE_HOLD_SECONDS = 0.7;
const INTERLUDE_DIM_SECONDS = 0.6;
const INTERLUDE_EXIT_SECONDS = 0.8;
const INTERLUDE_ENTRY_SECONDS = 1.6;
const INTERLUDE_FADE_IN_SECONDS = 0.5;
const INTERLUDE_RECOVERY_SECONDS = 0.4;
const ENDING_HOLD_SECONDS = 0.8;
const ENDING_EXIT_SECONDS = 0.9;
const ENDING_ENTRY_SECONDS = 1.1;

function getInterludeState(lines: LyricLine[], currentIndex: number, time: number): LyricInterludeState {
  if (currentIndex < 0) {
    return { phase: "normal", progress: 0 };
  }

  const current = lines[currentIndex];
  const lastTokenEnd = getLastSungTokenEnd(current);
  if (lastTokenEnd === undefined) {
    return { phase: "normal", progress: 0 };
  }

  const nextIndex = findNextTimestampIndex(lines, currentIndex);
  if (nextIndex < 0) {
    if (time < lastTokenEnd) {
      return { phase: "normal", progress: 0 };
    }
    if (time < lastTokenEnd + ENDING_HOLD_SECONDS) {
      return { phase: "ending-hold", progress: clamp01((time - lastTokenEnd) / ENDING_HOLD_SECONDS) };
    }
    if (time < lastTokenEnd + ENDING_HOLD_SECONDS + ENDING_EXIT_SECONDS) {
      return { phase: "ending-exit", progress: smootherstep(lastTokenEnd + ENDING_HOLD_SECONDS, lastTokenEnd + ENDING_HOLD_SECONDS + ENDING_EXIT_SECONDS, time) };
    }
    return {
      phase: "ending-empty",
      progress: smootherstep(
        lastTokenEnd + ENDING_HOLD_SECONDS + ENDING_EXIT_SECONDS,
        lastTokenEnd + ENDING_HOLD_SECONDS + ENDING_EXIT_SECONDS + ENDING_ENTRY_SECONDS,
        time
      ),
      startedAt: lastTokenEnd + ENDING_HOLD_SECONDS + ENDING_EXIT_SECONDS
    };
  }

  const next = lines[nextIndex];
  const nextVisualStart = getFirstSungTokenStart(next) ?? next.time;
  if (!isDifferentSource(current, next) || nextVisualStart - lastTokenEnd < LONG_INTERLUDE_SECONDS) {
    return { phase: "normal", progress: 0 };
  }

  if (time < lastTokenEnd) {
    return { phase: "normal", progress: 0 };
  }
  if (time < lastTokenEnd + INTERLUDE_HOLD_SECONDS) {
    return { phase: "hold", progress: clamp01((time - lastTokenEnd) / INTERLUDE_HOLD_SECONDS) };
  }
  if (time < lastTokenEnd + INTERLUDE_HOLD_SECONDS + INTERLUDE_DIM_SECONDS) {
    return { phase: "dim", progress: smoothstep(lastTokenEnd + INTERLUDE_HOLD_SECONDS, lastTokenEnd + INTERLUDE_HOLD_SECONDS + INTERLUDE_DIM_SECONDS, time) };
  }
  if (time < lastTokenEnd + INTERLUDE_HOLD_SECONDS + INTERLUDE_DIM_SECONDS + INTERLUDE_EXIT_SECONDS) {
    return { phase: "exit", progress: smootherstep(lastTokenEnd + INTERLUDE_HOLD_SECONDS + INTERLUDE_DIM_SECONDS, lastTokenEnd + INTERLUDE_HOLD_SECONDS + INTERLUDE_DIM_SECONDS + INTERLUDE_EXIT_SECONDS, time) };
  }
  if (time < nextVisualStart - INTERLUDE_ENTRY_SECONDS) {
    return {
      phase: "empty",
      progress: 1,
      startedAt: lastTokenEnd + INTERLUDE_HOLD_SECONDS + INTERLUDE_DIM_SECONDS + INTERLUDE_EXIT_SECONDS,
      endsAt: nextVisualStart - INTERLUDE_ENTRY_SECONDS
    };
  }
  if (time < nextVisualStart) {
    return {
      phase: "enter",
      progress: clamp01((time - (nextVisualStart - INTERLUDE_ENTRY_SECONDS)) / INTERLUDE_ENTRY_SECONDS),
      startedAt: nextVisualStart - INTERLUDE_ENTRY_SECONDS,
      fadeStartedAt: nextVisualStart - INTERLUDE_FADE_IN_SECONDS
    };
  }
  return { phase: "normal", progress: 0 };
}

function buildInterludeTrack(
  lines: LyricLine[],
  currentIndex: number,
  nextIndex: number,
  time: number,
  options: LyricTrackOptions,
  progress: number,
  interlude: LyricInterludeState
): LyricTrack {
  const current = currentIndex >= 0 ? lines[currentIndex] : undefined;
  const next = nextIndex >= 0 ? lines[nextIndex] : undefined;
  if (interlude.phase === "empty") {
    return { current, next, currentIndex, progress, virtualIndex: currentIndex, items: [], interlude };
  }
  if (interlude.phase === "ending-empty") {
    return { current, next, currentIndex, progress, virtualIndex: currentIndex, items: [], interlude };
  }

  if (interlude.phase === "enter" && nextIndex >= 0) {
    const entryStart = getFirstSungTokenStart(next) ?? next!.time;
    const fadeStartedAt = interlude.fadeStartedAt ?? entryStart - INTERLUDE_FADE_IN_SECONDS;
    const fadeProgress = smootherstep(fadeStartedAt, entryStart, time);
    const item = buildTrackItem(next!, nextIndex, nextIndex, nextIndex, new Map([[nextIndex, 0]]), options);
    return {
      current,
      next,
      currentIndex,
      progress,
      virtualIndex: nextIndex,
      items: [{
        ...item,
        isCurrent: false,
        y: item.y + 20 * (1 - fadeProgress),
        opacity: item.opacity * fadeProgress
      }],
      interlude
    };
  }

  const frozenIndex = Math.max(0, currentIndex);
  const start = Math.max(0, frozenIndex - options.visibleRadius);
  const end = Math.min(lines.length - 1, frozenIndex + options.visibleRadius);
  const exitProgress = interlude.phase === "exit" || interlude.phase === "ending-exit" ? interlude.progress : 0;
  const dimProgress = interlude.phase === "dim" || interlude.phase === "ending-exit"
    ? interlude.progress
    : (interlude.phase === "exit" ? 1 : 0);
  const opacityMultiplier = 1 - exitProgress;
  const items: LyricTrackItem[] = [];
  for (let index = start; index <= end; index += 1) {
    const distance = index - frozenIndex;
    const identityDistance = Math.abs(index - frozenIndex);
    const emphasis = index === frozenIndex ? 1 : 0;
    const nearbyBoost = identityDistance <= 1 ? 1 : 0;
    items.push({
      line: lines[index],
      index,
      isCurrent: index === frozenIndex,
      y: options.centerY + distance * options.lineGap - 16 * exitProgress,
      distance,
      opacity: (0.24 + nearbyBoost * 0.14 + emphasis * 0.58) * opacityMultiplier,
      fontSize: 48 + nearbyBoost * 6 + emphasis * 26,
      weight: 420 + nearbyBoost * 60 + emphasis * 150,
      shadowBlur: 8 + nearbyBoost * 8 + emphasis * 16,
      highlightMix: emphasis * ((interlude.phase === "dim" || interlude.phase === "ending-exit")
        ? 1 - interlude.progress
        : (dimProgress > 0 ? 0 : 1)),
      dimMix: dimProgress
    });
  }
  return { current, next, currentIndex, progress, virtualIndex: frozenIndex, items, interlude };
}

function buildLongInterludeRecoveryTrack(
  lines: LyricLine[],
  currentIndex: number,
  time: number,
  options: LyricTrackOptions,
  progress: number,
  interlude: LyricInterludeState,
  recoveryProgress: number
): LyricTrack {
  const virtualIndex = getVirtualIndex(lines, currentIndex, time, options.transitionDuration);
  const start = Math.max(0, Math.min(Math.floor(virtualIndex), currentIndex) - options.visibleRadius);
  const end = Math.min(lines.length - 1, Math.max(Math.ceil(virtualIndex), currentIndex) + options.visibleRadius);
  const highlightMixes = new Map([[currentIndex, recoveryProgress]]);
  const items: LyricTrackItem[] = [];
  for (let index = start; index <= end; index += 1) {
    const item = buildTrackItem(lines[index], index, currentIndex, virtualIndex, highlightMixes, options);
    items.push(index === currentIndex ? item : { ...item, opacity: item.opacity * recoveryProgress });
  }
  const nextIndex = findNextTimestampIndex(lines, currentIndex);
  return {
    current: lines[currentIndex],
    next: nextIndex >= 0 ? lines[nextIndex] : undefined,
    currentIndex,
    progress,
    virtualIndex,
    items,
    interlude
  };
}

function getLastSungTokenEnd(line: LyricLine | undefined): number | undefined {
  if (!line?.tokens) {
    return undefined;
  }
  for (let index = line.tokens.length - 1; index >= 0; index -= 1) {
    if (line.tokens[index].text.trim().length > 0) {
      return line.tokens[index].end;
    }
  }
  return undefined;
}

function isDifferentSource(current: LyricLine, next: LyricLine): boolean {
  if (current.sourceId !== undefined && next.sourceId !== undefined) {
    return current.sourceId !== next.sourceId;
  }
  if (current.sourceTime !== undefined && next.sourceTime !== undefined) {
    return current.sourceTime !== next.sourceTime;
  }
  return false;
}

function getHighlightMixes(
  lines: LyricLine[],
  currentIndex: number,
  time: number,
  duration: number
): Map<number, number> {
  const mixes = new Map<number, number>();
  const half = duration / 2;
  for (let index = 1; index < lines.length; index += 1) {
    const boundary = lines[index].time;
    if (time < boundary - half || time > boundary + half) {
      continue;
    }
    const previousIndex = findPreviousTimestampIndex(lines, index);
    const boundaryIndex = findLastIndexAtTimestamp(lines, index);
    const transitionProgress = smoothstep(boundary - half, boundary + half, time);
    if (previousIndex >= 0) {
      mixes.set(previousIndex, 1 - transitionProgress);
    }
    mixes.set(boundaryIndex, transitionProgress);
    return mixes;
  }
  mixes.set(currentIndex, 1);
  return mixes;
}

function getVirtualIndex(lines: LyricLine[], currentIndex: number, time: number, maximumDuration: number): number {
  if (currentIndex < 0) {
    return 0;
  }

  const nextIndex = findNextTimestampIndex(lines, currentIndex);
  if (nextIndex < 0) {
    return currentIndex;
  }

  const boundary = lines[nextIndex].time;
  const interval = boundary - lines[currentIndex].time;
  if (interval <= 0) {
    return nextIndex;
  }

  const duration = Math.min(interval, Math.max(0.001, maximumDuration));
  const transitionStart = boundary - duration;
  if (time <= transitionStart) {
    return currentIndex;
  }

  const progress = smootherstep(transitionStart, boundary, time);
  return currentIndex + (nextIndex - currentIndex) * progress;
}

function findCurrentIndex(lines: LyricLine[], time: number): number {
  let low = 0;
  let high = lines.length - 1;
  let result = -1;
  while (low <= high) {
    const middle = Math.floor((low + high) / 2);
    if (lines[middle].time <= time) {
      result = middle;
      low = middle + 1;
    } else {
      high = middle - 1;
    }
  }
  return result;
}

function findNextTimestampIndex(lines: LyricLine[], index: number): number {
  const timestamp = lines[index]?.time;
  for (let nextIndex = index + 1; nextIndex < lines.length; nextIndex += 1) {
    if (lines[nextIndex].time > timestamp) {
      return findLastIndexAtTimestamp(lines, nextIndex);
    }
  }
  return -1;
}

function findPreviousTimestampIndex(lines: LyricLine[], index: number): number {
  const timestamp = lines[index]?.time;
  for (let previousIndex = index - 1; previousIndex >= 0; previousIndex -= 1) {
    if (lines[previousIndex].time < timestamp) {
      return findLastIndexAtTimestamp(lines, previousIndex);
    }
  }
  return -1;
}

function findLastIndexAtTimestamp(lines: LyricLine[], index: number): number {
  let lastIndex = index;
  while (lastIndex + 1 < lines.length && lines[lastIndex + 1].time === lines[index].time) {
    lastIndex += 1;
  }
  return lastIndex;
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const progress = clamp01((value - edge0) / Math.max(0.000001, edge1 - edge0));
  return progress * progress * (3 - 2 * progress);
}

function smootherstep(edge0: number, edge1: number, value: number): number {
  const progress = clamp01((value - edge0) / Math.max(0.000001, edge1 - edge0));
  return progress * progress * progress * (progress * (progress * 6 - 15) + 10);
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}
