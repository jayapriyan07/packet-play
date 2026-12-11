import { ArrowLeft, Calendar, Filter, History, Trophy, Users } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { AvatarGlyph } from '../avatars';
import { GAME_REGISTRY } from '../games/registry';
import type { GameHistoryEntry, GameSession } from '../storage';

interface GameHistoryScreenProps {
  history: GameHistoryEntry[];
  sessions: GameSession[];
  localPhotoDataUrl?: string;
  onOpenGame: (gameId: string) => void;
  onBack: () => void;
}

export const GameHistoryScreen: React.FC<GameHistoryScreenProps> = ({
  history,
  sessions,
  localPhotoDataUrl,
  onOpenGame,
  onBack,
}) => {
  const [gameFilter, setGameFilter] = useState<string>('all');
  const [friendFilter, setFriendFilter] = useState<string>('all');

  const friendOptions = useMemo(() => {
    const names = new Set<string>();
    for (const entry of history) {
      for (const p of entry.players) {
        if (!p.isLocal && p.name.trim()) {
          names.add(p.name.trim());
        }
      }
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [history]);

  const filtered = useMemo(() => {
    return history.filter((entry) => {
      if (gameFilter !== 'all' && entry.gameTypeId !== gameFilter) {
        return false;
      }
      if (friendFilter !== 'all') {
        const hasFriend = entry.players.some(
          (p) => !p.isLocal && p.name.trim().toLowerCase() === friendFilter.toLowerCase()
        );
        if (!hasFriend) return false;
      }
      return true;
    });
  }, [history, gameFilter, friendFilter]);

  const activeSessionIds = useMemo(
    () => new Set(sessions.map((s) => s.gameId)),
    [sessions]
  );

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl fog-card fog-text-secondary hover:text-[var(--fog-text)] shrink-0"
            aria-label="Back to home"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h1 className="text-xl font-bold fog-text">History</h1>
            <p className="text-sm fog-text-muted tabular-nums">
              {history.length} finished {history.length === 1 ? 'game' : 'games'} saved offline
            </p>
          </div>
        </div>
      </div>

      {/* Filters */}
      <section className="rounded-2xl fog-card p-4 space-y-3">
        <div className="flex items-center gap-2 text-xs font-semibold fog-text-secondary">
          <Filter className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          Filter Matches
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label htmlFor="history-game-filter" className="block text-xs fog-text-muted">
              By Game
            </label>
            <select
              id="history-game-filter"
              value={gameFilter}
              onChange={(e) => setGameFilter(e.target.value)}
              className="w-full min-h-[44px] rounded-xl fog-input px-3 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400"
            >
              <option value="all">All games</option>
              {GAME_REGISTRY.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label htmlFor="history-friend-filter" className="block text-xs fog-text-muted">
              By Friend
            </label>
            <select
              id="history-friend-filter"
              value={friendFilter}
              onChange={(e) => setFriendFilter(e.target.value)}
              className="w-full min-h-[44px] rounded-xl fog-input px-3 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400"
            >
              <option value="all">All friends</option>
              {friendOptions.map((friend) => (
                <option key={friend} value={friend}>
                  {friend}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Finished List */}
      {filtered.length === 0 ? (
        <section className="rounded-2xl fog-card p-8 text-center space-y-2">
          <History className="w-8 h-8 fog-text-muted mx-auto" />
          <p className="text-base font-semibold fog-text">
            {history.length === 0 ? 'No finished games yet' : 'No matching games found'}
          </p>
          <p className="text-sm fog-text-muted max-w-sm mx-auto">
            {history.length === 0
              ? 'Finished matches and series scores are recorded here automatically.'
              : 'Try clearing a filter to see more completed games.'}
          </p>
        </section>
      ) : (
        <div className="space-y-3">
          {filtered.map((entry) => {
            const roomExists = activeSessionIds.has(entry.gameId);
            return (
              <div
                key={entry.id}
                className="rounded-2xl fog-card p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs fog-text-muted">
                      <span className="font-semibold fog-text-secondary">{entry.gameName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-amber-600 dark:text-amber-400 tabular-nums">
                        #{entry.gameId}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Calendar className="w-3.5 h-3.5 fog-text-muted" />
                        {entry.finishedDateLabel}
                      </span>
                    </div>

                    <div className="mt-1.5 flex items-center gap-2 text-sm font-semibold fog-text">
                      <Trophy
                        className={`w-4 h-4 shrink-0 ${
                          entry.winnerOutcome === 'win'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : entry.winnerOutcome === 'loss'
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'fog-text-muted'
                        }`}
                      />
                      <span className="truncate">
                        {entry.winnerOutcome === 'draw'
                          ? 'Draw'
                          : `Winner: ${entry.winnerName}`}
                      </span>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span
                      className={`text-xs font-bold ${
                        entry.winnerOutcome === 'win'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : entry.winnerOutcome === 'loss'
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'fog-text-secondary'
                      }`}
                    >
                      {entry.winnerOutcome === 'win'
                        ? 'Won'
                        : entry.winnerOutcome === 'loss'
                          ? 'Lost'
                          : 'Draw'}
                    </span>
                    <div className="text-[11px] fog-text-muted tabular-nums mt-0.5">
                      {entry.movesCount} moves
                    </div>
                  </div>
                </div>

                {/* Players & Series Score */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--fog-border)] text-xs">
                  <div className="flex flex-wrap items-center gap-2.5 fog-text-secondary">
                    <Users className="w-3.5 h-3.5 fog-text-muted shrink-0" />
                    {entry.players.map((p) => {
                      const roomSession = sessions.find((s) => s.gameId === entry.gameId);
                      const roomSlot = roomSession?.roster.find((r) => r.slot === p.slot);
                      const photoDataUrl = p.isLocal
                        ? (localPhotoDataUrl ?? roomSlot?.photoDataUrl ?? p.photoDataUrl)
                        : (roomSlot?.photoDataUrl ?? p.photoDataUrl);
                      return (
                        <span key={p.slot} className="inline-flex items-center gap-1.5">
                          <AvatarGlyph
                            avatarId={p.avatarId}
                            photoDataUrl={photoDataUrl}
                            alt={p.name}
                            size="sm"
                          />
                          <span>{p.name}</span>
                        </span>
                      );
                    })}
                  </div>

                  {entry.seriesSummary && (
                    <span className="font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
                      Series: {entry.seriesSummary}
                    </span>
                  )}
                </div>

                {roomExists && (
                  <div className="pt-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => onOpenGame(entry.gameId)}
                      className="min-h-[40px] px-3.5 rounded-xl fog-btn-secondary text-xs font-medium"
                    >
                      Open Room #{entry.gameId}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
