import React, { useRef, useState, useEffect, useMemo, Suspense } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, Environment } from "@react-three/drei";
import * as THREE from "three";

interface MugModelProps {
  textureUrl: string;
  mugColor?: string;
  autoRotate?: boolean;
}

/**
 * Procedural Mug Model with proper UV mapping for texture wrapping
 */
const MugModel: React.FC<MugModelProps> = ({
  textureUrl,
  mugColor = "#ffffff",
  autoRotate = true,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const meshRef = useRef<THREE.Mesh>(null);
  const { invalidate } = useThree();

  // Simple cylinder geometry - Three.js default UVs work fine
  const mugGeometry = useMemo(() => {
    return new THREE.CylinderGeometry(1, 0.9, 1.4, 64, 1, true);
  }, []);

  const bottomGeometry = useMemo(() => new THREE.CircleGeometry(0.9, 64), []);
  const rimGeometry = useMemo(() => new THREE.TorusGeometry(1.02, 0.04, 16, 64), []);

  const handleGeometry = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(1, 0.4, 0),
      new THREE.Vector3(1.4, 0.3, 0),
      new THREE.Vector3(1.5, 0, 0),
      new THREE.Vector3(1.4, -0.3, 0),
      new THREE.Vector3(1, -0.4, 0),
    ]);
    return new THREE.TubeGeometry(curve, 32, 0.08, 16, false);
  }, []);

  // Auto rotation animation
  useFrame((_, delta) => {
    if (autoRotate && groupRef.current) {
      groupRef.current.rotation.y += delta * 0.3;
    }
  });

  // Load texture using Image element (more reliable with base64)
  const [texture, setTexture] = useState<THREE.Texture | null>(null);

  useEffect(() => {
    if (!textureUrl) {
      console.log("[Mug3D] No texture URL");
      return;
    }

    console.log("[Mug3D] Loading texture...");

    const img = new Image();
    img.crossOrigin = "anonymous";
    
    img.onload = () => {
      console.log("[Mug3D] Image loaded:", img.width, "x", img.height);
      
      // Flip the image vertically using a canvas
      const flipCanvas = document.createElement('canvas');
      flipCanvas.width = img.width;
      flipCanvas.height = img.height;
      const ctx = flipCanvas.getContext('2d');
      if (ctx) {
        ctx.translate(0, img.height);
        ctx.scale(1, -1);
        ctx.drawImage(img, 0, 0);
      }
      
      const tex = new THREE.Texture(flipCanvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.flipY = false;
      tex.needsUpdate = true;
      
      setTexture(tex);
      invalidate(); // Force re-render
    };
    
    img.onerror = (e) => console.error("[Mug3D] Load error:", e);
    img.src = textureUrl;

    return () => {
      // Cleanup
    };
  }, [textureUrl, invalidate]);

  // Update material when texture changes
  useEffect(() => {
    if (meshRef.current && texture) {
      const mat = meshRef.current.material as THREE.MeshStandardMaterial;
      mat.map = texture;
      mat.needsUpdate = true;
      invalidate();
      console.log("[Mug3D] Material updated");
    }
  }, [texture, invalidate]);

  return (
    <group ref={groupRef}>
      {/* Mug body with design texture */}
      <mesh ref={meshRef} geometry={mugGeometry}>
        <meshStandardMaterial
          map={texture}
          color={0xffffff}
          roughness={0.3}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Inside of mug */}
      <mesh geometry={mugGeometry} scale={[0.94, 0.97, 0.94]}>
        <meshStandardMaterial color="#e0e0e0" roughness={0.5} side={THREE.BackSide} />
      </mesh>

      {/* Bottom */}
      <mesh geometry={bottomGeometry} position={[0, -0.7, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <meshStandardMaterial color={mugColor} roughness={0.5} />
      </mesh>

      {/* Rim */}
      <mesh geometry={rimGeometry} position={[0, 0.7, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <meshStandardMaterial color={mugColor} roughness={0.2} />
      </mesh>

      {/* Handle */}
      <mesh geometry={handleGeometry}>
        <meshStandardMaterial color={mugColor} roughness={0.3} />
      </mesh>
    </group>
  );
};

/**
 * Loading fallback component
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
      <cylinderGeometry args={[1, 0.9, 1.4, 32, 1, true]} />
      <meshStandardMaterial color="#e5e5e5" wireframe />
    </mesh>
  );
};

interface Mug3DPreviewProps {
  /** Base64 data URL of the design texture */
  designUrl: string;
  /** Mug base color (for handle and rim) */
  mugColor?: string;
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
 * 3D Mug Preview Component
 * Renders an interactive 3D mug with the user's design wrapped around it
 */
const Mug3DPreview: React.FC<Mug3DPreviewProps> = ({
  designUrl,
  mugColor = "#ffffff",
  autoRotate = true,
  enableZoom = true,
  enablePan = false,
  className = "",
  height = "100%",
}) => {
  // Create a fallback texture if no design provided
  const fallbackTexture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, 512, 256);
      ctx.strokeStyle = "#e5e5e5";
      ctx.lineWidth = 1;
      for (let i = 0; i <= 4; i++) {
        ctx.beginPath();
        ctx.moveTo((i * 512) / 4, 0);
        ctx.lineTo((i * 512) / 4, 256);
        ctx.stroke();
      }
      ctx.fillStyle = "#9ca3af";
      ctx.font = "20px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("BACK", 64, 128);
      ctx.fillText("LEFT", 192, 128);
      ctx.fillText("FRONT", 320, 128);
      ctx.fillText("RIGHT", 448, 128);
    }
    return canvas.toDataURL();
  }, []);

  const textureUrl = designUrl || fallbackTexture;

  return (
    <div className={`relative ${className}`} style={{ height }}>
      <Canvas
        gl={{
          antialias: true,
          alpha: true,
          preserveDrawingBuffer: true,
        }}
        dpr={[1, 2]}
        camera={{ position: [0, 0.5, 3.5], fov: 45 }}
      >
        {/* Lighting */}
        <ambientLight intensity={0.6} />
        <directionalLight position={[5, 5, 5]} intensity={0.8} castShadow />
        <directionalLight position={[-5, 5, -5]} intensity={0.4} />
        <pointLight position={[0, 2, 0]} intensity={0.3} />

        {/* Environment for reflections */}
        <Environment preset="studio" />

        {/* 3D Mug Model */}
        <Suspense fallback={<LoadingFallback />}>
          <MugModel
            textureUrl={textureUrl}
            mugColor={mugColor}
            autoRotate={autoRotate}
          />
        </Suspense>

        {/* Camera controls */}
        <OrbitControls
          enableZoom={enableZoom}
          enablePan={enablePan}
          minDistance={2}
          maxDistance={6}
          minPolarAngle={Math.PI / 4}
          maxPolarAngle={Math.PI / 1.5}
          target={[0, 0, 0]}
        />
      </Canvas>

      {/* Drag hint overlay */}
      <div className="absolute bottom-2 left-1/2 -translate-x-1/2 text-xs text-muted-foreground bg-background/80 px-2 py-1 rounded pointer-events-none">
        Drag to rotate • Scroll to zoom
      </div>
    </div>
  );
};

export default Mug3DPreview;
