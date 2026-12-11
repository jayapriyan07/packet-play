import { Download, Share, X } from 'lucide-react';
import React, { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ variant?: 'compact' | 'full' }> = ({
  variant = 'compact',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={
          variant === 'full'
            ? 'w-full min-h-[48px] px-4 py-3 rounded-xl bg-amber-400 text-[#0B0E14] font-semibold text-sm flex items-center justify-center gap-2 hover:bg-amber-300 active:scale-[0.98] transition-all whitespace-nowrap shrink-0'
            : 'min-h-[44px] px-3.5 py-2 rounded-xl bg-amber-400/15 border border-amber-500/40 dark:border-amber-400/30 text-amber-700 dark:text-amber-300 font-medium text-xs flex items-center gap-1.5 hover:bg-amber-400/25 transition-colors whitespace-nowrap shrink-0'
        }
      >
        <Download className="w-4 h-4 shrink-0" />
        Install App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={
            variant === 'full'
              ? 'w-full min-h-[48px] px-4 py-3 rounded-xl fog-btn-secondary font-medium text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0'
              : 'min-h-[44px] px-3 py-2 rounded-xl fog-btn-secondary font-medium text-xs flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0'
          }
        >
          <Share className="w-4 h-4 shrink-0" />
          Install on iPhone
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-4">
            <div className="w-full max-w-sm rounded-2xl fog-card p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold fog-text">Install on iPhone or iPad</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl fog-text-muted hover:text-[var(--fog-text)] hover:bg-black/5 dark:hover:bg-white/5"
                  aria-label="Close"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <ol className="space-y-2.5 text-sm fog-text-secondary leading-relaxed">
                <li>1. Tap the <span className="font-semibold fog-text">Share</span> button in Safari&apos;s toolbar.</li>
                <li>2. Scroll down and tap <span className="font-semibold fog-text">Add to Home Screen</span>.</li>
                <li>3. Open the app anytime without internet.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full min-h-[48px] rounded-xl bg-amber-400 text-[#0B0E14] font-semibold text-sm hover:bg-amber-300 transition-colors"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
