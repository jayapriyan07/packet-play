import { Check, PauseCircle, PlayCircle, Plus, RotateCcw, Send, Trash2 } from 'lucide-react';
import React, { useState } from 'react';
import {
  createDefaultPrizeList,
  MAX_PRIZES,
  PRIZE_EMOJI_CHOICES,
  type PrizeItem,
  sanitizePrizeField,
  SUGGESTED_PRIZES,
} from '../vouchers/types';
import { PrizeLogoBadge } from './PrizeLogoBadge';

interface MyPrizesScreenProps {
  prizes: PrizeItem[];
  vouchersPaused: boolean;
  activeRoomsCount: number;
  onSavePrizes: (next: PrizeItem[]) => void;
  onTogglePaused: (paused: boolean) => void;
  onSyncActiveRooms: () => number;
  onBack: () => void;
}

export const MyPrizesScreen: React.FC<MyPrizesScreenProps> = ({
  prizes,
  vouchersPaused,
  activeRoomsCount,
  onSavePrizes,
  onTogglePaused,
  onSyncActiveRooms,
  onBack,
}) => {
  const [draftEmoji, setDraftEmoji] = useState('🧋');
  const [draftTitle, setDraftTitle] = useState('');
  const [draftNote, setDraftNote] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const flashStatus = (msg: string) => {
    setStatusMessage(msg);
    window.setTimeout(() => {
      setStatusMessage((curr) => (curr === msg ? null : curr));
    }, 2400);
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = sanitizePrizeField(draftTitle, 36);
    if (!cleanTitle) return;
    const cleanNote = sanitizePrizeField(draftNote, 60);

    if (editingId) {
      const updated = prizes.map((p) =>
        p.id === editingId
          ? {
              ...p,
              emoji: draftEmoji || '🎁',
              title: cleanTitle,
              note: cleanNote || undefined,
            }
          : p
      );
      onSavePrizes(updated);
      setEditingId(null);
      setDraftTitle('');
      setDraftNote('');
      setDraftEmoji('🧋');
      flashStatus('Prize updated on this device.');
      return;
    }

    if (prizes.length >= MAX_PRIZES) {
      flashStatus(`Maximum ${MAX_PRIZES} prizes reached. Edit or remove one first.`);
      return;
    }

    const nextItem: PrizeItem = {
      id: `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      emoji: draftEmoji || '🎁',
      title: cleanTitle,
      note: cleanNote || undefined,
    };
    onSavePrizes([...prizes, nextItem]);
    setDraftTitle('');
    setDraftNote('');
    flashStatus('Added to your prize list.');
  };

  const handleStartEdit = (item: PrizeItem) => {
    setEditingId(item.id);
    setDraftEmoji(item.emoji);
    setDraftTitle(item.title);
    setDraftNote(item.note ?? '');
    setShowEmojiPicker(false);
  };

  const handleDelete = (id: string) => {
    const next = prizes.filter((p) => p.id !== id);
    onSavePrizes(next);
    if (editingId === id) {
      setEditingId(null);
      setDraftTitle('');
      setDraftNote('');
    }
  };

  const handleAddSuggestion = (sugg: Omit<PrizeItem, 'id'>) => {
    const alreadyExists = prizes.some(
      (p) => p.title.toLowerCase() === sugg.title.toLowerCase()
    );
    if (alreadyExists) {
      flashStatus(`"${sugg.title}" is already in your list.`);
      return;
    }
    if (prizes.length >= MAX_PRIZES) {
      flashStatus(`Your list has ${MAX_PRIZES} prizes. Remove one before adding more.`);
      return;
    }
    const nextItem: PrizeItem = {
      id: `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      emoji: sugg.emoji,
      title: sugg.title,
      note: sugg.note,
    };
    onSavePrizes([...prizes, nextItem]);
    flashStatus(`Added "${sugg.title}".`);
  };

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold fog-text">My Prizes</h1>
          <p className="text-sm fog-text-muted mt-0.5">
            Set up to {MAX_PRIZES} friendly prizes you offer when you lose a game.
          </p>
        </div>
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] px-4 rounded-xl fog-btn-secondary text-xs font-medium whitespace-nowrap shrink-0"
        >
          Back
        </button>
      </div>

      {/* Explicit friend promise safety notice */}
      <div className="rounded-2xl bg-amber-400/12 border border-amber-500/35 dark:border-amber-400/25 px-4 py-3 text-sm text-amber-900 dark:text-amber-100 leading-relaxed">
        Only offer things you are happy to give. Vouchers are promises between friends, not payments.
      </div>

      {/* Pause vouchers toggle */}
      <section className="rounded-2xl fog-card p-4 flex items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="text-sm font-semibold fog-text flex items-center gap-2">
            {vouchersPaused ? (
              <PauseCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            ) : (
              <PlayCircle className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
            )}
            Pause vouchers
          </div>
          <p className="text-xs fog-text-muted mt-0.5">
            {vouchersPaused
              ? 'Paused — playing just for fun without offering vouchers right now.'
              : 'Active — your prize list is shared in rooms where vouchers are enabled.'}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={vouchersPaused}
          onClick={() => onTogglePaused(!vouchersPaused)}
          className={`min-h-[44px] px-4 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
            vouchersPaused
              ? 'bg-amber-400/15 border-amber-500 dark:border-amber-400 text-amber-700 dark:text-amber-300'
              : 'bg-teal-400/15 border-teal-500/50 dark:border-teal-400/50 text-teal-700 dark:text-teal-300'
          }`}
        >
          {vouchersPaused ? 'Paused' : 'Active'}
        </button>
      </section>

      {statusMessage && (
        <div className="rounded-xl bg-teal-500/12 border border-teal-500/35 px-4 py-2.5 text-sm text-teal-800 dark:text-teal-200 flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Current Prize List */}
      <section className="rounded-2xl fog-card p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold fog-text tabular-nums">
              Your Offered Prizes ({prizes.length}/{MAX_PRIZES})
            </h2>
            <p className="text-xs fog-text-muted">
              Edit or remove anytime before playing.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {activeRoomsCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  const synced = onSyncActiveRooms();
                  flashStatus(
                    synced > 0
                      ? `Queued P packet for ${synced} active room${synced === 1 ? '' : 's'}.`
                      : 'Updated local prizes for open rooms.'
                  );
                }}
                className="min-h-[40px] px-3 rounded-xl bg-amber-400/15 border border-amber-500/40 dark:border-amber-400/40 text-xs font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-400/20 flex items-center gap-1.5 whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" />
                Sync Rooms
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onSavePrizes(createDefaultPrizeList());
                flashStatus('Restored starter prize ideas.');
              }}
              className="min-h-[40px] px-3 rounded-xl fog-btn-secondary text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset defaults
            </button>
          </div>
        </div>

        {prizes.length === 0 ? (
          <div className="rounded-xl fog-subcard p-5 text-center space-y-1.5">
            <p className="text-sm font-medium fog-text-secondary">No prizes in your list yet</p>
            <p className="text-xs fog-text-muted">
              Add a prize below or tap any friendly suggestion to get started.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {prizes.map((item) => (
              <div
                key={item.id}
                className="rounded-xl fog-subcard p-3.5 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <PrizeLogoBadge emoji={item.emoji} title={item.title} size="md" />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold fog-text truncate">
                      {item.title}
                    </div>
                    {item.note && (
                      <div className="text-xs fog-text-muted truncate mt-0.5">{item.note}</div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleStartEdit(item)}
                    className="min-h-[40px] px-3 rounded-lg fog-btn-secondary text-xs font-medium"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(item.id)}
                    aria-label={`Remove ${item.title}`}
                    className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg fog-text-muted hover:text-rose-500 dark:hover:text-rose-400 hover:bg-black/5 dark:hover:bg-white/5"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Add / Edit Prize Form */}
      <section className="rounded-2xl fog-card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold fog-text">
            {editingId ? 'Edit Prize' : 'Add a Prize'}
          </h2>
          {editingId && (
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setDraftTitle('');
                setDraftNote('');
              }}
              className="text-xs fog-text-muted hover:text-[var(--fog-text)]"
            >
              Cancel edit
            </button>
          )}
        </div>

        <form onSubmit={handleSaveForm} className="space-y-3.5">
          <div className="flex gap-2.5 items-start">
            <div>
              <label className="block text-xs font-medium fog-text-secondary mb-1">Emoji</label>
              <button
                type="button"
                onClick={() => setShowEmojiPicker((v) => !v)}
                aria-label="Choose prize emoji"
                className="w-14 h-12 rounded-xl fog-input text-2xl flex items-center justify-center hover:border-amber-500/60 transition-colors"
              >
                <PrizeLogoBadge emoji={draftEmoji} title={draftTitle} size="md" />
              </button>
            </div>

            <div className="flex-1 min-w-0">
              <label htmlFor="prize-title" className="block text-xs font-medium fog-text-secondary mb-1">
                Prize Title
              </label>
              <input
                id="prize-title"
                type="text"
                maxLength={36}
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                placeholder="e.g. Bubble tea treat"
                className="w-full min-h-[48px] rounded-xl fog-input px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
            </div>
          </div>

          {showEmojiPicker && (
            <div className="rounded-xl fog-subcard p-3 grid grid-cols-8 gap-1.5">
              {PRIZE_EMOJI_CHOICES.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => {
                    setDraftEmoji(em);
                    setShowEmojiPicker(false);
                  }}
                  className={`h-10 rounded-lg text-xl flex items-center justify-center transition-colors ${
                    draftEmoji === em ? 'bg-amber-400/20 ring-1 ring-amber-400' : 'hover:bg-black/5 dark:hover:bg-white/10'
                  }`}
                >
                  <PrizeLogoBadge emoji={em} size="sm" />
                </button>
              ))}
            </div>
          )}

          <div>
            <label htmlFor="prize-note" className="block text-xs font-medium fog-text-secondary mb-1">
              Short Note (optional)
            </label>
            <input
              id="prize-note"
              type="text"
              maxLength={60}
              value={draftNote}
              onChange={(e) => setDraftNote(e.target.value)}
              placeholder="e.g. Your favorite drink next time we hang out"
              className="w-full min-h-[46px] rounded-xl fog-input px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400"
            />
          </div>

          <button
            type="submit"
            disabled={!draftTitle.trim() || (!editingId && prizes.length >= MAX_PRIZES)}
            className="w-full min-h-[48px] rounded-xl bg-amber-400 text-[#0B0E14] font-semibold text-sm flex items-center justify-center gap-2 hover:bg-amber-300 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            {editingId ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            {editingId ? 'Save Prize Changes' : 'Add Prize to My List'}
          </button>
        </form>
      </section>

      {/* Friendly Suggestions */}
      <section className="rounded-2xl fog-card p-5 space-y-3">
        <div>
          <h2 className="text-sm font-semibold fog-text">Friendly Ideas (Tap to Add)</h2>
          <p className="text-xs fog-text-muted">
            Zero-pressure treats &amp; favors you can customize anytime.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {SUGGESTED_PRIZES.map((sugg) => {
            const added = prizes.some(
              (p) => p.title.toLowerCase() === sugg.title.toLowerCase()
            );
            return (
              <button
                key={sugg.title}
                type="button"
                disabled={added || prizes.length >= MAX_PRIZES}
                onClick={() => handleAddSuggestion(sugg)}
                className={`min-h-[48px] rounded-xl border px-3.5 py-2.5 text-left flex items-center justify-between gap-2 transition-colors ${
                  added
                    ? 'bg-teal-400/10 border-teal-500/35 text-teal-800 dark:text-teal-200 opacity-75 cursor-default'
                    : 'fog-subcard fog-text hover:border-amber-500/40 disabled:opacity-40'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <PrizeLogoBadge emoji={sugg.emoji} title={sugg.title} size="sm" />
                  <span className="text-xs sm:text-sm font-medium truncate">{sugg.title}</span>
                </span>
                <span className="text-xs font-semibold text-amber-600 dark:text-amber-400 shrink-0">
                  {added ? 'Added' : '+ Add'}
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
