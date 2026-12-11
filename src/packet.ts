export const MAX_CHAT_LENGTH = 100;

export type PacketKind =
  | 'M'
  | 'C'
  | 'A'
  | 'J'
  | 'R'
  | 'S'
  | 'H'
  | 'B'
  | 'P'
  | 'V'
  | 'X'
  | 'Y'
  | 'E'
  | 'Q';

export type SeriesKind = 'single' | 'bo3' | 'bo5' | 'first_to';

export interface SeriesConfig {
  kind: SeriesKind;
  targetWins: number;
  bestOf?: number;
}

export interface SeriesPacketSpec {
  seriesId?: string;
  kind: SeriesKind;
  targetWins: number;
  bestOf?: number;
  gameNumber: number;
  winsBySlot?: Record<number, number>;
}

export interface ReactionOption {
  code: string;
  emoji: string;
  label: string;
}

export const REACTION_OPTIONS: ReactionOption[] = [
  { code: 'joy', emoji: '😂', label: 'Laugh' },
  { code: 'fire', emoji: '🔥', label: 'Fire' },
  { code: 'sob', emoji: '😭', label: 'Cry' },
  { code: 'clap', emoji: '👏', label: 'Clap' },
  { code: 'wow', emoji: '😮', label: 'Wow' },
  { code: 'heart', emoji: '❤️', label: 'Heart' },
  { code: 'thumbsup', emoji: '👍', label: 'Nice' },
  { code: 'cool', emoji: '😎', label: 'Cool' },
];

export const REACTION_BY_CODE: Record<string, ReactionOption> = Object.fromEntries(
  REACTION_OPTIONS.map((r) => [r.code, r])
);

export const REACTION_BY_EMOJI: Record<string, ReactionOption> = Object.fromEntries(
  REACTION_OPTIONS.map((r) => [r.emoji, r])
);

export interface PacketHeaderMeta {
  gameId: string;
  roomKey?: string;
  senderSlot?: number;
}

export interface MovePacket extends PacketHeaderMeta {
  kind: 'M';
  seq: number;
  data: string;
  raw: string;
}

export interface ChatPacket extends PacketHeaderMeta {
  kind: 'C';
  seq: number;
  text: string;
  raw: string;
}

export interface AckPacket extends PacketHeaderMeta {
  kind: 'A';
  seq: number;
  raw: string;
}

export interface JoinPacket extends PacketHeaderMeta {
  kind: 'J';
  seq: number;
  slot: number;
  name: string;
  avatar: string;
  passHash: string;
  raw: string;
}

export interface RosterEntryPayload {
  slot: number;
  name: string;
  avatar?: string;
  role?: string;
}

export interface RosterPacket extends PacketHeaderMeta {
  kind: 'R';
  seq: number;
  entries: RosterEntryPayload[];
  rosterText: string;
  raw: string;
}

export interface StartPacket extends PacketHeaderMeta {
  kind: 'S';
  seq: number;
  order: number[];
  seed?: number;
  rulesFlags?: string;
  seriesSpec?: SeriesPacketSpec;
  raw: string;
}

export interface HouseRulesPacket extends PacketHeaderMeta {
  kind: 'H';
  seq: number;
  flags: string;
  raw: string;
}

export interface BoardSyncPacket extends PacketHeaderMeta {
  kind: 'B';
  seq: number;
  positions: string;
  checksum?: string;
  raw: string;
}

export interface PrizeListPacket extends PacketHeaderMeta {
  kind: 'P';
  seq: number;
  playerSlot: number;
  compactPrizes: string;
  raw: string;
}

export interface VoucherPacket extends PacketHeaderMeta {
  kind: 'V';
  seq: number;
  voucherId: string;
  fromSlot: number;
  toSlot: number;
  prizeTitle: string;
  createdDate: string;
  expiryDate: string;
  sig: string;
  raw: string;
}

export interface RedeemPacket extends PacketHeaderMeta {
  kind: 'X';
  seq: number;
  voucherId: string;
  sig: string;
  action?: string;
  raw: string;
}

export interface RematchPacket extends PacketHeaderMeta {
  kind: 'Y';
  seq: number;
  newGameId: string;
  action: 'propose' | 'accept' | 'decline';
  seed?: number;
  raw: string;
}

export interface ReactionPacket extends PacketHeaderMeta {
  kind: 'E';
  seq: number;
  slot: number;
  emojiCode: string;
  emoji: string;
  raw: string;
}

export interface QuickPacket extends PacketHeaderMeta {
  kind: 'Q';
  seq: number;
  data: string;
  raw: string;
}

export type Packet =
  | MovePacket
  | ChatPacket
  | AckPacket
  | JoinPacket
  | RosterPacket
  | StartPacket
  | HouseRulesPacket
  | BoardSyncPacket
  | PrizeListPacket
  | VoucherPacket
  | RedeemPacket
  | RematchPacket
  | ReactionPacket
  | QuickPacket;

export type OrderedPacket =
  | MovePacket
  | ChatPacket
  | JoinPacket
  | RosterPacket
  | StartPacket
  | HouseRulesPacket
  | BoardSyncPacket
  | PrizeListPacket
  | VoucherPacket
  | RedeemPacket
  | RematchPacket
  | ReactionPacket
  | QuickPacket;

export type PacketDeliveryStatus = 'queued' | 'sent' | 'delivered' | 'failed';

export interface OutboxEntry {
  id: string;
  kind: PacketKind;
  gameId: string;
  seq: number;
  payload: string;
  raw: string;
  status: PacketDeliveryStatus;
  createdAt: number;
  sentAt?: number;
  deliveredAt?: number;
}

export interface RemoteChannelState {
  nextExpectedSeq: number;
  receivedSeqs: number[];
  bufferedPackets: OrderedPacket[];
}

export interface IngestResult {
  nextChannel: RemoteChannelState;
  orderedPackets: OrderedPacket[];
  ackSeqsReceived: number[];
  acksToSend: number[];
  duplicateSeqs: number[];
  missingSeqs: number[];
  missingWarning: string | null;
}

export function normalizeGameId(id: string): string {
  return id.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function normalizeRoomKey(key: string): string {
  return key.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function generateInviteCode(length = 4): string {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars[Math.floor(Math.random() * chars.length)];
  }
  return result;
}

export function sanitizeChatText(text: string): string {
  return text
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .slice(0, MAX_CHAT_LENGTH);
}

export function sanitizePlayerName(name: string): string {
  return name
    .replace(/[\r\n|,:@]+/g, ' ')
    .trim()
    .slice(0, 24) || 'Player';
}

// Pure-TS SHA-256 fallback in case Web Crypto subtle is unavailable on non-HTTPS origins
function fallbackSha256Hex(message: string): string {
  const utf8 = unescape(encodeURIComponent(message));
  const bytes: number[] = [];
  for (let i = 0; i < utf8.length; i++) bytes.push(utf8.charCodeAt(i));

  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];
  const H = [
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ];

  const bitLen = bytes.length * 8;
  bytes.push(0x80);
  while ((bytes.length % 64) !== 56) bytes.push(0);
  for (let i = 7; i >= 0; i--) {
    bytes.push((bitLen / Math.pow(2, i * 8)) & 0xff);
  }

  const rotr = (n: number, b: number) => (n >>> b) | (n << (32 - b));

  for (let offset = 0; offset < bytes.length; offset += 64) {
    const W = new Array<number>(64);
    for (let i = 0; i < 16; i++) {
      W[i] =
        (bytes[offset + i * 4] << 24) |
        (bytes[offset + i * 4 + 1] << 16) |
        (bytes[offset + i * 4 + 2] << 8) |
        bytes[offset + i * 4 + 3];
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(W[i - 15], 7) ^ rotr(W[i - 15], 18) ^ (W[i - 15] >>> 3);
      const s1 = rotr(W[i - 2], 17) ^ rotr(W[i - 2], 19) ^ (W[i - 2] >>> 10);
      W[i] = (W[i - 16] + s0 + W[i - 7] + s1) | 0;
    }

    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + W[i]) | 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) | 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) | 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) | 0;
    }

    H[0] = (H[0] + a) | 0;
    H[1] = (H[1] + b) | 0;
    H[2] = (H[2] + c) | 0;
    H[3] = (H[3] + d) | 0;
    H[4] = (H[4] + e) | 0;
    H[5] = (H[5] + f) | 0;
    H[6] = (H[6] + g) | 0;
    H[7] = (H[7] + h) | 0;
  }

  return H.map((x) => (x >>> 0).toString(16).padStart(8, '0')).join('');
}

export function sha256HexSync(input: string): string {
  return fallbackSha256Hex(input);
}

export async function sha256Hex(input: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
    try {
      const encoded = new TextEncoder().encode(input);
      const digest = await crypto.subtle.digest('SHA-256', encoded);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      return fallbackSha256Hex(input);
    }
  }
  return fallbackSha256Hex(input);
}

export function buildVoucherSignatureInput(params: {
  gameId: string;
  voucherId: string;
  fromSlot: number;
  toSlot: number;
  prizeTitle: string;
  createdDate: string;
  expiryDate: string;
  roomKey?: string | null;
}): string {
  const cleanId = normalizeGameId(params.gameId);
  const key = params.roomKey ? normalizeRoomKey(params.roomKey) : 'open';
  return `fog-voucher-v1:${cleanId}|${params.voucherId.trim()}|${params.fromSlot}|${params.toSlot}|${params.prizeTitle.trim()}|${params.createdDate.trim()}|${params.expiryDate.trim()}|${key}`;
}

export async function computeVoucherSignature(params: {
  gameId: string;
  voucherId: string;
  fromSlot: number;
  toSlot: number;
  prizeTitle: string;
  createdDate: string;
  expiryDate: string;
  roomKey?: string | null;
}): Promise<string> {
  const full = await sha256Hex(buildVoucherSignatureInput(params));
  return full.slice(0, 10);
}

export function computeVoucherSignatureSync(params: {
  gameId: string;
  voucherId: string;
  fromSlot: number;
  toSlot: number;
  prizeTitle: string;
  createdDate: string;
  expiryDate: string;
  roomKey?: string | null;
}): string {
  return sha256HexSync(buildVoucherSignatureInput(params)).slice(0, 10);
}

export function computeRedeemSignatureSync(params: {
  gameId: string;
  voucherId: string;
  roomKey?: string | null;
}): string {
  const cleanId = normalizeGameId(params.gameId);
  const key = params.roomKey ? normalizeRoomKey(params.roomKey) : 'open';
  return sha256HexSync(`fog-redeem-v1:${cleanId}|${params.voucherId.trim()}|${key}`).slice(0, 10);
}

export async function computeRedeemSignature(params: {
  gameId: string;
  voucherId: string;
  roomKey?: string | null;
}): Promise<string> {
  const cleanId = normalizeGameId(params.gameId);
  const key = params.roomKey ? normalizeRoomKey(params.roomKey) : 'open';
  const full = await sha256Hex(`fog-redeem-v1:${cleanId}|${params.voucherId.trim()}|${key}`);
  return full.slice(0, 10);
}

/**
 * SHA-256 of the passcode mixed with the gameId (passcode itself is never sent).
 */
export async function hashPasscode(gameId: string, passcode: string): Promise<string> {
  const cleanId = normalizeGameId(gameId);
  const cleanCode = passcode.trim();
  return sha256Hex(`fog-pass:${cleanId}:${cleanCode}`);
}

/**
 * Short 6-char room key derived from passcode + gameId, embedded in private room packet headers.
 */
export async function deriveRoomKey(gameId: string, passcode: string): Promise<string> {
  const cleanId = normalizeGameId(gameId);
  const cleanCode = passcode.trim();
  const full = await sha256Hex(`fog-key:${cleanId}:${cleanCode}`);
  return full.slice(0, 6);
}

export function formatHeaderToken(
  gameId: string,
  options?: { roomKey?: string | null; senderSlot?: number | null }
): string {
  const cleanId = normalizeGameId(gameId);
  const keyPart = options?.roomKey ? `:${normalizeRoomKey(options.roomKey)}` : '';
  const slotPart =
    options?.senderSlot && options.senderSlot >= 1 && options.senderSlot <= 4
      ? `@${options.senderSlot}`
      : '';
  return `${cleanId}${keyPart}${slotPart}`;
}

export function parseHeaderToken(rawHeader: string): PacketHeaderMeta | null {
  const trimmed = rawHeader.trim();
  if (!trimmed) return null;

  let working = trimmed;
  let senderSlot: number | undefined;
  const atIndex = working.indexOf('@');
  if (atIndex !== -1) {
    const slotStr = working.slice(atIndex + 1);
    working = working.slice(0, atIndex);
    const parsedSlot = Number(slotStr);
    if (!/^\d+$/.test(slotStr) || parsedSlot < 1 || parsedSlot > 4) {
      return null;
    }
    senderSlot = parsedSlot;
  }

  let roomKey: string | undefined;
  const colonIndex = working.indexOf(':');
  if (colonIndex !== -1) {
    roomKey = normalizeRoomKey(working.slice(colonIndex + 1));
    working = working.slice(0, colonIndex);
    if (!roomKey) return null;
  }

  const gameId = normalizeGameId(working);
  if (!gameId || gameId.length < 2 || gameId.length > 12) {
    return null;
  }

  return { gameId, roomKey, senderSlot };
}

export function serializeMovePacket(
  gameId: string,
  seq: number,
  data: string,
  options?: { roomKey?: string | null; senderSlot?: number | null }
): string {
  const header = formatHeaderToken(gameId, options);
  const cleanData = data.replace(/[\r\n]+/g, '').trim();
  return `M|${header}|${seq}|${cleanData}`;
}

export function serializeChatPacket(
  gameId: string,
  seq: number,
  text: string,
  options?: { roomKey?: string | null; senderSlot?: number | null }
): string {
  const header = formatHeaderToken(gameId, options);
  const cleanText = sanitizeChatText(text);
  return `C|${header}|${seq}|${cleanText}`;
}

export function serializeAckPacket(
  gameId: string,
  seq: number,
  options?: { roomKey?: string | null; senderSlot?: number | null }
): string {
  const header = formatHeaderToken(gameId, options);
  return `A|${header}|${seq}`;
}

export function serializeJoinPacket(params: {
  gameId: string;
  seq: number;
  slot: number;
  name: string;
  avatar: string;
  passHash: string;
  roomKey?: string | null;
}): string {
  const header = formatHeaderToken(params.gameId, { roomKey: params.roomKey });
  const cleanName = sanitizePlayerName(params.name);
  const cleanAvatar = params.avatar.replace(/[^a-z0-9_-]/gi, '') || 'fox';
  const cleanHash = params.passHash.trim() || 'open';
  return `J|${header}|${params.seq}|${params.slot}|${cleanName}|${cleanAvatar}|${cleanHash}`;
}

export function serializeRosterPacket(params: {
  gameId: string;
  seq: number;
  entries: RosterEntryPayload[];
  roomKey?: string | null;
  senderSlot?: number | null;
}): string {
  const header = formatHeaderToken(params.gameId, {
    roomKey: params.roomKey,
    senderSlot: params.senderSlot,
  });
  const rosterText = params.entries
    .map((e) => {
      const cleanName = sanitizePlayerName(e.name);
      const extras = [e.avatar, e.role].filter(Boolean);
      return extras.length > 0
        ? `${e.slot}:${cleanName}:${e.avatar ?? 'fox'}:${e.role ?? ''}`
        : `${e.slot}:${cleanName}`;
    })
    .join(',');
  return `R|${header}|${params.seq}|${rosterText}`;
}

export function encodeSeriesPacketSpec(spec: SeriesPacketSpec): string {
  const kindCode =
    spec.kind === 'bo3'
      ? 'bo3'
      : spec.kind === 'bo5'
        ? 'bo5'
        : spec.kind === 'first_to'
          ? 'ft'
          : 's1';
  const cleanId = spec.seriesId ? normalizeGameId(spec.seriesId).slice(0, 8) : '';
  const scoreEntries = Object.entries(spec.winsBySlot ?? {})
    .filter(([k, v]) => Number.isInteger(Number(k)) && Number.isFinite(v))
    .map(([k, v]) => `${k}=${Math.max(0, Math.floor(v))}`)
    .join(',');
  return `${kindCode}:${Math.max(1, spec.targetWins)}:${Math.max(1, spec.gameNumber)}:${scoreEntries}${cleanId ? `:${cleanId}` : ''}`;
}

export function decodeSeriesPacketSpec(raw: string): SeriesPacketSpec | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const segs = trimmed.split(':');
  if (segs.length < 3) return undefined;
  const kindCode = segs[0].trim();
  const kind: SeriesKind =
    kindCode === 'bo3'
      ? 'bo3'
      : kindCode === 'bo5'
        ? 'bo5'
        : kindCode === 'ft'
          ? 'first_to'
          : 'single';
  const targetWins = Number(segs[1]);
  const gameNumber = Number(segs[2]);
  if (!Number.isInteger(targetWins) || targetWins < 1 || !Number.isInteger(gameNumber) || gameNumber < 1) {
    return undefined;
  }
  const winsBySlot: Record<number, number> = {};
  if (segs[3]?.trim()) {
    for (const pair of segs[3].split(',')) {
      const [sRaw, wRaw] = pair.split('=');
      const slot = Number(sRaw);
      const wins = Number(wRaw);
      if (Number.isInteger(slot) && slot >= 1 && slot <= 4 && Number.isInteger(wins) && wins >= 0) {
        winsBySlot[slot] = wins;
      }
    }
  }
  const seriesId = segs[4]?.trim() ? normalizeGameId(segs[4]) : undefined;
  return {
    seriesId,
    kind,
    targetWins,
    bestOf: kind === 'bo3' ? 3 : kind === 'bo5' ? 5 : undefined,
    gameNumber,
    winsBySlot: Object.keys(winsBySlot).length > 0 ? winsBySlot : undefined,
  };
}

export function serializeStartPacket(params: {
  gameId: string;
  seq: number;
  order: number[];
  seed?: number | null;
  rulesFlags?: string | null;
  seriesSpec?: SeriesPacketSpec | null;
  roomKey?: string | null;
  senderSlot?: number | null;
}): string {
  const header = formatHeaderToken(params.gameId, {
    roomKey: params.roomKey,
    senderSlot: params.senderSlot,
  });
  const base = `S|${header}|${params.seq}|${params.order.join(',')}`;
  const hasSeed = typeof params.seed === 'number' && Number.isFinite(params.seed);
  const cleanSeed = hasSeed ? String(Math.floor(Math.abs(params.seed!)) >>> 0) : '';
  const cleanFlags = params.rulesFlags ? params.rulesFlags.replace(/[\r\n|]+/g, '').trim() : '';

  if (params.seriesSpec && params.seriesSpec.targetWins > 1) {
    const encodedSeries = encodeSeriesPacketSpec(params.seriesSpec);
    return `${base}|${cleanSeed}|${cleanFlags}|${encodedSeries}`;
  }
  if (hasSeed) {
    if (cleanFlags) {
      return `${base}|${cleanSeed}|${cleanFlags}`;
    }
    return `${base}|${cleanSeed}`;
  }
  return base;
}

export function serializeHouseRulesPacket(params: {
  gameId: string;
  seq: number;
  flags: string;
  roomKey?: string | null;
  senderSlot?: number | null;
}): string {
  const header = formatHeaderToken(params.gameId, {
    roomKey: params.roomKey,
    senderSlot: params.senderSlot,
  });
  const cleanFlags = params.flags.replace(/[\r\n|]+/g, '').trim();
  return `H|${header}|${params.seq}|${cleanFlags}`;
}

export function serializeBoardSyncPacket(params: {
  gameId: string;
  seq: number;
  positions: string;
  checksum?: string | null;
  roomKey?: string | null;
  senderSlot?: number | null;
}): string {
  const header = formatHeaderToken(params.gameId, {
    roomKey: params.roomKey,
    senderSlot: params.senderSlot,
  });
  const cleanPos = params.positions.replace(/[\r\n|]+/g, '').trim();
  if (params.checksum) {
    const cleanChk = params.checksum.replace(/[\r\n|]+/g, '').trim();
    return `B|${header}|${params.seq}|${cleanPos}|${cleanChk}`;
  }
  return `B|${header}|${params.seq}|${cleanPos}`;
}

export function serializePrizeListPacket(params: {
  gameId: string;
  seq: number;
  playerSlot: number;
  compactPrizes: string;
  roomKey?: string | null;
  senderSlot?: number | null;
}): string {
  const header = formatHeaderToken(params.gameId, {
    roomKey: params.roomKey,
    senderSlot: params.senderSlot ?? params.playerSlot,
  });
  const clean = params.compactPrizes.replace(/[\r\n|]+/g, ' ').trim();
  return `P|${header}|${params.seq}|${params.playerSlot}|${clean}`;
}

export function serializeVoucherPacket(params: {
  gameId: string;
  seq: number;
  voucherId: string;
  fromSlot: number;
  toSlot: number;
  prizeTitle: string;
  createdDate: string;
  expiryDate: string;
  sig: string;
  roomKey?: string | null;
  senderSlot?: number | null;
}): string {
  const header = formatHeaderToken(params.gameId, {
    roomKey: params.roomKey,
    senderSlot: params.senderSlot,
  });
  const cleanTitle = params.prizeTitle.replace(/[\r\n|]+/g, ' ').trim();
  return `V|${header}|${params.seq}|${params.voucherId}|${params.fromSlot}|${params.toSlot}|${cleanTitle}|${params.createdDate}|${params.expiryDate}|${params.sig}`;
}

export function serializeRedeemPacket(params: {
  gameId: string;
  seq: number;
  voucherId: string;
  sig: string;
  action?: string;
  roomKey?: string | null;
  senderSlot?: number | null;
}): string {
  const header = formatHeaderToken(params.gameId, {
    roomKey: params.roomKey,
    senderSlot: params.senderSlot,
  });
  const base = `X|${header}|${params.seq}|${params.voucherId}|${params.sig}`;
  if (params.action) {
    const cleanAction = params.action.replace(/[\r\n|]+/g, ' ').trim();
    return `${base}|${cleanAction}`;
  }
  return base;
}

export function serializeRematchPacket(params: {
  gameId: string;
  seq: number;
  newGameId: string;
  action: 'propose' | 'accept' | 'decline';
  seed?: number | null;
  roomKey?: string | null;
  senderSlot?: number | null;
}): string {
  const header = formatHeaderToken(params.gameId, {
    roomKey: params.roomKey,
    senderSlot: params.senderSlot,
  });
  const cleanNewId = normalizeGameId(params.newGameId);
  if (params.action === 'propose') {
    const cleanSeed = Math.floor(Math.abs(params.seed ?? 135792468)) >>> 0;
    return `Y|${header}|${params.seq}|${cleanNewId}|${cleanSeed}`;
  }
  return `Y|${header}|${params.seq}|${cleanNewId}|${params.action}`;
}

export function serializeReactionPacket(params: {
  gameId: string;
  seq: number;
  slot: number;
  emojiCode: string;
  roomKey?: string | null;
  senderSlot?: number | null;
}): string {
  const header = formatHeaderToken(params.gameId, {
    roomKey: params.roomKey,
    senderSlot: params.senderSlot ?? params.slot,
  });
  const cleanCode = params.emojiCode.replace(/[^a-z0-9_]/gi, '').toLowerCase() || 'joy';
  return `E|${header}|${params.seq}|${params.slot}|${cleanCode}`;
}

export function serializeQuickPacket(params: {
  gameId: string;
  seq: number;
  data: string;
  roomKey?: string | null;
  senderSlot?: number | null;
}): string {
  const header = formatHeaderToken(params.gameId, {
    roomKey: params.roomKey,
    senderSlot: params.senderSlot,
  });
  const cleanData = params.data.replace(/[\r\n|]+/g, ' ').trim();
  return `Q|${header}|${params.seq}|${cleanData}`;
}

export function parsePacket(rawInput: string): { packet?: Packet; error?: string } {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { error: 'Empty packet.' };
  }

  const parts = trimmed.split('|');
  const kind = parts[0]?.trim().toUpperCase();

  if (
    kind !== 'M' &&
    kind !== 'C' &&
    kind !== 'A' &&
    kind !== 'J' &&
    kind !== 'R' &&
    kind !== 'S' &&
    kind !== 'H' &&
    kind !== 'B' &&
    kind !== 'P' &&
    kind !== 'V' &&
    kind !== 'X' &&
    kind !== 'Y' &&
    kind !== 'E' &&
    kind !== 'Q'
  ) {
    return {
      error: `Unknown packet type "${parts[0] ?? ''}". Expected M, C, A, J, R, S, H, B, P, V, X, Y, E, or Q.`,
    };
  }

  const header = parseHeaderToken(parts[1] ?? '');
  if (!header) {
    return { error: `Invalid game ID "${parts[1] ?? ''}".` };
  }

  const seqRaw = (parts[2] ?? '').trim();
  const seq = Number(seqRaw);
  if (!/^\d+$/.test(seqRaw) || !Number.isInteger(seq) || seq < 1) {
    return { error: `Invalid sequence number "${seqRaw}".` };
  }

  if (kind === 'A') {
    if (parts.length !== 3) {
      return { error: 'Ack packet must follow format A|gameId|seq.' };
    }
    return {
      packet: {
        kind: 'A',
        ...header,
        seq,
        raw: trimmed,
      },
    };
  }

  if (kind === 'M') {
    if (parts.length < 4) {
      return { error: 'Move packet must follow format M|gameId|seq|data.' };
    }
    const data = parts.slice(3).join('|').trim();
    if (!data) {
      return { error: 'Move packet is missing move data.' };
    }
    return {
      packet: {
        kind: 'M',
        ...header,
        seq,
        data,
        raw: trimmed,
      },
    };
  }

  if (kind === 'C') {
    if (parts.length < 4) {
      return { error: 'Chat packet must follow format C|gameId|seq|text.' };
    }
    const text = parts.slice(3).join('|').replace(/[\r\n]+/g, ' ').trim();
    if (!text) {
      return { error: 'Chat packet message cannot be empty.' };
    }
    if (text.length > MAX_CHAT_LENGTH) {
      return { error: `Chat message exceeds ${MAX_CHAT_LENGTH} characters.` };
    }
    return {
      packet: {
        kind: 'C',
        ...header,
        seq,
        text,
        raw: trimmed,
      },
    };
  }

  if (kind === 'J') {
    if (parts.length !== 7) {
      return { error: 'Join packet must follow format J|gameId|seq|slot|name|avatar|passHash.' };
    }
    const slotRaw = parts[3].trim();
    const slot = Number(slotRaw);
    if (!/^\d+$/.test(slotRaw) || slot < 1 || slot > 4) {
      return { error: `Invalid player slot "${slotRaw}".` };
    }
    const name = sanitizePlayerName(parts[4]);
    const avatar = parts[5].trim() || 'fox';
    const passHash = parts[6].trim() || 'open';
    return {
      packet: {
        kind: 'J',
        ...header,
        seq,
        slot,
        name,
        avatar,
        passHash,
        raw: trimmed,
      },
    };
  }

  if (kind === 'R') {
    if (parts.length < 4) {
      return { error: 'Roster packet must follow format R|gameId|seq|slot1:name1,...' };
    }
    const rosterText = parts.slice(3).join('|').trim();
    if (!rosterText) {
      return { error: 'Roster packet cannot be empty.' };
    }
    const entries: RosterEntryPayload[] = [];
    for (const item of rosterText.split(',')) {
      const segs = item.trim().split(':');
      const slotNum = Number(segs[0]);
      if (!Number.isInteger(slotNum) || slotNum < 1 || slotNum > 4 || !segs[1]?.trim()) {
        return { error: `Invalid roster entry "${item}".` };
      }
      entries.push({
        slot: slotNum,
        name: sanitizePlayerName(segs[1]),
        avatar: segs[2]?.trim() || undefined,
        role: segs[3]?.trim() || undefined,
      });
    }
    return {
      packet: {
        kind: 'R',
        ...header,
        seq,
        entries,
        rosterText,
        raw: trimmed,
      },
    };
  }

  if (kind === 'H') {
    if (parts.length !== 4 || !parts[3].trim()) {
      return { error: 'House rules packet must follow format H|gameId|seq|flags.' };
    }
    return {
      packet: {
        kind: 'H',
        ...header,
        seq,
        flags: parts[3].trim(),
        raw: trimmed,
      },
    };
  }

  if (kind === 'B') {
    if (parts.length < 4 || parts.length > 5 || !parts[3].trim()) {
      return { error: 'Board sync packet must follow format B|gameId|seq|positions|chk.' };
    }
    return {
      packet: {
        kind: 'B',
        ...header,
        seq,
        positions: parts[3].trim(),
        checksum: parts[4]?.trim() || undefined,
        raw: trimmed,
      },
    };
  }

  if (kind === 'P') {
    if (parts.length < 5) {
      return { error: 'Prize packet must follow format P|gameId|seq|playerSlot|prizes.' };
    }
    const slotRaw = parts[3].trim();
    const playerSlot = Number(slotRaw);
    if (!/^\d+$/.test(slotRaw) || playerSlot < 1 || playerSlot > 4) {
      return { error: `Invalid player slot "${slotRaw}" in prize packet.` };
    }
    const compactPrizes = parts.slice(4).join('|').trim();
    if (!compactPrizes) {
      return { error: 'Prize packet is missing prize list data.' };
    }
    return {
      packet: {
        kind: 'P',
        ...header,
        seq,
        playerSlot,
        compactPrizes,
        raw: trimmed,
      },
    };
  }

  if (kind === 'V') {
    if (parts.length !== 10) {
      return {
        error:
          'Voucher packet must follow format V|gameId|seq|voucherId|fromSlot|toSlot|prizeTitle|createdDate|expiryDate|sig.',
      };
    }
    const voucherId = parts[3].trim();
    const fromSlot = Number(parts[4].trim());
    const toSlot = Number(parts[5].trim());
    const prizeTitle = parts[6].trim();
    const createdDate = parts[7].trim();
    const expiryDate = parts[8].trim();
    const sig = parts[9].trim();

    if (
      !voucherId ||
      !Number.isInteger(fromSlot) ||
      fromSlot < 1 ||
      fromSlot > 4 ||
      !Number.isInteger(toSlot) ||
      toSlot < 1 ||
      toSlot > 4 ||
      !prizeTitle ||
      !createdDate ||
      !expiryDate ||
      !sig
    ) {
      return { error: 'Invalid voucher packet fields.' };
    }
    return {
      packet: {
        kind: 'V',
        ...header,
        seq,
        voucherId,
        fromSlot,
        toSlot,
        prizeTitle,
        createdDate,
        expiryDate,
        sig,
        raw: trimmed,
      },
    };
  }

  if (kind === 'X') {
    if (parts.length < 5 || parts.length > 6) {
      return { error: 'Redeem packet must follow format X|gameId|seq|voucherId|sig.' };
    }
    const voucherId = parts[3].trim();
    const sig = parts[4].trim();
    if (!voucherId || !sig) {
      return { error: 'Redeem packet is missing voucherId or signature.' };
    }
    const action = parts[5]?.trim() || undefined;
    return {
      packet: {
        kind: 'X',
        ...header,
        seq,
        voucherId,
        sig,
        action,
        raw: trimmed,
      },
    };
  }

  if (kind === 'Y') {
    if (parts.length !== 5) {
      return { error: 'Rematch packet must follow format Y|gameId|seq|newGameId|seed_or_reply.' };
    }
    const newGameId = normalizeGameId(parts[3] ?? '');
    if (!newGameId || newGameId.length < 2 || newGameId.length > 12) {
      return { error: `Invalid rematch game ID "${parts[3] ?? ''}".` };
    }
    const arg = parts[4]?.trim() ?? '';
    const lowerArg = arg.toLowerCase();
    if (lowerArg === 'accept' || lowerArg === 'decline') {
      return {
        packet: {
          kind: 'Y',
          ...header,
          seq,
          newGameId,
          action: lowerArg,
          raw: trimmed,
        },
      };
    }
    if (/^\d+$/.test(arg)) {
      const parsedSeed = Number(arg) >>> 0;
      return {
        packet: {
          kind: 'Y',
          ...header,
          seq,
          newGameId,
          action: 'propose',
          seed: parsedSeed,
          raw: trimmed,
        },
      };
    }
    return { error: `Invalid rematch payload "${arg}".` };
  }

  if (kind === 'E') {
    if (parts.length !== 5) {
      return { error: 'Reaction packet must follow format E|gameId|seq|slot|emojiCode.' };
    }
    const slotRaw = parts[3].trim();
    const slot = Number(slotRaw);
    if (!/^\d+$/.test(slotRaw) || slot < 1 || slot > 4) {
      return { error: `Invalid player slot "${slotRaw}" in reaction packet.` };
    }
    const rawCode = parts[4].trim();
    const byCode = REACTION_BY_CODE[rawCode.toLowerCase()];
    const byEmoji = REACTION_BY_EMOJI[rawCode];
    const resolved = byCode ?? byEmoji;
    if (!resolved) {
      return { error: `Unknown reaction "${rawCode}".` };
    }
    return {
      packet: {
        kind: 'E',
        ...header,
        seq,
        slot,
        emojiCode: resolved.code,
        emoji: resolved.emoji,
        raw: trimmed,
      },
    };
  }

  if (kind === 'Q') {
    if (parts.length < 4) {
      return { error: 'Quick packet must follow format Q|gameId|seq|data.' };
    }
    const data = parts.slice(3).join('|').trim();
    if (!data) {
      return { error: 'Quick packet is missing data.' };
    }
    return {
      packet: {
        kind: 'Q',
        ...header,
        seq,
        data,
        raw: trimmed,
      },
    };
  }

  // kind === 'S'
  if (parts.length < 4 || parts.length > 7) {
    return { error: 'Start packet must follow format S|gameId|seq|slot1,slot2,...' };
  }
  const orderTokens = parts[3]
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (orderTokens.length < 2) {
    return { error: 'Start packet must list at least 2 player slots.' };
  }
  const order: number[] = [];
  for (const tok of orderTokens) {
    const n = Number(tok);
    if (!/^\d+$/.test(tok) || n < 1 || n > 4) {
      return { error: `Invalid slot "${tok}" in start packet.` };
    }
    order.push(n);
  }
  let seed: number | undefined;
  if (parts[4] !== undefined && parts[4].trim() !== '') {
    const seedRaw = parts[4].trim();
    const parsedSeed = Number(seedRaw);
    if (!/^\d+$/.test(seedRaw) || !Number.isFinite(parsedSeed)) {
      return { error: `Invalid seed "${seedRaw}" in start packet.` };
    }
    seed = parsedSeed >>> 0;
  }
  const rulesFlags = parts[5]?.trim() || undefined;
  const seriesSpec = parts[6]?.trim() ? decodeSeriesPacketSpec(parts[6]) : undefined;
  return {
    packet: {
      kind: 'S',
      ...header,
      seq,
      order,
      seed,
      rulesFlags,
      seriesSpec,
      raw: trimmed,
    },
  };
}

function normalizeCandidatePacketString(candidate: string): string {
  const parts = candidate.split('|');
  if (parts.length < 3) return candidate.trim();
  const kind = parts[0].replace(/\s+/g, '').toUpperCase();
  const header = parts[1].replace(/\s+/g, '');
  const seqRaw = parts[2].trim();

  if (kind === 'A') {
    const seqTok = seqRaw.split(/\s+/)[0] ?? '';
    return `${kind}|${header}|${seqTok}`;
  }

  const seq = seqRaw.replace(/\s+/g, '');
  if (kind === 'C') {
    const body = parts.slice(3).join('|').replace(/[\r\n]+/g, ' ').trim();
    return `${kind}|${header}|${seq}|${body}`;
  }

  const trimmedRest = parts.slice(3).map((p) => p.trim());
  if (kind === 'M' || kind === 'S' || kind === 'H' || kind === 'B' || kind === 'Y' || kind === 'E') {
    const cleanedRest = trimmedRest.map((part, idx) => {
      const compactDelims = part.replace(/\s*([,:])\s*/g, '$1');
      if (idx === trimmedRest.length - 1) {
        return compactDelims.split(/\s+/)[0] ?? '';
      }
      return compactDelims.replace(/\s+/g, '');
    });
    return `${kind}|${header}|${seq}|${cleanedRest.join('|')}`;
  }

  if (kind === 'J' && trimmedRest.length >= 4) {
    trimmedRest[3] = trimmedRest[3].split(/\s+/)[0] ?? '';
  } else if (kind === 'V' && trimmedRest.length >= 7) {
    trimmedRest[6] = trimmedRest[6].split(/\s+/)[0] ?? '';
  }

  return `${kind}|${header}|${seq}${trimmedRest.length > 0 ? `|${trimmedRest.join('|')}` : ''}`;
}

/**
 * Extracts valid packets even from noisy WhatsApp/SMS wrapper text, stray spaces around pipes,
 * or broken line wraps.
 */
export function extractPacketsFromText(input: string): { packets: Packet[]; errors: string[] } {
  const raw = input.trim();
  if (!raw) {
    return { packets: [], errors: ['Paste a packet or scan a QR code first.'] };
  }

  // Step 1: Join soft line wraps where an incomplete packet continues onto the next line
  const rawLines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const mergedLines: string[] = [];
  const packetPrefixRe = /^[MCAJRSHBPVXYEQ]\s*\|/i;

  for (const line of rawLines) {
    if (mergedLines.length > 0 && !packetPrefixRe.test(line)) {
      const prev = mergedLines[mergedLines.length - 1];
      if (packetPrefixRe.test(prev)) {
        const hasContinuationDelim = /[|,:~=-]$/.test(prev) || /^[|,:~]/.test(line);
        const prevAlreadyComplete = Boolean(parsePacket(normalizeCandidatePacketString(prev)).packet);
        if (hasContinuationDelim || !prevAlreadyComplete) {
          if (hasContinuationDelim) {
            mergedLines[mergedLines.length - 1] = `${prev}${line}`;
            continue;
          }
          const joinedTight = normalizeCandidatePacketString(`${prev}${line}`);
          if (parsePacket(joinedTight).packet) {
            mergedLines[mergedLines.length - 1] = joinedTight;
            continue;
          }
          const joinedSpaced = normalizeCandidatePacketString(`${prev} ${line}`);
          if (parsePacket(joinedSpaced).packet) {
            mergedLines[mergedLines.length - 1] = joinedSpaced;
            continue;
          }
        }
      }
    }
    mergedLines.push(line);
  }

  // Step 2: Scan merged lines + inline segments for packets surrounded by conversational prose
  const packets: Packet[] = [];
  const seenCandidates = new Set<string>();
  const lineErrors: string[] = [];
  const inlineScanner =
    /(?:^|[\s"'(\[])([MCAJRSHBPVXYEQ]\s*\|\s*[a-z0-9:@ ]{2,24}\|\s*\d+(?:\s*\|[^\r\n]*)?)/gi;

  for (const line of mergedLines) {
    const directClean = normalizeCandidatePacketString(line);
    const directParsed = parsePacket(directClean);
    if (directParsed.packet && packetPrefixRe.test(line)) {
      if (!seenCandidates.has(directParsed.packet.raw)) {
        seenCandidates.add(directParsed.packet.raw);
        packets.push(directParsed.packet);
      }
      continue;
    }

    let matchedInline = false;
    inlineScanner.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = inlineScanner.exec(line)) !== null) {
      const snippet = m[1].trim();
      const cleaned = normalizeCandidatePacketString(snippet);
      const res = parsePacket(cleaned);
      if (res.packet) {
        matchedInline = true;
        if (!seenCandidates.has(res.packet.raw)) {
          seenCandidates.add(res.packet.raw);
          packets.push(res.packet);
        }
        continue;
      }

      // Trim trailing prose words after whitespace if packet got trailing chat
      const spaceTokens = snippet.split(/\s+/);
      for (let len = spaceTokens.length - 1; len >= 1; len--) {
        const prefixSlice = normalizeCandidatePacketString(spaceTokens.slice(0, len).join(' '));
        const tryPrefix = parsePacket(prefixSlice);
        if (tryPrefix.packet) {
          matchedInline = true;
          if (!seenCandidates.has(tryPrefix.packet.raw)) {
            seenCandidates.add(tryPrefix.packet.raw);
            packets.push(tryPrefix.packet);
          }
          break;
        }
      }
    }

    if (!matchedInline && line.includes('|')) {
      const checkErr = parsePacket(directClean);
      if (checkErr.error) {
        lineErrors.push(checkErr.error);
      }
    }
  }

  if (packets.length > 0) {
    return { packets, errors: lineErrors };
  }

  if (lineErrors.length > 0) {
    return { packets: [], errors: lineErrors };
  }

  return { packets: [], errors: ['Not a valid packet'] };
}

export function parsePacketBatch(input: string): { packets: Packet[]; errors: string[] } {
  const lines = input
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (lines.length === 0) {
    return { packets: [], errors: ['Paste a packet or scan a QR code first.'] };
  }

  const packets: Packet[] = [];
  const errors: string[] = [];

  for (const line of lines) {
    const { packet, error } = parsePacket(line);
    if (packet) {
      packets.push(packet);
    } else if (error) {
      errors.push(error);
    }
  }

  return { packets, errors };
}

export function createInitialRemoteChannel(): RemoteChannelState {
  return {
    nextExpectedSeq: 1,
    receivedSeqs: [],
    bufferedPackets: [],
  };
}

export function detectMissingSeqs(channel: RemoteChannelState): number[] {
  if (channel.bufferedPackets.length === 0) {
    return [];
  }
  const maxBuffered = channel.bufferedPackets.reduce(
    (max, pkt) => (pkt.seq > max ? pkt.seq : max),
    channel.nextExpectedSeq - 1
  );
  const receivedSet = new Set(channel.receivedSeqs);
  const bufferedSet = new Set(channel.bufferedPackets.map((p) => p.seq));
  const missing: number[] = [];

  for (let n = channel.nextExpectedSeq; n <= maxBuffered; n++) {
    if (!receivedSet.has(n) && !bufferedSet.has(n)) {
      missing.push(n);
    }
  }
  return missing;
}

export function formatMissingWarning(missingSeqs: number[]): string | null {
  if (missingSeqs.length === 0) return null;
  if (missingSeqs.length === 1) {
    return `Missing message ${missingSeqs[0]}, ask your friend to resend`;
  }
  return `Missing message ${missingSeqs[0]}, ask your friend to resend (${missingSeqs.length} missing: #${missingSeqs.join(', #')})`;
}

export function ingestIncomingPackets(
  channel: RemoteChannelState,
  incoming: Packet[]
): IngestResult {
  const receivedSet = new Set(channel.receivedSeqs);
  const bufferedMap = new Map<number, OrderedPacket>();
  for (const pkt of channel.bufferedPackets) {
    bufferedMap.set(pkt.seq, pkt);
  }

  let nextExpectedSeq = channel.nextExpectedSeq;
  const ackSeqsReceived: number[] = [];
  const acksToSendSet = new Set<number>();
  const duplicateSeqs: number[] = [];

  for (const pkt of incoming) {
    if (pkt.kind === 'A') {
      ackSeqsReceived.push(pkt.seq);
      continue;
    }

    if (receivedSet.has(pkt.seq) || bufferedMap.has(pkt.seq) || pkt.seq < nextExpectedSeq) {
      duplicateSeqs.push(pkt.seq);
      acksToSendSet.add(pkt.seq);
      continue;
    }

    bufferedMap.set(pkt.seq, pkt);
  }

  const orderedPackets: OrderedPacket[] = [];
  while (bufferedMap.has(nextExpectedSeq)) {
    const nextPkt = bufferedMap.get(nextExpectedSeq)!;
    bufferedMap.delete(nextExpectedSeq);
    receivedSet.add(nextExpectedSeq);
    orderedPackets.push(nextPkt);
    acksToSendSet.add(nextExpectedSeq);
    nextExpectedSeq += 1;
  }

  const remainingBuffered = Array.from(bufferedMap.values()).sort((a, b) => a.seq - b.seq);
  const nextChannel: RemoteChannelState = {
    nextExpectedSeq,
    receivedSeqs: Array.from(receivedSet).sort((a, b) => a - b),
    bufferedPackets: remainingBuffered,
  };

  const missingSeqs = detectMissingSeqs(nextChannel);

  return {
    nextChannel,
    orderedPackets,
    ackSeqsReceived,
    acksToSend: Array.from(acksToSendSet).sort((a, b) => a - b),
    duplicateSeqs,
    missingSeqs,
    missingWarning: formatMissingWarning(missingSeqs),
  };
}

/**
 * Orders outgoing packets so structural & move packets are sent first, Chat next, and Emoji Reactions last.
 */
export function sortOutboxForSending(entries: OutboxEntry[]): OutboxEntry[] {
  const priority: Record<PacketKind, number> = {
    H: 0,
    S: 1,
    Y: 2,
    B: 3,
    R: 4,
    P: 5,
    J: 6,
    M: 7,
    Q: 8,
    V: 9,
    X: 10,
    A: 11,
    C: 12,
    E: 13,
  };

  return [...entries].sort((a, b) => {
    const pDiff = priority[a.kind] - priority[b.kind];
    if (pDiff !== 0) return pDiff;
    if (a.seq !== b.seq) return a.seq - b.seq;
    return a.createdAt - b.createdAt;
  });
}

export function buildSmsHref(packetText: string): string {
  return `sms:?body=${encodeURIComponent(packetText)}`;
}

export function formatShareMessageForOutbox(
  gameName: string,
  gameId: string,
  entries: OutboxEntry[],
  bundleText: string
): string {
  const kinds = new Set(entries.map((e) => e.kind));
  let lead = `Our ${gameName.toLowerCase()} game (#${gameId}): new update 🎯`;
  if (kinds.has('S')) {
    lead = `${gameName} (#${gameId}) is starting! 🎮`;
  } else if (kinds.has('M')) {
    lead = `Our ${gameName.toLowerCase()} game: my move 🎯`;
  } else if (kinds.has('Y')) {
    lead = `Rematch for ${gameName} (#${gameId})? 🔄`;
  } else if (kinds.has('V')) {
    lead = `You won a ${gameName} voucher! 🎁`;
  } else if (kinds.has('J')) {
    lead = `Joining your ${gameName} room (#${gameId}) 👋`;
  } else if (kinds.has('R')) {
    lead = `Updated ${gameName} lobby (#${gameId}) 👥`;
  } else if (kinds.has('C')) {
    lead = `Our ${gameName.toLowerCase()} game: quick chat 💬`;
  } else if (kinds.has('E')) {
    lead = `Our ${gameName.toLowerCase()} game: reaction ✨`;
  }
  return `${lead}\n${bundleText}`;
}
