import { isStrikerInLegalZone, simulate } from './physics';
import {
  applyShotRules,
  createInitialCarromState,
  getSlotColor,
  startNextBoard,
} from './rules';
import { CarromBoard } from './CarromBoard';
import {
  type CarromHouseRules,
  type CarromState,
  DEFAULT_CARROM_RULES,
  type ParsedCarromShot,
} from './types';
import { CARROM_THEME } from '../../themes';
import type { GamePlugin } from '../types';

export function parseCarromMoveData(moveData: string): ParsedCarromShot | null {
  const trimmed = moveData.trim();
  if (trimmed === 'NB') {
    return { kind: 'next_board' };
  }
  const parts = trimmed.split(':');
  if (parts.length !== 4) return null;
  const nums = parts.map((p) => Number(p));
  if (nums.some((n) => !Number.isFinite(n))) return null;
  const [sx, sy, vx, vy] = nums;
  return { kind: 'shot', sx, sy, vx, vy };
}

export const carromPlugin: GamePlugin<CarromState> = {
  id: 'carrom',
  name: 'Carrom',
  shortTag: '2-4P Strikers',
  description:
    'Deterministic tabletop striker carrom with Red Queen cover, fouls, owed pieces, and multi-board match scoring.',
  minPlayers: 2,
  maxPlayers: 4,
  roles: ['White', 'Black', 'White (P3)', 'Black (P4)'],
  theme: CARROM_THEME,
  initialState: (_startingRole, config) => {
    const rules = (config as CarromHouseRules | undefined) ?? DEFAULT_CARROM_RULES;
    return createInitialCarromState(rules);
  },
  validateMove: (state, moveData, _player, slot) => {
    const parsed = parseCarromMoveData(moveData);
    if (!parsed) {
      return { valid: false, error: `Invalid Carrom move format "${moveData}".` };
    }

    if (parsed.kind === 'next_board') {
      if (!state.boardOver || state.matchOver) {
        return { valid: false, error: 'Cannot advance to next board right now.' };
      }
      return { valid: true };
    }

    if (state.matchOver) {
      return { valid: false, error: 'Match is already finished.' };
    }
    if (state.boardOver) {
      return { valid: false, error: 'Board is finished. Start the next board first.' };
    }

    if (typeof slot === 'number' && slot !== state.currentSlot) {
      return {
        valid: false,
        error: `Out-of-turn shot rejected: it is Player ${state.currentSlot}'s turn.`,
      };
    }

    const sx = parsed.sx!;
    const sy = parsed.sy!;
    const vx = parsed.vx!;
    const vy = parsed.vy!;

    if (!isStrikerInLegalZone(state.currentSlot, state.playerCount, sx, sy)) {
      return {
        valid: false,
        error: 'Striker must stay on your baseline between the two end circles.',
      };
    }

    if (Math.hypot(vx, vy) < 15) {
      return { valid: false, error: 'Pull back farther to strike the striker.' };
    }

    return { valid: true };
  },
  applyMove: (state, moveData) => {
    const parsed = parseCarromMoveData(moveData);
    if (!parsed) return state;

    if (parsed.kind === 'next_board') {
      return startNextBoard(state);
    }

    const sim = simulate(
      state.pieces,
      { x: parsed.sx!, y: parsed.sy! },
      { vx: parsed.vx!, vy: parsed.vy! }
    );
    return applyShotRules(state, sim);
  },
  getCurrentTurn: (state) =>
    getSlotColor(state.currentSlot, state.whiteTeam) === 'white' ? 'White' : 'Black',
  getCurrentTurnSlot: (state) => state.currentSlot,
  allowAnyPlayerAction: (state, moveData) =>
    state.boardOver && !state.matchOver && moveData.trim() === 'NB',
  isGameOver: (state) => {
    if (!state.matchOver) {
      return { over: false };
    }
    const winnerLabel =
      state.winnerTeam === 'A'
        ? state.playerCount === 4
          ? 'Team A (P1 & P3)'
          : 'Player 1'
        : state.playerCount === 4
          ? 'Team B (P2 & P4)'
          : 'Player 2';
    return {
      over: true,
      winner: state.winnerTeam,
      reason: `${winnerLabel} wins ${state.matchScores.A}–${state.matchScores.B}`,
    };
  },
  Board: CarromBoard,
};
