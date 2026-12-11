import {
  createDefaultPrizeList,
  getEffectiveVoucherStatus,
  getExpiryCountdownText,
  MAX_PRIZES,
  type PrizeItem,
  type VoucherRecord,
} from './types';

const PRIZES_KEY = 'fog_prizes_v1';
const VOUCHERS_KEY = 'fog_vouchers_v1';

export function loadMyPrizes(): PrizeItem[] {
  try {
    const raw = localStorage.getItem(PRIZES_KEY);
    if (!raw) return createDefaultPrizeList();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return createDefaultPrizeList();
    return parsed
      .slice(0, MAX_PRIZES)
      .filter((p): p is PrizeItem => !!p && typeof p.title === 'string' && p.title.trim().length > 0);
  } catch {
    return createDefaultPrizeList();
  }
}

export function saveMyPrizes(prizes: PrizeItem[]): void {
  try {
    localStorage.setItem(PRIZES_KEY, JSON.stringify(prizes.slice(0, MAX_PRIZES)));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadVouchers(): VoucherRecord[] {
  try {
    const raw = localStorage.getItem(VOUCHERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as VoucherRecord[]).sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

export function saveVouchers(vouchers: VoucherRecord[]): void {
  try {
    localStorage.setItem(VOUCHERS_KEY, JSON.stringify(vouchers));
  } catch {
    // Ignore storage quota errors
  }
}

export function upsertVoucherRecord(next: VoucherRecord): VoucherRecord[] {
  const existing = loadVouchers();
  const idx = existing.findIndex((v) => v.voucherId === next.voucherId);
  const updated =
    idx === -1
      ? [next, ...existing]
      : existing.map((v, i) => (i === idx ? next : v));
  const sorted = updated.sort((a, b) => b.createdAt - a.createdAt);
  saveVouchers(sorted);
  return sorted;
}

export function clearVoucherStorage(): void {
  try {
    localStorage.removeItem(PRIZES_KEY);
    localStorage.removeItem(VOUCHERS_KEY);
  } catch {
    // Ignore
  }
}

export interface FriendMonthlyScore {
  friendName: string;
  wonThisMonth: number;
  owedThisMonth: number;
  redeemedThisMonth: number;
}

export interface FriendshipScoreboard {
  monthLabel: string;
  totalWonThisMonth: number;
  totalRedeemedThisMonth: number;
  redeemedStreak: number;
  friends: FriendMonthlyScore[];
}

export function computeFriendshipScoreboard(
  vouchers: VoucherRecord[],
  nowMs = Date.now()
): FriendshipScoreboard {
  const nowDate = new Date(nowMs);
  const monthPrefix = `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, '0')}`;
  const monthLabel = nowDate.toLocaleString(undefined, { month: 'long', year: 'numeric' });

  const valid = vouchers.filter((v) => getEffectiveVoucherStatus(v, nowMs) !== 'invalid');
  const thisMonth = valid.filter((v) => v.createdDate.startsWith(monthPrefix));

  let totalWonThisMonth = 0;
  let totalRedeemedThisMonth = 0;
  const friendMap = new Map<string, FriendMonthlyScore>();

  for (const v of thisMonth) {
    const peerName = v.direction === 'won' ? v.fromName : v.toName;
    const entry = friendMap.get(peerName) ?? {
      friendName: peerName,
      wonThisMonth: 0,
      owedThisMonth: 0,
      redeemedThisMonth: 0,
    };

    const eff = getEffectiveVoucherStatus(v, nowMs);
    if (v.direction === 'won') {
      totalWonThisMonth += 1;
      entry.wonThisMonth += 1;
    } else if (v.direction === 'owed') {
      entry.owedThisMonth += 1;
    }

    if (eff === 'redeemed' || eff === 'gifted_back') {
      totalRedeemedThisMonth += 1;
      entry.redeemedThisMonth += 1;
    }

    friendMap.set(peerName, entry);
  }

  // Redeemed streak: consecutive redeemed/gifted vouchers from newest settled/expired entries
  const settledOrExpired = [...valid]
    .map((v) => ({ v, eff: getEffectiveVoucherStatus(v, nowMs) }))
    .filter((x) => x.eff === 'redeemed' || x.eff === 'gifted_back' || x.eff === 'expired')
    .sort((a, b) => (b.v.redeemedAt ?? b.v.createdAt) - (a.v.redeemedAt ?? a.v.createdAt));

  let redeemedStreak = 0;
  for (const item of settledOrExpired) {
    if (item.eff === 'redeemed' || item.eff === 'gifted_back') {
      redeemedStreak += 1;
    } else {
      break;
    }
  }

  const friends = Array.from(friendMap.values()).sort(
    (a, b) => b.wonThisMonth + b.redeemedThisMonth - (a.wonThisMonth + a.redeemedThisMonth)
  );

  return {
    monthLabel,
    totalWonThisMonth,
    totalRedeemedThisMonth,
    redeemedStreak,
    friends,
  };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export async function exportVoucherTicketPng(
  voucher: VoucherRecord,
  options?: { localPhotoDataUrl?: string }
): Promise<void> {
  if (typeof document === 'undefined') return;

  const width = 920;
  const height = 420;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const effStatus = getEffectiveVoucherStatus(voucher);
  const accent =
    effStatus === 'redeemed'
      ? '#34D399'
      : effStatus === 'expired' || effStatus === 'invalid'
        ? '#F87171'
        : '#FBBF24';

  // Background
  ctx.fillStyle = '#0B0E14';
  ctx.fillRect(0, 0, width, height);

  // Ticket body
  drawRoundedRect(ctx, 24, 24, width - 48, height - 48, 28);
  ctx.fillStyle = '#131822';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = accent;
  ctx.stroke();

  // Ticket notches left/right
  ctx.fillStyle = '#0B0E14';
  ctx.beginPath();
  ctx.arc(24, height / 2, 22, -Math.PI / 2, Math.PI / 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(width - 24, height / 2, 22, Math.PI / 2, (3 * Math.PI) / 2);
  ctx.fill();

  // Perforated vertical divider
  ctx.save();
  ctx.setLineDash([8, 8]);
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(640, 48);
  ctx.lineTo(640, height - 48);
  ctx.stroke();
  ctx.restore();

  // Header label
  ctx.fillStyle = accent;
  ctx.font = 'bold 18px system-ui, -apple-system, sans-serif';
  ctx.fillText("WINNER'S VOUCHER · BESTIE BASH", 62, 74);

  // Prize badge (custom emblem for KitKat / Jewellery / Car toys, or emoji)
  const cleanTitle = voucher.prizeTitle.toLowerCase();
  const isKitKat = /kit\s*kat/.test(cleanTitle) || voucher.prizeEmoji === '🍫';
  const isJewel =
    /jewel|ring|necklace|diamond|bracelet/.test(cleanTitle) ||
    voucher.prizeEmoji === '💍' ||
    voucher.prizeEmoji === '💎';
  const isCarToy =
    /car\s*toy|cartoy|toy\s*car/.test(cleanTitle) ||
    voucher.prizeEmoji === '🏎️' ||
    voucher.prizeEmoji === '🚗';

  if (isKitKat) {
    drawRoundedRect(ctx, 60, 108, 82, 82, 18);
    ctx.fillStyle = '#DC2626';
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    drawRoundedRect(ctx, 68, 122, 66, 54, 10);
    ctx.fill();
    ctx.fillStyle = '#B91C1C';
    drawRoundedRect(ctx, 73, 127, 56, 44, 8);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(101, 149, 23, 14, -0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#B91C1C';
    ctx.font = '900 15px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('KitKat', 101, 154);
    ctx.textAlign = 'left';
  } else if (isJewel) {
    drawRoundedRect(ctx, 60, 108, 82, 82, 18);
    ctx.fillStyle = '#1E1B4B';
    ctx.fill();
    ctx.strokeStyle = '#FBBF24';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(101, 160, 18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.moveTo(89, 124);
    ctx.lineTo(113, 124);
    ctx.lineTo(120, 134);
    ctx.lineTo(101, 148);
    ctx.lineTo(82, 134);
    ctx.closePath();
    ctx.fill();
  } else if (isCarToy) {
    drawRoundedRect(ctx, 60, 108, 82, 82, 18);
    ctx.fillStyle = '#0369A1';
    ctx.fill();
    ctx.fillStyle = '#EF4444';
    drawRoundedRect(ctx, 72, 142, 58, 22, 8);
    ctx.fill();
    ctx.fillStyle = '#BAE6FD';
    drawRoundedRect(ctx, 84, 130, 32, 14, 5);
    ctx.fill();
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(85, 165, 8, 0, Math.PI * 2);
    ctx.arc(117, 165, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#E2E8F0';
    ctx.beginPath();
    ctx.arc(85, 165, 3.5, 0, Math.PI * 2);
    ctx.arc(117, 165, 3.5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.font = '72px system-ui, -apple-system, sans-serif';
    ctx.fillText(voucher.prizeEmoji || '🎁', 60, 178);
  }

  // Prize title
  ctx.fillStyle = '#F8FAFC';
  ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
  ctx.fillText(voucher.prizeTitle.slice(0, 28), 160, 152);

  if (voucher.prizeNote) {
    ctx.fillStyle = '#94A3B8';
    ctx.font = '18px system-ui, -apple-system, sans-serif';
    ctx.fillText(voucher.prizeNote.slice(0, 46), 160, 186);
  }

  // Details row
  ctx.fillStyle = '#CBD5E1';
  ctx.font = '20px system-ui, -apple-system, sans-serif';
  const whoText =
    voucher.direction === 'won'
      ? `From: ${voucher.fromName}  →  For: ${voucher.toName}`
      : `From: ${voucher.fromName}  →  To: ${voucher.toName}`;
  ctx.fillText(whoText, 62, 256);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '18px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    `${voucher.gameName} (#${voucher.gameId})  ·  Won ${voucher.createdDate}`,
    62,
    296
  );
  ctx.fillText(
    `Expires ${voucher.expiryDate} (${getExpiryCountdownText(voucher.expiryDate)})`,
    62,
    330
  );

  // Safety note
  ctx.fillStyle = '#64748B';
  ctx.font = '14px system-ui, -apple-system, sans-serif';
  ctx.fillText('Promises between friends, not payments.', 62, 370);

  // Right stub: status + code
  const statusLabel =
    effStatus === 'invalid'
      ? 'INVALID'
      : effStatus === 'redeemed'
        ? 'REDEEMED'
        : effStatus === 'gifted_back'
          ? 'GIFTED BACK'
          : effStatus === 'expired'
            ? 'EXPIRED'
            : 'UNUSED';

  ctx.fillStyle = accent;
  ctx.font = 'bold 28px system-ui, -apple-system, sans-serif';
  ctx.fillText(statusLabel, 672, 130);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '16px system-ui, -apple-system, sans-serif';
  ctx.fillText('VOUCHER CODE', 672, 194);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = 'bold 22px monospace';
  ctx.fillText(voucher.voucherId, 672, 228);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '14px monospace';
  ctx.fillText(`SIG: ${voucher.sig}`, 672, 260);

  if (options?.localPhotoDataUrl && options.localPhotoDataUrl.startsWith('data:image/')) {
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Image load failed'));
        el.src = options.localPhotoDataUrl!;
      });
      const cx = 702;
      const cy = 330;
      const r = 28;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(img, cx - r, cy - r, r * 2, r * 2);
      ctx.restore();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#CBD5E1';
      ctx.font = '14px system-ui, -apple-system, sans-serif';
      ctx.fillText(voucher.direction === 'won' ? 'Winner' : 'Sender', 742, 335);
    } catch {
      // Ignore invalid photo data URL on PNG export
    }
  }

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) return;

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `voucher-${voucher.voucherId}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 2500);
}
