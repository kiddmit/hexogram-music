import React from 'react';

/**
 * Oshi no Ko–inspired 6-pointed luminous star logo for Hexogram Music.
 * Features razor-sharp 6-ray geometry, radiant glow halo, contrasting dark inner star,
 * and a crystalline pinpoint sparkle at the center.
 */
export function HexogramLogo({ size = 38, isPlaying = false, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`${isPlaying ? 'animate-star-pulse' : ''} ${className}`}
      aria-label="Hexogram Music Logo"
    >
      <defs>
        <radialGradient id="hexHalo" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="var(--accent-1, #ec4899)" stopOpacity="0.85" />
          <stop offset="45%" stopColor="var(--accent-2, #8b5cf6)" stopOpacity="0.45" />
          <stop offset="100%" stopColor="var(--accent-3, #06b6d4)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="hexOuterStar" x1="15%" y1="5%" x2="85%" y2="95%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="38%" stopColor="#fbcfe8" />
          <stop offset="72%" stopColor="var(--accent-1, #ec4899)" />
          <stop offset="100%" stopColor="var(--accent-2, #8b5cf6)" />
        </linearGradient>
        <linearGradient id="hexRing" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="rgba(255,255,255,0.75)" />
          <stop offset="50%" stopColor="var(--accent-1, #ec4899)" stopOpacity="0.65" />
          <stop offset="100%" stopColor="var(--accent-3, #06b6d4)" stopOpacity="0.8" />
        </linearGradient>
        <filter id="hexGlow" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="2.6" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Soft ambient iris glow */}
      <circle cx="60" cy="60" r="52" fill="url(#hexHalo)" opacity="0.55" />

      {/* Subtle glass iris ring */}
      <circle
        cx="60"
        cy="60"
        r="45"
        stroke="url(#hexRing)"
        strokeWidth="1.5"
        strokeOpacity="0.55"
        fill="rgba(10, 8, 22, 0.35)"
      />

      {/* Primary Oshi no Ko–style 6-pointed elongated star */}
      <path
        d="M60 4
           L66.8 45.2
           L107.5 31.5
           L73.2 60
           L107.5 88.5
           L66.8 74.8
           L60 116
           L53.2 74.8
           L12.5 88.5
           L46.8 60
           L12.5 31.5
           L53.2 45.2
           Z"
        fill="url(#hexOuterStar)"
        filter="url(#hexGlow)"
      />

      {/* Contrasting dark inner 6-pointed star (iconic star-eye depth) */}
      <path
        d="M60 28
           L63.8 51.8
           L86.5 44.2
           L67.6 60
           L86.5 75.8
           L63.8 68.2
           L60 92
           L56.2 68.2
           L33.5 75.8
           L52.4 60
           L33.5 44.2
           L56.2 51.8
           Z"
        fill="#080614"
        fillOpacity="0.82"
      />

      {/* Luminous inner core sparkle */}
      <path
        d="M60 47 L62.2 56.8 L71.5 53.5 L63.8 60 L71.5 66.5 L62.2 63.2 L60 73 L57.8 63.2 L48.5 66.5 L56.2 60 L48.5 53.5 L57.8 56.8 Z"
        fill="#ffffff"
      />
      <circle cx="60" cy="60" r="3.2" fill="#ffffff" />
    </svg>
  );
}
