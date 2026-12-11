import { Camera, Trash2, Upload, X } from 'lucide-react';
import React, { useRef, useState } from 'react';
import { AvatarGlyph } from '../avatars';
import {
  isCameraSupportedDevice,
  isMobileCapturePreferred,
  readFileAsDataUrl,
  validatePhotoFile,
} from '../photo';
import { CameraCaptureModal } from './CameraCaptureModal';
import { PhotoCropModal } from './PhotoCropModal';

interface FriendPhotoModalProps {
  open: boolean;
  friendName: string;
  avatarId: string;
  currentPhotoDataUrl?: string;
  onSavePhoto: (photoDataUrl: string | undefined) => void;
  onClose: () => void;
}

export const FriendPhotoModal: React.FC<FriendPhotoModalProps> = ({
  open,
  friendName,
  avatarId,
  currentPhotoDataUrl,
  onSavePhoto,
  onClose,
}) => {
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const [cropSource, setCropSource] = useState<string | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open) return null;

  const supportsCamera = isCameraSupportedDevice();

  const handleFileChosen = async (file: File | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    const check = validatePhotoFile(file);
    if (!check.ok) {
      setErrorMsg(check.error);
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setCropSource(dataUrl);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not open image.');
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-4"
        role="dialog"
        aria-modal="true"
        aria-label={`Set photo for ${friendName}`}
      >
        <div className="w-full max-w-sm rounded-2xl fog-card p-5 space-y-4 shadow-2xl">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <AvatarGlyph
                avatarId={avatarId}
                photoDataUrl={currentPhotoDataUrl}
                alt={friendName}
                size="md"
              />
              <div className="min-w-0">
                <h3 className="text-base font-bold fog-text truncate">
                  Set photo for {friendName}
                </h3>
                <p className="text-xs fog-text-muted mt-0.5">
                  Saved locally with this room only.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close friend photo dialog"
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl fog-text-muted hover:text-[var(--fog-text)] shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <input
            ref={uploadInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              void handleFileChosen(f);
            }}
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="user"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              void handleFileChosen(f);
            }}
          />

          {errorMsg && (
            <div className="rounded-xl bg-rose-500/12 border border-rose-500/35 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-200">
              {errorMsg}
            </div>
          )}

          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => uploadInputRef.current?.click()}
              className="min-h-[46px] px-4 rounded-xl bg-amber-400 text-[#0B0E14] text-xs font-semibold flex items-center justify-center gap-2 hover:bg-amber-300"
            >
              <Upload className="w-4 h-4" />
              Upload photo
            </button>

            {supportsCamera && (
              <button
                type="button"
                onClick={() => {
                  if (isMobileCapturePreferred()) {
                    cameraInputRef.current?.click();
                  } else {
                    setCameraOpen(true);
                  }
                }}
                className="min-h-[46px] px-4 rounded-xl fog-btn-secondary text-xs font-semibold flex items-center justify-center gap-2"
              >
                <Camera className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                Take photo
              </button>
            )}

            {currentPhotoDataUrl && (
              <button
                type="button"
                onClick={() => {
                  onSavePhoto(undefined);
                  onClose();
                }}
                className="min-h-[44px] px-4 rounded-xl fog-btn-secondary text-rose-600 dark:text-rose-300 text-xs font-medium flex items-center justify-center gap-2 hover:bg-rose-500/10"
              >
                <Trash2 className="w-4 h-4" />
                Remove photo
              </button>
            )}
          </div>

          <p className="text-[11px] fog-text-muted text-center">
            Your photo stays on this device only. Never sent in packets.
          </p>
        </div>
      </div>

      <CameraCaptureModal
        open={cameraOpen}
        onCaptureDataUrl={(raw) => {
          setCameraOpen(false);
          setCropSource(raw);
        }}
        onFallbackCameraFile={() => cameraInputRef.current?.click()}
        onClose={() => setCameraOpen(false)}
      />

      <PhotoCropModal
        open={Boolean(cropSource)}
        sourceDataUrl={cropSource}
        title={`Crop photo for ${friendName}`}
        onConfirm={(cropped) => {
          setCropSource(null);
          onSavePhoto(cropped);
          onClose();
        }}
        onCancel={() => setCropSource(null)}
      />
    </>
  );
};
