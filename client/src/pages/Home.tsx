import React, { useEffect, useMemo, useRef, useState } from "react";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { usePageTitle } from "../hooks/usePageTitle";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ChevronLeft, ChevronRight, Flame, Heart, Palette } from "lucide-react";
import { useCart } from "../context/CartContext";
import { useToast } from "../context/ToastContext";
import { useWishlist } from "../context/WishlistContext";
import { useProducts, useCustomizableProducts } from "../hooks/useProducts";
import { useCategories } from "../hooks/useCategories";
import { useStorefrontSettings } from "../hooks/useStorefront";
import { useTestimonials, useReviewsAll } from "../hooks/useReviews";
import type { Category, Product, SampleDesign } from "../services/api";
import TestimonialLoop from "../components/TestimonialLoop";
import { mockBrands } from "../data/mockBrands";
import FlowingMenu from "../components/FlowingMenu";
import { AVATAR_IMAGES } from "../config/images";
import {
  getCategoryImage,
  groupStorefrontCategoriesByCollection,
  sortStorefrontCategories,
  STOREFRONT_COLLECTIONS,
} from "../lib/categoryDisplay";
import ScrollToTopButton from "./ScrollToTopButton";
import QuickAddSheet from "../components/QuickAddSheet";
import santaHatImage from "../assets/santa hat.png";

const CATEGORY_SLIDE_DURATION_MS = 420;
const TRENDING_SWAP_OUT_MS = 240;
const TRENDING_SWAP_IN_MS = 280;

const formatCompactMetric = (value: number) => {
  const safeValue = Math.max(0, Math.floor(value));
  if (safeValue === 0) return "0";

  const compact = new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(safeValue);

  return compact.endsWith("+") ? compact : `${compact}+`;
};

type CategoryCarouselCard = {
  id: "far-left" | "left" | "center" | "right" | "far-right";
  categoryIndex: number;
  position: -3 | -2 | -1 | 0 | 1 | 2 | 3;
};

type DashboardFilterMode = "popular" | "new-arrivals";

function buildCategoryCarouselCards(
  activeIndex: number,
  categoryCount: number,
): CategoryCarouselCard[] {
  if (categoryCount <= 0) {
    return [];
  }

  if (categoryCount === 1) {
    return [{ id: "center", categoryIndex: 0, position: 0 }];
  }

  return [
    {
      id: "far-left",
      categoryIndex: (activeIndex - 2 + categoryCount) % categoryCount,
      position: -2,
    },
    {
      id: "left",
      categoryIndex: (activeIndex - 1 + categoryCount) % categoryCount,
      position: -1,
    },
    {
      id: "center",
      categoryIndex: activeIndex,
      position: 0,
    },
    {
      id: "right",
      categoryIndex: (activeIndex + 1) % categoryCount,
      position: 1,
    },
    {
      id: "far-right",
      categoryIndex: (activeIndex + 2) % categoryCount,
      position: 2,
    },
  ];
}

const CategoryWatermark: React.FC<{ name: string }> = ({ name }) => {
  const textRef = useRef<SVGTextElement>(null);
  const [viewBoxWidth, setViewBoxWidth] = useState(1000);

  useEffect(() => {
    if (textRef.current) {
      const bbox = textRef.current.getBBox();
      setViewBoxWidth(Math.ceil(bbox.width) + 40);
    }
  }, [name]);

  return (
    <svg
      className="w-full max-h-[6rem] sm:max-h-[8rem] md:max-h-[10rem] mb-2 animate-[fadeInUp_0.5s_ease-out]"
      viewBox={`0 0 ${viewBoxWidth} 120`}
      preserveAspectRatio="xMidYMax meet"
    >
      <text
        ref={textRef}
        x={viewBoxWidth / 2}
        y="100"
        textAnchor="middle"
        className="fill-foreground/[0.05] uppercase"
        style={{
          fontSize: '110px',
          fontWeight: 900,
          letterSpacing: '-0.02em',
          fontFamily: 'inherit',
        }}
      >
        {name}
      </text>
    </svg>
  );
};

const PineTree: React.FC<{ cx: number; scale?: number }> = ({ cx, scale = 1 }) => {
  const baseY = 70;
  const H = 66 * scale;

  const tier = (
    key: string,
    topFrac: number,
    botFrac: number,
    halfWidth: number,
    dark: string,
    mid: string
  ) => {
    const baseYt = baseY - botFrac * H;
    const apexY = baseY - topFrac * H;
    const hw = halfWidth;
    const bump = hw * 0.2;
    const path = `M${cx - hw},${baseYt} Q${cx - hw * 0.75},${baseYt - bump} ${cx - hw * 0.5},${baseYt} Q${cx - hw * 0.25},${baseYt - bump} ${cx},${baseYt} Q${cx + hw * 0.25},${baseYt - bump} ${cx + hw * 0.5},${baseYt} Q${cx + hw * 0.75},${baseYt - bump} ${cx + hw},${baseYt} L${cx},${apexY} Z`;

    return (
      <g key={key}>
        <path d={path} fill={dark} stroke="#0d3d0d" strokeWidth={1.1 * scale} strokeLinejoin="round" />
        <path
          d={`M${cx},${apexY} L${cx + hw * 0.5},${baseYt} L${cx},${baseYt - bump} Z`}
          fill={mid}
          opacity={0.55}
        />
        <ellipse cx={cx - hw * 0.5} cy={baseYt - bump * 0.85} rx={bump * 0.85} ry={bump * 0.45} fill="#ffffff" opacity={0.85} />
        <ellipse cx={cx} cy={baseYt - bump * 0.85} rx={bump * 0.85} ry={bump * 0.45} fill="#ffffff" opacity={0.85} />
        <ellipse cx={cx + hw * 0.5} cy={baseYt - bump * 0.85} rx={bump * 0.85} ry={bump * 0.45} fill="#ffffff" opacity={0.85} />
      </g>
    );
  };

  return (
    <g>
      {/* Soft shadow cast on the snow */}
      <ellipse
        cx={cx}
        cy={baseY + 2 * scale}
        rx={20 * scale}
        ry={4 * scale}
        fill="#1a2e1a"
        opacity={0.25}
        filter="url(#treeShadow)"
      />

      {tier("t1", 0.58, 0, 18 * scale, "#1a5c1a", "#2d7a2d")}
      {tier("t2", 0.82, 0.42, 12 * scale, "#1f6b1f", "#338a33")}
      {tier("t3", 1, 0.68, 7.5 * scale, "#237723", "#3a9a3a")}

      {/* Trunk peeking out beneath the branches */}
      <rect
        x={cx - 3.5 * scale}
        y={baseY - 3 * scale}
        width={7 * scale}
        height={12 * scale}
        rx={1}
        fill="#5a3a22"
        stroke="#3d2716"
        strokeWidth={0.8}
      />
      <rect
        x={cx - 3.5 * scale}
        y={baseY - 3 * scale}
        width={2.5 * scale}
        height={12 * scale}
        fill="#7a5233"
        opacity={0.6}
      />
    </g>
  );
};

const Gift: React.FC<{ cx: number; scale?: number; color?: string; ribbon?: string }> = ({
  cx,
  scale = 1,
  color = "#c0392b",
  ribbon = "#f4d03f",
}) => {
  const baseY = 74;
  const w = 16 * scale;
  const h = 13 * scale;

  return (
    <g>
      <ellipse cx={cx} cy={baseY + 1.5} rx={w * 0.7} ry={3.5} fill="#1a2e1a" opacity={0.25} filter="url(#treeShadow)" />
      <rect x={cx - w / 2} y={baseY - h} width={w} height={h} rx={1.5} fill={color} stroke="#00000040" strokeWidth={0.8} />
      <rect x={cx - w / 2} y={baseY - h} width={w} height={h * 0.3} fill="#000000" opacity={0.12} />
      <rect x={cx - 2 * scale} y={baseY - h} width={4 * scale} height={h} fill={ribbon} />
      <rect x={cx - w / 2} y={baseY - h * 0.58} width={w} height={3.2 * scale} fill={ribbon} />
      <path
        d={`M${cx - 2 * scale},${baseY - h} Q${cx - 9 * scale},${baseY - h - 7 * scale} ${cx - 3 * scale},${baseY - h + 0.8 * scale} Z`}
        fill={ribbon}
        stroke="#8a6d1f"
        strokeWidth={0.6}
      />
      <path
        d={`M${cx + 2 * scale},${baseY - h} Q${cx + 9 * scale},${baseY - h - 7 * scale} ${cx + 3 * scale},${baseY - h + 0.8 * scale} Z`}
        fill={ribbon}
        stroke="#8a6d1f"
        strokeWidth={0.6}
      />
    </g>
  );
};

const SantaHatAccent: React.FC<{ className: string }> = ({ className }) => (
  <img
    src={santaHatImage}
    alt=""
    draggable={false}
    className={`absolute object-contain rotate-[-8deg] pointer-events-none select-none z-10 ${className}`}
  />
);

const ChristmasDecorations: React.FC = () => {
  // Memoize snowflake data to prevent restarting on carousel navigation
  const snowflakes = useMemo(() => 
    [...Array(50)].map((_, i) => ({
      id: i,
      left: Math.random() * 100,
      duration: 5 + Math.random() * 5,
      delay: Math.random() * 5,
      size: 8 + Math.random() * 12,
    })), []);

  return (
    <>
      <style>{`
        @keyframes snowfall {
          0% {
            transform: translateY(-10vh) rotate(0deg);
            opacity: 0.8;
          }
          100% {
            transform: translateY(110vh) rotate(360deg);
            opacity: 0.8;
          }
        }
      `}</style>
      
      {/* Smoothly raining snowflakes */}
      <div className="fixed inset-0 pointer-events-none z-30 overflow-hidden hidden lg:block">
        {snowflakes.map((snowflake) => (
          <div
            key={snowflake.id}
            className="absolute text-white opacity-80"
            style={{
              left: `${snowflake.left}%`,
              animation: `snowfall ${snowflake.duration}s linear infinite`,
              animationDelay: `${snowflake.delay}s`,
              fontSize: `${snowflake.size}px`,
            }}
          >
            ❄
          </div>
        ))}
      </div>

      {/* Bottom border - pine tree tops with snow */}
      <div className="fixed bottom-0 left-0 right-0 h-28 md:h-40 z-40 pointer-events-none hidden lg:block">
        <svg className="w-full h-full" viewBox="0 0 1920 160" preserveAspectRatio="none">
          <defs>
            <linearGradient id="snowBottomGradient" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" style={{stopColor:'#ffffff',stopOpacity:1}} />
              <stop offset="100%" style={{stopColor:'#e8f4f8',stopOpacity:0.8}} />
            </linearGradient>
            <linearGradient id="boxGradient1" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" style={{stopColor:'#ffffff',stopOpacity:0.4}} />
              <stop offset="100%" style={{stopColor:'#000000',stopOpacity:0.1}} />
            </linearGradient>
            <linearGradient id="boxGradient2" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" style={{stopColor:'#ffffff',stopOpacity:0.4}} />
              <stop offset="100%" style={{stopColor:'#000000',stopOpacity:0.1}} />
            </linearGradient>
            <linearGradient id="boxGradient3" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" style={{stopColor:'#ffffff',stopOpacity:0.4}} />
              <stop offset="100%" style={{stopColor:'#000000',stopOpacity:0.1}} />
            </linearGradient>
            <linearGradient id="hatGradient" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" style={{stopColor:'#ffffff',stopOpacity:0.3}} />
              <stop offset="100%" style={{stopColor:'#000000',stopOpacity:0.2}} />
            </linearGradient>
            <filter id="treeShadow" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="2" />
            </filter>
          </defs>
          
          {/* Snowdrifts at base with subtle outline for visibility */}
          <path d="M0,95 Q240,77 480,95 T960,95 T1440,95 T1920,95 L1920,160 L0,160 Z" fill="url(#snowBottomGradient)" />
          <path d="M0,95 Q240,77 480,95 T960,95 T1440,95 T1920,95 L1920,160 L0,160 Z" fill="none" stroke="#b0c4de" strokeWidth="1.5" opacity="0.3" />

          {/* Pine tree tops - bigger on left and right */}
          <g transform="translate(0, 25)">
            {/* Left side - bigger trees */}
            <PineTree cx={100} scale={1.3} />
            <Gift cx={122} scale={0.95} color="#c0392b" ribbon="#f4d03f" />
            <PineTree cx={240} scale={1.2} />

            {/* Middle - smaller trees */}
            <PineTree cx={425} scale={0.9} />
            <Gift cx={445} scale={0.75} color="#2e6da4" ribbon="#ffffff" />
            <PineTree cx={575} scale={0.85} />
            <PineTree cx={720} scale={0.9} />
            <PineTree cx={875} scale={0.85} />
            <Gift cx={855} scale={0.7} color="#7a1fa2" ribbon="#f4d03f" />
            <PineTree cx={1020} scale={0.9} />
            <PineTree cx={1175} scale={0.85} />
            <PineTree cx={1320} scale={0.9} />
            <Gift cx={1340} scale={0.75} color="#1a5c1a" ribbon="#e74c3c" />
            <PineTree cx={1475} scale={0.85} />

            {/* Right side - bigger trees */}
            <PineTree cx={1640} scale={1.2} />
            <PineTree cx={1800} scale={1.3} />

            {/* Small snowman on right - in front of trees */}
            <g filter="url(#dropShadow)">
              {/* Snow accumulation around base */}
              <ellipse cx="1700" cy="108" rx="28" ry="8" fill="#ffffff" opacity="0.8" />
              <ellipse cx="1700" cy="106" rx="24" ry="6" fill="#e8f4f8" opacity="0.6" />
              
              {/* Body - bottom with snow texture */}
              <ellipse cx="1700" cy="95" rx="22" ry="18" fill="#ffffff" />
              <ellipse cx="1700" cy="92" rx="19" ry="15" fill="#f0f8ff" />
              {/* Snow texture dots */}
              <circle cx="1690" cy="90" r="1.5" fill="#e6f2ff" />
              <circle cx="1710" cy="88" r="1" fill="#e6f2ff" />
              <circle cx="1695" cy="98" r="1.2" fill="#e6f2ff" />
              <circle cx="1705" cy="96" r="1" fill="#e6f2ff" />
              
              {/* Body - middle with snow texture */}
              <ellipse cx="1700" cy="72" rx="16" ry="13" fill="#ffffff" />
              <ellipse cx="1700" cy="70" rx="13" ry="10" fill="#f0f8ff" />
              {/* Snow texture dots */}
              <circle cx="1693" cy="68" r="1" fill="#e6f2ff" />
              <circle cx="1707" cy="67" r="0.8" fill="#e6f2ff" />
              <circle cx="1700" cy="75" r="1" fill="#e6f2ff" />
              
              {/* Head with snow texture */}
              <ellipse cx="1700" cy="52" rx="13" ry="11" fill="#ffffff" />
              <ellipse cx="1700" cy="50" rx="10" ry="8" fill="#f0f8ff" />
              {/* Snow texture dots */}
              <circle cx="1694" cy="48" r="0.8" fill="#e6f2ff" />
              <circle cx="1706" cy="47" r="0.6" fill="#e6f2ff" />
              <circle cx="1700" cy="55" r="0.7" fill="#e6f2ff" />
              
              {/* Eyes - detailed */}
              <circle cx="1696" cy="48" r="2.2" fill="#2c3e50" />
              <circle cx="1704" cy="48" r="2.2" fill="#2c3e50" />
              <circle cx="1697" cy="47" r="0.9" fill="#ffffff" />
              <circle cx="1705" cy="47" r="0.9" fill="#ffffff" />
              <circle cx="1696" cy="49" r="0.4" fill="#000000" />
              <circle cx="1704" cy="49" r="0.4" fill="#000000" />
              
              {/* Carrot nose - 3D */}
              <polygon points="1700,50 1708,52 1700,55" fill="#e67e22" />
              <polygon points="1700,50 1704,51 1700,53" fill="#f39c12" />
              <ellipse cx="1704" cy="52" rx="0.8" ry="0.4" fill="#d35400" />
              
              {/* Smile - detailed */}
              <path d="M1696,56 Q1700,60 1704,56" stroke="#2c3e50" strokeWidth="1.5" fill="none" stroke-linecap="round" />
              <circle cx="1697" cy="58" r="0.5" fill="#2c3e50" />
              <circle cx="1703" cy="58" r="0.5" fill="#2c3e50" />
              
              {/* Rosy cheeks */}
              <ellipse cx="1692" cy="53" rx="2" ry="1.2" fill="#ffb6c1" opacity="0.6" />
              <ellipse cx="1708" cy="53" rx="2" ry="1.2" fill="#ffb6c1" opacity="0.6" />
              
              {/* Buttons on body - 3D */}
              <circle cx="1700" cy="62" r="1.8" fill="#2c3e50" />
              <circle cx="1700" cy="62" r="1.2" fill="#34495e" />
              <circle cx="1700" cy="70" r="1.8" fill="#2c3e50" />
              <circle cx="1700" cy="70" r="1.2" fill="#34495e" />
              <circle cx="1700" cy="78" r="1.8" fill="#2c3e50" />
              <circle cx="1700" cy="78" r="1.2" fill="#34495e" />
              
              {/* Scarf - detailed with pattern */}
              <path d="M1690,58 Q1700,55 1710,58" stroke="#e74c3c" strokeWidth="4" fill="none" />
              <path d="M1690,58 Q1700,55 1710,58" stroke="#c0392b" strokeWidth="2" fill="none" stroke-dasharray="3,2" />
              <path d="M1710,58 L1715,75 L1706,72 L1710,58" fill="#e74c3c" />
              <path d="M1710,58 L1715,75 L1706,72 L1710,58" fill="#c0392b" opacity="0.5" />
              <path d="M1690,58 L1685,75 L1694,72 L1690,58" fill="#e74c3c" />
              <path d="M1690,58 L1685,75 L1694,72 L1690,58" fill="#c0392b" opacity="0.5" />
              {/* Scarf fringe */}
              <path d="M1685,75 L1683,80" stroke="#e74c3c" strokeWidth="2" stroke-linecap="round" />
              <path d="M1687,76 L1685,81" stroke="#e74c3c" strokeWidth="2" stroke-linecap="round" />
              <path d="M1689,77 L1687,82" stroke="#e74c3c" strokeWidth="2" stroke-linecap="round" />
              <path d="M1711,75 L1713,80" stroke="#e74c3c" strokeWidth="2" stroke-linecap="round" />
              <path d="M1713,76 L1715,81" stroke="#e74c3c" strokeWidth="2" stroke-linecap="round" />
              <path d="M1715,77 L1717,82" stroke="#e74c3c" strokeWidth="2" stroke-linecap="round" />
              
              {/* Hat - detailed top hat */}
              <rect x="1692" y="38" width="16" height="3" fill="#2c3e50" />
              <rect x="1692" y="38" width="16" height="3" fill="#34495e" opacity="0.5" />
              <rect x="1695" y="24" width="10" height="14" fill="#2c3e50" />
              <rect x="1695" y="24" width="10" height="14" fill="url(#hatGradient)" opacity="0.3" />
              <rect x="1694" y="21" width="12" height="4" fill="#34495e" />
              <rect x="1694" y="21" width="12" height="4" fill="#2c3e50" opacity="0.3" />
              {/* Hat band */}
              <rect x="1695" y="32" width="10" height="2" fill="#e74c3c" />
              
              {/* Arms - detailed stick arms with fingers */}
              <path d="M1692,68 L1675,60" stroke="#8b4513" strokeWidth="3" stroke-linecap="round" />
              <path d="M1708,68 L1725,60" stroke="#8b4513" strokeWidth="3" stroke-linecap="round" />
              {/* Left fingers */}
              <path d="M1675,60 L1670,55" stroke="#8b4513" strokeWidth="2" stroke-linecap="round" />
              <path d="M1675,60 L1673,56" stroke="#8b4513" strokeWidth="2" stroke-linecap="round" />
              <path d="M1675,60 L1676,57" stroke="#8b4513" strokeWidth="2" stroke-linecap="round" />
              {/* Right fingers */}
              <path d="M1725,60 L1730,55" stroke="#8b4513" strokeWidth="2" stroke-linecap="round" />
              <path d="M1725,60 L1727,56" stroke="#8b4513" strokeWidth="2" stroke-linecap="round" />
              <path d="M1725,60 L1724,57" stroke="#8b4513" strokeWidth="2" stroke-linecap="round" />
            </g>
          </g>
        </svg>
      </div>
    </>
  );
};

const NewYearDecorations: React.FC = () => {
  return (
    <>
      {/* Top border - 3D curly Christmas lights */}
      <div className="fixed top-16 left-0 right-0 h-16 md:h-24 z-50 pointer-events-none hidden lg:block">
        <svg className="w-full h-full" viewBox="0 0 1920 100" preserveAspectRatio="none">
          <defs>
            {/* Light bulb gradients for 3D effect */}
            <radialGradient id="redLight" cx="30%" cy="30%" r="70%">
              <stop offset="0%" style={{stopColor:'#ff6b6b',stopOpacity:1}} />
              <stop offset="50%" style={{stopColor:'#e74c3c',stopOpacity:1}} />
              <stop offset="100%" style={{stopColor:'#c0392b',stopOpacity:1}} />
            </radialGradient>
            <radialGradient id="greenLight" cx="30%" cy="30%" r="70%">
              <stop offset="0%" style={{stopColor:'#58d68d',stopOpacity:1}} />
              <stop offset="50%" style={{stopColor:'#27ae60',stopOpacity:1}} />
              <stop offset="100%" style={{stopColor:'#1e8449',stopOpacity:1}} />
            </radialGradient>
            <radialGradient id="blueLight" cx="30%" cy="30%" r="70%">
              <stop offset="0%" style={{stopColor:'#5dade2',stopOpacity:1}} />
              <stop offset="50%" style={{stopColor:'#3498db',stopOpacity:1}} />
              <stop offset="100%" style={{stopColor:'#1a5276',stopOpacity:1}} />
            </radialGradient>
            <radialGradient id="yellowLight" cx="30%" cy="30%" r="70%">
              <stop offset="0%" style={{stopColor:'#f4d03f',stopOpacity:1}} />
              <stop offset="50%" style={{stopColor:'#f1c40f',stopOpacity:1}} />
              <stop offset="100%" style={{stopColor:'#b7950b',stopOpacity:1}} />
            </radialGradient>
            <radialGradient id="purpleLight" cx="30%" cy="30%" r="70%">
              <stop offset="0%" style={{stopColor:'#bb8fce',stopOpacity:1}} />
              <stop offset="50%" style={{stopColor:'#9b59b6',stopOpacity:1}} />
              <stop offset="100%" style={{stopColor:'#6c3483',stopOpacity:1}} />
            </radialGradient>
            <radialGradient id="orangeLight" cx="30%" cy="30%" r="70%">
              <stop offset="0%" style={{stopColor:'#f5b041',stopOpacity:1}} />
              <stop offset="50%" style={{stopColor:'#e67e22',stopOpacity:1}} />
              <stop offset="100%" style={{stopColor:'#d35400',stopOpacity:1}} />
            </radialGradient>
            
            {/* Glow effect */}
            <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="3" result="coloredBlur"/>
              <feMerge>
                <feMergeNode in="coloredBlur"/>
                <feMergeNode in="SourceGraphic"/>
              </feMerge>
            </filter>
            
            {/* Drop shadow */}
            <filter id="lightShadow" x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow dx="2" dy="3" stdDeviation="2" floodOpacity="0.4"/>
            </filter>
          </defs>
          
          {/* Curly wire/string */}
          <path d="M0,50 Q120,30 240,50 T480,50 T720,50 T960,50 T1200,50 T1440,50 T1680,50 T1920,50" stroke="#2c3e50" strokeWidth="4" fill="none" />
          <path d="M0,52 Q120,32 240,52 T480,52 T720,52 T960,52 T1200,52 T1440,52 T1680,52 T1920,52" stroke="#34495e" strokeWidth="3" fill="none" />
          
          {/* Christmas lights along the wire */}
          <g filter="url(#lightShadow)">
            {/* Red lights */}
            <g filter="url(#glow)">
              <ellipse cx="60" cy="45" rx="12" ry="15" fill="url(#redLight)" />
              <ellipse cx="60" cy="42" rx="9" ry="11" fill="#ff6b6b" opacity="0.6" />
              <rect x="54" y="30" width="12" height="6" fill="#2c3e50" rx="2" />
            </g>
            <g filter="url(#glow)">
              <ellipse cx="180" cy="55" rx="12" ry="15" fill="url(#redLight)" />
              <ellipse cx="180" cy="52" rx="9" ry="11" fill="#ff6b6b" opacity="0.6" />
              <rect x="174" y="40" width="12" height="6" fill="#2c3e50" rx="2" />
            </g>
            <g filter="url(#glow)">
              <ellipse cx="300" cy="45" rx="12" ry="15" fill="url(#redLight)" />
              <ellipse cx="300" cy="42" rx="9" ry="11" fill="#ff6b6b" opacity="0.6" />
              <rect x="294" y="30" width="12" height="6" fill="#2c3e50" rx="2" />
            </g>
            
            {/* Green lights */}
            <g filter="url(#glow)">
              <ellipse cx="120" cy="55" rx="12" ry="15" fill="url(#greenLight)" />
              <ellipse cx="120" cy="52" rx="9" ry="11" fill="#58d68d" opacity="0.6" />
              <rect x="114" y="40" width="12" height="6" fill="#2c3e50" rx="2" />
            </g>
            <g filter="url(#glow)">
              <ellipse cx="240" cy="45" rx="12" ry="15" fill="url(#greenLight)" />
              <ellipse cx="240" cy="42" rx="9" ry="11" fill="#58d68d" opacity="0.6" />
              <rect x="234" y="30" width="12" height="6" fill="#2c3e50" rx="2" />
            </g>
            <g filter="url(#glow)">
              <ellipse cx="360" cy="55" rx="12" ry="15" fill="url(#greenLight)" />
              <ellipse cx="360" cy="52" rx="9" ry="11" fill="#58d68d" opacity="0.6" />
              <rect x="354" y="40" width="12" height="6" fill="#2c3e50" rx="2" />
            </g>
            
            {/* Blue lights */}
            <g filter="url(#glow)">
              <ellipse cx="420" cy="45" rx="12" ry="15" fill="url(#blueLight)" />
              <ellipse cx="420" cy="42" rx="9" ry="11" fill="#5dade2" opacity="0.6" />
              <rect x="414" y="30" width="12" height="6" fill="#2c3e50" rx="2" />
            </g>
            <g filter="url(#glow)">
              <ellipse cx="540" cy="55" rx="12" ry="15" fill="url(#blueLight)" />
              <ellipse cx="540" cy="52" rx="9" ry="11" fill="#5dade2" opacity="0.6" />
              <rect x="534" y="40" width="12" height="6" fill="#2c3e50" rx="2" />
            </g>
            <g filter="url(#glow)">
              <ellipse cx="660" cy="45" rx="12" ry="15" fill="url(#blueLight)" />
              <ellipse cx="660" cy="42" rx="9" ry="11" fill="#5dade2" opacity="0.6" />
              <rect x="654" y="30" width="12" height="6" fill="#2c3e50" rx="2" />
            </g>
            
            {/* Yellow lights */}
            <g filter="url(#glow)">
              <ellipse cx="480" cy="55" rx="12" ry="15" fill="url(#yellowLight)" />
              <ellipse cx="480" cy="52" rx="9" ry="11" fill="#f4d03f" opacity="0.6" />
              <rect x="474" y="40" width="12" height="6" fill="#2c3e50" rx="2" />
            </g>
            <g filter="url(#glow)">
              <ellipse cx="600" cy="45" rx="12" ry="15" fill="url(#yellowLight)" />
              <ellipse cx="600" cy="42" rx="9" ry="11" fill="#f4d03f" opacity="0.6" />
              <rect x="594" y="30" width="12" height="6" fill="#2c3e50" rx="2" />
            </g>
            <g filter="url(#glow)">
              <ellipse cx="720" cy="55" rx="12" ry="15" fill="url(#yellowLight)" />
              <ellipse cx="720" cy="52" rx="9" ry="11" fill="#f4d03f" opacity="0.6" />
              <rect x="714" y="40" width="12" height="6" fill="#2c3e50" rx="2" />
            </g>
            
            {/* Purple lights */}
            <g filter="url(#glow)">
              <ellipse cx="780" cy="45" rx="12" ry="15" fill="url(#purpleLight)" />
              <ellipse cx="780" cy="42" rx="9" ry="11" fill="#bb8fce" opacity="0.6" />
              <rect x="774" y="30" width="12" height="6" fill="#2c3e50" rx="2" />
            </g>
            <g filter="url(#glow)">
              <ellipse cx="900" cy="55" rx="12" ry="15" fill="url(#purpleLight)" />
              <ellipse cx="900" cy="52" rx="9" ry="11" fill="#bb8fce" opacity="0.6" />
              <rect x="894" y="40" width="12" height="6" fill="#2c3e50" rx="2" />
            </g>
            <g filter="url(#glow)">
              <ellipse cx="1020" cy="45" rx="12" ry="15" fill="url(#purpleLight)" />
              <ellipse cx="1020" cy="42" rx="9" ry="11" fill="#bb8fce" opacity="0.6" />
              <rect x="1014" y="30" width="12" height="6" fill="#2c3e50" rx="2" />
            </g>
            
            {/* Orange lights */}
            <g filter="url(#glow)">
              <ellipse cx="840" cy="55" rx="12" ry="15" fill="url(#orangeLight)" />
              <ellipse cx="840" cy="52" rx="9" ry="11" fill="#f5b041" opacity="0.6" />
              <rect x="834" y="40" width="12" height="6" fill="#2c3e50" rx="2" />
            </g>
            <g filter="url(#glow)">
              <ellipse cx="960" cy="45" rx="12" ry="15" fill="url(#orangeLight)" />
              <ellipse cx="960" cy="42" rx="9" ry="11" fill="#f5b041" opacity="0.6" />
              <rect x="954" y="30" width="12" height="6" fill="#2c3e50" rx="2" />
            </g>
            <g filter="url(#glow)">
              <ellipse cx="1080" cy="55" rx="12" ry="15" fill="url(#orangeLight)" />
              <ellipse cx="1080" cy="52" rx="9" ry="11" fill="#f5b041" opacity="0.6" />
              <rect x="1074" y="40" width="12" height="6" fill="#2c3e50" rx="2" />
            </g>
            
            {/* Continue pattern across the screen */}
            <g filter="url(#glow)">
              <ellipse cx="1140" cy="45" rx="12" ry="15" fill="url(#redLight)" />
              <ellipse cx="1140" cy="42" rx="9" ry="11" fill="#ff6b6b" opacity="0.6" />
              <rect x="1134" y="30" width="12" height="6" fill="#2c3e50" rx="2" />
            </g>
            <g filter="url(#glow)">
              <ellipse cx="1200" cy="55" rx="12" ry="15" fill="url(#greenLight)" />
              <ellipse cx="1200" cy="52" rx="9" ry="11" fill="#58d68d" opacity="0.6" />
              <rect x="1194" y="40" width="12" height="6" fill="#2c3e50" rx="2" />
            </g>
            <g filter="url(#glow)">
              <ellipse cx="1260" cy="45" rx="12" ry="15" fill="url(#blueLight)" />
              <ellipse cx="1260" cy="42" rx="9" ry="11" fill="#5dade2" opacity="0.6" />
              <rect x="1254" y="30" width="12" height="6" fill="#2c3e50" rx="2" />
            </g>
            <g filter="url(#glow)">
              <ellipse cx="1320" cy="55" rx="12" ry="15" fill="url(#yellowLight)" />
              <ellipse cx="1320" cy="52" rx="9" ry="11" fill="#f4d03f" opacity="0.6" />
              <rect x="1314" y="40" width="12" height="6" fill="#2c3e50" rx="2" />
            </g>
            <g filter="url(#glow)">
              <ellipse cx="1380" cy="45" rx="12" ry="15" fill="url(#purpleLight)" />
              <ellipse cx="1380" cy="42" rx="9" ry="11" fill="#bb8fce" opacity="0.6" />
              <rect x="1374" y="30" width="12" height="6" fill="#2c3e50" rx="2" />
            </g>
            <g filter="url(#glow)">
              <ellipse cx="1440" cy="55" rx="12" ry="15" fill="url(#orangeLight)" />
              <ellipse cx="1440" cy="52" rx="9" ry="11" fill="#f5b041" opacity="0.6" />
              <rect x="1434" y="40" width="12" height="6" fill="#2c3e50" rx="2" />
            </g>
            <g filter="url(#glow)">
              <ellipse cx="1500" cy="45" rx="12" ry="15" fill="url(#redLight)" />
              <ellipse cx="1500" cy="42" rx="9" ry="11" fill="#ff6b6b" opacity="0.6" />
              <rect x="1494" y="30" width="12" height="6" fill="#2c3e50" rx="2" />
            </g>
            <g filter="url(#glow)">
              <ellipse cx="1560" cy="55" rx="12" ry="15" fill="url(#greenLight)" />
              <ellipse cx="1560" cy="52" rx="9" ry="11" fill="#58d68d" opacity="0.6" />
              <rect x="1554" y="40" width="12" height="6" fill="#2c3e50" rx="2" />
            </g>
            <g filter="url(#glow)">
              <ellipse cx="1620" cy="45" rx="12" ry="15" fill="url(#blueLight)" />
              <ellipse cx="1620" cy="42" rx="9" ry="11" fill="#5dade2" opacity="0.6" />
              <rect x="1614" y="30" width="12" height="6" fill="#2c3e50" rx="2" />
            </g>
            <g filter="url(#glow)">
              <ellipse cx="1680" cy="55" rx="12" ry="15" fill="url(#yellowLight)" />
              <ellipse cx="1680" cy="52" rx="9" ry="11" fill="#f4d03f" opacity="0.6" />
              <rect x="1674" y="40" width="12" height="6" fill="#2c3e50" rx="2" />
            </g>
            <g filter="url(#glow)">
              <ellipse cx="1740" cy="45" rx="12" ry="15" fill="url(#purpleLight)" />
              <ellipse cx="1740" cy="42" rx="9" ry="11" fill="#bb8fce" opacity="0.6" />
              <rect x="1734" y="30" width="12" height="6" fill="#2c3e50" rx="2" />
            </g>
            <g filter="url(#glow)">
              <ellipse cx="1800" cy="55" rx="12" ry="15" fill="url(#orangeLight)" />
              <ellipse cx="1800" cy="52" rx="9" ry="11" fill="#f5b041" opacity="0.6" />
              <rect x="1794" y="40" width="12" height="6" fill="#2c3e50" rx="2" />
            </g>
            <g filter="url(#glow)">
              <ellipse cx="1860" cy="45" rx="12" ry="15" fill="url(#redLight)" />
              <ellipse cx="1860" cy="42" rx="9" ry="11" fill="#ff6b6b" opacity="0.6" />
              <rect x="1854" y="30" width="12" height="6" fill="#2c3e50" rx="2" />
            </g>
          </g>
        </svg>
      </div>
    </>
  );
};

const AnniversaryDecorations: React.FC = () => {
  const [showConfetti, setShowConfetti] = React.useState(false);

  React.useEffect(() => {
    // Trigger confetti drop once on mount
    const timer = setTimeout(() => {
      setShowConfetti(true);
    }, 100);
    return () => clearTimeout(timer);
  }, []);

  const confetti = React.useMemo(() => 
    [...Array(50)].map((_, i) => ({
      id: i,
      left: Math.random() * 100,
      delay: Math.random() * 2,
      duration: 3 + Math.random() * 2,
      color: ['#ff6b6b', '#4ecdc4', '#ffe66d', '#ff9ff3', '#54a0ff'][Math.floor(Math.random() * 5)],
      size: 8 + Math.random() * 12,
      rotation: Math.random() * 360,
    })), []);

  return (
    <>
      <style>{`
        @keyframes confettiDrop {
          0% {
            transform: translateY(-10vh) rotate(0deg);
            opacity: 1;
          }
          100% {
            transform: translateY(110vh) rotate(720deg);
            opacity: 0;
          }
        }
      `}</style>

      {/* One-time confetti drop */}
      {showConfetti && (
        <div className="fixed inset-0 pointer-events-none z-30 overflow-hidden hidden lg:block">
          {confetti.map((piece) => (
            <div
              key={piece.id}
              className="absolute"
              style={{
                left: `${piece.left}%`,
                animation: `confettiDrop ${piece.duration}s ease-in forwards`,
                animationDelay: `${piece.delay}s`,
                width: `${piece.size}px`,
                height: `${piece.size}px`,
                backgroundColor: piece.color,
                transform: `rotate(${piece.rotation}deg)`,
                borderRadius: Math.random() > 0.5 ? '50%' : '0',
              }}
            />
          ))}
        </div>
      )}
    </>
  );
};


const Home: React.FC = () => {
  usePageTitle("Home");
  const CUSTOMIZABLE_MIN_PRODUCTS = 6;
  const CUSTOMIZABLE_MIN_COLLECTIONS = 3;

  const navigate = useNavigate();
  const location = useLocation();
  const { addToCart, cartItems } = useCart();
  const { addToast } = useToast();
  const { addToWishlist, removeFromWishlist, isInWishlist, wishlistItems } =
    useWishlist();
  const productsQuery = useProducts({ page_size: 50, ordering: '-total_sold' });
  const categoriesQuery = useCategories();
  const testimonialsQuery = useTestimonials();
  const allReviewsQuery = useReviewsAll();
  const customizableQuery = useCustomizableProducts();
  const storefrontSettingsQuery = useStorefrontSettings();

  const [landingTheme, setLandingTheme] = useState<string | null>(null);

  useEffect(() => {
    const fetchTheme = async () => {
      try {
        const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/storefront-settings/`);
        const data = await response.json();
        const theme = data.landing_theme || null;
        setLandingTheme(theme);

        if (theme === 'christmas' && !document.documentElement.classList.contains('dark')) {
          document.documentElement.classList.add('dark');
          localStorage.setItem('theme', 'dark');
          window.dispatchEvent(new Event('theme-preference-changed'));
        }
      } catch (error) {
        console.error('Failed to fetch landing theme:', error);
      }
    };
    fetchTheme();
  }, []);

  const products = useMemo(() => productsQuery.data ?? [], [productsQuery.data]);
  const categories = useMemo(() => categoriesQuery.data ?? [], [categoriesQuery.data]);
  const loading = productsQuery.isLoading || categoriesQuery.isLoading;
  const testimonialReviews = useMemo(() => testimonialsQuery.data ?? [], [testimonialsQuery.data]);
  const allReviews = useMemo(() => allReviewsQuery.data ?? [], [allReviewsQuery.data]);
  const customizableProducts = useMemo(() => customizableQuery.data?.results ?? [], [customizableQuery.data]);
  const storefrontSettings = useMemo(() => storefrontSettingsQuery.data ?? null, [storefrontSettingsQuery.data]);
  const heroCategorySlugs = useMemo(() => storefrontSettings?.hero_category_slugs || [], [storefrontSettings]);
  const sampleDesigns = useMemo(
    () => storefrontSettings?.sample_designs ?? [],
    [storefrontSettings],
  );
  const heroHeadline = storefrontSettings?.hero_headline?.trim() || "";
  const heroSubtitle =
    storefrontSettings?.hero_subtitle?.trim() ||
    "Design personalized products that express your unique style. From chopping boards to kitchen knives, create something special today.";

  const [isDarkMode, setIsDarkMode] = useState(() =>
    document.documentElement.classList.contains("dark"),
  );
  const [addingProductIds, setAddingProductIds] = useState<Set<string>>(new Set());
  const [activeCategoryIndex, setActiveCategoryIndex] = useState(0);
  const [carouselCards, setCarouselCards] = useState<CategoryCarouselCard[]>([]);
  const [isCategorySliding, setIsCategorySliding] = useState(false);
  const [isCategoryTeleporting, setIsCategoryTeleporting] = useState(false);
  const [displayedTrendingProducts, setDisplayedTrendingProducts] = useState<Product[]>([]);
  const [isTrendingSwapping, setIsTrendingSwapping] = useState(false);
  const [isTrendingEntering, setIsTrendingEntering] = useState(false);
  const [togglingWishlistProductId, setTogglingWishlistProductId] =
    useState<string | null>(null);
  const [trendingSwapTargetId, setTrendingSwapTargetId] = useState<string | null>(null);
  const [trendingSwapDirection, setTrendingSwapDirection] = useState<"left" | "right">("right");
  const [displayedSampleDesigns, setDisplayedSampleDesigns] = useState<SampleDesign[]>([]);
  const [isSampleSwapping, setIsSampleSwapping] = useState(false);
  const [isSampleEntering, setIsSampleEntering] = useState(false);
  const [sampleSwapTargetIndex, setSampleSwapTargetIndex] = useState<number | null>(null);
  const [sampleSwapDirection, setSampleSwapDirection] = useState<"left" | "right">("right");
  const slideTimeoutRef = useRef<number | null>(null);
  const slideRafRef = useRef<number | null>(null);
  const settleRafRef = useRef<number | null>(null);
  const trendingSwapTimeoutRef = useRef<number | null>(null);
  const trendingEnterTimeoutRef = useRef<number | null>(null);
  const sampleSwapTimeoutRef = useRef<number | null>(null);
  const sampleEnterTimeoutRef = useRef<number | null>(null);
  const trustStatsRef = useRef<HTMLDivElement | null>(null);
  const [shouldAnimateTrustStats, setShouldAnimateTrustStats] = useState(false);
  const [animatedTrustStats, setAnimatedTrustStats] = useState({
    customers: 0,
    rating: 0,
    products: 0,
  });

  const orderedCategories = useMemo(
    () => sortStorefrontCategories(categories),
    [categories],
  );

  const configuredHeroCategories = useMemo(() => {
    if (heroCategorySlugs.length === 0) {
      return [] as Category[];
    }

    const bySlug = new Map(orderedCategories.map((category) => [category.slug, category]));
    return heroCategorySlugs
      .map((slug) => bySlug.get(slug))
      .filter((value): value is Category => Boolean(value));
  }, [heroCategorySlugs, orderedCategories]);

  const customizableCategorySlugSet = useMemo(
    () =>
      new Set(
        customizableProducts
          .map((item) => item.categorySlug)
          .filter((value): value is string => Boolean(value)),
      ),
    [customizableProducts],
  );

  const customizableCategories = useMemo(
    () =>
      orderedCategories.filter((category) =>
        customizableCategorySlugSet.has(category.slug),
      ),
    [orderedCategories, customizableCategorySlugSet],
  );

  const customizableGrouped = useMemo(
    () => groupStorefrontCategoriesByCollection(customizableCategories),
    [customizableCategories],
  );

  const customizableCollectionCount = useMemo(
    () =>
      STOREFRONT_COLLECTIONS.filter(
        (collection) => customizableGrouped[collection.id].length > 0,
      ).length,
    [customizableGrouped],
  );

  const customizableBrowseReady =
    customizableProducts.length >= CUSTOMIZABLE_MIN_PRODUCTS &&
    customizableCollectionCount >= CUSTOMIZABLE_MIN_COLLECTIONS;

  const showcaseCategories = useMemo(
    () =>
      customizableBrowseReady && customizableCategories.length > 0
        ? customizableCategories
        : orderedCategories,
    [customizableBrowseReady, customizableCategories, orderedCategories],
  );

  const menuItems = useMemo(() => {
    const source =
      configuredHeroCategories.length > 0
        ? configuredHeroCategories
        : orderedCategories.slice(0, 4);

    if (source.length === 0) {
      return [];
    }

    return source.map((category) => ({
      link: `/category/${category.slug}`,
      text: category.name,
      image: getCategoryImage(category.slug, "hero", category.image_url),
    }));
  }, [
    configuredHeroCategories,
    orderedCategories,
  ]);

  const heroMenuReady = menuItems.length > 0;

  const testimonialItems = useMemo(() => {
    if (testimonialReviews.length === 0) {
      return [];
    }

    const fallbackAvatars = [
      AVATAR_IMAGES.avatar1,
      AVATAR_IMAGES.avatar2,
      AVATAR_IMAGES.avatar3,
      AVATAR_IMAGES.avatar4,
    ];

    return testimonialReviews.map((review, index) => ({
      name: review.user_display_name || "Verified Customer",
      role: review.product_name ? `${review.product_name} buyer` : "Verified buyer",
      text: review.comment,
      rating: Math.max(1, Math.min(5, review.rating || 5)),
      avatar:
        review.user_avatar_url ||
        fallbackAvatars[index % fallbackAvatars.length],
    }));
  }, [testimonialReviews]);

  const reviewStats = useMemo(() => {
    const source = allReviews.length > 0 ? allReviews : testimonialReviews;
    const total = source.length;
    const average =
      total > 0
        ? source.reduce((sum, review) => sum + review.rating, 0) / total
        : 0;

    return {
      total,
      average,
    };
  }, [allReviews, testimonialReviews]);

  const averageRatingLabel = reviewStats.average.toFixed(1);
  const reviewCountLabel = reviewStats.total.toLocaleString();

  const productsCreatedCount = products.length;
  const animatedCustomersLabel = formatCompactMetric(animatedTrustStats.customers);
  const animatedProductsLabel = formatCompactMetric(animatedTrustStats.products);
  const animatedRatingLabel = animatedTrustStats.rating.toFixed(1);

  const heroCustomerCount =
    storefrontSettings?.trust_stats_overrides?.happy_customers ??
    storefrontSettings?.total_customers ??
    reviewStats.total ??
    null;
  const heroCustomerLabel = heroCustomerCount != null
    ? formatCompactMetric(heroCustomerCount)
    : null;

  const dashboardFilterMode = useMemo<DashboardFilterMode>(() => {
    const filter = new URLSearchParams(location.search).get("dashboardFilter");
    return filter === "new-arrivals" ? "new-arrivals" : "popular";
  }, [location.search]);

  const trendingProducts = useMemo(() => {
    if (dashboardFilterMode === "new-arrivals") {
      return [...products]
        .sort((a, b) => {
          const aId = Number.parseInt(a.id, 10);
          const bId = Number.parseInt(b.id, 10);
          return (Number.isNaN(bId) ? 0 : bId) - (Number.isNaN(aId) ? 0 : aId);
        })
        .slice(0, 5);
    }

    return [...products]
      .sort((a, b) => {
        const soldDiff = (b.totalSold ?? 0) - (a.totalSold ?? 0);
        if (soldDiff !== 0) return soldDiff;
        return (b.reviews ?? 0) - (a.reviews ?? 0);
      })
      .slice(0, 5);
  }, [products, dashboardFilterMode]);

  const trendingSectionTitle =
    dashboardFilterMode === "new-arrivals" ? "New Arrivals" : "Trending Now";
  const trendingSectionSubtitle =
    dashboardFilterMode === "new-arrivals"
      ? "See the latest products added to our catalog"
      : "Discover our most popular designs";

  const mostSoldProductId = useMemo(() => {
    if (products.length === 0) {
      return null;
    }

    return [...products]
      .sort((a, b) => {
        const soldDiff = (b.totalSold ?? 0) - (a.totalSold ?? 0);
        if (soldDiff !== 0) return soldDiff;
        return (b.reviews ?? 0) - (a.reviews ?? 0);
      })[0]?.id ?? null;
  }, [products]);

  useEffect(() => {
    setDisplayedTrendingProducts(trendingProducts);
  }, [trendingProducts]);

  useEffect(() => {
    setDisplayedSampleDesigns(sampleDesigns);
  }, [sampleDesigns]);

  useEffect(() => {
    if (!location.hash.includes("featured-products")) {
      return;
    }

    const section = document.getElementById("featured-products");
    if (!section) {
      return;
    }

    requestAnimationFrame(() => {
      section.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }, [location.hash, dashboardFilterMode]);

  useEffect(() => {
    if (!trustStatsRef.current) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const isVisible = entries.some((entry) => entry.isIntersecting);
        if (!isVisible) {
          return;
        }

        setShouldAnimateTrustStats(true);
        observer.disconnect();
      },
      { threshold: 0.3 },
    );

    observer.observe(trustStatsRef.current);

    // Fallback: trigger animation after a delay if observer doesn't fire
    const fallbackTimeout = setTimeout(() => {
      setShouldAnimateTrustStats(true);
    }, 1000);

    return () => {
      observer.disconnect();
      clearTimeout(fallbackTimeout);
    };
  }, []);

  useEffect(() => {
    if (!shouldAnimateTrustStats) {
      return;
    }

    const customerTarget =
      storefrontSettings?.trust_stats_overrides?.happy_customers ??
      (storefrontSettings?.total_customers ?? reviewStats.total ?? 0);
    const ratingTarget = Math.max(0, reviewStats.average);
    const productsTarget = storefrontSettings?.total_products
      ? storefrontSettings.total_products
      : Math.max(0, productsCreatedCount);

    const startCustomers = animatedTrustStats.customers;
    const startRating = animatedTrustStats.rating;
    const startProducts = animatedTrustStats.products;

    const duration = 1400;
    const startTime = performance.now();
    const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
    let rafId: number | null = null;

    const tick = (now: number) => {
      const progress = Math.min((now - startTime) / duration, 1);
      const easedProgress = easeOutCubic(progress);

      setAnimatedTrustStats({
        customers: Math.round(
          startCustomers + (customerTarget - startCustomers) * easedProgress,
        ),
        rating: startRating + (ratingTarget - startRating) * easedProgress,
        products: Math.round(
          startProducts + (productsTarget - startProducts) * easedProgress,
        ),
      });

      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- animatedTrustStats are the output, not input; animation depends on trigger + target values only
  }, [shouldAnimateTrustStats, reviewStats.average, productsCreatedCount]);

  const featuredTrendingProduct = displayedTrendingProducts[0];
  const trendingThumbnails = displayedTrendingProducts.slice(1, 5);
  const isFeaturedMostSold =
    Boolean(featuredTrendingProduct) &&
    featuredTrendingProduct.id === mostSoldProductId;

  const featuredSampleDesign = displayedSampleDesigns[0];
  const sampleDesignThumbnails = displayedSampleDesigns.slice(1, 5);

  const categoryCount = showcaseCategories.length;
  const expectedCarouselCardCount =
    categoryCount <= 1 ? categoryCount : 5;
  const currentCategoryNumber =
    categoryCount === 0
      ? 0
      : ((activeCategoryIndex % categoryCount) + categoryCount) % categoryCount + 1;

  useEffect(() => {
    if (categoryCount === 0) {
      setCarouselCards([]);
      setActiveCategoryIndex(0);
      return;
    }

    if (activeCategoryIndex >= categoryCount) {
      setActiveCategoryIndex(0);
    }
  }, [activeCategoryIndex, categoryCount]);

  useEffect(() => {
    if (categoryCount === 0 || isCategorySliding) {
      return;
    }

    setCarouselCards((prev) => {
      const hasInvalidCardState =
        prev.length !== expectedCarouselCardCount ||
        prev.some(
          (card) => card.categoryIndex < 0 || card.categoryIndex >= categoryCount,
        );

      if (!hasInvalidCardState) {
        return prev;
      }

      const safeActiveIndex = Math.min(activeCategoryIndex, categoryCount - 1);
      return buildCategoryCarouselCards(safeActiveIndex, categoryCount);
    });
  }, [
    activeCategoryIndex,
    categoryCount,
    expectedCarouselCardCount,
    isCategorySliding,
  ]);

  const clearSlideSchedulers = () => {
    if (slideTimeoutRef.current !== null) {
      window.clearTimeout(slideTimeoutRef.current);
      slideTimeoutRef.current = null;
    }

    if (slideRafRef.current !== null) {
      window.cancelAnimationFrame(slideRafRef.current);
      slideRafRef.current = null;
    }

    if (settleRafRef.current !== null) {
      window.cancelAnimationFrame(settleRafRef.current);
      settleRafRef.current = null;
    }

    if (trendingSwapTimeoutRef.current !== null) {
      window.clearTimeout(trendingSwapTimeoutRef.current);
      trendingSwapTimeoutRef.current = null;
    }

    if (trendingEnterTimeoutRef.current !== null) {
      window.clearTimeout(trendingEnterTimeoutRef.current);
      trendingEnterTimeoutRef.current = null;
    }

    if (sampleSwapTimeoutRef.current !== null) {
      window.clearTimeout(sampleSwapTimeoutRef.current);
      sampleSwapTimeoutRef.current = null;
    }

    if (sampleEnterTimeoutRef.current !== null) {
      window.clearTimeout(sampleEnterTimeoutRef.current);
      sampleEnterTimeoutRef.current = null;
    }
  };

  useEffect(
    () => () => {
      clearSlideSchedulers();
    },
    [],
  );

  const categoryCardsWithData = useMemo(
    () =>
      carouselCards
        .map((card) => ({
          ...card,
          category: showcaseCategories[card.categoryIndex],
        }))
        .filter((card) => Boolean(card.category)),
    [carouselCards, showcaseCategories],
  );

  const getCardVisualState = (position: CategoryCarouselCard["position"]) => {
    if (position === -3) {
      return { x: -640, scale: 0.48, opacity: 0, blur: 6, zIndex: 3 };
    }

    if (position === -2) {
      return { x: -440, scale: 0.35, opacity: 0.18, blur: 5, zIndex: 6 };
    }

    if (position === -1) {
      return { x: -320, scale: 0.45, opacity: 0.32, blur: 2.5, zIndex: 12 };
    }

    if (position === 1) {
      return { x: 320, scale: 0.45, opacity: 0.32, blur: 2.5, zIndex: 12 };
    }

    if (position === 2) {
      return { x: 440, scale: 0.35, opacity: 0.18, blur: 5, zIndex: 6 };
    }

    if (position === 3) {
      return { x: 640, scale: 0.48, opacity: 0, blur: 6, zIndex: 3 };
    }

    return { x: 0, scale: 1, opacity: 1, blur: 0, zIndex: 24 };
  };

  useEffect(() => {
    const root = document.documentElement;
    const observer = new MutationObserver(() => {
      setIsDarkMode(root.classList.contains("dark"));
    });

    observer.observe(root, {
      attributes: true,
      attributeFilter: ["class"],
    });

    return () => observer.disconnect();
  }, []);

  const handleSlidePrev = () => {
    if (categoryCount <= 1 || isCategorySliding) return;

    clearSlideSchedulers();

    setIsCategorySliding(true);
    setIsCategoryTeleporting(false);
    setCarouselCards((prev) =>
      prev.map((card) => ({
        ...card,
        position: (card.position + 1) as CategoryCarouselCard["position"],
      })),
    );

    slideTimeoutRef.current = window.setTimeout(() => {
      setCarouselCards((prev) => {
        const centerCard = prev.find((card) => card.position === 0);
        if (!centerCard) {
          return buildCategoryCarouselCards(
            (activeCategoryIndex - 1 + categoryCount) % categoryCount,
            categoryCount,
          );
        }

        return prev.map((card) => {
          if (card.position === 3) {
            return {
              ...card,
              position: -2,
              categoryIndex:
                (centerCard.categoryIndex - 2 + categoryCount) % categoryCount,
            };
          }

          return card;
        });
      });
      setActiveCategoryIndex((prev) => (prev - 1 + categoryCount) % categoryCount);
      setIsCategoryTeleporting(true);

      slideRafRef.current = window.requestAnimationFrame(() => {
        settleRafRef.current = window.requestAnimationFrame(() => {
          setIsCategoryTeleporting(false);
          setIsCategorySliding(false);
          clearSlideSchedulers();
        });
      });
    }, CATEGORY_SLIDE_DURATION_MS);
  };

  const handleSlideNext = () => {
    if (categoryCount <= 1 || isCategorySliding) return;

    clearSlideSchedulers();

    setIsCategorySliding(true);
    setIsCategoryTeleporting(false);
    setCarouselCards((prev) =>
      prev.map((card) => ({
        ...card,
        position: (card.position - 1) as CategoryCarouselCard["position"],
      })),
    );

    slideTimeoutRef.current = window.setTimeout(() => {
      setCarouselCards((prev) => {
        const centerCard = prev.find((card) => card.position === 0);
        if (!centerCard) {
          return buildCategoryCarouselCards(
            (activeCategoryIndex + 1) % categoryCount,
            categoryCount,
          );
        }

        return prev.map((card) => {
          if (card.position === -3) {
            return {
              ...card,
              position: 2,
              categoryIndex: (centerCard.categoryIndex + 2) % categoryCount,
            };
          }

          return card;
        });
      });
      setActiveCategoryIndex((prev) => (prev + 1) % categoryCount);
      setIsCategoryTeleporting(true);

      slideRafRef.current = window.requestAnimationFrame(() => {
        settleRafRef.current = window.requestAnimationFrame(() => {
          setIsCategoryTeleporting(false);
          setIsCategorySliding(false);
          clearSlideSchedulers();
        });
      });
    }, CATEGORY_SLIDE_DURATION_MS);
  };

  // Scroll to top on page load
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  // Re-runs when conditionally-rendered sections (e.g. Sample Designs, which
  // waits on storefront settings) mount after the initial pass — otherwise
  // they are never observed and stay at their hidden pre-reveal state.
  useEffect(() => {
    const sections = Array.from(
      document.querySelectorAll<HTMLElement>(".scroll-reveal-section"),
    );

    if (sections.length === 0) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) {
            return;
          }

          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        });
      },
      {
        threshold: 0.14,
        rootMargin: "0px 0px -8% 0px",
      },
    );

    sections
      .filter((section) => !section.classList.contains("is-visible"))
      .forEach((section) => observer.observe(section));

    return () => {
      observer.disconnect();
    };
  }, [sampleDesigns.length]);

  const addProductToCart = async (product: Product): Promise<boolean> => {
      const cartQty = cartItems
        .filter((item) => !item.isPersonalized && item.productId === parseInt(product.id))
        .reduce((sum, item) => sum + item.quantity, 0);
      const stockLimit = typeof product.totalStock === "number" ? product.totalStock : undefined;

      if (typeof stockLimit === "number" && stockLimit > 0 && cartQty >= stockLimit) {
        addToast(`Maximum available stock reached for ${product.name}`, "info");
        return false;
      }

    if (!product.inStock) {
      addToast(`${product.name} is out of stock`, "error");
      return false;
    }

    try {
        setAddingProductIds((prev) => new Set(prev).add(product.id));
      await addToCart({
        id: product.id,
        productId: parseInt(product.id),
        name: product.name,
        price: product.price,
        quantity: 1,
        image: product.image,
        isAvailable: product.inStock,
        availableStock: product.totalStock,
        isPersonalized: false,
      });
      addToast("Added to cart!", "success", 3000, "Your item is ready for checkout.");
      return true;
    } catch {
      addToast("Failed to add to cart", "error", 3000, "Please try again or refresh the page.");
      return false;
      } finally {
        setAddingProductIds((prev) => {
          const next = new Set(prev);
          next.delete(product.id);
          return next;
        });
    }
  };

  const [quickAddProduct, setQuickAddProduct] = useState<Product | null>(null);

  const handleAddToCart = (e: React.MouseEvent, product: Product) => {
    e.preventDefault();
    e.stopPropagation();
    setQuickAddProduct(product);
  };

  const handleCheckoutNow = async (product: Product) => {
    if (isTrendingSwapping) {
      return;
    }

    const added = await addProductToCart(product);
    if (added) {
      navigate("/checkout");
    }
  };

  const handleToggleWishlist = async (product: Product) => {
    if (isTrendingSwapping || togglingWishlistProductId === product.id) {
      return;
    }

    const productIdNum = parseInt(product.id, 10);
    if (Number.isNaN(productIdNum)) {
      addToast("Invalid product ID", "error");
      return;
    }

    try {
      setTogglingWishlistProductId(product.id);

      if (isInWishlist(productIdNum)) {
        const wishlistItem = wishlistItems.find(
          (item) => item.product_id === productIdNum,
        );

        if (wishlistItem) {
          await removeFromWishlist(wishlistItem.id);
          addToast("Removed from wishlist", "success", 3000, "The item has been removed from your wishlist.");
        }
      } else {
        await addToWishlist(productIdNum, {
          product_name: product.name,
          product_price: product.price,
          product_image: product.image,
          product_category: product.category,
          product_description: product.description,
        });
        addToast("Added to wishlist!", "success", 3000, "You can find it in your wishlist anytime.");
      }
    } catch {
      addToast("Failed to update wishlist", "error", 3000, "Please try again or refresh the page.");
    } finally {
      setTogglingWishlistProductId(null);
    }
  };

  const swapTrendingProducts = (targetProductId: string) => {
    if (isTrendingSwapping || displayedTrendingProducts.length < 2) {
      return;
    }

    const targetIndex = displayedTrendingProducts.findIndex(
      (product) => product.id === targetProductId,
    );

    if (targetIndex <= 0) {
      return;
    }

    setTrendingSwapDirection(targetIndex <= 2 ? "left" : "right");
    setTrendingSwapTargetId(targetProductId);
    setIsTrendingEntering(false);
    setIsTrendingSwapping(true);

    trendingSwapTimeoutRef.current = window.setTimeout(() => {
      setDisplayedTrendingProducts((prev) => {
        if (targetIndex >= prev.length) {
          return prev;
        }

        const next = [...prev];
        [next[0], next[targetIndex]] = [next[targetIndex], next[0]];
        return next;
      });

      setIsTrendingSwapping(false);
      setTrendingSwapTargetId(null);
      setIsTrendingEntering(true);

      trendingEnterTimeoutRef.current = window.setTimeout(() => {
        setIsTrendingEntering(false);
        trendingEnterTimeoutRef.current = null;
      }, TRENDING_SWAP_IN_MS);

      trendingSwapTimeoutRef.current = null;
    }, TRENDING_SWAP_OUT_MS);
  };

  const swapSampleDesigns = (targetIndex: number) => {
    if (isSampleSwapping || displayedSampleDesigns.length < 2 || targetIndex <= 0) {
      return;
    }

    setSampleSwapDirection(targetIndex <= 2 ? "left" : "right");
    setSampleSwapTargetIndex(targetIndex);
    setIsSampleEntering(false);
    setIsSampleSwapping(true);

    sampleSwapTimeoutRef.current = window.setTimeout(() => {
      setDisplayedSampleDesigns((prev) => {
        if (targetIndex >= prev.length) {
          return prev;
        }

        const next = [...prev];
        [next[0], next[targetIndex]] = [next[targetIndex], next[0]];
        return next;
      });

      setIsSampleSwapping(false);
      setSampleSwapTargetIndex(null);
      setIsSampleEntering(true);

      sampleEnterTimeoutRef.current = window.setTimeout(() => {
        setIsSampleEntering(false);
        sampleEnterTimeoutRef.current = null;
      }, TRENDING_SWAP_IN_MS);

      sampleSwapTimeoutRef.current = null;
    }, TRENDING_SWAP_OUT_MS);
  };

  const getProductCartStatus = (product: Product) => {
    const productIdNum = parseInt(product.id);
    const cartQty = cartItems
      .filter(
        (item) =>
          !item.isPersonalized && item.productId === productIdNum,
      )
      .reduce((sum, item) => sum + item.quantity, 0);

    const stockLimit =
      typeof product.totalStock === "number"
        ? product.totalStock
        : undefined;
    const isOutOfStock =
      (typeof stockLimit === "number" && stockLimit <= 0) ||
      !product.inStock;
    const isAtLimit =
      typeof stockLimit === "number" &&
      stockLimit > 0 &&
      cartQty >= stockLimit;
    const isAdding = addingProductIds.has(product.id);
    const addDisabled = isOutOfStock || isAdding || isAtLimit || isTrendingSwapping;
    const statusText = isAdding
      ? "Adding to cart..."
      : isAtLimit
        ? `Max in cart reached (${stockLimit})`
        : typeof stockLimit === "number" && stockLimit > 0 && stockLimit <= 3
          ? `Low stock: only ${stockLimit} left`
          : null;
    const buttonTitle = isOutOfStock ? "Pre-order" : (statusText || "Add to cart");

    return {
      addDisabled,
      buttonTitle,
      statusText,
    };
  };

  const featuredProductCartStatus = featuredTrendingProduct
    ? getProductCartStatus(featuredTrendingProduct)
    : null;

  const headlineWords = (heroHeadline || "Make It Yours").trim().split(/\s+/);
  const headlineTail = headlineWords[headlineWords.length - 1] ?? "";
  const headlineLead = headlineWords.slice(0, -1).join(" ");

  return (
    <div className="relative flex min-h-screen flex-col bg-background">
      {landingTheme === 'christmas' && <ChristmasDecorations />}
      {landingTheme === 'new-year' && <NewYearDecorations />}
      {landingTheme === 'anniversary' && <AnniversaryDecorations />}
      <Header />

      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-br from-primary/5 via-background to-background min-h-[calc(100vh-72px)] flex flex-col justify-center">
        {/* Decorative background elements */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute top-20 right-10 w-72 h-72 bg-primary/5 rounded-full blur-3xl"></div>
          <div className="absolute bottom-20 left-10 w-96 h-96 bg-primary/3 rounded-full blur-3xl"></div>
        </div>

        <div className="max-w-7xl mx-auto px-4 md:px-10 py-4 md:py-6 relative z-10 w-full">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-16 items-center"> 
            <div className="space-y-8 animate-slideInLeft">
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary/10 border border-primary/20">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-primary"></span>
                </span>
                <span className="text-sm font-medium text-foreground">
                  {heroCustomerLabel != null
                    ? `Trusted by ${heroCustomerLabel} Customers`
                    : "Trusted by Customers Worldwide"}
                </span>
              </div>

              <h1 className="text-5xl md:text-6xl lg:text-7xl font-bold tracking-tight text-foreground leading-tight">
                {headlineLead && <>{headlineLead}{" "}</>}
                <span className="text-primary relative inline-block">
                  {headlineTail.slice(0, -1)}
                  <span className="relative inline-block">
                    {headlineTail.slice(-1)}
                    {landingTheme === 'christmas' && (
                      <SantaHatAccent className="-top-6 md:-top-7 left-[75%] -translate-x-1/2 w-20 h-20 md:w-24 md:h-24" />
                    )}
                  </span>
                  <svg
                    className="absolute -bottom-2 left-0 w-full"
                    height="8"
                    viewBox="0 0 200 8"
                    fill="none"
                  >
                    <path
                      d="M1 5.5C40 2.5 80 1 120 2.5C160 4 180 5.5 199 6"
                      stroke="currentColor"
                      strokeWidth="3"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
              </h1>

              <p className="text-lg md:text-xl text-muted-foreground max-w-lg leading-relaxed">
                {heroSubtitle}
              </p>

              <div className="flex gap-2 pt-4">
                <Link
                  to="/design"
                  className="group flex-1 min-w-0 h-14 px-3 flex items-center justify-center rounded-full bg-primary text-primary-foreground text-sm sm:text-base font-bold hover:shadow-lg hover:shadow-primary/50 hover:scale-105 transition-all duration-300 relative overflow-hidden whitespace-nowrap"
                >
                  <span className="relative z-10 flex items-center gap-2">
                    Start Designing
                    <svg
                      className="w-5 h-5 group-hover:translate-x-1 transition-transform"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M13 7l5 5m0 0l-5 5m5-5H6"
                      />
                    </svg>
                  </span>
                </Link>
                <Link
                  to="/category/all"
                  className="flex-1 min-w-0 h-14 px-3 flex items-center justify-center rounded-full bg-background border-2 border-border text-foreground text-sm sm:text-base hover:border-primary hover:bg-primary/5 hover:scale-105 transition-all duration-300 font-semibold whitespace-nowrap"
                >
                  Browse Products
                </Link>
              </div>

              {/* Quick stats */}
              <div className="flex items-center gap-4 sm:gap-8 pt-4 border-t border-border/50">
                <div className="flex items-center gap-3">
                  <div className="flex -space-x-2 sm:-space-x-2.5">
                    {[
                      AVATAR_IMAGES.avatar1,
                      AVATAR_IMAGES.avatar2,
                      AVATAR_IMAGES.avatar3,
                      AVATAR_IMAGES.avatar4,
                    ].map((src, i) => (
                      <img
                        key={i}
                        src={src}
                        alt=""
                        className="w-7 h-7 sm:w-8 sm:h-8 rounded-full object-cover border-2 border-background ring-1 ring-border/30"
                      />
                    ))}
                    {heroCustomerLabel != null && (
                      <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-primary/10 border-2 border-background flex items-center justify-center">
                        <span className="text-[10px] font-bold text-primary">
                          +{heroCustomerLabel.replace(/\+$/, "")}
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="text-sm">
                    {heroCustomerLabel != null && (
                      <p className="font-semibold text-foreground">{heroCustomerLabel}</p>
                    )}
                    <p className="text-muted-foreground text-xs">
                      Happy Creators
                    </p>
                  </div>
                </div>
                <div className="h-8 w-px bg-border/50 hidden sm:block"></div>
                <div className="flex items-center gap-2">
                  <div className="flex gap-0.5">
                    {[1, 2, 3, 4, 5].map((i) => (
                      <svg
                        key={i}
                        className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-yellow-400"
                        viewBox="0 0 20 20"
                      >
                        <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                      </svg>
                    ))}
                  </div>
                  <div className="text-sm">
                    <p className="font-semibold text-foreground">{averageRatingLabel}/5</p>
                    <p className="text-muted-foreground text-xs">Avg. Rating</p>
                  </div>
                </div>
              </div>
            </div>
            <div className="hidden md:block relative h-96 lg:h-[550px] rounded-3xl overflow-hidden animate-slideInRight shadow-2xl border border-border/60 bg-card/60">
              {heroMenuReady ? (
                <FlowingMenu
                  items={menuItems}
                  speed={15}
                  textColor="hsl(var(--primary))"
                  bgColor={
                    isDarkMode
                      ? "hsl(222.2 84% 4.9%)"
                      : "hsl(var(--primary-foreground))"
                  }
                  marqueeBgColor="hsl(var(--primary))"
                  marqueeTextColor="hsl(var(--primary-foreground))"
                  borderColor="hsl(222.2 84% 15%)"
                />
              ) : (
                <div className="h-full w-full flex flex-col items-center justify-center gap-4 text-center px-8 animate-pulse">
                  <div className="h-40 w-40 rounded-2xl bg-primary/10" />
                </div>
              )}
            </div>
          </div>
        </div>
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute top-1/4 -left-20 w-48 h-48 bg-primary/[0.08] rounded-full blur-2xl"></div>
          <div className="absolute bottom-1/4 -right-20 w-64 h-64 bg-primary/[0.06] rounded-full blur-3xl"></div>
        </div>
      </section>

      {/* How it Works Section */}
      <section className="scroll-reveal-section has-bg how-it-works-section w-full relative bg-dot-grid section-fade-top section-fade-bottom py-20 md:py-28">
        <div className="max-w-7xl mx-auto px-4 md:px-10">
        <div className="text-center mb-14">
          <span className="inline-block text-xs font-bold tracking-[0.2em] uppercase text-primary mb-3">
            How It Works
          </span>
          <h2 className="text-3xl md:text-5xl font-bold mb-4 text-foreground">
            Create in 3 Simple Step
            <span className="relative inline-block">
              s
              {landingTheme === 'christmas' && (
                <SantaHatAccent className="-top-3 md:-top-4 left-[75%] -translate-x-1/2 w-12 h-12 md:w-16 md:h-16" />
              )}
            </span>
          </h2>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
            From idea to your doorstep — designing custom products has never
            been easier
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 relative">
          {/* Connecting line (desktop only) */}
          <div className="hidden md:block absolute top-[52px] left-[calc(16.67%+32px)] right-[calc(16.67%+32px)] h-[2px] bg-gradient-to-r from-primary/30 via-primary/20 to-primary/30"></div>

          {[
            {
              step: "01",
              icon: (
                <svg
                  className="w-7 h-7"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01"
                  />
                </svg>
              ),
              title: "Choose & Design",
              description:
                "Pick a product and use our intuitive editor to upload art, add text, and customize colors",
            },
            {
              step: "02",
              icon: (
                <svg
                  className="w-7 h-7"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z"
                  />
                </svg>
              ),
              title: "We Print & Craft",
              description:
                "Our team prints your design on premium materials with industry-leading quality",
            },
            {
              step: "03",
              icon: (
                <svg
                  className="w-7 h-7"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M13 10V3L4 14h7v7l9-11h-7z"
                  />
                </svg>
              ),
              title: "Fast Delivery",
              description:
                "Receive your one-of-a-kind product at your door within days, not weeks",
            },
          ].map((feature, idx) => (
            <div
              key={idx}
              className="how-step-card group relative text-center"
              style={{ transitionDelay: `${idx * 180}ms` }}
            >
              {/* Step number circle */}
              <div className="relative mx-auto mb-6 w-[104px] h-[104px]">
                <div className="absolute inset-0 rounded-full bg-primary/5 group-hover:bg-primary/10 transition-colors duration-300"></div>
                <div className="absolute inset-3 rounded-full bg-card border-2 border-border group-hover:border-primary/50 shadow-sm group-hover:shadow-lg flex items-center justify-center text-primary transition-all duration-300">
                  {feature.icon}
                </div>
                <span className="absolute -top-1 -right-1 w-8 h-8 rounded-full bg-primary text-primary-foreground text-xs font-bold flex items-center justify-center shadow-md">
                  {feature.step}
                </span>
              </div>
              <h3 className="text-xl font-bold mb-2 text-foreground">
                {feature.title}
              </h3>
              <p className="text-muted-foreground leading-relaxed max-w-xs mx-auto text-sm">
                {feature.description}
              </p>
            </div>
          ))}
        </div>
        </div>
      </section>

      {/* Featured Categories */}
      <section className="scroll-reveal-section has-bg relative py-20 md:py-28 bg-background overflow-hidden">
        {/* Center fade effect */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[1400px] h-[1400px] bg-primary/[0.03] rounded-full blur-[120px]"></div>
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[900px] h-[900px] bg-primary/[0.05] rounded-full blur-[120px]"></div>
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[400px] h-[400px] bg-primary/[0.07] rounded-full blur-[100px]"></div>
        </div>
        <div className="max-w-7xl mx-auto px-4 md:px-10 relative z-10">
          <div className="text-center mb-6">
            <span className="inline-block text-xs font-bold tracking-[0.2em] uppercase text-primary mb-3">
              Collections
            </span>
            <h2 className="text-3xl md:text-5xl font-bold mb-4 text-foreground">
              Shop by Categor
              <span className="relative inline-block">
                y
                {landingTheme === 'christmas' && (
                  <SantaHatAccent className="-top-3 md:-top-4 left-[70%] -translate-x-1/2 w-12 h-12 md:w-16 md:h-16" />
                )}
              </span>
            </h2>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
              Browse by collection first, then slide through categories without visual overload
            </p>
          </div>

          {loading || categoryCount === 0 ? (
            <div className="flex items-center justify-center gap-4 sm:gap-8 md:gap-12 py-16 animate-pulse">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="flex flex-col items-center gap-4">
                  <div className="w-24 h-24 sm:w-32 sm:h-32 md:w-44 md:h-44 rounded-2xl bg-muted/50" />
                  <div className="h-3 w-16 rounded bg-muted/50" />
                </div>
              ))}
            </div>
          ) : (
            <div className="relative mx-auto max-w-[1400px]">
              {/* Large background category name watermark */}
              <div
                className="pointer-events-none absolute inset-0 flex items-end justify-center select-none z-0 px-4"
                aria-hidden="true"
              >
                <CategoryWatermark
                  key={showcaseCategories[activeCategoryIndex]?.name || ''}
                  name={showcaseCategories[activeCategoryIndex]?.name || ''}
                />
              </div>
              <div className="relative h-[380px] sm:h-[460px] md:h-[540px]">
                {categoryCardsWithData.map((card) => {
                  if (!card.category) {
                    return null;
                  }

                  const visual = getCardVisualState(card.position);
                  const isCenter = card.position === 0;
                  const isSide = Math.abs(card.position) === 1;
                  const isVisibleDesktop = Math.abs(card.position) <= 2;
                  const visibilityClass = isCenter
                    ? "flex"
                    : isVisibleDesktop
                      ? "hidden md:flex"
                      : "hidden";
                  const titleClass = isCenter
                    ? "mt-5 text-2xl md:text-4xl font-extrabold text-foreground tracking-tight"
                    : "mt-3 text-sm font-semibold text-muted-foreground";

                  return (
                    <Link
                      key={card.id}
                      to={`/category/${card.category.slug}`}
                      onClick={(event) => {
                        if (isCategorySliding) {
                          event.preventDefault();
                          return;
                        }

                        if (card.position === 0) {
                          // Allow default Link navigation for the active center card.
                          return;
                        }

                        event.preventDefault();

                        if (card.position > 0) {
                          handleSlideNext();
                          return;
                        }

                        if (card.position < 0) {
                          handleSlidePrev();
                        }
                      }}
                      className={`group absolute left-1/2 top-1/2 -translate-y-1/2 flex flex-col items-center w-[min(85vw,760px)] sm:w-[min(90vw,760px)] md:w-[min(96vw,760px)] px-4 sm:px-8 md:px-12 ${
                        isCategoryTeleporting
                          ? "transition-none"
                          : "transition-[transform,opacity,filter] duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
                      } will-change-transform ${visibilityClass} ${
                        isCategorySliding
                          ? "pointer-events-none"
                          : "pointer-events-auto"
                      }`}
                      style={{
                        transform: `translate3d(calc(-50% + ${visual.x}px), -50%, 0) scale(${visual.scale})`,
                        opacity: visual.opacity,
                        filter: `blur(${visual.blur}px)`,
                        zIndex: visual.zIndex,
                      }}
                      aria-label={`Browse ${card.category.name}`}
                    >
                      <div
                        className={`pointer-events-none absolute bottom-[26px] left-1/2 -translate-x-1/2 rounded-full bg-black/25 blur-2xl transition-all duration-300 ${
                          isCenter
                            ? "h-10 w-72 sm:w-80 md:w-[26rem] opacity-100"
                            : "h-8 w-52 opacity-55"
                        }`}
                      ></div>
                      <img
                        src={getCategoryImage(
                          card.category.slug,
                          "category",
                          card.category.image_url,
                        )}
                        alt={card.category.name}
                        className={`block w-full object-contain rounded-2xl ${
                          isCenter
                            ? ""
                            : "opacity-60 grayscale-[20%]"
                        }`}
                        style={{ maxHeight: "450px", backgroundColor: "transparent" }}
                        loading="lazy"
                      />
                      <h3 className={`${titleClass} text-center`}>
                        {card.category.name}
                      </h3>
                      {isSide && (
                        <span className="text-xs text-muted-foreground/80 mt-1 tracking-wide uppercase">
                          Preview
                        </span>
                      )}
                    </Link>
                  );
                })}

                <button
                  type="button"
                  onClick={handleSlidePrev}
                  disabled={categoryCount <= 1 || isCategorySliding}
                  className="absolute left-0 md:left-4 top-1/2 -translate-y-1/2 size-11 rounded-full border border-border bg-background/90 text-foreground hover:border-primary hover:text-primary disabled:opacity-40 disabled:cursor-not-allowed transition-all flex items-center justify-center z-30"
                  aria-label="Previous categories"
                  title="Previous categories"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>

                <button
                  type="button"
                  onClick={handleSlideNext}
                  disabled={categoryCount <= 1 || isCategorySliding}
                  className="absolute right-0 md:right-4 top-1/2 -translate-y-1/2 size-11 rounded-full border border-border bg-background/90 text-foreground hover:border-primary hover:text-primary disabled:opacity-40 disabled:cursor-not-allowed transition-all flex items-center justify-center z-30"
                  aria-label="Next categories"
                  title="Next categories"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>

              <p className="text-sm text-muted-foreground text-center mt-12">
                Showing {currentCategoryNumber} of {categoryCount} categories
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Featured: Trending row + Sample Designs row, one shared section */}
      <section className="scroll-reveal-section has-bg w-full bg-background py-20 md:py-28 section-fade-top section-fade-bottom">
        <div className="max-w-7xl mx-auto px-4 md:px-10">
        <span className="inline-block text-xs font-bold tracking-[0.2em] uppercase text-primary mb-3">
          Featured
        </span>

        {/* Row 1: Trending */}
        <div id="featured-products">
        <div className="flex items-end justify-between mb-6">
          <div>
            <h2 className="text-3xl md:text-5xl font-bold text-foreground mb-2 flex items-center gap-3">
              {trendingSectionTitle}
              <Flame className="w-7 h-7 text-red-500" />
            </h2>
            <p className="text-muted-foreground text-lg">
              {trendingSectionSubtitle}
            </p>
          </div>
          <Link
            to="/category/all"
            className="hidden sm:flex items-center gap-2 px-5 py-2.5 rounded-full border border-border text-sm text-foreground font-semibold hover:border-primary hover:text-primary transition-all duration-300 group"
          >
            View All
            <svg
              className="w-5 h-5 group-hover:translate-x-1 transition-transform"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M17 8l4 4m0 0l-4 4m4-4H3"
              />
            </svg>
          </Link>
        </div>
        {loading || !featuredTrendingProduct ? (
          <div className="mx-auto w-full max-w-[1220px] space-y-4">
            <div className="rounded-2xl border border-border/50 bg-background/60 p-4 md:p-6 backdrop-blur-md animate-pulse">
              <div className="grid grid-cols-1 xl:grid-cols-[1.2fr_1fr] gap-10">
                <div className="h-[320px] md:h-[420px] rounded-[1.75rem] bg-muted/40"></div>
                <div className="space-y-4">
                  <div className="h-3 w-20 bg-muted/50 rounded"></div>
                  <div className="h-10 w-72 bg-muted/50 rounded"></div>
                  <div className="h-5 w-56 bg-muted/50 rounded"></div>
                  <div className="h-7 w-36 bg-muted/50 rounded"></div>
                  <div className="h-4 w-full bg-muted/50 rounded"></div>
                  <div className="h-4 w-full bg-muted/50 rounded"></div>
                  <div className="h-4 w-11/12 bg-muted/50 rounded"></div>
                  <div className="h-11 w-40 bg-muted/50 rounded"></div>
                </div>
              </div>
            </div>
            <div className="hidden sm:grid grid-cols-2 sm:grid-cols-4 gap-3 animate-pulse">
              {[1, 2, 3, 4].map((item) => (
                <div key={item} className="h-24 bg-muted/40 rounded-xl"></div>
              ))}
            </div>
          </div>
        ) : (
          <div className="mx-auto w-full max-w-[1220px] space-y-4">
            <div className="relative overflow-hidden rounded-2xl border border-border/50 bg-background/60 p-4 md:p-6 backdrop-blur-md shadow-sm hover:shadow-xl transition-shadow duration-500">
              {isFeaturedMostSold && (
                <div className="absolute left-0 top-0 bg-red-600 px-6 py-2.5 text-sm font-bold uppercase tracking-[0.08em] text-white">
                  Most Sold Item
                </div>
              )}
              <div className="grid grid-cols-1 xl:grid-cols-[1.2fr_1fr] gap-4 xl:gap-5 items-center min-w-0">
              <div className="relative">
              <button
                type="button"
                onClick={(e) => { e.preventDefault(); void handleToggleWishlist(featuredTrendingProduct); }}
                disabled={isTrendingSwapping || togglingWishlistProductId === featuredTrendingProduct.id}
                className={`xl:hidden absolute top-2 right-2 z-10 h-9 w-9 rounded-full border-2 bg-background/80 backdrop-blur-sm flex items-center justify-center transition-all duration-300 shadow disabled:opacity-60 disabled:cursor-not-allowed ${isInWishlist(parseInt(featuredTrendingProduct.id, 10)) ? "border-red-500 text-red-500" : "border-border text-foreground hover:border-red-500 hover:text-red-500"}`}
                aria-label={isInWishlist(parseInt(featuredTrendingProduct.id, 10)) ? "Remove from wishlist" : "Add to wishlist"}
              >
                <Heart className={`h-4 w-4 transition-all duration-300 ${isInWishlist(parseInt(featuredTrendingProduct.id, 10)) ? "fill-red-500 scale-110" : ""}`} />
              </button>
              <Link
                to={`/product/${featuredTrendingProduct.slug}`}
                className="group relative flex items-end justify-center h-[200px] md:h-[280px] min-w-0"
                style={{
                  animation: isTrendingEntering
                    ? `fadeIn ${TRENDING_SWAP_IN_MS}ms ease-out`
                    : "fadeIn 0.45s ease-out",
                }}
              >
                <div className="absolute bottom-2 left-1/2 -translate-x-1/2 w-[40%] h-4 bg-black/15 blur-[10px] rounded-full"></div>
                {featuredTrendingProduct.image ? (
                  <img
                    src={featuredTrendingProduct.image}
                    alt={featuredTrendingProduct.name}
                    className={`h-[180px] md:h-[260px] w-full max-w-[640px] object-contain drop-shadow-[0_8px_12px_rgba(0,0,0,0.14)] transition-[opacity,transform,filter] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03] ${
                      isTrendingSwapping
                        ? `${trendingSwapDirection === "left" ? "-translate-x-5" : "translate-x-5"} opacity-0 blur-[1px]`
                        : "translate-x-0 opacity-100 blur-0"
                    }`}
                    style={{ transitionDuration: `${TRENDING_SWAP_OUT_MS}ms` }}
                  />
                ) : (
                  <div className="h-[180px] md:h-[260px] w-full max-w-[640px] flex items-center justify-center">
                    <span className="text-7xl font-black text-primary/30">
                      {featuredTrendingProduct.name.charAt(0)}
                    </span>
                  </div>
                )}
              </Link>
              </div>

              <div
                key={featuredTrendingProduct.id}
                className={`min-w-0 space-y-3 transition-[opacity,transform] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  isTrendingSwapping
                    ? `${trendingSwapDirection === "left" ? "translate-x-5" : "-translate-x-5"} opacity-0`
                    : "translate-x-0 opacity-100"
                }`}
                style={{
                  animation: isTrendingEntering
                    ? `fadeIn ${TRENDING_SWAP_IN_MS}ms ease-out`
                    : "fadeIn 0.3s ease-out",
                  transitionDuration: `${TRENDING_SWAP_OUT_MS}ms`,
                }}
              >
                <h3 className="text-2xl md:text-3xl leading-tight font-bold text-foreground">
                  {featuredTrendingProduct.name}
                </h3>
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <p className="text-xl md:text-2xl font-bold text-foreground">
                    ₱{Number(featuredTrendingProduct.price || 0).toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </p>
                  <p className="text-sm font-medium text-muted-foreground">
                    Free shipping on orders over P1000
                  </p>
                </div>

                <p className="text-muted-foreground leading-relaxed text-sm md:text-base max-w-xl line-clamp-2 md:line-clamp-3">
                  {featuredTrendingProduct.description || "No description available for this product yet."}
                </p>

                <div className="flex items-center gap-3 text-sm">
                  <span className="inline-flex items-center rounded-md bg-muted px-3 py-1.5 font-semibold text-foreground">
                    {(featuredTrendingProduct.totalSold ?? 0).toLocaleString()} Sold
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-foreground font-medium">
                    <svg className="w-4 h-4 fill-yellow-400" viewBox="0 0 20 20">
                      <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                    </svg>
                    {Math.max(0, featuredTrendingProduct.rating || 0).toFixed(1)}
                  </span>
                </div>

                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => void handleCheckoutNow(featuredTrendingProduct)}
                    disabled={isTrendingSwapping || addingProductIds.has(featuredTrendingProduct.id)}
                    className="flex-1 min-w-0 h-10 px-3 rounded-full border border-foreground/20 bg-background text-foreground text-sm font-semibold hover:bg-muted transition-colors disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    Buy Now
                  </button>
                  <button
                    type="button"
                    onClick={(event) => void handleAddToCart(event, featuredTrendingProduct)}
                    disabled={featuredProductCartStatus?.addDisabled}
                    title={featuredProductCartStatus?.buttonTitle}
                    className="flex-1 min-w-0 h-10 px-3 rounded-full bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90 transition-colors disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    Add to cart
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleToggleWishlist(featuredTrendingProduct)}
                    disabled={isTrendingSwapping || togglingWishlistProductId === featuredTrendingProduct.id}
                    className={`hidden xl:flex flex-shrink-0 h-10 w-10 rounded-full border-2 items-center justify-center transition-all duration-300 shadow disabled:opacity-60 disabled:cursor-not-allowed ${isInWishlist(parseInt(featuredTrendingProduct.id, 10)) ? "border-red-500 text-red-500 bg-red-50 dark:bg-red-900/20" : "border-border text-foreground hover:border-red-500 hover:text-red-500"}`}
                    aria-label={isInWishlist(parseInt(featuredTrendingProduct.id, 10)) ? "Remove from wishlist" : "Add to wishlist"}
                  >
                    <Heart className={`h-4 w-4 transition-all duration-300 ${isInWishlist(parseInt(featuredTrendingProduct.id, 10)) ? "fill-red-500 scale-110" : ""}`} />
                  </button>
                </div>

                {featuredProductCartStatus?.statusText && (
                  <p className="text-xs font-medium text-amber-600 dark:text-amber-400">
                    {featuredProductCartStatus.statusText}
                  </p>
                )}
              </div>
            </div>
            </div>

            {trendingThumbnails.length > 0 && (
              <div className="hidden sm:grid grid-cols-2 sm:grid-cols-4 gap-3">
                {trendingThumbnails.map((product, idx) => {
                  const isBusy = isTrendingSwapping || addingProductIds.has(product.id);
                  const isSwapTarget =
                    isTrendingSwapping && trendingSwapTargetId === product.id;

                  return (
                    <button
                      key={`trending-thumb-${idx}`}
                      type="button"
                      disabled={isBusy}
                      onClick={() => swapTrendingProducts(product.id)}
                      className={`group relative h-20 sm:h-24 pb-2 flex items-end justify-center transition-[transform,opacity,filter] ease-[cubic-bezier(0.22,1,0.36,1)] disabled:opacity-70 disabled:cursor-not-allowed ${
                        isSwapTarget
                          ? `${trendingSwapDirection === "left" ? "translate-x-5" : "-translate-x-5"} opacity-0 blur-[1px]`
                          : "translate-x-0 opacity-100 blur-0"
                      }`}
                      style={{ transitionDuration: `${TRENDING_SWAP_OUT_MS}ms` }}
                    >
                      {product.image ? (
                        <img
                          src={product.image}
                          alt={product.name}
                          className="relative z-20 h-full max-h-[90px] w-auto max-w-full object-contain drop-shadow-[0_8px_10px_rgba(0,0,0,0.14)] transition-transform duration-300 group-hover:scale-105"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center relative z-20">
                          <span className="text-3xl font-black text-primary/30">
                            {product.name.charAt(0)}
                          </span>
                        </div>
                      )}
                      <div className="absolute left-1/2 -translate-x-1/2 bottom-0 w-12 sm:w-14 h-3 rounded-full bg-black/20 blur-[6px] opacity-80"></div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
        </div>

        {/* Row divider + Row 2: Sample Designs */}
        {sampleDesigns.length > 0 && (
          <div className="mt-16 pt-16 md:mt-20 md:pt-20 border-t border-border/60">
            <div className="mb-6">
              <h3 className="text-3xl md:text-5xl font-bold text-foreground mb-2 flex items-center gap-3">
                <span>
                  Sample Design
                  <span className="relative inline-block">
                    s
                    {landingTheme === 'christmas' && (
                      <SantaHatAccent className="-top-3 md:-top-4 left-[70%] -translate-x-1/2 w-12 h-12 md:w-16 md:h-16" />
                    )}
                  </span>
                </span>
                <Palette className="w-7 h-7 text-primary" />
              </h3>
              <p className="text-muted-foreground text-lg">
                Real designs crafted on our actual products — get inspired, then
                make your own
              </p>
            </div>

            {featuredSampleDesign && (
              <div className="mx-auto w-full max-w-[1220px] space-y-4">
                <div className="relative overflow-hidden rounded-2xl border border-border/50 bg-background/60 p-4 md:p-6 backdrop-blur-md shadow-sm hover:shadow-xl transition-shadow duration-500">
                  <div className="grid grid-cols-1 xl:grid-cols-[1.2fr_1fr] gap-4 xl:gap-5 items-center min-w-0">
                    <div className="relative">
                      {featuredSampleDesign.product_slug ? (
                        <Link
                          to={`/product/${featuredSampleDesign.product_slug}`}
                          className="group relative block h-[200px] md:h-[280px] w-full overflow-hidden rounded-[1.75rem]"
                        >
                          <img
                            src={featuredSampleDesign.image_url}
                            alt={featuredSampleDesign.title}
                            className={`h-full w-full object-cover transition-[opacity,transform,filter] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03] ${
                              isSampleSwapping
                                ? `${sampleSwapDirection === "left" ? "-translate-x-5" : "translate-x-5"} opacity-0 blur-[1px]`
                                : "translate-x-0 opacity-100 blur-0"
                            }`}
                            style={{ transitionDuration: `${TRENDING_SWAP_OUT_MS}ms` }}
                          />
                        </Link>
                      ) : (
                        <div className="relative block h-[200px] md:h-[280px] w-full overflow-hidden rounded-[1.75rem]">
                          <img
                            src={featuredSampleDesign.image_url}
                            alt={featuredSampleDesign.title}
                            className={`h-full w-full object-cover transition-[opacity,transform,filter] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                              isSampleSwapping
                                ? `${sampleSwapDirection === "left" ? "-translate-x-5" : "translate-x-5"} opacity-0 blur-[1px]`
                                : "translate-x-0 opacity-100 blur-0"
                            }`}
                            style={{ transitionDuration: `${TRENDING_SWAP_OUT_MS}ms` }}
                          />
                        </div>
                      )}
                    </div>

                    <div
                      key={featuredSampleDesign.id || featuredSampleDesign.title}
                      className={`min-w-0 space-y-3 transition-[opacity,transform] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                        isSampleSwapping
                          ? `${sampleSwapDirection === "left" ? "translate-x-5" : "-translate-x-5"} opacity-0`
                          : "translate-x-0 opacity-100"
                      }`}
                      style={{
                        animation: isSampleEntering
                          ? `fadeIn ${TRENDING_SWAP_IN_MS}ms ease-out`
                          : "fadeIn 0.3s ease-out",
                        transitionDuration: `${TRENDING_SWAP_OUT_MS}ms`,
                      }}
                    >
                      <h4 className="text-2xl md:text-3xl leading-tight font-bold text-foreground">
                        {featuredSampleDesign.title}
                      </h4>
                      {featuredSampleDesign.description && (
                        <p className="text-muted-foreground leading-relaxed text-sm md:text-base max-w-xl line-clamp-2 md:line-clamp-3">
                          {featuredSampleDesign.description}
                        </p>
                      )}

                      <div className="flex items-center gap-2 pt-2">
                        {featuredSampleDesign.product_slug && (
                          <Link
                            to={`/product/${featuredSampleDesign.product_slug}`}
                            className="flex-1 min-w-0 h-10 px-3 rounded-full border border-foreground/20 bg-background text-foreground text-sm font-semibold hover:bg-muted transition-colors flex items-center justify-center whitespace-nowrap"
                          >
                            View Product
                          </Link>
                        )}
                        <Link
                          to="/design"
                          className="flex-1 min-w-0 h-10 px-3 rounded-full bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90 transition-colors flex items-center justify-center whitespace-nowrap"
                        >
                          Create Your Own Design
                        </Link>
                      </div>
                    </div>
                  </div>
                </div>

                {sampleDesignThumbnails.length > 0 && (
                  <div className="hidden sm:grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {sampleDesignThumbnails.map((sample, idx) => {
                      const originalIndex = idx + 1;
                      const isSwapTarget =
                        isSampleSwapping && sampleSwapTargetIndex === originalIndex;

                      return (
                        <button
                          key={sample.id || `sample-thumb-${originalIndex}`}
                          type="button"
                          disabled={isSampleSwapping}
                          onClick={() => swapSampleDesigns(originalIndex)}
                          className={`group relative h-20 sm:h-24 overflow-hidden rounded-xl transition-[transform,opacity,filter] ease-[cubic-bezier(0.22,1,0.36,1)] disabled:opacity-70 disabled:cursor-not-allowed ${
                            isSwapTarget
                              ? `${sampleSwapDirection === "left" ? "translate-x-5" : "-translate-x-5"} opacity-0 blur-[1px]`
                              : "translate-x-0 opacity-100 blur-0"
                          }`}
                          style={{ transitionDuration: `${TRENDING_SWAP_OUT_MS}ms` }}
                        >
                          <img
                            src={sample.image_url}
                            alt={sample.title}
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
        </div>
      </section>

      {/* Testimonials Section */}
      <section className="scroll-reveal-section has-bg relative py-20 md:py-28 overflow-hidden bg-dot-grid section-fade-top section-fade-bottom">
        {/* Decorative elements */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute top-1/4 left-0 w-64 h-64 bg-primary/[0.09] rounded-full blur-3xl"></div>
          <div className="absolute bottom-1/4 right-0 w-96 h-96 bg-primary/[0.07] rounded-full blur-3xl"></div>
          <div className="absolute top-2/3 left-1/3 w-72 h-72 bg-primary/[0.05] rounded-full blur-3xl"></div>
        </div>

        <div className="max-w-7xl mx-auto px-4 md:px-10 relative z-10">
          {loading ? (
            <div className="animate-pulse">
              <div className="text-center mb-12 max-w-3xl mx-auto">
                <div className="h-10 w-64 rounded-full bg-muted/50 mx-auto mb-6" />
                <div className="h-10 w-96 bg-muted/50 rounded-lg mx-auto mb-4" />
                <div className="h-5 w-80 bg-muted/40 rounded mx-auto" />
              </div>
              <div className="flex gap-6 overflow-hidden mb-14">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="w-[360px] h-[260px] rounded-2xl bg-muted/50 flex-shrink-0" />
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 max-w-5xl mx-auto">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-28 rounded-2xl bg-muted/50" />
                ))}
              </div>
            </div>
          ) : testimonialItems.length > 0 ? (
            <>
              {/* Section Header */}
              <div className="text-center mb-12 max-w-3xl mx-auto">
                <div className="inline-flex items-center gap-2.5 px-5 py-2.5 rounded-full bg-gradient-to-r from-primary/10 to-primary/5 border border-primary/20 mb-6 shadow-sm">
                  <div className="flex gap-0.5">
                    {[...Array(5)].map((_, i) => (
                      <svg
                        key={i}
                        className="w-4 h-4 fill-yellow-400"
                        viewBox="0 0 20 20"
                      >
                        <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                      </svg>
                    ))}
                  </div>
                  <span className="text-sm font-semibold text-foreground">
                    {averageRatingLabel} out of 5
                  </span>
                  <span className="text-xs text-muted-foreground">•</span>
                  <span className="text-sm text-muted-foreground">
                    {reviewCountLabel} reviews
                  </span>
                </div>

                <h2 className="text-3xl md:text-4xl lg:text-5xl font-bold mb-4 text-foreground tracking-tight">
                  Loved by Thousands of{" "}
                  <span className="text-primary">Customers</span>
                </h2>
                <p className="text-base md:text-lg text-muted-foreground leading-relaxed">
                  Don't just take our word for it — hear from customers who've
                  transformed their ideas into reality
                </p>
              </div>

              {/* Testimonial Loop */}
              <div
                className="relative mb-14"
                style={{
                  ["--testimonialloop-fadeColor" as string]:
                    "hsl(var(--background))",
                }}
              >
                <div style={{ height: "280px" }} className="flex items-center">
                  <TestimonialLoop
                    testimonials={testimonialItems.map((testimonial) => ({
                      node: (
                        <div className="group relative bg-card backdrop-blur-sm rounded-2xl border border-border/60 hover:border-primary/40 p-6 transition-all duration-500 w-[360px] h-[260px] flex flex-col shadow-sm hover:shadow-xl hover:-translate-y-1">
                          {/* Gradient overlay on hover */}
                          <div className="absolute inset-0 bg-gradient-to-br from-primary/[0.02] via-transparent to-primary/[0.02] opacity-0 group-hover:opacity-100 transition-opacity duration-500 rounded-2xl pointer-events-none"></div>

                          {/* Subtle pattern overlay */}
                          <div
                            className="absolute inset-0 opacity-[0.015] rounded-2xl pointer-events-none"
                            style={{
                              backgroundImage:
                                "radial-gradient(circle at 1px 1px, currentColor 1px, transparent 0)",
                              backgroundSize: "24px 24px",
                            }}
                          ></div>

                          {/* Rating stars with background */}
                          <div className="flex items-center gap-0.5 mb-4 relative z-10">
                            <div className="flex gap-0.5 px-2 py-1 rounded-md bg-yellow-400/10">
                              {[...Array(testimonial.rating)].map((_, i) => (
                                <svg
                                  key={i}
                                  className="w-4 h-4 fill-yellow-400 drop-shadow-sm"
                                  viewBox="0 0 20 20"
                                >
                                  <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                                </svg>
                              ))}
                            </div>
                          </div>

                          {/* Testimonial text */}
                          <p className="text-foreground/85 mb-5 leading-relaxed relative z-10 text-[13px] flex-grow overflow-hidden font-medium">
                            <span className="line-clamp-4">
                              "{testimonial.text}"
                            </span>
                          </p>

                          {/* Author info with refined styling */}
                          <div className="flex items-center gap-3 relative z-10 mt-auto pt-4 border-t border-border/40">
                            <div className="relative flex-shrink-0">
                              <img
                                src={testimonial.avatar}
                                alt={testimonial.name}
                                className="w-10 h-10 rounded-full object-cover ring-2 ring-background shadow-md"
                                style={{ height: "40px", width: "40px" }}
                              />
                              <div className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 bg-green-500 rounded-full border-2 border-background"></div>
                            </div>
                            <div className="overflow-hidden min-w-0 flex-1">
                              <p className="font-semibold text-foreground text-[13px] truncate leading-tight mb-0.5">
                                {testimonial.name}
                              </p>
                              <p className="text-[11px] text-muted-foreground truncate leading-tight">
                                {testimonial.role}
                              </p>
                            </div>
                            <svg
                              className="w-5 h-5 text-primary/20 flex-shrink-0"
                              fill="currentColor"
                              viewBox="0 0 24 24"
                            >
                              <path d="M14.017 21v-7.391c0-5.704 3.731-9.57 8.983-10.609l.995 2.151c-2.432.917-3.995 3.638-3.995 5.849h4v10h-9.983zm-14.017 0v-7.391c0-5.704 3.748-9.57 9-10.609l.996 2.151c-2.433.917-3.996 3.638-3.996 5.849h3.983v10h-9.983z" />
                            </svg>
                          </div>
                        </div>
                      ),
                      title: testimonial.name,
                      ariaLabel: `Testimonial from ${testimonial.name}, ${testimonial.role}`,
                    }))}
                    speed={40}
                    direction="right"
                    itemHeight={260}
                    gap={24}
                    hoverSpeed={0}
                    ariaLabel="Customer testimonials"
                  />
                </div>
              </div>
            </>
          ) : null}

          {/* Trust indicators with refined design */}
          <div ref={trustStatsRef} className="grid grid-cols-1 sm:grid-cols-3 gap-6 max-w-5xl mx-auto">
            {[
              {
                show: storefrontSettings?.trust_stats_overrides?.show_happy_customers !== false,
                icon: (
                  <svg
                    className="w-6 h-6"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                    />
                  </svg>
                ),
                value: animatedCustomersLabel,
                label: "Happy Customers",
                description: "Worldwide",
                color: "from-emerald-500/10 to-green-500/5",
                iconBg:
                  "bg-emerald-500/10 group-hover:bg-emerald-500 group-hover:text-white",
              },
              {
                show: storefrontSettings?.trust_stats_overrides?.show_average_rating !== false,
                icon: (
                  <svg
                    className="w-6 h-6"
                    fill="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z" />
                  </svg>
                ),
                value: animatedRatingLabel,
                label: "Average Rating",
                description: `From ${reviewCountLabel} reviews`,
                color: "from-amber-500/10 to-yellow-500/5",
                iconBg:
                  "bg-amber-500/10 group-hover:bg-amber-500 group-hover:text-white",
              },
              {
                show: storefrontSettings?.trust_stats_overrides?.show_products_created !== false,
                icon: (
                  <svg
                    className="w-6 h-6"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z"
                    />
                  </svg>
                ),
                value: animatedProductsLabel,
                label: "Products Created",
                description: "And counting",
                color: "from-purple-500/10 to-pink-500/5",
                iconBg:
                  "bg-purple-500/10 group-hover:bg-purple-500 group-hover:text-white",
              },
            ].filter((stat) => stat.show).map((stat, idx) => (
              <div
                key={idx}
                className="stagger-item group relative overflow-hidden rounded-2xl bg-card backdrop-blur-sm border border-border/60 hover:border-primary/40 p-6 transition-all duration-500 hover:shadow-lg hover:-translate-y-1"
              >
                <div
                  className={`absolute inset-0 bg-gradient-to-br ${stat.color} opacity-0 group-hover:opacity-100 transition-opacity duration-500`}
                ></div>
                <div className="relative z-10 flex items-start gap-4">
                  <div
                    className={`w-12 h-12 rounded-xl ${stat.iconBg} flex items-center justify-center text-current transition-all duration-500 flex-shrink-0 shadow-sm`}
                  >
                    {stat.icon}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-3xl font-bold text-foreground mb-1 leading-none">
                      {stat.value}
                    </p>
                    <p className="text-sm font-semibold text-foreground mb-0.5">
                      {stat.label}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {stat.description}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="scroll-reveal-section w-full py-20 md:py-28">
        <div className="max-w-7xl mx-auto px-4 md:px-10">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 px-8 py-16 md:px-16 md:py-20 text-center">
          {/* Decorative elements */}
          <div className="absolute inset-0 pointer-events-none overflow-hidden">
            <div className="absolute -top-24 -left-24 w-64 h-64 bg-blue-500/15 rounded-full blur-3xl"></div>
            <div className="absolute -bottom-24 -right-24 w-80 h-80 bg-purple-500/10 rounded-full blur-3xl"></div>
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-white/[0.02] rounded-full"></div>
          </div>
          <div className="relative z-10 max-w-2xl mx-auto">
            <h2 className="text-3xl md:text-4xl lg:text-5xl font-bold text-white mb-4 leading-tight">
              Ready to Create Something Amazing?
            </h2>
            <p className="text-slate-300 text-lg mb-8 leading-relaxed">
              Join thousands of creators who are turning their ideas into custom
              products. Start designing for free today.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-4">
              <Link
                to="/design"
                className="h-14 px-10 flex items-center justify-center rounded-full bg-primary text-primary-foreground font-bold hover:opacity-90 hover:shadow-lg hover:shadow-primary/40 hover:scale-105 transition-all duration-300 text-base"
              >
                Start Designing Free
              </Link>
              <Link
                to="/category/all"
                className="h-14 px-10 flex items-center justify-center rounded-full border-2 border-slate-500/40 text-white font-semibold hover:bg-white/10 hover:border-slate-400/60 transition-all duration-300 text-base"
              >
                Browse Products
              </Link>
            </div>
          </div>
        </div>

        {/* Also Available On — brands strip */}
        <div className="mt-12 pt-8 border-t border-border/30">
          <p className="text-center text-xs font-semibold tracking-[0.2em] uppercase text-muted-foreground mb-5">
            Also Available On
          </p>
          <div
            className="relative"
            style={{
              ["--testimonialloop-fadeColor" as string]: "hsl(var(--background))",
            }}
          >
            <div className="mx-auto w-full max-w-[700px] overflow-hidden flex items-center h-[48px]">
              <TestimonialLoop
                testimonials={[
                  ...mockBrands,
                  ...mockBrands,
                ].map((brand) => ({
                  node: (
                    <a
                      href={brand.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Visit ${brand.name}`}
                      className="flex items-center justify-center w-28 h-10 mx-5 transition-all duration-300 hover:scale-105"
                    >
                      <img
                        src={brand.logo}
                        alt={brand.name}
                        className="w-20 h-9 object-contain opacity-50 grayscale hover:grayscale-0 hover:opacity-100 transition-all duration-300"
                        loading="lazy"
                      />
                    </a>
                  ),
                  title: brand.name,
                  ariaLabel: `Visit ${brand.name} (${brand.url})`,
                }))}
                speed={20}
                direction="left"
                itemHeight={48}
                gap={36}
                hoverSpeed={20}
                ariaLabel="Also available on these platforms"
              />
            </div>
          </div>
        </div>
        </div>
      </section>

      <Footer />
      <ScrollToTopButton />
      <QuickAddSheet product={quickAddProduct} onClose={() => setQuickAddProduct(null)} />
    </div>
  );
};

export default Home;
