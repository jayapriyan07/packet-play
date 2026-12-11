import { LUDO_THEME } from '../../themes';
import type { GamePlugin } from '../types';
import {
  applyLudoPawnMove,
  createInitialLudoState,
  getColorForSlot,
  LUDO_COLORS,
} from './engine';
import { LudoBoard } from './LudoBoard';
import type { LudoConfig, LudoState } from './types';

function parsePawnIndex(moveData: string): number {
  const firstToken = moveData.split('|')[0]?.trim() ?? '';
  if (!/^\d+$/.test(firstToken)) return NaN;
  return Number(firstToken);
}

export const ludoPlugin: GamePlugin<LudoState> = {
  id: 'ludo',
  name: 'Ludo',
  shortTag: '2-4P Race',
  description:
    'Classic 4-color board race with fair seeded dice, customizable house rules, and checksum resync.',
  minPlayers: 2,
  maxPlayers: 4,
  roles: ['Red', 'Green', 'Yellow', 'Blue'],
  theme: LUDO_THEME,

  initialState: (_startingRole?: string, config?: unknown) =>
    createInitialLudoState(config as LudoConfig | undefined),

  validateMove: (state, moveData, _player, slot) => {
    if (state.matchOver) {
      return { valid: false, error: 'Match is already over.' };
    }
    if (typeof slot === 'number' && slot !== state.currentSlot) {
      return {
        valid: false,
        error: `Wait for ${getColorForSlot(state.currentSlot)} (Player ${state.currentSlot}).`,
      };
    }

    const pawnIdx = parsePawnIndex(moveData);
    if (!Number.isInteger(pawnIdx) || pawnIdx < 0 || pawnIdx > 3) {
      return { valid: false, error: 'Choose pawn 1 to 4.' };
    }

    if (!state.legalMoves.includes(pawnIdx)) {
      return {
        valid: false,
        error: `Pawn #${pawnIdx + 1} cannot legally move on a ${state.currentDice}.`,
      };
    }

    return { valid: true };
  },

  applyMove: (state, moveData) => {
    const pawnIdx = parsePawnIndex(moveData);
    return applyLudoPawnMove(state, pawnIdx);
  },

  getCurrentTurn: (state) => getColorForSlot(state.currentSlot),
  getCurrentTurnSlot: (state) => state.currentSlot,

  isGameOver: (state) => {
    if (!state.matchOver || state.winnerSlot === null) {
      return { over: false };
    }
    const winnerColor = LUDO_COLORS[state.winnerSlot] ?? 'Red';
    const summary = state.rankings
      .map((s, i) => `${i + 1}${i === 0 ? 'st' : i === 1 ? 'nd' : i === 2 ? 'rd' : 'th'}: ${getColorForSlot(s)}`)
      .join(' · ');

    return {
      over: true,
      winner: winnerColor,
      reason: summary || `${winnerColor} wins`,
    };
  },

  Board: LudoBoard,
};
