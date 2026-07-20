import { DESIGN_HEIGHT, DESIGN_WIDTH } from "../config";
import { getFeatureAt, type AudioFeatureData, type AudioFeatureFrame } from "../audio/features";
import { buildMirroredBackgroundLayout } from "./backgroundLayout";
import type { LyricLine } from "../lyrics/lrc";
import { getKaraokeHighlight, getKaraokeSweepWidth } from "../lyrics/karaoke";
import { buildLyricMarkers, getLyricMarkerProgressWidth } from "../lyrics/marker";
import { buildLyricTrack } from "../lyrics/scroll";
import { getDiscSceneState, type DiscSceneState } from "./discScene";
import { getInterludeDots } from "./interludeDots";
import { getLyricLayerAlpha, mixLyricColor } from "./lyricStyle";
import { buildInfoCardRows, formatDisplayTitle, type SongMeta } from "./songMeta";
import { shapeSpectrumBands } from "./spectrumShape";

export type VisualizerAssets = {
  cover: HTMLImageElement;
  background: HTMLImageElement;
  features: AudioFeatureData;
  lyrics: LyricLine[];
  meta: SongMeta;
};

type Point = {
  x: number;
  y: number;
};

type EndingCreditsState = {
  blackoutAlpha: number;
  contentAlpha: number;
};

type OutroCreditBlock = {
  heading: string;
  lines: string[];
};

type OutroCreditContent = {
  version: string;
  title: string;
  subtitle: string;
  blocks: OutroCreditBlock[];
  note?: string;
};

const TAU = Math.PI * 2;
const LYRIC_FONT = `"Noto Sans SC", "Yu Gothic UI", "Yu Gothic", "Meiryo", "Microsoft YaHei UI", "Segoe UI", sans-serif`;
const LATIN_FONT = `"Inter", "Noto Sans SC", "Microsoft YaHei UI", "Segoe UI", sans-serif`;
const ENDING_CREDITS_PERIOD = "YYYY.MM.DD - YYYY.MM.DD";
const LAYOUT = {
  cover: { x: 430, y: 455, size: 1160 },
  lyrics: { x: 2290, y: 420, width: 1120, height: 980 },
  spectrum: { x: 390, y: 1680, width: 3060, height: 260 },
  progress: { x: 520, y: 2102, width: 2800 }
} as const;

export class PlayerVisualizer {
  private readonly ctx: CanvasRenderingContext2D;
  private lastRenderTime = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly assets: VisualizerAssets
  ) {
    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("2D canvas context is unavailable");
    }
    this.ctx = context;
    this.canvas.width = DESIGN_WIDTH;
    this.canvas.height = DESIGN_HEIGHT;
  }

  render(time: number): void {
    this.lastRenderTime = time;
    const feature = getFeatureAt(this.assets.features, time);
    const discState = getDiscSceneState(feature, time);
    this.ctx.clearRect(0, 0, DESIGN_WIDTH, DESIGN_HEIGHT);
    this.drawBackground(feature, time);
    this.drawAmbientGrid(feature, time);
    this.drawCover(feature, discState);
    this.drawSpectrum(feature, time, discState);
    this.drawLyrics(time);
    this.drawInfoCard();
    this.drawPlayerChrome(time);
    this.drawEndingCredits(time);
  }

  private drawBackground(feature: AudioFeatureFrame, time: number): void {
    const { ctx } = this;
    const background = this.assets.background;

    ctx.save();
    const layout = buildMirroredBackgroundLayout({
      canvasWidth: DESIGN_WIDTH,
      canvasHeight: DESIGN_HEIGHT,
      imageWidth: background.naturalWidth,
      imageHeight: background.naturalHeight,
      subjectSide: "right"
    });
    drawBackgroundSlice(ctx, background, layout.base);
    ctx.globalAlpha = layout.overlayOpacity;
    drawBackgroundSlice(ctx, background, layout.overlay);
    ctx.restore();

    const bg = ctx.createLinearGradient(0, 0, DESIGN_WIDTH, DESIGN_HEIGHT);
    bg.addColorStop(0, "rgba(10, 13, 28, 0.42)");
    bg.addColorStop(0.34, `rgba(58, 32, 74, ${0.16 + feature.rms * 0.06})`);
    bg.addColorStop(0.68, "rgba(18, 56, 92, 0.14)");
    bg.addColorStop(1, "rgba(8, 13, 26, 0.36)");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, DESIGN_WIDTH, DESIGN_HEIGHT);

    const vignette = ctx.createLinearGradient(0, 0, DESIGN_WIDTH, 0);
    vignette.addColorStop(0, "rgba(6, 8, 20, 0.24)");
    vignette.addColorStop(0.24, "rgba(6, 8, 20, 0)");
    vignette.addColorStop(0.76, "rgba(6, 8, 20, 0)");
    vignette.addColorStop(1, "rgba(6, 8, 20, 0.32)");
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, DESIGN_WIDTH, DESIGN_HEIGHT);

    const pulse = 0.34 + feature.low * 0.46 + Math.sin(time * 0.82) * 0.035;
    const radial = ctx.createRadialGradient(1900, 900, 120, 1900, 900, 1420);
    radial.addColorStop(0, `rgba(255, 224, 246, ${pulse * 0.44})`);
    radial.addColorStop(0.38, `rgba(112, 232, 255, ${(0.18 + feature.mid * 0.12) * 0.46})`);
    radial.addColorStop(1, "rgba(6, 8, 20, 0)");
    ctx.fillStyle = radial;
    ctx.fillRect(0, 0, DESIGN_WIDTH, DESIGN_HEIGHT);

    const lyricShade = ctx.createLinearGradient(
      LAYOUT.lyrics.x - 160,
      0,
      LAYOUT.lyrics.x + LAYOUT.lyrics.width + 100,
      0
    );
    lyricShade.addColorStop(0, "rgba(8, 14, 26, 0)");
    lyricShade.addColorStop(0.22, "rgba(8, 14, 26, 0.18)");
    lyricShade.addColorStop(0.5, "rgba(8, 14, 26, 0.26)");
    lyricShade.addColorStop(1, "rgba(8, 14, 26, 0.1)");
    ctx.fillStyle = lyricShade;
    ctx.fillRect(LAYOUT.lyrics.x - 200, 0, LAYOUT.lyrics.width + 320, DESIGN_HEIGHT);
  }

  private drawAmbientGrid(feature: AudioFeatureFrame, time: number): void {
    const { ctx } = this;
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    ctx.lineWidth = 2;

    for (let i = 0; i < 18; i += 1) {
      const y = 300 + i * 82 + Math.sin(time * 0.42 + i) * 10;
      const alpha = 0.024 + feature.mid * 0.028;
      ctx.strokeStyle = `rgba(178, 240, 255, ${alpha})`;
      ctx.beginPath();
      ctx.moveTo(450, y);
      ctx.bezierCurveTo(1240, y - 70, 2300, y + 70, 3400, y - 20);
      ctx.stroke();
    }

    const sparkleCount = 120;
    for (let i = 0; i < sparkleCount; i += 1) {
      const p = deterministicPoint(i, time * 0.045);
      const twinkle = 0.35 + 0.65 * Math.sin(time * (0.7 + (i % 7) * 0.11) + i * 1.73);
      const size = 1.4 + feature.high * 7 * Math.max(0, twinkle);
      const alpha = (0.08 + feature.high * 0.18) * Math.max(0.15, twinkle);
      ctx.fillStyle = `rgba(235, 251, 255, ${alpha})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, size, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawSpectrum(feature: AudioFeatureFrame, time: number, discState: DiscSceneState): void {
    const { ctx } = this;
    const bands = shapeSpectrumBands(feature, time);
    const coverSize = LAYOUT.cover.size;
    const center = {
      x: LAYOUT.cover.x + coverSize / 2,
      y: LAYOUT.cover.y + coverSize / 2
    };
    const recordRadius = (coverSize * discState.scale) / 2;
    const baseRadius = recordRadius + 92;

    ctx.save();
    ctx.globalCompositeOperation = "screen";
    ctx.lineCap = "round";

    const halo = ctx.createRadialGradient(center.x, center.y, baseRadius - 70, center.x, center.y, baseRadius + 280);
    halo.addColorStop(0, "rgba(255, 220, 248, 0)");
    halo.addColorStop(0.5, `rgba(180, 246, 255, ${0.05 + discState.haloPulse * 0.18})`);
    halo.addColorStop(1, "rgba(255, 220, 248, 0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(center.x, center.y, baseRadius + 300, 0, TAU);
    ctx.fill();

    for (let i = 0; i < bands.length; i += 1) {
      const band = bands[i] ?? 0;
      const angle = -Math.PI / 2 + (i / bands.length) * TAU;
      const movement = Math.sin(time * 1.35 + i * 0.43) * 0.018;
      const value = clamp01(band + movement);
      const inner = baseRadius + Math.sin(time * 0.46 + i * 0.22) * 3;
      const outer = inner + 16 + value * (170 + feature.low * 78);
      const start = polar(center, angle, inner);
      const end = polar(center, angle, outer);
      const hueMix = i / Math.max(1, bands.length - 1);

      ctx.strokeStyle = spectrumColor(hueMix, 0.16 + value * 0.54);
      ctx.lineWidth = 4 + value * 13 + feature.low * 2;
      ctx.beginPath();
      ctx.moveTo(start.x, start.y);
      ctx.lineTo(end.x, end.y);
      ctx.stroke();

      const dot = polar(center, angle, outer + 10);
      ctx.fillStyle = spectrumColor(1 - hueMix * 0.35, 0.04 + value * 0.18);
      ctx.beginPath();
      ctx.arc(dot.x, dot.y, 2 + value * 5, 0, TAU);
      ctx.fill();
    }

    ctx.strokeStyle = `rgba(255, 255, 255, ${0.14 + feature.rms * 0.18})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(center.x, center.y, baseRadius - 26, 0, TAU);
    ctx.stroke();

    ctx.strokeStyle = `rgba(177, 243, 255, ${0.05 + feature.mid * 0.1})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(center.x, center.y, baseRadius + 208, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  private drawCover(feature: AudioFeatureFrame, discState: DiscSceneState): void {
    const { ctx } = this;
    const coverSize = LAYOUT.cover.size;
    const size = coverSize * discState.scale;
    const centerX = LAYOUT.cover.x + coverSize / 2;
    const centerY = LAYOUT.cover.y + coverSize / 2;
    const radius = size / 2;
    const artworkRadius = radius * 0.78;

    ctx.save();
    ctx.shadowColor = `rgba(255, 213, 246, ${discState.glowAlpha})`;
    ctx.shadowBlur = 90 + feature.low * 92;
    ctx.fillStyle = "rgba(255, 255, 255, 0.12)";
    ctx.beginPath();
    ctx.arc(centerX, centerY, radius + 28, 0, TAU);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(centerX, centerY);
    const discGradient = ctx.createRadialGradient(0, 0, radius * 0.22, 0, 0, radius);
    discGradient.addColorStop(0, "rgba(72, 82, 110, 0.92)");
    discGradient.addColorStop(0.38, "rgba(18, 24, 36, 0.98)");
    discGradient.addColorStop(1, "rgba(8, 10, 18, 1)");
    ctx.fillStyle = discGradient;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, TAU);
    ctx.fill();

    ctx.strokeStyle = "rgba(255, 255, 255, 0.05)";
    ctx.lineWidth = 2;
    for (let i = 0; i < 18; i += 1) {
      const grooveRadius = radius * (0.18 + i * 0.042);
      if (grooveRadius >= radius * 0.98) {
        break;
      }
      ctx.beginPath();
      ctx.arc(0, 0, grooveRadius, 0, TAU);
      ctx.stroke();
    }

    ctx.save();
    ctx.rotate(discState.recordRotation);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
    ctx.lineWidth = radius * 0.07;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.84, -0.68, -0.18);
    ctx.stroke();
    ctx.strokeStyle = "rgba(171, 246, 255, 0.08)";
    ctx.lineWidth = radius * 0.032;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.66, 2.18, 2.84);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.rotate(discState.artRotation);
    ctx.beginPath();
    ctx.arc(0, 0, artworkRadius, 0, TAU);
    ctx.clip();
    ctx.drawImage(this.assets.cover, -artworkRadius, -artworkRadius, artworkRadius * 2, artworkRadius * 2);
    const sheen = ctx.createLinearGradient(-artworkRadius, -artworkRadius, artworkRadius, artworkRadius);
    sheen.addColorStop(0, "rgba(255, 255, 255, 0.18)");
    sheen.addColorStop(0.32, "rgba(255, 255, 255, 0.02)");
    sheen.addColorStop(0.58, "rgba(255, 255, 255, 0.12)");
    sheen.addColorStop(1, "rgba(255, 255, 255, 0.03)");
    ctx.fillStyle = sheen;
    ctx.fillRect(-artworkRadius, -artworkRadius, artworkRadius * 2, artworkRadius * 2);
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.56)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.28)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, artworkRadius, 0, TAU);
    ctx.stroke();

    const centerGradient = ctx.createRadialGradient(0, 0, 8, 0, 0, 150);
    centerGradient.addColorStop(0, "rgba(255, 255, 255, 0.96)");
    centerGradient.addColorStop(0.52, "rgba(255, 223, 248, 0.82)");
    centerGradient.addColorStop(1, "rgba(112, 228, 255, 0.42)");
    ctx.fillStyle = centerGradient;
    ctx.beginPath();
    ctx.arc(0, 0, 142, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.72)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 142, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = "rgba(8, 14, 26, 0.64)";
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, TAU);
    ctx.fill();
    ctx.restore();
    ctx.restore();
  }

  private drawWaveform(feature: AudioFeatureFrame, time: number): void {
    const { ctx } = this;
    const y = LAYOUT.spectrum.y + LAYOUT.spectrum.height + 72;
    const width = LAYOUT.spectrum.width;
    const x = LAYOUT.spectrum.x;
    const bars = 96;

    ctx.save();
    ctx.globalCompositeOperation = "screen";
    ctx.lineCap = "round";
    for (let i = 0; i < bars; i += 1) {
      const band = feature.bands[i % Math.max(1, feature.bands.length)] ?? feature.mid;
      const phase = time * 2.2 + i * 0.31;
      const height = 12 + (band * 0.75 + feature.rms * 0.45 + Math.sin(phase) * 0.05) * 105;
      const px = x + (i / (bars - 1)) * width;
      const alpha = 0.18 + band * 0.34;
      ctx.strokeStyle = `rgba(190, 246, 255, ${alpha})`;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(px, y - height);
      ctx.lineTo(px, y + height * 0.36);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawLyrics(time: number): void {
    const { ctx } = this;
    const { x, y, width, height } = LAYOUT.lyrics;
    const lyricTrack = buildLyricTrack(this.assets.lyrics, time, {
      centerY: y + 622,
      lineGap: 136,
      transitionDuration: 3.2,
      visibleRadius: 2
    });

    ctx.save();
    const gradient = ctx.createLinearGradient(x, y, x + width, y + height);
    gradient.addColorStop(0, "rgba(16, 24, 42, 0.56)");
    gradient.addColorStop(0.5, "rgba(21, 42, 64, 0.42)");
    gradient.addColorStop(1, "rgba(49, 33, 66, 0.5)");
    ctx.fillStyle = gradient;
    roundedRect(ctx, x, y, width, height, 30);
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
    ctx.lineWidth = 3;
    roundedRect(ctx, x, y, width, height, 30);
    ctx.stroke();

    ctx.save();
    roundedRect(ctx, x + 28, y + 28, width - 56, height - 56, 24);
    ctx.clip();

    ctx.textAlign = "left";
    ctx.textBaseline = "middle";

    ctx.fillStyle = "rgba(225, 241, 255, 0.74)";
    ctx.font = `400 40px ${LATIN_FONT}`;
    ctx.fillText(this.assets.meta.artist, x + 84, y + 108);
    ctx.fillStyle = "rgba(255, 255, 255, 0.94)";
    const displayTitle = formatDisplayTitle(this.assets.meta);
    const titleLayout = drawFittedText(
      ctx,
      displayTitle,
      x + 80,
      y + 198,
      width - 184,
      88,
      "rgba(255, 255, 255, 0.94)",
      22,
      "left",
      700,
      LATIN_FONT
    );

    const accentWidth = Math.min(420, Math.max(220, titleLayout.width * 0.52));
    const accent = ctx.createLinearGradient(x + 84, y + 278, x + 84 + accentWidth, y + 278);
    accent.addColorStop(0, "rgba(255, 196, 238, 0.82)");
    accent.addColorStop(1, "rgba(163, 244, 255, 0.58)");
    ctx.fillStyle = accent;
    roundedRect(ctx, x + 84, y + 278, accentWidth, 8, 4);
    ctx.fill();

    ctx.fillStyle = "rgba(220, 232, 246, 0.68)";
    ctx.font = `500 31px ${LATIN_FONT}`;
    ctx.fillText(
      `Lyrics: ${this.assets.meta.lyricist ?? "—"}  ·  Music: ${this.assets.meta.composer ?? "—"}`,
      x + 84,
      y + 326
    );
    ctx.fillStyle = "rgba(206, 220, 238, 0.58)";
    ctx.font = `450 29px ${LATIN_FONT}`;
    ctx.fillText(
      `Arrangement: ${this.assets.meta.arranger ?? "—"}  ·  Producer: ${this.assets.meta.producer ?? "—"}`,
      x + 84,
      y + 370
    );

    ctx.save();
    roundedRect(ctx, x + 60, y + 404, width - 120, height - 466, 20);
    ctx.clip();

    const lyricLayouts: Array<{ index: number; y: number; width: number; fontSize: number }> = [];

    for (const dot of getInterludeDots(lyricTrack.interlude, time)) {
      ctx.save();
      ctx.globalAlpha = dot.opacity;
      ctx.fillStyle = dot.color;
      ctx.shadowColor = dot.color;
      ctx.shadowBlur = dot.glow;
      ctx.beginPath();
      ctx.arc(x + width / 2 + dot.x, y + 622, dot.radius, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    for (const item of lyricTrack.items) {
      const layerAlpha = getLyricLayerAlpha(item.opacity, item.highlightMix);
      const layout = drawCurrentLyricLine(
        ctx,
        item.line,
        time,
        x + 92,
        item.y,
        width - 184,
        item.fontSize,
        item.shadowBlur,
        item.weight,
        layerAlpha.base,
        layerAlpha.sweep,
        item.dimMix
      );
      lyricLayouts.push({
        index: item.index,
        y: item.y,
        width: Math.min(width - 184, Math.max(240, layout.width)),
        fontSize: layout.fontSize
      });
    }

    const lyricMarkers = buildLyricMarkers(lyricTrack, lyricLayouts);
    for (const marker of lyricMarkers) {
      const baseY = marker.y;
      const baseWidth = marker.width;
      const progressWidth = getLyricMarkerProgressWidth(marker);
      const underlineGradient = ctx.createLinearGradient(
        x + 92,
        baseY,
        x + 92 + baseWidth,
        baseY
      );
      underlineGradient.addColorStop(0, "rgba(255, 202, 240, 0.96)");
      underlineGradient.addColorStop(0.56, "rgba(177, 244, 255, 0.88)");
      underlineGradient.addColorStop(1, "rgba(255, 255, 255, 0.46)");

      ctx.fillStyle = `rgba(255, 255, 255, ${0.1 * marker.opacity})`;
      roundedRect(ctx, x + 92, baseY, baseWidth, 8, 4);
      ctx.fill();
      if (progressWidth > 0.01) {
        ctx.save();
        ctx.globalAlpha = marker.opacity;
        ctx.fillStyle = underlineGradient;
        roundedRect(ctx, x + 92, baseY, progressWidth, 8, 4);
        ctx.fill();
        ctx.fillStyle = "rgba(255, 255, 255, 0.7)";
        ctx.beginPath();
        ctx.arc(x + 92 + progressWidth, baseY + 4, 4, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();

    ctx.restore();
    ctx.restore();
  }

  private drawEndingCredits(time: number): void {
    const state = this.getEndingCreditsState(time);
    if (state.blackoutAlpha <= 0.001) {
      return;
    }

    const { ctx } = this;
    ctx.save();
    ctx.globalAlpha = state.blackoutAlpha;
    ctx.fillStyle = "rgb(1, 3, 10)";
    ctx.fillRect(0, 0, DESIGN_WIDTH, DESIGN_HEIGHT);
    ctx.restore();

    if (state.contentAlpha <= 0.001) {
      return;
    }

    const content = getOutroCreditContent(this.assets.meta.versionLabel);
    const centerX = DESIGN_WIDTH / 2;
    const topY = 250;

    ctx.save();
    ctx.globalAlpha = state.contentAlpha;
    ctx.textBaseline = "middle";

    const glow = ctx.createRadialGradient(centerX, 860, 120, centerX, 860, 1120);
    glow.addColorStop(0, "rgba(160, 244, 255, 0.12)");
    glow.addColorStop(0.5, "rgba(255, 196, 238, 0.055)");
    glow.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, DESIGN_WIDTH, DESIGN_HEIGHT);

    drawFittedText(
      ctx,
      content.title,
      centerX,
      topY,
      2600,
      112,
      "rgba(252, 254, 255, 0.98)",
      18,
      "center",
      760,
      LYRIC_FONT
    );

    drawFittedText(
      ctx,
      content.version,
      centerX,
      topY + 128,
      2100,
      58,
      "rgba(206, 232, 248, 0.82)",
      10,
      "center",
      620,
      LYRIC_FONT
    );

    const rule = ctx.createLinearGradient(centerX - 620, topY + 210, centerX + 620, topY + 210);
    rule.addColorStop(0, "rgba(255, 196, 238, 0)");
    rule.addColorStop(0.18, "rgba(255, 196, 238, 0.72)");
    rule.addColorStop(0.52, "rgba(168, 244, 255, 0.85)");
    rule.addColorStop(0.84, "rgba(214, 204, 255, 0.56)");
    rule.addColorStop(1, "rgba(214, 204, 255, 0)");
    ctx.fillStyle = rule;
    roundedRect(ctx, centerX - 620, topY + 204, 1240, 12, 6);
    ctx.fill();

    drawFittedText(
      ctx,
      content.subtitle,
      centerX,
      topY + 292,
      2500,
      44,
      "rgba(221, 232, 244, 0.72)",
      8,
      "center",
      440,
      LYRIC_FONT
    );

    const columns = [
      { x: 690, y: 760 },
      { x: 2050, y: 760 },
      { x: 690, y: 1210 },
      { x: 2050, y: 1210 }
    ];
    content.blocks.forEach((block, index) => {
      const position = columns[index] ?? { x: 690, y: 760 + index * 300 };
      drawOutroCreditBlock(ctx, block, position.x, position.y, 1080);
    });

    if (content.note) {
      drawFittedText(
        ctx,
        content.note,
        centerX,
        1670,
        2800,
        38,
        "rgba(224, 236, 248, 0.58)",
        6,
        "center",
        420,
        LYRIC_FONT
      );
    }

    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(246, 250, 255, 0.9)";
    ctx.font = `620 42px ${LYRIC_FONT}`;
    ctx.shadowColor = "rgba(160, 244, 255, 0.12)";
    ctx.shadowBlur = 18;
    ctx.fillText("视频制作 / 可视化 / 后期：your name", centerX, 1840);

    ctx.fillStyle = "rgba(187, 204, 222, 0.68)";
    ctx.font = `460 30px ${LATIN_FONT}`;
    ctx.shadowBlur = 8;
    ctx.fillText(`制作周期：${ENDING_CREDITS_PERIOD}`, centerX, 1912);

    ctx.restore();
  }

  private getEndingCreditsState(time: number): EndingCreditsState {
    const lyricTrack = buildLyricTrack(this.assets.lyrics, time, {
      centerY: LAYOUT.lyrics.y + 622,
      lineGap: 136,
      transitionDuration: 3.2,
      visibleRadius: 2
    });
    const endFadeOut = smoothstep(this.assets.features.duration - 2.2, this.assets.features.duration - 0.35, time);
    const fadeMultiplier = 1 - endFadeOut;

    if (lyricTrack.interlude.phase === "ending-exit") {
      return {
        blackoutAlpha: lyricTrack.interlude.progress,
        contentAlpha: 0
      };
    }
    if (lyricTrack.interlude.phase === "ending-empty") {
      return {
        blackoutAlpha: 1,
        contentAlpha: lyricTrack.interlude.progress * fadeMultiplier
      };
    }
    return {
      blackoutAlpha: 0,
      contentAlpha: 0
    };
  }

  private drawPlayerChrome(time: number): void {
    const { ctx } = this;
    const duration = Math.max(1, this.assets.features.duration);
    const progress = clamp01(time / duration);

    ctx.save();
    ctx.textBaseline = "middle";
    const barWidth = LAYOUT.progress.width;
    const barX = LAYOUT.progress.x;
    const barY = LAYOUT.progress.y;
    ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
    roundedRect(ctx, barX, barY, barWidth, 12, 6);
    ctx.fill();

    const fillGradient = ctx.createLinearGradient(barX, barY, barX + barWidth, barY);
    fillGradient.addColorStop(0, "rgba(255, 194, 238, 0.95)");
    fillGradient.addColorStop(0.5, "rgba(188, 246, 255, 0.95)");
    fillGradient.addColorStop(1, "rgba(216, 205, 255, 0.95)");
    ctx.fillStyle = fillGradient;
    roundedRect(ctx, barX, barY, barWidth * progress, 12, 6);
    ctx.fill();

    ctx.font = "400 32px Inter, Segoe UI, sans-serif";
    ctx.fillStyle = "rgba(235, 247, 255, 0.7)";
    ctx.textAlign = "left";
    ctx.fillText(formatTime(time), barX, barY - 32);
    ctx.textAlign = "right";
    ctx.fillText(formatTime(duration), barX + barWidth, barY - 32);
    ctx.restore();
  }

  private drawInfoCard(): void {
    const currentTime = this.assets.features.duration > 0 ? this.lastRenderTime : 0;
    const currentFeature = getFeatureAt(this.assets.features, currentTime);
    const rows = buildInfoCardRows(this.assets.meta, {
      time: currentTime,
      duration: this.assets.features.duration,
      rms: currentFeature.rms,
      low: currentFeature.low
    });
    if (rows.length === 0) {
      return;
    }

    const { ctx } = this;
    const cardX = 116;
    const cardY = 96;
    const cardWidth = 438;
    const headerHeight = 62;
    const timeRowHeight = 48;
    const meterRowHeight = 84;
    const textRowHeight = 40;
    const meterRows = rows.filter((row) => row.meter !== undefined);
    const textRows = rows.filter((row) => row.label !== "TIME" && row.meter === undefined);
    const cardHeight =
      headerHeight +
      timeRowHeight +
      meterRows.length * meterRowHeight +
      textRows.length * textRowHeight +
      34;

    ctx.save();
    const cardGradient = ctx.createLinearGradient(cardX, cardY, cardX + cardWidth, cardY + cardHeight);
    cardGradient.addColorStop(0, "rgba(12, 18, 34, 0.5)");
    cardGradient.addColorStop(0.56, "rgba(18, 34, 56, 0.36)");
    cardGradient.addColorStop(1, "rgba(40, 26, 60, 0.32)");
    ctx.fillStyle = cardGradient;
    roundedRect(ctx, cardX, cardY, cardWidth, cardHeight, 24);
    ctx.fill();

    ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
    ctx.lineWidth = 2;
    roundedRect(ctx, cardX, cardY, cardWidth, cardHeight, 24);
    ctx.stroke();

    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(241, 246, 255, 0.84)";
    ctx.font = `600 24px ${LATIN_FONT}`;
    ctx.fillText("Live Status", cardX + 28, cardY + 30);

    const rule = ctx.createLinearGradient(cardX + 28, cardY + 54, cardX + 180, cardY + 54);
    rule.addColorStop(0, "rgba(255, 196, 238, 0.72)");
    rule.addColorStop(1, "rgba(163, 244, 255, 0.18)");
    ctx.fillStyle = rule;
    roundedRect(ctx, cardX + 28, cardY + 50, 154, 6, 3);
    ctx.fill();

    let cursorY = cardY + headerHeight + 16;
    const timeRow = rows.find((row) => row.label === "TIME");
    if (timeRow) {
      ctx.fillStyle = "rgba(193, 210, 228, 0.66)";
      ctx.font = `600 18px ${LATIN_FONT}`;
      ctx.fillText(timeRow.label, cardX + 28, cursorY + 18);

      ctx.fillStyle = "rgba(245, 249, 255, 0.96)";
      ctx.font = `700 30px ${LATIN_FONT}`;
      ctx.fillText(timeRow.value, cardX + 126, cursorY + 18);
      cursorY += timeRowHeight;
    }

    meterRows.forEach((row) => {
      const meterValue = clamp01(row.meter ?? 0);
      const barX = cardX + 28;
      const barY = cursorY + 30;
      const barWidth = cardWidth - 56;
      const fillWidth = Math.max(18, barWidth * meterValue);

      ctx.fillStyle = "rgba(193, 210, 228, 0.66)";
      ctx.font = `600 18px ${LATIN_FONT}`;
      ctx.fillText(row.label, barX, cursorY + 8);

      ctx.fillStyle = "rgba(245, 249, 255, 0.92)";
      ctx.font = `700 22px ${LATIN_FONT}`;
      ctx.textAlign = "right";
      ctx.fillText(row.value, cardX + cardWidth - 28, cursorY + 8);
      ctx.textAlign = "left";

      ctx.fillStyle = "rgba(255, 255, 255, 0.12)";
      roundedRect(ctx, barX, barY, barWidth, 18, 9);
      ctx.fill();

      const fillGradient = ctx.createLinearGradient(barX, barY, barX + barWidth, barY);
      fillGradient.addColorStop(0, "rgba(255, 196, 238, 0.94)");
      fillGradient.addColorStop(0.52, "rgba(180, 246, 255, 0.94)");
      fillGradient.addColorStop(1, "rgba(214, 204, 255, 0.9)");
      ctx.fillStyle = fillGradient;
      roundedRect(ctx, barX, barY, fillWidth, 18, 9);
      ctx.fill();

      cursorY += meterRowHeight;
    });

    textRows.forEach((row) => {
      ctx.fillStyle = "rgba(193, 210, 228, 0.66)";
      ctx.font = `600 17px ${LATIN_FONT}`;
      ctx.fillText(row.label, cardX + 28, cursorY + 8);

      ctx.fillStyle = "rgba(245, 249, 255, 0.86)";
      ctx.font = `500 ${row.label === "EDIT" ? 19 : 21}px ${LATIN_FONT}`;
      ctx.fillText(row.value, cardX + 126, cursorY + 8);
      cursorY += textRowHeight;
    });
    ctx.restore();
  }
}

function coverFillRect(image: HTMLImageElement, width: number, height: number) {
  const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
  const w = image.naturalWidth * scale;
  const h = image.naturalHeight * scale;
  return { x: (width - w) / 2, y: (height - h) / 2, width: w, height: h };
}

function drawBackgroundSlice(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  slice: {
    sourceX: number;
    sourceY: number;
    sourceWidth: number;
    sourceHeight: number;
    destX: number;
    destY: number;
    destWidth: number;
    destHeight: number;
    mirrorX: boolean;
  }
): void {
  ctx.save();
  if (slice.mirrorX) {
    ctx.translate(slice.destX + slice.destWidth, slice.destY);
    ctx.scale(-1, 1);
    ctx.drawImage(
      image,
      slice.sourceX,
      slice.sourceY,
      slice.sourceWidth,
      slice.sourceHeight,
      0,
      0,
      slice.destWidth,
      slice.destHeight
    );
  } else {
    ctx.drawImage(
      image,
      slice.sourceX,
      slice.sourceY,
      slice.sourceWidth,
      slice.sourceHeight,
      slice.destX,
      slice.destY,
      slice.destWidth,
      slice.destHeight
    );
  }
  ctx.restore();
}

function polar(center: Point, angle: number, radius: number): Point {
  return {
    x: center.x + Math.cos(angle) * radius,
    y: center.y + Math.sin(angle) * radius
  };
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function drawFittedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  baseSize: number,
  fillStyle: string,
  shadowBlur: number,
  align: CanvasTextAlign = "center",
  weight = 600,
  fontFamily = LYRIC_FONT
): { fontSize: number; width: number } {
  if (!text) {
    return { fontSize: baseSize, width: 0 };
  }

  ctx.textAlign = align;
  const size = getFittedTextSize(ctx, text, maxWidth, baseSize, weight, fontFamily);
  ctx.font = `${weight} ${size}px ${fontFamily}`;
  const measuredWidth = ctx.measureText(text).width;

  ctx.save();
  ctx.shadowColor = "rgba(8, 14, 30, 0.62)";
  ctx.shadowBlur = shadowBlur;
  ctx.lineWidth = Math.max(2, size * 0.045);
  ctx.strokeStyle = "rgba(10, 16, 30, 0.36)";
  ctx.fillStyle = fillStyle;
  ctx.strokeText(text, x, y);
  ctx.fillText(text, x, y);
  ctx.restore();
  return { fontSize: size, width: measuredWidth };
}

function getFittedTextSize(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  baseSize: number,
  weight: number,
  fontFamily: string
): number {
  let size = baseSize;
  do {
    ctx.font = `${weight} ${size}px ${fontFamily}`;
    if (ctx.measureText(text).width <= maxWidth || size <= 34) {
      break;
    }
    size -= 2;
  } while (size > 34);

  return size;
}

function drawCurrentLyricLine(
  ctx: CanvasRenderingContext2D,
  line: LyricLine,
  time: number,
  x: number,
  y: number,
  maxWidth: number,
  baseSize: number,
  shadowBlur: number,
  weight: number,
  opacity: number,
  highlightMix: number,
  dimMix: number
): { fontSize: number; width: number } {
  const fontSize = getFittedTextSize(ctx, line.text, maxWidth, baseSize, weight, LYRIC_FONT);
  ctx.textAlign = "left";
  ctx.font = `${weight} ${fontSize}px ${LYRIC_FONT}`;
  const measuredWidth = ctx.measureText(line.text).width;
  const sweepAlpha = clamp01(highlightMix);
  const baseColor = mixLyricColor([112, 124, 146], [20, 22, 28], dimMix);
  const plainColor = mixLyricColor([255, 255, 255], [24, 26, 32], dimMix);
  const highlight = getKaraokeHighlight(line, time);
  if (!highlight) {
    drawStyledLyricSpan(ctx, line.text, x, y, {
      fillStyle: `rgba(${plainColor.join(", ")}, ${Math.min(0.96, opacity)})`,
      shadowBlur,
      shadowColor: "rgba(255, 228, 242, 0.36)",
      strokeStyle: "rgba(255, 255, 255, 0.18)",
      lineWidth: Math.max(1.5, fontSize * 0.03)
    });
    return { fontSize, width: measuredWidth };
  }

  const completedWidth = ctx.measureText(highlight.completedText).width;
  const activeWidth = ctx.measureText(highlight.activeText).width;
  const sweepWidth = Math.min(
    measuredWidth,
    getKaraokeSweepWidth(completedWidth, activeWidth, highlight.activeProgress)
  );
  const edgeFeather = Math.min(18, Math.max(10, fontSize * 0.2));
  const solidWidth = Math.max(0, sweepWidth - edgeFeather * 0.5);
  const featherEnd = Math.min(measuredWidth, sweepWidth + edgeFeather * 0.5);

  drawStyledLyricSpan(ctx, line.text, x, y, {
    fillStyle: `rgba(${baseColor.join(", ")}, ${Math.min(0.58, opacity * 0.62)})`,
    shadowBlur: 0,
    shadowColor: "rgba(0, 0, 0, 0)",
    strokeStyle: "rgba(255, 255, 255, 0.05)",
    lineWidth: Math.max(1, fontSize * 0.02)
  });

  const sungGradient = ctx.createLinearGradient(x, y, x + measuredWidth, y);
  sungGradient.addColorStop(0, "rgba(255, 218, 242, 0.98)");
  sungGradient.addColorStop(0.52, "rgba(190, 246, 255, 0.98)");
  sungGradient.addColorStop(1, "rgba(226, 216, 255, 0.96)");

  if (solidWidth > 0.01 && sweepAlpha > 0.001) {
    ctx.save();
    ctx.globalAlpha *= sweepAlpha;
    ctx.beginPath();
    ctx.rect(x - 4, y - fontSize, solidWidth + 8, fontSize * 1.85);
    ctx.clip();
    drawStyledLyricSpan(ctx, line.text, x, y, {
      fillStyle: sungGradient,
      shadowBlur: shadowBlur + 4,
      shadowColor: "rgba(210, 242, 255, 0.3)",
      strokeStyle: "rgba(255, 255, 255, 0.18)",
      lineWidth: Math.max(1.5, fontSize * 0.03)
    });
    ctx.restore();
  }

  if (featherEnd > solidWidth + 0.01 && sweepAlpha > 0.001) {
    const featherGradient = ctx.createLinearGradient(x + solidWidth, y, x + featherEnd, y);
    featherGradient.addColorStop(0, "rgba(224, 244, 255, 0.94)");
    featherGradient.addColorStop(1, "rgba(224, 244, 255, 0)");
    ctx.save();
    ctx.globalAlpha *= sweepAlpha;
    ctx.beginPath();
    ctx.rect(x + solidWidth, y - fontSize, featherEnd - solidWidth, fontSize * 1.85);
    ctx.clip();
    drawStyledLyricSpan(ctx, line.text, x, y, {
      fillStyle: featherGradient,
      shadowBlur: shadowBlur + 2,
      shadowColor: "rgba(210, 242, 255, 0.22)",
      strokeStyle: "rgba(255, 255, 255, 0.08)",
      lineWidth: Math.max(1, fontSize * 0.02)
    });
    ctx.restore();
  }

  return { fontSize, width: measuredWidth };
}

function drawOutroCreditBlock(
  ctx: CanvasRenderingContext2D,
  block: OutroCreditBlock,
  x: number,
  y: number,
  width: number
): void {
  ctx.save();
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";

  const accent = ctx.createLinearGradient(x, y, x + 320, y);
  accent.addColorStop(0, "rgba(255, 196, 238, 0.86)");
  accent.addColorStop(1, "rgba(163, 244, 255, 0.34)");
  ctx.fillStyle = accent;
  roundedRect(ctx, x, y - 7, 320, 10, 5);
  ctx.fill();

  ctx.shadowColor = "rgba(8, 14, 30, 0.72)";
  ctx.shadowBlur = 12;
  ctx.fillStyle = "rgba(245, 250, 255, 0.92)";
    ctx.font = `720 46px ${LYRIC_FONT}`;
    ctx.fillText(block.heading, x, y + 54);

    ctx.shadowBlur = 8;
  ctx.font = `420 36px ${LYRIC_FONT}`;
  block.lines.forEach((line, index) => {
    const lineY = y + 120 + index * 62;
    const markerAlpha = 0.55 - index * 0.04;
    ctx.fillStyle = `rgba(166, 238, 255, ${Math.max(0.32, markerAlpha)})`;
    ctx.beginPath();
    ctx.arc(x + 8, lineY, 5, 0, TAU);
    ctx.fill();

    drawFittedText(
      ctx,
      line,
      x + 34,
      lineY,
      width - 34,
      36,
      "rgba(218, 230, 243, 0.78)",
      4,
      "left",
      420,
      LYRIC_FONT
    );
  });

  ctx.restore();
}

function getOutroCreditContent(versionLabel?: string): OutroCreditContent {
  const normalized = (versionLabel ?? "").trim().toLowerCase();
  const sharedVisualBlocks: OutroCreditBlock[] = [
    { heading: "Visual Assets", lines: ["Cover image: user supplied", "Background image: user supplied or cover fallback", "Rendering: TypeScript / Vite / Canvas"] },
    { heading: "Lyrics And Timing", lines: ["Lyrics: user supplied LRC", "Optional karaoke timing: sidecar JSON", "Timing edits: user supplied"] },
    { heading: "Production Tools", lines: ["Playwright / Chromium screenshots", "FFmpeg muxing", "Local render workflow"] }
  ];

  if (normalized.includes("vocal")) {
    return {
      version: "Vocal Version",
      title: "Custom Song Visualizer",
      subtitle: "Use this outro copy to describe your own vocal or alternate mix.",
      blocks: [{ heading: "Audio Source", lines: ["Audio: user supplied", "Processing: user supplied", "Credits: customize before rendering"] }, ...sharedVisualBlocks]
    };
  }

  if (normalized.includes("instrumental")) {
    return {
      version: "Instrumental Version",
      title: "Custom Song Visualizer",
      subtitle: "Use this outro copy to describe your own instrumental or off-vocal mix.",
      blocks: [{ heading: "Audio Source", lines: ["Audio: user supplied", "Type: instrumental / off vocal / alternate mix", "Credits: customize before rendering"] }, ...sharedVisualBlocks]
    };
  }

  return {
    version: "Original Version",
    title: "Custom Song Visualizer",
    subtitle: "Use this outro copy to describe your own source audio and visual edit.",
    blocks: [{ heading: "Audio Source", lines: ["Song: user supplied", "Audio: user supplied", "Credits: customize before rendering"] }, ...sharedVisualBlocks]
  };
}

function drawStyledLyricSpan(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  options: {
    fillStyle: string | CanvasGradient;
    shadowBlur: number;
    shadowColor?: string;
    strokeStyle: string;
    lineWidth: number;
  }
): void {
  if (!text) {
    return;
  }

  ctx.save();
  ctx.shadowColor = options.shadowColor ?? "rgba(8, 14, 30, 0.62)";
  ctx.shadowBlur = options.shadowBlur;
  ctx.lineWidth = options.lineWidth;
  ctx.strokeStyle = options.strokeStyle;
  ctx.fillStyle = options.fillStyle;
  ctx.strokeText(text, x, y);
  ctx.fillText(text, x, y);
  ctx.restore();
}

function findLyricState(lines: LyricLine[], time: number) {
  const currentIndex = findCurrentLyricIndex(lines, time);
  if (currentIndex < 0) {
    return {
      previous: undefined,
      current: undefined,
      next: lines[0]
    };
  }

  return {
    previous: lines[currentIndex - 1],
    current: lines[currentIndex],
    next: lines[currentIndex + 1]
  };
}

function findCurrentLyricIndex(lines: LyricLine[], time: number): number {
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

function deterministicPoint(index: number, drift: number): Point {
  const a = index * 2.399963 + drift;
  const r = 0.18 + ((index * 37) % 100) / 100 * 0.78;
  return {
    x: DESIGN_WIDTH * (0.5 + Math.cos(a) * r * 0.55),
    y: DESIGN_HEIGHT * (0.48 + Math.sin(a * 1.17) * r * 0.43)
  };
}

function spectrumColor(t: number, alpha: number): string {
  const pink = [255, 196, 238];
  const cyan = [159, 244, 255];
  const violet = [214, 204, 255];
  const firstHalf = t < 0.5;
  const local = firstHalf ? t / 0.5 : (t - 0.5) / 0.5;
  const from = firstHalf ? pink : cyan;
  const to = firstHalf ? cyan : violet;
  const r = Math.round(lerp(from[0], to[0], local));
  const g = Math.round(lerp(from[1], to[1], local));
  const b = Math.round(lerp(from[2], to[2], local));
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp01(t);
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = clamp01((value - edge0) / Math.max(0.000001, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function formatTime(seconds: number): string {
  const safe = Math.max(0, seconds);
  const minutes = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  return `${minutes}:${secs.toString().padStart(2, "0")}`;
}
