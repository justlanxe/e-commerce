import React, { Suspense, useEffect, useMemo, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { ContactShadows, OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import choppingBoardImg from "../assets/chopping-board.png";

type DesignPosition = "lower-left" | "lower-right" | "center";

interface ImageTransform {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
}

interface DesignLayer3D {
  id: string;
  text: string;
  font: string;
  fontSize: number;
  textPosition?: { x: number; y: number } | null;
  textColor?: string;
  fontStyle: "normal" | "italic";
  fontWeight: "400" | "500" | "600" | "700";
  letterSpacing: number;
  designPosition: DesignPosition;
  hasOwnDesign: boolean;
  designImagePreview: string | null;
  designImageTransform: ImageTransform | null;
}

interface ChoppingBoard3DPreviewProps {
  layers: DesignLayer3D[];
  autoRotate?: boolean;
  className?: string;
}

const loadImage = (src: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Failed to load design image"));
    img.src = src;
  });

const fontFamilyFromValue = (font: string): string => {
  const map: Record<string, string> = {
    Inter: "Inter, system-ui, sans-serif",
    "DM Sans": "DM Sans, sans-serif",
    Manrope: "Manrope, sans-serif",
    Montserrat: "Montserrat, sans-serif",
    Roboto: "Roboto, sans-serif",
    "Open Sans": "Open Sans, sans-serif",
    Merriweather: "Merriweather, Georgia, serif",
    "Playfair Display": "Playfair Display, serif",
    "Cormorant Garamond": "Cormorant Garamond, serif",
    "Bebas Neue": "Bebas Neue, Impact, sans-serif",
    "Space Grotesk": "Space Grotesk, sans-serif",
    Raleway: "Raleway, sans-serif",
    Righteous: "Righteous, sans-serif",
    "Russo One": "Russo One, sans-serif",
    Syne: "Syne, sans-serif",
    "Fredoka One": "Fredoka One, sans-serif",
    Pacifico: "Pacifico, cursive",
    "Dancing Script": "Dancing Script, cursive",
    "Great Vibes": "Great Vibes, cursive",
    Satisfy: "Satisfy, cursive",
    Allura: "Allura, cursive",
    Gaegu: "Gaegu, cursive",
    Atma: "Atma, display",
    "Spicy Rice": "Spicy Rice, display",
  };

  if (map[font]) {
    return map[font];
  }

  const safeFont = font.replace(/"/g, '\\"').trim();
  if (safeFont.length > 0) {
    return `"${safeFont}", Inter, Arial, sans-serif`;
  }

  return "Inter, Arial, sans-serif";
};

const ensureFontLoaded = async (
  fontFamily: string,
  fontStyle: "normal" | "italic",
  fontWeight: "400" | "500" | "600" | "700",
  fontPx: number,
) => {
  if (typeof document === "undefined" || !document.fonts?.load) {
    return;
  }

  try {
    await document.fonts.load(`${fontStyle} ${fontWeight} ${fontPx}px ${fontFamily}`);
  } catch {
    // Fallback to browser font substitution if load cannot be confirmed.
  }
};

const positionToTexturePoint = (position: DesignPosition, size: number) => {
  if (position === "lower-left") return { x: size * 0.32, y: size * 0.7 };
  if (position === "lower-right") return { x: size * 0.68, y: size * 0.7 };
  return { x: size * 0.5, y: size * 0.52 };
};

const EDITOR_TEXTURE_BASE_WIDTH = 800;
const EDITOR_TEXTURE_BASE_HEIGHT = 660;
const FONT_COMBINATION_LINE_GAP = 6;

const getOpaqueBounds = (img: HTMLImageElement) => {
  const canvas = document.createElement("canvas");
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return { x: 0, y: 0, w: img.width, h: img.height };

  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, img.width, img.height).data;

  let minX = img.width;
  let minY = img.height;
  let maxX = 0;
  let maxY = 0;
  let found = false;

  for (let y = 0; y < img.height; y += 1) {
    for (let x = 0; x < img.width; x += 1) {
      const a = data[(y * img.width + x) * 4 + 3];
      if (a > 8) {
        found = true;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (!found) return { x: 0, y: 0, w: img.width, h: img.height };
  return {
    x: minX,
    y: minY,
    w: Math.max(1, maxX - minX + 1),
    h: Math.max(1, maxY - minY + 1),
  };
};

const drawTrimmedCoverImage = (
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  width: number,
  height: number,
) => {
  const b = getOpaqueBounds(img);
  const scale = Math.max(width / b.w, height / b.h);
  const drawW = b.w * scale;
  const drawH = b.h * scale;
  const dx = (width - drawW) / 2;
  const dy = (height - drawH) / 2;
  ctx.drawImage(img, b.x, b.y, b.w, b.h, dx, dy, drawW, drawH);
};

const createBoardTextures = async (layers: DesignLayer3D[]) => {
  const size = 1024;
  const textScale = size / 660;
  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = size;
  colorCanvas.height = size;
  const colorCtx = colorCanvas.getContext("2d");

  const normalCanvas = document.createElement("canvas");
  normalCanvas.width = size;
  normalCanvas.height = size;
  const normalCtx = normalCanvas.getContext("2d");

  if (!colorCtx || !normalCtx) {
    return { colorDataUrl: "", normalDataUrl: "" };
  }

  // Use the same product asset as flat preview so look stays consistent.
  try {
    const baseBoard = await loadImage(choppingBoardImg);
    // Trim transparent margins so the board fills the UV space without fake borders.
    colorCtx.save();
    colorCtx.filter = "brightness(1.2) saturate(1.09) contrast(1.03)";
    drawTrimmedCoverImage(colorCtx, baseBoard, size, size);
    colorCtx.restore();
  } catch {
    // Fallback if asset fails to load.
    colorCtx.fillStyle = "#bb8c57";
    colorCtx.fillRect(0, 0, size, size);
  }

  // Normal-map neutral color.
  normalCtx.fillStyle = "rgb(128,128,255)";
  normalCtx.fillRect(0, 0, size, size);

  const imagePromises = layers.map(async (layer) => {
    if (!layer.hasOwnDesign || !layer.designImagePreview || !layer.designImageTransform) {
      return;
    }

    try {
      const img = await loadImage(layer.designImagePreview);
      const scaleX = size / 800;
      const scaleY = size / 660;
      const tx = layer.designImageTransform.x * scaleX;
      const ty = layer.designImageTransform.y * scaleY;
      const tw = layer.designImageTransform.width * scaleX;
      const th = layer.designImageTransform.height * scaleY;
      const rot = (layer.designImageTransform.rotation * Math.PI) / 180;

      colorCtx.save();
      colorCtx.translate(tx, ty);
      colorCtx.rotate(rot);
      colorCtx.drawImage(img, -tw / 2, -th / 2, tw, th);
      colorCtx.restore();

      normalCtx.save();
      normalCtx.translate(tx, ty);
      normalCtx.rotate(rot);
      normalCtx.globalAlpha = 0.16;
      normalCtx.fillStyle = "rgb(112,112,245)";
      normalCtx.fillRect(-tw / 2, -th / 2, tw, th);
      normalCtx.restore();
    } catch {
      // Ignore failed image draws to keep preview resilient.
    }
  });

  await Promise.all(imagePromises);

  const textLayers = layers.filter((layer) => layer.text.trim().length > 0);
  const stackOffsets = new Map<number, number>();

  const groupedIndexes = new Map<DesignPosition, number[]>();
  layers.forEach((layer, index) => {
    if (!layer.text.trim()) return;
    if (layer.textPosition) return;

    const group = groupedIndexes.get(layer.designPosition) ?? [];
    group.push(index);
    groupedIndexes.set(layer.designPosition, group);
  });

  groupedIndexes.forEach((indexes) => {
    if (indexes.length <= 1) {
      indexes.forEach((index) => stackOffsets.set(index, 0));
      return;
    }

    if (indexes.length === 2) {
      const [topIndex, bottomIndex] = indexes;
      const topLayer = layers[topIndex];
      const bottomLayer = layers[bottomIndex];

      if (topLayer && bottomLayer) {
        stackOffsets.set(
          topIndex,
          -(bottomLayer.fontSize / 2 + FONT_COMBINATION_LINE_GAP / 2),
        );
        stackOffsets.set(
          bottomIndex,
          topLayer.fontSize / 2 + FONT_COMBINATION_LINE_GAP / 2,
        );
        return;
      }
    }

    indexes.forEach((index, stackIndex) => {
      stackOffsets.set(index, (stackIndex - (indexes.length - 1) / 2) * 18);
    });
  });

  await Promise.all(
    textLayers.map((layer) => {
      const hasImage = layer.hasOwnDesign && !!layer.designImagePreview;
      const baseFontPx = Math.max(12, Math.min(120, layer.fontSize * textScale));
      const fontPx = hasImage ? baseFontPx * 0.88 : baseFontPx;
      return ensureFontLoaded(
        fontFamilyFromValue(layer.font),
        layer.fontStyle,
        layer.fontWeight,
        fontPx,
      );
    }),
  );

  const scaleX = size / EDITOR_TEXTURE_BASE_WIDTH;
  const scaleY = size / EDITOR_TEXTURE_BASE_HEIGHT;

  for (const [layerIndex, layer] of layers.entries()) {
    if (!layer.text.trim()) continue;

    const defaultPoint = positionToTexturePoint(layer.designPosition, size);
    const hasImage = layer.hasOwnDesign && !!layer.designImagePreview;
    const yOffset = hasImage ? size * 0.055 : 0;
    const stackOffset = (stackOffsets.get(layerIndex) ?? 0) * textScale;
    const hasCustomPosition =
      typeof layer.textPosition?.x === "number" &&
      typeof layer.textPosition?.y === "number";
    const x = hasCustomPosition ? layer.textPosition!.x * scaleX : defaultPoint.x;
    const y = hasCustomPosition
      ? layer.textPosition!.y * scaleY
      : defaultPoint.y + yOffset + stackOffset;
    const baseFontPx = Math.max(12, Math.min(120, layer.fontSize * textScale));
    const fontPx = hasImage ? baseFontPx * 0.88 : baseFontPx;
    const letterSpacingPx = layer.letterSpacing * textScale;
    const fontFamily = fontFamilyFromValue(layer.font);

    colorCtx.save();
    colorCtx.textAlign = "center";
    colorCtx.textBaseline = "middle";
    colorCtx.font = `${layer.fontStyle} ${layer.fontWeight} ${fontPx}px ${fontFamily}`;
    colorCtx.letterSpacing = `${letterSpacingPx}px`;
    colorCtx.fillStyle = layer.textColor || "rgba(66, 37, 20, 0.82)";
    colorCtx.strokeStyle = "rgba(230, 199, 155, 0.22)";
    colorCtx.lineWidth = 1;
    const textValue = layer.text.length > 28 ? `${layer.text.slice(0, 28)}...` : layer.text;
    colorCtx.fillText(textValue, x, y);
    colorCtx.strokeText(textValue, x, y);
    colorCtx.restore();

    // Subtle engraved normal-map cue (slightly inward).
    normalCtx.save();
    normalCtx.textAlign = "center";
    normalCtx.textBaseline = "middle";
    normalCtx.font = `${layer.fontStyle} ${layer.fontWeight} ${fontPx}px ${fontFamily}`;
    normalCtx.letterSpacing = `${letterSpacingPx}px`;
    normalCtx.fillStyle = "rgb(118,118,246)";
    normalCtx.fillText(textValue, x, y);
    normalCtx.restore();
  }

  return {
    colorDataUrl: colorCanvas.toDataURL("image/png"),
    normalDataUrl: normalCanvas.toDataURL("image/png"),
  };
};

interface BoardModelProps {
  colorTexture: THREE.Texture | null;
  normalTexture: THREE.Texture | null;
  autoRotate: boolean;
}

const BoardModel: React.FC<BoardModelProps> = ({
  colorTexture,
  normalTexture,
  autoRotate,
}) => {
  const groupRef = React.useRef<THREE.Group>(null);

  useFrame((_, delta) => {
    if (autoRotate && groupRef.current) {
      groupRef.current.rotation.y += delta * 0.18;
    }
  });

  const topMaterial = useMemo(() => {
    const material = new THREE.MeshStandardMaterial({
      color: "#fffcf2",
      roughness: 0.83,
      metalness: 0,
      envMapIntensity: 0,
      map: colorTexture ?? undefined,
      normalMap: normalTexture ?? undefined,
      normalScale: new THREE.Vector2(0.12, 0.12),
    });
    return material;
  }, [colorTexture, normalTexture]);

  const sideMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#c59662",
        roughness: 0.88,
        metalness: 0,
      }),
    [],
  );

  const materials = useMemo(
    () => [sideMaterial, sideMaterial, topMaterial, sideMaterial, sideMaterial, sideMaterial],
    [sideMaterial, topMaterial],
  );

  return (
    <group ref={groupRef}>
      <mesh material={materials} castShadow receiveShadow rotation={[0.02, 0, -0.01]}>
        <boxGeometry args={[2.45, 0.1, 1.9]} />
      </mesh>
    </group>
  );
};

interface LoadingFallbackProps {
  autoRotate: boolean;
}

const LoadingFallback: React.FC<LoadingFallbackProps> = ({ autoRotate }) => {
  const meshRef = React.useRef<THREE.Mesh>(null);

  useFrame((_, delta) => {
    if (autoRotate && meshRef.current) {
      meshRef.current.rotation.y += delta * 0.25;
    }
  });

  return (
    <mesh ref={meshRef}>
      <boxGeometry args={[2.45, 0.1, 1.9]} />
      <meshStandardMaterial color="#b98a55" wireframe />
    </mesh>
  );
};

const ChoppingBoard3DPreview: React.FC<ChoppingBoard3DPreviewProps> = ({
  layers,
  autoRotate = true,
  className = "",
}) => {
  const [colorTexture, setColorTexture] = useState<THREE.Texture | null>(null);
  const [normalTexture, setNormalTexture] = useState<THREE.Texture | null>(null);

  useEffect(() => {
    let cancelled = false;

    const buildTextures = async () => {
      const { colorDataUrl, normalDataUrl } = await createBoardTextures(layers);
      if (cancelled || !colorDataUrl || !normalDataUrl) return;

      const textureLoader = new THREE.TextureLoader();
      const color = textureLoader.load(colorDataUrl);
      const normal = textureLoader.load(normalDataUrl);

      color.colorSpace = THREE.SRGBColorSpace;
      color.wrapS = THREE.ClampToEdgeWrapping;
      color.wrapT = THREE.ClampToEdgeWrapping;
      normal.wrapS = THREE.ClampToEdgeWrapping;
      normal.wrapT = THREE.ClampToEdgeWrapping;

      if (!cancelled) {
        setColorTexture(color);
        setNormalTexture(normal);
      }
    };

    void buildTextures();

    return () => {
      cancelled = true;
    };
  }, [layers]);

  return (
    <div className={className}>
      <div className="w-full aspect-[5/4]">
        <Canvas
          camera={{ position: [0, 1.45, 3.9], fov: 40 }}
          dpr={[1, 2]}
          gl={{ antialias: true, alpha: true, preserveDrawingBuffer: true }}
          onCreated={({ gl }) => {
            gl.toneMappingExposure = 1.06;
            gl.setClearColor(0x000000, 0);
          }}
          shadows
        >
          <ambientLight intensity={1.08} />
          <hemisphereLight
            args={["#fffbee", "#e1cfb2", 0.44]}
          />
          <directionalLight
            position={[2.6, 3.6, 1.8]}
            intensity={0.36}
            castShadow
            shadow-mapSize-width={1024}
            shadow-mapSize-height={1024}
          />
          <directionalLight position={[-2.5, 1.8, -1.6]} intensity={0.24} />
          <ContactShadows
            position={[0, -0.2, 0]}
            opacity={0.42}
            scale={4.2}
            blur={1.9}
            far={2.4}
            resolution={512}
          />

          <Suspense fallback={<LoadingFallback autoRotate={autoRotate} />}>
            <BoardModel
              colorTexture={colorTexture}
              normalTexture={normalTexture}
              autoRotate={autoRotate}
            />
          </Suspense>

          <OrbitControls
            enablePan={false}
            enableZoom
            minDistance={2.4}
            maxDistance={5.6}
            minPolarAngle={0.2}
            maxPolarAngle={Math.PI - 0.2}
            target={[0, 0, 0]}
          />
        </Canvas>
      </div>
    </div>
  );
};

export default ChoppingBoard3DPreview;
