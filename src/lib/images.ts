const MAX_EDGE = 1280;
const JPEG_QUALITY = 0.75;
const MAX_RAW_FALLBACK_BYTES = 8 * 1024 * 1024;
const TIMESTAMP_PREF_KEY = 'twe-photo-timestamp';

export function isPhotoTimestampEnabled(): boolean {
  try {
    return localStorage.getItem(TIMESTAMP_PREF_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setPhotoTimestampEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(TIMESTAMP_PREF_KEY, enabled ? 'on' : 'off');
  } catch {
    // Ignore storage errors in private browsing.
  }
}

export function formatPhotoTimestamp(date = new Date()): string {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

function isLikelyImageFile(file: File): boolean {
  if (file.type && file.type.startsWith('image/')) return true;
  if (!file.type) {
    return /\.(jpe?g|png|webp|gif|heic|heif|bmp|avif)$/i.test(file.name);
  }
  return false;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        resolve(img);
      } else {
        reject(new Error('Image has empty dimensions.'));
      }
    };
    img.onerror = () => reject(new Error('Could not decode image.'));
    img.src = src;
  });
}

async function loadImageViaObjectUrl(file: File): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  try {
    return await loadImageElement(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function loadImageViaDataUrl(file: File): Promise<HTMLImageElement> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read image file.'));
    };
    reader.onerror = () => reject(reader.error ?? new Error('Could not read image file.'));
    reader.readAsDataURL(file);
  });
  return loadImageElement(dataUrl);
}

function drawTimestampStamp(ctx: CanvasRenderingContext2D, width: number, height: number, text: string): void {
  const fontSize = Math.max(13, Math.min(24, Math.round(Math.min(width, height) * 0.028)));
  ctx.save();
  ctx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif`;
  ctx.textBaseline = 'middle';
  const metrics = ctx.measureText(text);
  const padX = Math.round(fontSize * 0.65);
  const padY = Math.round(fontSize * 0.4);
  const margin = Math.max(10, Math.round(Math.min(width, height) * 0.02));
  const boxW = Math.ceil(metrics.width + padX * 2);
  const boxH = Math.ceil(fontSize + padY * 2);
  const x = Math.max(margin, width - boxW - margin);
  const y = Math.max(margin, height - boxH - margin);
  const radius = Math.min(8, Math.round(boxH * 0.3));

  ctx.fillStyle = 'rgba(18, 28, 40, 0.72)';
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + boxW - radius, y);
  ctx.quadraticCurveTo(x + boxW, y, x + boxW, y + radius);
  ctx.lineTo(x + boxW, y + boxH - radius);
  ctx.quadraticCurveTo(x + boxW, y + boxH, x + boxW - radius, y + boxH);
  ctx.lineTo(x + radius, y + boxH);
  ctx.quadraticCurveTo(x, y + boxH, x, y + boxH - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(text, x + padX, y + boxH / 2 + 0.5);
  ctx.restore();
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, base64] = dataUrl.split(',');
  const mimeMatch = /data:([^;]+);base64/.exec(header || '');
  const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const binary = atob(base64 || '');
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

async function canvasToJpegBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  const blob = await new Promise<Blob | null>((resolve) => {
    try {
      canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY);
    } catch {
      resolve(null);
    }
  });
  if (blob && blob.size > 0) return blob;
  const dataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
  return dataUrlToBlob(dataUrl);
}

export async function compressImage(
  file: File,
  options?: { stampTimestamp?: boolean },
): Promise<Blob> {
  if (!isLikelyImageFile(file)) {
    throw new Error(`"${file.name}" is not a supported image. Use a photo from the camera or gallery.`);
  }

  try {
    let img: HTMLImageElement;
    try {
      img = await loadImageViaObjectUrl(file);
    } catch {
      img = await loadImageViaDataUrl(file);
    }

    const scale = Math.min(1, MAX_EDGE / Math.max(img.naturalWidth, img.naturalHeight));
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not prepare the photo for saving.');
    }
    ctx.drawImage(img, 0, 0, width, height);

    const shouldStamp = options?.stampTimestamp ?? isPhotoTimestampEnabled();
    if (shouldStamp) {
      drawTimestampStamp(ctx, width, height, formatPhotoTimestamp());
    }

    return await canvasToJpegBlob(canvas);
  } catch (error) {
    if (file.size > 0 && file.size <= MAX_RAW_FALLBACK_BYTES) {
      const mime = file.type || 'image/jpeg';
      return new Blob([await file.arrayBuffer()], { type: mime });
    }
    throw error instanceof Error ? error : new Error('Could not compress the photo.');
  }
}

export function photoFilename(
  itemNumber: number,
  index: number,
  sectionId?: string,
): string {
  const item = String(itemNumber).padStart(2, '0');
  const seq = String(index).padStart(2, '0');
  return sectionId ? `${sectionId}${item}_${seq}.jpg` : `${item}_${seq}.jpg`;
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
