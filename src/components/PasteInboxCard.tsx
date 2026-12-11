import { AlertTriangle, CheckCircle2, ClipboardPaste, LogIn, ScanLine, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import type { ThemeSoundStyle } from '../games/types';
import { playErrorSound, playReceiveSound, playWinSound } from '../sound';
import {
  type GameSession,
  type InboxRouteResult,
  routePastedInboxInput,
} from '../storage';

interface PasteInboxCardProps {
  games: GameSession[];
  preferredGameId?: string;
  soundEnabled: boolean;
  soundStyle?: ThemeSoundStyle;
  title?: string;
  subtitle?: string;
  onApplyRouteResult: (result: InboxRouteResult) => void;
  onJoinMissingGame: (gameId: string, isPrivate: boolean, rawPacket: string) => void;
  onOpenGame?: (gameId: string) => void;
  onOpenScanner?: () => void;
  externalTextSignal?: { seq: number; text: string } | null;
}

export const PasteInboxCard: React.FC<PasteInboxCardProps> = ({
  games,
  preferredGameId,
  soundEnabled,
  soundStyle = 'default',
  title = 'Paste Packet',
  subtitle = 'Works with any packet type — even copied inside WhatsApp or SMS text',
  onApplyRouteResult,
  onJoinMissingGame,
  onOpenGame,
  onOpenScanner,
  externalTextSignal,
}) => {
  const [text, setText] = useState('');
  const [resultBanner, setResultBanner] = useState<{
    kind: 'ok' | 'err';
    lines: string[];
    openOtherGameId?: string;
  } | null>(null);
  const [missingPrompt, setMissingPrompt] = useState<{
    gameId: string;
    isPrivate: boolean;
    rawText: string;
  } | null>(null);

  const runApply = (rawToApply: string) => {
    const trimmed = rawToApply.trim();
    if (!trimmed) {
      playErrorSound(soundEnabled);
      setResultBanner({ kind: 'err', lines: ['Paste a packet or scan a QR code first.'] });
      setMissingPrompt(null);
      return;
    }

    const routed = routePastedInboxInput(trimmed, games, preferredGameId);
    onApplyRouteResult(routed);

    if (routed.missingGames.length > 0) {
      setMissingPrompt(routed.missingGames[0]);
    } else {
      setMissingPrompt(null);
    }

    const hasSuccess = routed.summaryLines.length > 0;
    const hasErrors = routed.errorLines.length > 0;

    if (routed.friendWon) {
      playWinSound(soundEnabled, soundStyle);
    } else if (hasSuccess) {
      playReceiveSound(soundEnabled, soundStyle);
    } else if (hasErrors) {
      playErrorSound(soundEnabled);
    }

    if (hasSuccess) {
      const otherUpdated =
        preferredGameId &&
        routed.primarySessionId &&
        routed.primarySessionId !== preferredGameId
          ? routed.primarySessionId
          : undefined;
      setResultBanner({
        kind: hasErrors ? 'err' : 'ok',
        lines: [...routed.summaryLines, ...routed.errorLines],
        openOtherGameId: otherUpdated,
      });
      if (!hasErrors && routed.missingGames.length === 0) {
        setText('');
      }
    } else if (hasErrors) {
      setResultBanner({
        kind: 'err',
        lines: routed.errorLines,
      });
    } else if (routed.missingGames.length > 0) {
      setResultBanner(null);
    }
  };

  useEffect(() => {
    if (!externalTextSignal?.text) return;
    setText(externalTextSignal.text);
    runApply(externalTextSignal.text);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalTextSignal?.seq]);

  const handlePasteFromClipboard = async () => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.clipboard ||
      typeof navigator.clipboard.readText !== 'function'
    ) {
      playErrorSound(soundEnabled);
      setResultBanner({
        kind: 'err',
        lines: ['Clipboard access is unavailable here. Paste into the box manually.'],
      });
      return;
    }

    try {
      const clip = await navigator.clipboard.readText();
      if (!clip.trim()) {
        playErrorSound(soundEnabled);
        setResultBanner({
          kind: 'err',
          lines: ['Your clipboard is empty. Copy a friend’s packet first.'],
        });
        return;
      }
      setText(clip);
      runApply(clip);
    } catch {
      playErrorSound(soundEnabled);
      setResultBanner({
        kind: 'err',
        lines: ['Clipboard permission blocked. Tap the box and paste manually.'],
      });
    }
  };

  return (
    <section className="rounded-2xl fog-card p-4 sm:p-5 space-y-3 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold fog-text">{title}</h2>
          <p className="text-xs fog-text-muted mt-0.5">{subtitle}</p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handlePasteFromClipboard}
            className="min-h-[44px] px-3 rounded-xl fog-btn-secondary text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
          >
            <ClipboardPaste className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
            <span>Paste from clipboard</span>
          </button>
          {onOpenScanner && (
            <button
              type="button"
              onClick={onOpenScanner}
              className="min-h-[44px] px-3 rounded-xl fog-btn-secondary text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
            >
              <ScanLine className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span className="hidden sm:inline">Scan QR</span>
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={2}
          placeholder={
            preferredGameId
              ? `Paste any packet or friend's full SMS (e.g. M|${preferredGameId}|1|4)`
              : 'Paste any packet or full chat message from a friend...'
          }
          className="flex-1 rounded-xl fog-input px-3.5 py-2.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-amber-400 resize-none"
        />
        <button
          type="button"
          onClick={() => runApply(text)}
          disabled={!text.trim()}
          className="min-h-[48px] px-5 py-2.5 rounded-xl bg-teal-500 dark:bg-teal-400 text-white dark:text-[#0B0E14] font-semibold text-sm hover:bg-teal-600 dark:hover:bg-teal-300 disabled:opacity-40 disabled:cursor-not-allowed active:scale-[0.98] transition-all whitespace-nowrap shrink-0"
        >
          Apply
        </button>
      </div>

      {missingPrompt && (
        <div className="rounded-xl bg-amber-500/12 border border-amber-500/40 dark:border-amber-400/35 px-3.5 py-3 flex flex-wrap items-center justify-between gap-2.5">
          <div className="text-xs sm:text-sm text-amber-900 dark:text-amber-200 font-medium">
            This packet is for game{' '}
            <span className="font-mono font-bold text-amber-700 dark:text-amber-300 uppercase">
              {missingPrompt.gameId}
            </span>
            . Join it first?
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                onJoinMissingGame(
                  missingPrompt.gameId,
                  missingPrompt.isPrivate,
                  missingPrompt.rawText
                );
                setMissingPrompt(null);
              }}
              className="min-h-[44px] px-4 rounded-xl bg-amber-400 text-[#0B0E14] text-xs font-semibold hover:bg-amber-300 flex items-center gap-1.5"
            >
              <LogIn className="w-3.5 h-3.5" />
              Join {missingPrompt.gameId.toUpperCase()}
            </button>
            <button
              type="button"
              onClick={() => setMissingPrompt(null)}
              aria-label="Dismiss join suggestion"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl fog-text-muted hover:opacity-80"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {resultBanner && (
        <div
          className={`rounded-xl px-3.5 py-2.5 text-xs sm:text-sm border flex items-start justify-between gap-3 ${
            resultBanner.kind === 'err'
              ? 'bg-rose-500/10 border-rose-500/35 dark:border-rose-400/30 text-rose-800 dark:text-rose-200'
              : 'bg-teal-500/10 border-teal-500/35 dark:border-teal-400/30 text-teal-900 dark:text-teal-200'
          }`}
        >
          <div className="flex items-start gap-2 min-w-0">
            {resultBanner.kind === 'err' ? (
              <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
            )}
            <div className="space-y-0.5 min-w-0">
              {resultBanner.lines.map((line, i) => (
                <p key={i} className="leading-snug break-words">
                  {line}
                </p>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {resultBanner.openOtherGameId && onOpenGame && (
              <button
                type="button"
                onClick={() => onOpenGame(resultBanner.openOtherGameId!)}
                className="min-h-[36px] px-3 rounded-lg bg-amber-400 text-[#0B0E14] text-xs font-semibold hover:bg-amber-300"
              >
                Open #{resultBanner.openOtherGameId}
              </button>
            )}
            <button
              type="button"
              onClick={() => setResultBanner(null)}
              aria-label="Dismiss result"
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg fog-text-muted hover:opacity-80"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
