export function getLyricLayerAlpha(opacity: number, highlightMix: number): { base: number; sweep: number } {
  return {
    base: Math.max(0, Math.min(1, opacity)),
    sweep: Math.max(0, Math.min(1, highlightMix))
  };
}


export function mixLyricColor(
  from: readonly [number, number, number],
  to: readonly [number, number, number],
  mix: number
): [number, number, number] {
  const clamped = Math.max(0, Math.min(1, mix));
  return from.map((value, index) => Math.round(value + (to[index] - value) * clamped)) as [number, number, number];
}
