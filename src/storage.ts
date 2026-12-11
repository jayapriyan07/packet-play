import {
  clearDeveloperStorage,
  doesCarromRulesMatchConfig,
  doesLudoRulesMatchConfig,
  doesSeriesMatchConfig,
  getActiveRoomRules,
  isDevModeUnlocked,
  RULE_MISMATCH_ERROR,
  RULES_CONFIG,
} from './config';
import {
  type CarromHouseRules,
  decodeCarromRulesFlags,
  DEFAULT_CARROM_RULES,
  encodeCarromRulesFlags,
} from './games/carrom/types';
import {
  decodeLudoBoardCompact,
  encodeLudoBoardCompact,
} from './games/ludo/engine';
import {
  type LudoConfig,
  type LudoHouseRules,
  type LudoState,
  decodeLudoRulesFlags,
  DEFAULT_LUDO_RULES,
  encodeLudoRulesFlags,
} from './games/ludo/types';
import { getGamePlugin } from './games/registry';
import { type GameMoveRecord, replayGameState, SLOT_APPEARANCES } from './games/types';
import {
  computeRedeemSignature,
  computeRedeemSignatureSync,
  computeVoucherSignature,
  computeVoucherSignatureSync,
  createInitialRemoteChannel,
  extractPacketsFromText,
  generateInviteCode,
  ingestIncomingPackets,
  normalizeGameId,
  type OutboxEntry,
  type Packet,
  parsePacket,
  parsePacketBatch,
  REACTION_BY_CODE,
  type RemoteChannelState,
  type RosterEntryPayload,
  sanitizeChatText,
  sanitizePlayerName,
  serializeAckPacket,
  serializeBoardSyncPacket,
  serializeChatPacket,
  serializeHouseRulesPacket,
  serializeJoinPacket,
  serializeMovePacket,
  serializePrizeListPacket,
  serializeReactionPacket,
  serializeRedeemPacket,
  serializeRematchPacket,
  serializeRosterPacket,
  serializeStartPacket,
  serializeVoucherPacket,
  type SeriesConfig,
  type SeriesKind,
  sortOutboxForSending,
} from './packet';
import {
  clearVoucherStorage,
  loadMyPrizes,
  loadVouchers,
  saveMyPrizes,
  saveVouchers,
  upsertVoucherRecord,
} from './vouchers/store';
import {
  addDaysToIsoDate,
  createDefaultPrizeList,
  decodeCompactPrizeList,
  DEFAULT_ROOM_VOUCHER_CONFIG,
  DEFAULT_VOUCHER_EXPIRY_DAYS,
  encodeCompactPrizeList,
  formatIsoDate,
  type PrizeItem,
  type RoomPrizeSubmission,
  type RoomVoucherConfig,
  sanitizePrizeField,
  SUGGESTED_PRIZES,
  type VoucherRecord,
} from './vouchers/types';

export type ShareMethod = 'share' | 'sms' | 'copy' | 'qr';

export interface PlayerProfile {
  name: string;
  avatarId: string;
  photoDataUrl?: string;
  soundEnabled: boolean;
  reduceEffects: boolean;
  ludoAutoMove: boolean;
  vouchersPaused: boolean;
  reactionsEnabled: boolean;
  preferredShareMethod: ShareMethod;
  rememberShareMethod: boolean;
  gameThemesEnabled: boolean;
  colorMode: 'dark' | 'light';
}

export interface ChatMessage {
  id: string;
  seq: number;
  sender: 'local' | 'remote';
  senderSlot?: number;
  senderName?: string;
  text: string;
  timestamp: number;
  status: 'queued' | 'sent' | 'delivered' | 'failed';
}

export type RoomType = 'open' | 'private';
export type LobbyPhase = 'lobby' | 'playing' | 'finished';
export type SlotStatus = 'empty' | 'waiting' | 'joined' | 'host';

export interface RosterSlot {
  slot: number; // 1..4
  name: string;
  avatarId: string;
  photoDataUrl?: string; // Local-only photo, never sent in packets
  role: string; // 'X' | 'O' | color name
  colorName: string;
  status: SlotStatus;
  isLocal: boolean;
}

export interface JoinRequest {
  id: string;
  seq: number;
  requestedSlot: number;
  name: string;
  avatarId: string;
  receivedAt: number;
}

export interface SeriesParticipant {
  memberId: number;
  name: string;
  avatarId: string;
  wins: number;
}

export interface SeriesState {
  seriesId: string;
  kind: SeriesKind;
  targetWins: number;
  bestOf?: number;
  gameNumber: number;
  participants: SeriesParticipant[];
  currentSlotToMemberId: Record<number, number>;
  recordedGameIds: string[];
  clinchedMemberIds?: number[];
}

export interface RematchPendingState {
  newGameId: string;
  seed: number;
  proposedBySlot: number;
  proposedByName: string;
  acceptedSlots: number[];
  createdAt: number;
}

export interface AppliedReactionEvent {
  id: string;
  slot: number;
  senderName: string;
  emojiCode: string;
  emoji: string;
  timestamp: number;
}

export interface GameHistoryEntry {
  id: string;
  gameId: string;
  gameTypeId: string;
  gameName: string;
  finishedAt: number;
  finishedDateLabel: string;
  players: Array<{
    slot: number;
    name: string;
    role: string;
    avatarId: string;
    photoDataUrl?: string;
    isLocal: boolean;
  }>;
  winnerName: string;
  winnerOutcome: 'win' | 'loss' | 'draw';
  reason: string;
  movesCount: number;
  seriesSummary?: string;
}

export interface GameSession {
  gameId: string;
  gameTypeId: string;
  roomType: RoomType;
  passcodeHash: string | null;
  roomKey: string | null;
  targetPlayers: number;
  isLocked: boolean;
  phase: LobbyPhase;
  isHost: boolean;
  localSlot: number; // 1..4, or 0 while waiting for host approval
  localRole: string;
  localPlayerName: string;
  localAvatarId: string;
  requestedSlot: number;
  remoteRole: string;
  friendName: string;
  roster: RosterSlot[];
  pendingRequests: JoinRequest[];
  turnOrder: number[];
  createdAt: number;
  updatedAt: number;
  localNextSeq: number;
  remoteChannel: RemoteChannelState;
  remoteChannels: Record<string, RemoteChannelState>;
  moves: GameMoveRecord[];
  chat: ChatMessage[];
  outbox: OutboxEntry[];
  missingWarning: string | null;
  houseRules?: CarromHouseRules;
  ludoSeed?: number;
  ludoRules?: LudoHouseRules;
  ludoSyncAnchor?: {
    afterMoveCount: number;
    compact: string;
    checksum: string;
  } | null;
  boardOutOfSync?: boolean;
  voucherConfig?: RoomVoucherConfig;
  roomPrizes?: Record<number, RoomPrizeSubmission>;
  vouchers?: VoucherRecord[];
  claimedBoardKeys?: string[];
  seriesConfig?: SeriesConfig;
  series?: SeriesState;
  rematchPending?: RematchPendingState | null;
  rematchDeclinedNotice?: string | null;
  lastReactionAtBySlot?: Record<number, number>;
}

const PROFILE_KEY = 'fog_profile_v1';
const GAMES_KEY = 'fog_games_v1';
const HISTORY_KEY = 'fog_history_v1';

const DEFAULT_PROFILE: PlayerProfile = {
  name: 'Player 1',
  avatarId: 'fox',
  soundEnabled: true,
  reduceEffects: false,
  ludoAutoMove: false,
  vouchersPaused: false,
  reactionsEnabled: true,
  preferredShareMethod: 'copy',
  rememberShareMethod: true,
  gameThemesEnabled: true,
  colorMode: 'dark',
};

const LOCAL_AVATARS = ['fox', 'owl', 'bolt', 'comet'];

export function loadProfile(): PlayerProfile {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return DEFAULT_PROFILE;
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    const shareMethod = parsed.preferredShareMethod;
    const validShare: ShareMethod =
      shareMethod === 'share' || shareMethod === 'sms' || shareMethod === 'copy' || shareMethod === 'qr'
        ? shareMethod
        : 'copy';
    const validColorMode: 'dark' | 'light' =
      parsed.colorMode === 'light' ? 'light' : 'dark';
    const validPhoto =
      typeof parsed.photoDataUrl === 'string' &&
      parsed.photoDataUrl.startsWith('data:image/') &&
      parsed.photoDataUrl.length < 500_000
        ? parsed.photoDataUrl
        : undefined;
    return {
      name:
        typeof parsed.name === 'string' && parsed.name.trim()
          ? parsed.name.trim()
          : DEFAULT_PROFILE.name,
      avatarId: typeof parsed.avatarId === 'string' ? parsed.avatarId : DEFAULT_PROFILE.avatarId,
      photoDataUrl: validPhoto,
      soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
      reduceEffects: typeof parsed.reduceEffects === 'boolean' ? parsed.reduceEffects : false,
      ludoAutoMove: typeof parsed.ludoAutoMove === 'boolean' ? parsed.ludoAutoMove : false,
      vouchersPaused: typeof parsed.vouchersPaused === 'boolean' ? parsed.vouchersPaused : false,
      reactionsEnabled:
        typeof parsed.reactionsEnabled === 'boolean' ? parsed.reactionsEnabled : true,
      preferredShareMethod: validShare,
      rememberShareMethod:
        typeof parsed.rememberShareMethod === 'boolean' ? parsed.rememberShareMethod : true,
      gameThemesEnabled:
        typeof parsed.gameThemesEnabled === 'boolean' ? parsed.gameThemesEnabled : true,
      colorMode: validColorMode,
    };
  } catch {
    return DEFAULT_PROFILE;
  }
}

export function saveProfile(profile: PlayerProfile): void {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore quota errors
  }
}

function getSlotRoles(gameTypeId: string, count: number, hostRole: string): string[] {
  const plugin = getGamePlugin(gameTypeId);
  const baseRoles = plugin?.roles ?? ['X', 'O', 'Green', 'Yellow'];
  const remaining = baseRoles.filter((r) => r !== hostRole);
  const roles = [hostRole, ...remaining];
  while (roles.length < count) {
    roles.push(`P${roles.length + 1}`);
  }
  return roles.slice(0, count);
}

function buildInitialRoster(
  gameTypeId: string,
  targetPlayers: number,
  hostRole: string,
  hostName?: string,
  hostAvatarId?: string,
  isHostSession = true
): RosterSlot[] {
  const roles = getSlotRoles(gameTypeId, targetPlayers, hostRole);
  const slots: RosterSlot[] = [];
  for (let i = 1; i <= targetPlayers; i++) {
    const appearance = SLOT_APPEARANCES[(i - 1) % SLOT_APPEARANCES.length];
    if (i === 1 && isHostSession) {
      slots.push({
        slot: 1,
        name: sanitizePlayerName(hostName || 'Host'),
        avatarId: hostAvatarId || 'fox',
        role: roles[0],
        colorName: appearance.colorName,
        status: 'host',
        isLocal: true,
      });
    } else {
      slots.push({
        slot: i,
        name: '',
        avatarId: LOCAL_AVATARS[(i - 1) % LOCAL_AVATARS.length],
        role: roles[i - 1],
        colorName: appearance.colorName,
        status: 'empty',
        isLocal: false,
      });
    }
  }
  return slots;
}

// Upgrade pre-lobby saved games smoothly
function migrateSession(raw: Partial<GameSession>): GameSession {
  const gameId = raw.gameId || generateInviteCode(4);
  const gameTypeId = raw.gameTypeId || 'tic-tac-toe';
  const localRole = raw.localRole || 'X';
  const remoteRole = raw.remoteRole || (localRole === 'X' ? 'O' : 'X');
  const targetPlayers = raw.targetPlayers ?? 2;
  const localSlot = raw.localSlot ?? (localRole === 'X' ? 1 : 2);

  const defaultRoster = buildInitialRoster(
    gameTypeId,
    targetPlayers,
    localSlot === 1 ? localRole : remoteRole,
    localSlot === 1 ? 'You' : raw.friendName || 'Host',
    raw.localAvatarId || 'fox',
    true
  );

  if (localSlot === 2 && defaultRoster[1]) {
    defaultRoster[1] = {
      ...defaultRoster[1],
      name: 'You',
      role: localRole,
      status: 'joined',
      isLocal: true,
    };
  } else if (defaultRoster[1] && (raw.moves?.length ?? 0) > 0) {
    defaultRoster[1] = {
      ...defaultRoster[1],
      name: raw.friendName || 'Friend',
      role: remoteRole,
      status: 'joined',
      isLocal: false,
    };
  }

  const moves: GameMoveRecord[] = (raw.moves ?? []).map((m, idx) => ({
    ...m,
    slot: typeof m.slot === 'number' ? m.slot : m.player === localRole ? localSlot : localSlot === 1 ? 2 : 1,
    turnIndex: typeof m.turnIndex === 'number' ? m.turnIndex : idx,
  }));

  const roster = Array.isArray(raw.roster) && raw.roster.length > 0 ? raw.roster : defaultRoster;
  const turnOrder =
    Array.isArray(raw.turnOrder) && raw.turnOrder.length > 0
      ? raw.turnOrder
      : roster.map((s) => s.slot);

  return {
    gameId,
    gameTypeId,
    roomType: raw.roomType ?? 'open',
    passcodeHash: raw.passcodeHash ?? null,
    roomKey: raw.roomKey ?? null,
    targetPlayers,
    isLocked: raw.isLocked ?? false,
    phase: raw.phase ?? (moves.length > 0 ? 'playing' : 'lobby'),
    isHost: raw.isHost ?? true,
    localSlot,
    localRole,
    localPlayerName: raw.localPlayerName ?? 'Player 1',
    localAvatarId: raw.localAvatarId ?? 'fox',
    requestedSlot: raw.requestedSlot ?? localSlot,
    remoteRole,
    friendName: raw.friendName ?? 'Friend',
    roster,
    pendingRequests: Array.isArray(raw.pendingRequests) ? raw.pendingRequests : [],
    turnOrder,
    createdAt: raw.createdAt ?? Date.now(),
    updatedAt: raw.updatedAt ?? Date.now(),
    localNextSeq: raw.localNextSeq ?? 1,
    remoteChannel: raw.remoteChannel ?? createInitialRemoteChannel(),
    remoteChannels: raw.remoteChannels ?? {},
    moves,
    chat: Array.isArray(raw.chat) ? raw.chat : [],
    outbox: Array.isArray(raw.outbox) ? raw.outbox : [],
    missingWarning: raw.missingWarning ?? null,
    houseRules: raw.houseRules,
    ludoSeed: raw.ludoSeed,
    ludoRules: raw.ludoRules,
    ludoSyncAnchor: raw.ludoSyncAnchor ?? null,
    boardOutOfSync: raw.boardOutOfSync ?? false,
    voucherConfig: raw.voucherConfig,
    roomPrizes: raw.roomPrizes,
    vouchers: Array.isArray(raw.vouchers) ? raw.vouchers : [],
    claimedBoardKeys: Array.isArray(raw.claimedBoardKeys) ? raw.claimedBoardKeys : [],
    seriesConfig: raw.seriesConfig,
    series: raw.series,
    rematchPending: raw.rematchPending ?? null,
    rematchDeclinedNotice: raw.rematchDeclinedNotice ?? null,
    lastReactionAtBySlot: raw.lastReactionAtBySlot ?? {},
  };
}

export function loadGames(): GameSession[] {
  try {
    const raw = localStorage.getItem(GAMES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as Partial<GameSession>[])
      .map(migrateSession)
      .sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

export function saveGames(games: GameSession[]): void {
  try {
    localStorage.setItem(GAMES_KEY, JSON.stringify(games));
  } catch {
    // Ignore quota errors
  }
}

export function loadGameHistory(): GameHistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    const parsed = raw ? (JSON.parse(raw) as GameHistoryEntry[]) : [];
    const list = Array.isArray(parsed) ? [...parsed] : [];
    return list.sort((a, b) => b.finishedAt - a.finishedAt);
  } catch {
    return [];
  }
}

export function saveGameHistory(entries: GameHistoryEntry[]): void {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(entries));
  } catch {
    // Ignore quota errors
  }
}

export function clearAllLocalData(): void {
  try {
    localStorage.removeItem(GAMES_KEY);
    localStorage.removeItem(PROFILE_KEY);
    localStorage.removeItem(HISTORY_KEY);
    clearVoucherStorage();
    clearDeveloperStorage();
  } catch {
    // Ignore
  }
}

export function createHostGameSession(params: {
  gameTypeId: string;
  targetPlayers: number;
  roomType: RoomType;
  passcodeHash: string | null;
  roomKey: string | null;
  hostRole: string;
  hostName: string;
  hostAvatarId: string;
  gameId?: string;
  friendName?: string;
  houseRules?: CarromHouseRules;
  ludoRules?: LudoHouseRules;
  voucherConfig?: Partial<RoomVoucherConfig>;
  seriesConfig?: SeriesConfig;
}): GameSession {
  const now = Date.now();
  const cleanId = params.gameId ? normalizeGameId(params.gameId) : generateInviteCode(4);
  const plugin = getGamePlugin(params.gameTypeId);
  const activeRules = getActiveRoomRules();
  const resolvedHouseRules =
    params.gameTypeId === 'carrom'
      ? params.houseRules ?? {
          ...activeRules.carrom,
          doubles: params.targetPlayers === 4,
        }
      : params.houseRules;
  const resolvedLudoRules =
    params.gameTypeId === 'ludo'
      ? params.ludoRules ?? { ...activeRules.ludo }
      : params.ludoRules;
  const requestedCount =
    params.gameTypeId === 'carrom' && resolvedHouseRules
      ? resolvedHouseRules.doubles
        ? 4
        : 2
      : params.targetPlayers;
  const clampedPlayers = Math.max(
    plugin?.minPlayers ?? 2,
    Math.min(plugin?.maxPlayers ?? 4, requestedCount)
  );
  const roster = buildInitialRoster(
    params.gameTypeId,
    clampedPlayers,
    params.hostRole,
    params.hostName,
    params.hostAvatarId,
    true
  );

  const profile = loadProfile();
  if (roster[0] && profile.photoDataUrl) {
    roster[0] = { ...roster[0], photoDataUrl: profile.photoDataUrl };
  }
  const initialPrizes = loadMyPrizes();
  const resolvedVoucherConfig: RoomVoucherConfig = {
    ...DEFAULT_ROOM_VOUCHER_CONFIG,
    paused: activeRules.voucher.paused,
    mode: activeRules.voucher.mode,
    expiryDays: activeRules.voucher.expiryDays,
    multiRule: activeRules.voucher.multiRule,
    ...(params.voucherConfig ?? {}),
    seed:
      params.voucherConfig?.seed && params.voucherConfig.seed > 0
        ? params.voucherConfig.seed >>> 0
        : generateRandomLudoSeed(),
  };

  return {
    gameId: cleanId || generateInviteCode(4),
    gameTypeId: params.gameTypeId,
    roomType: params.roomType,
    passcodeHash: params.passcodeHash,
    roomKey: params.roomKey,
    targetPlayers: clampedPlayers,
    isLocked: false,
    phase: 'lobby',
    isHost: true,
    localSlot: 1,
    localRole: params.hostRole,
    localPlayerName: sanitizePlayerName(params.hostName),
    localAvatarId: params.hostAvatarId,
    requestedSlot: 1,
    remoteRole: roster[1]?.role ?? 'O',
    friendName: params.friendName?.trim() || 'Friends',
    roster,
    pendingRequests: [],
    turnOrder: [1],
    createdAt: now,
    updatedAt: now,
    localNextSeq: 1,
    remoteChannel: createInitialRemoteChannel(),
    remoteChannels: {},
    moves: [],
    chat: [],
    outbox: [],
    missingWarning: null,
    houseRules: resolvedHouseRules,
    ludoRules: resolvedLudoRules,
    ludoSyncAnchor: null,
    boardOutOfSync: false,
    voucherConfig: resolvedVoucherConfig,
    roomPrizes: {
      1: {
        slot: 1,
        paused: resolvedVoucherConfig.paused || profile.vouchersPaused,
        prizes: initialPrizes,
        updatedAt: now,
      },
    },
    vouchers: [],
    claimedBoardKeys: [],
    seriesConfig: params.seriesConfig ?? activeRules.series,
    rematchPending: null,
    rematchDeclinedNotice: null,
    lastReactionAtBySlot: {},
  };
}

export function createJoinerGameSession(params: {
  gameId: string;
  gameTypeId: string;
  roomType: RoomType;
  passcodeHash: string | null;
  roomKey: string | null;
  requestedSlot: number;
  playerName: string;
  avatarId: string;
  preferredRole?: string;
  friendName?: string;
}): GameSession {
  const now = Date.now();
  const cleanId = normalizeGameId(params.gameId) || generateInviteCode(4);
  const cleanName = sanitizePlayerName(params.playerName);
  const plugin = getGamePlugin(params.gameTypeId);
  const maxPlayers = plugin?.maxPlayers ?? 2;
  const targetPlayers = Math.max(2, Math.min(4, Math.max(maxPlayers, params.requestedSlot)));

  const hostRole = params.preferredRole === 'X' ? 'O' : 'X';
  const roster = buildInitialRoster(
    params.gameTypeId,
    targetPlayers,
    hostRole,
    params.friendName?.trim() || 'Host',
    'fox',
    false
  );
  if (roster[0]) {
    roster[0] = {
      ...roster[0],
      name: params.friendName?.trim() || 'Host',
      status: 'host',
      isLocal: false,
    };
  }
  const slotIdx = Math.max(0, Math.min(roster.length - 1, params.requestedSlot - 1));
  if (roster[slotIdx]) {
    roster[slotIdx] = {
      ...roster[slotIdx],
      name: cleanName,
      avatarId: params.avatarId,
      role: params.preferredRole || roster[slotIdx].role,
      status: 'waiting',
      isLocal: true,
    };
  }

  const seq = 1;
  const rawJoin = serializeJoinPacket({
    gameId: cleanId,
    seq,
    slot: params.requestedSlot,
    name: cleanName,
    avatar: params.avatarId,
    passHash: params.roomType === 'private' ? params.passcodeHash ?? '' : 'open',
    roomKey: params.roomType === 'private' ? params.roomKey : null,
  });

  const outboxEntry: OutboxEntry = {
    id: `j-${seq}-${now}`,
    kind: 'J',
    gameId: cleanId,
    seq,
    payload: `${params.requestedSlot}:${cleanName}`,
    raw: rawJoin,
    status: 'queued',
    createdAt: now,
  };

  const profile = loadProfile();
  if (roster[slotIdx] && profile.photoDataUrl) {
    roster[slotIdx] = { ...roster[slotIdx], photoDataUrl: profile.photoDataUrl };
  }
  const initialPrizes = loadMyPrizes();

  return {
    gameId: cleanId,
    gameTypeId: params.gameTypeId,
    roomType: params.roomType,
    passcodeHash: params.passcodeHash,
    roomKey: params.roomKey,
    targetPlayers,
    isLocked: false,
    phase: 'lobby',
    isHost: false,
    localSlot: 0, // Assigned officially when R packet arrives
    localRole: params.preferredRole || roster[slotIdx]?.role || 'O',
    localPlayerName: cleanName,
    localAvatarId: params.avatarId,
    requestedSlot: params.requestedSlot,
    remoteRole: hostRole,
    friendName: params.friendName?.trim() || 'Host',
    roster,
    pendingRequests: [],
    turnOrder: [1, params.requestedSlot],
    createdAt: now,
    updatedAt: now,
    localNextSeq: 2,
    remoteChannel: createInitialRemoteChannel(),
    remoteChannels: {},
    moves: [],
    chat: [],
    outbox: [outboxEntry],
    missingWarning: null,
    roomPrizes: {
      [params.requestedSlot]: {
        slot: params.requestedSlot,
        paused: profile.vouchersPaused,
        prizes: initialPrizes,
        updatedAt: now,
      },
    },
    vouchers: [],
    claimedBoardKeys: [],
  };
}

// Backwards-compatible wrapper
export function createGameSession(params: {
  gameTypeId: string;
  localRole: 'X' | 'O';
  gameId?: string;
  friendName?: string;
}): GameSession {
  const profile = loadProfile();
  return createHostGameSession({
    gameTypeId: params.gameTypeId,
    targetPlayers: 2,
    roomType: 'open',
    passcodeHash: null,
    roomKey: null,
    hostRole: params.localRole,
    hostName: profile.name,
    hostAvatarId: profile.avatarId,
    gameId: params.gameId,
    friendName: params.friendName,
  });
}

function buildRosterPacketForSession(session: GameSession, seq: number): OutboxEntry {
  const joinedEntries: RosterEntryPayload[] = session.roster
    .filter((s) => s.status === 'host' || s.status === 'joined')
    .map((s) => ({
      slot: s.slot,
      name: s.name,
      avatar: s.avatarId,
      role: s.role,
    }));

  const raw = serializeRosterPacket({
    gameId: session.gameId,
    seq,
    entries: joinedEntries,
    roomKey: session.roomType === 'private' ? session.roomKey : null,
    senderSlot: session.localSlot || 1,
  });

  return {
    id: `r-${seq}-${Date.now()}`,
    kind: 'R',
    gameId: session.gameId,
    seq,
    payload: raw,
    raw,
    status: 'queued',
    createdAt: Date.now(),
  };
}

export function getJoinedRosterSlots(session: GameSession): RosterSlot[] {
  return session.roster.filter((s) => s.status === 'host' || s.status === 'joined');
}

export function hasRemoteRosterPlayers(session: GameSession): boolean {
  return session.roster.some(
    (s) => (s.status === 'host' || s.status === 'joined') && !s.isLocal
  );
}

export function isLocalRosterMember(session: GameSession): boolean {
  if (session.isHost) return true;
  if (session.localSlot > 0 && session.turnOrder.includes(session.localSlot)) return true;
  return session.roster.some(
    (s) => (s.status === 'host' || s.status === 'joined') && s.isLocal
  );
}

export function approveJoinRequest(
  session: GameSession,
  requestId: string
): { session: GameSession; error?: string } {
  if (!session.isHost) {
    return { session, error: 'Only the host can approve join requests.' };
  }
  if (session.phase !== 'lobby') {
    return { session, error: 'Game already started.' };
  }

  const req = session.pendingRequests.find((r) => r.id === requestId);
  if (!req) {
    return { session, error: 'Join request not found.' };
  }

  // Try requested slot first; if taken, assign the next free empty slot
  let targetIdx = session.roster.findIndex(
    (s) => s.slot === req.requestedSlot && (s.status === 'empty' || s.status === 'waiting')
  );
  if (targetIdx === -1) {
    targetIdx = session.roster.findIndex(
      (s) => s.status === 'empty' || s.status === 'waiting'
    );
  }
  if (targetIdx === -1) {
    return { session, error: 'Room is full. Remove a player or increase capacity.' };
  }

  const nextRoster = session.roster.map((slotItem, idx) =>
    idx === targetIdx
      ? {
          ...slotItem,
          name: req.name,
          avatarId: req.avatarId,
          status: 'joined' as const,
          isLocal: false,
        }
      : slotItem
  );

  const assignedSlotNum = nextRoster[targetIdx].slot;
  const joinChannelKey = `join:${req.name.toLowerCase()}:${req.avatarId}`;
  const nextRemoteChannels = { ...session.remoteChannels };
  if (nextRemoteChannels[joinChannelKey]) {
    nextRemoteChannels[`slot:${assignedSlotNum}`] = nextRemoteChannels[joinChannelKey];
  }

  const remainingRequests = session.pendingRequests.filter((r) => r.id !== requestId);
  const seq = session.localNextSeq;
  const tempSession: GameSession = {
    ...session,
    roster: nextRoster,
    pendingRequests: remainingRequests,
    remoteChannels: nextRemoteChannels,
    localNextSeq: seq + 1,
    friendName: nextRoster[1]?.name || session.friendName,
    updatedAt: Date.now(),
  };

  const rosterEntry = buildRosterPacketForSession(tempSession, seq);

  return {
    session: {
      ...tempSession,
      outbox: [...tempSession.outbox, rosterEntry],
    },
  };
}

export function rejectJoinRequest(session: GameSession, requestId: string): GameSession {
  const req = session.pendingRequests.find((r) => r.id === requestId);
  const nextRequests = session.pendingRequests.filter((r) => r.id !== requestId);

  // If that slot was showing waiting for this requester, restore it to empty
  const nextRoster = session.roster.map((s) => {
    if (s.status === 'waiting' && req && s.name === req.name) {
      return { ...s, name: '', status: 'empty' as const };
    }
    return s;
  });

  return {
    ...session,
    roster: nextRoster,
    pendingRequests: nextRequests,
    updatedAt: Date.now(),
  };
}

export function removeRosterPlayer(
  session: GameSession,
  slotNumber: number
): { session: GameSession; error?: string } {
  if (!session.isHost) {
    return { session, error: 'Only the host can remove players.' };
  }
  if (slotNumber === 1) {
    return { session, error: 'Host cannot be removed from Player 1.' };
  }
  if (session.phase !== 'lobby') {
    return { session, error: 'Cannot remove players after game starts.' };
  }

  const nextRoster = session.roster.map((s) =>
    s.slot === slotNumber
      ? { ...s, name: '', status: 'empty' as const, isLocal: false }
      : s
  );

  const hasRemote = nextRoster.some(
    (s) => (s.status === 'host' || s.status === 'joined') && !s.isLocal
  );

  let nextSeq = session.localNextSeq;
  const nextOutbox = [...session.outbox];
  const updated: GameSession = {
    ...session,
    roster: nextRoster,
    updatedAt: Date.now(),
  };

  if (hasRemote) {
    nextOutbox.push(buildRosterPacketForSession(updated, nextSeq));
    nextSeq += 1;
  }

  return {
    session: {
      ...updated,
      localNextSeq: nextSeq,
      outbox: nextOutbox,
    },
  };
}

export function toggleLockRoom(session: GameSession): GameSession {
  if (!session.isHost) return session;
  return {
    ...session,
    isLocked: !session.isLocked,
    updatedAt: Date.now(),
  };
}

export function addLocalPassAndPlayPlayer(
  session: GameSession,
  customName?: string
): { session: GameSession; error?: string } {
  if (!session.isHost) {
    return { session, error: 'Only the host can add local players.' };
  }
  if (session.phase !== 'lobby') {
    return { session, error: 'Game already started.' };
  }

  const freeIdx = session.roster.findIndex((s) => s.status === 'empty');
  if (freeIdx === -1) {
    return { session, error: 'All player slots are already filled.' };
  }

  const slotNum = session.roster[freeIdx].slot;
  const name = sanitizePlayerName(customName || `Player ${slotNum} (Local)`);

  const nextRoster = session.roster.map((s, idx) =>
    idx === freeIdx
      ? {
          ...s,
          name,
          avatarId: LOCAL_AVATARS[(slotNum - 1) % LOCAL_AVATARS.length],
          status: 'joined' as const,
          isLocal: true,
        }
      : s
  );

  const hasRemote = nextRoster.some(
    (s) => (s.status === 'host' || s.status === 'joined') && !s.isLocal
  );

  let nextSeq = session.localNextSeq;
  const nextOutbox = [...session.outbox];
  const updated: GameSession = {
    ...session,
    roster: nextRoster,
    friendName: nextRoster[1]?.name || session.friendName,
    updatedAt: Date.now(),
  };

  if (hasRemote) {
    nextOutbox.push(buildRosterPacketForSession(updated, nextSeq));
    nextSeq += 1;
  }

  return {
    session: {
      ...updated,
      localNextSeq: nextSeq,
      outbox: nextOutbox,
    },
  };
}

export function updateCarromHouseRules(
  session: GameSession,
  rules: CarromHouseRules
): GameSession {
  if (!session.isHost || session.phase !== 'lobby') return session;
  const nextCount = rules.doubles ? 4 : 2;
  const roles = getSlotRoles(session.gameTypeId, nextCount, session.roster[0]?.role ?? 'White');
  const nextRoster: RosterSlot[] = [];
  for (let i = 1; i <= nextCount; i++) {
    const existing = session.roster.find((s) => s.slot === i);
    const appearance = SLOT_APPEARANCES[(i - 1) % SLOT_APPEARANCES.length];
    if (existing) {
      nextRoster.push({ ...existing, role: roles[i - 1] ?? existing.role });
    } else {
      nextRoster.push({
        slot: i,
        name: '',
        avatarId: LOCAL_AVATARS[(i - 1) % LOCAL_AVATARS.length],
        role: roles[i - 1] ?? `P${i}`,
        colorName: appearance.colorName,
        status: 'empty',
        isLocal: false,
      });
    }
  }

  return {
    ...session,
    houseRules: { ...rules },
    targetPlayers: nextCount,
    roster: nextRoster,
    updatedAt: Date.now(),
  };
}

function generateRandomLudoSeed(): number {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return (arr[0] || 135792468) >>> 0;
  }
  return (Math.floor(Math.random() * 0xfffffffe) + 1) >>> 0;
}

export function getPluginConfigForSession(session: GameSession): unknown {
  if (session.gameTypeId === 'carrom') {
    return session.houseRules;
  }
  if (session.gameTypeId === 'ludo') {
    return {
      seed: session.ludoSeed,
      rules: session.ludoRules,
      activeSlots: session.turnOrder,
      syncAnchorCompact: session.ludoSyncAnchor?.compact,
    } satisfies LudoConfig;
  }
  return undefined;
}

export function replaySessionGameState<TState = unknown>(session: GameSession): TState | null {
  const plugin = getGamePlugin(session.gameTypeId);
  if (!plugin) return null;
  const startingRole = getStartingRoleForSession(session);
  const moves =
    session.gameTypeId === 'ludo' && session.ludoSyncAnchor
      ? session.moves.filter((m) => m.turnIndex >= session.ludoSyncAnchor!.afterMoveCount)
      : session.moves;
  return replayGameState(plugin, moves, startingRole, getPluginConfigForSession(session)) as TState;
}

export function startLobbyGame(
  session: GameSession
): { session: GameSession; error?: string } {
  if (!session.isHost) {
    return { session, error: 'Only the host can start the game.' };
  }
  const plugin = getGamePlugin(session.gameTypeId);
  const minPlayers = plugin?.minPlayers ?? 2;
  const joined = getJoinedRosterSlots(session);

  if (joined.length < minPlayers) {
    return {
      session,
      error: `Need at least ${minPlayers} joined players to start.`,
    };
  }

  if (session.gameTypeId === 'carrom' && session.houseRules?.doubles && joined.length !== 4) {
    return {
      session,
      error: 'Doubles mode requires all 4 players in the lobby.',
    };
  }

  const order = joined.map((s) => s.slot).sort((a, b) => a - b);
  let seq = session.localNextSeq;
  const nextOutbox = [...session.outbox];
  const hasRemote = joined.some((s) => !s.isLocal);

  if (hasRemote && session.gameTypeId === 'carrom') {
    const flags = encodeCarromRulesFlags(session.houseRules ?? DEFAULT_CARROM_RULES);
    const rawRules = serializeHouseRulesPacket({
      gameId: session.gameId,
      seq,
      flags,
      roomKey: session.roomType === 'private' ? session.roomKey : null,
      senderSlot: session.localSlot || 1,
    });
    nextOutbox.push({
      id: `h-${seq}-${Date.now()}`,
      kind: 'H',
      gameId: session.gameId,
      seq,
      payload: flags,
      raw: rawRules,
      status: 'queued',
      createdAt: Date.now(),
    });
    seq += 1;
  }

  const isLudo = session.gameTypeId === 'ludo';
  const ludoSeed = isLudo ? session.ludoSeed ?? generateRandomLudoSeed() : session.ludoSeed;
  const resolvedLudoRules = isLudo ? session.ludoRules ?? DEFAULT_LUDO_RULES : session.ludoRules;
  const ludoFlags = isLudo && resolvedLudoRules ? encodeLudoRulesFlags(resolvedLudoRules) : null;

  const resolvedVoucherConfig: RoomVoucherConfig = {
    ...DEFAULT_ROOM_VOUCHER_CONFIG,
    ...(session.voucherConfig ?? {}),
    seed: session.voucherConfig?.seed ?? ludoSeed ?? generateRandomLudoSeed(),
  };

  const resolvedSeriesConfig: SeriesConfig = session.seriesConfig ?? {
    kind: 'single',
    targetWins: 1,
  };
  const nextSeries: SeriesState =
    session.series ?? {
      seriesId: session.gameId,
      kind: resolvedSeriesConfig.kind,
      targetWins: Math.max(1, resolvedSeriesConfig.targetWins),
      bestOf: resolvedSeriesConfig.bestOf,
      gameNumber: 1,
      participants: joined
        .sort((a, b) => a.slot - b.slot)
        .map((s) => ({
          memberId: s.slot,
          name: s.name || `Player ${s.slot}`,
          avatarId: s.avatarId,
          wins: 0,
        })),
      currentSlotToMemberId: Object.fromEntries(joined.map((s) => [s.slot, s.slot])),
      recordedGameIds: [],
    };

  const seriesSpecPayload =
    nextSeries.targetWins > 1
      ? {
          seriesId: nextSeries.seriesId,
          kind: nextSeries.kind,
          targetWins: nextSeries.targetWins,
          bestOf: nextSeries.bestOf,
          gameNumber: nextSeries.gameNumber,
          winsBySlot: Object.fromEntries(
            order.map((slotNum) => {
              const mId = nextSeries.currentSlotToMemberId[slotNum] ?? slotNum;
              const p = nextSeries.participants.find((x) => x.memberId === mId);
              return [slotNum, p?.wins ?? 0];
            })
          ),
        }
      : null;

  const rawStart = serializeStartPacket({
    gameId: session.gameId,
    seq,
    order,
    seed: isLudo ? ludoSeed : null,
    rulesFlags: ludoFlags,
    seriesSpec: seriesSpecPayload,
    roomKey: session.roomType === 'private' ? session.roomKey : null,
    senderSlot: session.localSlot || 1,
  });

  if (hasRemote) {
    nextOutbox.push({
      id: `s-${seq}-${Date.now()}`,
      kind: 'S',
      gameId: session.gameId,
      seq,
      payload: order.join(','),
      raw: rawStart,
      status: 'queued',
      createdAt: Date.now(),
    });
    seq += 1;

    const alreadyQueuedP = nextOutbox.some((e) => e.kind === 'P');
    if (!alreadyQueuedP) {
      const hostPrizeSub = session.roomPrizes?.[1];
      const hostPrizes = hostPrizeSub?.prizes ?? loadMyPrizes();
      const compact = encodeCompactPrizeList({
        prizes: hostPrizes,
        playerPaused: resolvedVoucherConfig.paused || Boolean(hostPrizeSub?.paused),
        hostConfig: resolvedVoucherConfig,
      });
      const rawPrize = serializePrizeListPacket({
        gameId: session.gameId,
        seq,
        playerSlot: 1,
        compactPrizes: compact,
        roomKey: session.roomType === 'private' ? session.roomKey : null,
        senderSlot: 1,
      });
      nextOutbox.push({
        id: `p-${seq}-${Date.now()}`,
        kind: 'P',
        gameId: session.gameId,
        seq,
        payload: compact,
        raw: rawPrize,
        status: 'queued',
        createdAt: Date.now(),
      });
      seq += 1;
    }
  }

  return {
    session: {
      ...session,
      phase: 'playing',
      isLocked: true,
      turnOrder: order,
      localNextSeq: seq,
      outbox: nextOutbox,
      ludoSeed,
      ludoRules: resolvedLudoRules,
      voucherConfig: resolvedVoucherConfig,
      seriesConfig: resolvedSeriesConfig,
      series: nextSeries,
      updatedAt: Date.now(),
    },
  };
}

export function getStartingRoleForSession(session: GameSession): string | undefined {
  const firstSlotNum = session.turnOrder[0] ?? 1;
  const firstSlot = session.roster.find((s) => s.slot === firstSlotNum);
  return firstSlot?.role;
}

export function getCurrentTurnSlot(session: GameSession): number {
  const plugin = getGamePlugin(session.gameTypeId);
  if (plugin?.getCurrentTurnSlot) {
    const state = replaySessionGameState(session);
    if (state) {
      return plugin.getCurrentTurnSlot(state);
    }
  }
  const order = session.turnOrder.length > 0 ? session.turnOrder : [1, 2];
  return order[session.moves.length % order.length];
}

function didLocalWin(session: GameSession, winner?: string | null): boolean {
  if (!winner) return false;
  if (session.gameTypeId === 'carrom') {
    const myTeam = session.localSlot === 1 || session.localSlot === 3 ? 'A' : 'B';
    return winner === myTeam;
  }
  if (session.gameTypeId === 'ludo') {
    return winner === session.localRole || winner === String(session.localSlot);
  }
  return winner === session.localRole;
}

export function makeLocalMove(
  session: GameSession,
  moveData: string,
  options?: { playAllSides?: boolean }
): { session: GameSession; packetRaw?: string; error?: string; gameEndedWin?: boolean } {
  const plugin = getGamePlugin(session.gameTypeId);
  if (!plugin) {
    return { session, error: `Unknown game type "${session.gameTypeId}".` };
  }

  if (session.phase === 'lobby') {
    return { session, error: 'Start the game from the lobby first.' };
  }

  const state = replaySessionGameState(session);
  if (!state) {
    return { session, error: `Unable to build game state for "${session.gameTypeId}".` };
  }
  const isAnyPlayerAction = plugin.allowAnyPlayerAction?.(state, moveData) ?? false;

  const currentSlotNum = plugin.getCurrentTurnSlot
    ? plugin.getCurrentTurnSlot(state)
    : getCurrentTurnSlot(session);
  const currentSlot = session.roster.find((s) => s.slot === currentSlotNum);
  const actingSlotNum = isAnyPlayerAction
    ? session.localSlot > 0
      ? session.localSlot
      : currentSlotNum
    : currentSlotNum;
  const actingSlot = session.roster.find((s) => s.slot === actingSlotNum) ?? currentSlot;

  const canActLocally =
    isAnyPlayerAction ||
    !!options?.playAllSides ||
    (currentSlot &&
      (currentSlot.status === 'host' || currentSlot.status === 'joined') &&
      (currentSlot.isLocal || currentSlotNum === session.localSlot));

  if (!canActLocally) {
    return {
      session,
      error: `Waiting for Player ${currentSlotNum}${currentSlot?.name ? ` (${currentSlot.name})` : ''}.`,
    };
  }

  const check = plugin.validateMove(
    state,
    moveData,
    actingSlot?.role ?? session.localRole,
    actingSlotNum
  );
  if (!check.valid) {
    return { session, error: check.error ?? 'Invalid move.' };
  }

  const seq = session.localNextSeq;
  const now = Date.now();
  const hasRemote = hasRemoteRosterPlayers(session);

  const tentativeRecord: GameMoveRecord = {
    turnIndex: session.moves.length,
    seq,
    slot: actingSlotNum,
    player: actingSlot?.role ?? session.localRole,
    data: moveData,
    timestamp: now,
    source: 'local',
  };

  const nextMovesPre = [...session.moves, tentativeRecord];
  const nextState = replaySessionGameState({ ...session, moves: nextMovesPre })!;

  const finalMoveData =
    session.gameTypeId === 'ludo'
      ? `${moveData.split('|')[0].trim()}|${(nextState as LudoState).checksum}`
      : moveData;

  const moveRecord: GameMoveRecord = {
    ...tentativeRecord,
    data: finalMoveData,
  };
  const nextMoves = [...session.moves, moveRecord];

  const raw = serializeMovePacket(session.gameId, seq, finalMoveData, {
    roomKey: session.roomType === 'private' ? session.roomKey : null,
    senderSlot: actingSlotNum,
  });

  const nextOutbox = [...session.outbox];
  if (hasRemote) {
    nextOutbox.push({
      id: `m-${seq}-${now}`,
      kind: 'M',
      gameId: session.gameId,
      seq,
      payload: finalMoveData,
      raw,
      status: 'queued',
      createdAt: now,
    });
  }

  const overResult = plugin.isGameOver(nextState);

  const provisionalSession: GameSession = {
    ...session,
    phase: overResult.over ? 'finished' : 'playing',
    localNextSeq: hasRemote ? seq + 1 : seq,
    moves: nextMoves,
    outbox: nextOutbox,
    boardOutOfSync: false,
    updatedAt: now,
  };

  const finalSession = overResult.over
    ? applySeriesOutcomeIfFinished(provisionalSession, overResult)
    : provisionalSession;

  return {
    session: finalSession,
    packetRaw: raw,
    gameEndedWin: overResult.over && didLocalWin(session, overResult.winner),
  };
}

export function queueBoardSyncRequest(session: GameSession): { session: GameSession; packetRaw: string } {
  const seq = session.localNextSeq;
  const now = Date.now();
  const senderSlot = session.localSlot > 0 ? session.localSlot : session.requestedSlot || 1;
  const raw = serializeBoardSyncPacket({
    gameId: session.gameId,
    seq,
    positions: 'REQ',
    roomKey: session.roomType === 'private' ? session.roomKey : null,
    senderSlot,
  });

  return {
    session: {
      ...session,
      localNextSeq: seq + 1,
      outbox: [
        ...session.outbox,
        {
          id: `breq-${seq}-${now}`,
          kind: 'B',
          gameId: session.gameId,
          seq,
          payload: 'REQ',
          raw,
          status: 'queued',
          createdAt: now,
        },
      ],
      updatedAt: now,
    },
    packetRaw: raw,
  };
}

export function queueBoardSyncSnapshot(session: GameSession): { session: GameSession; packetRaw?: string } {
  const state = replaySessionGameState<LudoState>(session);
  if (!state || session.gameTypeId !== 'ludo') return { session };

  const compact = encodeLudoBoardCompact(state);
  const seq = session.localNextSeq;
  const now = Date.now();
  const senderSlot = session.localSlot > 0 ? session.localSlot : session.requestedSlot || 1;
  const raw = serializeBoardSyncPacket({
    gameId: session.gameId,
    seq,
    positions: compact,
    checksum: state.checksum,
    roomKey: session.roomType === 'private' ? session.roomKey : null,
    senderSlot,
  });

  return {
    session: {
      ...session,
      localNextSeq: seq + 1,
      outbox: [
        ...session.outbox,
        {
          id: `bsnap-${seq}-${now}`,
          kind: 'B',
          gameId: session.gameId,
          seq,
          payload: compact,
          raw,
          status: 'queued',
          createdAt: now,
        },
      ],
      updatedAt: now,
    },
    packetRaw: raw,
  };
}

export function queueLocalChat(
  session: GameSession,
  rawText: string
): { session: GameSession; packetRaw?: string; error?: string } {
  if (session.phase !== 'lobby' && !isLocalRosterMember(session)) {
    return { session, error: 'Chat is only available to players in the room roster.' };
  }

  const text = sanitizeChatText(rawText);
  if (!text) {
    return { session, error: 'Type a short message first.' };
  }

  const seq = session.localNextSeq;
  const now = Date.now();
  const senderSlot = session.localSlot > 0 ? session.localSlot : session.requestedSlot || 1;
  const raw = serializeChatPacket(session.gameId, seq, text, {
    roomKey: session.roomType === 'private' ? session.roomKey : null,
    senderSlot,
  });

  const chatMsg: ChatMessage = {
    id: `c-${seq}-${now}`,
    seq,
    sender: 'local',
    senderSlot,
    senderName: session.localPlayerName,
    text,
    timestamp: now,
    status: 'queued',
  };

  const outboxItem: OutboxEntry = {
    id: `out-c-${seq}-${now}`,
    kind: 'C',
    gameId: session.gameId,
    seq,
    payload: text,
    raw,
    status: 'queued',
    createdAt: now,
  };

  return {
    session: {
      ...session,
      localNextSeq: seq + 1,
      chat: [...session.chat, chatMsg],
      outbox: [...session.outbox, outboxItem],
      updatedAt: now,
    },
    packetRaw: raw,
  };
}

export function markOutboxEntriesSent(session: GameSession, entryIds: string[]): GameSession {
  if (entryIds.length === 0) return session;
  const idSet = new Set(entryIds);
  const sentSeqs = new Set<number>();
  const now = Date.now();

  const nextOutbox = session.outbox.map((entry) => {
    if (!idSet.has(entry.id)) return entry;
    if (entry.kind === 'C') {
      sentSeqs.add(entry.seq);
    }
    if (entry.status === 'delivered') return entry;
    return {
      ...entry,
      status: 'sent' as const,
      sentAt: now,
    };
  });

  const nextChat = session.chat.map((msg) => {
    if (msg.sender === 'local' && sentSeqs.has(msg.seq) && msg.status !== 'delivered') {
      return { ...msg, status: 'sent' as const };
    }
    return msg;
  });

  return {
    ...session,
    outbox: nextOutbox,
    chat: nextChat,
    updatedAt: now,
  };
}

export function markOutboxEntryFailed(session: GameSession, entryId: string): GameSession {
  const target = session.outbox.find((e) => e.id === entryId);
  if (!target || target.status === 'delivered') return session;
  const now = Date.now();

  const nextOutbox = session.outbox.map((entry) =>
    entry.id === entryId ? { ...entry, status: 'failed' as const } : entry
  );

  const nextChat = session.chat.map((msg) =>
    target.kind === 'C' && msg.sender === 'local' && msg.seq === target.seq && msg.status !== 'delivered'
      ? { ...msg, status: 'failed' as const }
      : msg
  );

  return {
    ...session,
    outbox: nextOutbox,
    chat: nextChat,
    updatedAt: now,
  };
}

export function requeueOutboxEntry(session: GameSession, entryId: string): GameSession {
  const target = session.outbox.find((e) => e.id === entryId);
  if (!target || target.status === 'delivered') return session;
  const now = Date.now();

  const nextOutbox = session.outbox.map((entry) =>
    entry.id === entryId ? { ...entry, status: 'queued' as const } : entry
  );

  const nextChat = session.chat.map((msg) =>
    target.kind === 'C' && msg.sender === 'local' && msg.seq === target.seq && msg.status !== 'delivered'
      ? { ...msg, status: 'queued' as const }
      : msg
  );

  return {
    ...session,
    outbox: nextOutbox,
    chat: nextChat,
    updatedAt: now,
  };
}

function getChannelKeyForPacket(session: GameSession, pkt: Packet): string {
  if (pkt.kind === 'J') {
    return `join:${pkt.name.toLowerCase()}:${pkt.avatar}`;
  }
  if (pkt.kind === 'R' || pkt.kind === 'S' || pkt.kind === 'H') {
    return `slot:${pkt.senderSlot ?? 1}`;
  }
  if (pkt.senderSlot) {
    return `slot:${pkt.senderSlot}`;
  }
  // Fallback for hand-typed 2-player packets without @slot
  const other = session.roster.find(
    (s) => (s.status === 'host' || s.status === 'joined') && !s.isLocal
  );
  return other ? `slot:${other.slot}` : 'default';
}

export function applyIncomingPacketInput(
  session: GameSession,
  rawInput: string
): {
  session: GameSession;
  appliedMoves: number;
  appliedChats: number;
  appliedAcks: number;
  appliedJoins: number;
  appliedRosters: number;
  appliedStarts: number;
  appliedRules: number;
  appliedSyncs: number;
  appliedPrizes: number;
  appliedVouchers: number;
  appliedReactions: number;
  appliedRematches: number;
  appliedQuick: number;
  reactionEvents: AppliedReactionEvent[];
  rematchCreatedSession?: GameSession;
  duplicatesIgnored: number;
  rejectedErrors: string[];
  parseErrors: string[];
  missingWarning: string | null;
  friendWon: boolean;
} {
  let nextGameTypeId = session.gameTypeId;
  let plugin = getGamePlugin(nextGameTypeId);
  const { packets, errors: parseErrors } = extractPacketsFromText(rawInput);

  const emptyReturn = (rejectedErrors: string[]) => ({
    session,
    appliedMoves: 0,
    appliedChats: 0,
    appliedAcks: 0,
    appliedJoins: 0,
    appliedRosters: 0,
    appliedStarts: 0,
    appliedRules: 0,
    appliedSyncs: 0,
    appliedPrizes: 0,
    appliedVouchers: 0,
    appliedReactions: 0,
    appliedRematches: 0,
    appliedQuick: 0,
    reactionEvents: [] as AppliedReactionEvent[],
    duplicatesIgnored: 0,
    rejectedErrors,
    parseErrors,
    missingWarning: session.missingWarning,
    friendWon: false,
  });

  if (packets.length === 0) {
    return emptyReturn([]);
  }

  const wrongGame = packets.find((p) => p.gameId !== session.gameId);
  if (wrongGame) {
    return emptyReturn([
      `Packet belongs to game "${wrongGame.gameId}", not "${session.gameId}".`,
    ]);
  }

  const ownRawSet = new Set(session.outbox.map((o) => o.raw));
  const selfPasted = packets.filter((p) => ownRawSet.has(p.raw));
  if (selfPasted.length === packets.length) {
    return emptyReturn([
      'That is your own outgoing packet. Paste the packet your friend sent you.',
    ]);
  }

  const friendPackets = packets.filter((p) => !ownRawSet.has(p.raw));
  const rejectedErrors: string[] = [];
  const validKeyPackets: Packet[] = [];
  const devUnlocked = isDevModeUnlocked();
  const activeRules = getActiveRoomRules(devUnlocked);

  for (const pkt of friendPackets) {
    if (session.roomType === 'private') {
      if (pkt.kind === 'J') {
        if (!session.passcodeHash || pkt.passHash !== session.passcodeHash) {
          rejectedErrors.push('Wrong passcode');
          continue;
        }
        if (session.roomKey && pkt.roomKey && pkt.roomKey !== session.roomKey) {
          rejectedErrors.push('Wrong passcode');
          continue;
        }
      } else {
        if (!session.roomKey || pkt.roomKey !== session.roomKey) {
          rejectedErrors.push('Ignored packet with wrong room key.');
          continue;
        }
      }
    }

    if (pkt.kind === 'H') {
      const decoded = decodeCarromRulesFlags(pkt.flags);
      const matchesLocked = decoded ? doesCarromRulesMatchConfig(decoded, RULES_CONFIG.carrom) : false;
      const matchesDev =
        devUnlocked && decoded ? doesCarromRulesMatchConfig(decoded, activeRules.carrom) : false;
      if (!decoded || (!matchesLocked && !matchesDev)) {
        rejectedErrors.push(RULE_MISMATCH_ERROR);
        continue;
      }
    }

    if (pkt.kind === 'S') {
      if (pkt.rulesFlags !== undefined) {
        const decodedLudo = decodeLudoRulesFlags(pkt.rulesFlags);
        const matchesLockedLudo = decodedLudo
          ? doesLudoRulesMatchConfig(decodedLudo, RULES_CONFIG.ludo)
          : false;
        const matchesDevLudo =
          devUnlocked && decodedLudo
            ? doesLudoRulesMatchConfig(decodedLudo, activeRules.ludo)
            : false;
        if (!decodedLudo || (!matchesLockedLudo && !matchesDevLudo)) {
          rejectedErrors.push(RULE_MISMATCH_ERROR);
          continue;
        }
      }
      const matchesLockedSeries = doesSeriesMatchConfig(pkt.seriesSpec, RULES_CONFIG.series);
      const matchesDevSeries =
        devUnlocked && doesSeriesMatchConfig(pkt.seriesSpec, activeRules.series);
      if (!matchesLockedSeries && !matchesDevSeries) {
        rejectedErrors.push(RULE_MISMATCH_ERROR);
        continue;
      }
    }

    validKeyPackets.push(pkt);
  }

  if (validKeyPackets.length === 0) {
    return emptyReturn(rejectedErrors);
  }

  // Group packets by sender channel so multi-player sequence numbers (1, 2, 3...) stay isolated per player
  const channelGroups = new Map<string, Packet[]>();
  for (const pkt of validKeyPackets) {
    const key = getChannelKeyForPacket(session, pkt);
    const list = channelGroups.get(key) ?? [];
    list.push(pkt);
    channelGroups.set(key, list);
  }

  const now = Date.now();
  let nextChannels = { ...session.remoteChannels };
  let nextRemoteChannel = session.remoteChannel;
  const ackSeqsReceived: number[] = [];
  const acksToSend: number[] = [];
  let duplicatesIgnored = 0;
  const warnings: string[] = [];
  const orderedToApply: Array<{ channelKey: string; pkt: Packet }> = [];

  for (const [key, groupPackets] of channelGroups.entries()) {
    const existingChannel =
      nextChannels[key] ??
      (Object.keys(nextChannels).length === 0 ? session.remoteChannel : createInitialRemoteChannel());

    const ingest = ingestIncomingPackets(existingChannel, groupPackets);
    nextChannels = {
      ...nextChannels,
      [key]: ingest.nextChannel,
    };
    if (key === 'slot:2' || key === 'default' || Object.keys(nextChannels).length === 1) {
      nextRemoteChannel = ingest.nextChannel;
    }

    ackSeqsReceived.push(...ingest.ackSeqsReceived);
    acksToSend.push(...ingest.acksToSend);
    duplicatesIgnored += ingest.duplicateSeqs.length;
    if (ingest.missingWarning) {
      warnings.push(ingest.missingWarning);
    }
    for (const pkt of ingest.orderedPackets) {
      orderedToApply.push({ channelKey: key, pkt });
    }
  }

  // Mark acknowledged outbox & chat items delivered
  const ackSet = new Set(ackSeqsReceived);
  let appliedAcks = 0;
  const updatedOutbox = session.outbox.map((entry) => {
    if (entry.kind !== 'A' && ackSet.has(entry.seq) && entry.status !== 'delivered') {
      appliedAcks += 1;
      return { ...entry, status: 'delivered' as const, deliveredAt: now };
    }
    return entry;
  });

  const updatedChat = session.chat.map((msg) => {
    if (msg.sender === 'local' && ackSet.has(msg.seq) && msg.status !== 'delivered') {
      return { ...msg, status: 'delivered' as const };
    }
    return msg;
  });

  let nextRoster = [...session.roster];
  let nextPending = [...session.pendingRequests];
  let nextPhase = session.phase;
  let nextIsLocked = session.isLocked;
  let nextTurnOrder = [...session.turnOrder];
  let nextLocalSlot = session.localSlot;
  let nextLocalRole = session.localRole;
  let nextFriendName = session.friendName;
  let nextTargetPlayers = session.targetPlayers;
  let nextMoves = [...session.moves];
  let nextHouseRules = session.houseRules;
  let nextLocalNextSeq = session.localNextSeq;
  let nextLudoSeed = session.ludoSeed;
  let nextLudoRules = session.ludoRules;
  let nextLudoSyncAnchor = session.ludoSyncAnchor ?? null;
  let nextBoardOutOfSync = session.boardOutOfSync ?? false;
  let nextVoucherConfig = session.voucherConfig;
  let nextRoomPrizes: Record<number, RoomPrizeSubmission> = { ...(session.roomPrizes ?? {}) };
  let nextVouchers: VoucherRecord[] = [...(session.vouchers ?? [])];
  let nextSeriesConfig = session.seriesConfig;
  let nextSeries = session.series;
  let nextRematchPending = session.rematchPending ?? null;
  let nextRematchDeclinedNotice = session.rematchDeclinedNotice ?? null;
  const nextLastReactionAtBySlot: Record<number, number> = {
    ...(session.lastReactionAtBySlot ?? {}),
  };
  let rematchCreatedSession: GameSession | undefined;
  let sentLocalPrizePacket = session.outbox.some((e) => e.kind === 'P');
  const nextChat = [...updatedChat];
  const queuedSyncResponses: OutboxEntry[] = [];

  let appliedMoves = 0;
  let appliedChats = 0;
  let appliedJoins = 0;
  let appliedRosters = 0;
  let appliedStarts = 0;
  let appliedRules = 0;
  let appliedSyncs = 0;
  let appliedPrizes = 0;
  let appliedVouchers = 0;
  let appliedReactions = 0;
  let appliedRematches = 0;
  let appliedQuick = 0;
  const reactionEvents: AppliedReactionEvent[] = [];
  let friendWon = false;

  const maybeQueueJoinerPrizes = () => {
    if (session.isHost || sentLocalPrizePacket || nextLocalSlot <= 0) return;
    const hasRemote = nextRoster.some(
      (s) => (s.status === 'host' || s.status === 'joined') && !s.isLocal
    );
    if (!hasRemote) return;
    const profile = loadProfile();
    const existingSub =
      nextRoomPrizes[nextLocalSlot] ?? nextRoomPrizes[session.requestedSlot];
    const prizes = existingSub?.prizes ?? loadMyPrizes();
    const paused = existingSub?.paused ?? profile.vouchersPaused;
    nextRoomPrizes = {
      ...nextRoomPrizes,
      [nextLocalSlot]: {
        slot: nextLocalSlot,
        paused,
        prizes,
        updatedAt: now,
      },
    };
    const compact = encodeCompactPrizeList({
      prizes,
      playerPaused: paused,
    });
    const seq = nextLocalNextSeq;
    nextLocalNextSeq += 1;
    const rawP = serializePrizeListPacket({
      gameId: session.gameId,
      seq,
      playerSlot: nextLocalSlot,
      compactPrizes: compact,
      roomKey: session.roomType === 'private' ? session.roomKey : null,
      senderSlot: nextLocalSlot,
    });
    queuedSyncResponses.push({
      id: `p-${seq}-${now}-${Math.random().toString(36).slice(2, 5)}`,
      kind: 'P',
      gameId: session.gameId,
      seq,
      payload: compact,
      raw: rawP,
      status: 'queued',
      createdAt: now,
    });
    sentLocalPrizePacket = true;
  };

  for (const { pkt } of orderedToApply) {
    if (pkt.kind === 'H') {
      const decoded = decodeCarromRulesFlags(pkt.flags);
      if (!decoded) {
        rejectedErrors.push(`Invalid house rules flags "${pkt.flags}".`);
        continue;
      }
      nextGameTypeId = 'carrom';
      plugin = getGamePlugin('carrom');
      nextHouseRules = decoded;
      const desiredPlayers = decoded.doubles ? 4 : 2;
      if (nextPhase === 'lobby') {
        nextTargetPlayers = Math.max(nextTargetPlayers, desiredPlayers);
      }
      appliedRules += 1;
      continue;
    }
    if (pkt.kind === 'J') {
      if (!session.isHost) {
        rejectedErrors.push('Only the host processes join requests.');
        continue;
      }
      if (nextPhase !== 'lobby') {
        rejectedErrors.push('Game already started.');
        continue;
      }
      if (nextIsLocked) {
        rejectedErrors.push('Room is locked.');
        continue;
      }

      const alreadyJoined = nextRoster.some(
        (s) =>
          (s.status === 'host' || s.status === 'joined') &&
          s.name.toLowerCase() === pkt.name.toLowerCase() &&
          s.avatarId === pkt.avatar
      );
      const alreadyPending = nextPending.some(
        (r) =>
          r.name.toLowerCase() === pkt.name.toLowerCase() && r.avatarId === pkt.avatar
      );
      if (alreadyJoined || alreadyPending) {
        duplicatesIgnored += 1;
        continue;
      }

      const reqId = `jr-${pkt.seq}-${now}-${Math.random().toString(36).slice(2, 6)}`;
      nextPending.push({
        id: reqId,
        seq: pkt.seq,
        requestedSlot: pkt.slot,
        name: pkt.name,
        avatarId: pkt.avatar,
        receivedAt: now,
      });

      // Reflect "Waiting for approval" visually on requested slot if free
      const slotIdx = nextRoster.findIndex((s) => s.slot === pkt.slot && s.status === 'empty');
      if (slotIdx !== -1) {
        nextRoster[slotIdx] = {
          ...nextRoster[slotIdx],
          name: pkt.name,
          avatarId: pkt.avatar,
          status: 'waiting',
        };
      }
      appliedJoins += 1;
      continue;
    }

    if (pkt.kind === 'R') {
      if (nextPhase !== 'lobby') {
        rejectedErrors.push('Game already started.');
        continue;
      }
      const maxSlotInRoster = pkt.entries.reduce((m, e) => Math.max(m, e.slot), nextTargetPlayers);
      nextTargetPlayers = Math.max(nextTargetPlayers, maxSlotInRoster);
      const roles = getSlotRoles(nextGameTypeId, nextTargetPlayers, nextRoster[0]?.role ?? 'X');

      const rebuiltRoster: RosterSlot[] = [];
      for (let i = 1; i <= nextTargetPlayers; i++) {
        const entry = pkt.entries.find((e) => e.slot === i);
        const appearance = SLOT_APPEARANCES[(i - 1) % SLOT_APPEARANCES.length];
        const prevSlot = nextRoster.find((s) => s.slot === i);
        if (entry) {
          const isMe =
            !session.isHost &&
            entry.name.toLowerCase() === session.localPlayerName.toLowerCase();
          if (isMe) {
            nextLocalSlot = i;
            nextLocalRole = entry.role || prevSlot?.role || roles[i - 1];
          }
          const preservedPhoto =
            prevSlot &&
            (!prevSlot.name || prevSlot.name.toLowerCase() === entry.name.toLowerCase())
              ? prevSlot.photoDataUrl
              : undefined;
          rebuiltRoster.push({
            slot: i,
            name: entry.name,
            avatarId: entry.avatar || prevSlot?.avatarId || LOCAL_AVATARS[(i - 1) % 4],
            photoDataUrl: preservedPhoto,
            role: entry.role || prevSlot?.role || roles[i - 1],
            colorName: appearance.colorName,
            status: i === 1 ? 'host' : 'joined',
            isLocal: session.isHost ? i === 1 || !!prevSlot?.isLocal : isMe,
          });
        } else {
          rebuiltRoster.push({
            slot: i,
            name: '',
            avatarId: LOCAL_AVATARS[(i - 1) % 4],
            role: prevSlot?.role || roles[i - 1],
            colorName: appearance.colorName,
            status: 'empty',
            isLocal: false,
          });
        }
      }
      nextRoster = rebuiltRoster;
      if (!session.isHost && nextRoster[0]?.name) {
        nextFriendName = nextRoster[0].name;
      }
      maybeQueueJoinerPrizes();
      appliedRosters += 1;
      continue;
    }

    if (pkt.kind === 'S') {
      nextPhase = 'playing';
      nextIsLocked = true;
      nextTurnOrder = [...pkt.order];
      if (pkt.seed !== undefined) {
        nextLudoSeed = pkt.seed;
        nextGameTypeId = 'ludo';
        plugin = getGamePlugin('ludo');
      }
      if (pkt.rulesFlags) {
        const decodedLudo = decodeLudoRulesFlags(pkt.rulesFlags);
        if (decodedLudo) {
          nextLudoRules = decodedLudo;
          nextGameTypeId = 'ludo';
          plugin = getGamePlugin('ludo');
        }
      }
      // Ensure roster covers all slots in turn order and matches Ludo colors when applicable
      for (const slotNum of pkt.order) {
        if (!nextRoster.some((s) => s.slot === slotNum)) {
          const appearance = SLOT_APPEARANCES[(slotNum - 1) % SLOT_APPEARANCES.length];
          nextRoster.push({
            slot: slotNum,
            name: `Player ${slotNum}`,
            avatarId: LOCAL_AVATARS[(slotNum - 1) % 4],
            role: plugin?.roles[slotNum - 1] ?? `P${slotNum}`,
            colorName: appearance.colorName,
            status: slotNum === 1 ? 'host' : 'joined',
            isLocal: slotNum === nextLocalSlot,
          });
        }
      }
      if (nextGameTypeId === 'ludo' && plugin) {
        nextRoster = nextRoster.map((slotItem) => ({
          ...slotItem,
          role: plugin?.roles[slotItem.slot - 1] ?? slotItem.role,
        }));
        if (nextLocalSlot > 0) {
          nextLocalRole = plugin.roles[nextLocalSlot - 1] ?? nextLocalRole;
        }
      }
      if (pkt.seriesSpec) {
        nextSeriesConfig = {
          kind: pkt.seriesSpec.kind,
          targetWins: pkt.seriesSpec.targetWins,
          bestOf: pkt.seriesSpec.bestOf,
        };
        const orderedParticipants = pkt.order
          .slice()
          .sort((a, b) => a - b)
          .map((slotNum) => {
            const r = nextRoster.find((x) => x.slot === slotNum);
            return {
              memberId: slotNum,
              name: r?.name || `Player ${slotNum}`,
              avatarId: r?.avatarId || LOCAL_AVATARS[(slotNum - 1) % 4],
              wins: pkt.seriesSpec?.winsBySlot?.[slotNum] ?? 0,
            };
          });
        nextSeries = {
          seriesId: pkt.seriesSpec.seriesId || session.gameId,
          kind: pkt.seriesSpec.kind,
          targetWins: pkt.seriesSpec.targetWins,
          bestOf: pkt.seriesSpec.bestOf,
          gameNumber: pkt.seriesSpec.gameNumber,
          participants: orderedParticipants,
          currentSlotToMemberId: Object.fromEntries(pkt.order.map((s) => [s, s])),
          recordedGameIds: [],
        };
      }
      maybeQueueJoinerPrizes();
      appliedStarts += 1;
      continue;
    }

    if (pkt.kind === 'B') {
      if (nextPhase === 'lobby') {
        rejectedErrors.push('Game has not started yet. Apply the start packet (S) first.');
        continue;
      }

      if (pkt.positions === 'REQ') {
        const currentState = replaySessionGameState<LudoState>({
          ...session,
          gameTypeId: nextGameTypeId,
          targetPlayers: nextTargetPlayers,
          turnOrder: nextTurnOrder,
          roster: nextRoster,
          moves: nextMoves,
          houseRules: nextHouseRules,
          ludoSeed: nextLudoSeed,
          ludoRules: nextLudoRules,
          ludoSyncAnchor: nextLudoSyncAnchor,
        });
        if (!currentState || nextGameTypeId !== 'ludo') {
          rejectedErrors.push('Board resync is only supported for active Ludo games.');
          continue;
        }
        const compact = encodeLudoBoardCompact(currentState);
        const seq = nextLocalNextSeq;
        nextLocalNextSeq += 1;
        const senderSlotForB = nextLocalSlot > 0 ? nextLocalSlot : session.requestedSlot || 1;
        const rawSync = serializeBoardSyncPacket({
          gameId: session.gameId,
          seq,
          positions: compact,
          checksum: currentState.checksum,
          roomKey: session.roomType === 'private' ? session.roomKey : null,
          senderSlot: senderSlotForB,
        });
        queuedSyncResponses.push({
          id: `bsnap-${seq}-${now}-${Math.random().toString(36).slice(2, 5)}`,
          kind: 'B',
          gameId: session.gameId,
          seq,
          payload: compact,
          raw: rawSync,
          status: 'queued',
          createdAt: now,
        });
        appliedSyncs += 1;
        continue;
      }

      const decoded = decodeLudoBoardCompact(
        pkt.positions,
        nextLudoSeed ?? 135792468,
        nextLudoRules ?? DEFAULT_LUDO_RULES
      );
      if (!decoded || (pkt.checksum && decoded.checksum !== pkt.checksum)) {
        rejectedErrors.push('Board resync rejected: invalid or mismatched board checksum.');
        continue;
      }

      nextLudoSyncAnchor = {
        afterMoveCount: nextMoves.length,
        compact: pkt.positions,
        checksum: decoded.checksum,
      };
      nextBoardOutOfSync = false;
      nextPhase = decoded.matchOver ? 'finished' : 'playing';
      appliedSyncs += 1;
      continue;
    }

    if (pkt.kind === 'P') {
      const decoded = decodeCompactPrizeList(pkt.compactPrizes);
      if (!decoded) {
        rejectedErrors.push(`Invalid prize list packet #${pkt.seq}.`);
        continue;
      }
      nextRoomPrizes = {
        ...nextRoomPrizes,
        [pkt.playerSlot]: {
          slot: pkt.playerSlot,
          paused: decoded.playerPaused,
          prizes: decoded.prizes,
          updatedAt: now,
        },
      };
      if (pkt.playerSlot === 1 && decoded.hostConfig) {
        nextVoucherConfig = decoded.hostConfig;
      }
      appliedPrizes += 1;
      continue;
    }

    if (pkt.kind === 'V') {
      const globalExisting = loadVouchers().find((v) => v.voucherId === pkt.voucherId);
      const sessionExisting = nextVouchers.find((v) => v.voucherId === pkt.voucherId);
      if (globalExisting || sessionExisting) {
        duplicatesIgnored += 1;
        if (globalExisting && !sessionExisting) {
          nextVouchers = [globalExisting, ...nextVouchers];
        }
        continue;
      }

      const expectedSig = computeVoucherSignatureSync({
        gameId: session.gameId,
        voucherId: pkt.voucherId,
        fromSlot: pkt.fromSlot,
        toSlot: pkt.toSlot,
        prizeTitle: pkt.prizeTitle,
        createdDate: pkt.createdDate,
        expiryDate: pkt.expiryDate,
        roomKey: session.roomType === 'private' ? session.roomKey : null,
      });
      const signatureValid = expectedSig === pkt.sig;

      const fromRosterSlot = nextRoster.find((s) => s.slot === pkt.fromSlot);
      const toRosterSlot = nextRoster.find((s) => s.slot === pkt.toSlot);
      const prizeMatch =
        nextRoomPrizes[pkt.fromSlot]?.prizes.find(
          (p) => p.title.toLowerCase() === pkt.prizeTitle.toLowerCase()
        ) ??
        SUGGESTED_PRIZES.find(
          (p) => p.title.toLowerCase() === pkt.prizeTitle.toLowerCase()
        );

      const mySlot = nextLocalSlot > 0 ? nextLocalSlot : session.requestedSlot;
      const isFromLocal = fromRosterSlot ? fromRosterSlot.isLocal : pkt.fromSlot === mySlot;
      const isToLocal = toRosterSlot ? toRosterSlot.isLocal : pkt.toSlot === mySlot;
      const direction: VoucherRecord['direction'] = isToLocal
        ? 'won'
        : isFromLocal
          ? 'owed'
          : 'observer';

      const voucherRecord: VoucherRecord = {
        voucherId: pkt.voucherId,
        gameId: session.gameId,
        gameTypeId: nextGameTypeId,
        gameName: plugin?.name ?? nextGameTypeId,
        boardKey: `v-${pkt.seq}`,
        fromSlot: pkt.fromSlot,
        fromName: fromRosterSlot?.name || `Player ${pkt.fromSlot}`,
        toSlot: pkt.toSlot,
        toName: toRosterSlot?.name || `Player ${pkt.toSlot}`,
        direction,
        prizeTitle: pkt.prizeTitle,
        prizeEmoji: prizeMatch?.emoji ?? '🎁',
        prizeNote: prizeMatch?.note,
        createdDate: pkt.createdDate,
        expiryDate: pkt.expiryDate,
        createdAt: now,
        sig: pkt.sig,
        signatureValid,
        status: signatureValid ? 'unused' : 'invalid',
      };

      upsertVoucherRecord(voucherRecord);
      nextVouchers = [voucherRecord, ...nextVouchers];
      if (!signatureValid) {
        rejectedErrors.push('Invalid voucher');
      } else {
        appliedVouchers += 1;
      }
      continue;
    }

    if (pkt.kind === 'X') {
      const targetVoucher =
        nextVouchers.find((v) => v.voucherId === pkt.voucherId) ??
        loadVouchers().find((v) => v.voucherId === pkt.voucherId);

      if (!targetVoucher) {
        rejectedErrors.push(`Voucher "${pkt.voucherId}" was not found on this device.`);
        continue;
      }

      const expectedRedeemSig = computeRedeemSignatureSync({
        gameId: session.gameId,
        voucherId: pkt.voucherId,
        roomKey: session.roomType === 'private' ? session.roomKey : null,
      });

      if (pkt.sig !== targetVoucher.sig && pkt.sig !== expectedRedeemSig) {
        rejectedErrors.push('Invalid voucher');
        continue;
      }

      const act = (pkt.action ?? 'redeem').trim();
      let updatedVoucher: VoucherRecord = { ...targetVoucher };

      if (act === 'redeem' || act === '') {
        updatedVoucher = {
          ...updatedVoucher,
          status: 'redeemed',
          redeemedAt: now,
          redeemActionPending: null,
        };
      } else if (act === 'ext_req') {
        updatedVoucher = {
          ...updatedVoucher,
          redeemActionPending: { kind: 'extend_req', requestedAt: now },
        };
      } else if (act === 'ext_ok') {
        const newExpiry = addDaysToIsoDate(updatedVoucher.expiryDate, 7);
        const newSig = computeVoucherSignatureSync({
          gameId: updatedVoucher.gameId,
          voucherId: updatedVoucher.voucherId,
          fromSlot: updatedVoucher.fromSlot,
          toSlot: updatedVoucher.toSlot,
          prizeTitle: updatedVoucher.prizeTitle,
          createdDate: updatedVoucher.createdDate,
          expiryDate: newExpiry,
          roomKey: session.roomType === 'private' ? session.roomKey : null,
        });
        updatedVoucher = {
          ...updatedVoucher,
          expiryDate: newExpiry,
          sig: newSig,
          signatureValid: true,
          status: 'unused',
          redeemActionPending: null,
        };
      } else if (act === 'gift') {
        updatedVoucher = {
          ...updatedVoucher,
          status: 'gifted_back',
          redeemedAt: now,
          redeemActionPending: null,
        };
      } else if (act.startsWith('swap_req:')) {
        const parts = act.slice('swap_req:'.length).split('~');
        try {
          const emoji = decodeURIComponent(parts[0] || '🎁') || '🎁';
          const title = sanitizePrizeField(decodeURIComponent(parts[1] || ''), 36) || updatedVoucher.prizeTitle;
          const note = parts[2] ? sanitizePrizeField(decodeURIComponent(parts[2]), 60) : undefined;
          updatedVoucher = {
            ...updatedVoucher,
            redeemActionPending: {
              kind: 'swap_req',
              requestedAt: now,
              proposedEmoji: emoji,
              proposedTitle: title,
              proposedNote: note || undefined,
            },
          };
        } catch {
          // Ignore malformed swap request payload
        }
      } else if (act.startsWith('swap_ok:')) {
        const parts = act.slice('swap_ok:'.length).split('~');
        try {
          const emoji = decodeURIComponent(parts[0] || '🎁') || '🎁';
          const title = sanitizePrizeField(decodeURIComponent(parts[1] || ''), 36) || updatedVoucher.prizeTitle;
          const note = parts[2] ? sanitizePrizeField(decodeURIComponent(parts[2]), 60) : undefined;
          const newSig = computeVoucherSignatureSync({
            gameId: updatedVoucher.gameId,
            voucherId: updatedVoucher.voucherId,
            fromSlot: updatedVoucher.fromSlot,
            toSlot: updatedVoucher.toSlot,
            prizeTitle: title,
            createdDate: updatedVoucher.createdDate,
            expiryDate: updatedVoucher.expiryDate,
            roomKey: session.roomType === 'private' ? session.roomKey : null,
          });
          updatedVoucher = {
            ...updatedVoucher,
            prizeEmoji: emoji,
            prizeTitle: title,
            prizeNote: note || undefined,
            sig: newSig,
            signatureValid: true,
            status: 'unused',
            redeemActionPending: null,
          };
        } catch {
          // Ignore malformed swap approval payload
        }
      }

      upsertVoucherRecord(updatedVoucher);
      nextVouchers = nextVouchers.some((v) => v.voucherId === updatedVoucher.voucherId)
        ? nextVouchers.map((v) => (v.voucherId === updatedVoucher.voucherId ? updatedVoucher : v))
        : [updatedVoucher, ...nextVouchers];
      appliedVouchers += 1;
      continue;
    }

    // M or C packets
    const inferredSlot =
      pkt.senderSlot ??
      nextRoster.find((s) => (s.status === 'host' || s.status === 'joined') && !s.isLocal)?.slot;

    // Enforce roster check once game has started
    if (nextPhase !== 'lobby') {
      if (!inferredSlot || !nextTurnOrder.includes(inferredSlot)) {
        rejectedErrors.push(
          `Packet #${pkt.seq} rejected: sender is not in the room roster.`
        );
        continue;
      }
    }

    if (pkt.kind === 'M') {
      if (!plugin) {
        rejectedErrors.push(`Missing game plugin for "${nextGameTypeId}".`);
        continue;
      }

      if (nextPhase === 'lobby') {
        // Auto-start 2-player direct move compatibility if someone plays without S in legacy open 2p
        if (session.targetPlayers === 2 && nextRoster.length === 2) {
          nextPhase = 'playing';
          nextTurnOrder = [1, 2];
          if (nextRoster[1] && nextRoster[1].status === 'empty') {
            nextRoster[1] = {
              ...nextRoster[1],
              name: nextFriendName || 'Friend',
              status: 'joined',
              isLocal: false,
            };
          }
        } else {
          rejectedErrors.push('Game has not started yet. Apply the start packet (S) first.');
          continue;
        }
      }

      const replayBaseSession: GameSession = {
        ...session,
        gameTypeId: nextGameTypeId,
        targetPlayers: nextTargetPlayers,
        turnOrder: nextTurnOrder,
        roster: nextRoster,
        moves: nextMoves,
        houseRules: nextHouseRules,
        ludoSeed: nextLudoSeed,
        ludoRules: nextLudoRules,
        ludoSyncAnchor: nextLudoSyncAnchor,
      };
      const currentState = replaySessionGameState(replayBaseSession);
      if (!currentState) {
        rejectedErrors.push(`Unable to replay state for "${nextGameTypeId}".`);
        continue;
      }
      const isAnyPlayerAction = plugin.allowAnyPlayerAction?.(currentState, pkt.data) ?? false;

      const expectedTurnSlot = plugin.getCurrentTurnSlot
        ? plugin.getCurrentTurnSlot(currentState)
        : nextTurnOrder[nextMoves.length % nextTurnOrder.length];

      if (!isAnyPlayerAction && inferredSlot !== expectedTurnSlot) {
        rejectedErrors.push(
          `Move #${pkt.seq} rejected: it is Player ${expectedTurnSlot}'s turn, not Player ${inferredSlot ?? '?'}'s.`
        );
        continue;
      }

      const resolvedSlot = inferredSlot ?? expectedTurnSlot;
      const senderSlotObj = nextRoster.find((s) => s.slot === resolvedSlot);
      const senderRole = senderSlotObj?.role ?? session.remoteRole;
      const check = plugin.validateMove(currentState, pkt.data, senderRole, resolvedSlot);
      if (!check.valid) {
        rejectedErrors.push(`Move #${pkt.seq} rejected: ${check.error ?? 'Invalid move.'}`);
        continue;
      }

      nextMoves = [
        ...nextMoves,
        {
          turnIndex: nextMoves.length,
          seq: pkt.seq,
          slot: resolvedSlot,
          player: senderRole,
          data: pkt.data,
          timestamp: now,
          source: 'remote',
        },
      ];
      appliedMoves += 1;

      const postState = replaySessionGameState({
        ...replayBaseSession,
        moves: nextMoves,
      });
      if (nextGameTypeId === 'ludo' && postState) {
        const remoteChk = pkt.data.split('|')[1]?.trim();
        if (remoteChk && remoteChk !== (postState as LudoState).checksum) {
          nextBoardOutOfSync = true;
        }
      }
      const over = postState ? plugin.isGameOver(postState) : { over: false };
      if (over.over) {
        nextPhase = 'finished';
        const settledSnapshot = applySeriesOutcomeIfFinished(
          {
            ...session,
            gameTypeId: nextGameTypeId,
            targetPlayers: nextTargetPlayers,
            phase: nextPhase,
            localSlot: nextLocalSlot,
            localRole: nextLocalRole,
            friendName: nextFriendName,
            roster: nextRoster,
            turnOrder: nextTurnOrder,
            moves: nextMoves,
            houseRules: nextHouseRules,
            ludoSeed: nextLudoSeed,
            ludoRules: nextLudoRules,
            ludoSyncAnchor: nextLudoSyncAnchor,
            seriesConfig: nextSeriesConfig,
            series: nextSeries,
          },
          over
        );
        nextSeries = settledSnapshot.series;
        if (
          over.winner &&
          !didLocalWin(
            {
              ...session,
              localSlot: nextLocalSlot,
              localRole: nextLocalRole,
            },
            over.winner
          )
        ) {
          friendWon = true;
        }
      }
    } else if (pkt.kind === 'E') {
      const reactionSlot = pkt.slot || inferredSlot || 2;
      const lastAt = nextLastReactionAtBySlot[reactionSlot] ?? 0;
      const senderSlotObj = nextRoster.find((s) => s.slot === reactionSlot);
      if (now - lastAt >= 2000) {
        nextLastReactionAtBySlot[reactionSlot] = now;
        reactionEvents.push({
          id: `rx-${pkt.seq}-${now}-${reactionEvents.length}`,
          slot: reactionSlot,
          senderName: senderSlotObj?.name || nextFriendName || `Player ${reactionSlot}`,
          emojiCode: pkt.emojiCode,
          emoji: pkt.emoji,
          timestamp: now,
        });
        appliedReactions += 1;
      } else {
        duplicatesIgnored += 1;
      }
    } else if (pkt.kind === 'Y') {
      const actorSlot = pkt.senderSlot ?? inferredSlot ?? 2;
      const actorObj = nextRoster.find((s) => s.slot === actorSlot);
      const actorName = actorObj?.name || nextFriendName || `Player ${actorSlot}`;

      if (pkt.action === 'propose') {
        const localOwnedSlots = nextRoster
          .filter((s) => s.isLocal && (s.status === 'host' || s.status === 'joined'))
          .map((s) => s.slot);
        nextRematchPending = {
          newGameId: pkt.newGameId,
          seed: pkt.seed ?? generateRandomLudoSeed(),
          proposedBySlot: actorSlot,
          proposedByName: actorName,
          acceptedSlots: Array.from(new Set([actorSlot])),
          createdAt: now,
        };
        nextRematchDeclinedNotice = null;
        appliedRematches += 1;
        // Never auto-start before local user chooses Accept or Decline
        void localOwnedSlots;
      } else if (pkt.action === 'decline') {
        nextRematchPending = null;
        nextRematchDeclinedNotice = `${actorName} said: Maybe later`;
        appliedRematches += 1;
      } else if (pkt.action === 'accept') {
        const basePending: RematchPendingState =
          nextRematchPending && nextRematchPending.newGameId === pkt.newGameId
            ? nextRematchPending
            : {
                newGameId: pkt.newGameId,
                seed: nextRematchPending?.seed ?? generateRandomLudoSeed(),
                proposedBySlot: nextLocalSlot > 0 ? nextLocalSlot : 1,
                proposedByName: session.localPlayerName,
                acceptedSlots:
                  nextLocalSlot > 0 ? [nextLocalSlot] : [],
                createdAt: now,
              };
        const nextAccepted = Array.from(new Set([...basePending.acceptedSlots, actorSlot]));
        nextRematchPending = {
          ...basePending,
          acceptedSlots: nextAccepted,
        };
        nextRematchDeclinedNotice = null;
        appliedRematches += 1;

        const requiredSlots = nextTurnOrder.length > 0 ? nextTurnOrder : [1, 2];
        const allAccepted = requiredSlots.every((slotNum) => {
          if (nextAccepted.includes(slotNum)) return true;
          const slotObj = nextRoster.find((r) => r.slot === slotNum);
          return Boolean(slotObj?.isLocal && nextAccepted.includes(nextLocalSlot));
        });
        if (allAccepted) {
          const baseForRematch: GameSession = {
            ...session,
            gameTypeId: nextGameTypeId,
            targetPlayers: nextTargetPlayers,
            isLocked: nextIsLocked,
            phase: nextPhase,
            localSlot: nextLocalSlot,
            localRole: nextLocalRole,
            friendName: nextFriendName,
            roster: nextRoster,
            pendingRequests: nextPending,
            turnOrder: nextTurnOrder,
            localNextSeq: nextLocalNextSeq,
            moves: nextMoves,
            houseRules: nextHouseRules,
            ludoSeed: nextLudoSeed,
            ludoRules: nextLudoRules,
            ludoSyncAnchor: nextLudoSyncAnchor,
            voucherConfig: nextVoucherConfig,
            roomPrizes: nextRoomPrizes,
            vouchers: nextVouchers,
            seriesConfig: nextSeriesConfig,
            series: nextSeries,
          };
          rematchCreatedSession = createRematchSession(
            baseForRematch,
            nextRematchPending.newGameId,
            nextRematchPending.seed
          );
          nextRematchPending = null;
        }
      }
    } else if (pkt.kind === 'Q') {
      const senderSlotObj = inferredSlot
        ? nextRoster.find((s) => s.slot === inferredSlot)
        : undefined;
      nextChat.push({
        id: `q-${pkt.seq}-${now}-${Math.random().toString(36).slice(2, 6)}`,
        seq: pkt.seq,
        sender: 'remote',
        senderSlot: inferredSlot,
        senderName: senderSlotObj?.name || nextFriendName,
        text: pkt.data.slice(0, 100),
        timestamp: now,
        status: 'delivered',
      });
      appliedQuick += 1;
    } else if (pkt.kind === 'C') {
      const senderSlotObj = inferredSlot
        ? nextRoster.find((s) => s.slot === inferredSlot)
        : undefined;
      nextChat.push({
        id: `rc-${pkt.seq}-${now}-${Math.random().toString(36).slice(2, 6)}`,
        seq: pkt.seq,
        sender: 'remote',
        senderSlot: inferredSlot,
        senderName: senderSlotObj?.name || nextFriendName,
        text: pkt.text,
        timestamp: now,
        status: 'delivered',
      });
      appliedChats += 1;
    }
  }

  // Queue acks and any automatic board-sync responses
  const finalOutbox = [...updatedOutbox, ...queuedSyncResponses];
  const mySlotForAck = nextLocalSlot > 0 ? nextLocalSlot : session.requestedSlot || 1;
  for (const seqToAck of acksToSend) {
    const rawAck = serializeAckPacket(session.gameId, seqToAck, {
      roomKey: session.roomType === 'private' ? session.roomKey : null,
      senderSlot: mySlotForAck,
    });
    const existingAckIndex = finalOutbox.findIndex(
      (e) => e.kind === 'A' && e.raw === rawAck
    );
    if (existingAckIndex === -1) {
      finalOutbox.push({
        id: `ack-${seqToAck}-${now}-${Math.random().toString(36).slice(2, 5)}`,
        kind: 'A',
        gameId: session.gameId,
        seq: seqToAck,
        payload: String(seqToAck),
        raw: rawAck,
        status: 'queued',
        createdAt: now,
      });
    }
  }

  const combinedMissingWarning = warnings[0] ?? null;

  return {
    session: {
      ...session,
      gameTypeId: nextGameTypeId,
      targetPlayers: nextTargetPlayers,
      isLocked: nextIsLocked,
      phase: nextPhase,
      localSlot: nextLocalSlot,
      localRole: nextLocalRole,
      friendName: nextFriendName,
      roster: nextRoster,
      pendingRequests: nextPending,
      turnOrder: nextTurnOrder,
      localNextSeq: nextLocalNextSeq,
      remoteChannel: nextRemoteChannel,
      remoteChannels: nextChannels,
      moves: nextMoves,
      chat: nextChat,
      outbox: finalOutbox,
      missingWarning: combinedMissingWarning,
      houseRules: nextHouseRules,
      ludoSeed: nextLudoSeed,
      ludoRules: nextLudoRules,
      ludoSyncAnchor: nextLudoSyncAnchor,
      boardOutOfSync: nextBoardOutOfSync,
      voucherConfig: nextVoucherConfig,
      roomPrizes: nextRoomPrizes,
      vouchers: nextVouchers,
      seriesConfig: nextSeriesConfig,
      series: nextSeries,
      rematchPending: nextRematchPending,
      rematchDeclinedNotice: nextRematchDeclinedNotice,
      lastReactionAtBySlot: nextLastReactionAtBySlot,
      updatedAt: now,
    },
    appliedMoves,
    appliedChats,
    appliedAcks,
    appliedJoins,
    appliedRosters,
    appliedStarts,
    appliedRules,
    appliedSyncs,
    appliedPrizes,
    appliedVouchers,
    appliedReactions,
    appliedRematches,
    appliedQuick,
    reactionEvents,
    rematchCreatedSession,
    duplicatesIgnored,
    rejectedErrors,
    parseErrors,
    missingWarning: combinedMissingWarning,
    friendWon,
  };
}

export function getPendingOutboxBundle(session: GameSession): {
  entries: OutboxEntry[];
  bundleText: string;
} {
  const waiting = session.outbox.filter(
    (e) => e.status === 'queued' || e.status === 'failed'
  );
  const sorted = sortOutboxForSending(waiting);
  return {
    entries: sorted,
    bundleText: sorted.map((e) => e.raw).join('\n'),
  };
}

export function computeScoreboard(games: GameSession[]) {
  let wins = 0;
  let losses = 0;
  let draws = 0;
  let active = 0;

  const recentFinished: Array<{
    gameId: string;
    gameName: string;
    friendName: string;
    friendAvatarId: string;
    friendPhotoDataUrl?: string;
    localRole: string;
    outcome: 'win' | 'loss' | 'draw';
    reason: string;
    movesCount: number;
    updatedAt: number;
  }> = [];

  for (const game of games) {
    const plugin = getGamePlugin(game.gameTypeId);
    if (!plugin) continue;
    const state = replaySessionGameState(game);
    if (!state) continue;
    const over = plugin.isGameOver(state);
    if (!over.over) {
      active += 1;
      continue;
    }

    const remotePlayer = game.roster.find(
      (s) => s.slot !== game.localSlot && (s.status === 'host' || s.status === 'joined')
    );
    const friendAvatarId = remotePlayer?.avatarId || 'owl';
    const friendPhotoDataUrl = remotePlayer?.photoDataUrl;

    if (over.winner === null || over.winner === undefined) {
      draws += 1;
      recentFinished.push({
        gameId: game.gameId,
        gameName: plugin.name,
        friendName: remotePlayer?.name || game.friendName,
        friendAvatarId,
        friendPhotoDataUrl,
        localRole: game.localRole,
        outcome: 'draw',
        reason: over.reason ?? 'Draw',
        movesCount: game.moves.length,
        updatedAt: game.updatedAt,
      });
    } else if (didLocalWin(game, over.winner)) {
      wins += 1;
      recentFinished.push({
        gameId: game.gameId,
        gameName: plugin.name,
        friendName: remotePlayer?.name || game.friendName,
        friendAvatarId,
        friendPhotoDataUrl,
        localRole: game.localRole,
        outcome: 'win',
        reason: over.reason ?? `${game.localRole} wins`,
        movesCount: game.moves.length,
        updatedAt: game.updatedAt,
      });
    } else {
      losses += 1;
      recentFinished.push({
        gameId: game.gameId,
        gameName: plugin.name,
        friendName: remotePlayer?.name || game.friendName,
        friendAvatarId,
        friendPhotoDataUrl,
        localRole: game.localRole,
        outcome: 'loss',
        reason: over.reason ?? `${over.winner} wins`,
        movesCount: game.moves.length,
        updatedAt: game.updatedAt,
      });
    }
  }

  const finished = wins + losses + draws;
  const winRate = finished > 0 ? Math.round((wins / finished) * 100) : 0;

  return {
    wins,
    losses,
    draws,
    active,
    finished,
    winRate,
    recentFinished: recentFinished.sort((a, b) => b.updatedAt - a.updatedAt),
  };
}

export function getAvailablePrizesForSlot(session: GameSession, slot: number): PrizeItem[] {
  if (session.voucherConfig?.paused) return [];
  const submission = session.roomPrizes?.[slot];
  if (submission?.paused) return [];
  if (submission && submission.prizes.length > 0) {
    return submission.prizes;
  }
  const slotObj = session.roster.find((s) => s.slot === slot);
  if (slotObj?.isLocal || slot === session.localSlot) {
    const profile = loadProfile();
    if (profile.vouchersPaused) return [];
    const localPrizes = loadMyPrizes();
    if (localPrizes.length > 0) return localPrizes;
  }
  return createDefaultPrizeList();
}

export function syncLocalPrizesToSession(
  session: GameSession,
  prizes?: PrizeItem[],
  paused?: boolean
): { session: GameSession; queuedPacket: boolean } {
  const now = Date.now();
  const profile = loadProfile();
  const resolvedPrizes = prizes ?? loadMyPrizes();
  const resolvedPaused = paused ?? profile.vouchersPaused;
  const mySlot = session.localSlot > 0 ? session.localSlot : session.requestedSlot || 1;

  const nextRoomPrizes: Record<number, RoomPrizeSubmission> = {
    ...(session.roomPrizes ?? {}),
    [mySlot]: {
      slot: mySlot,
      paused: resolvedPaused,
      prizes: resolvedPrizes,
      updatedAt: now,
    },
  };

  const hasRemote = hasRemoteRosterPlayers(session);
  const canSendNow = hasRemote && (session.isHost || session.localSlot > 0);
  if (!canSendNow) {
    return {
      session: {
        ...session,
        roomPrizes: nextRoomPrizes,
        updatedAt: now,
      },
      queuedPacket: false,
    };
  }

  const seq = session.localNextSeq;
  const compact = encodeCompactPrizeList({
    prizes: resolvedPrizes,
    playerPaused: resolvedPaused,
    hostConfig:
      session.isHost && mySlot === 1 && session.voucherConfig
        ? { ...session.voucherConfig, paused: session.voucherConfig.paused || resolvedPaused }
        : undefined,
  });
  const raw = serializePrizeListPacket({
    gameId: session.gameId,
    seq,
    playerSlot: mySlot,
    compactPrizes: compact,
    roomKey: session.roomType === 'private' ? session.roomKey : null,
    senderSlot: mySlot,
  });

  return {
    session: {
      ...session,
      localNextSeq: seq + 1,
      roomPrizes: nextRoomPrizes,
      outbox: [
        ...session.outbox,
        {
          id: `p-${seq}-${now}`,
          kind: 'P',
          gameId: session.gameId,
          seq,
          payload: compact,
          raw,
          status: 'queued',
          createdAt: now,
        },
      ],
      updatedAt: now,
    },
    queuedPacket: true,
  };
}

export async function issueWinnerVoucher(params: {
  session: GameSession;
  fromSlot: number;
  toSlot: number;
  prize: PrizeItem;
  boardKey: string;
}): Promise<{ session: GameSession; voucher: VoucherRecord; packetRaw?: string }> {
  const { session, fromSlot, toSlot, prize, boardKey } = params;
  const now = Date.now();
  const createdDate = formatIsoDate(now);
  const expiryDays = session.voucherConfig?.expiryDays ?? DEFAULT_VOUCHER_EXPIRY_DAYS;
  const expiryDate = addDaysToIsoDate(createdDate, expiryDays);
  const cleanBoardSlug = boardKey.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 10) || 'match';
  const voucherId = `${session.gameId}-${fromSlot}t${toSlot}-${cleanBoardSlug}`;
  const cleanTitle = sanitizePrizeField(prize.title, 36) || 'Friendly Treat';
  const cleanEmoji = sanitizePrizeField(prize.emoji || '🎁', 8) || '🎁';
  const cleanNote = prize.note ? sanitizePrizeField(prize.note, 60) : undefined;

  const sig = await computeVoucherSignature({
    gameId: session.gameId,
    voucherId,
    fromSlot,
    toSlot,
    prizeTitle: cleanTitle,
    createdDate,
    expiryDate,
    roomKey: session.roomType === 'private' ? session.roomKey : null,
  });

  const fromRoster = session.roster.find((s) => s.slot === fromSlot);
  const toRoster = session.roster.find((s) => s.slot === toSlot);
  const plugin = getGamePlugin(session.gameTypeId);

  const isToLocal = toRoster ? toRoster.isLocal : toSlot === session.localSlot;
  const isFromLocal = fromRoster ? fromRoster.isLocal : fromSlot === session.localSlot;
  const direction: VoucherRecord['direction'] =
    isToLocal && isFromLocal
      ? 'won'
      : isToLocal
        ? 'won'
        : isFromLocal
          ? 'owed'
          : 'observer';

  const voucher: VoucherRecord = {
    voucherId,
    gameId: session.gameId,
    gameTypeId: session.gameTypeId,
    gameName: plugin?.name ?? session.gameTypeId,
    boardKey,
    fromSlot,
    fromName: fromRoster?.name || `Player ${fromSlot}`,
    toSlot,
    toName: toRoster?.name || `Player ${toSlot}`,
    direction,
    prizeTitle: cleanTitle,
    prizeEmoji: cleanEmoji,
    prizeNote: cleanNote,
    createdDate,
    expiryDate,
    createdAt: now,
    sig,
    signatureValid: true,
    status: 'unused',
  };

  upsertVoucherRecord(voucher);

  const claimKey = `${boardKey}:${fromSlot}->${toSlot}`;
  const nextClaimedKeys = Array.from(new Set([...(session.claimedBoardKeys ?? []), claimKey]));
  const existingSessionVouchers = session.vouchers ?? [];
  const nextSessionVouchers = existingSessionVouchers.some((v) => v.voucherId === voucherId)
    ? existingSessionVouchers.map((v) => (v.voucherId === voucherId ? voucher : v))
    : [voucher, ...existingSessionVouchers];

  const hasRemote = hasRemoteRosterPlayers(session);
  if (!hasRemote) {
    return {
      session: {
        ...session,
        vouchers: nextSessionVouchers,
        claimedBoardKeys: nextClaimedKeys,
        updatedAt: now,
      },
      voucher,
    };
  }

  const seq = session.localNextSeq;
  const senderSlot = session.localSlot > 0 ? session.localSlot : toSlot;
  const raw = serializeVoucherPacket({
    gameId: session.gameId,
    seq,
    voucherId,
    fromSlot,
    toSlot,
    prizeTitle: cleanTitle,
    createdDate,
    expiryDate,
    sig,
    roomKey: session.roomType === 'private' ? session.roomKey : null,
    senderSlot,
  });

  return {
    session: {
      ...session,
      localNextSeq: seq + 1,
      vouchers: nextSessionVouchers,
      claimedBoardKeys: nextClaimedKeys,
      outbox: [
        ...session.outbox,
        {
          id: `v-${seq}-${now}`,
          kind: 'V',
          gameId: session.gameId,
          seq,
          payload: `${voucherId}:${cleanTitle}`,
          raw,
          status: 'queued',
          createdAt: now,
        },
      ],
      updatedAt: now,
    },
    voucher,
    packetRaw: raw,
  };
}

export type VoucherUserAction =
  | 'redeem'
  | 'ext_req'
  | 'ext_ok'
  | 'gift'
  | 'swap_req'
  | 'swap_ok';

export async function performVoucherAction(params: {
  voucher: VoucherRecord;
  action: VoucherUserAction;
  proposedPrize?: Pick<PrizeItem, 'emoji' | 'title' | 'note'>;
  sessions: GameSession[];
}): Promise<{
  voucher: VoucherRecord;
  updatedSession?: GameSession;
  packetRaw?: string;
}> {
  const { voucher, action, proposedPrize, sessions } = params;
  const now = Date.now();
  const matchingSession = sessions.find((s) => s.gameId === voucher.gameId);
  const roomKey = matchingSession?.roomType === 'private' ? matchingSession.roomKey : null;

  let updatedVoucher: VoucherRecord = { ...voucher };
  let actionCode: string = action;

  if (action === 'redeem') {
    updatedVoucher = {
      ...updatedVoucher,
      status: 'redeemed',
      redeemedAt: now,
      redeemActionPending: null,
    };
  } else if (action === 'ext_req') {
    updatedVoucher = {
      ...updatedVoucher,
      redeemActionPending: { kind: 'extend_req', requestedAt: now },
    };
  } else if (action === 'ext_ok') {
    const newExpiry = addDaysToIsoDate(voucher.expiryDate, 7);
    const newSig = await computeVoucherSignature({
      gameId: voucher.gameId,
      voucherId: voucher.voucherId,
      fromSlot: voucher.fromSlot,
      toSlot: voucher.toSlot,
      prizeTitle: voucher.prizeTitle,
      createdDate: voucher.createdDate,
      expiryDate: newExpiry,
      roomKey,
    });
    updatedVoucher = {
      ...updatedVoucher,
      expiryDate: newExpiry,
      sig: newSig,
      signatureValid: true,
      status: 'unused',
      redeemActionPending: null,
    };
  } else if (action === 'gift') {
    updatedVoucher = {
      ...updatedVoucher,
      status: 'gifted_back',
      redeemedAt: now,
      redeemActionPending: null,
    };
  } else if (action === 'swap_req' && proposedPrize) {
    const cleanEmoji = sanitizePrizeField(proposedPrize.emoji || '🎁', 8) || '🎁';
    const cleanTitle = sanitizePrizeField(proposedPrize.title, 36) || voucher.prizeTitle;
    const cleanNote = proposedPrize.note ? sanitizePrizeField(proposedPrize.note, 60) : '';
    actionCode = `swap_req:${encodeURIComponent(cleanEmoji)}~${encodeURIComponent(cleanTitle)}~${encodeURIComponent(cleanNote)}`;
    updatedVoucher = {
      ...updatedVoucher,
      redeemActionPending: {
        kind: 'swap_req',
        requestedAt: now,
        proposedEmoji: cleanEmoji,
        proposedTitle: cleanTitle,
        proposedNote: cleanNote || undefined,
      },
    };
  } else if (action === 'swap_ok') {
    const pending = voucher.redeemActionPending;
    const cleanEmoji = sanitizePrizeField(
      proposedPrize?.emoji ?? pending?.proposedEmoji ?? voucher.prizeEmoji,
      8
    ) || '🎁';
    const cleanTitle = sanitizePrizeField(
      proposedPrize?.title ?? pending?.proposedTitle ?? voucher.prizeTitle,
      36
    ) || voucher.prizeTitle;
    const cleanNote = sanitizePrizeField(
      proposedPrize?.note ?? pending?.proposedNote ?? voucher.prizeNote ?? '',
      60
    );
    actionCode = `swap_ok:${encodeURIComponent(cleanEmoji)}~${encodeURIComponent(cleanTitle)}~${encodeURIComponent(cleanNote)}`;
    const newSig = await computeVoucherSignature({
      gameId: voucher.gameId,
      voucherId: voucher.voucherId,
      fromSlot: voucher.fromSlot,
      toSlot: voucher.toSlot,
      prizeTitle: cleanTitle,
      createdDate: voucher.createdDate,
      expiryDate: voucher.expiryDate,
      roomKey,
    });
    updatedVoucher = {
      ...updatedVoucher,
      prizeEmoji: cleanEmoji,
      prizeTitle: cleanTitle,
      prizeNote: cleanNote || undefined,
      sig: newSig,
      signatureValid: true,
      status: 'unused',
      redeemActionPending: null,
    };
  }

  upsertVoucherRecord(updatedVoucher);

  if (!matchingSession) {
    return { voucher: updatedVoucher };
  }

  const nextSessionVouchers = (matchingSession.vouchers ?? []).some(
    (v) => v.voucherId === updatedVoucher.voucherId
  )
    ? (matchingSession.vouchers ?? []).map((v) =>
        v.voucherId === updatedVoucher.voucherId ? updatedVoucher : v
      )
    : [updatedVoucher, ...(matchingSession.vouchers ?? [])];

  const hasRemote = hasRemoteRosterPlayers(matchingSession);
  if (!hasRemote) {
    return {
      voucher: updatedVoucher,
      updatedSession: {
        ...matchingSession,
        vouchers: nextSessionVouchers,
        updatedAt: now,
      },
    };
  }

  const redeemSig = await computeRedeemSignature({
    gameId: voucher.gameId,
    voucherId: voucher.voucherId,
    roomKey,
  });
  const seq = matchingSession.localNextSeq;
  const senderSlot =
    matchingSession.localSlot > 0 ? matchingSession.localSlot : matchingSession.requestedSlot || 1;
  const raw = serializeRedeemPacket({
    gameId: voucher.gameId,
    seq,
    voucherId: voucher.voucherId,
    sig: redeemSig,
    action: actionCode,
    roomKey,
    senderSlot,
  });

  return {
    voucher: updatedVoucher,
    packetRaw: raw,
    updatedSession: {
      ...matchingSession,
      localNextSeq: seq + 1,
      vouchers: nextSessionVouchers,
      outbox: [
        ...matchingSession.outbox,
        {
          id: `x-${seq}-${now}`,
          kind: 'X',
          gameId: voucher.gameId,
          seq,
          payload: `${voucher.voucherId}:${actionCode}`,
          raw,
          status: 'queued',
          createdAt: now,
        },
      ],
      updatedAt: now,
    },
  };
}

export async function redeemVoucherByCodeOrQr(params: {
  rawInput: string;
  sessions: GameSession[];
}): Promise<{
  ok: boolean;
  error?: string;
  voucher?: VoucherRecord;
  updatedSession?: GameSession;
  packetRaw?: string;
}> {
  const trimmed = params.rawInput.trim();
  if (!trimmed) {
    return { ok: false, error: 'Paste a voucher code or scan the ticket QR code first.' };
  }

  let voucherId = '';
  let providedSig: string | null = null;

  if (trimmed.startsWith('USE|')) {
    const parts = trimmed.split('|');
    if (parts.length < 4) {
      return { ok: false, error: 'Unrecognized voucher QR code format.' };
    }
    voucherId = parts[2]?.trim() ?? '';
    providedSig = parts[3]?.trim() ?? null;
  } else if (trimmed.startsWith('V|') || trimmed.startsWith('X|')) {
    const parsed = parsePacket(trimmed);
    const pkt = parsed.packet;
    if (!pkt || (pkt.kind !== 'V' && pkt.kind !== 'X')) {
      return { ok: false, error: 'Invalid voucher' };
    }
    voucherId = pkt.voucherId;
    providedSig = pkt.sig;
  } else {
    voucherId = trimmed;
  }

  const allVouchers = loadVouchers();
  const target = allVouchers.find(
    (v) => v.voucherId.toLowerCase() === voucherId.toLowerCase()
  );
  if (!target) {
    return { ok: false, error: `No matching voucher "${voucherId}" found in your wallet.` };
  }

  if (!target.signatureValid || target.status === 'invalid') {
    return { ok: false, error: 'Invalid voucher' };
  }

  if (providedSig && providedSig !== target.sig) {
    const matchingSession = params.sessions.find((s) => s.gameId === target.gameId);
    const roomKey = matchingSession?.roomType === 'private' ? matchingSession.roomKey : null;
    const expectedRedeemSig = await computeRedeemSignature({
      gameId: target.gameId,
      voucherId: target.voucherId,
      roomKey,
    });
    if (providedSig !== expectedRedeemSig) {
      return { ok: false, error: 'Invalid voucher' };
    }
  }

  const result = await performVoucherAction({
    voucher: target,
    action: 'redeem',
    sessions: params.sessions,
  });
  return {
    ok: true,
    voucher: result.voucher,
    updatedSession: result.updatedSession,
    packetRaw: result.packetRaw,
  };
}

export function formatSeriesScoreSummary(series?: SeriesState | null): string | undefined {
  if (!series || series.targetWins <= 1 || series.participants.length === 0) {
    return undefined;
  }
  if (series.participants.length === 2) {
    const [p1, p2] = series.participants;
    return `${p1.name} ${p1.wins} : ${p2.wins} ${p2.name}`;
  }
  return series.participants.map((p) => `${p.name} ${p.wins}`).join(' · ');
}

export function getSeriesFormatLabel(series?: SeriesConfig | SeriesState | null): string {
  if (!series || series.targetWins <= 1) return 'Single game';
  if (series.kind === 'bo3') return 'Best of 3';
  if (series.kind === 'bo5') return 'Best of 5';
  return `First to ${series.targetWins}`;
}

function resolveWinningSlotsForOutcome(
  session: GameSession,
  winner: string | null | undefined
): number[] {
  if (!winner) return [];
  const active =
    session.turnOrder.length > 0
      ? session.turnOrder
      : getJoinedRosterSlots(session).map((s) => s.slot);

  if (session.gameTypeId === 'carrom') {
    return active.filter((slot) => (slot === 1 || slot === 3 ? 'A' : 'B') === winner);
  }
  if (session.gameTypeId === 'ludo') {
    const matched = session.roster
      .filter((s) => active.includes(s.slot) && (s.role === winner || String(s.slot) === winner))
      .map((s) => s.slot);
    if (matched.length > 0) return matched;
    const numericSlot = Number(winner);
    return Number.isInteger(numericSlot) && active.includes(numericSlot) ? [numericSlot] : [];
  }
  return session.roster
    .filter((s) => active.includes(s.slot) && (s.role === winner || String(s.slot) === winner))
    .map((s) => s.slot);
}

export function buildHistoryEntryForSession(
  session: GameSession,
  over: { over: boolean; winner?: string | null; reason?: string }
): GameHistoryEntry | null {
  if (!over.over) return null;
  const plugin = getGamePlugin(session.gameTypeId);
  if (!plugin) return null;

  const activeSlots =
    session.turnOrder.length > 0
      ? session.turnOrder
      : getJoinedRosterSlots(session).map((s) => s.slot);
  const players = session.roster
    .filter((s) => activeSlots.includes(s.slot) || s.status === 'host' || s.status === 'joined')
    .sort((a, b) => a.slot - b.slot)
    .map((s) => ({
      slot: s.slot,
      name: s.name || `Player ${s.slot}`,
      role: s.role,
      avatarId: s.avatarId,
      photoDataUrl: s.photoDataUrl,
      isLocal: s.isLocal,
    }));

  const winningSlots = resolveWinningSlotsForOutcome(session, over.winner);
  let winnerName = 'Draw';
  if (over.winner) {
    if (winningSlots.length > 0) {
      winnerName = winningSlots
        .map((sl) => players.find((p) => p.slot === sl)?.name || `Player ${sl}`)
        .join(' & ');
    } else {
      winnerName = over.winner;
    }
  }

  const winnerOutcome: 'win' | 'loss' | 'draw' = !over.winner
    ? 'draw'
    : didLocalWin(session, over.winner)
      ? 'win'
      : 'loss';

  const finishedAt = session.updatedAt || Date.now();
  const seriesScoreText = formatSeriesScoreSummary(session.series);
  const seriesSummary =
    seriesScoreText && session.series
      ? `${seriesScoreText} (${getSeriesFormatLabel(session.series)})`
      : undefined;

  return {
    id: session.gameId,
    gameId: session.gameId,
    gameTypeId: session.gameTypeId,
    gameName: plugin.name,
    finishedAt,
    finishedDateLabel: formatIsoDate(finishedAt),
    players,
    winnerName,
    winnerOutcome,
    reason: over.reason ?? (over.winner ? `${winnerName} wins` : 'Draw'),
    movesCount: session.moves.length,
    seriesSummary,
  };
}

export function upsertHistoryEntry(entry: GameHistoryEntry): GameHistoryEntry[] {
  const existing = loadGameHistory();
  const next = [entry, ...existing.filter((e) => e.gameId !== entry.gameId)].sort(
    (a, b) => b.finishedAt - a.finishedAt
  );
  saveGameHistory(next);
  return next;
}

export function syncAllFinishedSessionsToHistory(games: GameSession[]): GameHistoryEntry[] {
  const existing = loadGameHistory();
  const byId = new Map(existing.map((e) => [e.gameId, e]));
  let changed = false;

  for (const g of games) {
    if (g.phase === 'lobby') continue;
    const plugin = getGamePlugin(g.gameTypeId);
    if (!plugin) continue;
    const state = replaySessionGameState(g);
    if (!state) continue;
    const over = plugin.isGameOver(state);
    if (!over.over) continue;

    const settled = applySeriesOutcomeIfFinished(g, over, false);
    const entry = buildHistoryEntryForSession(settled, over);
    if (entry) {
      const prev = byId.get(entry.gameId);
      if (
        !prev ||
        prev.winnerName !== entry.winnerName ||
        prev.seriesSummary !== entry.seriesSummary ||
        prev.movesCount !== entry.movesCount ||
        JSON.stringify(prev.players) !== JSON.stringify(entry.players)
      ) {
        byId.set(entry.gameId, entry);
        changed = true;
      }
    }
  }

  const merged = Array.from(byId.values()).sort((a, b) => b.finishedAt - a.finishedAt);
  if (changed) {
    saveGameHistory(merged);
  }
  return merged;
}

export function applySeriesOutcomeIfFinished(
  session: GameSession,
  precomputedOver?: { over: boolean; winner?: string | null; reason?: string },
  persistHistory = true
): GameSession {
  const plugin = getGamePlugin(session.gameTypeId);
  if (!plugin) return session;

  let over = precomputedOver;
  if (!over) {
    const state = replaySessionGameState(session);
    if (!state) return session;
    over = plugin.isGameOver(state);
  }
  if (!over.over) return session;

  const cfg: SeriesConfig = session.seriesConfig ?? { kind: 'single', targetWins: 1 };
  const activeJoined = getJoinedRosterSlots(session).sort((a, b) => a.slot - b.slot);

  const baseSeries: SeriesState =
    session.series ?? {
      seriesId: session.gameId,
      kind: cfg.kind,
      targetWins: Math.max(1, cfg.targetWins),
      bestOf: cfg.bestOf,
      gameNumber: 1,
      participants: activeJoined.map((s) => ({
        memberId: s.slot,
        name: s.name || `Player ${s.slot}`,
        avatarId: s.avatarId,
        wins: 0,
      })),
      currentSlotToMemberId: Object.fromEntries(activeJoined.map((s) => [s.slot, s.slot])),
      recordedGameIds: [],
    };

  let nextSeries = baseSeries;
  if (!baseSeries.recordedGameIds.includes(session.gameId)) {
    const winningSlots = resolveWinningSlotsForOutcome(session, over.winner);
    const winningMemberIds = new Set(
      winningSlots.map((sl) => baseSeries.currentSlotToMemberId[sl] ?? sl)
    );
    const nextParticipants = baseSeries.participants.map((p) =>
      winningMemberIds.has(p.memberId) ? { ...p, wins: p.wins + 1 } : p
    );
    const clinched = nextParticipants
      .filter((p) => p.wins >= baseSeries.targetWins)
      .map((p) => p.memberId);

    nextSeries = {
      ...baseSeries,
      participants: nextParticipants,
      recordedGameIds: [...baseSeries.recordedGameIds, session.gameId],
      clinchedMemberIds: clinched.length > 0 ? clinched : undefined,
    };
  }

  const updatedSession: GameSession = {
    ...session,
    phase: 'finished',
    seriesConfig: cfg,
    series: nextSeries,
  };

  if (persistHistory) {
    const entry = buildHistoryEntryForSession(updatedSession, over);
    if (entry) {
      upsertHistoryEntry(entry);
    }
  }

  return updatedSession;
}

export function createRematchSession(
  oldSession: GameSession,
  newGameIdRaw: string,
  seed: number,
  options?: { extraOutboxEntry?: OutboxEntry }
): GameSession {
  const settled = applySeriesOutcomeIfFinished(oldSession);
  const now = Date.now();
  const cleanNewId = normalizeGameId(newGameIdRaw) || generateInviteCode(4);
  const plugin = getGamePlugin(settled.gameTypeId);

  const activeOldSlots = (
    settled.turnOrder.length >= 2
      ? [...settled.turnOrder]
      : getJoinedRosterSlots(settled).map((s) => s.slot)
  ).sort((a, b) => a - b);

  // Rotate starting player by shifting active roster left by 1 (2P swaps 1<->2, 3-4P rotates 2->1,3->2,...)
  const rotatedOldSlots =
    activeOldSlots.length >= 2
      ? [...activeOldSlots.slice(1), activeOldSlots[0]]
      : activeOldSlots;

  const baseRoles = plugin?.roles ?? ['X', 'O', 'Yellow', 'Blue'];
  // Preserve Tic-Tac-Toe X/O assignment cleanly if host picked O in 2P, while always letting slot 1 start first
  const hostRole = settled.roster.find((s) => s.slot === activeOldSlots[0])?.role;
  const roles =
    settled.gameTypeId === 'tic-tac-toe'
      ? getSlotRoles(settled.gameTypeId, activeOldSlots.length, hostRole || 'X')
      : baseRoles;

  const oldToNewSlot = new Map<number, number>();
  const newRoster: RosterSlot[] = [];
  for (let i = 0; i < activeOldSlots.length; i++) {
    const newSlotNum = activeOldSlots[i];
    const sourceOldSlotNum = rotatedOldSlots[i];
    oldToNewSlot.set(sourceOldSlotNum, newSlotNum);

    const sourceRoster = settled.roster.find((r) => r.slot === sourceOldSlotNum);
    const appearance = SLOT_APPEARANCES[(newSlotNum - 1) % SLOT_APPEARANCES.length];
    newRoster.push({
      slot: newSlotNum,
      name: sourceRoster?.name || `Player ${sourceOldSlotNum}`,
      avatarId: sourceRoster?.avatarId || LOCAL_AVATARS[(newSlotNum - 1) % 4],
      photoDataUrl: sourceRoster?.photoDataUrl,
      role: roles[i] ?? sourceRoster?.role ?? `P${newSlotNum}`,
      colorName: appearance.colorName,
      status: newSlotNum === 1 ? 'host' : 'joined',
      isLocal: sourceRoster?.isLocal ?? sourceOldSlotNum === settled.localSlot,
    });
  }

  let nextLocalSlot = oldToNewSlot.get(settled.localSlot) ?? 0;
  if (nextLocalSlot === 0) {
    nextLocalSlot = newRoster.find((r) => r.isLocal)?.slot ?? 1;
  }
  const localEntry = newRoster.find((r) => r.slot === nextLocalSlot);
  const nextLocalRole = localEntry?.role ?? settled.localRole;
  const firstRemote = newRoster.find((r) => !r.isLocal);
  const nextFriendName = firstRemote?.name || settled.friendName;

  const nextRoomPrizes: Record<number, RoomPrizeSubmission> = {};
  if (settled.roomPrizes) {
    for (const [oldSlotStr, sub] of Object.entries(settled.roomPrizes)) {
      const oldSlot = Number(oldSlotStr);
      const mappedSlot = oldToNewSlot.get(oldSlot);
      if (mappedSlot) {
        nextRoomPrizes[mappedSlot] = {
          ...sub,
          slot: mappedSlot,
          updatedAt: now,
        };
      }
    }
  }

  let nextSeries: SeriesState | undefined;
  const oldSeries = settled.series;
  if (oldSeries) {
    const nextSlotToMemberId: Record<number, number> = {};
    for (const [oldSlot, newSlot] of oldToNewSlot.entries()) {
      nextSlotToMemberId[newSlot] = oldSeries.currentSlotToMemberId[oldSlot] ?? oldSlot;
    }

    const wasClinched = (oldSeries.clinchedMemberIds?.length ?? 0) > 0;
    nextSeries = {
      seriesId: wasClinched ? cleanNewId : oldSeries.seriesId,
      kind: oldSeries.kind,
      targetWins: oldSeries.targetWins,
      bestOf: oldSeries.bestOf,
      gameNumber: wasClinched ? 1 : oldSeries.gameNumber + 1,
      participants: oldSeries.participants.map((p) => ({
        ...p,
        wins: wasClinched ? 0 : p.wins,
      })),
      currentSlotToMemberId: nextSlotToMemberId,
      recordedGameIds: wasClinched ? [] : [...oldSeries.recordedGameIds],
    };
  }

  const nextVoucherConfig = settled.voucherConfig
    ? { ...settled.voucherConfig, seed }
    : undefined;

  return {
    gameId: cleanNewId,
    gameTypeId: settled.gameTypeId,
    roomType: settled.roomType,
    passcodeHash: settled.passcodeHash,
    roomKey: settled.roomKey,
    targetPlayers: newRoster.length,
    isLocked: true,
    phase: 'playing',
    isHost: settled.isHost,
    localSlot: nextLocalSlot,
    localRole: nextLocalRole,
    localPlayerName: settled.localPlayerName,
    localAvatarId: settled.localAvatarId,
    requestedSlot: nextLocalSlot,
    remoteRole: firstRemote?.role ?? settled.remoteRole,
    friendName: nextFriendName,
    roster: newRoster,
    pendingRequests: [],
    turnOrder: [...activeOldSlots],
    createdAt: now,
    updatedAt: now,
    localNextSeq: 1,
    remoteChannel: createInitialRemoteChannel(),
    remoteChannels: {},
    moves: [],
    chat: [],
    outbox: options?.extraOutboxEntry ? [options.extraOutboxEntry] : [],
    missingWarning: null,
    houseRules: settled.houseRules ? { ...settled.houseRules } : undefined,
    ludoSeed: settled.gameTypeId === 'ludo' ? seed : settled.ludoSeed,
    ludoRules: settled.ludoRules ? { ...settled.ludoRules } : undefined,
    ludoSyncAnchor: null,
    boardOutOfSync: false,
    voucherConfig: nextVoucherConfig,
    roomPrizes: nextRoomPrizes,
    vouchers: [],
    claimedBoardKeys: [],
    seriesConfig: settled.seriesConfig,
    series: nextSeries,
    rematchPending: null,
    rematchDeclinedNotice: null,
    lastReactionAtBySlot: {},
  };
}

export function proposeRematch(session: GameSession): {
  session: GameSession;
  packetRaw?: string;
  rematchSession?: GameSession;
} {
  const settled = applySeriesOutcomeIfFinished(session);
  const now = Date.now();
  let newGameId = generateInviteCode(4);
  while (newGameId === settled.gameId) {
    newGameId = generateInviteCode(4);
  }
  const seed = generateRandomLudoSeed();

  const hasRemote = hasRemoteRosterPlayers(settled);
  if (!hasRemote) {
    const rematchSession = createRematchSession(settled, newGameId, seed);
    return {
      session: {
        ...settled,
        rematchPending: null,
        rematchDeclinedNotice: null,
        updatedAt: now,
      },
      rematchSession,
    };
  }

  const seq = settled.localNextSeq;
  const senderSlot = settled.localSlot > 0 ? settled.localSlot : settled.requestedSlot || 1;
  const raw = serializeRematchPacket({
    gameId: settled.gameId,
    seq,
    newGameId,
    action: 'propose',
    seed,
    roomKey: settled.roomType === 'private' ? settled.roomKey : null,
    senderSlot,
  });

  const localOwnedSlots = settled.roster
    .filter((s) => s.isLocal && (s.status === 'host' || s.status === 'joined'))
    .map((s) => s.slot);
  const acceptedSlots = Array.from(new Set([senderSlot, ...localOwnedSlots]));

  const outboxEntry: OutboxEntry = {
    id: `y-${seq}-${now}`,
    kind: 'Y',
    gameId: settled.gameId,
    seq,
    payload: `propose:${newGameId}:${seed}`,
    raw,
    status: 'queued',
    createdAt: now,
  };

  return {
    session: {
      ...settled,
      localNextSeq: seq + 1,
      rematchPending: {
        newGameId,
        seed,
        proposedBySlot: senderSlot,
        proposedByName: settled.localPlayerName,
        acceptedSlots,
        createdAt: now,
      },
      rematchDeclinedNotice: null,
      outbox: [...settled.outbox, outboxEntry],
      updatedAt: now,
    },
    packetRaw: raw,
  };
}

export function respondToRematch(
  session: GameSession,
  decision: 'accept' | 'decline'
): {
  session: GameSession;
  packetRaw?: string;
  rematchSession?: GameSession;
  error?: string;
} {
  const settled = applySeriesOutcomeIfFinished(session);
  const pending = settled.rematchPending;
  if (!pending) {
    return { session: settled, error: 'No pending rematch request to respond to.' };
  }

  const now = Date.now();
  const seq = settled.localNextSeq;
  const senderSlot = settled.localSlot > 0 ? settled.localSlot : settled.requestedSlot || 1;
  const raw = serializeRematchPacket({
    gameId: settled.gameId,
    seq,
    newGameId: pending.newGameId,
    action: decision,
    roomKey: settled.roomType === 'private' ? settled.roomKey : null,
    senderSlot,
  });

  const outboxEntry: OutboxEntry = {
    id: `y-${decision}-${seq}-${now}`,
    kind: 'Y',
    gameId: settled.gameId,
    seq,
    payload: `${decision}:${pending.newGameId}`,
    raw,
    status: 'queued',
    createdAt: now,
  };

  if (decision === 'decline') {
    return {
      session: {
        ...settled,
        localNextSeq: seq + 1,
        rematchPending: null,
        rematchDeclinedNotice: 'Maybe later',
        outbox: [...settled.outbox, outboxEntry],
        updatedAt: now,
      },
      packetRaw: raw,
    };
  }

  const localOwnedSlots = settled.roster
    .filter((s) => s.isLocal && (s.status === 'host' || s.status === 'joined'))
    .map((s) => s.slot);
  const nextAccepted = Array.from(
    new Set([...pending.acceptedSlots, senderSlot, ...localOwnedSlots])
  );

  const requiredSlots = settled.turnOrder.length > 0 ? settled.turnOrder : [1, 2];
  const allAccepted = requiredSlots.every((s) => nextAccepted.includes(s));

  if (allAccepted) {
    const rematchSession = createRematchSession(settled, pending.newGameId, pending.seed, {
      extraOutboxEntry: { ...outboxEntry },
    });
    return {
      session: {
        ...settled,
        localNextSeq: seq + 1,
        rematchPending: null,
        rematchDeclinedNotice: null,
        outbox: [...settled.outbox, outboxEntry],
        updatedAt: now,
      },
      packetRaw: raw,
      rematchSession,
    };
  }

  return {
    session: {
      ...settled,
      localNextSeq: seq + 1,
      rematchPending: {
        ...pending,
        acceptedSlots: nextAccepted,
      },
      rematchDeclinedNotice: null,
      outbox: [...settled.outbox, outboxEntry],
      updatedAt: now,
    },
    packetRaw: raw,
  };
}

export function queueLocalReaction(
  session: GameSession,
  emojiCode: string,
  nowOverride?: number
): {
  session: GameSession;
  packetRaw?: string;
  reactionEvent?: AppliedReactionEvent;
  error?: string;
  cooldownRemainingMs?: number;
} {
  const option = REACTION_BY_CODE[emojiCode.toLowerCase()];
  if (!option) {
    return { session, error: 'Unknown reaction.' };
  }

  const now = nowOverride ?? Date.now();
  const senderSlot = session.localSlot > 0 ? session.localSlot : session.requestedSlot || 1;
  const lastAt = session.lastReactionAtBySlot?.[senderSlot] ?? 0;
  const elapsed = now - lastAt;
  if (elapsed < 2000) {
    return {
      session,
      error: 'Wait a moment before sending another reaction (1 per 2s).',
      cooldownRemainingMs: 2000 - elapsed,
    };
  }

  const hasRemote = hasRemoteRosterPlayers(session);
  const seq = session.localNextSeq;
  const raw = serializeReactionPacket({
    gameId: session.gameId,
    seq,
    slot: senderSlot,
    emojiCode: option.code,
    roomKey: session.roomType === 'private' ? session.roomKey : null,
    senderSlot,
  });

  const nextOutbox = hasRemote
    ? [
        ...session.outbox,
        {
          id: `e-${seq}-${now}`,
          kind: 'E' as const,
          gameId: session.gameId,
          seq,
          payload: `${senderSlot}:${option.code}`,
          raw,
          status: 'queued' as const,
          createdAt: now,
        },
      ]
    : session.outbox;

  return {
    session: {
      ...session,
      localNextSeq: hasRemote ? seq + 1 : seq,
      outbox: nextOutbox,
      lastReactionAtBySlot: {
        ...(session.lastReactionAtBySlot ?? {}),
        [senderSlot]: now,
      },
      updatedAt: now,
    },
    packetRaw: hasRemote ? raw : undefined,
    reactionEvent: {
      id: `local-rx-${seq}-${now}`,
      slot: senderSlot,
      senderName: session.localPlayerName,
      emojiCode: option.code,
      emoji: option.emoji,
      timestamp: now,
    },
  };
}

export interface InboxRouteResult {
  updatedSessions: GameSession[];
  createdSessions: GameSession[];
  primarySessionId?: string;
  reactionEvents: AppliedReactionEvent[];
  missingGames: Array<{
    gameId: string;
    isPrivate: boolean;
    rawText: string;
  }>;
  summaryLines: string[];
  errorLines: string[];
  hasMissingSeqWarning: boolean;
  missingWarningText: string | null;
  vouchersUpdated: boolean;
  friendWon: boolean;
}

export function routePastedInboxInput(
  rawInput: string,
  existingSessions: GameSession[],
  preferredGameId?: string
): InboxRouteResult {
  const { packets, errors: parseErrors } = extractPacketsFromText(rawInput);

  if (packets.length === 0) {
    return {
      updatedSessions: [],
      createdSessions: [],
      reactionEvents: [],
      missingGames: [],
      summaryLines: [],
      errorLines: parseErrors.length > 0 ? parseErrors : ['Not a valid packet'],
      hasMissingSeqWarning: false,
      missingWarningText: null,
      vouchersUpdated: false,
      friendWon: false,
    };
  }

  const workingMap = new Map<string, GameSession>(
    existingSessions.map((s) => [s.gameId, s])
  );
  const updatedIds = new Set<string>();
  const createdIds = new Set<string>();
  const missingGamesMap = new Map<string, { gameId: string; isPrivate: boolean; raws: string[] }>();
  const summaryLines: string[] = [];
  const errorLines: string[] = [];
  const allReactionEvents: AppliedReactionEvent[] = [];
  let missingWarningText: string | null = null;
  let vouchersUpdated = false;
  let friendWon = false;

  // Group contiguous packets by gameId so rematch acceptance can spawn newGameId before subsequent newGameId packets run
  const chunks: Array<{ gameId: string; packets: Packet[] }> = [];
  for (const pkt of packets) {
    const last = chunks[chunks.length - 1];
    if (last && last.gameId === pkt.gameId) {
      last.packets.push(pkt);
    } else {
      chunks.push({ gameId: pkt.gameId, packets: [pkt] });
    }
  }

  for (const chunk of chunks) {
    const target = workingMap.get(chunk.gameId);
    if (!target) {
      const existingMissing = missingGamesMap.get(chunk.gameId);
      const isPrivate = chunk.packets.some((p) => Boolean(p.roomKey));
      const raws = chunk.packets.map((p) => p.raw);
      if (existingMissing) {
        existingMissing.isPrivate = existingMissing.isPrivate || isPrivate;
        existingMissing.raws.push(...raws);
      } else {
        missingGamesMap.set(chunk.gameId, {
          gameId: chunk.gameId,
          isPrivate,
          raws,
        });
      }
      continue;
    }

    const processChunkForSession = (targetSession: GameSession, chunkPackets: Packet[]) => {
      const res = applyIncomingPacketInput(
        targetSession,
        chunkPackets.map((p) => p.raw).join('\n')
      );
      workingMap.set(targetSession.gameId, res.session);
      updatedIds.add(targetSession.gameId);

      if (res.rematchCreatedSession) {
        workingMap.set(res.rematchCreatedSession.gameId, res.rematchCreatedSession);
        createdIds.add(res.rematchCreatedSession.gameId);
        updatedIds.add(res.rematchCreatedSession.gameId);
      }

      if (res.appliedVouchers > 0) vouchersUpdated = true;
      if (res.friendWon) friendWon = true;
      if (res.reactionEvents.length > 0) {
        allReactionEvents.push(...res.reactionEvents);
      }
      if (res.missingWarning && !missingWarningText) {
        missingWarningText = res.missingWarning;
      }

      if (res.rejectedErrors.length > 0) {
        errorLines.push(...res.rejectedErrors);
      }

      const parts: string[] = [];
      if (res.appliedRules > 0) parts.push('house rules synced');
      if (res.appliedPrizes > 0) parts.push('prizes synced');
      if (res.appliedVouchers > 0) parts.push(`${res.appliedVouchers} voucher`);
      if (res.appliedJoins > 0) parts.push(`${res.appliedJoins} join request`);
      if (res.appliedRosters > 0) parts.push('roster updated');
      if (res.appliedStarts > 0) parts.push('game started');
      if (res.appliedSyncs > 0) parts.push('board synced');
      if (res.appliedMoves > 0) parts.push(`${res.appliedMoves} move`);
      if (res.appliedChats > 0) parts.push(`${res.appliedChats} chat`);
      if (res.appliedReactions > 0) parts.push(`${res.appliedReactions} reaction`);
      if (res.appliedRematches > 0) parts.push('rematch updated');
      if (res.appliedQuick > 0) parts.push(`${res.appliedQuick} quick update`);
      if (res.appliedAcks > 0) parts.push(`${res.appliedAcks} delivered ack`);
      if (res.duplicatesIgnored > 0) parts.push(`${res.duplicatesIgnored} duplicate ignored`);

      if (parts.length > 0) {
        const prefix =
          preferredGameId && targetSession.gameId === preferredGameId
            ? 'Applied'
            : `#${targetSession.gameId}: Applied`;
        summaryLines.push(`${prefix}: ${parts.join(' · ')}`);
      } else if (res.missingWarning && res.rejectedErrors.length === 0) {
        errorLines.push(res.missingWarning);
      }
      return res;
    };

    const res = processChunkForSession(target, chunk.packets);
    if (res.rematchCreatedSession) {
      const deferred = missingGamesMap.get(res.rematchCreatedSession.gameId);
      if (deferred) {
        missingGamesMap.delete(res.rematchCreatedSession.gameId);
        const deferredParsed = deferred.raws
          .map((r) => parsePacket(r).packet)
          .filter((p): p is Packet => Boolean(p));
        if (deferredParsed.length > 0) {
          processChunkForSession(res.rematchCreatedSession, deferredParsed);
        }
      }
    }
  }

  const updatedSessions = Array.from(updatedIds)
    .map((id) => workingMap.get(id)!)
    .filter(Boolean);
  const createdSessions = Array.from(createdIds)
    .map((id) => workingMap.get(id)!)
    .filter(Boolean);

  const missingGames = Array.from(missingGamesMap.values()).map((m) => ({
    gameId: m.gameId,
    isPrivate: m.isPrivate,
    rawText: m.raws.join('\n'),
  }));

  let primarySessionId: string | undefined;
  if (createdSessions.length > 0) {
    primarySessionId = createdSessions[0].gameId;
  } else if (preferredGameId && updatedIds.has(preferredGameId)) {
    primarySessionId = preferredGameId;
  } else if (updatedSessions.length > 0) {
    primarySessionId = updatedSessions[0].gameId;
  }

  return {
    updatedSessions,
    createdSessions,
    primarySessionId,
    reactionEvents: allReactionEvents,
    missingGames,
    summaryLines,
    errorLines: Array.from(new Set(errorLines)),
    hasMissingSeqWarning: Boolean(missingWarningText),
    missingWarningText,
    vouchersUpdated,
    friendWon,
  };
}

/**
 * Marks a room finished locally (used by Developer tools).
 * Does not alter moves, chats, or create packets.
 */
export function endSessionLocally(session: GameSession): GameSession {
  return {
    ...session,
    phase: 'finished',
    isLocked: true,
    updatedAt: Date.now(),
  };
}

/**
 * Updates a locally saved photo for a specific player slot in a room.
 * Never creates or sends any packet.
 */
export function setSessionSlotPhoto(
  session: GameSession,
  slot: number,
  photoDataUrl: string | undefined
): GameSession {
  const cleanPhoto =
    typeof photoDataUrl === 'string' && photoDataUrl.startsWith('data:image/')
      ? photoDataUrl
      : undefined;
  return {
    ...session,
    updatedAt: Date.now(),
    roster: session.roster.map((s) =>
      s.slot === slot ? { ...s, photoDataUrl: cleanPhoto } : s
    ),
  };
}

export function syncLocalPhotoToSessions(
  games: GameSession[],
  photoDataUrl: string | undefined
): GameSession[] {
  const cleanPhoto =
    typeof photoDataUrl === 'string' && photoDataUrl.startsWith('data:image/')
      ? photoDataUrl
      : undefined;
  return games.map((g) => {
    if (g.localSlot <= 0) return g;
    return {
      ...g,
      roster: g.roster.map((s) =>
        s.slot === g.localSlot ? { ...s, photoDataUrl: cleanPhoto } : s
      ),
    };
  });
}

export interface OfflineBackupPayload {
  app: 'bestie-bash';
  version: 1;
  exportedAt: number;
  profile: PlayerProfile;
  games: GameSession[];
  history: GameHistoryEntry[];
  prizes: PrizeItem[];
  vouchers: VoucherRecord[];
}

export function buildOfflineBackupPayload(currentProfile?: PlayerProfile, currentGames?: GameSession[]): OfflineBackupPayload {
  const prof = currentProfile ?? loadProfile();
  const gms = currentGames ?? loadGames();
  return {
    app: 'bestie-bash',
    version: 1,
    exportedAt: Date.now(),
    profile: prof,
    games: gms,
    history: loadGameHistory(),
    prizes: loadMyPrizes(),
    vouchers: loadVouchers(),
  };
}

export function exportOfflineBackupJson(currentProfile?: PlayerProfile, currentGames?: GameSession[]): void {
  if (typeof document === 'undefined') return;
  const payload = buildOfflineBackupPayload(currentProfile, currentGames);
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `bestie-bash-backup-${formatIsoDate(payload.exportedAt)}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 2500);
}

export function importOfflineBackupJson(rawText: string): {
  ok: true;
  profile: PlayerProfile;
  games: GameSession[];
  history: GameHistoryEntry[];
  prizes: PrizeItem[];
  vouchers: VoucherRecord[];
} | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(rawText) as Partial<OfflineBackupPayload>;
    if (!parsed || typeof parsed !== 'object' || !parsed.profile) {
      return { ok: false, error: 'Invalid backup file format.' };
    }

    const nextProfile: PlayerProfile = {
      ...DEFAULT_PROFILE,
      ...parsed.profile,
      photoDataUrl:
        typeof parsed.profile.photoDataUrl === 'string' &&
        parsed.profile.photoDataUrl.startsWith('data:image/')
          ? parsed.profile.photoDataUrl
          : undefined,
    };
    const nextGames = Array.isArray(parsed.games)
      ? parsed.games.map(migrateSession)
      : [];
    const nextHistory = Array.isArray(parsed.history)
      ? (parsed.history as GameHistoryEntry[])
      : [];
    const nextPrizes = Array.isArray(parsed.prizes)
      ? (parsed.prizes as PrizeItem[])
      : createDefaultPrizeList();
    const nextVouchers = Array.isArray(parsed.vouchers)
      ? (parsed.vouchers as VoucherRecord[])
      : [];

    saveProfile(nextProfile);
    saveGames(nextGames);
    saveGameHistory(nextHistory);
    saveMyPrizes(nextPrizes);
    saveVouchers(nextVouchers);

    return {
      ok: true,
      profile: nextProfile,
      games: nextGames,
      history: syncAllFinishedSessionsToHistory(nextGames),
      prizes: loadMyPrizes(),
      vouchers: loadVouchers(),
    };
  } catch {
    return { ok: false, error: 'Could not parse backup file.' };
  }
}



