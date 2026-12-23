import type { PhotoRecord } from '../types';

export function nextPhotoSequence(photos: PhotoRecord[], itemNumber: number): number {
  const sequences = photos
    .filter((photo) => photo.itemNumber === itemNumber)
    .map((photo) => {
      const match = /_(\d+)\.jpe?g$/i.exec(photo.filename);
      return match ? Number(match[1]) : 0;
    });
  return Math.max(0, ...sequences) + 1;
}

export function photoSaveErrorMessage(error: unknown): string {
  if (error instanceof DOMException && error.name === 'QuotaExceededError') {
    return 'This device is out of storage. Free space or export a backup, then try the photo again.';
  }
  if (error instanceof Error && /quota/i.test(error.message)) {
    return 'This device is out of storage. Free space or export a backup, then try the photo again.';
  }
  if (error instanceof Error && error.message) return error.message;
  return 'The photo could not be saved on this device.';
}

export function assertSupportedImage(file: File): void {
  if (!file.type.startsWith('image/')) {
    throw new Error(`"${file.name}" is not a supported image. Use a photo from the camera or gallery.`);
  }
}
