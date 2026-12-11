import {
  ArrowLeftRight,
  CalendarPlus,
  Check,
  Copy,
  Download,
  Flame,
  Gift,
  HeartHandshake,
  QrCode,
  ScanLine,
  Sparkles,
  X,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { AvatarGlyph } from '../avatars';
import { playReceiveSound } from '../sound';
import type { GameSession } from '../storage';
import { computeFriendshipScoreboard, exportVoucherTicketPng } from '../vouchers/store';
import {
  getEffectiveVoucherStatus,
  getExpiryCountdownText,
  PRIZE_EMOJI_CHOICES,
  type PrizeItem,
  sanitizePrizeField,
  type VoucherRecord,
} from '../vouchers/types';
import { PrizeLogoBadge } from './PrizeLogoBadge';
import { QrScanModal, QrShowModal } from './QrModals';

interface VoucherWalletScreenProps {
  vouchers: VoucherRecord[];
  sessions?: GameSession[];
  localAvatarId?: string;
  localPhotoDataUrl?: string;
  soundEnabled: boolean;
  onUseAction: (
    voucher: VoucherRecord,
    action: 'redeem' | 'ext_req' | 'ext_ok' | 'gift' | 'swap_req' | 'swap_ok',
    proposedPrize?: Pick<PrizeItem, 'emoji' | 'title' | 'note'>
  ) => Promise<{ packetRaw?: string }>;
  onConfirmDoneByCode: (
    rawCode: string
  ) => Promise<{ ok: boolean; error?: string; voucher?: VoucherRecord }>;
  onOpenGame: (gameId: string) => void;
  onOpenMyPrizes: () => void;
  onBack: () => void;
}

export const VoucherWalletScreen: React.FC<VoucherWalletScreenProps> = ({
  vouchers,
  sessions = [],
  localAvatarId = 'fox',
  localPhotoDataUrl,
  soundEnabled,
  onUseAction,
  onConfirmDoneByCode,
  onOpenGame,
  onOpenMyPrizes,
  onBack,
}) => {
  const [tab, setTab] = useState<'won' | 'owed'>('won');
  const [redeemInput, setRedeemInput] = useState('');
  const [scanOpen, setScanOpen] = useState(false);
  const [qrModal, setQrModal] = useState<{
    title: string;
    subtitle: string;
    value: string;
  } | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [swapTarget, setSwapTarget] = useState<VoucherRecord | null>(null);
  const [swapEmoji, setSwapEmoji] = useState('🧋');
  const [swapTitle, setSwapTitle] = useState('');
  const [swapNote, setSwapNote] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const scoreboard = useMemo(() => computeFriendshipScoreboard(vouchers), [vouchers]);

  const wonList = useMemo(
    () => vouchers.filter((v) => v.direction === 'won'),
    [vouchers]
  );
  const owedList = useMemo(
    () => vouchers.filter((v) => v.direction === 'owed'),
    [vouchers]
  );

  const visibleList = tab === 'won' ? wonList : owedList;

  const handleConfirmCode = async (raw: string) => {
    const res = await onConfirmDoneByCode(raw);
    if (!res.ok) {
      setFeedback({ kind: 'err', text: res.error ?? 'Could not confirm voucher.' });
      return;
    }
    playReceiveSound(soundEnabled);
    setRedeemInput('');
    setFeedback({
      kind: 'ok',
      text: `Confirmed "${res.voucher?.prizeTitle ?? 'voucher'}" as redeemed! Send the queued X packet if playing remotely.`,
    });
  };

  const handleCopyCode = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((c) => (c === id ? null : c)), 1600);
    } catch {
      // Ignore clipboard restriction
    }
  };

  const statusMeta = (v: VoucherRecord) => {
    const eff = getEffectiveVoucherStatus(v);
    if (eff === 'invalid') {
      return { label: 'Invalid voucher', cls: 'text-rose-600 dark:text-rose-400 font-bold' };
    }
    if (eff === 'redeemed') {
      return { label: 'Redeemed', cls: 'text-emerald-600 dark:text-emerald-400 font-semibold' };
    }
    if (eff === 'gifted_back') {
      return { label: 'Gifted back', cls: 'text-sky-600 dark:text-sky-400 font-semibold' };
    }
    if (eff === 'expired') {
      return { label: 'Expired', cls: 'text-rose-600 dark:text-rose-300 font-semibold' };
    }
    return { label: 'Unused', cls: 'text-amber-600 dark:text-amber-400 font-semibold' };
  };

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold fog-text">My Vouchers</h1>
          <p className="text-sm fog-text-muted mt-0.5">
            Offline voucher wallet saved on this device.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenMyPrizes}
            className="min-h-[44px] px-3.5 rounded-xl fog-btn-secondary text-xs font-medium whitespace-nowrap"
          >
            My prizes
          </button>
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] px-4 rounded-xl fog-btn-secondary text-xs font-medium whitespace-nowrap"
          >
            Back
          </button>
        </div>
      </div>

      {/* Mandatory friendliness & no-pressure line */}
      <div className="rounded-2xl bg-teal-400/12 border border-teal-500/35 dark:border-teal-400/25 px-4 py-3 text-sm text-teal-900 dark:text-teal-100 leading-relaxed">
        Vouchers are for fun between friends. Nobody has to give anything they don&apos;t want to.
      </div>

      {/* Friendship Scoreboard */}
      <section className="rounded-2xl fog-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <HeartHandshake className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            <div>
              <h2 className="text-sm font-semibold fog-text">Friendship Scoreboard</h2>
              <p className="text-xs fog-text-muted">{scoreboard.monthLabel}</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 text-xs font-bold text-amber-700 dark:text-amber-300 tabular-nums">
            <Flame className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            Redeemed streak: {scoreboard.redeemedStreak}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-xl fog-subcard p-3">
            <div className="text-[11px] fog-text-muted">Won this month</div>
            <div className="text-xl font-bold text-amber-600 dark:text-amber-400 tabular-nums mt-0.5">
              {scoreboard.totalWonThisMonth}
            </div>
          </div>
          <div className="rounded-xl fog-subcard p-3">
            <div className="text-[11px] fog-text-muted">Redeemed</div>
            <div className="text-xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
              {scoreboard.totalRedeemedThisMonth}
            </div>
          </div>
          <div className="rounded-xl fog-subcard p-3">
            <div className="text-[11px] fog-text-muted">Streak</div>
            <div className="text-xl font-bold text-sky-600 dark:text-sky-400 tabular-nums mt-0.5">
              {scoreboard.redeemedStreak}
            </div>
          </div>
        </div>

        {scoreboard.friends.length > 0 && (
          <div className="divide-y divide-[var(--fog-border)] pt-1">
            {scoreboard.friends.map((f) => {
              const matchedSlot = sessions
                .flatMap((s) => s.roster)
                .find(
                  (r) =>
                    !r.isLocal &&
                    r.name.trim().toLowerCase() === f.friendName.trim().toLowerCase() &&
                    (r.photoDataUrl || r.avatarId)
                );
              return (
                <div
                  key={f.friendName}
                  className="py-2 flex items-center justify-between text-xs gap-3"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <AvatarGlyph
                      avatarId={matchedSlot?.avatarId ?? 'owl'}
                      photoDataUrl={matchedSlot?.photoDataUrl}
                      alt={f.friendName}
                      size="xs"
                    />
                    <span className="font-semibold fog-text truncate">{f.friendName}</span>
                  </div>
                  <span className="fog-text-muted tabular-nums shrink-0">
                    {f.wonThisMonth} won · {f.owedThisMonth} owed · {f.redeemedThisMonth} redeemed
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {feedback && (
        <div
          className={`rounded-xl px-4 py-3 text-sm border flex items-center justify-between gap-3 ${
            feedback.kind === 'err'
              ? 'bg-rose-500/12 border-rose-500/35 text-rose-700 dark:text-rose-200'
              : 'bg-emerald-500/12 border-emerald-500/35 text-emerald-800 dark:text-emerald-200'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-medium opacity-80 hover:opacity-100 shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Tabs: Won vs Owed */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => setTab('won')}
          className={`min-h-[48px] rounded-xl border text-sm font-semibold flex items-center justify-center gap-2 transition-colors ${
            tab === 'won'
              ? 'bg-amber-400 text-[#0B0E14] border-amber-400'
              : 'fog-card fog-text-secondary hover:border-amber-500/40 dark:hover:border-white/25'
          }`}
        >
          <Sparkles className="w-4 h-4" />
          Won ({wonList.length})
        </button>

        <button
          type="button"
          onClick={() => setTab('owed')}
          className={`min-h-[48px] rounded-xl border text-sm font-semibold flex items-center justify-center gap-2 transition-colors ${
            tab === 'owed'
              ? 'bg-teal-400 text-[#0B0E14] border-teal-400'
              : 'fog-card fog-text-secondary hover:border-teal-500/40 dark:hover:border-white/25'
          }`}
        >
          <Gift className="w-4 h-4" />
          Owed ({owedList.length})
        </button>
      </div>

      {/* Confirm Done Scanner/Code Box on Owed tab */}
      {tab === 'owed' && (
        <section className="rounded-2xl fog-card p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold fog-text">Confirm Voucher Done</h2>
              <p className="text-xs fog-text-muted">
                Scan the winner&apos;s Use Voucher QR code or paste their voucher code
              </p>
            </div>
            <button
              type="button"
              onClick={() => setScanOpen(true)}
              className="min-h-[44px] px-3.5 rounded-xl fog-btn-secondary text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <ScanLine className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              Scan QR
            </button>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={redeemInput}
              onChange={(e) => setRedeemInput(e.target.value)}
              placeholder="Paste USE|... or voucher code"
              className="flex-1 min-h-[46px] rounded-xl fog-input px-3.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-teal-400"
            />
            <button
              type="button"
              disabled={!redeemInput.trim()}
              onClick={() => void handleConfirmCode(redeemInput)}
              className="min-h-[46px] px-4 rounded-xl bg-teal-400 text-[#0B0E14] font-semibold text-xs sm:text-sm hover:bg-teal-300 disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              Confirm done
            </button>
          </div>
        </section>
      )}

      {/* Voucher Ticket List */}
      {visibleList.length === 0 ? (
        <div className="rounded-2xl fog-card p-8 text-center space-y-2">
          <p className="text-base font-semibold fog-text">
            {tab === 'won' ? 'No won vouchers yet' : 'No vouchers owed'}
          </p>
          <p className="text-xs fog-text-muted max-w-sm mx-auto">
            {tab === 'won'
              ? 'Win a game or board with vouchers enabled to reveal a scratch-card prize.'
              : 'When you owe a friend a treat from a finished match, it appears here so you never forget.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {visibleList.map((v) => {
            const eff = getEffectiveVoucherStatus(v);
            const meta = statusMeta(v);
            const countdown = getExpiryCountdownText(v.expiryDate);
            const isUnusedOrExpired = eff === 'unused' || eff === 'expired';

            return (
              <article
                key={v.voucherId}
                className={`rounded-2xl fog-card p-4 sm:p-5 space-y-3.5 ${
                  eff === 'invalid'
                    ? 'border-rose-500/50'
                    : eff === 'redeemed'
                      ? 'border-emerald-500/35'
                      : ''
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="w-12 h-12 rounded-xl fog-subcard flex items-center justify-center text-2xl shrink-0">
                      <PrizeLogoBadge emoji={v.prizeEmoji || '🎁'} title={v.prizeTitle} size="md" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-base font-bold fog-text truncate">
                        {v.prizeTitle}
                      </h3>
                      {v.prizeNote && (
                        <p className="text-xs fog-text-muted mt-0.5">{v.prizeNote}</p>
                      )}
                      {(() => {
                        const room = sessions.find((s) => s.gameId === v.gameId);
                        const friendSlotNum = v.direction === 'won' ? v.fromSlot : v.toSlot;
                        const friendSlot = room?.roster.find((r) => r.slot === friendSlotNum);
                        const friendName = v.direction === 'won' ? v.fromName : v.toName;
                        return (
                          <div className="text-xs fog-text-secondary mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="inline-flex items-center gap-1.5">
                              <AvatarGlyph
                                avatarId={localAvatarId}
                                photoDataUrl={localPhotoDataUrl}
                                alt="You"
                                size="xs"
                              />
                              <span>{v.direction === 'won' ? 'Won by you' : 'From you'}</span>
                            </span>
                            <span className="fog-text-muted" aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1.5">
                              <AvatarGlyph
                                avatarId={friendSlot?.avatarId ?? 'owl'}
                                photoDataUrl={friendSlot?.photoDataUrl}
                                alt={friendName}
                                size="xs"
                              />
                              <span>
                                {v.direction === 'won' ? `From ${v.fromName}` : `Owed to ${v.toName}`}
                              </span>
                            </span>
                            <span className="fog-text-muted" aria-hidden="true">·</span>
                            <button
                              type="button"
                              onClick={() => onOpenGame(v.gameId)}
                              className="text-amber-600 dark:text-amber-400 hover:underline font-medium"
                            >
                              {v.gameName} #{v.gameId}
                            </button>
                          </div>
                        );
                      })()}
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className={`text-xs ${meta.cls}`}>{meta.label}</div>
                    <div className="text-[11px] fog-text-muted mt-0.5 tabular-nums">
                      Won {v.createdDate}
                    </div>
                    {eff !== 'redeemed' && eff !== 'gifted_back' && eff !== 'invalid' && (
                      <div className="text-[11px] fog-text-muted mt-0.5 tabular-nums">
                        {countdown}
                      </div>
                    )}
                  </div>
                </div>

                {/* Pending extend or swap notice */}
                {v.redeemActionPending && (
                  <div className="rounded-xl bg-amber-400/12 border border-amber-500/35 dark:border-amber-400/25 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-100">
                    <span>
                      {v.redeemActionPending.kind === 'extend_req'
                        ? 'Extension requested: +7 days'
                        : `Swap proposed: ${v.redeemActionPending.proposedEmoji ?? '🎁'} ${v.redeemActionPending.proposedTitle ?? ''}`}
                    </span>

                    {v.direction === 'owed' && eff !== 'invalid' && (
                      <button
                        type="button"
                        onClick={() =>
                          void onUseAction(
                            v,
                            v.redeemActionPending!.kind === 'extend_req' ? 'ext_ok' : 'swap_ok'
                          ).then(() =>
                            setFeedback({
                              kind: 'ok',
                              text:
                                v.redeemActionPending!.kind === 'extend_req'
                                  ? 'Extended voucher by +7 days! Share the queued X packet in the room.'
                                  : 'Approved prize swap! Share the queued X packet in the room.',
                            })
                          )
                        }
                        className="min-h-[36px] px-3 rounded-lg bg-amber-400 text-[#0B0E14] font-semibold"
                      >
                        {v.redeemActionPending.kind === 'extend_req'
                          ? 'Agree (+7 days)'
                          : 'Agree to swap'}
                      </button>
                    )}
                  </div>
                )}

                {/* Ticket Footer Code + Primary Actions */}
                <div className="pt-2.5 border-t border-dashed border-[var(--fog-border-strong)] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[11px] font-mono fog-text-muted">
                    <span className="select-all">{v.voucherId}</span>
                    <button
                      type="button"
                      onClick={() => void handleCopyCode(v.voucherId, `USE|${v.gameId}|${v.voucherId}|${v.sig}`)}
                      className="fog-text-muted hover:text-[var(--fog-text)] inline-flex items-center gap-1"
                    >
                      {copiedId === v.voucherId ? (
                        <Check className="w-3.5 h-3.5 text-emerald-500 dark:text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      {copiedId === v.voucherId ? 'Copied' : 'Code'}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {v.direction === 'won' && eff === 'unused' && (
                      <button
                        type="button"
                        onClick={() =>
                          setQrModal({
                            title: `Use Voucher: ${v.prizeTitle}`,
                            subtitle: `Show this QR to ${v.fromName} so they tap Confirm done`,
                            value: `USE|${v.gameId}|${v.voucherId}|${v.sig}`,
                          })
                        }
                        className="min-h-[40px] px-3 rounded-xl bg-amber-400 text-[#0B0E14] text-xs font-semibold flex items-center gap-1.5 hover:bg-amber-300"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        Use voucher
                      </button>
                    )}

                    {v.direction === 'owed' && isUnusedOrExpired && (
                      <button
                        type="button"
                        onClick={() =>
                          void onUseAction(v, 'redeem').then(() => {
                            playReceiveSound(soundEnabled);
                            setFeedback({
                              kind: 'ok',
                              text: `"${v.prizeTitle}" marked redeemed! Share the queued X packet in #${v.gameId}.`,
                            });
                          })
                        }
                        className="min-h-[40px] px-3 rounded-xl bg-teal-400 text-[#0B0E14] text-xs font-semibold flex items-center gap-1.5 hover:bg-teal-300"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Confirm done
                      </button>
                    )}

                    {v.direction === 'won' && isUnusedOrExpired && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            void onUseAction(v, 'ext_req').then(() =>
                              setFeedback({
                                kind: 'ok',
                                text: `Requested +7 day extension. Send the queued X packet to ${v.fromName}.`,
                              })
                            )
                          }
                          className="min-h-[40px] px-2.5 rounded-xl fog-btn-secondary text-xs flex items-center gap-1"
                        >
                          <CalendarPlus className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                          Extend
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setSwapTarget(v);
                            setSwapEmoji(v.prizeEmoji || '🎁');
                            setSwapTitle(v.prizeTitle);
                            setSwapNote(v.prizeNote ?? '');
                          }}
                          className="min-h-[40px] px-2.5 rounded-xl fog-btn-secondary text-xs flex items-center gap-1"
                        >
                          <ArrowLeftRight className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                          Swap
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            void onUseAction(v, 'gift').then(() =>
                              setFeedback({
                                kind: 'ok',
                                text: `Gifted voucher back to ${v.fromName}!`,
                              })
                            )
                          }
                          className="min-h-[40px] px-2.5 rounded-xl fog-btn-secondary text-xs flex items-center gap-1"
                        >
                          <Gift className="w-3.5 h-3.5 text-pink-600 dark:text-pink-400" />
                          Gift back
                        </button>
                      </>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        void exportVoucherTicketPng(v, {
                          localPhotoDataUrl,
                        })
                      }
                      title="Export ticket as PNG"
                      className="min-h-[40px] px-2.5 rounded-xl fog-btn-secondary text-xs flex items-center gap-1"
                    >
                      <Download className="w-3.5 h-3.5" />
                      PNG
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setQrModal({
                          title: `Voucher QR · ${v.prizeTitle}`,
                          subtitle: `Code ${v.voucherId}`,
                          value: `USE|${v.gameId}|${v.voucherId}|${v.sig}`,
                        })
                      }
                      aria-label="Share voucher as QR"
                      className="min-h-[40px] px-2.5 rounded-xl fog-btn-secondary text-xs flex items-center gap-1"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      QR
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Swap prize dialog */}
      {swapTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Swap prize"
        >
          <div className="w-full max-w-sm rounded-2xl fog-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold fog-text">Swap Prize</h3>
              <button
                type="button"
                onClick={() => setSwapTarget(null)}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl fog-text-muted hover:text-[var(--fog-text)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-8 gap-1">
              {PRIZE_EMOJI_CHOICES.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => setSwapEmoji(em)}
                  className={`h-9 rounded-lg text-lg flex items-center justify-center ${
                    swapEmoji === em ? 'bg-amber-400/20 ring-1 ring-amber-400' : 'hover:bg-black/5 dark:hover:bg-white/10'
                  }`}
                >
                  <PrizeLogoBadge emoji={em} size="sm" />
                </button>
              ))}
            </div>

            <input
              type="text"
              maxLength={36}
              value={swapTitle}
              onChange={(e) => setSwapTitle(e.target.value)}
              placeholder="New prize title"
              className="w-full min-h-[46px] rounded-xl fog-input px-3.5 text-sm"
            />

            <input
              type="text"
              maxLength={60}
              value={swapNote}
              onChange={(e) => setSwapNote(e.target.value)}
              placeholder="Short note (optional)"
              className="w-full min-h-[44px] rounded-xl fog-input px-3.5 text-sm"
            />

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setSwapTarget(null)}
                className="min-h-[44px] px-4 rounded-xl fog-btn-secondary text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!sanitizePrizeField(swapTitle, 36)}
                onClick={() => {
                  const target = swapTarget;
                  setSwapTarget(null);
                  void onUseAction(target, 'swap_req', {
                    emoji: swapEmoji,
                    title: sanitizePrizeField(swapTitle, 36),
                    note: sanitizePrizeField(swapNote, 60) || undefined,
                  }).then(() =>
                    setFeedback({
                      kind: 'ok',
                      text: `Sent swap proposal to ${target.fromName}. Share the queued X packet in #${target.gameId}.`,
                    })
                  );
                }}
                className="flex-1 min-h-[44px] px-4 rounded-xl bg-amber-400 text-[#0B0E14] text-xs font-semibold hover:bg-amber-300"
              >
                Propose Swap
              </button>
            </div>
          </div>
        </div>
      )}

      <QrShowModal
        open={!!qrModal}
        title={qrModal?.title ?? ''}
        subtitle={qrModal?.subtitle}
        value={qrModal?.value ?? ''}
        onClose={() => setQrModal(null)}
      />

      <QrScanModal
        open={scanOpen}
        onDetected={(raw) => {
          setScanOpen(false);
          void handleConfirmCode(raw);
        }}
        onClose={() => setScanOpen(false)}
      />
    </div>
  );
};
