import { BookOpen, ChevronDown, ChevronUp, Lock } from 'lucide-react';
import React, { useState } from 'react';
import { RULES_CONFIG, VERSION } from '../config';
import { DEFAULT_CARROM_RULES } from '../games/carrom/types';
import { DEFAULT_LUDO_RULES } from '../games/ludo/types';
import { type GameSession, getSeriesFormatLabel } from '../storage';
import { DEFAULT_ROOM_VOUCHER_CONFIG } from '../vouchers/types';

interface GameRulesCardProps {
  session: GameSession;
  compact?: boolean;
}

export const GameRulesCard: React.FC<GameRulesCardProps> = ({ session, compact = false }) => {
  const [expanded, setExpanded] = useState(!compact);

  const carromRules = session.houseRules ?? {
    ...RULES_CONFIG.carrom,
    doubles: session.targetPlayers === 4,
  };
  const ludoRules = session.ludoRules ?? RULES_CONFIG.ludo ?? DEFAULT_LUDO_RULES;
  const seriesKind = session.seriesConfig?.kind ?? RULES_CONFIG.series.kind;
  const targetWins = session.seriesConfig?.targetWins ?? RULES_CONFIG.series.targetWins;
  const voucherCfg = session.voucherConfig ?? {
    ...DEFAULT_ROOM_VOUCHER_CONFIG,
    paused: RULES_CONFIG.voucher.paused,
    mode: RULES_CONFIG.voucher.mode,
    expiryDays: RULES_CONFIG.voucher.expiryDays,
    multiRule: RULES_CONFIG.voucher.multiRule,
  };

  const seriesLabel = getSeriesFormatLabel({
    kind: seriesKind,
    targetWins,
  });

  const voucherModeLabel = voucherCfg.paused
    ? 'Paused (just for fun)'
    : voucherCfg.mode === 'surprise'
      ? 'Surprise (Shared seed)'
      : 'Choose (Winner picks)';

  const gameRuleItems: Array<{ label: string; value: string }> = (() => {
    if (session.gameTypeId === 'carrom') {
      const targetLabel =
        carromRules.winningPoints === 1
          ? 'Single board'
          : `${carromRules.winningPoints} points`;
      return [
        { label: 'Format', value: carromRules.doubles ? '4P Doubles' : '2P Singles' },
        { label: 'Winning target', value: targetLabel },
        { label: 'Queen cover', value: carromRules.queenCoverRequired ? 'Required' : 'Not required' },
        { label: 'Center break', value: carromRules.breakMustHitCenter ? 'Required' : 'Any shot' },
        {
          label: 'Foul penalty',
          value: carromRules.foulPenaltyReturnsPiece ? 'Returns 1 piece' : 'No piece returned',
        },
        {
          label: 'Opponent piece',
          value: carromRules.opponentPieceEndsTurn ? 'Ends turn' : 'Keep turn',
        },
        {
          label: 'Last piece rule',
          value: carromRules.lastPieceAfterQueen
            ? 'Must cover/pocket before end'
            : 'Allowed anytime',
        },
      ];
    }

    if (session.gameTypeId === 'ludo') {
      return [
        { label: 'Leave yard', value: ludoRules.needSixToLeaveHome ? 'Roll 6' : 'Any roll' },
        { label: 'Extra turn on 6', value: ludoRules.sixGivesExtraTurn ? 'Yes' : 'No' },
        { label: 'Three 6s in a row', value: ludoRules.threeSixesCancelTurn ? 'Cancels turn' : 'Allowed' },
        { label: 'Captures', value: ludoRules.captureOpponentPawns ? 'Send back home' : 'Disabled' },
        { label: 'Capture bonus', value: ludoRules.captureGivesExtraTurn ? 'Extra turn' : 'None' },
        { label: 'Stacked blocks', value: ludoRules.blocksEnabled ? 'Enabled' : 'Disabled' },
        { label: 'Finish roll', value: ludoRules.exactRollToFinish ? 'Exact roll' : 'Any >= roll' },
        { label: 'Finish bonus', value: ludoRules.finishGivesExtraTurn ? 'Extra turn' : 'None' },
      ];
    }

    return [
      {
        label: 'Grid',
        value: `${RULES_CONFIG.ticTacToe.boardSize}×${RULES_CONFIG.ticTacToe.boardSize}`,
      },
      {
        label: 'Win condition',
        value: `${RULES_CONFIG.ticTacToe.winLength} in a row`,
      },
      { label: 'Draw', value: 'Full board with no winner' },
    ];
  })();

  const resolvedCarromDefaults = DEFAULT_CARROM_RULES;
  void resolvedCarromDefaults;

  return (
    <div className="rounded-xl fog-subcard p-3.5 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <BookOpen className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
          <h3 className="text-xs font-semibold fog-text uppercase tracking-wider">Game rules</h3>
          <span className="inline-flex items-center gap-1 rounded-md border border-[var(--fog-border)] px-1.5 py-0.5 text-[10px] font-medium fog-text-muted">
            <Lock className="w-2.5 h-2.5" />
            v{VERSION}
          </span>
        </div>

        {compact ? (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="min-h-[32px] px-2 rounded-lg text-[11px] font-medium fog-text-secondary hover:opacity-80 flex items-center gap-1 shrink-0"
          >
            {expanded ? 'Hide' : 'View'}
            {expanded ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>
        ) : (
          <span className="text-[11px] fog-text-muted">Read-only</span>
        )}
      </div>

      {expanded && (
        <div className="space-y-2 pt-1 border-t border-[var(--fog-border)]">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {gameRuleItems.map((item) => (
              <div
                key={item.label}
                className="flex items-center justify-between gap-2 rounded-lg fog-card px-2.5 py-1.5 text-xs"
              >
                <span className="fog-text-muted">{item.label}</span>
                <span className="font-medium fog-text text-right">{item.value}</span>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            <div className="flex items-center justify-between gap-2 rounded-lg fog-card px-2.5 py-1.5 text-xs">
              <span className="fog-text-muted">Series</span>
              <span className="font-medium fog-text">{seriesLabel}</span>
            </div>
            <div className="flex items-center justify-between gap-2 rounded-lg fog-card px-2.5 py-1.5 text-xs">
              <span className="fog-text-muted">Vouchers</span>
              <span className="font-medium fog-text text-right">{voucherModeLabel}</span>
            </div>
            {!voucherCfg.paused && (
              <div className="flex items-center justify-between gap-2 rounded-lg fog-card px-2.5 py-1.5 text-xs">
                <span className="fog-text-muted">Voucher expiry</span>
                <span className="font-medium fog-text tabular-nums">{voucherCfg.expiryDays} days</span>
              </div>
            )}
            {!voucherCfg.paused && session.targetPlayers > 2 && (
              <div className="flex items-center justify-between gap-2 rounded-lg fog-card px-2.5 py-1.5 text-xs">
                <span className="fog-text-muted">Multi-player prize</span>
                <span className="font-medium fog-text">
                  {voucherCfg.multiRule === 'last_place' ? 'Last place only' : 'Each loser'}
                </span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
