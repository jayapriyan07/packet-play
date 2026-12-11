import { Check, Gift, Sparkles, X } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { playScratchTickSound, playVoucherWinSound, triggerVibration } from '../sound';
import {
  pickSurprisePrizeDeterministic,
  type PrizeItem,
  type VoucherMode,
  type VoucherRecord,
} from '../vouchers/types';
import { PrizeLogoBadge } from './PrizeLogoBadge';

export interface LoserVoucherTarget {
  fromSlot: number;
  fromName: string;
  prizes: PrizeItem[];
  alreadyClaimedVoucher?: VoucherRecord;
}

interface VoucherRewardModalProps {
  open: boolean;
  gameId: string;
  gameName: string;
  boardKey: string;
  toSlot: number;
  toName: string;
  mode: VoucherMode;
  sharedSeed: number;
  targets: LoserVoucherTarget[];
  soundEnabled: boolean;
  reduceEffects: boolean;
  onClaimVoucher: (
    fromSlot: number,
    prize: PrizeItem
  ) => Promise<{ voucher: VoucherRecord; packetRaw?: string }>;
  onOpenWallet: () => void;
  onClose: () => void;
}

const CONFETTI_COLORS = ['#FBBF24', '#34D399', '#38BDF8', '#FB7185', '#A78BFA'];

export const VoucherRewardModal: React.FC<VoucherRewardModalProps> = ({
  open,
  gameId,
  gameName,
  boardKey,
  toSlot,
  mode,
  sharedSeed,
  targets,
  soundEnabled,
  reduceEffects,
  onClaimVoucher,
  onOpenWallet,
  onClose,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [selectedPrizeBySlot, setSelectedPrizeBySlot] = useState<Record<number, PrizeItem>>({});
  const [revealedBySlot, setRevealedBySlot] = useState<Record<number, VoucherRecord>>({});
  const [scratchedPct, setScratchedPct] = useState(0);
  const [claiming, setClaiming] = useState(false);
  const [showConfetti, setShowConfetti] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);
  const lastSoundRef = useRef(0);
  const claimedLockRef = useRef(false);

  const activeTarget = targets[activeIndex] ?? targets[0];

  useEffect(() => {
    if (!open) return;
    setActiveIndex(0);
    setRevealedBySlot({});
    setSelectedPrizeBySlot({});
    setScratchedPct(0);
    claimedLockRef.current = false;
    playVoucherWinSound(soundEnabled);
    if (!reduceEffects) {
      triggerVibration([45, 35, 90]);
      setShowConfetti(true);
      const t = window.setTimeout(() => setShowConfetti(false), 2600);
      return () => window.clearTimeout(t);
    }
  }, [open, boardKey, soundEnabled, reduceEffects]);

  // Reset scratch state when switching loser tabs
  useEffect(() => {
    setScratchedPct(0);
    claimedLockRef.current = false;
  }, [activeIndex]);

  const resolvedPrize: PrizeItem | null = (() => {
    if (!activeTarget) return null;
    const existingClaim =
      revealedBySlot[activeTarget.fromSlot] ?? activeTarget.alreadyClaimedVoucher;
    if (existingClaim) {
      return {
        id: existingClaim.voucherId,
        emoji: existingClaim.prizeEmoji,
        title: existingClaim.prizeTitle,
        note: existingClaim.prizeNote,
      };
    }
    if (mode === 'surprise') {
      return pickSurprisePrizeDeterministic(
        activeTarget.prizes,
        sharedSeed,
        `${gameId}:${boardKey}:${activeTarget.fromSlot}:${toSlot}`
      );
    }
    return selectedPrizeBySlot[activeTarget.fromSlot] ?? null;
  })();

  const claimedRecord = activeTarget
    ? revealedBySlot[activeTarget.fromSlot] ?? activeTarget.alreadyClaimedVoucher ?? null
    : null;

  const finishReveal = async () => {
    if (!activeTarget || !resolvedPrize || claimedRecord || claimedLockRef.current) return;
    claimedLockRef.current = true;
    setClaiming(true);
    try {
      const res = await onClaimVoucher(activeTarget.fromSlot, resolvedPrize);
      setRevealedBySlot((prev) => ({ ...prev, [activeTarget.fromSlot]: res.voucher }));
      playVoucherWinSound(soundEnabled);
      if (!reduceEffects) {
        triggerVibration([50, 30, 110]);
        setShowConfetti(true);
        window.setTimeout(() => setShowConfetti(false), 2400);
      }
    } finally {
      setClaiming(false);
    }
  };

  // Draw metallic scratch-off foil onto canvas whenever an unrevealed prize is ready
  useEffect(() => {
    if (!open || !resolvedPrize || claimedRecord) return;
    if (reduceEffects) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.globalCompositeOperation = 'source-over';

    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#F59E0B');
    grad.addColorStop(0.5, '#FCD34D');
    grad.addColorStop(1, '#D97706');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle sparkle stripes
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 2;
    for (let x = -h; x < w + h; x += 22) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + h, h);
      ctx.stroke();
    }

    ctx.fillStyle = '#0B0E14';
    ctx.font = 'bold 16px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SCRATCH HERE TO REVEAL', w / 2, h / 2 - 4);
    ctx.font = '12px system-ui, -apple-system, sans-serif';
    ctx.fillText('Swipe or rub with your finger', w / 2, h / 2 + 18);
  }, [open, resolvedPrize?.id, claimedRecord, activeTarget?.fromSlot, reduceEffects]);

  if (!open || !activeTarget) return null;

  const scratchAtClientPoint = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas || claimedRecord) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * canvas.width;
    const y = ((clientY - rect.top) / rect.height) * canvas.height;

    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.arc(x, y, 26, 0, Math.PI * 2);
    ctx.fill();

    const now = Date.now();
    if (now - lastSoundRef.current > 95) {
      lastSoundRef.current = now;
      playScratchTickSound(soundEnabled);
    }

    // Estimate cleared ratio efficiently by sampling every 6th pixel
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let total = 0;
    let cleared = 0;
    for (let i = 3; i < img.length; i += 24) {
      total += 1;
      if (img[i] < 40) cleared += 1;
    }
    const pct = total > 0 ? Math.round((cleared / total) * 100) : 0;
    setScratchedPct(pct);
    if (pct >= 42) {
      void finishReveal();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="You won a voucher"
    >
      {/* Lightweight celebratory confetti */}
      {showConfetti && !reduceEffects && (
        <div className="pointer-events-none fixed inset-0 overflow-hidden z-50" aria-hidden="true">
          {Array.from({ length: 24 }).map((_, idx) => {
            const left = `${(idx * 4.1 + (idx % 3) * 2) % 98}%`;
            const delay = `${(idx % 6) * 0.08}s`;
            const color = CONFETTI_COLORS[idx % CONFETTI_COLORS.length];
            return (
              <span
                key={idx}
                className="absolute top-0 w-2.5 h-3.5 rounded-sm animate-bounce"
                style={{
                  left,
                  backgroundColor: color,
                  transform: `translateY(${18 + (idx % 5) * 45}px) rotate(${idx * 25}deg)`,
                  animationDelay: delay,
                  opacity: 0.9,
                }}
              />
            );
          })}
        </div>
      )}

      <div className="w-full max-w-md rounded-2xl fog-card border-amber-500/45 dark:border-amber-400/35 p-5 space-y-4 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400 text-xs font-bold uppercase tracking-wider">
              <Sparkles className="w-4 h-4" />
              {gameName} · #{gameId}
            </div>
            <h2 className="text-xl font-bold fog-text mt-1">
              You won a voucher!
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close voucher modal"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl fog-text-muted hover:text-[var(--fog-text)] hover:bg-black/5 dark:hover:bg-white/5"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Multi-loser selector tabs when multiple losers owe a voucher */}
        {targets.length > 1 && (
          <div className="flex flex-wrap gap-2">
            {targets.map((t, idx) => {
              const done = !!(revealedBySlot[t.fromSlot] ?? t.alreadyClaimedVoucher);
              const active = idx === activeIndex;
              return (
                <button
                  key={t.fromSlot}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                    active
                      ? 'bg-amber-400/15 border-amber-500 dark:border-amber-400 text-amber-700 dark:text-amber-300'
                      : 'fog-subcard fog-text-secondary hover:border-amber-500/40 dark:hover:border-white/25'
                  }`}
                >
                  {done && <Check className="w-3.5 h-3.5 text-emerald-500 dark:text-emerald-400" />}
                  From {t.fromName}
                </button>
              );
            })}
          </div>
        )}

        <div className="text-xs fog-text-muted">
          {mode === 'surprise'
            ? `Surprise mode · Picked from ${activeTarget.fromName}'s list with the shared room seed`
            : `Choose mode · Pick 1 prize offered by ${activeTarget.fromName}`}
        </div>

        {/* Step 1 in Choose mode: pick from loser's prize list */}
        {mode === 'choose' && !claimedRecord && !resolvedPrize && (
          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {activeTarget.prizes.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() =>
                  setSelectedPrizeBySlot((prev) => ({
                    ...prev,
                    [activeTarget.fromSlot]: item,
                  }))
                }
                className="w-full rounded-xl fog-subcard p-3.5 text-left flex items-center justify-between gap-3 hover:border-amber-500/60 transition-colors"
              >
                <span className="flex items-center gap-3 min-w-0">
                  <PrizeLogoBadge emoji={item.emoji} title={item.title} size="md" />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold fog-text truncate">
                      {item.title}
                    </span>
                    {item.note && (
                      <span className="block text-xs fog-text-muted truncate mt-0.5">
                        {item.note}
                      </span>
                    )}
                  </span>
                </span>
                <span className="text-xs font-semibold text-amber-600 dark:text-amber-400 shrink-0">Pick</span>
              </button>
            ))}
          </div>
        )}

        {/* Interactive Scratch Card / Revealed Voucher */}
        {resolvedPrize && (
          <div className="space-y-3">
            {mode === 'choose' && !claimedRecord && (
              <div className="flex items-center justify-between text-xs">
                <span className="fog-text-secondary">
                  Selected: <strong>{resolvedPrize.title}</strong>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedPrizeBySlot((prev) => {
                      const copy = { ...prev };
                      delete copy[activeTarget.fromSlot];
                      return copy;
                    })
                  }
                  className="text-amber-600 dark:text-amber-400 hover:underline font-medium"
                >
                  Change pick
                </button>
              </div>
            )}

            <div className="relative rounded-2xl overflow-hidden border-2 border-amber-500/55 dark:border-amber-400/50 fog-subcard min-h-[168px] flex items-center justify-center p-5 select-none">
              {/* Revealed Ticket Surface underneath foil */}
              <div className="text-center space-y-1.5">
                <div className="flex justify-center">
                  <PrizeLogoBadge emoji={resolvedPrize.emoji} title={resolvedPrize.title} size="lg" />
                </div>
                <div className="text-lg font-bold fog-text pt-1">
                  {resolvedPrize.title}
                </div>
                {resolvedPrize.note && (
                  <p className="text-xs fog-text-muted">{resolvedPrize.note}</p>
                )}
                <div className="text-xs text-emerald-600 dark:text-emerald-400 font-medium pt-1">
                  From {activeTarget.fromName}
                  {claimedRecord ? ` · Saved (${claimedRecord.expiryDate})` : ''}
                </div>
              </div>

              {/* Foil Canvas overlay until claimed */}
              {!claimedRecord && !reduceEffects && (
                <canvas
                  ref={canvasRef}
                  width={360}
                  height={168}
                  onPointerDown={(e) => {
                    isDrawingRef.current = true;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    scratchAtClientPoint(e.clientX, e.clientY);
                  }}
                  onPointerMove={(e) => {
                    if (!isDrawingRef.current) return;
                    scratchAtClientPoint(e.clientX, e.clientY);
                  }}
                  onPointerUp={() => {
                    isDrawingRef.current = false;
                  }}
                  onPointerCancel={() => {
                    isDrawingRef.current = false;
                  }}
                  className="absolute inset-0 w-full h-full touch-none cursor-crosshair"
                />
              )}
            </div>

            {!claimedRecord ? (
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs fog-text-muted tabular-nums">
                  {reduceEffects
                    ? 'Tap below to claim voucher'
                    : `Scratched ${scratchedPct}%`}
                </span>
                <button
                  type="button"
                  disabled={claiming}
                  onClick={() => void finishReveal()}
                  className="min-h-[44px] px-4 rounded-xl bg-amber-400 text-[#0B0E14] text-xs font-semibold hover:bg-amber-300 transition-colors"
                >
                  {claiming ? 'Saving...' : 'Reveal & Claim Voucher'}
                </button>
              </div>
            ) : (
              <div className="rounded-xl bg-emerald-500/12 border border-emerald-500/35 px-4 py-3 text-xs text-emerald-800 dark:text-emerald-200 space-y-1">
                <div className="font-semibold flex items-center gap-1.5">
                  <Gift className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  Voucher saved to your wallet!
                </div>
                <p className="opacity-85">
                  {targets.length > 1
                    ? 'A voucher packet was queued in Send to Friend for your friend to save.'
                    : 'Share the queued V packet below so your friend receives this voucher too.'}
                </p>
              </div>
            )}
          </div>
        )}

        <div className="flex gap-2.5 pt-1">
          <button
            type="button"
            onClick={onOpenWallet}
            className="flex-1 min-h-[46px] px-4 rounded-xl fog-btn-secondary text-xs sm:text-sm font-semibold"
          >
            Open My Vouchers
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[46px] px-5 rounded-xl bg-amber-400 text-[#0B0E14] text-xs sm:text-sm font-semibold hover:bg-amber-300"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
