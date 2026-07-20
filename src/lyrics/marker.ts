import type { LyricTrack } from "./scroll";

export type LyricMarkerLayout = {
  index: number;
  y: number;
  width: number;
  fontSize: number;
};

export type LyricMarker = {
  index: number;
  y: number;
  width: number;
  progress: number;
  opacity: number;
};

export function buildLyricMarkers(
  track: LyricTrack,
  layouts: LyricMarkerLayout[]
): LyricMarker[] {
  if (track.currentIndex < 0) {
    return [];
  }

  const layoutByIndex = new Map(layouts.map((layout) => [layout.index, layout]));
  const isEntryRecovery = track.interlude.entryRecoveryProgress !== undefined;
  return track.items
    .filter((item) => (item.highlightMix > 0.001 || (isEntryRecovery && item.index === track.currentIndex))
      && (!isEntryRecovery || item.index === track.currentIndex))
    .map((item) => {
      const layout = layoutByIndex.get(item.index);
      if (!layout) {
        return undefined;
      }
      return {
        index: item.index,
        y: markerY(layout),
        width: layout.width + 24,
        progress: item.index === track.currentIndex ? track.progress : 0,
        opacity: isEntryRecovery ? item.opacity : item.highlightMix
      };
    })
    .filter((marker): marker is LyricMarker => marker !== undefined);
}

function markerY(layout: LyricMarkerLayout): number {
  return layout.y + layout.fontSize * 0.56;
}

export function getLyricMarkerProgressWidth(marker: LyricMarker): number {
  return marker.width * marker.progress;
}
