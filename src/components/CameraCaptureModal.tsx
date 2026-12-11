import { Camera, Upload, X } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';

interface CameraCaptureModalProps {
  open: boolean;
  onCaptureDataUrl: (rawDataUrl: string) => void;
  onFallbackCameraFile: () => void;
  onClose: () => void;
}

export const CameraCaptureModal: React.FC<CameraCaptureModalProps> = ({
  open,
  onCaptureDataUrl,
  onFallbackCameraFile,
  onClose,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setCameraError(null);
    setReady(false);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Live camera preview is unavailable here. Use the camera file picker instead.');
      return;
    }

    navigator.mediaDevices
      .getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 640 } },
        audio: false,
      })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => {});
        }
        setReady(true);
      })
      .catch(() => {
        if (!cancelled) {
          setCameraError(
            'Could not access the camera directly. You can take or choose a photo with your device picker below.'
          );
        }
      });

    return () => {
      cancelled = true;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [open]);

  if (!open) return null;

  const handleSnap = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    // Mirror horizontally to match selfie preview
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const rawDataUrl = canvas.toDataURL('image/jpeg', 0.9);
    onCaptureDataUrl(rawDataUrl);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Take profile photo"
    >
      <div className="w-full max-w-sm rounded-2xl fog-card p-5 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold fog-text">Take Photo</h3>
            <p className="text-xs fog-text-muted mt-0.5">
              Your photo stays on this device only.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close camera"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl fog-text-muted hover:text-[var(--fog-text)]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {cameraError ? (
          <div className="space-y-3">
            <div className="rounded-xl fog-subcard p-4 text-xs fog-text-secondary leading-relaxed">
              {cameraError}
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onFallbackCameraFile();
              }}
              className="w-full min-h-[46px] px-4 rounded-xl bg-amber-400 text-[#0B0E14] text-xs font-semibold flex items-center justify-center gap-2 hover:bg-amber-300"
            >
              <Upload className="w-4 h-4" />
              Open Camera / Photo Picker
            </button>
          </div>
        ) : (
          <>
            <div className="flex justify-center">
              <div className="relative w-60 h-60 rounded-full overflow-hidden border-2 border-amber-400/80 bg-slate-950">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover scale-x-[-1]"
                />
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 rounded-xl fog-btn-secondary text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!ready}
                onClick={handleSnap}
                className="flex-1 min-h-[44px] px-4 rounded-xl bg-amber-400 text-[#0B0E14] text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-amber-300 disabled:opacity-40"
              >
                <Camera className="w-4 h-4" />
                Capture
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
