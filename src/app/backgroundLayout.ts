export interface MirroredBackgroundSlice {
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

export interface MirroredBackgroundLayout {
  base: MirroredBackgroundSlice;
  overlay: MirroredBackgroundSlice;
  overlayOpacity: number;
}

export function buildMirroredBackgroundLayout({
  canvasWidth,
  canvasHeight,
  imageWidth,
  imageHeight,
  subjectSide = "left"
}: {
  canvasWidth: number;
  canvasHeight: number;
  imageWidth: number;
  imageHeight: number;
  subjectSide?: "left" | "right";
}): MirroredBackgroundLayout {
  const overlayWidth = Math.round(canvasWidth * 0.31);
  const overlayAspect = overlayWidth / canvasHeight;
  const sourceWidth = Math.min(imageWidth, imageHeight * overlayAspect);
  const sourceHeight = imageHeight;
  const anchorRight = subjectSide === "right";

  return {
    base: {
      sourceX: 0,
      sourceY: 0,
      sourceWidth: imageWidth,
      sourceHeight: imageHeight,
      destX: 0,
      destY: 0,
      destWidth: canvasWidth,
      destHeight: canvasHeight,
      mirrorX: anchorRight
    },
    overlay: {
      sourceX: anchorRight ? imageWidth - sourceWidth : 0,
      sourceY: 0,
      sourceWidth,
      sourceHeight,
      destX: anchorRight ? 0 : canvasWidth - overlayWidth,
      destY: 0,
      destWidth: overlayWidth,
      destHeight: canvasHeight,
      mirrorX: !anchorRight
    },
    overlayOpacity: 0.12
  };
}
