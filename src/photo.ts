export const MAX_PROFILE_PHOTO_BYTES = 5 * 1024 * 1024;
export const PROFILE_PHOTO_SIZE = 128;
export const PROFILE_PHOTO_QUALITY = 0.7;

export function validatePhotoFile(file: File): { ok: true } | { ok: false; error: string } {
  if (file.size > MAX_PROFILE_PHOTO_BYTES) {
    return {
      ok: false,
      error: 'That photo is larger than 5 MB. Please choose a smaller image.',
    };
  }
  if (file.type && !file.type.startsWith('image/')) {
    return {
      ok: false,
      error: 'Please choose an image file (JPEG, PNG, or WebP).',
    };
  }
  return { ok: true };
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read the selected image file.'));
      }
    };
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.readAsDataURL(file);
  });
}

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode that image file. Please try another photo.'));
    img.src = src;
  });
}

/**
 * Crops a square region (matching the circle preview viewport) from `image`,
 * resizes to 128x128, and compresses to WebP or JPEG (~0.7 quality).
 */
export function cropAndCompressSquarePhoto(params: {
  image: HTMLImageElement;
  zoom: number;
  offsetX: number;
  offsetY: number;
  viewportSize: number;
}): string {
  const { image, zoom, offsetX, offsetY, viewportSize } = params;
  const naturalW = image.naturalWidth || image.width || PROFILE_PHOTO_SIZE;
  const naturalH = image.naturalHeight || image.height || PROFILE_PHOTO_SIZE;

  const baseScale = Math.max(viewportSize / naturalW, viewportSize / naturalH);
  const effectiveScale = baseScale * Math.max(1, zoom);

  const displayedW = naturalW * effectiveScale;
  const displayedH = naturalH * effectiveScale;

  const imgLeft = (viewportSize - displayedW) / 2 + offsetX;
  const imgTop = (viewportSize - displayedH) / 2 + offsetY;

  const sx = Math.max(0, Math.min(naturalW, -imgLeft / effectiveScale));
  const sy = Math.max(0, Math.min(naturalH, -imgTop / effectiveScale));
  const sSize = Math.min(
    viewportSize / effectiveScale,
    naturalW - sx,
    naturalH - sy
  );

  const canvas = document.createElement('canvas');
  canvas.width = PROFILE_PHOTO_SIZE;
  canvas.height = PROFILE_PHOTO_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas unavailable on this browser.');
  }

  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, 0, PROFILE_PHOTO_SIZE, PROFILE_PHOTO_SIZE);

  // Draw the square crop scaled to 128x128
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    image,
    -imgLeft / effectiveScale,
    -imgTop / effectiveScale,
    viewportSize / effectiveScale,
    viewportSize / effectiveScale,
    0,
    0,
    PROFILE_PHOTO_SIZE,
    PROFILE_PHOTO_SIZE
  );

  // Prefer WebP if browser supports encoding WebP, otherwise JPEG at 0.7
  const webp = canvas.toDataURL('image/webp', PROFILE_PHOTO_QUALITY);
  if (webp.startsWith('data:image/webp')) {
    return webp;
  }
  return canvas.toDataURL('image/jpeg', PROFILE_PHOTO_QUALITY);
}

export function isCameraSupportedDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const hasMediaDevices = Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  return hasMediaDevices || isMobile;
}

export function isMobileCapturePreferred(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
}

export function clampCropOffsets(params: {
  naturalW: number;
  naturalH: number;
  viewportSize: number;
  zoom: number;
  offsetX: number;
  offsetY: number;
}): { offsetX: number; offsetY: number } {
  const { naturalW, naturalH, viewportSize, zoom, offsetX, offsetY } = params;
  const baseScale = Math.max(viewportSize / naturalW, viewportSize / naturalH);
  const effectiveScale = baseScale * Math.max(1, zoom);
  const displayedW = naturalW * effectiveScale;
  const displayedH = naturalH * effectiveScale;
  const maxOffsetX = Math.max(0, (displayedW - viewportSize) / 2);
  const maxOffsetY = Math.max(0, (displayedH - viewportSize) / 2);
  return {
    offsetX: Math.max(-maxOffsetX, Math.min(maxOffsetX, offsetX)) || 0,
    offsetY: Math.max(-maxOffsetY, Math.min(maxOffsetY, offsetY)) || 0,
  };
}
