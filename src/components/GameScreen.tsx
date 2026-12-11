import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Camera,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  Copy,
  Gift,
  Lock,
  Maximize2,
  MessageSquare,
  Minimize2,
  QrCode,
  RefreshCw,
  Send,
  Share2,
  Smartphone,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AvatarGlyph } from '../avatars';
import { GameRulesCard } from './GameRulesCard';
import { PrizeLogoBadge } from './PrizeLogoBadge';
import { type CarromState } from '../games/carrom/types';
import { type LudoState } from '../games/ludo/types';
import { getGamePlugin } from '../games/registry';
import { SLOT_APPEARANCES } from '../games/types';
import {
  buildSmsHref,
  formatShareMessageForOutbox,
  MAX_CHAT_LENGTH,
  REACTION_OPTIONS,
  sortOutboxForSending,
} from '../packet';
import {
  playErrorSound,
  playMoveSound,
  playReactionSound,
  playReceiveSound,
  playSeriesWinSound,
  playWinSound,
} from '../sound';
import {
  type AppliedReactionEvent,
  applyIncomingPacketInput,
  formatSeriesScoreSummary,
  type GameSession,
  getAvailablePrizesForSlot,
  getCurrentTurnSlot,
  getPendingOutboxBundle,
  getSeriesFormatLabel,
  hasRemoteRosterPlayers,
  type InboxRouteResult,
  isLocalRosterMember,
  issueWinnerVoucher,
  makeLocalMove,
  markOutboxEntriesSent,
  markOutboxEntryFailed,
  type PlayerProfile,
  proposeRematch,
  queueBoardSyncRequest,
  queueBoardSyncSnapshot,
  queueLocalChat,
  queueLocalReaction,
  replaySessionGameState,
  requeueOutboxEntry,
  respondToRematch,
  setSessionSlotPhoto,
  type ShareMethod,
  syncLocalPrizesToSession,
} from '../storage';
import {
  DEFAULT_ROOM_VOUCHER_CONFIG,
  pickSurprisePrizeDeterministic,
} from '../vouchers/types';
import { getThemeCssVariables, resolveGameTheme } from '../themes';
import { buildRoomInviteSharePayload } from '../invite';
import { resolveMatchResult } from '../matchResult';
import { FriendPhotoModal } from './FriendPhotoModal';
import { LobbyPanel } from './LobbyPanel';
import { MatchResultCard } from './MatchResultCard';
import { PasteInboxCard } from './PasteInboxCard';
import { type QrInviteLinkConfig, QrScanModal, QrShowModal } from './QrModals';
import { ThemeBackdrop } from './ThemeBackdrop';
import { type LoserVoucherTarget, VoucherRewardModal } from './VoucherRewardModal';

interface GameScreenProps {
  session: GameSession;
  allGames: GameSession[];
  profile: PlayerProfile;
  onUpdateSession: (updated: GameSession) => void;
  onApplyRouteResult: (result: InboxRouteResult) => void;
  onOpenGame: (gameId: string) => void;
  onJoinMissingGame: (gameId: string, isPrivate: boolean, rawPacket: string) => void;
  onChangePreferredShareMethod: (method: ShareMethod) => void;
  onToggleSound?: () => void;
  onBack: () => void;
  onRematchCreated: (newSession: GameSession, previousSession?: GameSession) => void;
  onOpenWallet?: () => void;
  onRefreshVouchers?: () => void;
}

const QUICK_REPLIES = ['GG', 'Your turn', 'Rematch?'];

interface FloatingEmojiItem extends AppliedReactionEvent {
  leftPct: number;
}

const CONFETTI_PIECES = [
  { left: '8%', delay: '0ms', color: '#FBBF24' },
  { left: '19%', delay: '120ms', color: '#2DD4BF' },
  { left: '31%', delay: '60ms', color: '#FB7185' },
  { left: '44%', delay: '180ms', color: '#60A5FA' },
  { left: '56%', delay: '40ms', color: '#34D399' },
  { left: '68%', delay: '150ms', color: '#FBBF24' },
  { left: '80%', delay: '90ms', color: '#2DD4BF' },
  { left: '91%', delay: '210ms', color: '#F472B6' },
];

export const GameScreen: React.FC<GameScreenProps> = ({
  session,
  allGames,
  profile,
  onUpdateSession,
  onApplyRouteResult,
  onOpenGame,
  onJoinMissingGame,
  onChangePreferredShareMethod,
  onToggleSound,
  onBack,
  onRematchCreated,
  onOpenWallet,
  onRefreshVouchers,
}) => {
  const plugin = getGamePlugin(session.gameTypeId);
  const isLobbyPhase = session.phase === 'lobby';
  const resolvedTheme = useMemo(
    () =>
      isLobbyPhase
        ? resolveGameTheme(null, false, profile.colorMode)
        : resolveGameTheme(plugin, profile.gameThemesEnabled, profile.colorMode),
    [isLobbyPhase, plugin, profile.gameThemesEnabled, profile.colorMode]
  );
  const themeStyle = useMemo(() => getThemeCssVariables(resolvedTheme), [resolvedTheme]);
  const soundStyle = resolvedTheme.soundStyle;

  const [chatInput, setChatInput] = useState('');
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [copiedBundle, setCopiedBundle] = useState(false);
  const [showQrModal, setShowQrModal] = useState<{
    text: string;
    title: string;
    subtitle?: string;
    inviteLink?: QrInviteLinkConfig;
  } | null>(null);
  const [showScanner, setShowScanner] = useState(false);
  const [qrInboxSignal, setQrInboxSignal] = useState<{ seq: number; text: string } | null>(null);
  const [showOutbox, setShowOutbox] = useState(false);
  const [activeDockTab, setActiveDockTab] = useState<'chat' | 'sync' | 'info'>('chat');
  const [focusMode, setFocusMode] = useState(false);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [playAllSides, setPlayAllSides] = useState(false);
  const [rewardModalOpen, setRewardModalOpen] = useState(false);
  const [floatingReactions, setFloatingReactions] = useState<FloatingEmojiItem[]>([]);
  const [reactionCooldownMs, setReactionCooldownMs] = useState(0);
  const [celebrateBurst, setCelebrateBurst] = useState(false);
  const [friendPhotoSlot, setFriendPhotoSlot] = useState<number | null>(null);
  const autoOpenedBoardRef = useRef<string | null>(null);
  const seriesClinchedSoundRef = useRef<string | null>(null);
  const celebratedResultKeyRef = useRef<string | null>(null);
  const lastChatStateRef = useRef<{ gameId: string; len: number }>({
    gameId: session.gameId,
    len: session.chat.length,
  });

  useEffect(() => {
    setPlayAllSides(false);
    setRewardModalOpen(false);
    setFocusMode(false);
    setActiveDockTab('chat');
    setUnreadChatCount(0);
    autoOpenedBoardRef.current = null;
    celebratedResultKeyRef.current = null;
    setCelebrateBurst(false);
    setReactionCooldownMs(0);
  }, [session.gameId]);

  useEffect(() => {
    if (lastChatStateRef.current.gameId !== session.gameId) {
      lastChatStateRef.current = { gameId: session.gameId, len: session.chat.length };
      setUnreadChatCount(0);
      return;
    }
    const prevLen = lastChatStateRef.current.len;
    const nextLen = session.chat.length;
    lastChatStateRef.current.len = nextLen;
    if (!focusMode && activeDockTab === 'chat') {
      if (unreadChatCount !== 0) setUnreadChatCount(0);
      return;
    }
    if (nextLen > prevLen) {
      const addedRemote = session.chat
        .slice(prevLen)
        .filter((msg) => msg.sender === 'remote').length;
      if (addedRemote > 0) {
        setUnreadChatCount((c) => c + addedRemote);
      }
    }
  }, [session.gameId, session.chat, activeDockTab, focusMode, unreadChatCount]);

  useEffect(() => {
    if (reactionCooldownMs <= 0) return;
    const timer = window.setInterval(() => {
      setReactionCooldownMs((prev) => Math.max(0, prev - 250));
    }, 250);
    return () => window.clearInterval(timer);
  }, [reactionCooldownMs > 0]);

  const boardState = useMemo(() => replaySessionGameState(session), [session]);

  const gameOver = useMemo(() => {
    if (!plugin || !boardState) return { over: false };
    return plugin.isGameOver(boardState);
  }, [plugin, boardState]);

  const matchResult = useMemo(
    () => resolveMatchResult(session, boardState, gameOver),
    [session, boardState, gameOver]
  );

  useEffect(() => {
    if (!matchResult) return;
    if (celebratedResultKeyRef.current === matchResult.resultKey) return;
    celebratedResultKeyRef.current = matchResult.resultKey;
    if (profile.reduceEffects) return;
    setCelebrateBurst(true);
    const timer = window.setTimeout(() => {
      setCelebrateBurst(false);
    }, 2600);
    return () => window.clearTimeout(timer);
  }, [matchResult, profile.reduceEffects]);

  const currentTurnSlot = useMemo(() => getCurrentTurnSlot(session), [session]);
  const currentTurnPlayer = useMemo(
    () => session.roster.find((s) => s.slot === currentTurnSlot),
    [session.roster, currentTurnSlot]
  );

  const isMyTurn =
    session.phase !== 'lobby' &&
    !gameOver.over &&
    !!currentTurnPlayer &&
    (playAllSides || currentTurnPlayer.isLocal || currentTurnSlot === session.localSlot);

  const rosterMember = useMemo(() => isLocalRosterMember(session), [session]);

  const statusText = useMemo(() => {
    if (gameOver.over) {
      return gameOver.reason ?? 'Game over';
    }
    if (!currentTurnPlayer) return 'Waiting for friend';
    if (currentTurnSlot === session.localSlot) return 'Your turn';
    if (currentTurnPlayer.isLocal) return `${currentTurnPlayer.name}'s turn`;
    return session.turnOrder.length > 2
      ? `Waiting for ${currentTurnPlayer.name}`
      : 'Waiting for friend';
  }, [gameOver, currentTurnPlayer, currentTurnSlot, session.localSlot, session.turnOrder.length]);

  const { entries: pendingEntries, bundleText } = useMemo(
    () => getPendingOutboxBundle(session),
    [session]
  );

  const orderedOutboxAll = useMemo(
    () => sortOutboxForSending(session.outbox),
    [session.outbox]
  );

  const voucherOutcome = useMemo(() => {
    if (!boardState || session.phase === 'lobby') return null;
    const cfg = session.voucherConfig ?? DEFAULT_ROOM_VOUCHER_CONFIG;
    if (cfg.paused) return null;

    const activeSlots =
      session.turnOrder.length > 0
        ? session.turnOrder
        : session.roster
            .filter((s) => s.status === 'host' || s.status === 'joined')
            .map((s) => s.slot);

    let boardKey = '';
    let winningSlots: number[] = [];
    let losingSlots: number[] = [];

    if (session.gameTypeId === 'carrom') {
      const cState = boardState as CarromState;
      if (!cState.boardOver && !cState.matchOver) return null;
      const winnerTeam = cState.lastBoardSummary?.winnerTeam ?? cState.winnerTeam;
      if (!winnerTeam) return null;
      const bNum = cState.lastBoardSummary?.boardNumber ?? cState.boardNumber;
      boardKey = `board-${bNum}`;
      winningSlots = activeSlots.filter((s) => (s === 1 || s === 3 ? 'A' : 'B') === winnerTeam);
      losingSlots = activeSlots.filter((s) => !winningSlots.includes(s));
    } else if (session.gameTypeId === 'ludo') {
      if (!gameOver.over) return null;
      const lState = boardState as LudoState;
      const ranks = lState.rankings?.length ? lState.rankings : activeSlots;
      const winnerSlot = lState.winnerSlot ?? ranks[0];
      if (!winnerSlot) return null;
      boardKey = 'match';
      winningSlots = [winnerSlot];
      losingSlots = ranks.filter((s) => s !== winnerSlot);
    } else {
      if (!gameOver.over || !gameOver.winner) return null;
      boardKey = 'match';
      winningSlots = session.roster
        .filter(
          (s) =>
            activeSlots.includes(s.slot) &&
            (s.role === gameOver.winner || String(s.slot) === gameOver.winner)
        )
        .map((s) => s.slot);
      losingSlots = activeSlots.filter((s) => !winningSlots.includes(s));
    }

    if (winningSlots.length === 0 || losingSlots.length === 0) return null;

    const filteredLosers =
      cfg.multiRule === 'last_place' && losingSlots.length > 1
        ? [losingSlots[losingSlots.length - 1]]
        : losingSlots;

    const toSlot = winningSlots.includes(session.localSlot)
      ? session.localSlot
      : winningSlots[0];
    const toName = session.roster.find((s) => s.slot === toSlot)?.name || `Player ${toSlot}`;

    const targets: LoserVoucherTarget[] = [];
    for (const fromSlot of filteredLosers) {
      const prizes = getAvailablePrizesForSlot(session, fromSlot);
      if (prizes.length === 0) continue;
      const fromName =
        session.roster.find((s) => s.slot === fromSlot)?.name || `Player ${fromSlot}`;
      const alreadyClaimedVoucher = (session.vouchers ?? []).find(
        (v) => v.fromSlot === fromSlot && (v.boardKey === boardKey || v.voucherId.endsWith(`-${boardKey.replace(/[^a-z0-9]/gi, '')}`))
      );
      targets.push({
        fromSlot,
        fromName,
        prizes,
        alreadyClaimedVoucher,
      });
    }

    if (targets.length === 0) return null;

    const isLocalWinner = winningSlots.some((s) => {
      const slotObj = session.roster.find((r) => r.slot === s);
      return s === session.localSlot || Boolean(slotObj?.isLocal);
    });
    const isLocalLoser = targets.some((t) => {
      const slotObj = session.roster.find((r) => r.slot === t.fromSlot);
      return t.fromSlot === session.localSlot || Boolean(slotObj?.isLocal);
    });
    const hasUnclaimed = targets.some((t) => !t.alreadyClaimedVoucher);

    return {
      cfg,
      boardKey,
      toSlot,
      toName,
      targets,
      isLocalWinner,
      isLocalLoser,
      hasUnclaimed,
    };
  }, [boardState, gameOver, session]);

  useEffect(() => {
    if (!voucherOutcome || !voucherOutcome.isLocalWinner || !voucherOutcome.hasUnclaimed) return;
    if (session.moves.length === 0) return;
    const key = `${session.gameId}:${voucherOutcome.boardKey}`;
    if (autoOpenedBoardRef.current === key) return;
    autoOpenedBoardRef.current = key;
    setRewardModalOpen(true);
  }, [voucherOutcome, session.gameId, session.moves.length]);

  const seriesClinchedWinners = useMemo(() => {
    if (!session.series || !session.series.clinchedMemberIds?.length) return [];
    const set = new Set(session.series.clinchedMemberIds);
    return session.series.participants.filter((p) => set.has(p.memberId));
  }, [session.series]);

  useEffect(() => {
    if (!gameOver.over || seriesClinchedWinners.length === 0) return;
    const clinchKey = `${session.gameId}:${session.series?.seriesId ?? ''}`;
    if (seriesClinchedSoundRef.current === clinchKey) return;
    seriesClinchedSoundRef.current = clinchKey;
    playSeriesWinSound(profile.soundEnabled);
  }, [gameOver.over, seriesClinchedWinners.length, session.gameId, session.series?.seriesId, profile.soundEnabled]);

  const spawnReactionEvents = (events: AppliedReactionEvent[]) => {
    if (events.length === 0 || !profile.reactionsEnabled) return;
    const seeded: FloatingEmojiItem[] = events.map((evt, idx) => ({
      ...evt,
      leftPct: 16 + (((evt.slot * 23 + idx * 19 + Math.floor(Math.random() * 25)) % 68)),
    }));
    setFloatingReactions((prev) => [...prev.slice(-10), ...seeded]);
    events.forEach((evt, i) => {
      window.setTimeout(
        () => playReactionSound(profile.soundEnabled, evt.emojiCode, soundStyle),
        i * 90
      );
      window.setTimeout(() => {
        setFloatingReactions((prev) => prev.filter((item) => item.id !== evt.id));
      }, 2200);
    });
  };

  if (!plugin || !boardState) {
    return (
      <div className="p-6 text-center space-y-4">
        <p className="fog-text-secondary">Unknown game plugin: {session.gameTypeId}</p>
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] px-5 py-2.5 rounded-xl fog-btn-secondary font-medium"
        >
          Back
        </button>
      </div>
    );
  }

  const BoardComponent = plugin.Board;

  const handleBoardMove = (moveData: string) => {
    const res = makeLocalMove(session, moveData, { playAllSides });
    if (res.error) {
      playErrorSound(profile.soundEnabled);
      setFeedback({ kind: 'err', text: res.error });
      return;
    }
    onUpdateSession(res.session);
    if (res.gameEndedWin) {
      playWinSound(profile.soundEnabled, soundStyle);
    } else {
      playMoveSound(profile.soundEnabled, soundStyle);
    }
    const hasRemote = res.session.roster.some(
      (s) => (s.status === 'host' || s.status === 'joined') && !s.isLocal
    );
    if (hasRemote) {
      setFeedback({
        kind: 'ok',
        text: 'Move ready to send. Copy, send via SMS, or show QR to your friend.',
      });
    } else {
      setFeedback(null);
    }
  };

  const handleSendChat = (textToQueue: string) => {
    const res = queueLocalChat(session, textToQueue);
    if (res.error) {
      playErrorSound(profile.soundEnabled);
      setFeedback({ kind: 'err', text: res.error });
      return;
    }
    onUpdateSession(res.session);
    setChatInput('');
    playMoveSound(profile.soundEnabled, soundStyle);
    setFeedback({
      kind: 'ok',
      text: 'Chat packet queued. Share the packet below so your friend receives it.',
    });
  };

  const handleSendReaction = (emojiCode: string) => {
    const res = queueLocalReaction(session, emojiCode);
    if (res.error) {
      playErrorSound(profile.soundEnabled);
      if (res.cooldownRemainingMs) {
        setReactionCooldownMs(res.cooldownRemainingMs);
      }
      setFeedback({ kind: 'err', text: res.error });
      return;
    }
    onUpdateSession(res.session);
    setReactionCooldownMs(2000);
    if (res.reactionEvent) {
      spawnReactionEvents([res.reactionEvent]);
    }
    if (res.packetRaw) {
      setFeedback({
        kind: 'ok',
        text: 'Reaction queued in Send to Friend (sent after moves & chat).',
      });
    }
  };

  const handleProposeRematch = () => {
    const res = proposeRematch(session);
    onUpdateSession(res.session);
    if (res.rematchSession) {
      playMoveSound(profile.soundEnabled, soundStyle);
      onRematchCreated(res.rematchSession, res.session);
      return;
    }
    playMoveSound(profile.soundEnabled, soundStyle);
    setFeedback({
      kind: 'ok',
      text: 'Rematch request queued! Share the Y packet below with your friends.',
    });
  };

  const handleRespondRematch = (decision: 'accept' | 'decline') => {
    const res = respondToRematch(session, decision);
    if (res.error) {
      playErrorSound(profile.soundEnabled);
      setFeedback({ kind: 'err', text: res.error });
      return;
    }
    onUpdateSession(res.session);
    if (decision === 'decline') {
      playMoveSound(profile.soundEnabled, soundStyle);
      setFeedback({
        kind: 'ok',
        text: 'Maybe later — decline packet queued to share.',
      });
      return;
    }
    if (res.rematchSession) {
      playWinSound(profile.soundEnabled, soundStyle);
      onRematchCreated(res.rematchSession, res.session);
    } else {
      playMoveSound(profile.soundEnabled, soundStyle);
      setFeedback({
        kind: 'ok',
        text: 'Accepted rematch! Share the Y packet below while waiting for other players.',
      });
    }
  };

  const rememberShareIfEnabled = (method: ShareMethod) => {
    if (profile.rememberShareMethod && profile.preferredShareMethod !== method) {
      onChangePreferredShareMethod(method);
    }
  };

  const markPendingAsSent = (ids: string[]) => {
    if (ids.length === 0) return;
    const updated = markOutboxEntriesSent(session, ids);
    onUpdateSession(updated);
  };

  const handleCopyBundle = async (text: string, ids: string[]) => {
    try {
      await navigator.clipboard.writeText(text);
      markPendingAsSent(ids);
      rememberShareIfEnabled('copy');
      setCopiedBundle(true);
      setTimeout(() => setCopiedBundle(false), 1800);
    } catch {
      setFeedback({ kind: 'err', text: 'Clipboard blocked. Select and copy the packet text manually.' });
    }
  };

  const handleNativeShare = async (shareText: string, ids: string[]) => {
    if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') return;
    try {
      await navigator.share({ text: shareText });
      markPendingAsSent(ids);
      rememberShareIfEnabled('share');
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      setFeedback({
        kind: 'err',
        text: 'Share sheet could not open. Try Copy or Send via SMS instead.',
      });
    }
  };

  // Used by LobbyPanel
  const handleApplyIncoming = (raw: string) => {
    const res = applyIncomingPacketInput(session, raw);
    onUpdateSession(res.session);
    if (res.reactionEvents.length > 0) {
      spawnReactionEvents(res.reactionEvents);
    }
    if (res.rematchCreatedSession) {
      onRematchCreated(res.rematchCreatedSession, res.session);
      return;
    }

    const totalApplied =
      res.appliedMoves +
      res.appliedChats +
      res.appliedAcks +
      res.appliedJoins +
      res.appliedRosters +
      res.appliedStarts +
      res.appliedRules +
      res.appliedSyncs +
      res.appliedPrizes +
      res.appliedVouchers +
      res.appliedReactions +
      res.appliedRematches +
      res.appliedQuick;

    if (res.appliedVouchers > 0) {
      onRefreshVouchers?.();
    }

    if (res.parseErrors.length > 0 && totalApplied === 0) {
      playErrorSound(profile.soundEnabled);
      setFeedback({ kind: 'err', text: res.parseErrors[0] });
      return;
    }

    if (res.rejectedErrors.length > 0) {
      playErrorSound(profile.soundEnabled);
      setFeedback({ kind: 'err', text: res.rejectedErrors[0] });
      return;
    }

    const parts: string[] = [];
    if (res.appliedRules > 0) parts.push(`house rules synced`);
    if (res.appliedPrizes > 0) parts.push(`prizes synced`);
    if (res.appliedVouchers > 0) parts.push(`${res.appliedVouchers} voucher updated`);
    if (res.appliedJoins > 0) parts.push(`${res.appliedJoins} join request`);
    if (res.appliedRosters > 0) parts.push(`roster updated`);
    if (res.appliedStarts > 0) parts.push(`game started`);
    if (res.appliedSyncs > 0) parts.push(`board synced`);
    if (res.appliedMoves > 0) parts.push(`${res.appliedMoves} move`);
    if (res.appliedChats > 0) parts.push(`${res.appliedChats} chat`);
    if (res.appliedReactions > 0) parts.push(`${res.appliedReactions} reaction`);
    if (res.appliedRematches > 0) parts.push(`rematch updated`);
    if (res.appliedAcks > 0) parts.push(`${res.appliedAcks} delivered ack`);
    if (res.duplicatesIgnored > 0) parts.push(`${res.duplicatesIgnored} duplicate ignored`);

    if (res.friendWon) {
      playWinSound(profile.soundEnabled, soundStyle);
    } else if (totalApplied > 0) {
      playReceiveSound(profile.soundEnabled, soundStyle);
    }

    if (parts.length > 0) {
      setFeedback({ kind: 'ok', text: `Applied: ${parts.join(' · ')}` });
    } else if (res.missingWarning) {
      playErrorSound(profile.soundEnabled);
      setFeedback({ kind: 'err', text: res.missingWarning });
    }
  };

  const handleQrDetected = (text: string) => {
    setShowScanner(false);
    if (session.phase === 'lobby') {
      handleApplyIncoming(text);
    } else {
      setFocusMode(false);
      setActiveDockTab('sync');
      setQrInboxSignal({ seq: Date.now(), text });
    }
  };

  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  const effectivePreferredShare: ShareMethod =
    profile.preferredShareMethod === 'share' && !canNativeShare
      ? 'copy'
      : profile.preferredShareMethod;
  const shareMessageText = bundleText
    ? formatShareMessageForOutbox(plugin.name, session.gameId, pendingEntries, bundleText)
    : '';
  const smsBundleHref = bundleText ? buildSmsHref(bundleText) : '#';

  const unsentCount = pendingEntries.length;
  const moveQueuedCount = pendingEntries.filter((e) => e.kind === 'M').length;
  const chatQueuedCount = pendingEntries.filter((e) => e.kind === 'C').length;
  const ackQueuedCount = pendingEntries.filter((e) => e.kind === 'A').length;
  const reactionQueuedCount = pendingEntries.filter((e) => e.kind === 'E').length;
  const lobbyQueuedCount = pendingEntries.filter(
    (e) =>
      e.kind === 'H' ||
      e.kind === 'S' ||
      e.kind === 'R' ||
      e.kind === 'J' ||
      e.kind === 'B' ||
      e.kind === 'Y'
  ).length;
  const voucherQueuedCount = pendingEntries.filter(
    (e) => e.kind === 'P' || e.kind === 'V' || e.kind === 'X'
  ).length;

  const bundleSummaryParts: string[] = [];
  if (lobbyQueuedCount > 0) bundleSummaryParts.push(`${lobbyQueuedCount} room`);
  if (voucherQueuedCount > 0) bundleSummaryParts.push(`${voucherQueuedCount} voucher`);
  if (moveQueuedCount > 0) bundleSummaryParts.push(`${moveQueuedCount} move`);
  if (ackQueuedCount > 0) bundleSummaryParts.push(`${ackQueuedCount} ack`);
  if (chatQueuedCount > 0) bundleSummaryParts.push(`${chatQueuedCount} chat`);
  if (reactionQueuedCount > 0) bundleSummaryParts.push(`${reactionQueuedCount} reaction`);

  const orderedRosterPlayers = session.turnOrder
    .map((slotNum) => session.roster.find((s) => s.slot === slotNum))
    .filter((s): s is NonNullable<typeof s> => !!s);

  const lastMovePacket = useMemo(
    () => session.outbox.filter((e) => e.kind === 'M').slice(-1)[0]?.raw ?? null,
    [session.outbox]
  );

  const rosterNames = useMemo(
    () =>
      Object.fromEntries(
        session.roster.map((s) => [s.slot, { name: s.name || `Player ${s.slot}`, isLocal: s.isLocal }])
      ),
    [session.roster]
  );

  return (
    <div className="relative min-h-screen pb-10" style={themeStyle}>
      {/* Procedural offline background & subtle ambient animation (active game only) */}
      {!isLobbyPhase && (
        <ThemeBackdrop theme={resolvedTheme} reduceEffects={profile.reduceEffects} />
      )}

      {/* Compact Top Bar */}
      <header className="sticky top-0 z-30 fog-header border-b">
        <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="min-w-[44px] min-h-[44px] -ml-2 px-2 flex items-center gap-1.5 rounded-xl fog-text-secondary hover:opacity-80 transition-opacity whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
            <span className="text-sm font-medium">Games</span>
          </button>

          <div className="flex items-center gap-2 min-w-0">
            {session.roomType === 'private' && (
              <Lock className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400 shrink-0" aria-label="Private room" />
            )}
            <span
              className="text-sm sm:text-base font-semibold fog-text truncate"
              style={
                !resolvedTheme.isDefault ? { fontFamily: resolvedTheme.fonts.display } : undefined
              }
            >
              {plugin.name}
            </span>
            <span className="fog-text-muted" aria-hidden="true">·</span>
            <span className="font-mono text-sm font-semibold tabular-nums text-amber-600 dark:text-amber-400 shrink-0">
              #{session.gameId}
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {!isLobbyPhase && onToggleSound && (
              <button
                type="button"
                onClick={onToggleSound}
                aria-label={profile.soundEnabled ? 'Mute sounds' : 'Unmute sounds'}
                title={profile.soundEnabled ? 'Sound on (tap to mute)' : 'Sound off (tap to unmute)'}
                className="min-w-[40px] min-h-[40px] px-2.5 rounded-xl fog-btn-secondary flex items-center justify-center shrink-0 transition-opacity hover:opacity-90"
              >
                {profile.soundEnabled ? (
                  <Volume2 className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                ) : (
                  <VolumeX className="w-4 h-4 fog-text-muted" />
                )}
              </button>
            )}
            {!isLobbyPhase && (
              <button
                type="button"
                onClick={() => setFocusMode((v) => !v)}
                aria-pressed={focusMode}
                title={focusMode ? 'Show Chat & Sync panel' : 'Focus mode (hide side dock)'}
                className={`min-h-[40px] px-2.5 sm:px-3 rounded-xl text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all ${
                  focusMode
                    ? 'bg-amber-400 text-[#0B0E14] font-semibold hover:bg-amber-300'
                    : 'fog-btn-secondary'
                }`}
              >
                {focusMode ? (
                  <Minimize2 className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <Maximize2 className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                )}
                <span className="hidden sm:inline">{focusMode ? 'Show Dock' : 'Focus'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                const payload = buildRoomInviteSharePayload({
                  gameId: session.gameId,
                  gameTypeId: session.gameTypeId,
                  gameName: plugin.name,
                  roomType: session.roomType,
                });
                setShowQrModal({
                  title: `Invite Code #${session.gameId}`,
                  subtitle:
                    session.roomType === 'private'
                      ? 'Private room — share passcode separately'
                      : 'Share code or invite link with friends',
                  text: session.gameId,
                  inviteLink: {
                    url: payload.url,
                    shareTitle: payload.title,
                    shareText: payload.text,
                    onNotify: (fb) => setFeedback(fb),
                  },
                });
              }}
              className="min-h-[40px] px-3 rounded-xl fog-btn-secondary text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <QrCode className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              Invite
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 max-w-6xl mx-auto px-4 pt-4 space-y-5">
        {/* Missing packet gap warning */}
        {session.missingWarning && (
          <div
            role="alert"
            className="rounded-2xl fog-card border-rose-500/45 dark:border-rose-400/35 px-4 py-3 flex items-start gap-3"
          >
            <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            <div className="text-sm text-rose-800 dark:text-rose-200 leading-snug">
              <p className="font-semibold">{session.missingWarning}</p>
              <p className="text-xs text-rose-700/85 dark:text-rose-300/80 mt-0.5">
                Later messages are held in order until the missing packet arrives.
              </p>
            </div>
          </div>
        )}

        {/* Inline action feedback */}
        {feedback && (
          <div
            className={`rounded-xl px-4 py-2.5 text-sm flex items-center justify-between gap-3 border backdrop-blur-md ${
              feedback.kind === 'err'
                ? 'bg-rose-500/15 border-rose-500/40 dark:border-rose-400/30 text-rose-900 dark:text-rose-200'
                : 'bg-teal-500/15 border-teal-500/40 dark:border-teal-400/30 text-teal-950 dark:text-teal-200'
            }`}
          >
            <span>{feedback.text}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-xs font-medium opacity-80 hover:opacity-100 shrink-0 min-h-[36px] px-2"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* LOBBY PHASE (Neutral Default Theme) */}
        {session.phase === 'lobby' ? (
          <LobbyPanel
            session={session}
            localPhotoDataUrl={profile.photoDataUrl}
            onUpdateSession={onUpdateSession}
            onApplyPacket={handleApplyIncoming}
            onOpenScanner={() => setShowScanner(true)}
            onShowQr={(opts) => setShowQrModal(opts)}
            onFeedback={setFeedback}
          />
        ) : (
          /* ACTIVE GAME / FINISHED PHASE */
          <div
            className={
              focusMode
                ? 'max-w-3xl mx-auto space-y-5'
                : 'grid grid-cols-1 lg:grid-cols-12 gap-5 items-start'
            }
          >
            {/* LEFT / CENTER COLUMN: BOARD ARENA */}
            <div className={focusMode ? 'space-y-4' : 'lg:col-span-7 space-y-4'}>
              {/* Series Score Banner */}
              {session.series && session.series.targetWins > 1 && (
                <section className="relative overflow-hidden rounded-2xl fog-card border-amber-500/35 dark:border-amber-400/25 px-4 py-3 space-y-2 shadow-sm">
                  {gameOver.over && seriesClinchedWinners.length > 0 && !profile.reduceEffects && (
                    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
                      {CONFETTI_PIECES.map((piece, idx) => (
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
                  <div className="relative flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Trophy className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                      <span className="text-sm font-bold fog-text tabular-nums">
                        {formatSeriesScoreSummary(session.series)}
                      </span>
                    </div>
                    <span className="text-xs fog-text-muted tabular-nums">
                      {getSeriesFormatLabel(session.series)} · Game {session.series.gameNumber}
                    </span>
                  </div>

                  {gameOver.over && seriesClinchedWinners.length > 0 && (
                    <div className="relative rounded-xl bg-amber-400/15 border border-amber-500/45 dark:border-amber-400/40 px-3.5 py-2.5 flex items-center justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-amber-800 dark:text-amber-300">Series won!</div>
                        <div className="text-xs fog-text">
                          {seriesClinchedWinners.map((w) => w.name).join(' & ')} clinched the{' '}
                          {getSeriesFormatLabel(session.series).toLowerCase()} series (
                          {formatSeriesScoreSummary(session.series)}).
                        </div>
                      </div>
                      <Sparkles className="w-5 h-5 text-amber-600 dark:text-amber-300 shrink-0" />
                    </div>
                  )}
                </section>
              )}

              {/* Turn Order Player List + Board */}
              <section className="rounded-2xl fog-card p-4 sm:p-5 space-y-4 shadow-[0_20px_50px_-20px_rgba(0,0,0,0.55)]">
                {/* Turn Status Line */}
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div
                      style={
                        !resolvedTheme.isDefault
                          ? { fontFamily: resolvedTheme.fonts.display }
                          : undefined
                      }
                      className={`text-base sm:text-lg font-bold ${
                        gameOver.over
                          ? (session.gameTypeId === 'carrom'
                              ? gameOver.winner ===
                                (session.localSlot === 1 || session.localSlot === 3 ? 'A' : 'B')
                              : session.gameTypeId === 'ludo'
                                ? gameOver.winner === session.localRole ||
                                  gameOver.winner === String(session.localSlot)
                                : gameOver.winner === session.localRole)
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : gameOver.winner === null
                              ? 'fog-text'
                              : 'text-rose-600 dark:text-rose-400'
                          : isMyTurn
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'fog-text'
                      }`}
                    >
                      {statusText}
                    </div>
                    <div className="text-xs fog-text-muted tabular-nums">
                      Move {session.moves.length} · Turn order {session.turnOrder.join(' → ')}
                    </div>
                  </div>

                  {!rosterMember && (
                    <span className="text-xs font-medium text-rose-600 dark:text-rose-300">Spectating (not in roster)</span>
                  )}
                </div>

                {/* Roster Turn List (1, 2, 3, 4) */}
                <div
                  className={`grid grid-cols-2 gap-2 ${
                    orderedRosterPlayers.length >= 4
                      ? 'sm:grid-cols-4'
                      : orderedRosterPlayers.length === 3
                        ? 'sm:grid-cols-3'
                        : 'sm:grid-cols-2'
                  }`}
                >
                  {orderedRosterPlayers.map((player) => {
                    const appearance = SLOT_APPEARANCES[(player.slot - 1) % SLOT_APPEARANCES.length];
                    const isTurn = !gameOver.over && player.slot === currentTurnSlot;
                    const isYou = player.slot === session.localSlot;

                    return (
                      <div
                        key={player.slot}
                        className={`rounded-xl p-2.5 border transition-all duration-150 ${
                          isTurn
                            ? `${appearance.bgClass} ${appearance.borderClass} ring-2 ring-amber-400/65 dark:ring-amber-400/50 shadow-sm`
                            : 'fog-subcard opacity-85'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5 min-w-0">
                          <div className="flex items-center gap-2 min-w-0">
                            <AvatarGlyph
                              avatarId={player.avatarId}
                              photoDataUrl={
                                isYou
                                  ? (profile.photoDataUrl ?? player.photoDataUrl)
                                  : player.photoDataUrl
                              }
                              alt={player.name}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1 text-xs font-semibold fog-text">
                                <span className="truncate">{player.name}</span>
                                {isYou && (
                                  <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400 shrink-0">
                                    You
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] fog-text-muted flex items-center gap-1">
                                <span className={`font-bold ${appearance.textClass}`}>
                                  {player.role}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>P{player.slot}</span>
                                {isTurn && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="inline-flex items-center gap-1 fog-text font-semibold">
                                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500 dark:bg-amber-400 shrink-0" aria-hidden="true" />
                                      Turn
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          {!isYou && (
                            <button
                              type="button"
                              onClick={() => setFriendPhotoSlot(player.slot)}
                              title="Set photo for this friend"
                              aria-label="Set photo for this friend"
                              className="w-7 h-7 rounded-lg fog-btn-secondary flex items-center justify-center shrink-0 opacity-80 hover:opacity-100"
                            >
                              <Camera className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Game Board with Floating Reaction Overlay */}
                <div className="relative">
                  <BoardComponent
                    state={boardState}
                    localPlayer={currentTurnPlayer?.role ?? session.localRole}
                    isMyTurn={isMyTurn}
                    gameOver={gameOver}
                    onMakeMove={handleBoardMove}
                    soundEnabled={profile.soundEnabled}
                    reduceEffects={profile.reduceEffects}
                    autoMoveSinglePawn={profile.ludoAutoMove}
                    playAllSides={playAllSides}
                    onTogglePlayAllSides={() => setPlayAllSides((v) => !v)}
                    lastMovePacket={lastMovePacket}
                    boardOutOfSync={session.boardOutOfSync}
                    onRequestBoard={() => onUpdateSession(queueBoardSyncRequest(session).session)}
                    onSendBoardSync={() => onUpdateSession(queueBoardSyncSnapshot(session).session)}
                    rosterNames={rosterNames}
                    localSlot={session.localSlot}
                    theme={resolvedTheme}
                    themeActive={!resolvedTheme.isDefault}
                    colorMode={profile.colorMode}
                  />

                  {floatingReactions.length > 0 && (
                    <div
                      aria-live="polite"
                      className="pointer-events-none absolute inset-x-0 bottom-6 top-6 overflow-hidden z-20"
                    >
                      {floatingReactions.map((rx) => (
                        <div
                          key={rx.id}
                          className={`absolute bottom-2 flex flex-col items-center gap-0.5 ${
                            profile.reduceEffects ? 'opacity-95' : 'animate-float-reaction'
                          }`}
                          style={{ left: `${rx.leftPct}%`, transform: 'translateX(-50%)' }}
                        >
                          <span className="text-3xl sm:text-4xl drop-shadow-[0_4px_12px_rgba(0,0,0,0.65)]">
                            {rx.emoji}
                          </span>
                          <span className="rounded-md bg-[#0B0E14]/90 border border-white/15 px-1.5 py-0.5 text-[10px] font-semibold text-slate-100 whitespace-nowrap">
                            {rx.senderName}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Quick Emoji Reaction Bar */}
                {profile.reactionsEnabled && rosterMember && (
                  <div className="rounded-xl fog-subcard px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1">
                      {REACTION_OPTIONS.map((rx) => (
                        <button
                          key={rx.code}
                          type="button"
                          onClick={() => handleSendReaction(rx.code)}
                          disabled={reactionCooldownMs > 0}
                          aria-label={`React ${rx.label}`}
                          title={rx.label}
                          className="min-w-[44px] min-h-[44px] rounded-xl text-xl flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 active:scale-90 disabled:opacity-45 transition-all"
                        >
                          {rx.emoji}
                        </button>
                      ))}
                    </div>
                    {reactionCooldownMs > 0 && (
                      <span className="text-[11px] fog-text-muted tabular-nums px-1">
                        Wait {Math.ceil(reactionCooldownMs / 1000)}s
                      </span>
                    )}
                  </div>
                )}

                {/* One-Tap Quick Sync Strip (right next to the board when packets are waiting) */}
                {unsentCount > 0 && (
                  <div className="rounded-xl fog-subcard border-amber-500/35 dark:border-amber-400/30 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0 flex items-center gap-2">
                      <span
                        className="w-2 h-2 rounded-full bg-amber-500 dark:bg-amber-400 shrink-0"
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold fog-text truncate tabular-nums">
                          {bundleSummaryParts.length > 0
                            ? `${bundleSummaryParts.join(' · ')} ready`
                            : `${unsentCount} packet${unsentCount === 1 ? '' : 's'} ready`}
                        </div>
                        <div className="text-[11px] fog-text-muted">One-tap send to friend</div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {canNativeShare && (
                        <button
                          type="button"
                          onClick={() =>
                            handleNativeShare(
                              shareMessageText,
                              pendingEntries.map((e) => e.id)
                            )
                          }
                          className={`min-h-[38px] px-2.5 rounded-lg text-xs flex items-center gap-1 whitespace-nowrap transition-all ${
                            effectivePreferredShare === 'share'
                              ? 'bg-amber-400 text-[#0B0E14] font-semibold hover:bg-amber-300'
                              : 'fog-btn-secondary font-medium'
                          }`}
                        >
                          <Share2 className="w-3.5 h-3.5 shrink-0" />
                          Share
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          handleCopyBundle(
                            bundleText,
                            pendingEntries.map((e) => e.id)
                          )
                        }
                        className={`min-h-[38px] px-2.5 rounded-lg text-xs flex items-center gap-1 whitespace-nowrap transition-all ${
                          effectivePreferredShare === 'copy'
                            ? 'bg-amber-400 text-[#0B0E14] font-semibold hover:bg-amber-300'
                            : 'fog-btn-secondary font-medium'
                        }`}
                      >
                        {copiedBundle ? (
                          <Check className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <Copy className="w-3.5 h-3.5 shrink-0" />
                        )}
                        {copiedBundle ? 'Copied' : 'Copy'}
                      </button>

                      <a
                        href={smsBundleHref}
                        onClick={() => {
                          markPendingAsSent(pendingEntries.map((e) => e.id));
                          rememberShareIfEnabled('sms');
                        }}
                        className={`min-h-[38px] px-2.5 rounded-lg text-xs flex items-center gap-1 whitespace-nowrap transition-all ${
                          effectivePreferredShare === 'sms'
                            ? 'bg-amber-400 text-[#0B0E14] font-semibold hover:bg-amber-300'
                            : 'fog-btn-secondary font-medium'
                        }`}
                      >
                        <Smartphone className="w-3.5 h-3.5 shrink-0" />
                        SMS
                      </a>

                      <button
                        type="button"
                        onClick={() => {
                          markPendingAsSent(pendingEntries.map((e) => e.id));
                          rememberShareIfEnabled('qr');
                          setShowQrModal({
                            title: 'Show QR to Friend',
                            subtitle: 'Friend taps Scan QR to apply immediately',
                            text: bundleText,
                          });
                        }}
                        className={`min-h-[38px] px-2.5 rounded-lg text-xs flex items-center gap-1 whitespace-nowrap transition-all ${
                          effectivePreferredShare === 'qr'
                            ? 'bg-amber-400 text-[#0B0E14] font-semibold hover:bg-amber-300'
                            : 'fog-btn-secondary font-medium'
                        }`}
                      >
                        <QrCode className="w-3.5 h-3.5 shrink-0" />
                        QR
                      </button>

                      {(focusMode || activeDockTab !== 'sync') && (
                        <button
                          type="button"
                          onClick={() => {
                            setFocusMode(false);
                            setActiveDockTab('sync');
                          }}
                          className="min-h-[38px] px-2 rounded-lg text-[11px] font-medium fog-text-secondary hover:opacity-80 whitespace-nowrap"
                        >
                          Sync tab
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {voucherOutcome && (
                  <div className="space-y-2.5 pt-1">
                    {voucherOutcome.isLocalWinner && (
                      <div className="rounded-xl bg-amber-400/15 border border-amber-500/40 dark:border-amber-400/35 p-3.5 flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                            <Sparkles className="w-4 h-4 shrink-0" />
                            You won a voucher!
                          </div>
                          <p className="text-xs fog-text-secondary mt-0.5">
                            {voucherOutcome.hasUnclaimed
                              ? 'Scratch & reveal your friendly prize from the loser’s list.'
                              : 'Voucher claimed and saved in your wallet.'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setRewardModalOpen(true)}
                          className="min-h-[44px] px-4 rounded-xl bg-amber-400 text-[#0B0E14] text-xs font-semibold hover:bg-amber-300 shrink-0"
                        >
                          {voucherOutcome.hasUnclaimed ? 'Scratch Voucher' : 'View Reward'}
                        </button>
                      </div>
                    )}

                    {voucherOutcome.isLocalLoser && !voucherOutcome.isLocalWinner && (
                      <div className="rounded-xl fog-subcard border-teal-500/35 dark:border-teal-400/30 p-3.5 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="text-sm font-bold text-teal-700 dark:text-teal-300 flex items-center gap-1.5">
                            <Gift className="w-4 h-4 shrink-0" />
                            Voucher owed
                          </div>
                          {onOpenWallet && (
                            <button
                              type="button"
                              onClick={onOpenWallet}
                              className="text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline"
                            >
                              My vouchers
                            </button>
                          )}
                        </div>
                        {(() => {
                          const receivedOwed = (session.vouchers ?? []).find(
                            (v) => v.fromSlot === session.localSlot && v.toSlot === voucherOutcome.toSlot
                          );
                          if (receivedOwed) {
                            return (
                              <p className="text-xs fog-text leading-relaxed flex flex-wrap items-center gap-1.5">
                                <PrizeLogoBadge emoji={receivedOwed.prizeEmoji} title={receivedOwed.prizeTitle} size="sm" />
                                <span>
                                  <strong>{receivedOwed.prizeTitle}</strong> owed to{' '}
                                  <strong>{receivedOwed.toName}</strong> · Expires {receivedOwed.expiryDate}.
                                </span>
                              </p>
                            );
                          }
                          if (voucherOutcome.cfg.mode === 'surprise') {
                            const localTarget = voucherOutcome.targets.find(
                              (t) => t.fromSlot === session.localSlot
                            );
                            const surprise = localTarget
                              ? pickSurprisePrizeDeterministic(
                                  localTarget.prizes,
                                  voucherOutcome.cfg.seed,
                                  `${session.gameId}:${voucherOutcome.boardKey}:${localTarget.fromSlot}:${voucherOutcome.toSlot}`
                                )
                              : null;
                            if (surprise) {
                              return (
                                <p className="text-xs fog-text leading-relaxed flex flex-wrap items-center gap-1.5">
                                  <span>
                                    Surprise pick for <strong>{voucherOutcome.toName}</strong>:
                                  </span>
                                  <PrizeLogoBadge emoji={surprise.emoji} title={surprise.title} size="sm" />
                                  <span>
                                    <strong>{surprise.title}</strong>. Apply their V packet when sent!
                                  </span>
                                </p>
                              );
                            }
                          }
                          return (
                            <p className="text-xs fog-text-secondary leading-relaxed">
                              <strong>{voucherOutcome.toName}</strong> gets to pick 1 prize from your offered list. No surprises — apply their V packet once shared.
                            </p>
                          );
                        })()}
                      </div>
                    )}
                  </div>
                )}

                {/* Rematch Banner / Declined Notice / Result Action */}
                {session.rematchDeclinedNotice && (
                  <div className="rounded-xl fog-subcard px-4 py-3 flex items-center justify-between gap-2 text-xs sm:text-sm fog-text">
                    <span>{session.rematchDeclinedNotice}</span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSession({ ...session, rematchDeclinedNotice: null })
                      }
                      className="text-xs fog-text-muted hover:opacity-80 min-h-[36px] px-2"
                    >
                      Dismiss
                    </button>
                  </div>
                )}

                {session.rematchPending && (
                  <div className="rounded-xl bg-amber-400/12 border border-amber-500/40 dark:border-amber-400/35 p-3.5 space-y-2.5">
                    {!session.rematchPending.acceptedSlots.includes(session.localSlot) ? (
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="text-sm font-bold text-amber-800 dark:text-amber-300">
                            {session.rematchPending.proposedByName} wants a rematch
                          </div>
                          <div className="text-xs fog-text-secondary">
                            Starting player swaps and room settings carry over (#{session.rematchPending.newGameId}).
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleRespondRematch('accept')}
                            className="min-h-[44px] px-4 rounded-xl bg-amber-400 text-[#0B0E14] text-xs font-semibold hover:bg-amber-300"
                          >
                            Accept
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRespondRematch('decline')}
                            className="min-h-[44px] px-4 rounded-xl fog-btn-secondary text-xs font-medium"
                          >
                            Decline
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="text-xs text-amber-900 dark:text-amber-200">
                        Rematch #{session.rematchPending.newGameId} ready — waiting for friend acceptance ({session.rematchPending.acceptedSlots.length}/{Math.max(2, session.turnOrder.length)}).
                      </div>
                    )}
                  </div>
                )}

                {gameOver.over && matchResult && (
                  <MatchResultCard
                    result={matchResult}
                    celebrateBurst={celebrateBurst}
                    reduceEffects={profile.reduceEffects}
                    rematchPending={Boolean(session.rematchPending)}
                    showSharePrizes={hasRemoteRosterPlayers(session)}
                    onSharePrizes={() => {
                      const synced = syncLocalPrizesToSession(session);
                      onUpdateSession(synced.session);
                      if (synced.queuedPacket) {
                        setFeedback({
                          kind: 'ok',
                          text: 'Prize list packet (P) queued for your friends.',
                        });
                      }
                    }}
                    onRematch={handleProposeRematch}
                    onBackToGames={onBack}
                  />
                )}
              </section>

              {focusMode && unreadChatCount > 0 && (
                <div className="rounded-xl fog-card border-teal-500/35 dark:border-teal-400/30 px-4 py-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs fog-text">
                    <MessageSquare className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                    <span className="font-medium tabular-nums">
                      {unreadChatCount} new chat {unreadChatCount === 1 ? 'message' : 'messages'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setFocusMode(false);
                      setActiveDockTab('chat');
                    }}
                    className="min-h-[36px] px-3 rounded-lg bg-amber-400 text-[#0B0E14] text-xs font-semibold hover:bg-amber-300 whitespace-nowrap"
                  >
                    Open Chat
                  </button>
                </div>
              )}
            </div>

            {/* RIGHT COLUMN (TABBED WORKSPACE DOCK): CHAT | SYNC | INFO */}
            <div className={focusMode ? 'hidden' : 'lg:col-span-5 space-y-4'}>
              <div
                role="tablist"
                aria-label="In-game panels"
                className="rounded-2xl fog-card p-1.5 grid grid-cols-3 gap-1 shadow-sm"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeDockTab === 'chat'}
                  onClick={() => setActiveDockTab('chat')}
                  className={`min-h-[42px] px-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all whitespace-nowrap ${
                    activeDockTab === 'chat'
                      ? 'bg-amber-400 text-[#0B0E14] shadow-sm'
                      : 'fog-text-secondary hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                >
                  <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                  <span>Chat</span>
                  {unreadChatCount > 0 ? (
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums bg-rose-500 text-white">
                      {unreadChatCount}
                    </span>
                  ) : (
                    <span
                      className={`text-[11px] tabular-nums ${
                        activeDockTab === 'chat' ? 'text-[#0B0E14]/75' : 'fog-text-muted'
                      }`}
                    >
                      {session.chat.length}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeDockTab === 'sync'}
                  onClick={() => setActiveDockTab('sync')}
                  className={`min-h-[42px] px-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all whitespace-nowrap ${
                    activeDockTab === 'sync'
                      ? 'bg-amber-400 text-[#0B0E14] shadow-sm'
                      : 'fog-text-secondary hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                >
                  <QrCode className="w-3.5 h-3.5 shrink-0" />
                  <span>Sync</span>
                  {unsentCount > 0 && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                        activeDockTab === 'sync'
                          ? 'bg-[#0B0E14] text-amber-300'
                          : 'bg-amber-500 text-[#0B0E14]'
                      }`}
                    >
                      {unsentCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeDockTab === 'info'}
                  onClick={() => setActiveDockTab('info')}
                  className={`min-h-[42px] px-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all whitespace-nowrap ${
                    activeDockTab === 'info'
                      ? 'bg-amber-400 text-[#0B0E14] shadow-sm'
                      : 'fog-text-secondary hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5 shrink-0" />
                  <span>Info</span>
                  <span
                    className={`text-[11px] tabular-nums ${
                      activeDockTab === 'info' ? 'text-[#0B0E14]/75' : 'fog-text-muted'
                    }`}
                  >
                    {session.moves.length}
                  </span>
                </button>
              </div>

              {/* TAB 1: OFFLINE CHAT */}
              <div
                role="tabpanel"
                aria-hidden={activeDockTab !== 'chat'}
                className={activeDockTab === 'chat' ? 'space-y-4' : 'hidden'}
              >
                <section className="rounded-2xl fog-card p-4 space-y-3.5 shadow-sm">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <MessageSquare className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                      <h2 className="text-sm font-semibold fog-text">Offline Chat</h2>
                    </div>
                    {rosterMember && (
                      <span className="text-xs fog-text-muted tabular-nums">
                        {session.chat.length} {session.chat.length === 1 ? 'message' : 'messages'}
                      </span>
                    )}
                  </div>

                  {!rosterMember ? (
                    <div className="rounded-xl fog-subcard p-5 text-center text-xs fog-text-muted">
                      Chat is only visible to players in the room roster.
                    </div>
                  ) : (
                    <>
                      {/* Quick replies */}
                      <div className="flex flex-wrap gap-2">
                        {QUICK_REPLIES.map((reply) => (
                          <button
                            key={reply}
                            type="button"
                            onClick={() => handleSendChat(reply)}
                            className="min-h-[44px] px-3.5 py-2 rounded-xl fog-btn-secondary text-xs sm:text-sm font-medium active:scale-[0.97] transition-all whitespace-nowrap shrink-0"
                          >
                            {reply}
                          </button>
                        ))}
                      </div>

                      {/* Chat message list */}
                      <div className="rounded-xl fog-subcard p-3 min-h-[180px] max-h-[320px] overflow-y-auto space-y-2.5">
                        {session.chat.length === 0 ? (
                          <p className="text-xs fog-text-muted text-center py-10">
                            No messages yet. Tap a quick reply or type below (max 100 chars).
                          </p>
                        ) : (
                          session.chat.map((msg) => {
                            const isLocal = msg.sender === 'local';
                            const remoteSlot = !isLocal
                              ? session.roster.find(
                                  (r) =>
                                    (typeof msg.senderSlot === 'number' && r.slot === msg.senderSlot) ||
                                    (msg.senderName &&
                                      r.name.toLowerCase() === msg.senderName.toLowerCase())
                                ) ?? session.roster.find((r) => r.slot !== session.localSlot)
                              : undefined;
                            const chatAvatarId = isLocal
                              ? profile.avatarId
                              : remoteSlot?.avatarId ?? 'owl';
                            const chatPhoto = isLocal
                              ? profile.photoDataUrl
                              : remoteSlot?.photoDataUrl;
                            return (
                              <div
                                key={msg.id}
                                className={`flex items-end gap-2 ${
                                  isLocal ? 'justify-end' : 'justify-start'
                                }`}
                              >
                                {!isLocal && (
                                  <div className="mb-5 shrink-0">
                                    <AvatarGlyph
                                      avatarId={chatAvatarId}
                                      photoDataUrl={chatPhoto}
                                      alt={msg.senderName || session.friendName}
                                      size="xs"
                                    />
                                  </div>
                                )}
                                <div
                                  className={`flex flex-col max-w-[82%] ${
                                    isLocal ? 'items-end' : 'items-start'
                                  }`}
                                >
                                  <div
                                    className={`rounded-2xl px-3.5 py-2 text-sm leading-snug ${
                                      isLocal
                                        ? 'fog-btn-secondary'
                                        : 'bg-teal-500/15 fog-text border border-teal-500/30 dark:border-teal-400/25'
                                    }`}
                                  >
                                    <p className="break-words">{msg.text}</p>
                                  </div>
                                  <div className="mt-1 px-1 flex items-center gap-1.5 text-[11px] fog-text-muted tabular-nums">
                                    <span>
                                      {isLocal ? 'You' : msg.senderName || session.friendName}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span>#{msg.seq}</span>
                                    {isLocal && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span
                                          className={`inline-flex items-center gap-1 font-medium ${
                                            msg.status === 'delivered'
                                              ? 'text-emerald-600 dark:text-emerald-400'
                                              : msg.status === 'failed'
                                                ? 'text-rose-600 dark:text-rose-400'
                                                : msg.status === 'sent'
                                                  ? 'text-sky-600 dark:text-sky-400'
                                                  : 'text-amber-600 dark:text-amber-400'
                                          }`}
                                        >
                                          {msg.status === 'delivered' && (
                                            <CheckCheck className="w-3 h-3" />
                                          )}
                                          {msg.status === 'queued' ? 'unsent' : msg.status}
                                        </span>
                                      </>
                                    )}
                                  </div>
                                </div>
                                {isLocal && (
                                  <div className="mb-5 shrink-0">
                                    <AvatarGlyph
                                      avatarId={chatAvatarId}
                                      photoDataUrl={chatPhoto}
                                      alt={profile.name}
                                      size="xs"
                                    />
                                  </div>
                                )}
                              </div>
                            );
                          })
                        )}
                      </div>

                      {/* Chat composer */}
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          handleSendChat(chatInput);
                        }}
                        className="space-y-1.5"
                      >
                        <div className="flex gap-2">
                          <input
                            type="text"
                            maxLength={MAX_CHAT_LENGTH}
                            value={chatInput}
                            onChange={(e) => setChatInput(e.target.value)}
                            placeholder="Write a message..."
                            className="flex-1 min-h-[48px] rounded-xl fog-input px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400"
                          />
                          <button
                            type="submit"
                            disabled={!chatInput.trim()}
                            aria-label="Queue chat message"
                            className="min-w-[48px] min-h-[48px] px-4 rounded-xl bg-amber-400 text-[#0B0E14] font-semibold flex items-center justify-center hover:bg-amber-300 disabled:opacity-40 disabled:cursor-not-allowed transition-colors shrink-0"
                          >
                            <Send className="w-4 h-4" />
                          </button>
                        </div>
                        <div className="flex justify-end text-[11px] fog-text-muted tabular-nums">
                          {chatInput.length}/{MAX_CHAT_LENGTH}
                        </div>
                      </form>
                    </>
                  )}
                </section>
              </div>

              {/* TAB 2: PACKET SYNC (RECEIVE & SEND OUTBOX) */}
              <div
                role="tabpanel"
                aria-hidden={activeDockTab !== 'sync'}
                className={activeDockTab === 'sync' ? 'space-y-4' : 'hidden'}
              >
                <PasteInboxCard
                  games={allGames}
                  preferredGameId={session.gameId}
                  soundEnabled={profile.soundEnabled}
                  soundStyle={soundStyle}
                  title="Receive from Friend"
                  subtitle="Paste any SMS/chat packet (even inside casual text), clipboard, or QR"
                  externalTextSignal={qrInboxSignal}
                  onOpenScanner={() => setShowScanner(true)}
                  onOpenGame={onOpenGame}
                  onJoinMissingGame={onJoinMissingGame}
                  onApplyRouteResult={(routed) => {
                    onApplyRouteResult(routed);
                    if (routed.reactionEvents.length > 0) {
                      spawnReactionEvents(routed.reactionEvents);
                    }
                    if (routed.createdSessions.length > 0) {
                      onOpenGame(routed.createdSessions[0].gameId);
                    }
                  }}
                />

                <section className="rounded-2xl fog-card p-4 space-y-3 shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-semibold fog-text">Send to Friend</h2>
                      <p className="text-xs fog-text-muted">
                        {unsentCount > 0
                          ? `Ready (${bundleSummaryParts.join(' · ')}) — moves first, reactions last`
                          : 'Make a move, chat, or send a reaction to create a packet'}
                      </p>
                    </div>

                    {session.outbox.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowOutbox((v) => !v)}
                        className="min-h-[40px] px-3 rounded-xl text-xs font-medium fog-text-secondary hover:opacity-80 flex items-center gap-1 whitespace-nowrap shrink-0"
                      >
                        Outbox ({session.outbox.length})
                        {showOutbox ? (
                          <ChevronUp className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </button>
                    )}
                  </div>

                  {unsentCount > 0 && (
                    <>
                      <div className="rounded-xl fog-subcard p-3">
                        <pre className="text-xs sm:text-sm font-mono text-amber-700 dark:text-amber-300 whitespace-pre-wrap break-all select-all">
                          {bundleText}
                        </pre>
                      </div>

                      <div
                        className={`grid gap-2 ${
                          canNativeShare ? 'grid-cols-2' : 'grid-cols-3'
                        }`}
                      >
                        {canNativeShare && (
                          <button
                            type="button"
                            onClick={() =>
                              handleNativeShare(
                                shareMessageText,
                                pendingEntries.map((e) => e.id)
                              )
                            }
                            className={`min-h-[46px] px-3 py-2 rounded-xl text-xs sm:text-sm flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 ${
                              effectivePreferredShare === 'share'
                                ? 'bg-amber-400 text-[#0B0E14] font-semibold hover:bg-amber-300'
                                : 'fog-btn-secondary font-medium'
                            }`}
                          >
                            <Share2 className="w-4 h-4 shrink-0" />
                            Share
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            handleCopyBundle(
                              bundleText,
                              pendingEntries.map((e) => e.id)
                            )
                          }
                          className={`min-h-[46px] px-3 py-2 rounded-xl text-xs sm:text-sm flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 ${
                            effectivePreferredShare === 'copy'
                              ? 'bg-amber-400 text-[#0B0E14] font-semibold hover:bg-amber-300'
                              : 'fog-btn-secondary font-medium'
                          }`}
                        >
                          {copiedBundle ? (
                            <Check className="w-4 h-4 shrink-0" />
                          ) : (
                            <Copy className="w-4 h-4 shrink-0" />
                          )}
                          {copiedBundle ? 'Copied' : 'Copy'}
                        </button>

                        <a
                          href={smsBundleHref}
                          onClick={() => {
                            markPendingAsSent(pendingEntries.map((e) => e.id));
                            rememberShareIfEnabled('sms');
                          }}
                          className={`min-h-[46px] px-3 py-2 rounded-xl text-xs sm:text-sm flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 ${
                            effectivePreferredShare === 'sms'
                              ? 'bg-amber-400 text-[#0B0E14] font-semibold hover:bg-amber-300'
                              : 'fog-btn-secondary font-medium'
                          }`}
                        >
                          <Smartphone
                            className={`w-4 h-4 shrink-0 ${
                              effectivePreferredShare === 'sms'
                                ? 'text-[#0B0E14]'
                                : 'text-teal-600 dark:text-teal-400'
                            }`}
                          />
                          Send via SMS
                        </a>

                        <button
                          type="button"
                          onClick={() => {
                            markPendingAsSent(pendingEntries.map((e) => e.id));
                            rememberShareIfEnabled('qr');
                            setShowQrModal({
                              title: 'Show QR to Friend',
                              subtitle: 'Friend taps Scan QR to apply immediately',
                              text: bundleText,
                            });
                          }}
                          className={`min-h-[46px] px-3 py-2 rounded-xl text-xs sm:text-sm flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 ${
                            effectivePreferredShare === 'qr'
                              ? 'bg-amber-400 text-[#0B0E14] font-semibold hover:bg-amber-300'
                              : 'fog-btn-secondary font-medium'
                          }`}
                        >
                          <QrCode
                            className={`w-4 h-4 shrink-0 ${
                              effectivePreferredShare === 'qr'
                                ? 'text-[#0B0E14]'
                                : 'text-amber-600 dark:text-amber-400'
                            }`}
                          />
                          Show QR
                        </button>
                      </div>
                    </>
                  )}

                  {showOutbox && orderedOutboxAll.length > 0 && (
                    <div className="pt-2 border-t border-[var(--fog-border)] space-y-2">
                      <div className="flex items-center justify-between text-xs fog-text-muted">
                        <span>Local Outbox (ordered: Start / Moves then Chat)</span>
                        <span className="tabular-nums">
                          {orderedOutboxAll.filter((e) => e.status === 'delivered').length}/
                          {orderedOutboxAll.length} delivered
                        </span>
                      </div>
                      <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                        {orderedOutboxAll.map((entry) => (
                          <div
                            key={entry.id}
                            className="rounded-xl fog-subcard px-3 py-2 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="font-mono text-xs fog-text truncate">
                                {entry.raw}
                              </div>
                              <div className="text-[11px] fog-text-muted mt-0.5 flex items-center gap-1.5">
                                <span
                                  className={
                                    entry.status === 'delivered'
                                      ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                                      : entry.status === 'failed'
                                        ? 'text-rose-600 dark:text-rose-400 font-medium'
                                        : entry.status === 'sent'
                                          ? 'text-sky-600 dark:text-sky-400 font-medium'
                                          : 'text-amber-600 dark:text-amber-400 font-medium'
                                  }
                                >
                                  {entry.status === 'queued'
                                    ? 'Unsent'
                                    : entry.status === 'sent'
                                      ? 'Sent'
                                      : entry.status === 'delivered'
                                        ? 'Delivered'
                                        : 'Failed'}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>{entry.kind}</span>
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              {entry.status !== 'delivered' && (
                                <button
                                  type="button"
                                  onClick={() => onUpdateSession(requeueOutboxEntry(session, entry.id))}
                                  title="Resend packet"
                                  className="min-h-[36px] min-w-[36px] px-2 rounded-lg fog-btn-secondary text-xs flex items-center gap-1"
                                >
                                  <RefreshCw className="w-3.5 h-3.5" />
                                  Resend
                                </button>
                              )}
                              {entry.status === 'sent' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateSession(markOutboxEntryFailed(session, entry.id))
                                  }
                                  title="Mark as failed"
                                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg fog-text-muted hover:text-rose-500"
                                  aria-label="Mark packet failed"
                                >
                                  <XCircle className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </section>
              </div>

              {/* TAB 3: INFO (GAME RULES & MOVE HISTORY) */}
              <div
                role="tabpanel"
                aria-hidden={activeDockTab !== 'info'}
                className={activeDockTab === 'info' ? 'space-y-4' : 'hidden'}
              >
                {session.roomType === 'private' && (
                  <div className="rounded-2xl fog-card border-amber-500/30 dark:border-amber-400/20 px-4 py-3 flex items-center gap-2.5 text-xs fog-text-secondary shadow-sm">
                    <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span>
                      Privacy here depends on the invite code, the passcode and host approval, because there is no server.
                    </span>
                  </div>
                )}

                <section className="rounded-2xl fog-card p-3 shadow-sm">
                  <GameRulesCard session={session} />
                </section>

                <section className="rounded-2xl fog-card p-4 space-y-2.5 shadow-sm">
                  <div className="flex items-center justify-between text-xs font-semibold fog-text">
                    <span>Move History</span>
                    <span className="fog-text-muted tabular-nums">
                      {session.moves.length} {session.moves.length === 1 ? 'move' : 'moves'}
                    </span>
                  </div>

                  <div className="pt-2 border-t border-[var(--fog-border)] space-y-1.5 max-h-72 overflow-y-auto pr-1">
                    {session.moves.length === 0 ? (
                      <p className="text-xs fog-text-muted py-4 text-center">No moves played yet.</p>
                    ) : (
                      session.moves.map((m) => (
                        <div
                          key={`${m.turnIndex}-${m.seq}-${m.slot}`}
                          className="flex items-center justify-between text-xs font-mono fog-text-secondary py-1"
                        >
                          <span>
                            #{m.turnIndex + 1} · P{m.slot} ({m.player}) →{' '}
                            {m.data === 'NB'
                              ? 'Next board'
                              : session.gameTypeId === 'carrom'
                                ? `shot ${m.data}`
                                : session.gameTypeId === 'ludo'
                                  ? `pawn #${Number(m.data.split('|')[0]) + 1}`
                                  : `cell ${m.data}`}
                          </span>
                          <span className="fog-text-muted tabular-nums">
                            seq {m.seq} ({m.source})
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </section>
              </div>
            </div>
          </div>
        )}
      </main>

      <QrShowModal
        open={!!showQrModal}
        title={showQrModal?.title ?? ''}
        subtitle={showQrModal?.subtitle}
        value={showQrModal?.text ?? ''}
        inviteLink={showQrModal?.inviteLink}
        onClose={() => setShowQrModal(null)}
      />

      <QrScanModal
        open={showScanner}
        onDetected={handleQrDetected}
        onClose={() => setShowScanner(false)}
      />

      {voucherOutcome && (
        <VoucherRewardModal
          open={rewardModalOpen}
          gameId={session.gameId}
          gameName={plugin.name}
          boardKey={voucherOutcome.boardKey}
          toSlot={voucherOutcome.toSlot}
          toName={voucherOutcome.toName}
          mode={voucherOutcome.cfg.mode}
          sharedSeed={voucherOutcome.cfg.seed}
          targets={voucherOutcome.targets}
          soundEnabled={profile.soundEnabled}
          reduceEffects={profile.reduceEffects}
          onClaimVoucher={async (fromSlot, prize) => {
            const res = await issueWinnerVoucher({
              session,
              fromSlot,
              toSlot: voucherOutcome.toSlot,
              prize,
              boardKey: voucherOutcome.boardKey,
            });
            onUpdateSession(res.session);
            onRefreshVouchers?.();
            return { voucher: res.voucher, packetRaw: res.packetRaw };
          }}
          onOpenWallet={() => {
            setRewardModalOpen(false);
            onOpenWallet?.();
          }}
          onClose={() => setRewardModalOpen(false)}
        />
      )}

      {(() => {
        const targetSlot =
          friendPhotoSlot !== null
            ? session.roster.find((s) => s.slot === friendPhotoSlot)
            : undefined;
        return (
          <FriendPhotoModal
            open={Boolean(targetSlot)}
            friendName={targetSlot?.name || (targetSlot ? `Player ${targetSlot.slot}` : 'Friend')}
            avatarId={targetSlot?.avatarId || 'owl'}
            currentPhotoDataUrl={targetSlot?.photoDataUrl}
            onSavePhoto={(nextPhoto) => {
              if (!targetSlot) return;
              onUpdateSession(setSessionSlotPhoto(session, targetSlot.slot, nextPhoto));
              setFeedback({
                kind: 'ok',
                text: nextPhoto
                  ? `Saved local photo for ${targetSlot.name || `Player ${targetSlot.slot}`}.`
                  : `Removed local photo for ${targetSlot.name || `Player ${targetSlot.slot}`}.`,
              });
            }}
            onClose={() => setFriendPhotoSlot(null)}
          />
        );
      })()}
    </div>
  );
};
