import React, { useRef, useEffect } from "react";

interface CardInteractionWrapperProps {
  children: React.ReactNode;
  className?: string;
}

export function CardInteractionWrapper({
  children,
  className = "",
}: CardInteractionWrapperProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const card = cardRef.current;
    const glow = glowRef.current;

    if (!card || !glow) return;

    const handleMouseMove = (e: MouseEvent) => {
      const rect = card.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      const centerX = rect.width / 2;
      const centerY = rect.height / 2;

      const rotateX = (y - centerY) / 10;
      const rotateY = (centerX - x) / 10;

      card.style.transform = `perspective(1000px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) translateZ(20px)`;

      glow.style.background = `
        radial-gradient(
          600px circle at ${x}px ${y}px,
          rgba(var(--primary-rgb, 59, 130, 246), 0.1),
          transparent 40%
        )
      `;
    };

    const handleMouseLeave = () => {
      card.style.transform = "";
      glow.style.background = "";
    };

    const handleMouseEnter = () => {
      card.style.transition = "none";
      glow.style.opacity = "1";
    };

    const handleMouseLeaveTransition = () => {
      card.style.transition = "transform 0.5s ease-out";
      glow.style.opacity = "0";
    };

    card.addEventListener("mousemove", handleMouseMove);
    card.addEventListener("mouseenter", handleMouseEnter);
    card.addEventListener("mouseleave", handleMouseLeave);
    card.addEventListener("mouseleave", handleMouseLeaveTransition);

    return () => {
      card.removeEventListener("mousemove", handleMouseMove);
      card.removeEventListener("mouseenter", handleMouseEnter);
      card.removeEventListener("mouseleave", handleMouseLeave);
      card.removeEventListener("mouseleave", handleMouseLeaveTransition);
    };
  }, []);

  return (
    <div className={`relative ${className}`}>
      <div
        ref={glowRef}
        className="absolute inset-0 opacity-0 transition-opacity duration-300 pointer-events-none rounded-2xl"
        style={{ zIndex: -1 }}
      />
      <div ref={cardRef} className="relative">
        {children}
      </div>
    </div>
  );
}
