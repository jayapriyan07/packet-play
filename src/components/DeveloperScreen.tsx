import {
  CheckCircle2,
  Code2,
  Cpu,
  Hash,
  LogOut,
  RotateCcw,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import {
  clearDevRuleOverrides,
  DEVELOPER_CODE_HASH,
  type DevRuleOverrides,
  getActiveRoomRules,
  RULES_CONFIG,
  saveDevRuleOverrides,
  VERSION,
} from '../config';
import { CarromHouseRulesPanel } from '../games/carrom/CarromHouseRules';
import type { CarromState } from '../games/carrom/types';
import { LudoHouseRulesPanel } from '../games/ludo/LudoHouseRules';
import type { LudoState } from '../games/ludo/types';
import { getGamePlugin } from '../games/registry';
import type { SeriesConfig, SeriesKind } from '../packet';
import {
  endSessionLocally,
  type GameSession,
  getJoinedRosterSlots,
  replaySessionGameState,
} from '../storage';

interface DeveloperScreenProps {
  games: GameSession[];
  onEndRoom: (updated: GameSession) => void;
  onDeleteRoom: (gameId: string) => void;
  onLogout: () => void;
  onRulesChanged: () => void;
}

function redactPacketForDevLog(kind: string, raw: string): string {
  // Never expose user chats, names, prizes, or voucher contents in developer logs
  if (kind === 'C' || kind === 'J' || kind === 'R' || kind === 'P' || kind === 'V' || kind === 'X' || kind === 'Y' || kind === 'E' || kind === 'Q') {
    const parts = raw.split('|');
    return `${parts[0] ?? kind}|${parts[1] ?? ''}|${parts[2] ?? ''}|[private data redacted]`;
  }
  return raw;
}

export const DeveloperScreen: React.FC<DeveloperScreenProps> = ({
  games,
  onEndRoom,
  onDeleteRoom,
  onLogout,
  onRulesChanged,
}) => {
  const [activeRules, setActiveRules] = useState(() => getActiveRoomRules(true));
  const [selectedRoomId, setSelectedRoomId] = useState<string>(games[0]?.gameId ?? '');
  const [confirmDeleteRoomId, setConfirmDeleteRoomId] = useState<string | null>(null);
  const [devNotice, setDevNotice] = useState<string | null>(null);

  const selectedRoom = useMemo(
    () => games.find((g) => g.gameId === selectedRoomId) ?? games[0] ?? null,
    [games, selectedRoomId]
  );

  const showNotice = (msg: string) => {
    setDevNotice(msg);
    window.setTimeout(() => {
      setDevNotice((curr) => (curr === msg ? null : curr));
    }, 2400);
  };

  const persistOverrides = (next: ReturnType<typeof getActiveRoomRules>) => {
    setActiveRules(next);
    const overrides: DevRuleOverrides = {
      carrom: next.carrom,
      ludo: next.ludo,
      series: next.series,
      voucher: next.voucher,
    };
    saveDevRuleOverrides(overrides);
    onRulesChanged();
    showNotice('Saved developer rule overrides for new rooms created on this device.');
  };

  const handleSeriesKindChange = (kind: SeriesKind) => {
    const currentWins = activeRules.series.targetWins;
    const nextSeries: SeriesConfig =
      kind === 'bo3'
        ? { kind: 'bo3', targetWins: 2, bestOf: 3 }
        : kind === 'bo5'
          ? { kind: 'bo5', targetWins: 3, bestOf: 5 }
          : kind === 'first_to'
            ? { kind: 'first_to', targetWins: Math.max(2, Math.min(10, currentWins >= 2 ? currentWins : 4)) }
            : { kind: 'single', targetWins: 1 };
    persistOverrides({ ...activeRules, series: nextSeries });
  };

  const handleResetDefaults = () => {
    clearDevRuleOverrides();
    const defaults = getActiveRoomRules(false);
    setActiveRules(defaults);
    onRulesChanged();
    showNotice('Reset developer rules back to RULES_CONFIG defaults.');
  };

  const seedChecksumRows = useMemo(() => {
    return games.map((g) => {
      const state = replaySessionGameState(g);
      const liveChecksum =
        g.gameTypeId === 'ludo'
          ? (state as LudoState | null)?.checksum ?? '—'
          : g.gameTypeId === 'carrom'
            ? (state as CarromState | null)?.checksum ?? '—'
            : `moves:${g.moves.length}`;
      return {
        gameId: g.gameId,
        gameTypeId: g.gameTypeId,
        ludoSeed: g.ludoSeed,
        anchorChecksum: g.ludoSyncAnchor?.checksum ?? null,
        anchorMoves: g.ludoSyncAnchor?.afterMoveCount ?? null,
        liveChecksum,
        voucherSeed: g.voucherConfig?.seed ?? null,
        boardOutOfSync: Boolean(g.boardOutOfSync),
        hasRoomKey: Boolean(g.roomKey),
      };
    });
  }, [games]);

  const hashConfigured = /^[0-9a-f]{64}$/i.test(DEVELOPER_CODE_HASH.trim());

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      {/* Developer Header */}
      <section className="rounded-2xl fog-card p-5 flex flex-wrap items-center justify-between gap-4 border-amber-500/35 dark:border-amber-400/25">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Code2 className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            <h1 className="text-xl font-bold fog-text">Developer Mode</h1>
            <span className="rounded-md bg-amber-400/20 border border-amber-500/40 px-2 py-0.5 text-[11px] font-bold text-amber-700 dark:text-amber-300">
              Dev
            </span>
          </div>
          <p className="text-xs fog-text-muted">
            App version <span className="font-mono font-semibold fog-text">v{VERSION}</span>
            {' · '}
            Hash status:{' '}
            <span className="font-mono">
              {hashConfigured ? 'Configured (SHA-256)' : 'Placeholder (YOUR_HASH)'}
            </span>
            {' · '}
            Never reads other users&apos; chats or private data.
          </p>
        </div>

        <button
          type="button"
          onClick={onLogout}
          className="min-h-[44px] px-4 rounded-xl fog-btn-secondary text-rose-600 dark:text-rose-300 text-xs font-semibold flex items-center gap-1.5 hover:bg-rose-500/10"
        >
          <LogOut className="w-4 h-4" />
          Log out of developer mode
        </button>
      </section>

      {devNotice && (
        <div
          role="status"
          className="rounded-xl bg-teal-500/15 border border-teal-500/40 px-4 py-2.5 text-xs font-medium text-teal-950 dark:text-teal-200 flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{devNotice}</span>
        </div>
      )}

      {/* Rule Controls (apply to rooms created on this device) */}
      <section className="rounded-2xl fog-card p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold fog-text">Rule Controls</h2>
            <p className="text-xs fog-text-muted">
              Overrides apply to new rooms created on this device. Locked base version: v{VERSION}.
            </p>
          </div>
          <button
            type="button"
            onClick={handleResetDefaults}
            className="min-h-[40px] px-3 rounded-xl fog-btn-secondary text-xs font-medium flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset to RULES_CONFIG defaults
          </button>
        </div>

        {/* Series Controls */}
        <div className="space-y-2 pt-2 border-t border-[var(--fog-border)]">
          <div className="text-xs font-semibold fog-text-secondary">Series Mode</div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[
              { id: 'single' as const, label: 'Single game' },
              { id: 'bo3' as const, label: 'Best of 3' },
              { id: 'bo5' as const, label: 'Best of 5' },
              {
                id: 'first_to' as const,
                label: `First to ${activeRules.series.kind === 'first_to' ? activeRules.series.targetWins : 4}`,
              },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleSeriesKindChange(opt.id)}
                className={`min-h-[42px] px-2.5 rounded-xl border text-xs font-semibold transition-colors ${
                  activeRules.series.kind === opt.id
                    ? 'bg-amber-400/15 border-amber-500 dark:border-amber-400 text-amber-700 dark:text-amber-300'
                    : 'fog-subcard fog-text-secondary'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {activeRules.series.kind === 'first_to' && (
            <div className="rounded-xl fog-subcard px-3.5 py-2 flex items-center justify-between gap-3">
              <span className="text-xs fog-text-secondary">Wins needed to clinch</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    persistOverrides({
                      ...activeRules,
                      series: {
                        kind: 'first_to',
                        targetWins: Math.max(2, activeRules.series.targetWins - 1),
                      },
                    })
                  }
                  className="min-w-[36px] min-h-[36px] rounded-lg fog-btn-secondary font-bold"
                >
                  −
                </button>
                <span className="w-8 text-center font-mono text-sm font-bold tabular-nums fog-text">
                  {activeRules.series.targetWins}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    persistOverrides({
                      ...activeRules,
                      series: {
                        kind: 'first_to',
                        targetWins: Math.min(10, activeRules.series.targetWins + 1),
                      },
                    })
                  }
                  className="min-w-[36px] min-h-[36px] rounded-lg fog-btn-secondary font-bold"
                >
                  +
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Voucher Mode & Expiry Controls */}
        <div className="space-y-3 pt-2 border-t border-[var(--fog-border)]">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold fog-text-secondary">Voucher Mode &amp; Expiry</div>
              <div className="text-[11px] fog-text-muted">
                Base config: {RULES_CONFIG.voucher.mode}, {RULES_CONFIG.voucher.expiryDays}d expiry
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                persistOverrides({
                  ...activeRules,
                  voucher: { ...activeRules.voucher, paused: !activeRules.voucher.paused },
                })
              }
              className={`min-h-[38px] px-3 rounded-xl border text-xs font-semibold ${
                !activeRules.voucher.paused
                  ? 'bg-teal-400/15 border-teal-500/50 text-teal-700 dark:text-teal-300'
                  : 'fog-subcard fog-text-muted'
              }`}
            >
              {activeRules.voucher.paused ? 'Paused' : 'Enabled'}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() =>
                persistOverrides({
                  ...activeRules,
                  voucher: { ...activeRules.voucher, mode: 'choose' },
                })
              }
              className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold ${
                activeRules.voucher.mode === 'choose'
                  ? 'bg-amber-400/15 border-amber-500 dark:border-amber-400 text-amber-700 dark:text-amber-300'
                  : 'fog-subcard fog-text-secondary'
              }`}
            >
              Choose (Winner picks)
            </button>
            <button
              type="button"
              onClick={() =>
                persistOverrides({
                  ...activeRules,
                  voucher: { ...activeRules.voucher, mode: 'surprise' },
                })
              }
              className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold ${
                activeRules.voucher.mode === 'surprise'
                  ? 'bg-amber-400/15 border-amber-500 dark:border-amber-400 text-amber-700 dark:text-amber-300'
                  : 'fog-subcard fog-text-secondary'
              }`}
            >
              Surprise (Shared seed)
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs fog-text-muted">Voucher expiry</span>
            <div className="flex gap-1.5">
              {[7, 14, 30, 90].map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() =>
                    persistOverrides({
                      ...activeRules,
                      voucher: { ...activeRules.voucher, expiryDays: days },
                    })
                  }
                  className={`min-h-[36px] px-2.5 rounded-lg border text-xs font-semibold tabular-nums ${
                    activeRules.voucher.expiryDays === days
                      ? 'bg-amber-400/15 border-amber-500 dark:border-amber-400 text-amber-700 dark:text-amber-300'
                      : 'fog-subcard fog-text-muted'
                  }`}
                >
                  {days}d
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() =>
                persistOverrides({
                  ...activeRules,
                  voucher: { ...activeRules.voucher, multiRule: 'each_loser' },
                })
              }
              className={`min-h-[38px] px-2.5 rounded-xl border text-xs font-medium ${
                activeRules.voucher.multiRule === 'each_loser'
                  ? 'bg-teal-400/15 border-teal-500 dark:border-teal-400 text-teal-700 dark:text-teal-300'
                  : 'fog-subcard fog-text-muted'
              }`}
            >
              From each loser
            </button>
            <button
              type="button"
              onClick={() =>
                persistOverrides({
                  ...activeRules,
                  voucher: { ...activeRules.voucher, multiRule: 'last_place' },
                })
              }
              className={`min-h-[38px] px-2.5 rounded-xl border text-xs font-medium ${
                activeRules.voucher.multiRule === 'last_place'
                  ? 'bg-teal-400/15 border-teal-500 dark:border-teal-400 text-teal-700 dark:text-teal-300'
                  : 'fog-subcard fog-text-muted'
              }`}
            >
              From last-place only
            </button>
          </div>
        </div>

        {/* Carrom & Ludo House Rules Controls */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-[var(--fog-border)]">
          <div className="space-y-2">
            <div className="text-xs font-semibold fog-text-secondary">Carrom House Rules</div>
            <CarromHouseRulesPanel
              rules={activeRules.carrom}
              editable={true}
              onChange={(carrom) => persistOverrides({ ...activeRules, carrom })}
            />
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold fog-text-secondary">Ludo House Rules</div>
            <LudoHouseRulesPanel
              rules={activeRules.ludo}
              editable={true}
              onChange={(ludo) => persistOverrides({ ...activeRules, ludo })}
            />
          </div>
        </div>
      </section>

      {/* Rooms on this device (End / Delete without reading private chats) */}
      <section className="rounded-2xl fog-card p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold fog-text">Rooms on This Device ({games.length})</h2>
            <p className="text-xs fog-text-muted">
              Manage room states locally. Chat messages and private player data are hidden.
            </p>
          </div>
        </div>

        {games.length === 0 ? (
          <div className="rounded-xl fog-subcard p-4 text-xs fog-text-muted">
            No rooms saved on this device.
          </div>
        ) : (
          <div className="space-y-2">
            {games.map((g) => {
              const plugin = getGamePlugin(g.gameTypeId);
              const joined = getJoinedRosterSlots(g).length;
              const isEnded = g.phase === 'finished';
              return (
                <div
                  key={g.gameId}
                  className="rounded-xl fog-subcard p-3 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-semibold fog-text flex items-center gap-2">
                      <span className="font-mono text-amber-600 dark:text-amber-400">#{g.gameId}</span>
                      <span>{plugin?.name ?? g.gameTypeId}</span>
                      <span className="rounded px-1.5 py-0.5 text-[10px] border border-[var(--fog-border)] fog-text-muted uppercase">
                        {g.phase}
                      </span>
                      <span className="text-[11px] fog-text-muted">{g.roomType}</span>
                    </div>
                    <div className="text-[11px] fog-text-muted tabular-nums mt-0.5">
                      Players: {joined}/{g.targetPlayers} · Moves: {g.moves.length} · Outbox: {g.outbox.length}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {!isEnded && (
                      <button
                        type="button"
                        onClick={() => {
                          onEndRoom(endSessionLocally(g));
                          showNotice(`Marked room #${g.gameId} as ended.`);
                        }}
                        className="min-h-[38px] px-3 rounded-xl fog-btn-secondary text-xs font-medium flex items-center gap-1"
                      >
                        <XCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                        End
                      </button>
                    )}

                    {confirmDeleteRoomId === g.gameId ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteRoom(g.gameId);
                            setConfirmDeleteRoomId(null);
                            showNotice(`Deleted room #${g.gameId}.`);
                          }}
                          className="min-h-[38px] px-3 rounded-xl bg-rose-500 text-white text-xs font-semibold"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteRoomId(null)}
                          className="min-h-[38px] px-2.5 rounded-xl fog-btn-secondary text-xs"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteRoomId(g.gameId)}
                        className="min-h-[38px] px-3 rounded-xl border border-rose-500/35 text-rose-600 dark:text-rose-300 text-xs font-medium flex items-center gap-1 hover:bg-rose-500/10"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Packet Log (Metadata only — private payloads redacted) */}
      <section className="rounded-2xl fog-card p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Hash className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            <h2 className="text-sm font-semibold fog-text">Packet Log (Metadata Only)</h2>
          </div>

          {games.length > 0 && (
            <select
              value={selectedRoom?.gameId ?? ''}
              onChange={(e) => setSelectedRoomId(e.target.value)}
              aria-label="Select room for packet log"
              className="min-h-[38px] rounded-xl fog-input px-3 text-xs font-mono"
            >
              {games.map((g) => (
                <option key={g.gameId} value={g.gameId}>
                  #{g.gameId} ({g.gameTypeId})
                </option>
              ))}
            </select>
          )}
        </div>

        {!selectedRoom ? (
          <p className="text-xs fog-text-muted">Create or join a room to inspect packet metadata.</p>
        ) : (
          <div className="space-y-3">
            {/* Remote Channel State */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {Object.entries(
                Object.keys(selectedRoom.remoteChannels).length > 0
                  ? selectedRoom.remoteChannels
                  : { default: selectedRoom.remoteChannel }
              ).map(([channelKey, ch]) => (
                <div key={channelKey} className="rounded-xl fog-subcard p-3 text-xs space-y-1">
                  <div className="font-mono font-semibold fog-text">Channel: {channelKey}</div>
                  <div className="fog-text-muted tabular-nums">
                    nextExpectedSeq: {ch.nextExpectedSeq} · receivedSeqs: {ch.receivedSeqs.length} · buffered:{' '}
                    {ch.bufferedPackets.length}
                  </div>
                </div>
              ))}
            </div>

            {/* Outbox Metadata Log */}
            <div className="rounded-xl fog-subcard p-3 space-y-1.5 max-h-56 overflow-y-auto">
              {selectedRoom.outbox.length === 0 ? (
                <p className="text-xs fog-text-muted">No outbox packets recorded in this room.</p>
              ) : (
                selectedRoom.outbox
                  .slice()
                  .reverse()
                  .map((entry) => (
                    <div
                      key={entry.id}
                      className="flex items-start justify-between gap-2 text-[11px] font-mono py-1 border-b border-[var(--fog-border)] last:border-b-0"
                    >
                      <span className="fog-text break-all">
                        {redactPacketForDevLog(entry.kind, entry.raw)}
                      </span>
                      <span className="shrink-0 fog-text-muted uppercase">{entry.status}</span>
                    </div>
                  ))
              )}
            </div>
          </div>
        )}
      </section>

      {/* Seed & Checksum Debug Panel */}
      <section className="rounded-2xl fog-card p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Cpu className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          <h2 className="text-sm font-semibold fog-text">Seed &amp; Checksum Debug Panel</h2>
        </div>

        {seedChecksumRows.length === 0 ? (
          <p className="text-xs fog-text-muted">No active rooms to inspect.</p>
        ) : (
          <div className="space-y-2">
            {seedChecksumRows.map((row) => (
              <div
                key={row.gameId}
                className="rounded-xl fog-subcard p-3 text-xs font-mono space-y-1"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-amber-700 dark:text-amber-300">
                    #{row.gameId} ({row.gameTypeId})
                  </span>
                  <span className="inline-flex items-center gap-1 fog-text-muted">
                    <ShieldCheck className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                    key: {row.hasRoomKey ? 'yes' : 'no'} · sync: {row.boardOutOfSync ? 'out-of-sync' : 'ok'}
                  </span>
                </div>
                <div className="fog-text-secondary break-all">
                  liveChecksum={row.liveChecksum}
                  {row.ludoSeed !== undefined && ` · ludoSeed=${row.ludoSeed} (0x${row.ludoSeed.toString(16)})`}
                  {row.voucherSeed !== null && ` · voucherSeed=${row.voucherSeed}`}
                </div>
                {row.anchorChecksum && (
                  <div className="fog-text-muted">
                    anchorChecksum={row.anchorChecksum} (afterMoveCount={row.anchorMoves})
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
