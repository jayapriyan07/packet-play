import type React from 'react';
import type { GamePlugin, GameTheme, ResolvedGameTheme } from './games/types';

export type ColorMode = 'dark' | 'light';

const BASE_BODY_FONT =
  '"Plus Jakarta Sans", "Avenir Next", "Segoe UI", system-ui, -apple-system, sans-serif';

export const DEFAULT_GAME_THEME: GameTheme = {
  name: 'Classic Slate',
  background:
    'radial-gradient(ellipse 80% 55% at 50% 10%, rgba(251, 191, 36, 0.14), transparent 60%), radial-gradient(circle at 14% 84%, rgba(45, 212, 191, 0.12), transparent 50%), radial-gradient(circle at 88% 72%, rgba(99, 102, 241, 0.10), transparent 48%), linear-gradient(180deg, #0A0E17 0%, #111827 52%, #090D14 100%)',
  lightBackground:
    'radial-gradient(ellipse 80% 55% at 50% 8%, rgba(217, 119, 6, 0.13), transparent 60%), radial-gradient(circle at 15% 84%, rgba(13, 148, 136, 0.11), transparent 50%), radial-gradient(circle at 88% 75%, rgba(59, 130, 246, 0.08), transparent 48%), linear-gradient(180deg, #EEF2F7 0%, #E2E8F0 55%, #EAF0F6 100%)',
  colors: {
    primary: '#FBBF24',
    accent: '#2DD4BF',
    surface: 'rgba(19, 24, 34, 0.94)',
    text: '#F4F6FA',
  },
  lightColors: {
    primary: '#D97706',
    accent: '#0D9488',
    surface: 'rgba(255, 255, 255, 0.96)',
    text: '#0F172A',
  },
  fonts: {
    display: BASE_BODY_FONT,
    body: BASE_BODY_FONT,
  },
  boardDecoration: 'default',
  soundStyle: 'default',
};

export const TIC_TAC_TOE_THEME: GameTheme = {
  name: 'Chalkboard',
  background:
    'radial-gradient(ellipse 75% 50% at 32% 16%, rgba(110, 231, 183, 0.13), transparent 58%), radial-gradient(circle at 78% 78%, rgba(253, 230, 138, 0.11), transparent 52%), radial-gradient(circle at 50% 45%, rgba(34, 62, 51, 0.55), transparent 72%), linear-gradient(160deg, #10201A 0%, #1C352B 48%, #0E1B16 100%)',
  lightBackground:
    'radial-gradient(ellipse 75% 50% at 30% 16%, rgba(15, 118, 110, 0.12), transparent 58%), radial-gradient(circle at 80% 80%, rgba(180, 83, 9, 0.10), transparent 52%), linear-gradient(160deg, #DAE7DE 0%, #C6DACD 52%, #DCE8DF 100%)',
  colors: {
    primary: '#FDE68A',
    accent: '#6EE7B7',
    surface: 'rgba(17, 29, 24, 0.88)',
    text: '#F4F7EF',
  },
  lightColors: {
    primary: '#B45309',
    accent: '#0F766E',
    surface: 'rgba(255, 255, 255, 0.92)',
    text: '#13261E',
  },
  fonts: {
    display: '"Chalkboard SE", "Chalkboard", "Bradley Hand", "Marker Felt", "Comic Sans MS", cursive',
    body: BASE_BODY_FONT,
  },
  boardDecoration: 'chalkboard',
  soundStyle: 'chalk',
};

export const CARROM_THEME: GameTheme = {
  name: 'Warm Wood Parlor',
  background:
    'radial-gradient(ellipse 72% 48% at 50% 18%, rgba(251, 191, 36, 0.22), transparent 58%), radial-gradient(circle at 20% 72%, rgba(217, 119, 6, 0.14), transparent 50%), radial-gradient(circle at 82% 76%, rgba(190, 18, 60, 0.12), transparent 50%), linear-gradient(170deg, #170D08 0%, #2C190E 48%, #120A06 100%)',
  lightBackground:
    'radial-gradient(ellipse 72% 48% at 50% 18%, rgba(254, 243, 199, 0.85), transparent 58%), radial-gradient(circle at 50% 60%, rgba(217, 155, 82, 0.24), transparent 65%), linear-gradient(170deg, #F2E2CC 0%, #E4CCA9 55%, #EFE0C9 100%)',
  colors: {
    primary: '#FBBF24',
    accent: '#FB7185',
    surface: 'rgba(26, 16, 10, 0.88)',
    text: '#FDF6EC',
  },
  lightColors: {
    primary: '#B45309',
    accent: '#BE123C',
    surface: 'rgba(255, 251, 245, 0.93)',
    text: '#2B180C',
  },
  fonts: {
    display: 'Georgia, "Palatino Linotype", "Book Antiqua", Palatino, serif',
    body: BASE_BODY_FONT,
  },
  boardDecoration: 'wood',
  soundStyle: 'wood',
};

export const LUDO_THEME: GameTheme = {
  name: 'Tabletop Felt',
  background:
    'radial-gradient(circle at 14% 18%, rgba(239, 68, 68, 0.19), transparent 40%), radial-gradient(circle at 86% 18%, rgba(34, 197, 94, 0.18), transparent 40%), radial-gradient(circle at 86% 84%, rgba(234, 179, 8, 0.18), transparent 42%), radial-gradient(circle at 14% 84%, rgba(59, 130, 246, 0.19), transparent 42%), radial-gradient(ellipse 70% 55% at 50% 48%, rgba(20, 83, 66, 0.55), transparent 72%), linear-gradient(165deg, #09221C 0%, #123B31 52%, #081A16 100%)',
  lightBackground:
    'radial-gradient(circle at 14% 18%, rgba(239, 68, 68, 0.14), transparent 40%), radial-gradient(circle at 86% 18%, rgba(34, 197, 94, 0.14), transparent 40%), radial-gradient(circle at 86% 84%, rgba(234, 179, 8, 0.15), transparent 42%), radial-gradient(circle at 14% 84%, rgba(59, 130, 246, 0.14), transparent 42%), linear-gradient(165deg, #DCF2E7 0%, #C4E5D6 52%, #E0F3EA 100%)',
  colors: {
    primary: '#FBBF24',
    accent: '#38BDF8',
    surface: 'rgba(13, 32, 28, 0.88)',
    text: '#F2FAF7',
  },
  lightColors: {
    primary: '#D97706',
    accent: '#0284C7',
    surface: 'rgba(255, 255, 255, 0.93)',
    text: '#0F251E',
  },
  fonts: {
    display: '"Trebuchet MS", "Avenir Next Rounded", "Segoe UI", sans-serif',
    body: BASE_BODY_FONT,
  },
  boardDecoration: 'felt',
  soundStyle: 'pop',
};

function inferPatternKind(decoration: string): 'none' | 'chalkboard' | 'wood' | 'felt' {
  if (decoration === 'chalkboard') return 'chalkboard';
  if (decoration === 'wood') return 'wood';
  if (decoration === 'felt') return 'felt';
  return 'none';
}

export function resolveGameTheme(
  plugin: Pick<GamePlugin<unknown>, 'id' | 'theme'> | null | undefined,
  gameThemesEnabled: boolean,
  colorMode: ColorMode
): ResolvedGameTheme {
  const useCustom = Boolean(gameThemesEnabled && plugin?.theme);
  const raw: GameTheme = useCustom && plugin?.theme ? plugin.theme : DEFAULT_GAME_THEME;
  const isLight = colorMode === 'light';

  const colors = {
    primary: isLight && raw.lightColors?.primary ? raw.lightColors.primary : raw.colors.primary,
    accent: isLight && raw.lightColors?.accent ? raw.lightColors.accent : raw.colors.accent,
    surface: isLight && raw.lightColors?.surface ? raw.lightColors.surface : raw.colors.surface,
    text: isLight && raw.lightColors?.text ? raw.lightColors.text : raw.colors.text,
  };

  const decoration = useCustom ? raw.boardDecoration : 'default';
  const pattern = inferPatternKind(decoration);

  let surfaceAlt = isLight ? 'rgba(241, 245, 249, 0.92)' : 'rgba(11, 14, 20, 0.86)';
  let surfaceSubtle = isLight ? 'rgba(226, 232, 240, 0.92)' : 'rgba(26, 32, 46, 0.92)';
  let border = isLight ? 'rgba(15, 23, 42, 0.14)' : 'rgba(255, 255, 255, 0.13)';
  let borderStrong = isLight ? 'rgba(15, 23, 42, 0.24)' : 'rgba(255, 255, 255, 0.22)';
  let textMuted = isLight ? '#475569' : '#B8C4D4';
  let headerBg = isLight ? 'rgba(255, 255, 255, 0.88)' : 'rgba(11, 14, 20, 0.86)';
  let previewBg = isLight ? '#F8FAFC' : '#0B0E14';
  let previewFrame = isLight ? '#CBD5E1' : '#334155';

  if (pattern === 'chalkboard') {
    surfaceAlt = isLight ? 'rgba(238, 245, 240, 0.92)' : 'rgba(14, 25, 20, 0.84)';
    surfaceSubtle = isLight ? 'rgba(218, 232, 222, 0.92)' : 'rgba(28, 46, 38, 0.90)';
    border = isLight ? 'rgba(20, 38, 30, 0.16)' : 'rgba(238, 247, 235, 0.16)';
    borderStrong = isLight ? 'rgba(20, 38, 30, 0.26)' : 'rgba(253, 230, 138, 0.34)';
    textMuted = isLight ? '#345244' : '#C6D8CC';
    headerBg = isLight ? 'rgba(238, 246, 240, 0.88)' : 'rgba(17, 30, 24, 0.88)';
    previewBg = '#1E362C';
    previewFrame = isLight ? '#B68A5C' : '#855E3B';
  } else if (pattern === 'wood') {
    surfaceAlt = isLight ? 'rgba(248, 238, 225, 0.92)' : 'rgba(20, 12, 7, 0.84)';
    surfaceSubtle = isLight ? 'rgba(236, 219, 198, 0.92)' : 'rgba(46, 28, 17, 0.90)';
    border = isLight ? 'rgba(66, 38, 18, 0.18)' : 'rgba(251, 216, 172, 0.17)';
    borderStrong = isLight ? 'rgba(120, 63, 24, 0.30)' : 'rgba(251, 191, 36, 0.35)';
    textMuted = isLight ? '#64422B' : '#DEC3A8';
    headerBg = isLight ? 'rgba(252, 245, 235, 0.88)' : 'rgba(24, 14, 8, 0.88)';
    previewBg = '#E9CFA9';
    previewFrame = '#593318';
  } else if (pattern === 'felt') {
    surfaceAlt = isLight ? 'rgba(236, 248, 243, 0.92)' : 'rgba(9, 24, 20, 0.84)';
    surfaceSubtle = isLight ? 'rgba(216, 238, 229, 0.92)' : 'rgba(20, 48, 41, 0.90)';
    border = isLight ? 'rgba(15, 37, 30, 0.16)' : 'rgba(209, 250, 229, 0.16)';
    borderStrong = isLight ? 'rgba(15, 118, 110, 0.28)' : 'rgba(56, 189, 248, 0.32)';
    textMuted = isLight ? '#2D5246' : '#B7DAD0';
    headerBg = isLight ? 'rgba(238, 249, 244, 0.88)' : 'rgba(11, 29, 25, 0.88)';
    previewBg = isLight ? '#185A4B' : '#12463A';
    previewFrame = '#0F766E';
  }

  return {
    id: useCustom ? plugin?.id ?? 'default' : 'default',
    name: useCustom ? raw.name : DEFAULT_GAME_THEME.name,
    isDefault: !useCustom,
    colorMode,
    background: isLight && raw.lightBackground ? raw.lightBackground : raw.background,
    backgroundPattern: pattern,
    colors,
    surfaceAlt,
    surfaceSubtle,
    border,
    borderStrong,
    textMuted,
    primaryInk: '#0B0E14',
    headerBg,
    fonts: raw.fonts,
    boardDecoration: decoration,
    soundStyle: useCustom ? raw.soundStyle : 'default',
    previewBg,
    previewFrame,
  };
}

export function getThemeCssVariables(theme: ResolvedGameTheme): React.CSSProperties {
  return {
    '--fog-surface': theme.colors.surface,
    '--fog-surface-alt': theme.surfaceAlt,
    '--fog-surface-subtle': theme.surfaceSubtle,
    '--fog-border': theme.border,
    '--fog-border-strong': theme.borderStrong,
    '--fog-text': theme.colors.text,
    '--fog-text-secondary': theme.colors.text,
    '--fog-text-muted': theme.textMuted,
    '--fog-primary': theme.colors.primary,
    '--fog-primary-ink': theme.primaryInk,
    '--fog-accent': theme.colors.accent,
    '--fog-header-bg': theme.headerBg,
    fontFamily: theme.fonts.body,
  } as React.CSSProperties;
}
