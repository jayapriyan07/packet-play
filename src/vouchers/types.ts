export const MAX_PRIZES = 8;
export const DEFAULT_VOUCHER_EXPIRY_DAYS = 30;

export type VoucherMode = 'choose' | 'surprise';
export type VoucherMultiRule = 'each_loser' | 'last_place';
export type VoucherStatus = 'unused' | 'redeemed' | 'expired' | 'invalid' | 'gifted_back';

export interface PrizeItem {
  id: string;
  emoji: string;
  title: string;
  note?: string;
}

export interface RoomVoucherConfig {
  paused: boolean;
  mode: VoucherMode;
  expiryDays: number;
  multiRule: VoucherMultiRule;
  seed: number;
}

export const DEFAULT_ROOM_VOUCHER_CONFIG: RoomVoucherConfig = {
  paused: false,
  mode: 'choose',
  expiryDays: DEFAULT_VOUCHER_EXPIRY_DAYS,
  multiRule: 'each_loser',
  seed: 135792468,
};

export interface VoucherRecord {
  voucherId: string;
  gameId: string;
  gameTypeId: string;
  gameName: string;
  boardKey: string; // e.g. "match" or "board-1"
  fromSlot: number;
  fromName: string;
  toSlot: number;
  toName: string;
  direction: 'won' | 'owed' | 'observer';
  prizeTitle: string;
  prizeEmoji: string;
  prizeNote?: string;
  createdDate: string; // YYYY-MM-DD
  expiryDate: string;  // YYYY-MM-DD
  createdAt: number;
  sig: string;
  signatureValid: boolean;
  status: VoucherStatus;
  redeemedAt?: number;
  redeemActionPending?: {
    kind: 'extend_req' | 'swap_req';
    requestedAt: number;
    proposedEmoji?: string;
    proposedTitle?: string;
    proposedNote?: string;
  } | null;
}

export interface RoomPrizeSubmission {
  slot: number;
  paused: boolean;
  prizes: PrizeItem[];
  updatedAt: number;
}

export const SUGGESTED_PRIZES: Omit<PrizeItem, 'id'>[] = [
  { emoji: '🧋', title: 'Bubble tea treat', note: 'Your favorite flavor next hangout' },
  { emoji: '🍦', title: 'Ice cream', note: 'One scoop or cone on me' },
  { emoji: '🎬', title: 'Movie night', note: 'You pick the movie & snacks' },
  { emoji: '🍱', title: 'Lunch treat', note: 'Casual lunch spot of your choice' },
  { emoji: '🍫', title: 'KitKat treat', note: 'Crispy chocolate wafer break on me' },
  { emoji: '💍', title: 'Jewellery gift', note: 'A cute ring, bracelet, or charm pick' },
  { emoji: '🏎️', title: 'Car toy', note: 'A mini die-cast or pocket toy car' },
  { emoji: '🎮', title: 'Pick the next game', note: 'Winner picks what we play next' },
  { emoji: '✉️', title: 'A handwritten note', note: 'A thoughtful note or doodle' },
  { emoji: '☕', title: 'Coffee date', note: 'Morning coffee or tea catch-up' },
  { emoji: '🎵', title: 'Play any song I choose', note: 'DJ privilege for one full track' },
];

export const PRIZE_EMOJI_CHOICES = [
  '🧋', '🍦', '🎬', '🍱', '🍫', '💍', '🏎️', '🎮',
  '✉️', '☕', '🎵', '🍕', '🍰', '🏆', '💎', '🚗',
];

export function sanitizePrizeField(text: string, maxLen: number): string {
  return text
    .replace(/[\r\n|~^;]+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function createDefaultPrizeList(): PrizeItem[] {
  return SUGGESTED_PRIZES.slice(0, 7).map((p, idx) => ({
    id: `prize-def-${idx + 1}`,
    emoji: p.emoji,
    title: p.title,
    note: p.note,
  }));
}

/**
 * Compact encoding for P|gameId|seq|playerSlot|compact_prize_list
 * Format: [metaPrefix;]entry1^entry2...
 * Optional host room config prefix: cfg:paused,mode,expiryDays,multiRule,seed;
 * Each entry: emoji~title~note (base64url/URI-safe minimal escaping without |)
 */
export function encodeCompactPrizeList(params: {
  prizes: PrizeItem[];
  playerPaused?: boolean;
  hostConfig?: RoomVoucherConfig;
}): string {
  const cleanPrizes = params.prizes
    .slice(0, MAX_PRIZES)
    .map((p) => ({
      emoji: sanitizePrizeField(p.emoji || '🎁', 8) || '🎁',
      title: sanitizePrizeField(p.title, 36),
      note: sanitizePrizeField(p.note ?? '', 60),
    }))
    .filter((p) => p.title.length > 0);

  const cfgPart = params.hostConfig
    ? `cfg:${params.hostConfig.paused ? 1 : 0},${params.hostConfig.mode},${params.hostConfig.expiryDays},${params.hostConfig.multiRule},${params.hostConfig.seed >>> 0}`
    : `p:${params.playerPaused ? 1 : 0}`;

  const itemsPart = cleanPrizes
    .map((p) => `${encodeURIComponent(p.emoji)}~${encodeURIComponent(p.title)}~${encodeURIComponent(p.note)}`)
    .join('^');

  return `${cfgPart};${itemsPart}`;
}

export function decodeCompactPrizeList(compact: string): {
  prizes: PrizeItem[];
  playerPaused: boolean;
  hostConfig?: RoomVoucherConfig;
} | null {
  const semiIdx = compact.indexOf(';');
  if (semiIdx === -1) return null;

  const meta = compact.slice(0, semiIdx).trim();
  const body = compact.slice(semiIdx + 1).trim();

  let playerPaused = false;
  let hostConfig: RoomVoucherConfig | undefined;

  if (meta.startsWith('cfg:')) {
    const segs = meta.slice(4).split(',');
    if (segs.length >= 5) {
      const paused = segs[0] === '1';
      const mode: VoucherMode = segs[1] === 'surprise' ? 'surprise' : 'choose';
      const expiryDays = Math.max(1, Math.min(365, Number(segs[2]) || DEFAULT_VOUCHER_EXPIRY_DAYS));
      const multiRule: VoucherMultiRule = segs[3] === 'last_place' ? 'last_place' : 'each_loser';
      const seed = (Number(segs[4]) || 135792468) >>> 0;
      hostConfig = { paused, mode, expiryDays, multiRule, seed };
      playerPaused = paused;
    }
  } else if (meta.startsWith('p:')) {
    playerPaused = meta.slice(2) === '1';
  }

  const prizes: PrizeItem[] = [];
  if (body.length > 0) {
    const rawEntries = body.split('^');
    rawEntries.slice(0, MAX_PRIZES).forEach((entry, idx) => {
      const parts = entry.split('~');
      if (parts.length < 2) return;
      try {
        const emoji = decodeURIComponent(parts[0] || '🎁') || '🎁';
        const title = sanitizePrizeField(decodeURIComponent(parts[1] || ''), 36);
        const note = parts[2] ? sanitizePrizeField(decodeURIComponent(parts[2]), 60) : '';
        if (title) {
          prizes.push({
            id: `rp-${idx + 1}-${title.slice(0, 8)}`,
            emoji,
            title,
            note: note || undefined,
          });
        }
      } catch {
        // Ignore malformed entry
      }
    });
  }

  return { prizes, playerPaused, hostConfig };
}

export function formatIsoDate(ts = Date.now()): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addDaysToIsoDate(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return formatIsoDate(Date.now() + days * 86400000);
  const dt = new Date(y, m - 1, d + days);
  return formatIsoDate(dt.getTime());
}

export function parseIsoDateLocalMidnight(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return Date.now();
  return new Date(y, m - 1, d, 23, 59, 59, 999).getTime();
}

export function isVoucherExpired(voucher: Pick<VoucherRecord, 'expiryDate' | 'status'>, nowMs = Date.now()): boolean {
  if (voucher.status === 'redeemed' || voucher.status === 'invalid' || voucher.status === 'gifted_back') {
    return false;
  }
  return nowMs > parseIsoDateLocalMidnight(voucher.expiryDate);
}

export function getEffectiveVoucherStatus(voucher: VoucherRecord, nowMs = Date.now()): VoucherStatus {
  if (!voucher.signatureValid || voucher.status === 'invalid') return 'invalid';
  if (voucher.status === 'redeemed') return 'redeemed';
  if (voucher.status === 'gifted_back') return 'gifted_back';
  if (isVoucherExpired(voucher, nowMs)) return 'expired';
  return 'unused';
}

export function getExpiryCountdownText(expiryDate: string, nowMs = Date.now()): string {
  const [y, m, d] = expiryDate.split('-').map(Number);
  if (!y || !m || !d) return expiryDate;
  const nowD = new Date(nowMs);
  const todayStart = new Date(nowD.getFullYear(), nowD.getMonth(), nowD.getDate()).getTime();
  const expStart = new Date(y, m - 1, d).getTime();
  const diffDays = Math.round((expStart - todayStart) / 86400000);

  if (diffDays < 0) return `Expired ${Math.abs(diffDays)}d ago`;
  if (diffDays === 0) return 'Expires today';
  if (diffDays === 1) return '1 day left';
  return `${diffDays} days left`;
}

export function mulberry32Voucher(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString32(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function pickSurprisePrizeDeterministic(
  prizes: PrizeItem[],
  sharedSeed: number,
  saltKey: string
): PrizeItem | null {
  if (prizes.length === 0) return null;
  const combinedSeed = (sharedSeed ^ hashString32(saltKey)) >>> 0;
  const rng = mulberry32Voucher(combinedSeed);
  const idx = Math.floor(rng() * prizes.length);
  return prizes[idx] ?? prizes[0];
}
