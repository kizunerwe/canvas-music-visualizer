export type LyricToken = {
  text: string;
  start: number;
  end: number;
  duration: number;
};

export type LyricLine = {
  time: number;
  text: string;
  tokens?: LyricToken[];
  sourceId?: string;
  sourceTime?: number;
};

export type LyricWindow = {
  previous?: LyricLine;
  current?: LyricLine;
  next?: LyricLine;
};

const TIMESTAMP_PATTERN =
  /\[(?:(\d{1,2}):([0-5]\d):([0-5]\d(?:\.\d+)?)|(\d{1,2}):([0-5]\d(?:\.\d+)?))\]/g;

export function parseLrc(input: string): LyricLine[] {
  const parsedLines: LyricLine[] = [];

  for (const rawLine of input.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) {
      continue;
    }

    const timestamps = [...line.matchAll(TIMESTAMP_PATTERN)];
    if (timestamps.length === 0) {
      continue;
    }

    const text = line.slice((timestamps.at(-1)?.index ?? 0) + timestamps.at(-1)![0].length).trim();

    for (const timestamp of timestamps) {
      parsedLines.push({
        time: parseTimestamp(timestamp),
        text
      });
    }
  }

  return parsedLines.sort((left, right) => left.time - right.time);
}

export function filterDisplayLyrics(lines: LyricLine[]): LyricLine[] {
  return lines.filter((line) => !isTimedSongCredit(line.text));
}

function isTimedSongCredit(text: string): boolean {
  return /^(?:title|artist|album|lyrics?|composer|arranger|producer|credit|source|词|詞|作词|作詞|曲|作曲|编曲|編曲|制作人|プロデューサー)\s*[：:]/i.test(text);
}

export function findLyricWindow(lines: LyricLine[], time: number): LyricWindow {
  const sortedLines = [...lines].sort((left, right) => left.time - right.time);
  const currentIndex = findCurrentIndex(sortedLines, time);

  if (currentIndex === -1) {
    return {
      next: sortedLines[0]
    };
  }

  return {
    previous: sortedLines[currentIndex - 1],
    current: sortedLines[currentIndex],
    next: sortedLines[currentIndex + 1]
  };
}

function parseTimestamp(match: RegExpMatchArray): number {
  const hasHour = match[1] !== undefined;
  const hours = hasHour ? Number(match[1]) : 0;
  const minutes = Number(hasHour ? match[2] : match[4]);
  const seconds = Number(hasHour ? match[3] : match[5]);

  return hours * 3600 + minutes * 60 + seconds;
}

function findCurrentIndex(lines: LyricLine[], time: number): number {
  let lower = 0;
  let upper = lines.length - 1;
  let currentIndex = -1;

  while (lower <= upper) {
    const middle = Math.floor((lower + upper) / 2);

    if (lines[middle].time <= time) {
      currentIndex = middle;
      lower = middle + 1;
    } else {
      upper = middle - 1;
    }
  }

  return currentIndex;
}
