import React from 'react';
import type { GamePlugin } from '../games/types';
import { type ColorMode, resolveGameTheme } from '../themes';

interface ThemePreviewCardProps {
  game: GamePlugin<unknown>;
  themesEnabled: boolean;
  colorMode: ColorMode;
}

export const ThemePreviewCard: React.FC<ThemePreviewCardProps> = ({
  game,
  themesEnabled,
  colorMode,
}) => {
  const resolved = resolveGameTheme(game, themesEnabled, colorMode);

  return (
    <div
      className="w-16 h-12 rounded-xl overflow-hidden border shrink-0 flex items-center justify-center relative shadow-inner"
      style={{
        background: resolved.background,
        borderColor: resolved.borderStrong,
      }}
      aria-label={`${resolved.name} theme preview`}
    >
      {resolved.boardDecoration === 'chalkboard' ? (
        <svg viewBox="0 0 64 48" className="w-full h-full" aria-hidden="true">
          <rect
            x="4"
            y="4"
            width="56"
            height="40"
            rx="5"
            fill="#1D352B"
            stroke={resolved.previewFrame}
            strokeWidth="2.5"
          />
          <line x1="25" y1="10" x2="25" y2="38" stroke="rgba(255,255,255,0.45)" strokeWidth="1.4" strokeDasharray="3 2" />
          <line x1="39" y1="10" x2="39" y2="38" stroke="rgba(255,255,255,0.45)" strokeWidth="1.4" strokeDasharray="3 2" />
          <line x1="12" y1="19" x2="52" y2="19" stroke="rgba(255,255,255,0.45)" strokeWidth="1.4" strokeDasharray="3 2" />
          <line x1="12" y1="29" x2="52" y2="29" stroke="rgba(255,255,255,0.45)" strokeWidth="1.4" strokeDasharray="3 2" />
          <path d="M15 12 L21 17 M21 12 L15 17" stroke="#FDE68A" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="32" cy="24" r="3" fill="none" stroke="#6EE7B7" strokeWidth="1.8" />
        </svg>
      ) : resolved.boardDecoration === 'wood' ? (
        <svg viewBox="0 0 64 48" className="w-full h-full" aria-hidden="true">
          <rect
            x="6"
            y="4"
            width="52"
            height="40"
            rx="6"
            fill="#E7CAA2"
            stroke="#5C3419"
            strokeWidth="3.5"
          />
          <circle cx="11" cy="9" r="2.2" fill="#18120E" />
          <circle cx="53" cy="9" r="2.2" fill="#18120E" />
          <circle cx="11" cy="39" r="2.2" fill="#18120E" />
          <circle cx="53" cy="39" r="2.2" fill="#18120E" />
          <circle cx="32" cy="24" r="6.5" fill="none" stroke="#9A3412" strokeWidth="1" />
          <circle cx="32" cy="24" r="2.6" fill="#E11D48" />
          <circle cx="25" cy="32" r="2.5" fill="#FBBF24" stroke="#78350F" strokeWidth="1" />
        </svg>
      ) : resolved.boardDecoration === 'felt' ? (
        <svg viewBox="0 0 64 48" className="w-full h-full" aria-hidden="true">
          <rect
            x="7"
            y="4"
            width="50"
            height="40"
            rx="6"
            fill="#F8FAFC"
            stroke={resolved.previewFrame}
            strokeWidth="2.5"
          />
          <rect x="10" y="7" width="16" height="14" rx="2" fill="#EF4444" />
          <rect x="38" y="7" width="16" height="14" rx="2" fill="#22C55E" />
          <rect x="38" y="27" width="16" height="14" rx="2" fill="#EAB308" />
          <rect x="10" y="27" width="16" height="14" rx="2" fill="#3B82F6" />
          <rect x="27" y="19" width="10" height="10" fill="#0F766E" opacity="0.25" />
        </svg>
      ) : (
        <div className="flex items-center gap-1.5">
          <span
            className="w-3 h-3 rounded-full"
            style={{ backgroundColor: resolved.colors.primary }}
          />
          <span
            className="w-3 h-3 rounded-full"
            style={{ backgroundColor: resolved.colors.accent }}
          />
        </div>
      )}
    </div>
  );
};
