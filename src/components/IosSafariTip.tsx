import { useState } from 'react';

const KEY = 'twe-ios-pwa-tip-dismissed';
const SEVEN_DAYS = 7 * 24 * 60 * 60 * 1000;

function isIosSafariTab(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIos =
    /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints ?? 0) > 1);
  if (!isIos) return false;
  const standaloneDisplay = window.matchMedia?.('(display-mode: standalone)').matches ?? false;
  const standaloneNavigator = Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
  return !standaloneDisplay && !standaloneNavigator;
}

function wasDismissedRecently(): boolean {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return false;
    const at = Number(raw);
    return Number.isFinite(at) && Date.now() - at < SEVEN_DAYS;
  } catch {
    return false;
  }
}

/** Reminds iPhone users in a Safari tab that offline audits live separately from the Home Screen app. */
export function IosSafariTip() {
  const [visible, setVisible] = useState(() => isIosSafariTab() && !wasDismissedRecently());
  const [showHow, setShowHow] = useState(false);

  if (!visible) return null;

  return (
    <div
      className="mb-4 rounded-xl border border-line bg-white px-3 py-2 text-sm text-ink"
      role="note"
      data-testid="ios-safari-tip"
    >
      <div className="flex items-start gap-2">
        <p className="min-w-0 flex-1">
          Using Safari? Open TWE Audit from your Home Screen icon so offline audits stay in one place.{' '}
          <button
            type="button"
            className="font-semibold text-teal underline"
            aria-expanded={showHow}
            onClick={() => setShowHow((value) => !value)}
          >
            How to add
          </button>
        </p>
        <button
          type="button"
          aria-label="Dismiss tip"
          className="-mr-1 -mt-1 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-lg text-muted hover:bg-slate-bg"
          onClick={() => {
            try {
              localStorage.setItem(KEY, String(Date.now()));
            } catch {
              // ignore
            }
            setVisible(false);
          }}
        >
          ×
        </button>
      </div>
      {showHow ? (
        <p className="mt-1 rounded-lg bg-slate-bg px-2 py-1 text-xs text-navy">
          Tap Share (the square with an arrow), then Add to Home Screen.
        </p>
      ) : null}
    </div>
  );
}
