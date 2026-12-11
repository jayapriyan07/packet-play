import React, { useId } from 'react';

export type PrizeLogoKind = 'kitkat' | 'jewellery' | 'cartoys' | null;

export function getPrizeLogoKind(emoji: string, title?: string): PrizeLogoKind {
  const cleanTitle = (title ?? '').toLowerCase();
  if (/kit\s*kat/.test(cleanTitle) || emoji === '🍫') {
    return 'kitkat';
  }
  if (/jewel|ring|necklace|diamond|bracelet/.test(cleanTitle) || emoji === '💍' || emoji === '💎') {
    return 'jewellery';
  }
  if (/car\s*toy|cartoy|toy\s*car/.test(cleanTitle) || emoji === '🏎️' || emoji === '🚗') {
    return 'cartoys';
  }
  return null;
}

interface PrizeLogoBadgeProps {
  emoji: string;
  title?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', { box: string; emoji: string }> = {
  sm: { box: 'w-7 h-7 rounded-lg', emoji: 'text-lg leading-none' },
  md: { box: 'w-10 h-10 rounded-xl', emoji: 'text-2xl leading-none' },
  lg: { box: 'w-16 h-16 rounded-2xl', emoji: 'text-5xl leading-none' },
};

export const PrizeLogoBadge: React.FC<PrizeLogoBadgeProps> = ({
  emoji,
  title,
  size = 'md',
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const kind = getPrizeLogoKind(emoji, title);
  const sz = SIZE_CLASSES[size];

  if (!kind) {
    return (
      <span
        className={`inline-flex items-center justify-center shrink-0 select-none ${sz.box} ${sz.emoji} ${className}`}
        aria-hidden="true"
      >
        {emoji || '🎁'}
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 overflow-hidden select-none ${sz.box} ${className}`}
      aria-hidden="true"
    >
      {kind === 'kitkat' && (
        <svg viewBox="0 0 48 48" className="w-full h-full">
          <defs>
            <linearGradient id={`kk-red-${uid}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#EF4444" />
              <stop offset="100%" stopColor="#991B1B" />
            </linearGradient>
            <linearGradient id={`kk-choc-${uid}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#6B3A24" />
              <stop offset="100%" stopColor="#3B1D10" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="44" height="44" rx="11" fill={`url(#kk-red-${uid})`} />
          <rect x="5" y="10" width="38" height="28" rx="6" fill="#FFFFFF" opacity="0.96" />
          <rect x="7.5" y="12.5" width="33" height="23" rx="4.5" fill={`url(#kk-red-${uid})`} />
          {/* Wafer bar peek */}
          <path d="M29 12.5H36.5A4 4 0 0 1 40.5 16.5V22L29 12.5Z" fill={`url(#kk-choc-${uid})`} />
          <path d="M31.5 13.5L39.5 20" stroke="#D9A066" strokeWidth="1.6" strokeLinecap="round" />
          {/* Bold emblem badge */}
          <ellipse cx="23.5" cy="24" rx="13" ry="7.8" fill="#FFFFFF" transform="rotate(-11 23.5 24)" />
          <text
            x="23.5"
            y="26.8"
            textAnchor="middle"
            fontSize="8.8"
            fontWeight="900"
            fontFamily="system-ui, -apple-system, sans-serif"
            fill="#B91C1C"
            transform="rotate(-11 23.5 24)"
            letterSpacing="-0.3"
          >
            KitKat
          </text>
        </svg>
      )}

      {kind === 'jewellery' && (
        <svg viewBox="0 0 48 48" className="w-full h-full">
          <defs>
            <linearGradient id={`jw-bg-${uid}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#312E81" />
              <stop offset="100%" stopColor="#0F172A" />
            </linearGradient>
            <linearGradient id={`jw-gem-${uid}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#A5F3FC" />
              <stop offset="55%" stopColor="#38BDF8" />
              <stop offset="100%" stopColor="#0284C7" />
            </linearGradient>
            <linearGradient id={`jw-gold-${uid}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FDE68A" />
              <stop offset="55%" stopColor="#FBBF24" />
              <stop offset="100%" stopColor="#B45309" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="44" height="44" rx="11" fill={`url(#jw-bg-${uid})`} />
          {/* Ring band */}
          <circle cx="24" cy="30" r="10.5" fill="none" stroke={`url(#jw-gold-${uid})`} strokeWidth="4.2" />
          <circle cx="24" cy="30" r="8.6" fill="none" stroke="#FEF3C7" strokeOpacity="0.4" strokeWidth="0.9" />
          {/* Faceted diamond */}
          <polygon points="18,12 30,12 34,17 24,25 14,17" fill={`url(#jw-gem-${uid})`} stroke="#E0F2FE" strokeWidth="1" />
          <polyline points="14,17 34,17" fill="none" stroke="#E0F2FE" strokeWidth="0.9" opacity="0.85" />
          <polyline points="18,12 21,17 24,25 27,17 30,12" fill="none" stroke="#FFFFFF" strokeWidth="0.85" opacity="0.7" />
          {/* Sparkles */}
          <path d="M10 11L11 13.5L13.5 14.5L11 15.5L10 18L9 15.5L6.5 14.5L9 13.5Z" fill="#FDE68A" />
          <path d="M38 9L38.7 10.8L40.5 11.5L38.7 12.2L38 14L37.3 12.2L35.5 11.5L37.3 10.8Z" fill="#BAE6FD" />
        </svg>
      )}

      {kind === 'cartoys' && (
        <svg viewBox="0 0 48 48" className="w-full h-full">
          <defs>
            <linearGradient id={`ct-bg-${uid}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#0284C7" />
              <stop offset="100%" stopColor="#1E293B" />
            </linearGradient>
            <linearGradient id={`ct-body-${uid}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FB923C" />
              <stop offset="50%" stopColor="#EF4444" />
              <stop offset="100%" stopColor="#B91C1C" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="44" height="44" rx="11" fill={`url(#ct-bg-${uid})`} />
          {/* Road stripe */}
          <rect x="4" y="34" width="40" height="5" rx="2.5" fill="#0F172A" opacity="0.55" />
          <line x1="9" y1="36.5" x2="17" y2="36.5" stroke="#FBBF24" strokeWidth="1.4" strokeLinecap="round" />
          <line x1="22" y1="36.5" x2="30" y2="36.5" stroke="#FBBF24" strokeWidth="1.4" strokeLinecap="round" />
          <line x1="34" y1="36.5" x2="39" y2="36.5" stroke="#FBBF24" strokeWidth="1.4" strokeLinecap="round" />
          {/* Toy race car body */}
          <path
            d="M8 27 C8 24.5 10.2 22.8 13.5 22.2 L17.5 16.8 C18.6 15.4 20.3 14.8 22.5 14.8 H28.8 C31.2 14.8 33 16 34.4 18.2 L36.6 21.8 C39.5 22.3 41 24.2 41 26.8 V29.2 C41 30.2 40.2 31 39.2 31 H9.8 C8.8 31 8 30.2 8 29.2 Z"
            fill={`url(#ct-body-${uid})`}
          />
          {/* Spoiler & stripe */}
          <path d="M8 22L11 22L12.5 24.5H8.5Z" fill="#FDE047" />
          <rect x="13" y="25.5" width="23" height="2.2" rx="1.1" fill="#FEF08A" />
          {/* Windshield */}
          <path d="M19 17 H28.2 C29.8 17 31 17.8 31.8 19.3 L33 21.6 H16.5 L18.2 18.2 C18.5 17.4 18.7 17 19 17 Z" fill="#BAE6FD" />
          {/* Wheels */}
          <circle cx="15.5" cy="31" r="4.6" fill="#0F172A" />
          <circle cx="15.5" cy="31" r="2.2" fill="#E2E8F0" />
          <circle cx="33.5" cy="31" r="4.6" fill="#0F172A" />
          <circle cx="33.5" cy="31" r="2.2" fill="#E2E8F0" />
        </svg>
      )}
    </span>
  );
};
