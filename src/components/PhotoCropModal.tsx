import { Check, RotateCcw, X, ZoomIn } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import {
  clampCropOffsets,
  cropAndCompressSquarePhoto,
  loadImageElement,
} from '../photo';

interface PhotoCropModalProps {
  open: boolean;
  sourceDataUrl: string | null;
  title?: string;
  onConfirm: (croppedDataUrl: string) => void;
  onCancel: () => void;
}

const VIEWPORT_SIZE = 240;

export const PhotoCropModal: React.FC<PhotoCropModalProps> = ({
  open,
  sourceDataUrl,
  title = 'Crop Profile Photo',
  onConfirm,
  onCancel,
}) => {
  const [imageEl, setImageEl] = useState<HTMLImageElement | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);

  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    baseOffsetX: number;
    baseOffsetY: number;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    baseOffsetX: 0,
    baseOffsetY: 0,
  });

  useEffect(() => {
    if (!open || !sourceDataUrl) {
      setImageEl(null);
      setLoadError(null);
      return;
    }
    let cancelled = false;
    setZoom(1);
    setOffsetX(0);
    setOffsetY(0);
    setLoadError(null);

    loadImageElement(sourceDataUrl)
      .then((img) => {
        if (!cancelled) setImageEl(img);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setLoadError(
            err instanceof Error ? err.message : 'Could not load that image file.'
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [open, sourceDataUrl]);

  if (!open || !sourceDataUrl) return null;

  const naturalW = imageEl?.naturalWidth || imageEl?.width || VIEWPORT_SIZE;
  const naturalH = imageEl?.naturalHeight || imageEl?.height || VIEWPORT_SIZE;
  const baseScale = Math.max(VIEWPORT_SIZE / naturalW, VIEWPORT_SIZE / naturalH);
  const effectiveScale = baseScale * zoom;
  const displayedW = naturalW * effectiveScale;
  const displayedH = naturalH * effectiveScale;

  const updateZoom = (nextZoom: number) => {
    const clamped = clampCropOffsets({
      naturalW,
      naturalH,
      viewportSize: VIEWPORT_SIZE,
      zoom: nextZoom,
      offsetX,
      offsetY,
    });
    setZoom(nextZoom);
    setOffsetX(clamped.offsetX);
    setOffsetY(clamped.offsetY);
  };

  const handleSave = () => {
    if (!imageEl) return;
    try {
      const compressed = cropAndCompressSquarePhoto({
        image: imageEl,
        zoom,
        offsetX,
        offsetY,
        viewportSize: VIEWPORT_SIZE,
      });
      onConfirm(compressed);
    } catch (err: unknown) {
      setLoadError(
        err instanceof Error ? err.message : 'Could not crop this image.'
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="w-full max-w-sm rounded-2xl fog-card p-5 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold fog-text">{title}</h3>
            <p className="text-xs fog-text-muted mt-0.5">
              Drag to center, then adjust zoom. Saved at 128×128 px.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel crop"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl fog-text-muted hover:text-[var(--fog-text)]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {loadError ? (
          <div className="rounded-xl bg-rose-500/12 border border-rose-500/35 px-4 py-3 text-xs text-rose-700 dark:text-rose-200">
            {loadError}
          </div>
        ) : (
          <>
            {/* Square Crop Frame with Circle Preview Mask */}
            <div className="flex justify-center">
              <div
                onPointerDown={(e) => {
                  if (!imageEl) return;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  dragRef.current = {
                    active: true,
                    startX: e.clientX,
                    startY: e.clientY,
                    baseOffsetX: offsetX,
                    baseOffsetY: offsetY,
                  };
                }}
                onPointerMove={(e) => {
                  if (!dragRef.current.active) return;
                  const dx = e.clientX - dragRef.current.startX;
                  const dy = e.clientY - dragRef.current.startY;
                  const clamped = clampCropOffsets({
                    naturalW,
                    naturalH,
                    viewportSize: VIEWPORT_SIZE,
                    zoom,
                    offsetX: dragRef.current.baseOffsetX + dx,
                    offsetY: dragRef.current.baseOffsetY + dy,
                  });
                  setOffsetX(clamped.offsetX);
                  setOffsetY(clamped.offsetY);
                }}
                onPointerUp={() => {
                  dragRef.current.active = false;
                }}
                onPointerCancel={() => {
                  dragRef.current.active = false;
                }}
                className="relative overflow-hidden rounded-2xl border border-[var(--fog-border-strong)] bg-slate-950 touch-none cursor-grab active:cursor-grabbing select-none"
                style={{ width: VIEWPORT_SIZE, height: VIEWPORT_SIZE }}
              >
                {imageEl && (
                  <img
                    src={sourceDataUrl}
                    alt="Crop preview"
                    draggable={false}
                    className="pointer-events-none max-w-none absolute"
                    style={{
                      width: `${displayedW}px`,
                      height: `${displayedH}px`,
                      left: `${(VIEWPORT_SIZE - displayedW) / 2 + offsetX}px`,
                      top: `${(VIEWPORT_SIZE - displayedH) / 2 + offsetY}px`,
                    }}
                  />
                )}

                {/* Circle preview overlay dimming square corners */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      'radial-gradient(circle at center, transparent 49.5%, rgba(11, 14, 20, 0.68) 50.5%)',
                  }}
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-full border-2 border-amber-400/85 shadow-inner"
                />
              </div>
            </div>

            {/* Zoom slider + reset */}
            <div className="flex items-center gap-3">
              <ZoomIn className="w-4 h-4 fog-text-muted shrink-0" />
              <input
                type="range"
                min={1}
                max={3}
                step={0.05}
                value={zoom}
                onChange={(e) => updateZoom(Number(e.target.value))}
                aria-label="Zoom photo"
                className="flex-1 accent-amber-400 cursor-pointer"
              />
              <button
                type="button"
                onClick={() => {
                  setZoom(1);
                  setOffsetX(0);
                  setOffsetY(0);
                }}
                title="Reset crop"
                aria-label="Reset crop"
                className="min-w-[36px] min-h-[36px] rounded-lg fog-btn-secondary flex items-center justify-center shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </>
        )}

        <p className="text-[11px] fog-text-muted text-center">
          Your photo stays on this device only.
        </p>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[44px] px-4 rounded-xl fog-btn-secondary text-xs font-medium"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!imageEl || Boolean(loadError)}
            onClick={handleSave}
            className="flex-1 min-h-[44px] px-4 rounded-xl bg-amber-400 text-[#0B0E14] text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-amber-300 disabled:opacity-40"
          >
            <Check className="w-4 h-4" />
            Save Photo
          </button>
        </div>
      </div>
    </div>
  );
};
