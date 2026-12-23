import { useState } from 'react';
import { getCentreCoordinate, saveCustomCentrePin } from '../data/centreCoordinates';
import {
  captureGpsPosition,
  evaluateSiteCheckIn,
  formatDistance,
} from '../lib/geolocation';
import type { SiteCheckIn } from '../types';

function formatCheckInTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

export function SiteCheckInBadge({ checkIn }: { checkIn?: SiteCheckIn | null }) {
  if (!checkIn) return null;
  let badgeClass = 'bg-slate-bg text-navy ring-1 ring-line';
  let label = 'GPS check-in recorded';
  if (checkIn.status === 'verified') {
    badgeClass = 'bg-risk-l/15 text-risk-l ring-1 ring-risk-l/30';
    label =
      checkIn.distanceMeters !== null
        ? `Verified on site (${formatDistance(checkIn.distanceMeters)} from centre)`
        : 'Verified on site';
  } else if (checkIn.status === 'outside') {
    badgeClass = 'bg-risk-h/10 text-risk-h ring-1 ring-risk-h/30';
    label =
      checkIn.distanceMeters !== null
        ? `Outside expected area (${formatDistance(checkIn.distanceMeters)} away)`
        : 'Outside expected area';
  } else if (checkIn.status === 'unverified_centre') {
    badgeClass = 'bg-risk-m/20 text-ink ring-1 ring-risk-m/50';
    label = 'GPS captured (centre pin not yet verified)';
  } else {
    badgeClass = 'bg-risk-h/10 text-risk-h ring-1 ring-risk-h/30';
    label = 'GPS unavailable';
  }

  return (
    <div className={`mt-3 rounded-xl px-3 py-2 text-xs font-medium ${badgeClass}`}>
      <p className="font-semibold">{label}</p>
      <p className="mt-0.5 opacity-90">
        {formatCheckInTime(checkIn.checkedInAt)}
        {checkIn.lat !== null && checkIn.lng !== null
          ? ` · ${checkIn.lat.toFixed(5)}, ${checkIn.lng.toFixed(5)}`
          : ''}
      </p>
      {checkIn.reason ? <p className="mt-1">Reason: {checkIn.reason}</p> : null}
    </div>
  );
}

export function SiteCheckInCard({
  centreName,
  checkIn,
  disabled,
  onCheckIn,
}: {
  centreName: string;
  checkIn: SiteCheckIn | null;
  disabled?: boolean;
  onCheckIn: (next: SiteCheckIn) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [gpsError, setGpsError] = useState('');
  const [reasonDraft, setReasonDraft] = useState(checkIn?.reason ?? '');
  const [pinSavedMsg, setPinSavedMsg] = useState('');

  const pin = getCentreCoordinate(centreName);
  const needsReason = checkIn?.status === 'outside' || checkIn?.status === 'unavailable';
  const canSaveCustomPin =
    Boolean(centreName.trim()) &&
    checkIn?.lat !== null &&
    checkIn?.lng !== null &&
    checkIn !== null &&
    (!pin || pin.confidence === 'approximate' || pin.confidence === 'unverified');

  async function handleCheckIn() {
    if (!centreName.trim() || disabled) return;
    setBusy(true);
    setGpsError('');
    setPinSavedMsg('');
    try {
      const pos = await captureGpsPosition();
      const result = evaluateSiteCheckIn(centreName, pos, reasonDraft);
      onCheckIn(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'GPS position could not be captured.';
      setGpsError(msg);
      const fallback = evaluateSiteCheckIn(centreName, null, reasonDraft);
      onCheckIn(fallback);
    } finally {
      setBusy(false);
    }
  }

  function handleSaveReason() {
    if (!checkIn) return;
    onCheckIn({ ...checkIn, reason: reasonDraft.trim() });
  }

  function handleSavePin() {
    if (!centreName.trim() || !checkIn || checkIn.lat === null || checkIn.lng === null) return;
    saveCustomCentrePin(centreName, checkIn.lat, checkIn.lng);
    const updated = evaluateSiteCheckIn(
      centreName,
      { lat: checkIn.lat, lng: checkIn.lng, accuracyMeters: checkIn.accuracyMeters },
      '',
    );
    setReasonDraft('');
    setPinSavedMsg('Saved exact centre pin on this device.');
    onCheckIn(updated);
  }

  return (
    <section className="rounded-xl border border-line bg-slate-bg p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-navy">Site GPS check-in</p>
          <p className="mt-0.5 text-xs text-muted">
            Confirms the auditor is at the selected RFA Centre. Never blocks site work if signal is weak.
          </p>
        </div>
        <button
          type="button"
          disabled={disabled || busy || !centreName.trim()}
          onClick={() => void handleCheckIn()}
          className="min-h-11 shrink-0 rounded-xl bg-navy px-3 text-xs font-semibold text-white disabled:opacity-50 sm:text-sm"
        >
          {busy ? 'Checking GPS...' : checkIn ? 'Re-check GPS' : 'Check in on site (GPS)'}
        </button>
      </div>

      {!centreName.trim() ? (
        <p className="mt-2 text-xs text-muted">Select an RFA Centre above before checking in.</p>
      ) : pin ? (
        <p className="mt-2 text-xs text-muted">
          Centre pin: {pin.address}
          {pin.confidence === 'exact' || pin.confidence === 'custom'
            ? ` (within ${formatDistance(pin.radiusMeters)})`
            : pin.confidence === 'approximate'
              ? ` (approximate area, ${formatDistance(pin.radiusMeters)} radius)`
              : ' (no exact pin yet)'}
        </p>
      ) : null}

      {gpsError ? <p className="mt-2 text-xs font-medium text-maroon">{gpsError}</p> : null}

      <SiteCheckInBadge checkIn={checkIn} />

      {needsReason && checkIn ? (
        <div className="mt-3 grid gap-2 rounded-xl bg-white p-2.5 ring-1 ring-line">
          <label className="grid gap-1 text-xs font-semibold text-navy">
            Reason (required for audit log)
            <input
              value={reasonDraft}
              disabled={disabled}
              onChange={(event) => setReasonDraft(event.target.value)}
              placeholder="e.g. Clinic is inside mine complex, or indoors with no GPS lock"
              className="min-h-10 rounded-lg border border-line px-2.5 text-sm font-normal"
            />
          </label>
          <button
            type="button"
            disabled={disabled || !reasonDraft.trim()}
            onClick={handleSaveReason}
            className="min-h-10 justify-self-start rounded-lg bg-teal px-3 text-xs font-semibold text-white disabled:opacity-50"
          >
            Save reason
          </button>
        </div>
      ) : null}

      {canSaveCustomPin ? (
        <div className="mt-2.5">
          <button
            type="button"
            disabled={disabled}
            onClick={handleSavePin}
            className="min-h-10 rounded-lg border border-teal/40 bg-white px-3 text-xs font-semibold text-teal-dark disabled:opacity-50"
          >
            Save my current GPS as this centre&apos;s exact pin
          </button>
        </div>
      ) : null}

      {pinSavedMsg ? <p className="mt-2 text-xs font-semibold text-risk-l">{pinSavedMsg}</p> : null}
    </section>
  );
}
