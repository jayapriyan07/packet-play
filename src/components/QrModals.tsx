import jsQR from 'jsqr';
import { Camera, Check, Copy, ImageUp, Link2, Share2, X } from 'lucide-react';
import QRCode from 'qrcode';
import React, { useEffect, useRef, useState } from 'react';
import { copyTextToClipboard, shareRoomInvite } from '../invite';

export interface QrInviteLinkConfig {
  url: string;
  shareTitle: string;
  shareText: string;
  onNotify?: (fb: { kind: 'ok' | 'err'; text: string }) => void;
}

interface QrShowModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  value: string;
  inviteLink?: QrInviteLinkConfig;
  onClose: () => void;
}

export const QrShowModal: React.FC<QrShowModalProps> = ({
  open,
  title,
  subtitle,
  value,
  inviteLink,
  onClose,
}) => {
  const [dataUrl, setDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [inviteNotice, setInviteNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [qrError, setQrError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setInviteNotice(null);
      setLinkCopied(false);
      return;
    }
    if (!value) return;
    let cancelled = false;
    setQrError(null);
    QRCode.toDataURL(value, {
      width: 280,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0B0E14',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (!cancelled) setDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrError('Could not generate QR code for this text.');
      });
    return () => {
      cancelled = true;
    };
  }, [open, value]);

  if (!open) return null;

  const showInviteFeedback = (fb: { kind: 'ok' | 'err'; text: string }) => {
    setInviteNotice(fb);
    inviteLink?.onNotify?.(fb);
    window.setTimeout(() => {
      setInviteNotice((curr) => (curr?.text === fb.text ? null : curr));
    }, 2400);
  };

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(value);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleCopyInviteLink = async () => {
    if (!inviteLink) return;
    const ok = await copyTextToClipboard(inviteLink.url);
    if (ok) {
      setLinkCopied(true);
      window.setTimeout(() => setLinkCopied(false), 1800);
      showInviteFeedback({ kind: 'ok', text: 'Invite link copied!' });
    } else {
      showInviteFeedback({ kind: 'err', text: 'Could not copy invite link.' });
    }
  };

  const handleShareInviteLink = async () => {
    if (!inviteLink) return;
    const result = await shareRoomInvite({
      title: inviteLink.shareTitle,
      text: inviteLink.shareText,
      url: inviteLink.url,
    });
    if (result === 'shared') {
      showInviteFeedback({ kind: 'ok', text: 'Invite link shared!' });
    } else if (result === 'copied') {
      setLinkCopied(true);
      window.setTimeout(() => setLinkCopied(false), 1800);
      showInviteFeedback({ kind: 'ok', text: 'Invite link copied!' });
    } else if (result === 'error') {
      showInviteFeedback({ kind: 'err', text: 'Could not share invite link.' });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="w-full max-w-sm rounded-2xl fog-card p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-base font-semibold fog-text">{title}</h3>
            {subtitle && <p className="text-xs fog-text-muted mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl fog-text-muted hover:text-[var(--fog-text)] hover:bg-black/5 dark:hover:bg-white/5 shrink-0"
            aria-label="Close QR dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center justify-center bg-white rounded-2xl p-4 border border-slate-200 dark:border-transparent">
          {qrError ? (
            <p className="text-sm text-rose-600 text-center py-10">{qrError}</p>
          ) : dataUrl ? (
            <img
              src={dataUrl}
              alt="QR code containing game packet"
              className="w-56 h-56 sm:w-64 sm:h-64 object-contain"
            />
          ) : (
            <div className="w-56 h-56 flex items-center justify-center text-sm text-slate-500">
              Generating QR...
            </div>
          )}
        </div>

        <div className="rounded-xl fog-subcard p-3">
          <pre className="text-xs font-mono fog-text-secondary whitespace-pre-wrap break-all select-all">
            {value}
          </pre>
        </div>

        {inviteNotice && (
          <div
            role="status"
            className={`rounded-xl px-3.5 py-2 text-xs font-medium border flex items-center justify-between gap-2 ${
              inviteNotice.kind === 'err'
                ? 'bg-rose-500/15 border-rose-500/40 dark:border-rose-400/30 text-rose-900 dark:text-rose-200'
                : 'bg-teal-500/15 border-teal-500/40 dark:border-teal-400/30 text-teal-950 dark:text-teal-200'
            }`}
          >
            <span>{inviteNotice.text}</span>
          </div>
        )}

        {inviteLink && (
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleCopyInviteLink}
              className="min-h-[44px] px-3 rounded-xl fog-btn-secondary font-medium text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            >
              {linkCopied ? (
                <Check className="w-4 h-4 text-emerald-500 dark:text-emerald-400 shrink-0" />
              ) : (
                <Link2 className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              )}
              <span>{linkCopied ? 'Link Copied' : 'Copy Invite Link'}</span>
            </button>
            <button
              type="button"
              onClick={handleShareInviteLink}
              className="min-h-[44px] px-3 rounded-xl fog-btn-secondary font-medium text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Share2 className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
              <span>Share Invite Link</span>
            </button>
          </div>
        )}

        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={handleCopy}
            className="flex-1 min-h-[48px] px-4 py-2.5 rounded-xl bg-amber-400 text-[#0B0E14] font-semibold text-sm flex items-center justify-center gap-2 hover:bg-amber-300 transition-colors whitespace-nowrap shrink-0"
          >
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copied ? 'Copied' : 'Copy text'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] px-5 py-2.5 rounded-xl fog-btn-secondary font-medium text-sm transition-colors whitespace-nowrap shrink-0"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};

interface QrScanModalProps {
  open: boolean;
  onDetected: (text: string) => void;
  onClose: () => void;
}

export const QrScanModal: React.FC<QrScanModalProps> = ({ open, onDetected, onClose }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);

  useEffect(() => {
    if (!open) return;

    let stream: MediaStream | null = null;
    let rafId = 0;
    let cancelled = false;

    const stopStream = () => {
      if (rafId) cancelAnimationFrame(rafId);
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
        stream = null;
      }
    };

    const startCamera = async () => {
      setCameraError(null);
      setCameraReady(false);

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError('Camera access is not supported on this browser. Upload a QR screenshot or paste the text instead.');
        return;
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });

        if (cancelled) {
          stopStream();
          return;
        }

        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();
        setCameraReady(true);

        const scanFrame = () => {
          if (cancelled) return;
          const vid = videoRef.current;
          const canvas = canvasRef.current;
          if (vid && canvas && vid.readyState >= vid.HAVE_ENOUGH_DATA) {
            const width = vid.videoWidth;
            const height = vid.videoHeight;
            if (width > 0 && height > 0) {
              canvas.width = width;
              canvas.height = height;
              const ctx = canvas.getContext('2d', { willReadFrequently: true });
              if (ctx) {
                ctx.drawImage(vid, 0, 0, width, height);
                const imgData = ctx.getImageData(0, 0, width, height);
                const code = jsQR(imgData.data, width, height, {
                  inversionAttempts: 'attemptBoth',
                });
                if (code && code.data) {
                  stopStream();
                  onDetected(code.data);
                  return;
                }
              }
            }
          }
          rafId = requestAnimationFrame(scanFrame);
        };

        rafId = requestAnimationFrame(scanFrame);
      } catch {
        if (!cancelled) {
          setCameraError(
            'Could not access camera. Check camera permissions, or upload a QR image below.'
          );
        }
      }
    };

    startCamera();

    return () => {
      cancelled = true;
      stopStream();
    };
  }, [open, onDetected]);

  const handleImageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0);
      const imgData = ctx.getImageData(0, 0, img.width, img.height);
      const code = jsQR(imgData.data, img.width, img.height, {
        inversionAttempts: 'attemptBoth',
      });
      if (code && code.data) {
        onDetected(code.data);
      } else {
        setCameraError('No QR code found in that image. Try a clearer photo or paste the text.');
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      setCameraError('Could not read the selected image.');
    };

    img.src = objectUrl;
    e.target.value = '';
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Scan friend QR code"
    >
      <div className="w-full max-w-sm rounded-2xl fog-card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Camera className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            <h3 className="text-base font-semibold fog-text">Scan Friend&apos;s QR</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl fog-text-muted hover:text-[var(--fog-text)] hover:bg-black/5 dark:hover:bg-white/5"
            aria-label="Close scanner"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-[#0B0E14] border border-white/10 flex items-center justify-center">
          <video
            ref={videoRef}
            playsInline
            muted
            className={`w-full h-full object-cover ${cameraError ? 'hidden' : 'block'}`}
          />
          <canvas ref={canvasRef} className="hidden" />

          {!cameraError && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="w-48 h-48 rounded-2xl border-2 border-amber-400/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]" />
            </div>
          )}

          {!cameraReady && !cameraError && (
            <div className="absolute inset-0 flex items-center justify-center bg-[#0B0E14]/90 text-sm text-slate-300">
              Starting camera...
            </div>
          )}

          {cameraError && (
            <div className="p-5 text-center space-y-3">
              <p className="text-sm text-rose-300 leading-relaxed">{cameraError}</p>
            </div>
          )}
        </div>

        <p className="text-xs fog-text-muted text-center">
          Point your camera at the QR code on your friend&apos;s phone.
        </p>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleImageFile}
          className="hidden"
        />

        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex-1 min-h-[48px] px-4 py-2.5 rounded-xl fog-btn-secondary font-medium text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
          >
            <ImageUp className="w-4 h-4" />
            Pick QR Image
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] px-5 py-2.5 rounded-xl fog-btn-secondary font-medium text-sm transition-colors whitespace-nowrap shrink-0"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
};
