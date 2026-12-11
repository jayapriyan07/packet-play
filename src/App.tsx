import {
  Camera,
  Check,
  ChevronRight,
  Code2,
  Copy,
  Download,
  Gamepad2,
  Gift,
  History,
  Home,
  Link2,
  Lock,
  LogIn,
  Moon,
  Palette,
  Plus,
  QrCode,
  RefreshCw,
  ScanLine,
  Settings,
  Share2,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  Trophy,
  Unlock,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AVATAR_OPTIONS, AvatarGlyph } from './avatars';
import { CameraCaptureModal } from './components/CameraCaptureModal';
import { DeveloperScreen } from './components/DeveloperScreen';
import { GameHistoryScreen } from './components/GameHistoryScreen';
import { GameScreen } from './components/GameScreen';
import { MyPrizesScreen } from './components/MyPrizesScreen';
import { PasteInboxCard } from './components/PasteInboxCard';
import { PhotoCropModal } from './components/PhotoCropModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { QrScanModal, QrShowModal } from './components/QrModals';
import { ThemePreviewCard } from './components/ThemePreviewCard';
import { VoucherWalletScreen } from './components/VoucherWalletScreen';
import {
  getActiveRoomRules,
  isDevModeUnlocked,
  setDevModeUnlocked,
  verifyDeveloperCode,
  VERSION,
} from './config';
import {
  isCameraSupportedDevice,
  isMobileCapturePreferred,
  readFileAsDataUrl,
  validatePhotoFile,
} from './photo';
import { resolveGameTheme } from './themes';
import {
  buildRoomInviteSharePayload,
  copyTextToClipboard,
  parseRoomInviteInput,
  shareRoomInvite,
} from './invite';
import { GAME_REGISTRY, getGamePlugin } from './games/registry';
import { SLOT_APPEARANCES } from './games/types';
import {
  buildSmsHref,
  deriveRoomKey,
  generateInviteCode,
  hashPasscode,
  normalizeGameId,
} from './packet';
import {
  applyIncomingPacketInput,
  clearAllLocalData,
  computeScoreboard,
  createHostGameSession,
  createJoinerGameSession,
  exportOfflineBackupJson,
  type GameHistoryEntry,
  type GameSession,
  getCurrentTurnSlot,
  getJoinedRosterSlots,
  getPendingOutboxBundle,
  importOfflineBackupJson,
  type InboxRouteResult,
  loadGames,
  loadProfile,
  performVoucherAction,
  type PlayerProfile,
  redeemVoucherByCodeOrQr,
  replaySessionGameState,
  type RoomType,
  saveGames,
  saveProfile,
  type ShareMethod,
  syncAllFinishedSessionsToHistory,
  syncLocalPhotoToSessions,
  syncLocalPrizesToSession,
} from './storage';
import { loadMyPrizes, loadVouchers, saveMyPrizes } from './vouchers/store';
import {
  getEffectiveVoucherStatus,
  type PrizeItem,
  type VoucherRecord,
} from './vouchers/types';

type Screen =
  | 'home'
  | 'new'
  | 'join'
  | 'games'
  | 'history'
  | 'scores'
  | 'prizes'
  | 'wallet'
  | 'settings'
  | 'dev'
  | 'play';

export default function App() {
  const [profile, setProfile] = useState<PlayerProfile>(() => loadProfile());
  const [games, setGames] = useState<GameSession[]>(() => loadGames());
  const [historyEntries, setHistoryEntries] = useState<GameHistoryEntry[]>(() =>
    syncAllFinishedSessionsToHistory(loadGames())
  );
  const [myPrizes, setMyPrizes] = useState<PrizeItem[]>(() => loadMyPrizes());
  const [allVouchers, setAllVouchers] = useState<VoucherRecord[]>(() => loadVouchers());
  const [screen, setScreen] = useState<Screen>('home');
  const [activeGameId, setActiveGameId] = useState<string | null>(null);

  // Developer Mode unlock & Settings 7-tap access state
  const [devUnlocked, setDevUnlocked] = useState<boolean>(() => isDevModeUnlocked());
  const [versionTapCount, setVersionTapCount] = useState(0);
  const [showDevAccessBox, setShowDevAccessBox] = useState(false);
  const [devCodeInput, setDevCodeInput] = useState('');
  const [devWrongAttempts, setDevWrongAttempts] = useState(0);
  const [devLockedUntil, setDevLockedUntil] = useState(0);
  const [devNowMs, setDevNowMs] = useState(() => Date.now());
  const [devAuthError, setDevAuthError] = useState<string | null>(null);
  const [devChecking, setDevChecking] = useState(false);

  // New Game / Create Room state
  const [selectedGameType, setSelectedGameType] = useState<string>(GAME_REGISTRY[0]?.id ?? 'tic-tac-toe');
  const selectedPlugin = useMemo(() => getGamePlugin(selectedGameType) ?? GAME_REGISTRY[0], [selectedGameType]);
  const [targetPlayers, setTargetPlayers] = useState<number>(selectedPlugin?.minPlayers ?? 2);
  const [newRoomType, setNewRoomType] = useState<RoomType>('open');
  const [newPasscode, setNewPasscode] = useState('');
  const [inviteCode, setInviteCode] = useState<string>(() => generateInviteCode(4));
  const [newRole, setNewRole] = useState<string>(selectedPlugin?.roles[0] ?? 'X');
  const [newFriendName, setNewFriendName] = useState('');
  const [newRoomError, setNewRoomError] = useState<string | null>(null);
  const [inviteCopied, setInviteCopied] = useState(false);
  const [inviteLinkCopied, setInviteLinkCopied] = useState(false);
  const [appNotice, setAppNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Join Game state
  const [joinGameType, setJoinGameType] = useState<string>(GAME_REGISTRY[0]?.id ?? 'tic-tac-toe');
  const [joinCode, setJoinCode] = useState('');
  const [joinRoomType, setJoinRoomType] = useState<RoomType>('open');
  const [joinPasscode, setJoinPasscode] = useState('');
  const [joinRole, setJoinRole] = useState<string>('O');
  const [joinSlot, setJoinSlot] = useState<number>(2);
  const [joinFriendName, setJoinFriendName] = useState('');
  const [joinPacket, setJoinPacket] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);

  // Modals & confirmations
  const [qrInviteModal, setQrInviteModal] = useState<string | null>(null);
  const [showJoinScanner, setShowJoinScanner] = useState(false);
  const [showHomeScanner, setShowHomeScanner] = useState(false);
  const [homeQrSignal, setHomeQrSignal] = useState<{ seq: number; text: string } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmResetAll, setConfirmResetAll] = useState(false);

  // Settings form feedback & photo/backup state
  const [settingsSaved, setSettingsSaved] = useState(false);
  const [cropPhotoSource, setCropPhotoSource] = useState<string | null>(null);
  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [backupStatus, setBackupStatus] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const photoUploadInputRef = useRef<HTMLInputElement | null>(null);
  const photoCameraInputRef = useRef<HTMLInputElement | null>(null);
  const backupImportInputRef = useRef<HTMLInputElement | null>(null);

  const applyLocalProfilePhoto = (nextPhotoDataUrl: string | undefined) => {
    setProfile((prev) => ({ ...prev, photoDataUrl: nextPhotoDataUrl }));
    setGames((prevGames) => syncLocalPhotoToSessions(prevGames, nextPhotoDataUrl));
    setSettingsSaved(true);
    setTimeout(() => setSettingsSaved(false), 1200);
  };

  const handleProfilePhotoFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setPhotoError(null);
    const check = validatePhotoFile(file);
    if (!check.ok) {
      setPhotoError(check.error);
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setCropPhotoSource(dataUrl);
    } catch (err: unknown) {
      setPhotoError(err instanceof Error ? err.message : 'Could not open that image.');
    }
  };

  const showAppNotice = (fb: { kind: 'ok' | 'err'; text: string }) => {
    setAppNotice(fb);
    window.setTimeout(() => {
      setAppNotice((curr) => (curr?.text === fb.text ? null : curr));
    }, 2800);
  };

  useEffect(() => {
    if (typeof window === 'undefined' || !window.location.search) return;
    const parsed = parseRoomInviteInput(window.location.search);
    if (!parsed) return;

    try {
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${window.location.hash}`
      );
    } catch {
      // Ignore history restrictions
    }

    const existing = loadGames().find((g) => g.gameId === parsed.gameId);
    if (existing) {
      setActiveGameId(existing.gameId);
      setScreen('play');
      return;
    }

    setJoinCode(parsed.gameId);
    if (parsed.gameTypeId) {
      setJoinGameType(parsed.gameTypeId);
      setJoinRole(
        parsed.gameTypeId === 'carrom'
          ? 'Black'
          : parsed.gameTypeId === 'ludo'
            ? 'Green'
            : 'O'
      );
      setJoinSlot(2);
    }
    if (parsed.roomType) {
      setJoinRoomType(parsed.roomType);
    }
    setJoinError(null);
    setScreen('join');
    setAppNotice({
      kind: 'ok',
      text: `Invite link loaded for room #${parsed.gameId}.`,
    });
  }, []);

  useEffect(() => {
    saveProfile(profile);
  }, [profile]);

  useEffect(() => {
    const isDark = profile.colorMode === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#0B0E14' : '#F1F5F9');
    }
  }, [profile.colorMode]);

  useEffect(() => {
    saveGames(games);
    setHistoryEntries(syncAllFinishedSessionsToHistory(games));
  }, [games]);

  useEffect(() => {
    if (devLockedUntil <= Date.now()) return;
    setDevNowMs(Date.now());
    const id = window.setInterval(() => {
      const now = Date.now();
      setDevNowMs(now);
      if (now >= devLockedUntil) {
        window.clearInterval(id);
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [devLockedUntil]);

  const devLockSecondsLeft = Math.max(0, Math.ceil((devLockedUntil - devNowMs) / 1000));

  const handleVersionTap = () => {
    if (devUnlocked) {
      setScreen('dev');
      return;
    }
    const next = versionTapCount + 1;
    if (next >= 7) {
      setShowDevAccessBox(true);
      setVersionTapCount(0);
    } else {
      setVersionTapCount(next);
    }
  };

  const handleSubmitDevCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (devChecking || Date.now() < devLockedUntil) return;
    setDevChecking(true);
    setDevAuthError(null);
    try {
      const ok = await verifyDeveloperCode(devCodeInput);
      if (ok) {
        setDevModeUnlocked(true);
        setDevUnlocked(true);
        setShowDevAccessBox(false);
        setDevCodeInput('');
        setDevWrongAttempts(0);
        setDevAuthError(null);
        setScreen('dev');
        showAppNotice({ kind: 'ok', text: 'Developer mode unlocked on this device.' });
      } else {
        const nextAttempts = devWrongAttempts + 1;
        setDevWrongAttempts(nextAttempts);
        setDevAuthError('Incorrect code');
        if (nextAttempts >= 3 && nextAttempts % 3 === 0) {
          const until = Date.now() + 5000;
          setDevLockedUntil(until);
          setDevNowMs(Date.now());
        }
      }
    } finally {
      setDevChecking(false);
    }
  };

  useEffect(() => {
    if (!selectedPlugin) return;
    setTargetPlayers((prev) =>
      Math.max(selectedPlugin.minPlayers, Math.min(selectedPlugin.maxPlayers, prev))
    );
    if (!selectedPlugin.roles.includes(newRole)) {
      setNewRole(selectedPlugin.roles[0] ?? 'X');
    }
  }, [selectedPlugin, newRole]);

  const activeSession = useMemo(
    () => games.find((g) => g.gameId === activeGameId) ?? null,
    [games, activeGameId]
  );

  const scoreboard = useMemo(() => computeScoreboard(games), [games]);

  const activeTurnGamesCount = useMemo(() => {
    return games.filter((g) => {
      if (g.phase === 'lobby') return false;
      const plugin = getGamePlugin(g.gameTypeId);
      if (!plugin) return false;
      const state = replaySessionGameState(g);
      if (!state) return false;
      const over = plugin.isGameOver(state);
      return !over.over && getCurrentTurnSlot(g) === g.localSlot;
    }).length;
  }, [games]);

  const upsertSession = (updated: GameSession) => {
    setGames((prev) => {
      const filtered = prev.filter((g) => g.gameId !== updated.gameId);
      return [updated, ...filtered].sort((a, b) => b.updatedAt - a.updatedAt);
    });
  };

  const openGame = (gameId: string) => {
    setActiveGameId(gameId);
    setScreen('play');
  };

  const refreshVouchers = () => {
    setAllVouchers(loadVouchers());
  };

  const handleSaveMyPrizes = (next: PrizeItem[]) => {
    saveMyPrizes(next);
    setMyPrizes(next);
  };

  const handleSyncPrizesToRooms = (): number => {
    let queuedCount = 0;
    const updated = games.map((g) => {
      if (g.phase === 'finished') return g;
      const res = syncLocalPrizesToSession(g, myPrizes, profile.vouchersPaused);
      if (res.queuedPacket) queuedCount += 1;
      return res.session;
    });
    setGames(updated);
    return queuedCount;
  };

  const unusedWonCount = useMemo(
    () =>
      allVouchers.filter(
        (v) => v.direction === 'won' && getEffectiveVoucherStatus(v) === 'unused'
      ).length,
    [allVouchers]
  );

  const unusedOwedCount = useMemo(
    () =>
      allVouchers.filter(
        (v) => v.direction === 'owed' && getEffectiveVoucherStatus(v) === 'unused'
      ).length,
    [allVouchers]
  );

  const handleStartNewGame = async () => {
    setNewRoomError(null);
    if (newRoomType === 'private' && !/^\d{4,6}$/.test(newPasscode.trim())) {
      setNewRoomError('Private room requires a 4 to 6 digit passcode.');
      return;
    }

    const cleanCode = normalizeGameId(inviteCode) || generateInviteCode(4);
    const passHash =
      newRoomType === 'private' ? await hashPasscode(cleanCode, newPasscode.trim()) : null;
    const roomKey =
      newRoomType === 'private' ? await deriveRoomKey(cleanCode, newPasscode.trim()) : null;

    const activeRules = getActiveRoomRules(devUnlocked);
    const carromPlayerCount = targetPlayers === 4 ? 4 : 2;
    const effectiveTargetPlayers =
      selectedGameType === 'carrom' ? carromPlayerCount : targetPlayers;

    const session = createHostGameSession({
      gameTypeId: selectedGameType,
      targetPlayers: effectiveTargetPlayers,
      roomType: newRoomType,
      passcodeHash: passHash,
      roomKey,
      hostRole: selectedGameType === 'ludo' ? 'Red' : newRole,
      hostName: profile.name,
      hostAvatarId: profile.avatarId,
      gameId: cleanCode,
      friendName: newFriendName,
      houseRules:
        selectedGameType === 'carrom'
          ? { ...activeRules.carrom, doubles: carromPlayerCount === 4 }
          : undefined,
      ludoRules: selectedGameType === 'ludo' ? { ...activeRules.ludo } : undefined,
      voucherConfig: {
        paused: activeRules.voucher.paused || profile.vouchersPaused,
        mode: activeRules.voucher.mode,
        expiryDays: activeRules.voucher.expiryDays,
        multiRule: activeRules.voucher.multiRule,
        seed: undefined,
      },
      seriesConfig: activeRules.series,
    });
    upsertSession(session);
    setInviteCode(generateInviteCode(4));
    setNewPasscode('');
    setNewFriendName('');
    openGame(session.gameId);
  };

  const handleJoinGame = async (e: React.FormEvent) => {
    e.preventDefault();
    setJoinError(null);
    const cleanCode = normalizeGameId(joinCode);
    if (!cleanCode || cleanCode.length < 2) {
      setJoinError('Enter a valid invite code (at least 2 letters or numbers).');
      return;
    }

    if (joinRoomType === 'private' && !/^\d{4,6}$/.test(joinPasscode.trim())) {
      setJoinError('Enter the 4 to 6 digit passcode for this private room.');
      return;
    }

    const existing = games.find((g) => g.gameId === cleanCode);
    const passHash =
      joinRoomType === 'private' ? await hashPasscode(cleanCode, joinPasscode.trim()) : null;
    const roomKey =
      joinRoomType === 'private' ? await deriveRoomKey(cleanCode, joinPasscode.trim()) : null;

    let session = existing
      ? existing
      : createJoinerGameSession({
          gameId: cleanCode,
          gameTypeId: joinGameType,
          roomType: joinRoomType,
          passcodeHash: passHash,
          roomKey,
          requestedSlot: joinSlot,
          playerName: profile.name,
          avatarId: profile.avatarId,
          preferredRole: joinRole,
          friendName: joinFriendName,
        });

    if (joinPacket.trim()) {
      const res = applyIncomingPacketInput(session, joinPacket);
      if (
        res.parseErrors.length > 0 &&
        res.appliedMoves === 0 &&
        res.appliedChats === 0 &&
        res.appliedRosters === 0 &&
        res.appliedStarts === 0 &&
        res.appliedRules === 0 &&
        res.appliedPrizes === 0 &&
        res.appliedVouchers === 0
      ) {
        setJoinError(res.parseErrors[0]);
        return;
      }
      if (res.rejectedErrors.length > 0) {
        setJoinError(res.rejectedErrors[0]);
        return;
      }
      session = res.session;
      refreshVouchers();
    }

    upsertSession(session);
    setJoinCode('');
    setJoinPasscode('');
    setJoinFriendName('');
    setJoinPacket('');
    openGame(session.gameId);
  };

  const handleApplyInboxRouteResult = (routed: InboxRouteResult) => {
    if (routed.updatedSessions.length > 0) {
      const updatedMap = new Map(routed.updatedSessions.map((s) => [s.gameId, s]));
      setGames((prev) => {
        const merged = prev.map((g) => updatedMap.get(g.gameId) ?? g);
        const existingIds = new Set(prev.map((g) => g.gameId));
        for (const s of routed.updatedSessions) {
          if (!existingIds.has(s.gameId)) {
            merged.unshift(s);
          }
        }
        return merged.sort((a, b) => b.updatedAt - a.updatedAt);
      });
    }
    if (routed.vouchersUpdated) {
      refreshVouchers();
    }
  };

  const handleJoinMissingFromInbox = (
    gameId: string,
    isPrivate: boolean,
    rawPacket: string
  ) => {
    setJoinError(null);
    setJoinCode(gameId);
    setJoinRoomType(isPrivate ? 'private' : 'open');
    setJoinPacket(rawPacket);
    setScreen('join');
  };

  const handleRematchCreated = (newSession: GameSession, previousSession?: GameSession) => {
    setGames((prev) => {
      const byId = new Map(prev.map((g) => [g.gameId, g]));
      if (previousSession) {
        byId.set(previousSession.gameId, previousSession);
      }
      byId.set(newSession.gameId, newSession);
      return Array.from(byId.values()).sort((a, b) => b.updatedAt - a.updatedAt);
    });
    openGame(newSession.gameId);
  };

  const handleDeleteGame = (gameId: string) => {
    setGames((prev) => prev.filter((g) => g.gameId !== gameId));
    setConfirmDeleteId(null);
    if (activeGameId === gameId) {
      setActiveGameId(null);
      setScreen('games');
    }
  };

  const handleCopyInvite = async () => {
    const ok = await copyTextToClipboard(inviteCode);
    if (ok) {
      setInviteCopied(true);
      setTimeout(() => setInviteCopied(false), 1800);
    }
  };

  const handleCopyInviteLink = async () => {
    const payload = buildRoomInviteSharePayload({
      gameId: inviteCode,
      gameTypeId: selectedGameType,
      gameName: selectedPlugin?.name,
      roomType: newRoomType,
    });
    const ok = await copyTextToClipboard(payload.url);
    if (ok) {
      setInviteLinkCopied(true);
      setTimeout(() => setInviteLinkCopied(false), 1800);
      showAppNotice({ kind: 'ok', text: 'Invite link copied!' });
    } else {
      showAppNotice({ kind: 'err', text: 'Could not copy invite link.' });
    }
  };

  const handleShareInviteLink = async () => {
    const payload = buildRoomInviteSharePayload({
      gameId: inviteCode,
      gameTypeId: selectedGameType,
      gameName: selectedPlugin?.name,
      roomType: newRoomType,
    });
    const result = await shareRoomInvite(payload);
    if (result === 'shared') {
      showAppNotice({ kind: 'ok', text: 'Invite link shared!' });
    } else if (result === 'copied') {
      setInviteLinkCopied(true);
      setTimeout(() => setInviteLinkCopied(false), 1800);
      showAppNotice({ kind: 'ok', text: 'Invite link copied!' });
    } else if (result === 'error') {
      showAppNotice({ kind: 'err', text: 'Could not share invite link.' });
    }
  };

  const handleQrJoinScanned = (text: string) => {
    setShowJoinScanner(false);
    const trimmed = text.trim();
    const parsedInvite = parseRoomInviteInput(trimmed);
    if (parsedInvite) {
      setJoinCode(parsedInvite.gameId);
      if (parsedInvite.gameTypeId) {
        setJoinGameType(parsedInvite.gameTypeId);
        setJoinRole(
          parsedInvite.gameTypeId === 'carrom'
            ? 'Black'
            : parsedInvite.gameTypeId === 'ludo'
              ? 'Green'
              : 'O'
        );
        setJoinSlot(2);
      }
      if (parsedInvite.roomType) {
        setJoinRoomType(parsedInvite.roomType);
      }
      return;
    }
    if (trimmed.includes('|')) {
      setJoinPacket(trimmed);
      const parts = trimmed.split('|');
      if (parts[1]) {
        const cleanHeader = parts[1].split(':')[0].split('@')[0];
        setJoinCode(normalizeGameId(cleanHeader));
      }
    } else {
      setJoinCode(normalizeGameId(trimmed));
    }
  };

  if (screen === 'play' && activeSession) {
    return (
      <GameScreen
        session={activeSession}
        allGames={games}
        profile={profile}
        onUpdateSession={upsertSession}
        onApplyRouteResult={handleApplyInboxRouteResult}
        onOpenGame={openGame}
        onJoinMissingGame={handleJoinMissingFromInbox}
        onChangePreferredShareMethod={(method: ShareMethod) =>
          setProfile((prev) => ({ ...prev, preferredShareMethod: method }))
        }
        onToggleSound={() =>
          setProfile((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }))
        }
        onBack={() => {
          refreshVouchers();
          setScreen('games');
        }}
        onRematchCreated={handleRematchCreated}
        onOpenWallet={() => {
          refreshVouchers();
          setScreen('wallet');
        }}
        onRefreshVouchers={refreshVouchers}
      />
    );
  }

  const renderGameStatusLine = (session: GameSession) => {
    if (session.phase === 'lobby') {
      const joined = getJoinedRosterSlots(session).length;
      return `Lobby (${joined}/${session.targetPlayers} joined)`;
    }
    const plugin = getGamePlugin(session.gameTypeId);
    if (!plugin) return 'Unknown game';
    const state = replaySessionGameState(session);
    if (!state) return 'Unknown game';
    const over = plugin.isGameOver(state);
    if (over.over) return over.reason ?? 'Game over';
    if (session.phase === 'finished') return 'Ended';
    return getCurrentTurnSlot(session) === session.localSlot
      ? 'Your turn'
      : 'Waiting for friend';
  };

  const playerCountOptions = selectedPlugin
    ? selectedPlugin.id === 'carrom'
      ? [2, 4]
      : Array.from(
          { length: selectedPlugin.maxPlayers - selectedPlugin.minPlayers + 1 },
          (_, i) => selectedPlugin.minPlayers + i
        )
    : [2];

  return (
    <div className="min-h-screen bg-[var(--fog-bg)] fog-text pb-24 md:pb-12 transition-colors">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 fog-header border-b">
        <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setScreen('home')}
            className="text-base sm:text-lg font-bold tracking-tight fog-text whitespace-nowrap shrink-0 hover:text-amber-600 dark:hover:text-amber-300 transition-colors"
          >
            Bestie Bash
          </button>

          <nav className="hidden md:flex items-center gap-5 text-sm font-medium fog-text-muted">
            <button
              type="button"
              onClick={() => setScreen('home')}
              className={`hover:text-[var(--fog-text)] transition-colors whitespace-nowrap shrink-0 ${
                screen === 'home' ? 'fog-text underline underline-offset-8 decoration-amber-500 dark:decoration-amber-400' : ''
              }`}
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => setScreen('games')}
              className={`hover:text-[var(--fog-text)] transition-colors whitespace-nowrap shrink-0 ${
                screen === 'games' ? 'fog-text underline underline-offset-8 decoration-amber-500 dark:decoration-amber-400' : ''
              }`}
            >
              My Games ({games.length})
            </button>
            <button
              type="button"
              onClick={() => setScreen('history')}
              className={`hover:text-[var(--fog-text)] transition-colors whitespace-nowrap shrink-0 ${
                screen === 'history' ? 'fog-text underline underline-offset-8 decoration-amber-500 dark:decoration-amber-400' : ''
              }`}
            >
              History
            </button>
            <button
              type="button"
              onClick={() => {
                refreshVouchers();
                setScreen('wallet');
              }}
              className={`hover:text-[var(--fog-text)] transition-colors whitespace-nowrap shrink-0 ${
                screen === 'wallet' || screen === 'prizes'
                  ? 'fog-text underline underline-offset-8 decoration-amber-500 dark:decoration-amber-400'
                  : ''
              }`}
            >
              Vouchers ({unusedWonCount})
            </button>
            <button
              type="button"
              onClick={() => setScreen('scores')}
              className={`hover:text-[var(--fog-text)] transition-colors whitespace-nowrap shrink-0 ${
                screen === 'scores' ? 'fog-text underline underline-offset-8 decoration-amber-500 dark:decoration-amber-400' : ''
              }`}
            >
              Scoreboard
            </button>
            <button
              type="button"
              onClick={() => setScreen('settings')}
              className={`hover:text-[var(--fog-text)] transition-colors whitespace-nowrap shrink-0 ${
                screen === 'settings' ? 'fog-text underline underline-offset-8 decoration-amber-500 dark:decoration-amber-400' : ''
              }`}
            >
              Settings
            </button>
            {devUnlocked && (
              <button
                type="button"
                onClick={() => setScreen('dev')}
                className={`hover:text-[var(--fog-text)] transition-colors whitespace-nowrap shrink-0 ${
                  screen === 'dev' ? 'text-amber-600 dark:text-amber-300 underline underline-offset-8 decoration-amber-500 dark:decoration-amber-400' : ''
                }`}
              >
                Developer
              </button>
            )}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:block">
              <PWAInstallButton variant="compact" />
            </div>
            <button
              type="button"
              onClick={() => {
                setInviteCode(generateInviteCode(4));
                setNewRoomError(null);
                setScreen('new');
              }}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-amber-400 text-[#0B0E14] text-xs font-semibold hover:bg-amber-300 transition-colors whitespace-nowrap shrink-0"
            >
              New Game
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 pt-5 sm:pt-7">
        {appNotice && (
          <div
            role="status"
            className={`mb-4 rounded-xl px-4 py-2.5 text-sm flex items-center justify-between gap-3 border backdrop-blur-md ${
              appNotice.kind === 'err'
                ? 'bg-rose-500/15 border-rose-500/40 dark:border-rose-400/30 text-rose-900 dark:text-rose-200'
                : 'bg-teal-500/15 border-teal-500/40 dark:border-teal-400/30 text-teal-950 dark:text-teal-200'
            }`}
          >
            <span>{appNotice.text}</span>
            <button
              type="button"
              onClick={() => setAppNotice(null)}
              className="text-xs font-medium opacity-80 hover:opacity-100 shrink-0 min-h-[36px] px-2"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* HOME SCREEN */}
        {screen === 'home' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-7 space-y-5">
                <section className="rounded-2xl fog-card p-5 sm:p-6 space-y-5">
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <AvatarGlyph
                        avatarId={profile.avatarId}
                        photoDataUrl={profile.photoDataUrl}
                        alt={profile.name}
                        size="lg"
                      />
                      <div className="min-w-0">
                        <p className="text-xs fog-text-muted">Ready to play offline</p>
                        <div className="flex items-center gap-2 min-w-0">
                          <h1 className="text-xl sm:text-2xl font-bold tracking-tight fog-text truncate">
                            {profile.name}
                          </h1>
                          {devUnlocked && (
                            <span className="inline-flex items-center rounded-md bg-amber-400/20 border border-amber-500/40 px-2 py-0.5 text-[11px] font-bold text-amber-700 dark:text-amber-300 shrink-0">
                              Dev
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setScreen('settings')}
                      className="min-h-[44px] px-3 rounded-xl fog-btn-secondary text-xs font-medium whitespace-nowrap shrink-0"
                    >
                      Edit profile
                    </button>
                  </div>

                  <p className="text-sm fog-text-secondary leading-relaxed">
                    Create open or private rooms, invite up to 4 friends by code or QR, and play turn-by-turn without internet.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setInviteCode(generateInviteCode(4));
                        setNewRoomError(null);
                        setScreen('new');
                      }}
                      className="min-h-[56px] px-5 py-3.5 rounded-xl bg-amber-400 text-[#0B0E14] font-semibold text-sm flex items-center justify-between hover:bg-amber-300 active:scale-[0.98] transition-all"
                    >
                      <span className="flex items-center gap-2.5">
                        <Plus className="w-5 h-5" />
                        New game
                      </span>
                      <ChevronRight className="w-4 h-4 opacity-70" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setJoinError(null);
                        setScreen('join');
                      }}
                      className="min-h-[56px] px-5 py-3.5 rounded-xl fog-btn-secondary font-semibold text-sm flex items-center justify-between active:scale-[0.98] transition-all"
                    >
                      <span className="flex items-center gap-2.5">
                        <LogIn className="w-5 h-5 text-teal-600 dark:text-teal-400" />
                        Join game
                      </span>
                      <ChevronRight className="w-4 h-4 fog-text-muted" />
                    </button>
                  </div>

                  <div className="sm:hidden">
                    <PWAInstallButton variant="full" />
                  </div>
                </section>

                {/* Paste-Anything Inbox on Home */}
                <PasteInboxCard
                  games={games}
                  soundEnabled={profile.soundEnabled}
                  externalTextSignal={homeQrSignal}
                  onOpenScanner={() => setShowHomeScanner(true)}
                  onOpenGame={openGame}
                  onJoinMissingGame={handleJoinMissingFromInbox}
                  onApplyRouteResult={(routed) => {
                    handleApplyInboxRouteResult(routed);
                    if (routed.createdSessions.length > 0) {
                      openGame(routed.createdSessions[0].gameId);
                    }
                  }}
                />

                {/* Quick Menu Tiles */}
                <section className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <button
                    type="button"
                    onClick={() => setScreen('games')}
                    className="rounded-2xl fog-card p-4 text-left hover:brightness-105 transition-all min-h-[84px] flex flex-col justify-between"
                  >
                    <div className="flex items-center justify-between">
                      <Gamepad2 className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                      <span className="text-lg font-bold tabular-nums fog-text">
                        {games.length}
                      </span>
                    </div>
                    <div>
                      <div className="text-sm font-semibold fog-text">My games</div>
                      <div className="text-xs fog-text-muted tabular-nums">
                        {activeTurnGamesCount > 0
                          ? `${activeTurnGamesCount} waiting on you`
                          : 'Saved on device'}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      refreshVouchers();
                      setScreen('wallet');
                    }}
                    className="rounded-2xl fog-card p-4 text-left hover:brightness-105 transition-all min-h-[84px] flex flex-col justify-between"
                  >
                    <div className="flex items-center justify-between">
                      <Gift className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                      <span className="text-lg font-bold tabular-nums fog-text">
                        {unusedWonCount}
                      </span>
                    </div>
                    <div>
                      <div className="text-sm font-semibold fog-text">My vouchers</div>
                      <div className="text-xs fog-text-muted tabular-nums">
                        {unusedOwedCount > 0 ? `${unusedOwedCount} owed to friends` : 'Won & owed'}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setScreen('prizes')}
                    className="rounded-2xl fog-card p-4 text-left hover:brightness-105 transition-all min-h-[84px] flex flex-col justify-between"
                  >
                    <div className="flex items-center justify-between">
                      <Sparkles className="w-5 h-5 text-teal-600 dark:text-teal-400" />
                      <span className="text-xs font-bold tabular-nums fog-text-secondary">
                        {profile.vouchersPaused ? 'Paused' : `${myPrizes.length}/8`}
                      </span>
                    </div>
                    <div>
                      <div className="text-sm font-semibold fog-text">My prizes</div>
                      <div className="text-xs fog-text-muted">Friendly treats list</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setScreen('history')}
                    className="rounded-2xl fog-card p-4 text-left hover:brightness-105 transition-all min-h-[84px] flex flex-col justify-between"
                  >
                    <div className="flex items-center justify-between">
                      <History className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                      <span className="text-lg font-bold tabular-nums fog-text">
                        {historyEntries.length}
                      </span>
                    </div>
                    <div>
                      <div className="text-sm font-semibold fog-text">History</div>
                      <div className="text-xs fog-text-muted">Filter by game or friend</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setScreen('scores')}
                    className="rounded-2xl fog-card p-4 text-left hover:brightness-105 transition-all min-h-[84px] flex flex-col justify-between"
                  >
                    <div className="flex items-center justify-between">
                      <Trophy className="w-5 h-5 text-teal-600 dark:text-teal-400" />
                      <span className="text-lg font-bold tabular-nums fog-text">
                        {scoreboard.wins}W
                      </span>
                    </div>
                    <div>
                      <div className="text-sm font-semibold fog-text">Scoreboard</div>
                      <div className="text-xs fog-text-muted tabular-nums">
                        {scoreboard.finished > 0
                          ? `${scoreboard.winRate}% win rate`
                          : 'No finished games'}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setScreen('settings')}
                    className="rounded-2xl fog-card p-4 text-left hover:brightness-105 transition-all min-h-[84px] flex flex-col justify-between"
                  >
                    <div className="flex items-center justify-between">
                      <Settings className="w-5 h-5 fog-text-secondary" />
                      <span className="text-xs fog-text-muted">
                        {profile.soundEnabled ? 'Sound on' : 'Muted'}
                      </span>
                    </div>
                    <div>
                      <div className="text-sm font-semibold fog-text">Settings</div>
                      <div className="text-xs fog-text-muted">Theme, share way &amp; sound</div>
                    </div>
                  </button>
                </section>
              </div>

              {/* Active Games Preview Column */}
              <div className="lg:col-span-5">
                <section className="rounded-2xl fog-card p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold fog-text">Recent Rooms</h2>
                    {games.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setScreen('games')}
                        className="text-xs font-medium text-amber-600 dark:text-amber-400 hover:underline min-h-[36px] px-2"
                      >
                        See all
                      </button>
                    )}
                  </div>

                  {games.length === 0 ? (
                    <div className="rounded-xl fog-subcard p-5 text-center space-y-2">
                      <p className="text-sm font-medium fog-text-secondary">No rooms yet</p>
                      <p className="text-xs fog-text-muted">
                        Start a new game to create a room, or join a friend&apos;s invite code.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {games.slice(0, 4).map((g) => {
                        const pending = getPendingOutboxBundle(g).entries.length;
                        const status = renderGameStatusLine(g);
                        return (
                          <button
                            key={g.gameId}
                            type="button"
                            onClick={() => openGame(g.gameId)}
                            className="w-full rounded-xl fog-subcard p-3.5 text-left hover:border-amber-500/40 dark:hover:border-white/25 transition-colors flex items-center justify-between gap-3 min-h-[64px]"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 text-sm font-semibold fog-text">
                                {g.roomType === 'private' && (
                                  <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                                )}
                                <span className="truncate">
                                  {g.phase === 'lobby'
                                    ? `Room #${g.gameId}`
                                    : `vs ${g.friendName}`}
                                </span>
                                <span className="fog-text-muted" aria-hidden="true">·</span>
                                <span className="font-mono text-xs text-amber-600 dark:text-amber-400 tabular-nums">
                                  #{g.gameId}
                                </span>
                              </div>
                              <div className="text-xs fog-text-muted mt-0.5 flex items-center gap-1.5">
                                <span
                                  className={
                                    status === 'Your turn'
                                      ? 'text-amber-600 dark:text-amber-400 font-medium'
                                      : 'fog-text-muted'
                                  }
                                >
                                  {status}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>{g.localSlot > 0 ? `P${g.localSlot} (${g.localRole})` : 'Waiting'}</span>
                                {pending > 0 && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="text-teal-600 dark:text-teal-400 tabular-nums">
                                      {pending} to send
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                            <ChevronRight className="w-4 h-4 fog-text-muted shrink-0" />
                          </button>
                        );
                      })}
                    </div>
                  )}
                </section>
              </div>
            </div>
          </div>
        )}

        {/* NEW GAME / CREATE ROOM SCREEN */}
        {screen === 'new' && (
          <div className="max-w-xl mx-auto space-y-5">
            <div>
              <h1 className="text-xl font-bold fog-text">Create Room</h1>
              <p className="text-sm fog-text-muted mt-0.5">
                Pick a game, player count, room privacy, and your Player 1 side.
              </p>
            </div>

            <section className="rounded-2xl fog-card p-5 space-y-5">
              {newRoomError && (
                <div className="rounded-xl bg-rose-500/12 border border-rose-500/35 px-4 py-3 text-sm text-rose-700 dark:text-rose-200">
                  {newRoomError}
                </div>
              )}

              {/* Game Picker with Visual Theme Previews */}
              <div className="space-y-2">
                <label className="block text-xs font-medium fog-text-secondary">Select Game</label>
                <div className="space-y-2">
                  {GAME_REGISTRY.map((game) => {
                    const selected = selectedGameType === game.id;
                    const resolvedTheme = resolveGameTheme(
                      game,
                      profile.gameThemesEnabled,
                      profile.colorMode
                    );
                    return (
                      <button
                        key={game.id}
                        type="button"
                        onClick={() => {
                          setSelectedGameType(game.id);
                          if (game.id === 'carrom') {
                            const active = getActiveRoomRules(devUnlocked);
                            setTargetPlayers(active.carrom.doubles ? 4 : 2);
                            setNewRole('White');
                          } else {
                            setTargetPlayers(game.minPlayers);
                            setNewRole(game.roles[0] ?? 'X');
                          }
                        }}
                        className={`w-full rounded-xl p-3.5 text-left border transition-colors flex items-center gap-3.5 ${
                          selected
                            ? 'bg-amber-400/12 dark:bg-[#1A2232] border-amber-500 dark:border-amber-400/60'
                            : 'fog-subcard hover:border-amber-500/40 dark:hover:border-white/25'
                        }`}
                      >
                        <ThemePreviewCard
                          game={game}
                          themesEnabled={profile.gameThemesEnabled}
                          colorMode={profile.colorMode}
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-sm font-semibold fog-text">{game.name}</span>
                            <span className="text-xs fog-text-muted">
                              {game.minPlayers === game.maxPlayers
                                ? `${game.minPlayers} players`
                                : `${game.minPlayers}-${game.maxPlayers} players`}{' '}
                              · {profile.gameThemesEnabled ? resolvedTheme.name : game.shortTag}
                            </span>
                          </div>
                          <p className="text-xs fog-text-muted mt-1 line-clamp-2">{game.description}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Number of Players (minPlayers..maxPlayers, 2..4) */}
              <div className="space-y-2">
                <label className="block text-xs font-medium fog-text-secondary">
                  Number of Players
                </label>
                <div className="grid grid-cols-3 gap-2.5">
                  {[2, 3, 4].map((count) => {
                    const supported = playerCountOptions.includes(count);
                    const active = targetPlayers === count;
                    return (
                      <button
                        key={count}
                        type="button"
                        disabled={!supported}
                        onClick={() => {
                          setTargetPlayers(count);
                        }}
                        className={`min-h-[46px] rounded-xl border text-sm font-semibold tabular-nums transition-colors ${
                          active
                            ? 'bg-amber-400/15 border-amber-500 dark:border-amber-400 text-amber-700 dark:text-amber-300'
                            : supported
                              ? 'fog-subcard fog-text-secondary hover:border-amber-500/40 dark:hover:border-white/25'
                              : 'fog-subcard opacity-40 fog-text-muted cursor-not-allowed'
                        }`}
                      >
                        {count} Players
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Room Type */}
              <div className="space-y-2">
                <label className="block text-xs font-medium fog-text-secondary">Room Type</label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setNewRoomType('open')}
                    className={`min-h-[48px] px-3 rounded-xl border text-sm font-semibold flex items-center justify-center gap-2 transition-colors ${
                      newRoomType === 'open'
                        ? 'bg-teal-400/15 border-teal-500 dark:border-teal-400 text-teal-700 dark:text-teal-300'
                        : 'fog-subcard fog-text-secondary hover:border-amber-500/40 dark:hover:border-white/25'
                    }`}
                  >
                    <Unlock className="w-4 h-4" />
                    Open room
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewRoomType('private')}
                    className={`min-h-[48px] px-3 rounded-xl border text-sm font-semibold flex items-center justify-center gap-2 transition-colors ${
                      newRoomType === 'private'
                        ? 'bg-amber-400/15 border-amber-500 dark:border-amber-400 text-amber-700 dark:text-amber-300'
                        : 'fog-subcard fog-text-secondary hover:border-amber-500/40 dark:hover:border-white/25'
                    }`}
                  >
                    <Lock className="w-4 h-4" />
                    Private room
                  </button>
                </div>
              </div>

              {/* Passcode for Private Room */}
              {newRoomType === 'private' && (
                <div className="space-y-1.5">
                  <label htmlFor="room-passcode" className="block text-xs font-medium fog-text-secondary">
                    Passcode (4–6 digits)
                  </label>
                  <input
                    id="room-passcode"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={newPasscode}
                    onChange={(e) => setNewPasscode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="e.g. 4829"
                    className="w-full min-h-[48px] rounded-xl fog-input border-amber-500/50 dark:border-amber-400/40 px-4 text-base font-mono tracking-[0.25em] text-amber-700 dark:text-amber-300 focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                  <p className="text-xs fog-text-muted">
                    Share the invite code and passcode separately. Only a SHA-256 hash is sent in join packets.
                  </p>
                </div>
              )}

              {/* Invite Code */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium fog-text-secondary">Invite Code</label>
                  <button
                    type="button"
                    onClick={() => setInviteCode(generateInviteCode(4))}
                    className="min-h-[36px] px-2.5 rounded-lg text-xs text-amber-600 dark:text-amber-400 hover:bg-black/5 dark:hover:bg-white/5 flex items-center gap-1"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    New code
                  </button>
                </div>

                <div className="rounded-xl fog-subcard p-4 flex items-center justify-between gap-3">
                  <span className="font-mono text-3xl font-bold tracking-[0.2em] text-amber-600 dark:text-amber-400 tabular-nums select-all">
                    {inviteCode}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopyInvite}
                      className="min-h-[44px] px-3.5 rounded-xl fog-btn-secondary text-xs font-medium flex items-center gap-1.5"
                    >
                      {inviteCopied ? <Check className="w-4 h-4 text-emerald-500 dark:text-emerald-400" /> : <Copy className="w-4 h-4" />}
                      {inviteCopied ? 'Copied' : 'Copy'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setQrInviteModal(inviteCode)}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl fog-btn-secondary"
                      aria-label="Show invite QR code"
                    >
                      <QrCode className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleCopyInviteLink}
                    className="min-h-[44px] px-3 rounded-xl fog-btn-secondary text-xs font-medium flex items-center justify-center gap-1.5"
                  >
                    {inviteLinkCopied ? (
                      <Check className="w-4 h-4 text-emerald-500 dark:text-emerald-400 shrink-0" />
                    ) : (
                      <Link2 className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    )}
                    <span>{inviteLinkCopied ? 'Link Copied' : 'Copy Invite Link'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleShareInviteLink}
                    className="min-h-[44px] px-3 rounded-xl fog-btn-secondary text-xs font-medium flex items-center justify-center gap-1.5"
                  >
                    <Share2 className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                    <span>Share Invite Link</span>
                  </button>
                </div>

                <a
                  href={buildSmsHref(`Join my ${selectedPlugin?.name ?? 'offline'} room! Invite code: ${inviteCode}`)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 text-xs font-medium text-teal-600 dark:text-teal-400 hover:underline"
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  Send invite code via SMS
                </a>
              </div>

              {/* Player 1 Side/Color */}
              <div className="space-y-2">
                <label className="block text-xs font-medium fog-text-secondary">
                  Player 1 Side / Color (Host)
                </label>
                {selectedGameType === 'carrom' ? (
                  <div className="rounded-xl fog-subcard px-4 py-3 text-xs sm:text-sm fog-text-secondary">
                    Player 1 breaks first with <span className="font-bold text-amber-700 dark:text-amber-300">White</span>
                    {targetPlayers === 4 ? ' (partnered with Player 3; P2 & P4 play Black)' : ' (Player 2 plays Black)'}.
                  </div>
                ) : selectedGameType === 'ludo' ? (
                  <div className="rounded-xl fog-subcard px-4 py-3 text-xs sm:text-sm fog-text-secondary">
                    Player 1 plays <span className="font-bold text-rose-600 dark:text-rose-400">Red (▲)</span>
                    {' · '}P2 <span className="font-bold text-emerald-600 dark:text-emerald-400">Green (■)</span>
                    {targetPlayers >= 3 && (
                      <>
                        {' · '}P3 <span className="font-bold text-amber-600 dark:text-amber-400">Yellow (★)</span>
                      </>
                    )}
                    {targetPlayers >= 4 && (
                      <>
                        {' · '}P4 <span className="font-bold text-sky-600 dark:text-sky-400">Blue (◆)</span>
                      </>
                    )}
                    .
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5">
                    {(selectedPlugin?.roles ?? ['X', 'O']).map((role, idx) => {
                      const appearance = SLOT_APPEARANCES[idx % SLOT_APPEARANCES.length];
                      const active = newRole === role;
                      return (
                        <button
                          key={role}
                          type="button"
                          onClick={() => setNewRole(role)}
                          className={`min-h-[48px] rounded-xl border text-sm font-semibold transition-colors ${
                            active
                              ? `${appearance.bgClass} ${appearance.borderClass} ${appearance.textClass}`
                              : 'fog-subcard fog-text-secondary hover:border-amber-500/40 dark:hover:border-white/25'
                          }`}
                        >
                          Play as {role}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="new-friend-name" className="block text-xs font-medium fog-text-secondary">
                  Room / Friend Label (optional)
                </label>
                <input
                  id="new-friend-name"
                  type="text"
                  maxLength={24}
                  value={newFriendName}
                  onChange={(e) => setNewFriendName(e.target.value)}
                  placeholder="e.g. Sam"
                  className="w-full min-h-[48px] rounded-xl fog-input px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
              </div>

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setScreen('home')}
                  className="min-h-[48px] px-5 rounded-xl fog-btn-secondary text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleStartNewGame}
                  className="flex-1 min-h-[48px] px-5 rounded-xl bg-amber-400 text-[#0B0E14] text-sm font-semibold hover:bg-amber-300 active:scale-[0.98] transition-all"
                >
                  Create Lobby
                </button>
              </div>
            </section>
          </div>
        )}

        {/* JOIN GAME SCREEN */}
        {screen === 'join' && (
          <div className="max-w-xl mx-auto space-y-5">
            <div>
              <h1 className="text-xl font-bold fog-text">Join Game</h1>
              <p className="text-sm fog-text-muted mt-0.5">
                Enter the invite code to create your join request packet for the host.
              </p>
            </div>

            <form
              onSubmit={handleJoinGame}
              className="rounded-2xl fog-card p-5 space-y-5"
            >
              {joinError && (
                <div className="rounded-xl bg-rose-500/12 border border-rose-500/35 px-4 py-3 text-sm text-rose-700 dark:text-rose-200">
                  {joinError}
                </div>
              )}

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="join-code" className="text-xs font-medium fog-text-secondary">
                    Invite Code
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowJoinScanner(true)}
                    className="min-h-[36px] px-2.5 rounded-lg text-xs font-medium text-amber-600 dark:text-amber-400 hover:bg-black/5 dark:hover:bg-white/5 flex items-center gap-1.5"
                  >
                    <ScanLine className="w-3.5 h-3.5" />
                    Scan QR
                  </button>
                </div>
                <input
                  id="join-code"
                  type="text"
                  maxLength={12}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value)}
                  placeholder="e.g. ab12"
                  className="w-full min-h-[52px] rounded-xl fog-input px-4 text-lg font-mono tracking-widest lowercase text-amber-600 dark:text-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
              </div>

              {/* Room Type & Passcode */}
              <div className="space-y-2">
                <label className="block text-xs font-medium fog-text-secondary">Room Type</label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setJoinRoomType('open')}
                    className={`min-h-[46px] px-3 rounded-xl border text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors ${
                      joinRoomType === 'open'
                        ? 'bg-teal-400/15 border-teal-500 dark:border-teal-400 text-teal-700 dark:text-teal-300'
                        : 'fog-subcard fog-text-secondary hover:border-amber-500/40 dark:hover:border-white/25'
                    }`}
                  >
                    <Unlock className="w-4 h-4" />
                    Open room
                  </button>
                  <button
                    type="button"
                    onClick={() => setJoinRoomType('private')}
                    className={`min-h-[46px] px-3 rounded-xl border text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors ${
                      joinRoomType === 'private'
                        ? 'bg-amber-400/15 border-amber-500 dark:border-amber-400 text-amber-700 dark:text-amber-300'
                        : 'fog-subcard fog-text-secondary hover:border-amber-500/40 dark:hover:border-white/25'
                    }`}
                  >
                    <Lock className="w-4 h-4" />
                    Private room
                  </button>
                </div>
              </div>

              {joinRoomType === 'private' && (
                <div className="space-y-1.5">
                  <label htmlFor="join-passcode" className="block text-xs font-medium fog-text-secondary">
                    Passcode (4–6 digits)
                  </label>
                  <input
                    id="join-passcode"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={joinPasscode}
                    onChange={(e) => setJoinPasscode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="4–6 digit passcode"
                    className="w-full min-h-[48px] rounded-xl fog-input border-amber-500/50 dark:border-amber-400/40 px-4 text-base font-mono tracking-[0.25em] text-amber-700 dark:text-amber-300 focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                </div>
              )}

              {/* Game selector for Join */}
              <div className="space-y-2">
                <label className="block text-xs font-medium fog-text-secondary">Game</label>
                <div className="grid grid-cols-3 gap-2">
                  {GAME_REGISTRY.map((g) => {
                    const active = joinGameType === g.id;
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => {
                          setJoinGameType(g.id);
                          setJoinRole(
                            g.id === 'carrom' ? 'Black' : g.id === 'ludo' ? 'Green' : 'O'
                          );
                          if (g.id === 'ludo') setJoinSlot(2);
                        }}
                        className={`min-h-[46px] px-2.5 rounded-xl border text-xs sm:text-sm font-semibold transition-colors ${
                          active
                            ? 'bg-amber-400/15 border-amber-500 dark:border-amber-400 text-amber-700 dark:text-amber-300'
                            : 'fog-subcard fog-text-secondary hover:border-amber-500/40 dark:hover:border-white/25'
                        }`}
                      >
                        {g.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Choose Side (X/O, White/Black, or Ludo color) & Requested Slot */}
              {joinGameType === 'ludo' ? (
                <div className="space-y-2">
                  <label className="block text-xs font-medium fog-text-secondary">
                    Choose Color / Slot
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { role: 'Green', slot: 2, cls: 'bg-emerald-500/15 border-emerald-500 dark:border-emerald-400 text-emerald-700 dark:text-emerald-300' },
                      { role: 'Yellow', slot: 3, cls: 'bg-amber-400/15 border-amber-500 dark:border-amber-400 text-amber-700 dark:text-amber-300' },
                      { role: 'Blue', slot: 4, cls: 'bg-sky-500/15 border-sky-500 dark:border-sky-400 text-sky-700 dark:text-sky-300' },
                    ].map((opt) => (
                      <button
                        key={opt.role}
                        type="button"
                        onClick={() => {
                          setJoinRole(opt.role);
                          setJoinSlot(opt.slot);
                        }}
                        className={`min-h-[48px] rounded-xl border text-xs sm:text-sm font-bold transition-colors ${
                          joinSlot === opt.slot
                            ? opt.cls
                            : 'fog-subcard fog-text-secondary hover:border-amber-500/40 dark:hover:border-white/25'
                        }`}
                      >
                        {opt.role} (P{opt.slot})
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <label className="block text-xs font-medium fog-text-secondary">
                    {joinGameType === 'carrom' ? 'Preferred Color' : 'Choose X or O'}
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    {(joinGameType === 'carrom' ? ['White', 'Black'] : ['X', 'O']).map((opt, idx) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => {
                          setJoinRole(opt);
                          setJoinSlot(idx === 0 && joinGameType === 'carrom' ? 3 : 2);
                        }}
                        className={`min-h-[52px] rounded-xl border text-base font-bold transition-colors ${
                          joinRole === opt
                            ? idx === 0
                              ? 'bg-amber-400/15 border-amber-500 dark:border-amber-400 text-amber-700 dark:text-amber-300'
                              : 'bg-teal-400/15 border-teal-500 dark:border-teal-400 text-teal-700 dark:text-teal-300'
                            : 'fog-subcard fog-text-secondary hover:border-amber-500/40 dark:hover:border-white/25'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <label className="block text-xs font-medium fog-text-secondary">
                  Requested Slot (Player 2–4)
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[2, 3, 4].map((slot) => (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => setJoinSlot(slot)}
                      className={`min-h-[44px] rounded-xl border text-xs font-semibold tabular-nums transition-colors ${
                        joinSlot === slot
                          ? 'bg-amber-400/15 border-amber-500 dark:border-amber-400 text-amber-700 dark:text-amber-300'
                          : 'fog-subcard fog-text-muted hover:border-amber-500/40 dark:hover:border-white/25'
                      }`}
                    >
                      Player {slot}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="join-friend" className="block text-xs font-medium fog-text-secondary">
                  Host&apos;s Name (optional)
                </label>
                <input
                  id="join-friend"
                  type="text"
                  maxLength={24}
                  value={joinFriendName}
                  onChange={(e) => setJoinFriendName(e.target.value)}
                  placeholder="e.g. Alex"
                  className="w-full min-h-[48px] rounded-xl fog-input px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="join-packet" className="block text-xs font-medium fog-text-secondary">
                  Host&apos;s Roster or Start Packet (optional)
                </label>
                <textarea
                  id="join-packet"
                  rows={2}
                  value={joinPacket}
                  onChange={(e) => setJoinPacket(e.target.value)}
                  placeholder="Paste R|... or S|... if your host already sent it"
                  className="w-full rounded-xl fog-input px-3.5 py-2.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-amber-400 resize-none"
                />
              </div>

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setScreen('home')}
                  className="min-h-[48px] px-5 rounded-xl fog-btn-secondary text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[48px] px-5 rounded-xl bg-teal-400 text-[#0B0E14] text-sm font-semibold hover:bg-teal-300 active:scale-[0.98] transition-all"
                >
                  Create Join Request
                </button>
              </div>
            </form>
          </div>
        )}

        {/* MY GAMES SCREEN */}
        {screen === 'games' && (
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h1 className="text-xl font-bold fog-text">My Games</h1>
                <p className="text-sm fog-text-muted mt-0.5 tabular-nums">
                  {games.length} saved on this device
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setJoinError(null);
                    setScreen('join');
                  }}
                  className="min-h-[44px] px-4 rounded-xl fog-btn-secondary text-xs sm:text-sm font-medium whitespace-nowrap"
                >
                  Join
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setInviteCode(generateInviteCode(4));
                    setNewRoomError(null);
                    setScreen('new');
                  }}
                  className="min-h-[44px] px-4 rounded-xl bg-amber-400 text-[#0B0E14] text-xs sm:text-sm font-semibold hover:bg-amber-300 whitespace-nowrap"
                >
                  New
                </button>
              </div>
            </div>

            {games.length === 0 ? (
              <div className="rounded-2xl fog-card p-8 text-center space-y-4">
                <p className="text-base font-semibold fog-text">No saved games yet</p>
                <p className="text-sm fog-text-muted max-w-sm mx-auto">
                  Create a new room to get a 4-letter invite code, or join a code from a friend.
                </p>
                <div className="flex justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setInviteCode(generateInviteCode(4));
                      setScreen('new');
                    }}
                    className="min-h-[48px] px-5 rounded-xl bg-amber-400 text-[#0B0E14] font-semibold text-sm"
                  >
                    New Game
                  </button>
                  <button
                    type="button"
                    onClick={() => setScreen('join')}
                    className="min-h-[48px] px-5 rounded-xl fog-btn-secondary font-medium text-sm"
                  >
                    Join Game
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {games.map((g) => {
                  const plugin = getGamePlugin(g.gameTypeId);
                  const status = renderGameStatusLine(g);
                  const pending = getPendingOutboxBundle(g).entries.length;
                  const isConfirming = confirmDeleteId === g.gameId;

                  return (
                    <div
                      key={g.gameId}
                      className="rounded-2xl fog-card p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => openGame(g.gameId)}
                          className="flex-1 text-left min-w-0"
                        >
                          <div className="flex items-center gap-2 text-xs fog-text-muted">
                            {g.roomType === 'private' && (
                              <Lock
                                className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0"
                                aria-label="Private room"
                              />
                            )}
                            <span>{plugin?.name ?? g.gameTypeId}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-amber-600 dark:text-amber-400 tabular-nums">
                              #{g.gameId}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {g.roomType === 'private' ? 'Private' : 'Open'}
                            </span>
                          </div>
                          <div className="text-base font-semibold fog-text mt-1 truncate">
                            {g.phase === 'lobby'
                              ? `Lobby · ${g.isHost ? 'Host' : 'Guest'}`
                              : `vs ${g.friendName}`}
                          </div>
                          <div className="text-xs mt-1 flex items-center gap-2">
                            <span
                              className={
                                status === 'Your turn'
                                  ? 'text-amber-600 dark:text-amber-400 font-semibold'
                                  : status.includes('wins')
                                    ? 'text-teal-600 dark:text-teal-400 font-semibold'
                                    : 'fog-text-muted'
                              }
                            >
                              {status}
                            </span>
                            <span className="fog-text-muted" aria-hidden="true">·</span>
                            <span className="fog-text-muted tabular-nums">
                              {g.moves.length} moves
                            </span>
                            {pending > 0 && (
                              <>
                                <span className="fog-text-muted" aria-hidden="true">·</span>
                                <span className="text-amber-700 dark:text-amber-300 tabular-nums">
                                  {pending} unsent
                                </span>
                              </>
                            )}
                          </div>
                        </button>

                        {!isConfirming ? (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(g.gameId)}
                            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl fog-text-muted hover:text-rose-500 dark:hover:text-rose-400 hover:bg-black/5 dark:hover:bg-white/5 shrink-0"
                            aria-label={`Delete game ${g.gameId}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        ) : (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleDeleteGame(g.gameId)}
                              className="min-h-[40px] px-3 rounded-lg bg-rose-500 text-white text-xs font-semibold"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="min-h-[40px] px-2.5 rounded-lg fog-btn-secondary text-xs"
                            >
                              Keep
                            </button>
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => openGame(g.gameId)}
                        className="w-full min-h-[44px] rounded-xl fog-btn-secondary text-sm font-medium transition-colors"
                      >
                        {g.phase === 'lobby' ? 'Open Lobby' : 'Open Board'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* GAME HISTORY SCREEN */}
        {screen === 'history' && (
          <GameHistoryScreen
            history={historyEntries}
            sessions={games}
            localPhotoDataUrl={profile.photoDataUrl}
            onOpenGame={openGame}
            onBack={() => setScreen('home')}
          />
        )}

        {/* SCOREBOARD SCREEN */}
        {screen === 'scores' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <AvatarGlyph
                  avatarId={profile.avatarId}
                  photoDataUrl={profile.photoDataUrl}
                  alt={profile.name}
                  size="md"
                />
                <div className="min-w-0">
                  <h1 className="text-xl font-bold fog-text">Scoreboard</h1>
                  <p className="text-sm fog-text-muted mt-0.5 truncate">
                    {profile.name} · Offline record saved on this device.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setScreen('history')}
                className="min-h-[44px] px-4 rounded-xl fog-btn-secondary text-xs sm:text-sm font-medium flex items-center gap-1.5"
              >
                <History className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                Full History ({historyEntries.length})
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-2xl fog-card p-4">
                <div className="text-xs fog-text-muted">Wins</div>
                <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums mt-1">
                  {scoreboard.wins}
                </div>
              </div>
              <div className="rounded-2xl fog-card p-4">
                <div className="text-xs fog-text-muted">Losses</div>
                <div className="text-2xl font-bold text-rose-600 dark:text-rose-400 tabular-nums mt-1">
                  {scoreboard.losses}
                </div>
              </div>
              <div className="rounded-2xl fog-card p-4">
                <div className="text-xs fog-text-muted">Draws</div>
                <div className="text-2xl font-bold fog-text-secondary tabular-nums mt-1">
                  {scoreboard.draws}
                </div>
              </div>
              <div className="rounded-2xl fog-card p-4">
                <div className="text-xs fog-text-muted">Win Rate</div>
                <div className="text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums mt-1">
                  {scoreboard.winRate}%
                </div>
              </div>
            </div>

            <section className="rounded-2xl fog-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold fog-text">Completed Matches</h2>
                <span className="text-xs fog-text-muted tabular-nums">
                  {scoreboard.active} in progress
                </span>
              </div>

              {scoreboard.recentFinished.length === 0 ? (
                <p className="text-sm fog-text-muted py-6 text-center">
                  Finish a game to record wins, losses, and draws here.
                </p>
              ) : (
                <div className="divide-y divide-[var(--fog-border)]">
                  {scoreboard.recentFinished.map((item) => (
                    <button
                      key={item.gameId}
                      type="button"
                      onClick={() => openGame(item.gameId)}
                      className="w-full py-3.5 text-left flex items-center justify-between gap-3 hover:bg-black/[0.03] dark:hover:bg-white/[0.02] rounded-lg px-2 -mx-2 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <AvatarGlyph
                          avatarId={item.friendAvatarId}
                          photoDataUrl={item.friendPhotoDataUrl}
                          alt={item.friendName}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-semibold fog-text truncate">
                            vs {item.friendName}
                          </div>
                          <div className="text-xs fog-text-muted mt-0.5 flex items-center gap-1.5">
                            <span>{item.gameName}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">#{item.gameId}</span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{item.movesCount} moves</span>
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div
                          className={`text-sm font-bold ${
                            item.outcome === 'win'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : item.outcome === 'loss'
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'fog-text-secondary'
                          }`}
                        >
                          {item.outcome === 'win'
                            ? 'Win'
                            : item.outcome === 'loss'
                              ? 'Loss'
                              : 'Draw'}
                        </div>
                        <div className="text-xs fog-text-muted">{item.reason}</div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* MY PRIZES SCREEN */}
        {screen === 'prizes' && (
          <MyPrizesScreen
            prizes={myPrizes}
            vouchersPaused={profile.vouchersPaused}
            activeRoomsCount={games.filter((g) => g.phase !== 'finished').length}
            onSavePrizes={handleSaveMyPrizes}
            onTogglePaused={(paused) =>
              setProfile((prev) => ({ ...prev, vouchersPaused: paused }))
            }
            onSyncActiveRooms={handleSyncPrizesToRooms}
            onBack={() => setScreen('home')}
          />
        )}

        {/* MY VOUCHERS WALLET SCREEN */}
        {screen === 'wallet' && (
          <VoucherWalletScreen
            vouchers={allVouchers}
            sessions={games}
            localAvatarId={profile.avatarId}
            localPhotoDataUrl={profile.photoDataUrl}
            soundEnabled={profile.soundEnabled}
            onUseAction={async (voucher, action, proposedPrize) => {
              const res = await performVoucherAction({
                voucher,
                action,
                proposedPrize,
                sessions: games,
              });
              if (res.updatedSession) {
                upsertSession(res.updatedSession);
              }
              refreshVouchers();
              return { packetRaw: res.packetRaw };
            }}
            onConfirmDoneByCode={async (rawCode) => {
              const res = await redeemVoucherByCodeOrQr({
                rawInput: rawCode,
                sessions: games,
              });
              if (res.updatedSession) {
                upsertSession(res.updatedSession);
              }
              refreshVouchers();
              return { ok: res.ok, error: res.error, voucher: res.voucher };
            }}
            onOpenGame={(gameId) => {
              const exists = games.some((g) => g.gameId === gameId);
              if (exists) {
                openGame(gameId);
              } else {
                setScreen('games');
              }
            }}
            onOpenMyPrizes={() => setScreen('prizes')}
            onBack={() => setScreen('home')}
          />
        )}

        {/* SETTINGS SCREEN */}
        {screen === 'settings' && (
          <div className="max-w-xl mx-auto space-y-5">
            <div>
              <h1 className="text-xl font-bold fog-text">Settings</h1>
              <p className="text-sm fog-text-muted mt-0.5">
                Your profile, appearance, and games are stored locally on this device.
              </p>
            </div>

            <section className="rounded-2xl fog-card p-5 space-y-5">
              <div className="space-y-1.5">
                <label htmlFor="player-name" className="block text-xs font-medium fog-text-secondary">
                  Player Name
                </label>
                <input
                  id="player-name"
                  type="text"
                  maxLength={24}
                  value={profile.name}
                  onChange={(e) => {
                    setProfile((prev) => ({ ...prev, name: e.target.value }));
                    setSettingsSaved(true);
                    setTimeout(() => setSettingsSaved(false), 1200);
                  }}
                  placeholder="Enter your name"
                  className="w-full min-h-[48px] rounded-xl fog-input px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
              </div>

              <div className="space-y-3">
                <label className="block text-xs font-medium fog-text-secondary">Avatar &amp; Profile Photo</label>

                <div className="rounded-xl fog-subcard p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <AvatarGlyph
                        avatarId={profile.avatarId}
                        photoDataUrl={profile.photoDataUrl}
                        alt={profile.name}
                        size="lg"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="text-sm font-semibold fog-text truncate">{profile.name}</div>
                          {devUnlocked && (
                            <span className="inline-flex items-center rounded-md bg-amber-400/20 border border-amber-500/40 px-1.5 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300 shrink-0">
                              Dev
                            </span>
                          )}
                        </div>
                        <div className="text-xs fog-text-muted">
                          {profile.photoDataUrl
                            ? 'Custom profile photo (128×128)'
                            : `Preset avatar (${AVATAR_OPTIONS.find((a) => a.id === profile.avatarId)?.label ?? 'Fox'})`}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => photoUploadInputRef.current?.click()}
                        className="min-h-[40px] px-3 rounded-xl bg-amber-400 text-[#0B0E14] text-xs font-semibold flex items-center gap-1.5 hover:bg-amber-300"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        Upload photo
                      </button>

                      {isCameraSupportedDevice() && (
                        <button
                          type="button"
                          onClick={() => {
                            setPhotoError(null);
                            if (isMobileCapturePreferred()) {
                              photoCameraInputRef.current?.click();
                            } else {
                              setCameraModalOpen(true);
                            }
                          }}
                          className="min-h-[40px] px-3 rounded-xl fog-btn-secondary text-xs font-semibold flex items-center gap-1.5"
                        >
                          <Camera className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                          Take photo
                        </button>
                      )}

                      {profile.photoDataUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            setPhotoError(null);
                            applyLocalProfilePhoto(undefined);
                          }}
                          className="min-h-[40px] px-3 rounded-xl fog-btn-secondary text-rose-600 dark:text-rose-300 text-xs font-medium flex items-center gap-1.5 hover:bg-rose-500/10"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Remove photo
                        </button>
                      )}
                    </div>
                  </div>

                  <input
                    ref={photoUploadInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      void handleProfilePhotoFileSelected(f);
                    }}
                  />
                  <input
                    ref={photoCameraInputRef}
                    type="file"
                    accept="image/*"
                    capture="user"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      void handleProfilePhotoFileSelected(f);
                    }}
                  />

                  {photoError && (
                    <div className="rounded-lg bg-rose-500/12 border border-rose-500/35 px-3 py-2 text-xs text-rose-700 dark:text-rose-200">
                      {photoError}
                    </div>
                  )}

                  <p className="text-[11px] fog-text-muted">
                    Your photo stays on this device only. Friends still see your preset avatar below in packets.
                  </p>
                </div>

                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
                  {AVATAR_OPTIONS.map((av) => {
                    const selected = profile.avatarId === av.id;
                    return (
                      <button
                        key={av.id}
                        type="button"
                        onClick={() => {
                          setProfile((prev) => ({ ...prev, avatarId: av.id }));
                          setSettingsSaved(true);
                          setTimeout(() => setSettingsSaved(false), 1200);
                        }}
                        className={`min-h-[76px] rounded-xl border p-2.5 flex flex-col items-center justify-center gap-1.5 transition-colors ${
                          selected
                            ? 'bg-amber-400/15 border-amber-500 dark:border-amber-400'
                            : 'fog-subcard hover:border-amber-500/40 dark:hover:border-white/25'
                        }`}
                      >
                        <AvatarGlyph avatarId={av.id} size="sm" />
                        <span className="text-[11px] font-medium fog-text-secondary">{av.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Appearance: Dark / Light Mode */}
              <div className="pt-2 border-t border-[var(--fog-border)] space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-medium fog-text">Appearance</div>
                    <div className="text-xs fog-text-muted">
                      Choose Light or Dark look across screens and game tables
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setProfile((prev) => ({ ...prev, colorMode: 'dark' }))}
                    className={`min-h-[44px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
                      profile.colorMode === 'dark'
                        ? 'bg-amber-400/15 border-amber-500 dark:border-amber-400 text-amber-700 dark:text-amber-300'
                        : 'fog-subcard fog-text-secondary hover:border-amber-500/40 dark:hover:border-white/25'
                    }`}
                  >
                    <Moon className="w-4 h-4" />
                    Dark Mode
                  </button>
                  <button
                    type="button"
                    onClick={() => setProfile((prev) => ({ ...prev, colorMode: 'light' }))}
                    className={`min-h-[44px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
                      profile.colorMode === 'light'
                        ? 'bg-amber-400/15 border-amber-500 dark:border-amber-400 text-amber-700 dark:text-amber-300'
                        : 'fog-subcard fog-text-secondary hover:border-amber-500/40 dark:hover:border-white/25'
                    }`}
                  >
                    <Sun className="w-4 h-4" />
                    Light Mode
                  </button>
                </div>
              </div>

              {/* Per-Game Visual Themes Toggle */}
              <div className="flex items-center justify-between gap-3 pt-2 border-t border-[var(--fog-border)]">
                <div>
                  <div className="text-sm font-medium fog-text flex items-center gap-1.5">
                    <Palette className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    Game themes
                  </div>
                  <div className="text-xs fog-text-muted">
                    Use Chalkboard, Warm Wood, and Tabletop Felt styles inside active games
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={profile.gameThemesEnabled}
                  onClick={() =>
                    setProfile((prev) => ({
                      ...prev,
                      gameThemesEnabled: !prev.gameThemesEnabled,
                    }))
                  }
                  className={`min-h-[44px] px-4 rounded-xl border text-xs font-semibold transition-colors shrink-0 ${
                    profile.gameThemesEnabled
                      ? 'bg-teal-400/15 border-teal-500/50 dark:border-teal-400/50 text-teal-700 dark:text-teal-300'
                      : 'fog-subcard fog-text-muted'
                  }`}
                >
                  {profile.gameThemesEnabled ? 'ON' : 'OFF'}
                </button>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-[var(--fog-border)]">
                <div>
                  <div className="text-sm font-medium fog-text">Sound Effects</div>
                  <div className="text-xs fog-text-muted">Offline synthesized move &amp; win chimes</div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setProfile((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }))
                  }
                  className={`min-h-[44px] px-4 rounded-xl border text-xs font-semibold flex items-center gap-2 transition-colors ${
                    profile.soundEnabled
                      ? 'bg-teal-400/15 border-teal-500/50 dark:border-teal-400/50 text-teal-700 dark:text-teal-300'
                      : 'fog-subcard fog-text-muted'
                  }`}
                >
                  {profile.soundEnabled ? (
                    <>
                      <Volume2 className="w-4 h-4" />
                      On
                    </>
                  ) : (
                    <>
                      <VolumeX className="w-4 h-4" />
                      Muted
                    </>
                  )}
                </button>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-[var(--fog-border)]">
                <div>
                  <div className="text-sm font-medium fog-text">Auto-move single pawn</div>
                  <div className="text-xs fog-text-muted">
                    Automatically move when only one legal pawn is available in Ludo
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={profile.ludoAutoMove}
                  onClick={() =>
                    setProfile((prev) => ({ ...prev, ludoAutoMove: !prev.ludoAutoMove }))
                  }
                  className={`min-h-[44px] px-4 rounded-xl border text-xs font-semibold transition-colors ${
                    profile.ludoAutoMove
                      ? 'bg-teal-400/15 border-teal-500/50 dark:border-teal-400/50 text-teal-700 dark:text-teal-300'
                      : 'fog-subcard fog-text-muted'
                  }`}
                >
                  {profile.ludoAutoMove ? 'ON' : 'OFF'}
                </button>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-[var(--fog-border)]">
                <div>
                  <div className="text-sm font-medium fog-text">Reduce effects</div>
                  <div className="text-xs fog-text-muted">
                    Stop background animations, dice spin, hop motion, and win confetti
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={profile.reduceEffects}
                  onClick={() =>
                    setProfile((prev) => ({ ...prev, reduceEffects: !prev.reduceEffects }))
                  }
                  className={`min-h-[44px] px-4 rounded-xl border text-xs font-semibold transition-colors ${
                    profile.reduceEffects
                      ? 'bg-amber-400/15 border-amber-500/50 dark:border-amber-400/50 text-amber-700 dark:text-amber-300'
                      : 'fog-subcard fog-text-muted'
                  }`}
                >
                  {profile.reduceEffects ? 'ON' : 'OFF'}
                </button>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-[var(--fog-border)]">
                <div>
                  <div className="text-sm font-medium fog-text">Emoji Reactions</div>
                  <div className="text-xs fog-text-muted">
                    Show floating reaction bar in games (1 every 2s)
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={profile.reactionsEnabled}
                  onClick={() =>
                    setProfile((prev) => ({
                      ...prev,
                      reactionsEnabled: !prev.reactionsEnabled,
                    }))
                  }
                  className={`min-h-[44px] px-4 rounded-xl border text-xs font-semibold transition-colors ${
                    profile.reactionsEnabled
                      ? 'bg-teal-400/15 border-teal-500/50 dark:border-teal-400/50 text-teal-700 dark:text-teal-300'
                      : 'fog-subcard fog-text-muted'
                  }`}
                >
                  {profile.reactionsEnabled ? 'ON' : 'OFF'}
                </button>
              </div>

              <div className="pt-2 border-t border-[var(--fog-border)] space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-medium fog-text">
                      Remember my usual way
                    </div>
                    <div className="text-xs fog-text-muted">
                      Highlight your favorite packet sharing option first
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={profile.rememberShareMethod}
                    onClick={() =>
                      setProfile((prev) => ({
                        ...prev,
                        rememberShareMethod: !prev.rememberShareMethod,
                      }))
                    }
                    className={`min-h-[44px] px-4 rounded-xl border text-xs font-semibold transition-colors ${
                      profile.rememberShareMethod
                        ? 'bg-teal-400/15 border-teal-500/50 dark:border-teal-400/50 text-teal-700 dark:text-teal-300'
                        : 'fog-subcard fog-text-muted'
                    }`}
                  >
                    {profile.rememberShareMethod ? 'ON' : 'OFF'}
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      { id: 'share', label: 'Share' },
                      { id: 'copy', label: 'Copy' },
                      { id: 'sms', label: 'SMS' },
                      { id: 'qr', label: 'QR Code' },
                    ] as Array<{ id: ShareMethod; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setProfile((prev) => ({ ...prev, preferredShareMethod: opt.id }));
                        setSettingsSaved(true);
                        setTimeout(() => setSettingsSaved(false), 1200);
                      }}
                      className={`min-h-[42px] px-3 rounded-xl border text-xs font-semibold transition-colors ${
                        profile.preferredShareMethod === opt.id
                          ? 'bg-amber-400/15 border-amber-500 dark:border-amber-400 text-amber-700 dark:text-amber-300'
                          : 'fog-subcard fog-text-secondary hover:border-amber-500/40 dark:hover:border-white/25'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-[var(--fog-border)]">
                <div>
                  <div className="text-sm font-medium fog-text">Pause vouchers</div>
                  <div className="text-xs fog-text-muted">
                    Play just for fun without offering or awarding vouchers
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={profile.vouchersPaused}
                  onClick={() =>
                    setProfile((prev) => ({ ...prev, vouchersPaused: !prev.vouchersPaused }))
                  }
                  className={`min-h-[44px] px-4 rounded-xl border text-xs font-semibold transition-colors ${
                    profile.vouchersPaused
                      ? 'bg-amber-400/15 border-amber-500/50 dark:border-amber-400/50 text-amber-700 dark:text-amber-300'
                      : 'fog-subcard fog-text-muted'
                  }`}
                >
                  {profile.vouchersPaused ? 'PAUSED' : 'ACTIVE'}
                </button>
              </div>

              <div className="flex flex-wrap gap-2 pt-2 border-t border-[var(--fog-border)]">
                <button
                  type="button"
                  onClick={() => setScreen('prizes')}
                  className="min-h-[44px] px-4 rounded-xl fog-subcard text-xs font-medium fog-text-secondary hover:border-amber-500/40"
                >
                  Edit My Prizes ({myPrizes.length}/8)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    refreshVouchers();
                    setScreen('wallet');
                  }}
                  className="min-h-[44px] px-4 rounded-xl fog-subcard text-xs font-medium fog-text-secondary hover:border-amber-500/40"
                >
                  Open My Vouchers ({allVouchers.length})
                </button>
                <button
                  type="button"
                  onClick={() => setScreen('history')}
                  className="min-h-[44px] px-4 rounded-xl fog-subcard text-xs font-medium fog-text-secondary hover:border-amber-500/40"
                >
                  Game History ({historyEntries.length})
                </button>
              </div>

              {settingsSaved && (
                <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">Saved on this device</p>
              )}
            </section>

            <section className="rounded-2xl fog-card p-5 space-y-4">
              <div>
                <h2 className="text-sm font-semibold fog-text">Offline App &amp; Storage</h2>
                <p className="text-xs fog-text-muted mt-0.5">
                  Install to your phone home screen to open anytime with zero signal.
                </p>
              </div>

              <PWAInstallButton variant="full" />

              {/* Offline Backup Export / Restore (includes profile & friend photos) */}
              <div className="pt-2 border-t border-[var(--fog-border)] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-medium fog-text">Offline Backup</div>
                    <div className="text-xs fog-text-muted">
                      Export or restore games, history, vouchers, and saved photos
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        exportOfflineBackupJson(profile, games);
                        setBackupStatus({
                          kind: 'ok',
                          text: 'Offline backup downloaded (including saved photos).',
                        });
                      }}
                      className="min-h-[42px] px-3 rounded-xl fog-btn-secondary text-xs font-semibold flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                      Export backup
                    </button>
                    <button
                      type="button"
                      onClick={() => backupImportInputRef.current?.click()}
                      className="min-h-[42px] px-3 rounded-xl fog-btn-secondary text-xs font-medium flex items-center gap-1.5"
                    >
                      <Upload className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                      Restore
                    </button>
                    <input
                      ref={backupImportInputRef}
                      type="file"
                      accept="application/json,.json"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (!f) return;
                        try {
                          const text = await f.text();
                          const res = importOfflineBackupJson(text);
                          if (!res.ok) {
                            setBackupStatus({ kind: 'err', text: res.error });
                            return;
                          }
                          setProfile(res.profile);
                          setGames(res.games);
                          setHistoryEntries(res.history);
                          setMyPrizes(res.prizes);
                          setAllVouchers(res.vouchers);
                          setBackupStatus({
                            kind: 'ok',
                            text: 'Backup restored on this device (including photos).',
                          });
                        } catch {
                          setBackupStatus({ kind: 'err', text: 'Could not read that backup file.' });
                        }
                      }}
                    />
                  </div>
                </div>

                {backupStatus && (
                  <p
                    className={`text-xs font-medium ${
                      backupStatus.kind === 'err'
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {backupStatus.text}
                  </p>
                )}
              </div>

              <div className="pt-2 border-t border-[var(--fog-border)] flex items-center justify-between gap-3">
                <div className="text-xs fog-text-muted">
                  Erase all saved games, history, chat, vouchers, and profile data
                </div>
                {!confirmResetAll ? (
                  <button
                    type="button"
                    onClick={() => setConfirmResetAll(true)}
                    className="min-h-[44px] px-3.5 rounded-xl border border-rose-500/35 text-rose-600 dark:text-rose-300 text-xs font-medium hover:bg-rose-500/10 whitespace-nowrap shrink-0"
                  >
                    Clear Data
                  </button>
                ) : (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        clearAllLocalData();
                        setGames([]);
                        setHistoryEntries([]);
                        setMyPrizes(loadMyPrizes());
                        setAllVouchers([]);
                          setProfile({
                          name: 'Player 1',
                          avatarId: 'fox',
                          photoDataUrl: undefined,
                          soundEnabled: true,
                          reduceEffects: false,
                          ludoAutoMove: false,
                          vouchersPaused: false,
                          reactionsEnabled: true,
                          preferredShareMethod: 'copy',
                          rememberShareMethod: true,
                          gameThemesEnabled: true,
                          colorMode: 'dark',
                        });
                        setDevUnlocked(false);
                        setShowDevAccessBox(false);
                        setVersionTapCount(0);
                        setConfirmResetAll(false);
                      }}
                      className="min-h-[44px] px-3.5 rounded-xl bg-rose-500 text-white text-xs font-semibold"
                    >
                      Confirm Erase
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmResetAll(false)}
                      className="min-h-[44px] px-3 rounded-xl fog-btn-secondary text-xs"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            </section>

            {/* About Section */}
            <section className="rounded-2xl fog-card p-5 space-y-2.5">
              <h2 className="text-sm font-semibold fog-text">About</h2>
              <p className="text-xs fog-text-secondary leading-relaxed">
                Users: create rooms, play, chat, vouchers, profile.
              </p>
              <p className="text-xs fog-text-muted leading-relaxed">
                Developer: rule controls and debug tools. Adding games or features is done only by the developer, who edits the app and publishes a new version.
              </p>
            </section>

            {/* Developer Access Box (opened by tapping version 7 times) */}
            {showDevAccessBox && !devUnlocked && (
              <section className="rounded-2xl fog-card p-5 space-y-3 border-amber-500/40 dark:border-amber-400/30">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold fog-text">Developer access</h2>
                  <button
                    type="button"
                    onClick={() => {
                      setShowDevAccessBox(false);
                      setDevCodeInput('');
                      setDevAuthError(null);
                    }}
                    className="text-xs fog-text-muted hover:opacity-80"
                  >
                    Close
                  </button>
                </div>

                <form onSubmit={handleSubmitDevCode} className="space-y-2.5">
                  <div className="flex gap-2">
                    <input
                      type="password"
                      value={devCodeInput}
                      onChange={(e) => setDevCodeInput(e.target.value)}
                      placeholder="Enter developer code"
                      disabled={devLockSecondsLeft > 0 || devChecking}
                      aria-label="Developer access code"
                      className="flex-1 min-h-[44px] rounded-xl fog-input px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400 disabled:opacity-50"
                    />
                    <button
                      type="submit"
                      disabled={!devCodeInput || devLockSecondsLeft > 0 || devChecking}
                      className="min-h-[44px] px-4 rounded-xl bg-amber-400 text-[#0B0E14] text-xs font-semibold hover:bg-amber-300 disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      {devLockSecondsLeft > 0 ? `Wait ${devLockSecondsLeft}s` : 'Unlock'}
                    </button>
                  </div>
                  {devAuthError && (
                    <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                      {devAuthError}
                      {devLockSecondsLeft > 0 ? ` — wait ${devLockSecondsLeft}s before trying again.` : ''}
                    </p>
                  )}
                </form>
              </section>
            )}

            {/* App Version Footer (tap 7 times for Developer access) */}
            <div className="pt-1 pb-2 text-center">
              <button
                type="button"
                onClick={handleVersionTap}
                className="text-xs font-mono fog-text-muted hover:opacity-80 select-none px-3 py-2 rounded-lg"
              >
                Bestie Bash · Version {VERSION}
              </button>
            </div>
          </div>
        )}

        {/* DEVELOPER SCREEN (only when unlocked on this device) */}
        {screen === 'dev' && devUnlocked && (
          <DeveloperScreen
            games={games}
            onEndRoom={(updated) => upsertSession(updated)}
            onDeleteRoom={(id) => {
              setGames((prev) => prev.filter((item) => item.gameId !== id));
              if (activeGameId === id) setActiveGameId(null);
            }}
            onLogout={() => {
              setDevModeUnlocked(false);
              setDevUnlocked(false);
              setScreen('settings');
              showAppNotice({ kind: 'ok', text: 'Logged out of developer mode.' });
            }}
            onRulesChanged={() => {
              // Keep state consistent for next rooms created
            }}
          />
        )}
      </main>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Primary navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 fog-header border-t"
      >
        <div className={`grid ${devUnlocked ? 'grid-cols-6' : 'grid-cols-5'} h-16 items-center`}>
          <button
            type="button"
            onClick={() => setScreen('home')}
            className={`min-h-[48px] flex flex-col items-center justify-center gap-1 ${
              screen === 'home' ? 'text-amber-600 dark:text-amber-400' : 'fog-text-muted'
            }`}
          >
            <Home className="w-5 h-5" />
            <span className="text-[10px] font-medium leading-none">Home</span>
          </button>

          <button
            type="button"
            onClick={() => setScreen('games')}
            className={`min-h-[48px] flex flex-col items-center justify-center gap-1 ${
              screen === 'games' ? 'text-amber-600 dark:text-amber-400' : 'fog-text-muted'
            }`}
          >
            <Gamepad2 className="w-5 h-5" />
            <span className="text-[10px] font-medium leading-none">Games</span>
          </button>

          <button
            type="button"
            onClick={() => {
              refreshVouchers();
              setScreen('wallet');
            }}
            className={`min-h-[48px] flex flex-col items-center justify-center gap-1 ${
              screen === 'wallet' || screen === 'prizes' ? 'text-amber-600 dark:text-amber-400' : 'fog-text-muted'
            }`}
          >
            <Gift className="w-5 h-5" />
            <span className="text-[10px] font-medium leading-none">Vouchers</span>
          </button>

          <button
            type="button"
            onClick={() => setScreen('scores')}
            className={`min-h-[48px] flex flex-col items-center justify-center gap-1 ${
              screen === 'scores' ? 'text-amber-600 dark:text-amber-400' : 'fog-text-muted'
            }`}
          >
            <Trophy className="w-5 h-5" />
            <span className="text-[10px] font-medium leading-none">Scores</span>
          </button>

          <button
            type="button"
            onClick={() => setScreen('settings')}
            className={`min-h-[48px] flex flex-col items-center justify-center gap-1 ${
              screen === 'settings' ? 'text-amber-600 dark:text-amber-400' : 'fog-text-muted'
            }`}
          >
            <Settings className="w-5 h-5" />
            <span className="text-[10px] font-medium leading-none">Settings</span>
          </button>

          {devUnlocked && (
            <button
              type="button"
              onClick={() => setScreen('dev')}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-1 ${
                screen === 'dev' ? 'text-amber-600 dark:text-amber-400' : 'fog-text-muted'
              }`}
            >
              <Code2 className="w-5 h-5" />
              <span className="text-[10px] font-medium leading-none">Dev</span>
            </button>
          )}
        </div>
      </nav>

      <QrShowModal
        open={!!qrInviteModal}
        title="Invite Code QR"
        subtitle={
          newRoomType === 'private'
            ? 'Private room — share passcode separately'
            : 'Your friend can scan this on the Join Game screen'
        }
        value={qrInviteModal ?? ''}
        inviteLink={
          qrInviteModal
            ? (() => {
                const payload = buildRoomInviteSharePayload({
                  gameId: qrInviteModal,
                  gameTypeId: selectedGameType,
                  gameName: selectedPlugin?.name,
                  roomType: newRoomType,
                });
                return {
                  url: payload.url,
                  shareTitle: payload.title,
                  shareText: payload.text,
                  onNotify: showAppNotice,
                };
              })()
            : undefined
        }
        onClose={() => setQrInviteModal(null)}
      />

      <QrScanModal
        open={showJoinScanner}
        onDetected={handleQrJoinScanned}
        onClose={() => setShowJoinScanner(false)}
      />

      <QrScanModal
        open={showHomeScanner}
        onDetected={(text) => {
          setShowHomeScanner(false);
          setHomeQrSignal({ seq: Date.now(), text });
        }}
        onClose={() => setShowHomeScanner(false)}
      />

      <CameraCaptureModal
        open={cameraModalOpen}
        onCaptureDataUrl={(raw) => {
          setCameraModalOpen(false);
          setCropPhotoSource(raw);
        }}
        onFallbackCameraFile={() => photoCameraInputRef.current?.click()}
        onClose={() => setCameraModalOpen(false)}
      />

      <PhotoCropModal
        open={Boolean(cropPhotoSource)}
        sourceDataUrl={cropPhotoSource}
        title="Crop Profile Photo"
        onConfirm={(cropped) => {
          setCropPhotoSource(null);
          applyLocalProfilePhoto(cropped);
        }}
        onCancel={() => setCropPhotoSource(null)}
      />
    </div>
  );
}
