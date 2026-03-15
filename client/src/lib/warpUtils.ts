export type WarpAngle = "left-wrap" | "front" | "right-wrap" | "back";

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Failed to load design image"));
    image.src = src;
  });
}

function getAngleTransform(angle: WarpAngle) {
  switch (angle) {
    case "left-wrap":
      return { horizontalOffset: -0.18, horizontalScale: 0.9, edgeFade: 0.18 };
    case "right-wrap":
      return { horizontalOffset: 0.18, horizontalScale: 0.9, edgeFade: 0.18 };
    case "back":
      return { horizontalOffset: 0, horizontalScale: 0.72, edgeFade: 0.28 };
    case "front":
    default:
      return { horizontalOffset: 0, horizontalScale: 1, edgeFade: 0.12 };
  }
}

export async function warpDesignForMug(
  canvasPreviewUrl: string,
  angle: WarpAngle,
  width = 260,
  height = 210,
): Promise<string> {
  if (!canvasPreviewUrl) {
    return "";
  }

  const sourceImage = await loadImage(canvasPreviewUrl);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  const context = canvas.getContext("2d");
  if (!context) {
    return canvasPreviewUrl;
  }

  const { horizontalOffset, horizontalScale, edgeFade } = getAngleTransform(angle);
  const visibleWidth = width * horizontalScale;
  const startX = (width - visibleWidth) / 2 + width * horizontalOffset;
  const radiusFactor = angle === "back" ? 0.2 : 0.32;

  context.clearRect(0, 0, width, height);

  for (let column = 0; column < visibleWidth; column += 1) {
    const normalizedX = visibleWidth <= 1 ? 0 : column / (visibleWidth - 1);
    const sourceX = normalizedX * sourceImage.width;
    const arc = Math.sin((normalizedX - 0.5) * Math.PI);
    const sliceHeight = height * (1 - Math.abs(arc) * radiusFactor);
    const y = (height - sliceHeight) / 2;

    context.drawImage(
      sourceImage,
      sourceX,
      0,
      Math.max(1, sourceImage.width / visibleWidth),
      sourceImage.height,
      startX + column,
      y,
      1,
      sliceHeight,
    );
  }

  const fadeWidth = visibleWidth * edgeFade;
  const gradient = context.createLinearGradient(startX, 0, startX + visibleWidth, 0);
  gradient.addColorStop(0, "rgba(255,255,255,0.45)");
  gradient.addColorStop(Math.min(0.5, fadeWidth / visibleWidth), "rgba(255,255,255,0)");
  gradient.addColorStop(Math.max(0.5, 1 - fadeWidth / visibleWidth), "rgba(255,255,255,0)");
  gradient.addColorStop(1, "rgba(255,255,255,0.45)");
  context.fillStyle = gradient;
  context.fillRect(Math.max(0, startX), 0, Math.min(width, visibleWidth), height);

  return canvas.toDataURL("image/png");
}