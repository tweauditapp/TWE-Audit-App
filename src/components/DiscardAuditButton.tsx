import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { canDiscardAudit, discardAudit } from '../lib/discard';
import type { AuditMeta } from '../types';

/** Subtle Discard button plus an in-app "Are you sure?" modal. Renders nothing for locked, completed or sample audits. */
export function DiscardAuditButton({
  audit,
  label = 'Discard',
  variant = 'card',
  onDiscarded,
}: {
  audit: AuditMeta;
  label?: string;
  variant?: 'card' | 'block';
  onDiscarded?: () => void | Promise<void>;
}) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, busy]);

  if (!canDiscardAudit(audit)) return null;

  async function confirm() {
    setBusy(true);
    setError('');
    try {
      await discardAudit(audit.id);
      // Try to remove it from the cloud straight away; if offline, the next sync does it.
      void import('../lib/supabaseSync')
        .then((m) => (navigator.onLine ? m.syncNow() : undefined))
        .catch(() => undefined);
      setOpen(false);
      if (onDiscarded) await onDiscarded();
      else navigate('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not discard this audit. Nothing was removed.');
    } finally {
      setBusy(false);
    }
  }

  const buttonClass =
    variant === 'block'
      ? 'mt-4 min-h-11 w-full rounded-xl border border-maroon/60 bg-white px-4 text-sm font-semibold text-maroon'
      : 'mt-2 min-h-11 w-full rounded-xl border border-maroon/60 bg-white px-4 text-sm font-semibold text-maroon';

  return (
    <>
      <button type="button" className={buttonClass} onClick={() => setOpen(true)} data-testid="discard-audit-button">
        {label}
      </button>
      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby={'discard-title-' + audit.id}
          data-testid="discard-modal"
          onClick={() => {
            if (!busy) setOpen(false);
          }}
        >
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl" onClick={(event) => event.stopPropagation()}>
            <h2 id={'discard-title-' + audit.id} className="text-lg font-semibold text-navy">
              Discard this audit?
            </h2>
            <p className="mt-2 text-sm text-ink">
              Are you sure you want to discard the in-progress audit for {audit.centreName || 'this centre'}? All answers
              and photos entered for this draft will be permanently removed.
            </p>
            {error ? <p className="mt-2 text-sm font-medium text-maroon">{error}</p> : null}
            <div className="mt-5 grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setOpen(false)}
                className="min-h-12 rounded-xl border border-line bg-white px-3 text-sm font-semibold text-navy disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void confirm()}
                className="min-h-12 rounded-xl bg-risk-h px-3 text-sm font-semibold text-white disabled:opacity-50"
              >
                {busy ? 'Discarding...' : 'Yes, discard audit'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
