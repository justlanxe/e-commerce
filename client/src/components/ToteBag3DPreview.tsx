import React, { useRef, useEffect, useState, useMemo, Suspense } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, Environment } from "@react-three/drei";
import * as THREE from "three";

/**
 * Tote Bag Model Component
 * Renders a 3D tote bag with front/back texture panels and handles
 */
interface ToteBagModelProps {
  textureUrl: string;
  bagColor: string;
  autoRotate: boolean;
}

const ToteBagModel: React.FC<ToteBagModelProps> = ({
  textureUrl,
  bagColor,
  autoRotate,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const frontMeshRef = useRef<THREE.Mesh>(null);
  const backMeshRef = useRef<THREE.Mesh>(null);
  const { invalidate } = useThree();

  // Tote bag dimensions (proportional to real tote)
  const bagWidth = 1.4;
  const bagHeight = 1.6;
  const bagDepth = 0.35;
  const handleHeight = 0.5;

  // Geometries
  const frontGeometry = useMemo(
    () => new THREE.PlaneGeometry(bagWidth, bagHeight),
    [bagWidth, bagHeight]
  );
  const backGeometry = useMemo(
    () => new THREE.PlaneGeometry(bagWidth, bagHeight),
    [bagWidth, bagHeight]
  );
  const sideGeometry = useMemo(
    () => new THREE.PlaneGeometry(bagDepth, bagHeight),
    [bagDepth, bagHeight]
  );
  const bottomGeometry = useMemo(
    () => new THREE.PlaneGeometry(bagWidth, bagDepth),
    [bagWidth, bagDepth]
  );

  // Handle geometry using tube with curve
  const leftHandleGeometry = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-bagWidth * 0.35, bagHeight / 2, bagDepth / 2),
      new THREE.Vector3(-bagWidth * 0.35, bagHeight / 2 + handleHeight * 0.3, bagDepth / 2),
      new THREE.Vector3(-bagWidth * 0.25, bagHeight / 2 + handleHeight, 0),
      new THREE.Vector3(-bagWidth * 0.15, bagHeight / 2 + handleHeight * 0.3, -bagDepth / 2),
      new THREE.Vector3(-bagWidth * 0.15, bagHeight / 2, -bagDepth / 2),
    ]);
    return new THREE.TubeGeometry(curve, 32, 0.03, 8, false);
  }, [bagWidth, bagHeight, bagDepth, handleHeight]);

  const rightHandleGeometry = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(bagWidth * 0.35, bagHeight / 2, bagDepth / 2),
      new THREE.Vector3(bagWidth * 0.35, bagHeight / 2 + handleHeight * 0.3, bagDepth / 2),
      new THREE.Vector3(bagWidth * 0.25, bagHeight / 2 + handleHeight, 0),
      new THREE.Vector3(bagWidth * 0.15, bagHeight / 2 + handleHeight * 0.3, -bagDepth / 2),
      new THREE.Vector3(bagWidth * 0.15, bagHeight / 2, -bagDepth / 2),
    ]);
    return new THREE.TubeGeometry(curve, 32, 0.03, 8, false);
  }, [bagWidth, bagHeight, bagDepth, handleHeight]);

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
      console.log("[ToteBag3D] No texture URL");
      return;
    }

    console.log("[ToteBag3D] Loading texture...");

    const img = new Image();
    img.crossOrigin = "anonymous";

    img.onload = () => {
      console.log("[ToteBag3D] Image loaded:", img.width, "x", img.height);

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

    img.onerror = (e) => console.error("[ToteBag3D] Load error:", e);
    img.src = textureUrl;

    return () => {
      // Cleanup
    };
  }, [textureUrl, invalidate]);

  // Update materials when texture changes
  useEffect(() => {
    if (texture) {
      if (frontMeshRef.current) {
        const mat = frontMeshRef.current.material as THREE.MeshStandardMaterial;
        mat.map = texture;
        mat.needsUpdate = true;
      }
      if (backMeshRef.current) {
        const mat = backMeshRef.current.material as THREE.MeshStandardMaterial;
        mat.map = texture;
        mat.needsUpdate = true;
      }
      invalidate();
      console.log("[ToteBag3D] Materials updated");
    }
  }, [texture, invalidate]);

  const fabricColor = new THREE.Color(bagColor);

  return (
    <group ref={groupRef}>
      {/* Front panel with design */}
      <mesh
        ref={frontMeshRef}
        geometry={frontGeometry}
        position={[0, 0, bagDepth / 2]}
      >
        <meshStandardMaterial
          color={texture ? 0xffffff : fabricColor}
          roughness={0.75}
          metalness={0}
          side={THREE.FrontSide}
        />
      </mesh>

      {/* Back panel with design (mirrored) */}
      <mesh
        ref={backMeshRef}
        geometry={backGeometry}
        position={[0, 0, -bagDepth / 2]}
        rotation={[0, Math.PI, 0]}
      >
        <meshStandardMaterial
          color={texture ? 0xffffff : fabricColor}
          roughness={0.75}
          metalness={0}
          side={THREE.FrontSide}
        />
      </mesh>

      {/* Left side panel */}
      <mesh
        geometry={sideGeometry}
        position={[-bagWidth / 2, 0, 0]}
        rotation={[0, -Math.PI / 2, 0]}
      >
        <meshStandardMaterial color={fabricColor} roughness={0.75} metalness={0} />
      </mesh>

      {/* Right side panel */}
      <mesh
        geometry={sideGeometry}
        position={[bagWidth / 2, 0, 0]}
        rotation={[0, Math.PI / 2, 0]}
      >
        <meshStandardMaterial color={fabricColor} roughness={0.75} metalness={0} />
      </mesh>

      {/* Bottom panel */}
      <mesh
        geometry={bottomGeometry}
        position={[0, -bagHeight / 2, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <meshStandardMaterial color={fabricColor} roughness={0.8} metalness={0} />
      </mesh>

      {/* Left handle */}
      <mesh geometry={leftHandleGeometry}>
        <meshStandardMaterial color={fabricColor} roughness={0.7} metalness={0} />
      </mesh>

      {/* Right handle */}
      <mesh geometry={rightHandleGeometry}>
        <meshStandardMaterial color={fabricColor} roughness={0.7} metalness={0} />
      </mesh>

      {/* Inner darkness for depth illusion */}
      <mesh position={[0, bagHeight * 0.3, 0]}>
        <boxGeometry args={[bagWidth * 0.95, bagHeight * 0.4, bagDepth * 0.9]} />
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
      <boxGeometry args={[1.4, 1.6, 0.35]} />
      <meshStandardMaterial color="#e5e5e5" wireframe />
    </mesh>
  );
};

interface ToteBag3DPreviewProps {
  /** Base64 data URL of the design texture */
  designUrl: string;
  /** Bag base color */
  bagColor?: string;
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
 * 3D Tote Bag Preview Component
 * Renders an interactive 3D tote bag with the design texture applied
 */
const ToteBag3DPreview: React.FC<ToteBag3DPreviewProps> = ({
  designUrl,
  bagColor = "#f5f5f0", // Natural canvas color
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
        camera={{ position: [0, 0.2, 3.5], fov: 35 }}
        gl={{ antialias: true, alpha: true }}
        dpr={[1, 2]}
      >
        <Suspense fallback={<LoadingFallback />}>
          {/* Lighting setup */}
          <ambientLight intensity={0.7} />
          <directionalLight position={[5, 5, 5]} intensity={0.8} castShadow />
          <directionalLight position={[-3, 3, -3]} intensity={0.4} />
          <pointLight position={[0, 2, 2]} intensity={0.3} />

          {/* Environment for realistic reflections */}
          <Environment preset="studio" />

          {/* Tote Bag Model */}
          <ToteBagModel
            textureUrl={designUrl}
            bagColor={bagColor}
            autoRotate={autoRotate}
          />

          {/* Controls */}
          <OrbitControls
            enableZoom={enableZoom}
            enablePan={enablePan}
            minDistance={2}
            maxDistance={6}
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

export default ToteBag3DPreview;
