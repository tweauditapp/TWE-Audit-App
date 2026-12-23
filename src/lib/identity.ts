import type { ActorStamp, CachedIdentity, UserRole } from '../types';

const IDENTITY_KEY = 'twe-audit-identity';
const LOCAL_AUDITOR_KEY = 'twe-audit-local-auditor';

export function cacheIdentity(identity: CachedIdentity): void {
  localStorage.setItem(IDENTITY_KEY, JSON.stringify(identity));
}

export function readCachedIdentity(): CachedIdentity | null {
  try {
    const raw = localStorage.getItem(IDENTITY_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedIdentity;
    if (!parsed?.userId || !parsed.email) return null;
    return {
      userId: parsed.userId,
      email: parsed.email,
      name: parsed.name || parsed.email,
      role: parsed.role === 'admin' ? 'admin' : 'auditor',
      cachedAt: parsed.cachedAt || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function clearCachedIdentity(): void {
  localStorage.removeItem(IDENTITY_KEY);
}

export function setLocalAuditorLabel(label: string): void {
  localStorage.setItem(LOCAL_AUDITOR_KEY, label.trim());
}

export function getLocalAuditorLabel(): string {
  return localStorage.getItem(LOCAL_AUDITOR_KEY)?.trim() || 'Local auditor';
}

export function currentActor(): ActorStamp {
  const cached = readCachedIdentity();
  if (cached) {
    return { userId: cached.userId, email: cached.email, name: cached.name };
  }
  const label = getLocalAuditorLabel();
  return { userId: '', email: '', name: label };
}

export function currentRole(): UserRole | 'local' {
  return readCachedIdentity()?.role ?? 'local';
}

export function isAdminActor(): boolean {
  return currentRole() === 'admin';
}

export function actorLabel(actor: ActorStamp = currentActor()): string {
  if (actor.email) return `${actor.name} (${actor.email})`;
  return actor.name || 'Local auditor';
}
