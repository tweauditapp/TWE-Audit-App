import { downloadBlob } from './images';
import type { AuditBundle } from '../types';

async function blobToBase64(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export async function exportAuditBackup(bundle: AuditBundle): Promise<void> {
  const photos = await Promise.all(
    bundle.photos.map(async (photo) => ({
      ...photo,
      blob: undefined,
      dataBase64: await blobToBase64(photo.blob),
    })),
  );
  const docAttachments = await Promise.all(
    bundle.docAttachments.map(async (attachment) => ({
      ...attachment,
      blob: undefined,
      dataBase64: await blobToBase64(attachment.blob),
    })),
  );
  const payload = {
    exportedAt: new Date().toISOString(),
    audit: bundle.audit,
    responses: bundle.responses,
    photos,
    documentationItems: bundle.documentationItems,
    docAttachments,
    qrReview: bundle.qrReview,
    followUp: bundle.followUp,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const centre = bundle.audit.centreName.replace(/[^\w]+/g, '-').replace(/^-|-$/g, '');
  downloadBlob(blob, `${centre || 'RFA-Centre'}-Audit-Backup-${bundle.audit.auditDate || 'undated'}.json`);
}
