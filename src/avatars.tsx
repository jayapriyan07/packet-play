import React from 'react';

export interface AvatarOption {
  id: string;
  label: string;
  bg: string;
  accent: string;
  shape: 'fox' | 'owl' | 'bolt' | 'comet' | 'crown' | 'dice';
}

export const AVATAR_OPTIONS: AvatarOption[] = [
  { id: 'fox', label: 'Fox', bg: '#2A1B12', accent: '#F59E0B', shape: 'fox' },
  { id: 'owl', label: 'Owl', bg: '#102527', accent: '#2DD4BF', shape: 'owl' },
  { id: 'bolt', label: 'Spark', bg: '#1B1F36', accent: '#60A5FA', shape: 'bolt' },
  { id: 'comet', label: 'Comet', bg: '#26172B', accent: '#F472B6', shape: 'comet' },
  { id: 'crown', label: 'Crown', bg: '#272212', accent: '#FBBF24', shape: 'crown' },
  { id: 'dice', label: 'Dice', bg: '#16241E', accent: '#34D399', shape: 'dice' },
];

export function getAvatarOption(id: string): AvatarOption {
  return AVATAR_OPTIONS.find((a) => a.id === id) ?? AVATAR_OPTIONS[0];
}

export const AvatarGlyph: React.FC<{
  avatarId: string;
  photoDataUrl?: string;
  alt?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}> = ({ avatarId, photoDataUrl, alt, size = 'md' }) => {
  const avatar = getAvatarOption(avatarId);
  const boxSize =
    size === 'xs'
      ? 'w-6 h-6 rounded-full'
      : size === 'sm'
        ? 'w-8 h-8 rounded-lg'
        : size === 'lg'
          ? 'w-14 h-14 rounded-2xl'
          : 'w-10 h-10 rounded-xl';
  const iconSize =
    size === 'xs'
      ? 'w-3.5 h-3.5'
      : size === 'sm'
        ? 'w-4 h-4'
        : size === 'lg'
          ? 'w-7 h-7'
          : 'w-5 h-5';

  if (photoDataUrl && photoDataUrl.startsWith('data:image/')) {
    const photoSize =
      size === 'xs'
        ? 'w-6 h-6'
        : size === 'sm'
          ? 'w-8 h-8'
          : size === 'lg'
            ? 'w-14 h-14'
            : 'w-10 h-10';
    return (
      <img
        src={photoDataUrl}
        alt={alt ?? avatar.label}
        className={`${photoSize} rounded-full object-cover shrink-0 border border-white/20 bg-slate-900/20`}
      />
    );
  }

  return (
    <div
      className={`${boxSize} flex items-center justify-center shrink-0 border border-white/10`}
      style={{ backgroundColor: avatar.bg, color: avatar.accent }}
      aria-label={alt ?? avatar.label}
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={iconSize}>
        {avatar.shape === 'fox' && (
          <>
            <path d="M4 5l4 4h8l4-4v8l-8 7-8-7V5z" />
            <circle cx="9.5" cy="12" r="1" fill="currentColor" />
            <circle cx="14.5" cy="12" r="1" fill="currentColor" />
          </>
        )}
        {avatar.shape === 'owl' && (
          <>
            <circle cx="9" cy="11" r="3" />
            <circle cx="15" cy="11" r="3" />
            <path d="M5 7c2-2 12-2 14 0v9a6 6 0 0 1-14 0V7z" />
            <path d="M12 14v2" />
          </>
        )}
        {avatar.shape === 'bolt' && <path d="M13 2L4 14h7l-1 8 10-12h-7l0-8z" />}
        {avatar.shape === 'comet' && (
          <>
            <circle cx="16" cy="8" r="4" />
            <path d="M12 12L4 20" />
            <path d="M9 10L3 16" />
            <path d="M14 15L8 21" />
          </>
        )}
        {avatar.shape === 'crown' && <path d="M3 18h18l-2-10-4 4-3-6-3 6-4-4-2 10z" />}
        {avatar.shape === 'dice' && (
          <>
            <rect x="4" y="4" width="16" height="16" rx="3" />
            <circle cx="9" cy="9" r="1" fill="currentColor" />
            <circle cx="15" cy="9" r="1" fill="currentColor" />
            <circle cx="12" cy="12" r="1" fill="currentColor" />
            <circle cx="9" cy="15" r="1" fill="currentColor" />
            <circle cx="15" cy="15" r="1" fill="currentColor" />
          </>
        )}
      </svg>
    </div>
  );
};
