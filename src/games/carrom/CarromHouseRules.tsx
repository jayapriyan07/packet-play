import React from 'react';
import type { CarromHouseRules } from './types';

interface CarromHouseRulesPanelProps {
  rules: CarromHouseRules;
  editable: boolean;
  onChange?: (next: CarromHouseRules) => void;
  hideDoubles?: boolean;
}

interface ToggleRowProps {
  label: string;
  description: string;
  checked: boolean;
  editable: boolean;
  onToggle: () => void;
}

const ToggleRow: React.FC<ToggleRowProps> = ({
  label,
  description,
  checked,
  editable,
  onToggle,
}) => (
  <div className="flex items-center justify-between gap-3 py-2.5">
    <div className="min-w-0">
      <div className="text-xs sm:text-sm font-medium fog-text">{label}</div>
      <div className="text-[11px] fog-text-muted leading-snug">{description}</div>
    </div>
    {editable ? (
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={onToggle}
        className={`min-h-[40px] min-w-[68px] px-3 rounded-xl border text-xs font-semibold transition-colors shrink-0 ${
          checked
            ? 'bg-emerald-400/15 border-emerald-500/60 dark:border-emerald-400/60 text-emerald-700 dark:text-emerald-300'
            : 'fog-card fog-text-muted'
        }`}
      >
        {checked ? 'ON' : 'OFF'}
      </button>
    ) : (
      <span
        className={`text-xs font-semibold px-2.5 py-1 rounded-lg border shrink-0 ${
          checked
            ? 'bg-emerald-400/10 border-emerald-500/40 dark:border-emerald-400/35 text-emerald-700 dark:text-emerald-300'
            : 'fog-card fog-text-muted'
        }`}
      >
        {checked ? 'ON' : 'OFF'}
      </span>
    )}
  </div>
);

export const CarromHouseRulesPanel: React.FC<CarromHouseRulesPanelProps> = ({
  rules,
  editable,
  onChange,
  hideDoubles = false,
}) => {
  const toggle = (key: keyof Omit<CarromHouseRules, 'winningPoints'>) => {
    if (!editable || !onChange) return;
    onChange({
      ...rules,
      [key]: !rules[key],
    });
  };

  const setWinningPoints = (pts: 15 | 25 | 1) => {
    if (!editable || !onChange) return;
    onChange({
      ...rules,
      winningPoints: pts,
    });
  };

  return (
    <div className="rounded-xl fog-subcard px-3.5 py-2 divide-y divide-[var(--fog-border)]">
      <ToggleRow
        label="Queen cover required"
        description="Pocket your own piece on the same or next shot to keep the Red Queen"
        checked={rules.queenCoverRequired}
        editable={editable}
        onToggle={() => toggle('queenCoverRequired')}
      />
      <ToggleRow
        label="Foul penalty returns a piece"
        description="Striker pocket or board foul returns a pocketed piece or adds an owed piece"
        checked={rules.foulPenaltyReturnsPiece}
        editable={editable}
        onToggle={() => toggle('foulPenaltyReturnsPiece')}
      />
      <ToggleRow
        label="Opponent piece ends turn"
        description="Pocketing only an opponent's piece passes the turn immediately"
        checked={rules.opponentPieceEndsTurn}
        editable={editable}
        onToggle={() => toggle('opponentPieceEndsTurn')}
      />
      <ToggleRow
        label="Last piece after queen"
        description="Cannot clear your final piece before the queen is pocketed and covered"
        checked={rules.lastPieceAfterQueen}
        editable={editable}
        onToggle={() => toggle('lastPieceAfterQueen')}
      />

      {/* Winning points selector */}
      <div className="py-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-xs sm:text-sm font-medium fog-text">
              Winning points
            </div>
            <div className="text-[11px] fog-text-muted">
              Target score to win the match
            </div>
          </div>
          {!editable && (
            <span className="text-xs font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
              {rules.winningPoints === 1 ? 'Single board' : `${rules.winningPoints} pts`}
            </span>
          )}
        </div>

        {editable && (
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { value: 15, label: '15 pts' },
                { value: 25, label: '25 pts' },
                { value: 1, label: 'Single board' },
              ] as const
            ).map((opt) => {
              const active = rules.winningPoints === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setWinningPoints(opt.value)}
                  className={`min-h-[42px] rounded-xl border text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-amber-400/15 border-amber-500 dark:border-amber-400 text-amber-700 dark:text-amber-300'
                      : 'fog-card fog-text-secondary hover:border-amber-500/40 dark:hover:border-white/25'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <ToggleRow
        label="Break shot must hit center"
        description="First shot of each board must strike the center rack (up to 3 retakes)"
        checked={rules.breakMustHitCenter}
        editable={editable}
        onToggle={() => toggle('breakMustHitCenter')}
      />

      {!hideDoubles && (
        <ToggleRow
          label="Doubles (4 players)"
          description="Partners on opposite sides (P1 & P3 White, P2 & P4 Black) share score"
          checked={rules.doubles}
          editable={editable}
          onToggle={() => toggle('doubles')}
        />
      )}
    </div>
  );
};
