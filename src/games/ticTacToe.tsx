import React from 'react';
import { TIC_TAC_TOE_THEME } from '../themes';
import type { GameBoardProps, GameOverResult, GamePlugin } from './types';

export type TicTacToeMark = 'X' | 'O' | null;

export interface TicTacToeState {
  board: TicTacToeMark[];
  currentTurn: 'X' | 'O';
  moveCount: number;
  lastMoveCell: number | null;
}

const WIN_LINES: number[][] = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

function evaluateWinner(board: TicTacToeMark[]): GameOverResult {
  for (const line of WIN_LINES) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return {
        over: true,
        winner: board[a],
        reason: `${board[a]} wins`,
        winningLine: line,
      };
    }
  }

  if (board.every((cell) => cell !== null)) {
    return {
      over: true,
      winner: null,
      reason: 'Draw',
    };
  }

  return { over: false };
}

const TicTacToeBoard: React.FC<GameBoardProps<TicTacToeState>> = ({
  state,
  localPlayer,
  isMyTurn,
  gameOver,
  onMakeMove,
  disabled,
  theme,
}) => {
  const winSet = new Set(gameOver.winningLine ?? []);
  const isChalk = theme?.boardDecoration === 'chalkboard';

  return (
    <div className="w-full max-w-[348px] mx-auto">
      <div
        role="grid"
        aria-label="Tic-tac-toe board"
        className={
          isChalk
            ? 'relative grid grid-cols-3 gap-0 p-3.5 sm:p-4 rounded-2xl border-[5px] shadow-xl'
            : 'grid grid-cols-3 gap-2.5 sm:gap-3 p-3 rounded-2xl fog-subcard'
        }
        style={
          isChalk
            ? {
                background:
                  'radial-gradient(circle at 30% 25%, rgba(255,255,255,0.06), transparent 55%), linear-gradient(155deg, #1E352B 0%, #243F33 52%, #192C24 100%)',
                borderColor: theme?.previewFrame ?? '#855E3B',
                fontFamily: theme?.fonts.display,
              }
            : undefined
        }
      >
        {/* Chalkboard ledge lip */}
        {isChalk && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-2.5 left-6 right-6 h-2 rounded-full bg-[#A47549] shadow-md opacity-90"
          />
        )}

        {state.board.map((cell, index) => {
          const isWinningCell = winSet.has(index);
          const isLastMove = state.lastMoveCell === index;
          const canTap = !disabled && !gameOver.over && isMyTurn && cell === null;
          const row = Math.floor(index / 3);
          const col = index % 3;

          const chalkCellStyle: React.CSSProperties | undefined = isChalk
            ? {
                borderRight: col < 2 ? '2.5px dashed rgba(244, 247, 239, 0.42)' : 'none',
                borderBottom: row < 2 ? '2.5px dashed rgba(244, 247, 239, 0.42)' : 'none',
              }
            : undefined;

          return (
            <button
              key={index}
              type="button"
              disabled={!canTap}
              onClick={() => onMakeMove(String(index))}
              aria-label={`Row ${row + 1} Column ${col + 1}${
                cell ? `, ${cell}` : ', empty'
              }`}
              style={chalkCellStyle}
              className={
                isChalk
                  ? [
                      'relative aspect-square min-h-[86px] flex items-center justify-center transition-all duration-150 select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300',
                      isWinningCell
                        ? 'bg-emerald-400/20 rounded-lg'
                        : isLastMove && cell
                          ? 'bg-white/[0.06] rounded-lg'
                          : '',
                      canTap
                        ? 'hover:bg-white/[0.07] active:scale-[0.95] cursor-pointer'
                        : 'cursor-default',
                    ].join(' ')
                  : [
                      'relative aspect-square min-h-[84px] rounded-xl flex items-center justify-center border',
                      'transition-all duration-150 select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400',
                      isWinningCell
                        ? 'bg-emerald-500/15 border-emerald-500/60 dark:border-emerald-400/50'
                        : isLastMove && cell
                          ? 'bg-amber-500/10 dark:bg-[#1D2535] border-amber-500/40 dark:border-white/20'
                          : 'bg-slate-50 dark:bg-[#0E121A] border-slate-200 dark:border-white/8',
                      canTap
                        ? 'hover:bg-slate-100 dark:hover:bg-[#1A2130] hover:border-slate-300 dark:hover:border-white/25 active:scale-[0.96] cursor-pointer'
                        : 'cursor-default',
                    ].join(' ')
              }
            >
              {cell === 'X' && (
                <svg
                  viewBox="0 0 48 48"
                  className={
                    isChalk
                      ? 'w-11 h-11 sm:w-12 sm:h-12 text-[#FDE68A] drop-shadow-[0_0_2px_rgba(253,230,138,0.45)]'
                      : 'w-11 h-11 sm:w-12 sm:h-12 text-amber-500 dark:text-amber-400'
                  }
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={isChalk ? '4.5' : '5'}
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <path d={isChalk ? 'M12 13 Q23 23 36 35' : 'M12 12 L36 36'} />
                  <path d={isChalk ? 'M35 12 Q24 24 12 36' : 'M36 12 L12 36'} />
                  {isChalk && (
                    <>
                      <path d="M13 12 L35 36" strokeOpacity="0.35" strokeWidth="6.5" />
                      <path d="M36 13 L13 35" strokeOpacity="0.35" strokeWidth="6.5" />
                    </>
                  )}
                </svg>
              )}

              {cell === 'O' && (
                <svg
                  viewBox="0 0 48 48"
                  className={
                    isChalk
                      ? 'w-11 h-11 sm:w-12 sm:h-12 text-[#6EE7B7] drop-shadow-[0_0_2px_rgba(110,231,183,0.4)]'
                      : 'w-11 h-11 sm:w-12 sm:h-12 text-teal-600 dark:text-teal-400'
                  }
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={isChalk ? '4.5' : '5'}
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <circle cx="24" cy="24" r="13" strokeDasharray={isChalk ? '78 4' : undefined} />
                  {isChalk && (
                    <circle cx="24.4" cy="23.7" r="12.7" strokeOpacity="0.32" strokeWidth="6.5" />
                  )}
                </svg>
              )}

              {cell === null && canTap && (
                <span
                  className={
                    isChalk
                      ? 'text-sm font-bold text-[#F4F7EF]/45 opacity-0 hover:opacity-100 transition-opacity'
                      : 'text-xs font-mono tabular-nums text-slate-400 dark:text-slate-600 opacity-0 hover:opacity-100 transition-opacity'
                  }
                >
                  {localPlayer}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export const ticTacToePlugin: GamePlugin<TicTacToeState> = {
  id: 'tic-tac-toe',
  name: 'Tic-Tac-Toe',
  shortTag: '3x3 Classic',
  description: 'Classic three-in-a-row played turn by turn over short text packets.',
  minPlayers: 2,
  maxPlayers: 2,
  roles: ['X', 'O'],
  theme: TIC_TAC_TOE_THEME,
  initialState: (startingRole = 'X') => ({
    board: Array<TicTacToeMark>(9).fill(null),
    currentTurn: startingRole === 'O' ? 'O' : 'X',
    moveCount: 0,
    lastMoveCell: null,
  }),
  validateMove: (state, moveData, player) => {
    const gameOver = evaluateWinner(state.board);
    if (gameOver.over) {
      return { valid: false, error: `Game is already over (${gameOver.reason}).` };
    }

    if (player !== 'X' && player !== 'O') {
      return { valid: false, error: `Invalid player mark "${player}".` };
    }

    if (state.currentTurn !== player) {
      return {
        valid: false,
        error: `Out-of-turn move rejected: it is ${state.currentTurn}'s turn.`,
      };
    }

    const trimmed = moveData.trim();
    if (!/^\d+$/.test(trimmed)) {
      return { valid: false, error: `Invalid cell "${moveData}". Must be 0-8.` };
    }

    const cell = Number(trimmed);
    if (cell < 0 || cell > 8) {
      return { valid: false, error: `Cell ${cell} is out of bounds (0-8).` };
    }

    if (state.board[cell] !== null) {
      return { valid: false, error: `Cell ${cell} is already occupied.` };
    }

    return { valid: true };
  },
  applyMove: (state, moveData, player) => {
    const cell = Number(moveData.trim());
    const nextBoard = [...state.board];
    nextBoard[cell] = player as 'X' | 'O';
    return {
      board: nextBoard,
      currentTurn: player === 'X' ? 'O' : 'X',
      moveCount: state.moveCount + 1,
      lastMoveCell: cell,
    };
  },
  isGameOver: (state) => evaluateWinner(state.board),
  getCurrentTurn: (state) => state.currentTurn,
  Board: TicTacToeBoard,
};
