import React, { useRef, useEffect, useState, useMemo, Suspense } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, Environment } from "@react-three/drei";
import * as THREE from "three";

/**
 * Shirt Model Component
 * Renders a simplified 3D t-shirt with front design texture
 */
interface ShirtModelProps {
  textureUrl: string;
  shirtColor: string;
  autoRotate: boolean;
}

const ShirtModel: React.FC<ShirtModelProps> = ({
  textureUrl,
  shirtColor,
  autoRotate,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const frontMeshRef = useRef<THREE.Mesh>(null);
  const { invalidate } = useThree();

  // Shirt dimensions
  const bodyWidth = 1.3;
  const bodyHeight = 1.6;
  const bodyDepth = 0.4;
  const sleeveLength = 0.5;
  const sleeveWidth = 0.45;
  const collarRadius = 0.18;

  // Create curved front panel geometry for chest
  const frontGeometry = useMemo(() => {
    const geometry = new THREE.PlaneGeometry(bodyWidth, bodyHeight, 32, 32);
    const positions = geometry.attributes.position;
    
    // Add subtle curve to simulate chest shape
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i);
      const y = positions.getY(i);
      // Subtle outward curve in center
      const curve = Math.cos((x / bodyWidth) * Math.PI) * 0.08;
      const verticalCurve = Math.cos((y / bodyHeight) * Math.PI * 0.5) * 0.03;
      positions.setZ(i, curve + verticalCurve);
    }
    geometry.computeVertexNormals();
    return geometry;
  }, [bodyWidth, bodyHeight]);

  // Back panel (flat)
  const backGeometry = useMemo(
    () => new THREE.PlaneGeometry(bodyWidth, bodyHeight),
    [bodyWidth, bodyHeight]
  );

  // Side panels
  const sideGeometry = useMemo(
    () => new THREE.PlaneGeometry(bodyDepth, bodyHeight),
    [bodyDepth, bodyHeight]
  );

  // Sleeve geometry (short sleeves as simple boxes)
  const sleeveGeometry = useMemo(() => {
    return new THREE.BoxGeometry(sleeveLength, sleeveWidth, bodyDepth * 0.8);
  }, [sleeveLength, sleeveWidth, bodyDepth]);

  // Collar as torus segment
  const collarGeometry = useMemo(() => {
    return new THREE.TorusGeometry(collarRadius, 0.03, 8, 32, Math.PI);
  }, [collarRadius]);

  // Bottom hem
  const hemGeometry = useMemo(() => {
    return new THREE.BoxGeometry(bodyWidth + 0.02, 0.04, bodyDepth + 0.02);
  }, [bodyWidth, bodyDepth]);

  // Auto rotation
  useFrame((_, delta) => {
    if (autoRotate && groupRef.current) {
      groupRef.current.rotation.y += delta * 0.3;
    }
  });

  // Load texture
  const [texture, setTexture] = useState<THREE.Texture | null>(null);

  useEffect(() => {
    if (!textureUrl) {
      console.log("[Shirt3D] No texture URL");
      return;
    }

    console.log("[Shirt3D] Loading texture...");

    const img = new Image();
    img.crossOrigin = "anonymous";

    img.onload = () => {
      console.log("[Shirt3D] Image loaded:", img.width, "x", img.height);

      // Flip the image vertically using a canvas
      const flipCanvas = document.createElement("canvas");
      flipCanvas.width = img.width;
      flipCanvas.height = img.height;
      const ctx = flipCanvas.getContext("2d");
      if (ctx) {
        ctx.translate(0, img.height);
        ctx.scale(1, -1);
        ctx.drawImage(img, 0, 0);
      }

      const tex = new THREE.Texture(flipCanvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.flipY = false;
      tex.needsUpdate = true;

      setTexture(tex);
      invalidate();
    };

    img.onerror = (e) => console.error("[Shirt3D] Load error:", e);
    img.src = textureUrl;

    return () => {
      // Cleanup
    };
  }, [textureUrl, invalidate]);

  // Update front material when texture changes
  useEffect(() => {
    if (texture && frontMeshRef.current) {
      const mat = frontMeshRef.current.material as THREE.MeshStandardMaterial;
      mat.map = texture;
      mat.needsUpdate = true;
      invalidate();
      console.log("[Shirt3D] Material updated");
    }
  }, [texture, invalidate]);

  const fabricColor = new THREE.Color(shirtColor);

  return (
    <group ref={groupRef}>
      {/* Front panel with design */}
      <mesh
        ref={frontMeshRef}
        geometry={frontGeometry}
        position={[0, 0, bodyDepth / 2]}
      >
        <meshStandardMaterial
          color={texture ? 0xffffff : fabricColor}
          roughness={0.85}
          metalness={0}
          side={THREE.FrontSide}
        />
      </mesh>

      {/* Back panel */}
      <mesh
        geometry={backGeometry}
        position={[0, 0, -bodyDepth / 2]}
        rotation={[0, Math.PI, 0]}
      >
        <meshStandardMaterial color={fabricColor} roughness={0.85} metalness={0} />
      </mesh>

      {/* Left side panel */}
      <mesh
        geometry={sideGeometry}
        position={[-bodyWidth / 2, 0, 0]}
        rotation={[0, -Math.PI / 2, 0]}
      >
        <meshStandardMaterial color={fabricColor} roughness={0.85} metalness={0} />
      </mesh>

      {/* Right side panel */}
      <mesh
        geometry={sideGeometry}
        position={[bodyWidth / 2, 0, 0]}
        rotation={[0, Math.PI / 2, 0]}
      >
        <meshStandardMaterial color={fabricColor} roughness={0.85} metalness={0} />
      </mesh>

      {/* Left sleeve */}
      <mesh
        geometry={sleeveGeometry}
        position={[-bodyWidth / 2 - sleeveLength / 2 + 0.05, bodyHeight / 2 - sleeveWidth / 2 - 0.1, 0]}
        rotation={[0, 0, Math.PI * 0.08]}
      >
        <meshStandardMaterial color={fabricColor} roughness={0.85} metalness={0} />
      </mesh>

      {/* Right sleeve */}
      <mesh
        geometry={sleeveGeometry}
        position={[bodyWidth / 2 + sleeveLength / 2 - 0.05, bodyHeight / 2 - sleeveWidth / 2 - 0.1, 0]}
        rotation={[0, 0, -Math.PI * 0.08]}
      >
        <meshStandardMaterial color={fabricColor} roughness={0.85} metalness={0} />
      </mesh>

      {/* Collar */}
      <mesh
        geometry={collarGeometry}
        position={[0, bodyHeight / 2 - 0.05, bodyDepth / 2 - 0.02]}
        rotation={[Math.PI / 2, 0, 0]}
      >
        <meshStandardMaterial color={fabricColor} roughness={0.7} metalness={0} />
      </mesh>

      {/* Collar back part */}
      <mesh
        geometry={collarGeometry}
        position={[0, bodyHeight / 2 - 0.05, -bodyDepth / 2 + 0.02]}
        rotation={[-Math.PI / 2, 0, Math.PI]}
      >
        <meshStandardMaterial color={fabricColor} roughness={0.7} metalness={0} />
      </mesh>

      {/* Bottom hem */}
      <mesh
        geometry={hemGeometry}
        position={[0, -bodyHeight / 2, 0]}
      >
        <meshStandardMaterial color={fabricColor} roughness={0.8} metalness={0} />
      </mesh>

      {/* Inner darkness for depth */}
      <mesh position={[0, bodyHeight * 0.2, 0]}>
        <boxGeometry args={[bodyWidth * 0.95, bodyHeight * 0.6, bodyDepth * 0.85]} />
        <meshBasicMaterial color="#1a1a1a" side={THREE.BackSide} />
      </mesh>
    </group>
  );
};

/**
 * Loading fallback
 */
const LoadingFallback: React.FC = () => {
  const meshRef = useRef<THREE.Mesh>(null);

  useFrame((_, delta) => {
    if (meshRef.current) {
      meshRef.current.rotation.y += delta * 2;
    }
  });

  return (
    <mesh ref={meshRef}>
      <boxGeometry args={[1.3, 1.6, 0.4]} />
      <meshStandardMaterial color="#e5e5e5" wireframe />
    </mesh>
  );
};

interface Shirt3DPreviewProps {
  /** Base64 data URL of the design texture */
  designUrl: string;
  /** Shirt base color */
  shirtColor?: string;
  /** Enable auto-rotation */
  autoRotate?: boolean;
  /** Enable zoom controls */
  enableZoom?: boolean;
  /** Enable pan controls */
  enablePan?: boolean;
  /** Additional CSS classes */
  className?: string;
  /** Container height */
  height?: string | number;
}

/**
 * 3D Shirt Preview Component
 * Renders an interactive 3D t-shirt with the design texture applied to the front
 */
const Shirt3DPreview: React.FC<Shirt3DPreviewProps> = ({
  designUrl,
  shirtColor = "#ffffff",
  autoRotate = true,
  enableZoom = true,
  enablePan = false,
  className = "",
  height = 400,
}) => {
  return (
    <div
      className={`relative w-full ${className}`}
      style={{ height: typeof height === "number" ? `${height}px` : height }}
    >
      <Canvas
        camera={{ position: [0, 0.2, 3.2], fov: 40 }}
        gl={{ antialias: true, alpha: true }}
        dpr={[1, 2]}
      >
        <Suspense fallback={<LoadingFallback />}>
          {/* Lighting */}
          <ambientLight intensity={0.7} />
          <directionalLight position={[5, 5, 5]} intensity={0.8} castShadow />
          <directionalLight position={[-3, 3, -3]} intensity={0.4} />
          <pointLight position={[0, 2, 2]} intensity={0.3} />

          {/* Environment for realistic lighting */}
          <Environment preset="studio" />

          {/* Shirt Model */}
          <ShirtModel
            textureUrl={designUrl}
            shirtColor={shirtColor}
            autoRotate={autoRotate}
          />

          {/* Controls */}
          <OrbitControls
            enableZoom={enableZoom}
            enablePan={enablePan}
            minDistance={2}
            maxDistance={5}
            minPolarAngle={Math.PI / 6}
            maxPolarAngle={Math.PI / 1.5}
            autoRotate={false}
          />
        </Suspense>
      </Canvas>

      {/* Interaction hint */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 text-xs text-muted-foreground bg-background/80 px-3 py-1.5 rounded-full backdrop-blur-sm">
        Drag to rotate • Scroll to zoom
      </div>
    </div>
  );
};

export default Shirt3DPreview;
