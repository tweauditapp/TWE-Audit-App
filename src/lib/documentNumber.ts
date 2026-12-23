import type { AuditMeta } from '../types';

const DOCUMENT_NUMBER_PATTERN = /^(\d{2})\/(\d{4})$/;

export function isValidDocumentNumber(value: string): boolean {
  return DOCUMENT_NUMBER_PATTERN.test(value.trim());
}

export function yearFromIso(iso: string): string {
  return iso.slice(0, 4);
}

export function suggestDocumentNumber(audits: AuditMeta[], year: string, ignoreId?: string): string {
  const used = audits
    .filter((audit) => audit.id !== ignoreId)
    .map((audit) => audit.documentNumber.trim())
    .filter((value) => value.endsWith(`/${year}`))
    .map((value) => Number(value.slice(0, 2)))
    .filter((value) => Number.isFinite(value));
  const next = (used.length ? Math.max(...used) : 0) + 1;
  return `${String(next).padStart(2, '0')}/${year}`;
}

export function duplicateDocumentNumber(
  audits: AuditMeta[],
  documentNumber: string,
  ignoreId?: string,
): AuditMeta | undefined {
  const needle = documentNumber.trim().toLowerCase();
  return audits.find(
    (audit) => audit.id !== ignoreId && audit.documentNumber.trim().toLowerCase() === needle,
  );
}
