import React, { useEffect, useRef } from 'react';
import type { ResolvedGameTheme } from '../games/types';

interface ThemeBackdropProps {
  theme: ResolvedGameTheme;
  reduceEffects: boolean;
}

interface AmbientParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  color: string;
  rotation: number;
  vr: number;
}

export const ThemeBackdrop: React.FC<ThemeBackdropProps> = ({ theme, reduceEffects }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (reduceEffects) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const width = 560;
    const height = 800;
    canvas.width = width;
    canvas.height = height;

    const pattern = theme.backgroundPattern;
    const isLight = theme.colorMode === 'light';

    const count =
      pattern === 'chalkboard' ? 24 : pattern === 'felt' ? 20 : pattern === 'wood' ? 18 : 16;
    const palette =
      pattern === 'felt'
        ? ['#EF4444', '#22C55E', '#EAB308', '#3B82F6']
        : pattern === 'wood'
          ? [isLight ? '#D97706' : '#FCD34D', isLight ? '#B45309' : '#F59E0B']
          : pattern === 'chalkboard'
            ? [isLight ? '#0F766E' : '#F8FAFC', isLight ? '#B45309' : '#FDE68A']
            : [isLight ? '#D97706' : '#FBBF24', isLight ? '#0D9488' : '#2DD4BF'];

    const particles: AmbientParticle[] = Array.from({ length: count }, (_, idx) => ({
      x: ((idx * 97) % 100) * (width / 100),
      y: ((idx * 61) % 100) * (height / 100),
      vx: pattern === 'chalkboard' ? 0.14 + (idx % 3) * 0.05 : ((idx % 5) - 2) * 0.07,
      vy:
        pattern === 'felt'
          ? 0.2 + (idx % 4) * 0.05
          : pattern === 'wood'
            ? -0.14 - (idx % 3) * 0.04
            : -0.09 + (idx % 3) * 0.04,
      size: pattern === 'felt' ? 3.5 + (idx % 3) * 1.4 : 1.7 + (idx % 3) * 0.9,
      alpha:
        pattern === 'chalkboard'
          ? isLight
            ? 0.18
            : 0.26
          : pattern === 'wood'
            ? isLight
              ? 0.2
              : 0.25
            : pattern === 'felt'
              ? isLight
                ? 0.22
                : 0.28
              : isLight
                ? 0.16
                : 0.2,
      color: palette[idx % palette.length],
      rotation: idx * 0.7,
      vr: pattern === 'felt' ? 0.012 : 0.004,
    }));

    const tick = () => {
      ctx.clearRect(0, 0, width, height);
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.rotation += p.vr;

        if (p.x > width + 10) p.x = -10;
        if (p.x < -10) p.x = width + 10;
        if (p.y > height + 10) p.y = -10;
        if (p.y < -10) p.y = height + 10;

        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;
        ctx.translate(p.x, p.y);
        if (pattern === 'felt') {
          ctx.rotate(p.rotation);
          ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.65);
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [theme.backgroundPattern, theme.colorMode, reduceEffects]);

  const isLight = theme.colorMode === 'light';
  const pattern = theme.backgroundPattern;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      style={{ background: theme.background }}
    >
      {/* Classic Slate Architectural Tabletop Backdrop (when game themes are disabled) */}
      {pattern === 'none' && (
        <>
          <svg className="absolute inset-0 w-full h-full opacity-85" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <pattern id="fog-slate-matrix" width="56" height="56" patternUnits="userSpaceOnUse">
                <path
                  d="M 56 0 L 0 0 0 56"
                  fill="none"
                  stroke={isLight ? 'rgba(15,23,42,0.06)' : 'rgba(255,255,255,0.045)'}
                  strokeWidth="1"
                />
                <circle
                  cx="28"
                  cy="28"
                  r="1.3"
                  fill={isLight ? 'rgba(217,119,6,0.18)' : 'rgba(251,191,36,0.18)'}
                />
                <circle
                  cx="0"
                  cy="0"
                  r="1.1"
                  fill={isLight ? 'rgba(13,148,136,0.18)' : 'rgba(45,212,191,0.16)'}
                />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#fog-slate-matrix)" />
          </svg>
          <div
            className="absolute inset-0"
            style={{
              background: isLight
                ? 'radial-gradient(circle at 50% 42%, transparent 45%, rgba(15,23,42,0.08) 100%)'
                : 'radial-gradient(circle at 50% 42%, transparent 40%, rgba(0,0,0,0.45) 100%)',
            }}
          />
        </>
      )}

      {/* Tic-Tac-Toe Chalkboard Studio Backdrop */}
      {pattern === 'chalkboard' && (
        <>
          <svg className="absolute inset-0 w-full h-full opacity-85" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <pattern id="fog-chalk-grid" width="84" height="84" patternUnits="userSpaceOnUse">
                <path
                  d="M 84 0 L 0 0 0 84"
                  fill="none"
                  stroke={isLight ? 'rgba(20,38,30,0.09)' : 'rgba(248,250,252,0.065)'}
                  strokeWidth="1"
                  strokeDasharray="5 6"
                />
                <path
                  d="M 0 42 H 84 M 42 0 V 84"
                  fill="none"
                  stroke={isLight ? 'rgba(15,118,110,0.05)' : 'rgba(110,231,183,0.04)'}
                  strokeWidth="0.75"
                />
                <circle
                  cx="21"
                  cy="21"
                  r="1.3"
                  fill={isLight ? 'rgba(180,83,9,0.14)' : 'rgba(253,230,138,0.18)'}
                />
                <path
                  d="M 61 60 L 67 66 M 67 60 L 61 66"
                  stroke={isLight ? 'rgba(15,118,110,0.12)' : 'rgba(110,231,183,0.13)'}
                  strokeWidth="1.2"
                  strokeLinecap="round"
                />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#fog-chalk-grid)" />
          </svg>
          {/* Chalkboard wooden rim inset frame & vignette */}
          <div
            className="absolute inset-3 sm:inset-5 rounded-3xl border pointer-events-none"
            style={{
              borderColor: isLight ? 'rgba(133, 94, 59, 0.22)' : 'rgba(253, 230, 138, 0.14)',
              boxShadow: isLight
                ? 'inset 0 0 80px rgba(20, 38, 30, 0.08)'
                : 'inset 0 0 110px rgba(0, 0, 0, 0.42)',
            }}
          />
        </>
      )}

      {/* Carrom Warm Wood Parlor Backdrop */}
      {pattern === 'wood' && (
        <>
          <svg className="absolute inset-0 w-full h-full opacity-85" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <pattern id="fog-wood-grain" width="160" height="52" patternUnits="userSpaceOnUse">
                <path
                  d="M0 10 Q40 4 80 10 T160 10 M0 25 Q40 31 80 25 T160 25 M0 40 Q45 35 90 40 T160 40"
                  fill="none"
                  stroke={isLight ? 'rgba(120,63,24,0.14)' : 'rgba(251,191,36,0.10)'}
                  strokeWidth="1.25"
                />
                <line
                  x1="0"
                  y1="51.2"
                  x2="160"
                  y2="51.2"
                  stroke={isLight ? 'rgba(92,45,16,0.10)' : 'rgba(0,0,0,0.34)'}
                  strokeWidth="1"
                />
                <circle
                  cx="36"
                  cy="26"
                  r="1.1"
                  fill={isLight ? 'rgba(146,64,14,0.12)' : 'rgba(251,191,36,0.13)'}
                />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#fog-wood-grain)" />
          </svg>
          {/* Parlor overhead lamp halo + brass frame border */}
          <div
            className={`absolute inset-x-0 -top-24 h-[440px] rounded-full blur-3xl ${
              !reduceEffects ? 'animate-lamp-glow' : ''
            }`}
            style={{
              background: isLight
                ? 'radial-gradient(circle, rgba(251,191,36,0.32) 0%, transparent 72%)'
                : 'radial-gradient(circle, rgba(251,191,36,0.22) 0%, transparent 72%)',
            }}
          />
          <div
            className="absolute inset-3 sm:inset-5 rounded-3xl border pointer-events-none"
            style={{
              borderColor: isLight ? 'rgba(146, 64, 14, 0.22)' : 'rgba(251, 191, 36, 0.16)',
              boxShadow: isLight
                ? 'inset 0 0 90px rgba(92, 45, 16, 0.12)'
                : 'inset 0 0 120px rgba(0, 0, 0, 0.56)',
            }}
          />
        </>
      )}

      {/* Ludo Tabletop Felt Lounge Backdrop */}
      {pattern === 'felt' && (
        <>
          <svg className="absolute inset-0 w-full h-full opacity-90" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <pattern id="fog-felt-weave" width="28" height="28" patternUnits="userSpaceOnUse">
                <path
                  d="M0 14 H28 M14 0 V28"
                  stroke={isLight ? 'rgba(15,118,110,0.11)' : 'rgba(167,243,208,0.085)'}
                  strokeWidth="1"
                />
                <path
                  d="M0 0 L28 28 M28 0 L0 28"
                  stroke={isLight ? 'rgba(15,118,110,0.045)' : 'rgba(255,255,255,0.03)'}
                  strokeWidth="0.7"
                />
                <circle
                  cx="7"
                  cy="7"
                  r="1"
                  fill={isLight ? 'rgba(15,118,110,0.14)' : 'rgba(255,255,255,0.09)'}
                />
                <circle
                  cx="21"
                  cy="21"
                  r="0.9"
                  fill={isLight ? 'rgba(15,118,110,0.11)' : 'rgba(167,243,208,0.08)'}
                />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#fog-felt-weave)" />
          </svg>
          {/* Tailored stitched felt perimeter */}
          <div
            className="absolute inset-3 sm:inset-5 rounded-3xl border border-dashed pointer-events-none"
            style={{
              borderColor: isLight ? 'rgba(15, 118, 110, 0.24)' : 'rgba(167, 243, 208, 0.18)',
              boxShadow: isLight
                ? 'inset 0 0 90px rgba(15, 81, 50, 0.11)'
                : 'inset 0 0 120px rgba(0, 0, 0, 0.52)',
            }}
          />
        </>
      )}

      {!reduceEffects && (
        <canvas
          ref={canvasRef}
          className="absolute inset-0 w-full h-full object-cover"
        />
      )}
    </div>
  );
};
