import React from 'react';
import type { LudoHouseRules } from './types';

interface LudoHouseRulesPanelProps {
  rules: LudoHouseRules;
  editable: boolean;
  onChange?: (next: LudoHouseRules) => void;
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

export const LudoHouseRulesPanel: React.FC<LudoHouseRulesPanelProps> = ({
  rules,
  editable,
  onChange,
}) => {
  const toggle = (key: keyof LudoHouseRules) => {
    if (!editable || !onChange) return;
    onChange({
      ...rules,
      [key]: !rules[key],
    });
  };

  return (
    <div className="rounded-xl fog-subcard px-3.5 py-2 divide-y divide-[var(--fog-border)]">
      <ToggleRow
        label="Need a 6 to leave home"
        description="Pawns in the home base can only enter the track on a roll of 6"
        checked={rules.needSixToLeaveHome}
        editable={editable}
        onToggle={() => toggle('needSixToLeaveHome')}
      />
      <ToggleRow
        label="Rolling 6 gives an extra turn"
        description="Roll again immediately after moving a pawn with a 6"
        checked={rules.sixGivesExtraTurn}
        editable={editable}
        onToggle={() => toggle('sixGivesExtraTurn')}
      />
      <ToggleRow
        label="Three 6s in a row cancels turn"
        description="Rolling three consecutive 6s forfeits the third roll and passes turn"
        checked={rules.threeSixesCancelTurn}
        editable={editable}
        onToggle={() => toggle('threeSixesCancelTurn')}
      />
      <ToggleRow
        label="Capture opponent pawns"
        description="Landing on an opponent outside safe start/star squares sends them home"
        checked={rules.captureOpponentPawns}
        editable={editable}
        onToggle={() => toggle('captureOpponentPawns')}
      />
      <ToggleRow
        label="Capture gives an extra turn"
        description="Earn a bonus roll right after sending an opponent's pawn home"
        checked={rules.captureGivesExtraTurn}
        editable={editable}
        onToggle={() => toggle('captureGivesExtraTurn')}
      />
      <ToggleRow
        label="Double-pawn blocks"
        description="Two pawns of the same color on one square form an impassable barrier"
        checked={rules.blocksEnabled}
        editable={editable}
        onToggle={() => toggle('blocksEnabled')}
      />
      <ToggleRow
        label="Exact roll to finish"
        description="Must roll the exact remaining steps to enter the center finish triangle"
        checked={rules.exactRollToFinish}
        editable={editable}
        onToggle={() => toggle('exactRollToFinish')}
      />
      <ToggleRow
        label="Finish gives an extra turn"
        description="Earn a bonus roll whenever a pawn reaches the center finish"
        checked={rules.finishGivesExtraTurn}
        editable={editable}
        onToggle={() => toggle('finishGivesExtraTurn')}
      />
    </div>
  );
};
