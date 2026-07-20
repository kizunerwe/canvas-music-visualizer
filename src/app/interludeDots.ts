import type { LyricInterludeState } from "../lyrics/scroll";

export type InterludeDot = {
  x: number;
  radius: number;
  opacity: number;
  glow: number;
  color: string;
};

const DOT_COUNT = 4;
const DOT_GAP = 32;
const BASE_RADIUS = 6;
const BREATH_PERIOD = 1.6;
const BREATH_STAGGER = 0.19;
const FADE_IN_SECONDS = 0.36;
const FADE_OUT_SECONDS = 1.2;
const FADE_OUT_STAGGER = 0.18;
const DOT_COLORS = ["#f2a9d4", "#d9b7dc", "#b8d5df", "#91e1e3"];

export function getInterludeDots(interlude: LyricInterludeState, time: number): InterludeDot[] {
  if (interlude.phase !== "empty" || interlude.startedAt === undefined || interlude.endsAt === undefined) {
    return [];
  }

  const startedAt = interlude.startedAt;
  const fadeIn = smoothstep(startedAt, startedAt + FADE_IN_SECONDS, time);
  const fadeOutStart = interlude.endsAt - FADE_OUT_SECONDS;
  const totalWidth = DOT_GAP * (DOT_COUNT - 1);

  return Array.from({ length: DOT_COUNT }, (_, index) => {
    const phaseTime = Math.min(time, fadeOutStart) - startedAt - index * BREATH_STAGGER;
    const breath = 0.5 - 0.5 * Math.cos((phaseTime / BREATH_PERIOD) * Math.PI * 2);
    const offStart = fadeOutStart + index * FADE_OUT_STAGGER;
    const fadeOut = 1 - smoothstep(offStart, offStart + 0.38, time);
    const breathingOpacity = time < fadeOutStart ? 0.38 + breath * 0.5 : 0.68;
    const opacity = clamp01(fadeIn * fadeOut * breathingOpacity);

    return {
      x: index * DOT_GAP - totalWidth / 2,
      radius: BASE_RADIUS * (1 + breath * 0.34),
      opacity,
      glow: 3 + breath * 5,
      color: DOT_COLORS[index]
    };
  });
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const progress = clamp01((value - edge0) / Math.max(0.0001, edge1 - edge0));
  return progress * progress * (3 - 2 * progress);
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}
