export type SongMeta = {
  title: string;
  artist: string;
  release: string;
  versionLabel?: string;
  renderLabel?: string;
  credit?: string;
  lyricist?: string;
  composer?: string;
  arranger?: string;
  producer?: string;
  lyricSource?: string;
};

export type InfoCardRow = {
  label: string;
  value: string;
  meter?: number;
};

export function mergeSongMeta(base: SongMeta, overrides: Partial<SongMeta>): SongMeta {
  return {
    title: pickRequired(overrides.title, base.title),
    artist: pickRequired(overrides.artist, base.artist),
    release: pickRequired(overrides.release, base.release),
    versionLabel: pickOptional(overrides.versionLabel, base.versionLabel),
    renderLabel: pickOptional(overrides.renderLabel, base.renderLabel),
    credit: pickOptional(overrides.credit, base.credit),
    lyricist: pickOptional(overrides.lyricist, base.lyricist),
    composer: pickOptional(overrides.composer, base.composer),
    arranger: pickOptional(overrides.arranger, base.arranger),
    producer: pickOptional(overrides.producer, base.producer),
    lyricSource: pickOptional(overrides.lyricSource, base.lyricSource)
  };
}

export function parseSongMetaParams(params: URLSearchParams): Partial<SongMeta> {
  return {
    title: normalize(params.get("title")),
    artist: normalize(params.get("artist")),
    release: normalize(params.get("release")),
    versionLabel: normalize(params.get("version")),
    renderLabel: normalize(params.get("render")),
    credit: normalize(params.get("credit")),
    lyricist: normalize(params.get("lyricist")),
    composer: normalize(params.get("composer")),
    arranger: normalize(params.get("arranger")),
    producer: normalize(params.get("producer")),
    lyricSource: normalize(params.get("lyricSource"))
  };
}

export function formatDisplayTitle(meta: Pick<SongMeta, "title" | "versionLabel">): string {
  const version = normalize(meta.versionLabel);
  return version ? `${meta.title} (${version})` : meta.title;
}

export function buildInfoCardRows(
  meta: Pick<SongMeta, "versionLabel" | "credit" | "lyricSource">,
  playback: {
    time: number;
    duration: number;
    rms: number;
    low: number;
  }
): InfoCardRow[] {
  const rows: InfoCardRow[] = [
    {
      label: "TIME",
      value: `${formatClock(playback.time)} / ${formatClock(playback.duration)}`
    },
    {
      label: "ENERGY",
      value: `${Math.round(clamp01(playback.rms) * 100)}%`,
      meter: clamp01(playback.rms)
    },
    {
      label: "BEAT",
      value: `${Math.round(clamp01(playback.low) * 100)}%`,
      meter: clamp01(playback.low)
    }
  ];
  const version = normalize(meta.versionLabel);
  if (version) {
    rows.push({ label: "VER", value: version });
  }
  const lyricSource = normalize(meta.lyricSource);
  if (lyricSource) {
    rows.push({ label: "LYRIC", value: lyricSource });
  }
  const credit = normalize(meta.credit);
  if (credit) {
    rows.push({ label: "EDIT", value: credit });
  }
  return rows;
}

function pickRequired(value: string | undefined, fallback: string): string {
  return normalize(value) ?? fallback;
}

function pickOptional(value: string | undefined, fallback?: string): string | undefined {
  return normalize(value) ?? fallback;
}

function normalize(value: string | null | undefined): string | undefined {
  if (value === null || value === undefined) {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

function formatClock(time: number): string {
  const safe = Math.max(0, Math.floor(time));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}
