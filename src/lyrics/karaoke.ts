import type { LyricLine, LyricToken } from "./lrc";

export type KaraokeLine = {
  start: number;
  text: string;
  tokens: LyricToken[];
};

export type KaraokeHighlight = {
  completedText: string;
  activeText: string;
  activeProgress: number;
  pendingText: string;
};

const DISPLAY_SEGMENT_GAP_SECONDS = 0.9;

export function parseKaraokeJson(input: string): KaraokeLine[] {
  const parsed = JSON.parse(input) as unknown;
  if (!Array.isArray(parsed)) {
    return [];
  }

  return parsed.flatMap((value) => {
    if (!isRecord(value) || typeof value.start !== "number" || typeof value.text !== "string") {
      return [];
    }

    const tokens = Array.isArray(value.tokens)
      ? value.tokens.flatMap((token) => normalizeToken(token))
      : [];

    return [
      {
        start: value.start,
        text: value.text,
        tokens
      }
    ];
  });
}

export function mergeKaraokeLines(lines: LyricLine[], karaokeLines: KaraokeLine[]): LyricLine[] {
  return lines.flatMap((line, index) => {
    const karaoke = karaokeLines.find((candidate) => matchesLyricLine(line, candidate));
    if (!karaoke) {
      return [line];
    }
    const sourceLine = attachSourceMetadata(
      { ...line },
      line.sourceId ?? `lrc-${index}-${line.time}`,
      line.sourceTime ?? line.time
    );
    return splitDisplaySegments(sourceLine, karaoke.tokens);
  });
}

export function getKaraokeLineProgress(
  line: LyricLine | undefined,
  time: number,
  nextLineTime: number | undefined
): number {
  if (!line) {
    return 0;
  }

  if (!line.tokens || line.tokens.length === 0) {
    return getLinearProgress(line.time, nextLineTime, time);
  }

  const weightedTokens = line.tokens.map((token) => ({
    ...token,
    weight: tokenWeight(token.text)
  }));
  const totalWeight = weightedTokens.reduce((sum, token) => sum + token.weight, 0);
  if (totalWeight <= 0) {
    return getLinearProgress(line.time, nextLineTime, time);
  }

  let completedWeight = 0;
  for (const token of weightedTokens) {
    if (token.weight <= 0) {
      continue;
    }

    if (time >= token.end) {
      completedWeight += token.weight;
      continue;
    }

    if (time > token.start) {
      const duration = Math.max(0.000001, token.end - token.start);
      completedWeight += token.weight * clamp01((time - token.start) / duration);
    }
    break;
  }

  return clamp01(completedWeight / totalWeight);
}

export function getKaraokeSweepWidth(
  completedWidth: number,
  activeWidth: number,
  activeProgress: number
): number {
  return Math.max(0, completedWidth) + Math.max(0, activeWidth) * clamp01(activeProgress);
}

export function getKaraokeHighlight(line: LyricLine | undefined, time: number): KaraokeHighlight | undefined {
  if (!line?.tokens || line.tokens.length === 0) {
    return undefined;
  }

  let completedText = "";
  for (let index = 0; index < line.tokens.length; index += 1) {
    const token = line.tokens[index];
    if (token.text.trim().length === 0) {
      if (time >= token.start) {
        completedText += token.text;
      }
      continue;
    }

    if (time >= token.end) {
      completedText += token.text;
      continue;
    }

    if (time <= token.start) {
      return {
        completedText,
        activeText: token.text,
        activeProgress: 0,
        pendingText: joinTokenText(line.tokens.slice(index + 1))
      };
    }

    return {
      completedText,
      activeText: token.text,
      activeProgress: clamp01((time - token.start) / Math.max(0.000001, token.end - token.start)),
      pendingText: joinTokenText(line.tokens.slice(index + 1))
    };
  }

  return {
    completedText: line.text,
    activeText: "",
    activeProgress: 1,
    pendingText: ""
  };
}

export function toKaraokeSidecarPath(lyricsPath: string): string {
  return lyricsPath.replace(/\.lrc$/i, ".karaoke.json");
}

function normalizeToken(value: unknown): LyricToken[] {
  if (!isRecord(value) || typeof value.text !== "string" || typeof value.start !== "number") {
    return [];
  }

  const duration = typeof value.duration === "number" ? value.duration : 0;
  const end = typeof value.end === "number" ? value.end : value.start + duration;

  return [
    {
      text: value.text,
      start: value.start,
      end,
      duration
    }
  ];
}

function matchesLyricLine(line: LyricLine, karaoke: KaraokeLine): boolean {
  return (
    Math.abs(line.time - karaoke.start) < 0.05 &&
    normalizeText(line.text) === normalizeText(karaoke.text)
  );
}

function splitDisplaySegments(baseLine: LyricLine, tokens: LyricToken[]): LyricLine[] {
  if (tokens.length === 0) {
    return [baseLine];
  }

  const segments: LyricToken[][] = [];
  let current: LyricToken[] = [];
  let lastSungToken: LyricToken | undefined;

  for (const token of tokens) {
    const whitespaceOnly = token.text.trim().length === 0;
    if (
      !whitespaceOnly &&
      current.length > 0 &&
      lastSungToken &&
      token.start - lastSungToken.end > DISPLAY_SEGMENT_GAP_SECONDS
    ) {
      const trimmed = trimEdgeWhitespace(current);
      if (trimmed.length > 0) {
        segments.push(trimmed);
      }
      current = [];
    }

    if (current.length === 0 && whitespaceOnly) {
      continue;
    }

    current.push(token);
    if (!whitespaceOnly) {
      lastSungToken = token;
    }
  }

  const trimmed = trimEdgeWhitespace(current);
  if (trimmed.length > 0) {
    segments.push(trimmed);
  }

  if (segments.length <= 1) {
    return [attachSourceMetadata(
      { ...baseLine, tokens },
      baseLine.sourceId,
      baseLine.sourceTime ?? baseLine.time
    )];
  }

  return segments.map((segment) => attachSourceMetadata({
    time: segment.find((token) => token.text.trim().length > 0)?.start ?? baseLine.time,
    text: segment.map((token) => token.text).join("").trim(),
    tokens: segment
  }, baseLine.sourceId, baseLine.sourceTime ?? baseLine.time));
}

function attachSourceMetadata(line: LyricLine, sourceId: string | undefined, sourceTime: number): LyricLine {
  Object.defineProperties(line, {
    sourceId: { value: sourceId, enumerable: false, configurable: true },
    sourceTime: { value: sourceTime, enumerable: false, configurable: true }
  });
  return line;
}

function getLinearProgress(startTime: number, endTime: number | undefined, time: number): number {
  if (endTime === undefined) {
    return 0;
  }

  return clamp01((time - startTime) / Math.max(0.001, endTime - startTime));
}

function trimEdgeWhitespace(tokens: LyricToken[]): LyricToken[] {
  let start = 0;
  let end = tokens.length - 1;
  while (start <= end && tokens[start].text.trim().length === 0) {
    start += 1;
  }
  while (end >= start && tokens[end].text.trim().length === 0) {
    end -= 1;
  }
  return tokens.slice(start, end + 1);
}

function joinTokenText(tokens: LyricToken[]): string {
  return tokens.map((token) => token.text).join("");
}

function tokenWeight(text: string): number {
  return Array.from(text.replace(/\s+/g, "")).length;
}

function normalizeText(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
