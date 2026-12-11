import {
  Camera,
  Check,
  Copy,
  Lock,
  Play,
  QrCode,
  ScanLine,
  ShieldAlert,
  Smartphone,
  Unlock,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { AvatarGlyph } from '../avatars';
import { FriendPhotoModal } from './FriendPhotoModal';
import { GameRulesCard } from './GameRulesCard';
import { getGamePlugin } from '../games/registry';
import { SLOT_APPEARANCES } from '../games/types';
import { buildSmsHref } from '../packet';
import {
  addLocalPassAndPlayPlayer,
  approveJoinRequest,
  type GameSession,
  getJoinedRosterSlots,
  getPendingOutboxBundle,
  markOutboxEntriesSent,
  rejectJoinRequest,
  removeRosterPlayer,
  setSessionSlotPhoto,
  startLobbyGame,
  toggleLockRoom,
} from '../storage';

interface LobbyPanelProps {
  session: GameSession;
  localPhotoDataUrl?: string;
  onUpdateSession: (updated: GameSession) => void;
  onApplyPacket: (raw: string) => void;
  onOpenScanner: () => void;
  onShowQr: (opts: { title: string; subtitle?: string; text: string }) => void;
  onFeedback: (fb: { kind: 'ok' | 'err'; text: string }) => void;
}

export const LobbyPanel: React.FC<LobbyPanelProps> = ({
  session,
  localPhotoDataUrl,
  onUpdateSession,
  onApplyPacket,
  onOpenScanner,
  onShowQr,
  onFeedback,
}) => {
  const plugin = getGamePlugin(session.gameTypeId);
  const minPlayers = plugin?.minPlayers ?? 2;

  const [pasteText, setPasteText] = useState('');
  const [copiedBundle, setCopiedBundle] = useState(false);
  const [friendPhotoSlot, setFriendPhotoSlot] = useState<number | null>(null);

  const joinedSlots = useMemo(() => getJoinedRosterSlots(session), [session]);
  const joinedCount = joinedSlots.length;
  const effectiveMinPlayers =
    session.gameTypeId === 'carrom' && session.houseRules?.doubles ? 4 : minPlayers;
  const neededMore = Math.max(0, effectiveMinPlayers - joinedCount);
  const canStart = session.isHost && joinedCount >= effectiveMinPlayers;

  const { entries: pendingOutbox, bundleText } = useMemo(
    () => getPendingOutboxBundle(session),
    [session]
  );

  const hasEmptySlot = session.roster.some((s) => s.status === 'empty');

  const handleApprove = (reqId: string) => {
    const res = approveJoinRequest(session, reqId);
    if (res.error) {
      onFeedback({ kind: 'err', text: res.error });
      return;
    }
    onUpdateSession(res.session);
    onFeedback({
      kind: 'ok',
      text: 'Player approved. Share the updated roster packet (R) with everyone in the room.',
    });
  };

  const handleReject = (reqId: string) => {
    onUpdateSession(rejectJoinRequest(session, reqId));
    onFeedback({ kind: 'ok', text: 'Join request rejected.' });
  };

  const handleRemovePlayer = (slot: number) => {
    const res = removeRosterPlayer(session, slot);
    if (res.error) {
      onFeedback({ kind: 'err', text: res.error });
      return;
    }
    onUpdateSession(res.session);
    onFeedback({ kind: 'ok', text: `Removed Player ${slot} from the lobby.` });
  };

  const handleAddLocal = () => {
    const res = addLocalPassAndPlayPlayer(session);
    if (res.error) {
      onFeedback({ kind: 'err', text: res.error });
      return;
    }
    onUpdateSession(res.session);
    onFeedback({ kind: 'ok', text: 'Local pass-and-play player added.' });
  };

  const handleStart = () => {
    const res = startLobbyGame(session);
    if (res.error) {
      onFeedback({ kind: 'err', text: res.error });
      return;
    }
    onUpdateSession(res.session);
    onFeedback({
      kind: 'ok',
      text: 'Game started! Share the start packet (S) if playing with remote friends.',
    });
  };

  const markPendingSent = () => {
    if (pendingOutbox.length === 0) return;
    onUpdateSession(
      markOutboxEntriesSent(
        session,
        pendingOutbox.map((e) => e.id)
      )
    );
  };

  const handleCopy = async () => {
    if (!bundleText) return;
    try {
      await navigator.clipboard.writeText(bundleText);
      markPendingSent();
      setCopiedBundle(true);
      setTimeout(() => setCopiedBundle(false), 1800);
    } catch {
      onFeedback({ kind: 'err', text: 'Clipboard blocked. Copy the packet text manually.' });
    }
  };

  return (
    <div className="space-y-5">
      {/* Private room note */}
      {session.roomType === 'private' && (
        <div className="rounded-2xl fog-card border-amber-500/35 dark:border-amber-400/25 px-4 py-3 flex items-start gap-3">
          <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <p className="text-xs sm:text-sm fog-text-secondary leading-relaxed">
            Privacy here depends on the invite code, the passcode and host approval, because there is no server.
          </p>
        </div>
      )}

      {/* Lobby Capacity & Lock Header */}
      <section className="rounded-2xl fog-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold fog-text">Player Lobby</h2>
              <span className="fog-text-muted" aria-hidden="true">·</span>
              <span className="text-xs fog-text-muted">
                {session.roomType === 'private' ? 'Private room' : 'Open room'}
              </span>
              {session.isLocked && (
                <>
                  <span className="fog-text-muted" aria-hidden="true">·</span>
                  <span className="text-xs font-semibold text-amber-600 dark:text-amber-400">Locked</span>
                </>
              )}
            </div>
            <p className="text-sm fog-text-secondary mt-1 tabular-nums">
              {joinedCount} of {session.targetPlayers} players joined
              <span className="fog-text-muted"> · </span>
              {neededMore > 0 ? (
                <span className="text-amber-600 dark:text-amber-400">
                  {neededMore} more needed to start
                </span>
              ) : (
                <span className="text-emerald-600 dark:text-emerald-400">Ready to start</span>
              )}
            </p>
          </div>

          {session.isHost && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onUpdateSession(toggleLockRoom(session))}
                className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  session.isLocked
                    ? 'bg-amber-400/15 border-amber-500/50 dark:border-amber-400/50 text-amber-700 dark:text-amber-300'
                    : 'fog-btn-secondary'
                }`}
              >
                {session.isLocked ? (
                  <>
                    <Unlock className="w-4 h-4" />
                    Unlock room
                  </>
                ) : (
                  <>
                    <Lock className="w-4 h-4" />
                    Lock room
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={!hasEmptySlot}
                onClick={handleAddLocal}
                className="min-h-[44px] px-3.5 rounded-xl fog-btn-secondary text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5 whitespace-nowrap"
              >
                <UserPlus className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                Add local player
              </button>
            </div>
          )}
        </div>

        {/* Player Slots (Player 1 to N) */}
        <div className="space-y-2.5">
          {session.roster.map((slotItem) => {
            const appearance = SLOT_APPEARANCES[(slotItem.slot - 1) % SLOT_APPEARANCES.length];
            const isEmpty = slotItem.status === 'empty';
            const isYou =
              (session.isHost && slotItem.slot === 1) ||
              (!session.isHost && slotItem.slot === session.localSlot);

            const statusLabel =
              slotItem.status === 'host'
                ? 'Host'
                : slotItem.status === 'joined'
                  ? slotItem.isLocal && !isYou
                    ? 'Joined (Local)'
                    : 'Joined'
                  : slotItem.status === 'waiting'
                    ? 'Waiting for approval'
                    : 'Empty';

            return (
              <div
                key={slotItem.slot}
                className={`rounded-xl fog-subcard px-3.5 py-3 flex items-center justify-between gap-3 ${
                  isEmpty ? 'opacity-75' : ''
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  {isEmpty ? (
                    <div
                      className={`w-10 h-10 rounded-xl border border-dashed ${appearance.borderClass} flex items-center justify-center text-xs font-bold ${appearance.textClass} shrink-0`}
                    >
                      {slotItem.role}
                    </div>
                  ) : (
                    <AvatarGlyph
                      avatarId={slotItem.avatarId}
                      photoDataUrl={
                        isYou
                          ? (localPhotoDataUrl ?? slotItem.photoDataUrl)
                          : slotItem.photoDataUrl
                      }
                      alt={slotItem.name || `Player ${slotItem.slot}`}
                      size="md"
                    />
                  )}

                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-sm font-semibold fog-text">
                      <span className="truncate">
                        {isEmpty ? `Player ${slotItem.slot}` : slotItem.name}
                      </span>
                      {isYou && (
                        <span className="text-xs font-bold text-amber-600 dark:text-amber-400 shrink-0">
                          You
                        </span>
                      )}
                    </div>

                    <div className="text-xs fog-text-muted mt-0.5 flex flex-wrap items-center gap-1.5">
                      <span>Player {slotItem.slot}</span>
                      <span aria-hidden="true">·</span>
                      <span className={`font-semibold ${appearance.textClass}`}>
                        {slotItem.role} ({appearance.colorName})
                      </span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          slotItem.status === 'host'
                            ? 'text-amber-700 dark:text-amber-300 font-medium'
                            : slotItem.status === 'joined'
                              ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                              : slotItem.status === 'waiting'
                                ? 'text-sky-600 dark:text-sky-400 font-medium'
                                : 'fog-text-muted'
                        }
                      >
                        {statusLabel}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {!isEmpty && !isYou && (
                    <button
                      type="button"
                      onClick={() => setFriendPhotoSlot(slotItem.slot)}
                      className="min-h-[40px] px-2.5 rounded-xl fog-btn-secondary text-xs font-medium flex items-center gap-1.5 shrink-0 transition-colors"
                      title="Set photo for this friend"
                    >
                      <Camera className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                      <span className="hidden sm:inline">
                        {slotItem.photoDataUrl ? 'Friend photo' : 'Set photo for this friend'}
                      </span>
                      <span className="sm:hidden">Set photo</span>
                    </button>
                  )}

                  {session.isHost && slotItem.status === 'joined' && slotItem.slot > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemovePlayer(slotItem.slot)}
                      className="min-h-[44px] px-3 rounded-xl fog-btn-secondary hover:bg-rose-500/15 text-xs font-medium hover:text-rose-600 dark:hover:text-rose-300 flex items-center gap-1.5 shrink-0 transition-colors"
                    >
                      <UserMinus className="w-4 h-4" />
                      <span className="hidden sm:inline">Remove player</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Pending Join Requests (Host approval queue) */}
        {session.isHost && session.pendingRequests.length > 0 && (
          <div className="pt-2 border-t border-[var(--fog-border)] space-y-2.5">
            <h3 className="text-xs font-semibold text-sky-700 dark:text-sky-300">
              Waiting for approval ({session.pendingRequests.length})
            </h3>
            {session.pendingRequests.map((req) => (
              <div
                key={req.id}
                className="rounded-xl bg-sky-500/10 border border-sky-500/30 p-3 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <AvatarGlyph avatarId={req.avatarId} size="sm" />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold fog-text truncate">
                      {req.name}
                    </div>
                    <div className="text-xs fog-text-muted">
                      Asked for Player {req.requestedSlot} · Waiting for approval
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleApprove(req.id)}
                    className="min-h-[44px] px-4 rounded-xl bg-emerald-400 text-[#0B0E14] font-semibold text-xs flex items-center gap-1.5 hover:bg-emerald-300"
                  >
                    <Check className="w-4 h-4" />
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReject(req.id)}
                    className="min-h-[44px] px-3.5 rounded-xl fog-btn-secondary text-rose-600 dark:text-rose-300 font-medium text-xs flex items-center gap-1.5 hover:bg-rose-500/15"
                  >
                    <X className="w-4 h-4" />
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Read-only Game Rules Card (shown for every room) */}
        <div className="pt-2 border-t border-[var(--fog-border)]">
          <GameRulesCard session={session} />
        </div>

        {/* Start Game CTA (Host) */}
        {session.isHost ? (
          <button
            type="button"
            disabled={!canStart}
            onClick={handleStart}
            className="w-full min-h-[52px] px-5 rounded-xl bg-amber-400 text-[#0B0E14] font-bold text-sm flex items-center justify-center gap-2 hover:bg-amber-300 disabled:opacity-40 disabled:cursor-not-allowed active:scale-[0.98] transition-all"
          >
            <Play className="w-4 h-4 fill-current" />
            {canStart
              ? 'Start Game'
              : `Start Game (Need ${effectiveMinPlayers} players)`}
          </button>
        ) : (
          <div className="rounded-xl fog-subcard p-3.5 flex items-center gap-3 text-xs sm:text-sm fog-text-secondary">
            <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>
              {session.localSlot > 0
                ? `You are Player ${session.localSlot}. Waiting for host to send the Start packet (S).`
                : 'Send your Join packet (J) to the host, then apply their Roster (R) and Start (S) packets below.'}
            </span>
          </div>
        )}
      </section>

      {/* Lobby Packet Sharing (J / R packets) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="rounded-2xl fog-card p-4 space-y-3">
          <div>
            <h3 className="text-sm font-semibold fog-text">
              {session.isHost ? 'Send Lobby / Roster Packet' : 'Send Join Packet'}
            </h3>
            <p className="text-xs fog-text-muted mt-0.5">
              {pendingOutbox.length > 0
                ? 'Share this with friends so everyone stays synced'
                : session.isHost
                  ? 'Approve a friend to generate a Roster packet (R)'
                  : 'Your Join packet (J) is ready in the outbox'}
            </p>
          </div>

          {pendingOutbox.length > 0 && (
            <>
              <div className="rounded-xl fog-subcard p-3">
                <pre className="text-xs font-mono text-amber-700 dark:text-amber-300 whitespace-pre-wrap break-all select-all">
                  {bundleText}
                </pre>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="min-h-[48px] px-3 rounded-xl bg-amber-400 text-[#0B0E14] font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 hover:bg-amber-300"
                >
                  {copiedBundle ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  {copiedBundle ? 'Copied' : 'Copy'}
                </button>

                <a
                  href={buildSmsHref(bundleText)}
                  onClick={markPendingSent}
                  className="min-h-[48px] px-3 rounded-xl fog-btn-secondary font-medium text-xs sm:text-sm flex items-center justify-center gap-1.5"
                >
                  <Smartphone className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                  Send via SMS
                </a>

                <button
                  type="button"
                  onClick={() => {
                    markPendingSent();
                    onShowQr({
                      title: session.isHost ? 'Roster / Lobby QR' : 'Join Request QR',
                      subtitle: 'Friend taps Scan QR to apply',
                      text: bundleText,
                    });
                  }}
                  className="min-h-[48px] px-3 rounded-xl fog-btn-secondary font-medium text-xs sm:text-sm flex items-center justify-center gap-1.5"
                >
                  <QrCode className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  Show QR
                </button>
              </div>
            </>
          )}
        </section>

        <section className="rounded-2xl fog-card p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold fog-text">
                {session.isHost ? 'Receive Join Request' : 'Apply Roster or Start'}
              </h3>
              <p className="text-xs fog-text-muted mt-0.5">
                {session.isHost
                  ? 'Paste a friend’s J| packet or scan their QR'
                  : 'Paste the host’s R| or S| packet or scan QR'}
              </p>
            </div>

            <button
              type="button"
              onClick={onOpenScanner}
              className="min-h-[44px] px-3.5 rounded-xl fog-btn-secondary font-medium text-xs flex items-center gap-1.5 shrink-0"
            >
              <ScanLine className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              Scan QR
            </button>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <textarea
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              rows={2}
              placeholder={
                session.isHost
                  ? `Paste J|${session.gameId}|1|2|...`
                  : `Paste R|${session.gameId}|... or S|${session.gameId}|...`
              }
              className="flex-1 rounded-xl fog-input px-3.5 py-2.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-amber-400 resize-none"
            />
            <button
              type="button"
              disabled={!pasteText.trim()}
              onClick={() => {
                onApplyPacket(pasteText);
                setPasteText('');
              }}
              className="min-h-[48px] px-5 rounded-xl bg-teal-400 text-[#0B0E14] font-semibold text-sm hover:bg-teal-300 disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
            >
              Apply
            </button>
          </div>
        </section>
      </div>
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
              onFeedback({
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
