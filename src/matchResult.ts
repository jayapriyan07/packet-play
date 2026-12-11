import type { CarromState } from './games/carrom/types';
import type { LudoState } from './games/ludo/types';
import type { GameOverResult } from './games/types';
import type { GameSession } from './storage';

export type MatchOutcomeKind = 'win' | 'loss' | 'draw';

export interface ResolvedMatchResult {
  kind: MatchOutcomeKind;
  gameTypeId: string;
  title: string;
  heroEmoji: string;
  accentEmojis: string[];
  subtitle: string;
  message: string;
  winnerLabel: string;
  loserLabel: string | null;
  scoreSummary?: string;
  positionLabel?: string;
  rankingSummary?: string;
  resultKey: string;
}

function formatOrdinal(rank: number): string {
  if (rank === 1) return '1st';
  if (rank === 2) return '2nd';
  if (rank === 3) return '3rd';
  return `${rank}th`;
}

function getSlotName(session: GameSession, slot: number): string {
  const member = session.roster.find((r) => r.slot === slot);
  const trimmed = member?.name?.trim();
  return trimmed ? trimmed : `Player ${slot}`;
}

function getActiveSlots(session: GameSession): number[] {
  if (session.turnOrder.length > 0) return session.turnOrder;
  return session.roster
    .filter((s) => s.status === 'host' || s.status === 'joined')
    .map((s) => s.slot);
}

export function resolveMatchResult(
  session: GameSession,
  boardState: unknown,
  gameOver: GameOverResult
): ResolvedMatchResult | null {
  if (!gameOver.over) return null;

  const activeSlots = getActiveSlots(session);
  const localSlot = session.localSlot > 0 ? session.localSlot : session.requestedSlot || 1;
  const resultKey = `${session.gameId}:${session.moves.length}:${gameOver.winner ?? 'draw'}`;

  // 1. TIC-TAC-TOE
  if (session.gameTypeId === 'tic-tac-toe') {
    if (gameOver.winner === null || gameOver.winner === undefined) {
      return {
        kind: 'draw',
        gameTypeId: session.gameTypeId,
        title: "🤝 IT'S A DRAW!",
        heroEmoji: '🤝',
        accentEmojis: ['🤝', '😅', '🎯'],
        subtitle: 'What a close match! Both players are equally matched!',
        message: '🔥 Ready for another challenge?',
        winnerLabel: 'Draw (Equal Match)',
        loserLabel: null,
        resultKey,
      };
    }

    const winningSlots = session.roster
      .filter((s) => activeSlots.includes(s.slot) && s.role === gameOver.winner)
      .map((s) => s.slot);
    const losingSlots = activeSlots.filter((s) => !winningSlots.includes(s));

    const winnerNames =
      winningSlots.length > 0
        ? winningSlots.map((s) => getSlotName(session, s)).join(' & ')
        : gameOver.winner;
    const loserNames =
      losingSlots.length > 0
        ? losingSlots.map((s) => getSlotName(session, s)).join(' & ')
        : null;

    const isLocalWin = winningSlots.includes(localSlot);
    if (isLocalWin) {
      return {
        kind: 'win',
        gameTypeId: session.gameTypeId,
        title: '🏆 YOU WON!',
        heroEmoji: '🏆',
        accentEmojis: ['🏆', '🎉', '✨'],
        subtitle: `Winner: ${winnerNames} (${gameOver.winner})`,
        message:
          session.moves.length <= 6
            ? '🎉 Fantastic! You dominated the game!'
            : '🏆 Victory! Amazing performance!',
        winnerLabel: `${winnerNames} (${gameOver.winner})`,
        loserLabel: loserNames,
        resultKey,
      };
    }

    return {
      kind: 'loss',
      gameTypeId: session.gameTypeId,
      title: '😢 YOU LOST!',
      heroEmoji: '😢',
      accentEmojis: ['😅', '🔥', '🎯'],
      subtitle: `Winner: ${winnerNames} (${gameOver.winner})`,
      message: '😅 So close! Better luck next time! 🔥 Ready for another challenge?',
      winnerLabel: `${winnerNames} (${gameOver.winner})`,
      loserLabel: loserNames,
      resultKey,
    };
  }

  // 2. CARROM
  if (session.gameTypeId === 'carrom') {
    const cState = boardState as CarromState | null;
    const scoreA = cState?.matchScores?.A ?? 0;
    const scoreB = cState?.matchScores?.B ?? 0;
    const isFourPlayer = (cState?.playerCount ?? activeSlots.length) === 4;

    const labelA = isFourPlayer
      ? `Team A (${getSlotName(session, 1)} & ${getSlotName(session, 3)})`
      : getSlotName(session, 1);
    const labelB = isFourPlayer
      ? `Team B (${getSlotName(session, 2)} & ${getSlotName(session, 4)})`
      : getSlotName(session, 2);
    const scoreSummary = `${labelA}: ${scoreA} · ${labelB}: ${scoreB}`;

    const winnerTeam = cState?.winnerTeam ?? (gameOver.winner === 'A' || gameOver.winner === 'B' ? gameOver.winner : null);

    if (!winnerTeam) {
      return {
        kind: 'draw',
        gameTypeId: session.gameTypeId,
        title: "🤝 IT'S A TIE!",
        heroEmoji: '🤝',
        accentEmojis: ['🤝', '😅', '🎯'],
        subtitle: scoreSummary,
        message: "🤝 What a match! It's a tie! 🔥 Ready for another challenge?",
        winnerLabel: 'Tie Match',
        loserLabel: null,
        scoreSummary,
        resultKey,
      };
    }

    const winningSlots = activeSlots.filter((s) => (s === 1 || s === 3 ? 'A' : 'B') === winnerTeam);
    const losingSlots = activeSlots.filter((s) => !winningSlots.includes(s));

    const winnerNames =
      winningSlots.length > 0
        ? winningSlots.map((s) => getSlotName(session, s)).join(' & ')
        : winnerTeam === 'A'
          ? labelA
          : labelB;
    const loserNames =
      losingSlots.length > 0
        ? losingSlots.map((s) => getSlotName(session, s)).join(' & ')
        : null;

    const myTeam = localSlot === 1 || localSlot === 3 ? 'A' : 'B';
    const isLocalWin = myTeam === winnerTeam;

    if (isLocalWin) {
      return {
        kind: 'win',
        gameTypeId: session.gameTypeId,
        title: '🏆 YOU WON!',
        heroEmoji: '🏆',
        accentEmojis: ['🏆', '🎉', '🔥'],
        subtitle: `Winner: ${winnerNames}`,
        message: '🏆 Victory! Amazing performance!',
        winnerLabel: winnerNames,
        loserLabel: loserNames,
        scoreSummary,
        resultKey,
      };
    }

    return {
      kind: 'loss',
      gameTypeId: session.gameTypeId,
      title: '😢 YOU LOST!',
      heroEmoji: '😢',
      accentEmojis: ['😅', '🔥', '🎯'],
      subtitle: `Winner: ${winnerNames}`,
      message: '😅 So close! Better luck next time! 🔥 Ready for another challenge?',
      winnerLabel: winnerNames,
      loserLabel: loserNames,
      scoreSummary,
      resultKey,
    };
  }

  // 3. LUDO (Ludo rules never produce a draw; winnerSlot is authoritative)
  if (session.gameTypeId === 'ludo') {
    const lState = boardState as LudoState | null;
    const ranks =
      lState?.rankings && lState.rankings.length > 0 ? lState.rankings : activeSlots;
    const winnerSlot = lState?.winnerSlot ?? ranks[0] ?? 1;
    const winnerName = getSlotName(session, winnerSlot);
    const losingSlots = ranks.filter((s) => s !== winnerSlot);
    const loserNames =
      losingSlots.length > 0
        ? losingSlots.map((s) => getSlotName(session, s)).join(', ')
        : null;

    const rankingSummary = ranks
      .map((s, idx) => `${formatOrdinal(idx + 1)}: ${getSlotName(session, s)}`)
      .join(' · ');

    const localRankIdx = ranks.indexOf(localSlot);
    const positionLabel =
      localRankIdx >= 0 ? `Your position: ${formatOrdinal(localRankIdx + 1)} place` : undefined;

    if (winnerSlot === localSlot) {
      return {
        kind: 'win',
        gameTypeId: session.gameTypeId,
        title: '🏆 YOU ARE THE CHAMPION!',
        heroEmoji: '🏆',
        accentEmojis: ['🏆', '🎉', '🎲'],
        subtitle: `Champion: ${winnerName}`,
        message: '🎉 Fantastic! You dominated the game!',
        winnerLabel: winnerName,
        loserLabel: loserNames,
        positionLabel,
        rankingSummary,
        resultKey,
      };
    }

    return {
      kind: 'loss',
      gameTypeId: session.gameTypeId,
      title: '😢 BETTER LUCK NEXT TIME!',
      heroEmoji: '😢',
      accentEmojis: ['😅', '🎯', '🔥'],
      subtitle: `Winner: ${winnerName}`,
      message: '😅 So close! Better luck next time!',
      winnerLabel: winnerName,
      loserLabel: loserNames,
      positionLabel,
      rankingSummary,
      resultKey,
    };
  }

  // Fallback for any future plugin
  if (gameOver.winner === null || gameOver.winner === undefined) {
    return {
      kind: 'draw',
      gameTypeId: session.gameTypeId,
      title: "🤝 IT'S A DRAW!",
      heroEmoji: '🤝',
      accentEmojis: ['🤝', '😅', '🎯'],
      subtitle: 'What a close match! Both players are equally matched!',
      message: '🔥 Ready for another challenge?',
      winnerLabel: 'Draw',
      loserLabel: null,
      resultKey,
    };
  }

  const winningSlots = session.roster
    .filter(
      (s) =>
        activeSlots.includes(s.slot) &&
        (s.role === gameOver.winner || String(s.slot) === gameOver.winner)
    )
    .map((s) => s.slot);
  const losingSlots = activeSlots.filter((s) => !winningSlots.includes(s));
  const winnerNames =
    winningSlots.map((s) => getSlotName(session, s)).join(' & ') || gameOver.winner;
  const loserNames = losingSlots.map((s) => getSlotName(session, s)).join(' & ') || null;

  const isLocalWin = winningSlots.includes(localSlot);
  return isLocalWin
    ? {
        kind: 'win',
        gameTypeId: session.gameTypeId,
        title: '🏆 YOU WON!',
        heroEmoji: '🏆',
        accentEmojis: ['🏆', '🎉', '✨'],
        subtitle: `Winner: ${winnerNames}`,
        message: '🏆 Victory! Amazing performance!',
        winnerLabel: winnerNames,
        loserLabel: loserNames,
        resultKey,
      }
    : {
        kind: 'loss',
        gameTypeId: session.gameTypeId,
        title: '😢 YOU LOST!',
        heroEmoji: '😢',
        accentEmojis: ['😅', '🔥', '🎯'],
        subtitle: `Winner: ${winnerNames}`,
        message: '😅 So close! Better luck next time!',
        winnerLabel: winnerNames,
        loserLabel: loserNames,
        resultKey,
      };
}
