export const DESIGN_WIDTH = 3840;
export const DESIGN_HEIGHT = 2160;

export const ASSET_PATHS = {
  cover: "/assets/cover.png",
  background: "/assets/background.png",
  features: "/analysis/features.json",
  lyrics: "/lyrics/lyrics.lrc"
} as const;

export const PREVIEW_SECTIONS = [
  { label: "00m30s-00m50s", start: 30, duration: 20 },
  { label: "02m00s-02m20s", start: 120, duration: 20 }
] as const;

export const SONG_META = {
  title: "Demo Song",
  artist: "Demo Artist",
  release: "2026",
  credit: "Visual edit by your name",
  lyricist: "Demo Lyricist",
  composer: "Demo Composer",
  arranger: "Demo Arranger",
  producer: "Demo Producer",
  lyricSource: "User supplied LRC"
} as const;
