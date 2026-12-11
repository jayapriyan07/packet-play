import { Sparkles, Trophy } from 'lucide-react';
import React from 'react';
import type { ResolvedMatchResult } from '../matchResult';

const RESULT_CONFETTI = [
  { left: '6%', delay: '0ms', color: '#FBBF24' },
  { left: '14%', delay: '140ms', color: '#2DD4BF' },
  { left: '22%', delay: '80ms', color: '#F472B6' },
  { left: '31%', delay: '220ms', color: '#60A5FA' },
  { left: '40%', delay: '60ms', color: '#34D399' },
  { left: '49%', delay: '190ms', color: '#FBBF24' },
  { left: '58%', delay: '110ms', color: '#FB7185' },
  { left: '67%', delay: '260ms', color: '#38BDF8' },
  { left: '76%', delay: '40ms', color: '#A78BFA' },
  { left: '85%', delay: '170ms', color: '#34D399' },
  { left: '93%', delay: '120ms', color: '#FBBF24' },
];

interface MatchResultCardProps {
  result: ResolvedMatchResult;
  celebrateBurst: boolean;
  reduceEffects: boolean;
  rematchPending: boolean;
  showSharePrizes: boolean;
  onSharePrizes: () => void;
  onRematch: () => void;
  onBackToGames: () => void;
}

export const MatchResultCard: React.FC<MatchResultCardProps> = ({
  result,
  celebrateBurst,
  reduceEffects,
  rematchPending,
  showSharePrizes,
  onSharePrizes,
  onRematch,
  onBackToGames,
}) => {
  const showConfetti = celebrateBurst && !reduceEffects && result.kind === 'win';
  const showDrawSparkle = celebrateBurst && !reduceEffects && result.kind === 'draw';

  const borderClass =
    result.kind === 'win'
      ? 'border-emerald-500/45 dark:border-emerald-400/40'
      : result.kind === 'draw'
        ? 'border-amber-500/45 dark:border-amber-400/40'
        : 'border-rose-500/35 dark:border-rose-400/30';

  const badgeClass =
    result.kind === 'win'
      ? 'bg-emerald-500/15 border-emerald-500/40 dark:border-emerald-400/40 text-emerald-700 dark:text-emerald-300'
      : result.kind === 'draw'
        ? 'bg-amber-400/15 border-amber-500/40 dark:border-amber-400/40 text-amber-700 dark:text-amber-300'
        : 'bg-rose-500/12 border-rose-500/35 dark:border-rose-400/30 text-rose-700 dark:text-rose-300';

  const titleClass =
    result.kind === 'win'
      ? 'text-emerald-700 dark:text-emerald-300'
      : result.kind === 'draw'
        ? 'text-amber-700 dark:text-amber-300'
        : 'text-rose-700 dark:text-rose-300';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`relative overflow-hidden rounded-2xl fog-subcard ${borderClass} p-5 text-center space-y-3.5`}
    >
      {/* One-time confetti celebration overlay on Win */}
      {showConfetti && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          {RESULT_CONFETTI.map((piece, idx) => (
            <span
              key={idx}
              className="absolute top-0 w-2 h-2.5 rounded-sm animate-confetti-drop"
              style={{
                left: piece.left,
                animationDelay: piece.delay,
                backgroundColor: piece.color,
              }}
            />
          ))}
        </div>
      )}

      {/* Gentle celebratory badge / emoji header */}
      <div className="relative z-10 flex flex-col items-center gap-2">
        <div
          className={`w-14 h-14 rounded-2xl border flex items-center justify-center text-2xl ${badgeClass} ${
            (showConfetti || showDrawSparkle) ? 'animate-bounce' : ''
          }`}
        >
          {result.kind === 'win' ? (
            <Trophy className="w-7 h-7" />
          ) : result.kind === 'draw' ? (
            <span aria-hidden="true">{result.heroEmoji}</span>
          ) : (
            <span aria-hidden="true">{result.heroEmoji}</span>
          )}
        </div>

        <h3 className={`text-xl sm:text-2xl font-extrabold tracking-tight ${titleClass}`}>
          {result.title}
        </h3>

        <div className="flex items-center justify-center gap-2 text-base" aria-hidden="true">
          {result.accentEmojis.map((em, i) => (
            <span
              key={i}
              className={showDrawSparkle ? 'animate-pulse' : undefined}
            >
              {em}
            </span>
          ))}
        </div>
      </div>

      {/* Winner, Loser, Scores & Rankings Details */}
      <div className="relative z-10 rounded-xl fog-card px-4 py-3 space-y-1.5 text-xs sm:text-sm">
        <p className="font-semibold fog-text">{result.subtitle}</p>

        {result.kind !== 'draw' && result.loserLabel && (
          <p className="text-xs fog-text-muted">
            {result.gameTypeId === 'ludo' ? 'Other players' : 'Opponent'}: {result.loserLabel}
          </p>
        )}

        {result.scoreSummary && (
          <p className="text-xs sm:text-sm font-semibold text-amber-700 dark:text-amber-300 tabular-nums pt-0.5">
            Final Score: {result.scoreSummary}
          </p>
        )}

        {result.positionLabel && (
          <p className="text-xs sm:text-sm font-semibold text-amber-700 dark:text-amber-300 pt-0.5">
            {result.positionLabel}
          </p>
        )}

        {result.rankingSummary && (
          <p className="text-xs fog-text-secondary tabular-nums">
            Standings: {result.rankingSummary}
          </p>
        )}
      </div>

      {/* Friendly Result Message */}
      <p className="relative z-10 text-xs sm:text-sm fog-text-secondary flex items-center justify-center gap-1.5">
        {result.kind === 'win' && !reduceEffects && (
          <Sparkles className="w-4 h-4 text-amber-500 dark:text-amber-400 shrink-0" />
        )}
        <span>{result.message}</span>
      </p>

      {/* Action Buttons: Rematch & Back to Games */}
      <div className="relative z-10 pt-1 flex flex-wrap items-center justify-center gap-2.5">
        {showSharePrizes && (
          <button
            type="button"
            onClick={onSharePrizes}
            className="min-h-[48px] px-4 py-2.5 rounded-xl fog-btn-secondary font-medium text-xs sm:text-sm"
          >
            Share Prizes (P)
          </button>
        )}

        <button
          type="button"
          onClick={onRematch}
          disabled={rematchPending}
          className="min-h-[48px] px-6 py-2.5 rounded-xl bg-amber-400 text-[#0B0E14] font-semibold text-sm flex items-center gap-2 hover:bg-amber-300 disabled:opacity-50 active:scale-[0.98] transition-all whitespace-nowrap shrink-0"
        >
          <span aria-hidden="true">🔄</span>
          <span>Rematch</span>
        </button>

        <button
          type="button"
          onClick={onBackToGames}
          className="min-h-[48px] px-5 py-2.5 rounded-xl fog-btn-secondary font-medium text-sm flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
        >
          <span aria-hidden="true">🏠</span>
          <span>Back to Games</span>
        </button>
      </div>
    </div>
  );
};
