import { getCentreCoordinate } from '../data/centreCoordinates';
import type { SiteCheckIn } from '../types';
import { nowIso } from './dates';

const EARTH_RADIUS_M = 6371000;

export function distanceMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_M * c);
}

export function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

export interface GpsPosition {
  lat: number;
  lng: number;
  accuracyMeters: number | null;
}

export function captureGpsPosition(timeoutMs = 12000): Promise<GpsPosition> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('GPS is not available on this device or browser.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          lat: Number(position.coords.latitude.toFixed(6)),
          lng: Number(position.coords.longitude.toFixed(6)),
          accuracyMeters: Number.isFinite(position.coords.accuracy)
            ? Math.round(position.coords.accuracy)
            : null,
        });
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          reject(new Error('Location permission was denied. Allow location access or record a reason below.'));
        } else if (err.code === err.TIMEOUT) {
          reject(new Error('GPS signal timed out. Try again outdoors or record a reason below.'));
        } else {
          reject(new Error('GPS position could not be determined. Try again or record a reason below.'));
        }
      },
      {
        enableHighAccuracy: true,
        timeout: timeoutMs,
        maximumAge: 30000,
      },
    );
  });
}

export function evaluateSiteCheckIn(
  centreName: string,
  position: GpsPosition | null,
  reason = '',
): SiteCheckIn {
  const pin = getCentreCoordinate(centreName);
  const checkedInAt = nowIso();
  if (!position) {
    return {
      status: 'unavailable',
      lat: null,
      lng: null,
      accuracyMeters: null,
      distanceMeters: null,
      allowedRadiusMeters: pin?.radiusMeters ?? null,
      checkedInAt,
      reason: reason.trim(),
      centrePinConfidence: pin?.confidence ?? 'unverified',
    };
  }

  if (!pin || pin.lat === null || pin.lng === null || pin.confidence === 'unverified') {
    return {
      status: 'unverified_centre',
      lat: position.lat,
      lng: position.lng,
      accuracyMeters: position.accuracyMeters,
      distanceMeters: null,
      allowedRadiusMeters: null,
      checkedInAt,
      reason: reason.trim(),
      centrePinConfidence: 'unverified',
    };
  }

  const dist = distanceMeters(position.lat, position.lng, pin.lat, pin.lng);
  const within = dist <= pin.radiusMeters;
  return {
    status: within ? 'verified' : 'outside',
    lat: position.lat,
    lng: position.lng,
    accuracyMeters: position.accuracyMeters,
    distanceMeters: dist,
    allowedRadiusMeters: pin.radiusMeters,
    checkedInAt,
    reason: reason.trim(),
    centrePinConfidence: pin.confidence,
  };
}

export function formatCheckInLogDetail(checkIn: SiteCheckIn): string {
  const coords =
    checkIn.lat !== null && checkIn.lng !== null
      ? `${checkIn.lat.toFixed(5)}, ${checkIn.lng.toFixed(5)}`
      : 'No GPS coordinates';
  if (checkIn.status === 'verified' && checkIn.distanceMeters !== null) {
    return `Verified on site (${formatDistance(checkIn.distanceMeters)}) · ${coords}`;
  }
  if (checkIn.status === 'outside' && checkIn.distanceMeters !== null) {
    return `Outside expected area (${formatDistance(checkIn.distanceMeters)} away) · ${coords}`;
  }
  if (checkIn.status === 'unverified_centre') {
    return `GPS captured (no verified centre pin yet) · ${coords}`;
  }
  return `GPS unavailable · ${coords}`;
}
