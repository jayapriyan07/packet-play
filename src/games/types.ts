import type React from 'react';

export interface GameMoveRecord {
  turnIndex: number;
  seq: number;
  slot: number;
  player: string;
  data: string;
  timestamp: number;
  source: 'local' | 'remote';
}

export interface GameOverResult {
  over: boolean;
  winner?: string | null;
  reason?: string;
  winningLine?: number[];
}

export type ThemeSoundStyle = 'default' | 'chalk' | 'wood' | 'pop';

export type ThemeBoardDecoration = 'default' | 'chalkboard' | 'wood' | 'felt' | (string & {});

export interface GameThemeColors {
  primary: string;
  accent: string;
  surface: string;
  text: string;
}

export interface GameThemeFonts {
  display: string;
  body: string;
}

export interface GameTheme {
  name: string;
  background: string;
  lightBackground?: string;
  colors: GameThemeColors;
  lightColors?: Partial<GameThemeColors>;
  fonts: GameThemeFonts;
  boardDecoration: ThemeBoardDecoration;
  soundStyle: ThemeSoundStyle;
}

export interface ResolvedGameTheme {
  id: string;
  name: string;
  isDefault: boolean;
  colorMode: 'dark' | 'light';
  background: string;
  backgroundPattern: 'none' | 'chalkboard' | 'wood' | 'felt';
  colors: GameThemeColors;
  surfaceAlt: string;
  surfaceSubtle: string;
  border: string;
  borderStrong: string;
  textMuted: string;
  primaryInk: string;
  headerBg: string;
  fonts: GameThemeFonts;
  boardDecoration: ThemeBoardDecoration;
  soundStyle: ThemeSoundStyle;
  previewBg: string;
  previewFrame: string;
}

export interface GameBoardProps<TState = unknown> {
  state: TState;
  localPlayer: string;
  isMyTurn: boolean;
  gameOver: GameOverResult;
  onMakeMove: (moveData: string) => void;
  disabled?: boolean;
  soundEnabled?: boolean;
  reduceEffects?: boolean;
  autoMoveSinglePawn?: boolean;
  playAllSides?: boolean;
  onTogglePlayAllSides?: () => void;
  lastMovePacket?: string | null;
  boardOutOfSync?: boolean;
  onRequestBoard?: () => void;
  onSendBoardSync?: () => void;
  rosterNames?: Record<number, { name: string; isLocal: boolean }>;
  localSlot?: number;
  theme?: ResolvedGameTheme | null;
  themeActive?: boolean;
  colorMode?: 'dark' | 'light';
}

export interface SlotAppearance {
  colorName: string;
  textClass: string;
  bgClass: string;
  borderClass: string;
}

export const SLOT_APPEARANCES: SlotAppearance[] = [
  {
    colorName: 'Amber',
    textClass: 'text-amber-600 dark:text-amber-400',
    bgClass: 'bg-amber-400/15',
    borderClass: 'border-amber-500/50 dark:border-amber-400/50',
  },
  {
    colorName: 'Teal',
    textClass: 'text-teal-600 dark:text-teal-400',
    bgClass: 'bg-teal-400/15',
    borderClass: 'border-teal-500/50 dark:border-teal-400/50',
  },
  {
    colorName: 'Sky',
    textClass: 'text-sky-600 dark:text-sky-400',
    bgClass: 'bg-sky-400/15',
    borderClass: 'border-sky-500/50 dark:border-sky-400/50',
  },
  {
    colorName: 'Rose',
    textClass: 'text-rose-600 dark:text-rose-400',
    bgClass: 'bg-rose-400/15',
    borderClass: 'border-rose-500/50 dark:border-rose-400/50',
  },
];

export interface GamePlugin<TState = unknown> {
  id: string;
  name: string;
  shortTag: string;
  description: string;
  minPlayers: number; // 2..4
  maxPlayers: number; // 2..4
  roles: string[];    // up to maxPlayers side/color labels
  theme?: GameTheme;
  initialState: (startingRole?: string, config?: unknown) => TState;
  validateMove: (
    state: TState,
    moveData: string,
    player: string,
    slot?: number
  ) => { valid: boolean; error?: string };
  applyMove: (state: TState, moveData: string, player: string, slot?: number) => TState;
  isGameOver: (state: TState) => GameOverResult;
  getCurrentTurn: (state: TState) => string;
  getCurrentTurnSlot?: (state: TState) => number;
  allowAnyPlayerAction?: (state: TState, moveData: string) => boolean;
  Board: React.ComponentType<GameBoardProps<TState>>;
}

export function replayGameState<TState>(
  plugin: GamePlugin<TState>,
  moves: GameMoveRecord[],
  startingRole?: string,
  config?: unknown
): TState {
  const ordered = [...moves].sort((a, b) => a.turnIndex - b.turnIndex);
  let state = plugin.initialState(startingRole, config);
  for (const move of ordered) {
    const check = plugin.validateMove(state, move.data, move.player, move.slot);
    if (check.valid) {
      state = plugin.applyMove(state, move.data, move.player, move.slot);
    }
  }
  return state;
}
