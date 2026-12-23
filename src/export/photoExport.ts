import JSZip from 'jszip';
import { isoToDisplay } from '../lib/dates';
import type { AuditBundle } from '../types';

export async function exportPhotoZip(bundle: AuditBundle): Promise<Blob> {
  const zip = new JSZip();
  const folder = zip.folder('photo-evidence') ?? zip;
  const photos = [...bundle.photos].sort(
    (a, b) => a.itemNumber - b.itemNumber || a.filename.localeCompare(b.filename),
  );
  for (const photo of photos) {
    folder.file(photo.filename, photo.blob);
  }
  const indexLines = [
    'The Work Expert photo evidence pack',
    `Centre: ${bundle.audit.centreName}`,
    `Audit date: ${isoToDisplay(bundle.audit.auditDate)}`,
    `Document No.: ${bundle.audit.documentNumber}`,
    '',
    'Item,Filename,Caption',
    ...photos.map(
      (photo) =>
        `${photo.itemNumber},"${photo.filename}","${photo.caption.replace(/"/g, '""')}"`,
    ),
  ];
  folder.file('photo-index.csv', indexLines.join('\n'));
  return zip.generateAsync({ type: 'blob' });
}

export function photoZipFilename(bundle: AuditBundle): string {
  const centre = bundle.audit.centreName.replace(/[^\w]+/g, '-').replace(/^-|-$/g, '');
  const date = isoToDisplay(bundle.audit.auditDate).replace(/\//g, '-');
  return `${centre || 'RFA-Centre'}-Photo-Evidence-${date || 'undated'}.zip`;
}
