export type PinConfidence = 'exact' | 'approximate' | 'unverified' | 'custom';

export interface CentreCoordinate {
  name: string;
  lat: number | null;
  lng: number | null;
  confidence: PinConfidence;
  radiusMeters: number;
  address: string;
}

const CUSTOM_PINS_KEY = 'twe-custom-centre-pins';

export const DEFAULT_CENTRE_COORDINATES: Record<string, CentreCoordinate> = Object.fromEntries(
  ([
  {
    "name": "Sasol Secunda RFA Centre",
    "lat": -26.516111,
    "lng": 29.202778,
    "confidence": "approximate",
    "radiusMeters": 5000,
    "address": "Secunda, Mpumalanga (town centre)"
  },
  {
    "name": "Sasol Sasolburg RFA Centre",
    "lat": -26.810278,
    "lng": 27.821389,
    "confidence": "approximate",
    "radiusMeters": 5000,
    "address": "Sasolburg, Free State (town centre)"
  },
  {
    "name": "Sibanye Stillwater Gold Westonaria RFA Centre",
    "lat": -26.317778,
    "lng": 27.651944,
    "confidence": "approximate",
    "radiusMeters": 8000,
    "address": "Westonaria, Gauteng (suburb centre)"
  },
  {
    "name": "Sibanye Stillwater Platinum Rustenburg RFA Centre",
    "lat": -25.665655,
    "lng": 27.241448,
    "confidence": "approximate",
    "radiusMeters": 10000,
    "address": "Rustenburg, North West (city centre)"
  },
  {
    "name": "Sibanye Stillwater Platinum Marikana RFA Centre",
    "lat": -25.687936,
    "lng": 27.491537,
    "confidence": "approximate",
    "radiusMeters": 5000,
    "address": "Marikana, North West (town centre)"
  },
  {
    "name": "Harmony Mponeng RFA Centre",
    "lat": -26.438043,
    "lng": 27.431156,
    "confidence": "approximate",
    "radiusMeters": 2500,
    "address": "Mponeng Gold Mine, near Carletonville, Gauteng (mine complex)"
  },
  {
    "name": "Harmony Orkney RFA Centre",
    "lat": -26.975276,
    "lng": 26.671926,
    "confidence": "approximate",
    "radiusMeters": 6000,
    "address": "Orkney, North West (town centre)"
  },
  {
    "name": "Harmony Welkom RFA Centre",
    "lat": -27.982298,
    "lng": 26.737969,
    "confidence": "approximate",
    "radiusMeters": 8000,
    "address": "Welkom, Free State (city centre)"
  },
  {
    "name": "Assmang Black Rock RFA Centre",
    "lat": -27.133306,
    "lng": 22.833306,
    "confidence": "approximate",
    "radiusMeters": 3000,
    "address": "Black Rock mine area, near Hotazel, Northern Cape (mine complex)"
  },
  {
    "name": "Assmang Kathu RFA Centre",
    "lat": -27.8554,
    "lng": 23.0134,
    "confidence": "approximate",
    "radiusMeters": 4000,
    "address": "Khumani Mine, south of Kathu, Northern Cape (mine complex)"
  },
  {
    "name": "Anglo American Kathu RFA Centre",
    "lat": -27.799368,
    "lng": 22.98574,
    "confidence": "approximate",
    "radiusMeters": 5000,
    "address": "Sishen Mine, Kathu, Northern Cape (mine locality)"
  },
  {
    "name": "Anglo American Kolomela RFA Centre",
    "lat": -28.385246,
    "lng": 22.981945,
    "confidence": "approximate",
    "radiusMeters": 3000,
    "address": "Kolomela Mine, near Postmasburg, Northern Cape (mine complex)"
  },
  {
    "name": "Anglo American Postmasburg RFA Centre",
    "lat": -28.326667,
    "lng": 23.068889,
    "confidence": "approximate",
    "radiusMeters": 8000,
    "address": "Postmasburg, Northern Cape (town centre)"
  },
  {
    "name": "Anglo American Mokopane RFA Centre",
    "lat": -24.183333,
    "lng": 29.016667,
    "confidence": "approximate",
    "radiusMeters": 5000,
    "address": "Mokopane, Limpopo (town centre)"
  },
  {
    "name": "Anglo American Amandelbult RFA Centre",
    "lat": -24.816667,
    "lng": 27.300278,
    "confidence": "approximate",
    "radiusMeters": 4000,
    "address": "Amandelbult (R.P.M. Amandelbult), Limpopo (mine town)"
  },
  {
    "name": "Anglo American Musina RFA Centre",
    "lat": null,
    "lng": null,
    "confidence": "unverified",
    "radiusMeters": 500,
    "address": "Musina, Limpopo (could be in town or at Venetia Mine)"
  },
  {
    "name": "Platinum Health Swartklip RFA Centre",
    "lat": -24.93867,
    "lng": 27.154762,
    "confidence": "approximate",
    "radiusMeters": 1500,
    "address": "Union Mine Hospital, Hospital Street, Swartklip, Limpopo"
  },
  {
    "name": "Platinum Health Burgersfort RFA Centre",
    "lat": null,
    "lng": null,
    "confidence": "unverified",
    "radiusMeters": 500,
    "address": "Burgersfort area, Limpopo (candidate sites differ)"
  },
  {
    "name": "Impala Platinum Rustenburg RFA Centre",
    "lat": -25.533735,
    "lng": 27.200905,
    "confidence": "approximate",
    "radiusMeters": 2000,
    "address": "Impala Platinum Mines Hospital (Bafokeng Hospital), north of Rustenburg, North West"
  },
  {
    "name": "South 32 Hotazel RFA Centre",
    "lat": -27.199804,
    "lng": 22.95703,
    "confidence": "approximate",
    "radiusMeters": 8000,
    "address": "Hotazel, Northern Cape (town centre)"
  },
  {
    "name": "Seriti Middelburg RFA Centre",
    "lat": -25.767801,
    "lng": 29.455523,
    "confidence": "approximate",
    "radiusMeters": 10000,
    "address": "Middelburg, Mpumalanga (town centre)"
  },
  {
    "name": "Delclin Delmas RFA Centre",
    "lat": -26.1494,
    "lng": 28.6852,
    "confidence": "exact",
    "radiusMeters": 500,
    "address": "Delclin Occupational Health, 35 4th Avenue, Delmas, 2210"
  },
  {
    "name": "SINCOT Secunda RFA Centre",
    "lat": -26.508064,
    "lng": 29.181471,
    "confidence": "exact",
    "radiusMeters": 500,
    "address": "Sauerman Occupational Therapists (SINCOT), A1 Grand Palace Building, Heunis Street, Secunda, 2302"
  },
  {
    "name": "Fitness Factory Kathu RFA Centre",
    "lat": -27.690159,
    "lng": 23.058929,
    "confidence": "exact",
    "radiusMeters": 500,
    "address": "The Fitness Factory, Sishen Golf Club, Hans Coetzee Way/Street, Kathu, 8446"
  },
  {
    "name": "Occ-T is Ability Klerksdorp RFA Centre",
    "lat": -26.862538,
    "lng": 26.665681,
    "confidence": "approximate",
    "radiusMeters": 5000,
    "address": "Klerksdorp, North West (town centre)"
  }
] as CentreCoordinate[]).map((entry) => [entry.name, entry]),
);

export function readCustomCentrePins(): Record<string, { lat: number; lng: number; savedAt: string }> {
  try {
    const raw = localStorage.getItem(CUSTOM_PINS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, { lat: number; lng: number; savedAt: string }>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveCustomCentrePin(centreName: string, lat: number, lng: number): void {
  try {
    const current = readCustomCentrePins();
    current[centreName] = { lat, lng, savedAt: new Date().toISOString() };
    localStorage.setItem(CUSTOM_PINS_KEY, JSON.stringify(current));
  } catch {
    // Ignore storage errors in private browsing.
  }
}

export function getCentreCoordinate(centreName: string): CentreCoordinate | null {
  const trimmed = centreName.trim();
  if (!trimmed) return null;
  const custom = readCustomCentrePins()[trimmed];
  const base = DEFAULT_CENTRE_COORDINATES[trimmed];
  if (custom && Number.isFinite(custom.lat) && Number.isFinite(custom.lng)) {
    return {
      name: trimmed,
      lat: custom.lat,
      lng: custom.lng,
      confidence: 'custom',
      radiusMeters: 500,
      address: base?.address || 'Saved exact site pin',
    };
  }
  return base ?? null;
}
