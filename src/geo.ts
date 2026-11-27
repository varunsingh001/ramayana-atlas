import { pixelToLonLat, type Point } from './hex.ts';
import { fmt, ui } from './i18n/i18n.ts';

const EARTH_KM = 6371;

/** Great-circle distance in km. */
export function haversineKm(lon1: number, lat1: number, lon2: number, lat2: number): number {
  const r = Math.PI / 180;
  const dLat = (lat2 - lat1) * r, dLon = (lon2 - lon1) * r;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** Length in km of a world-space polyline. */
export function polylineKm(pts: Point[]): number {
  let km = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pixelToLonLat(pts[i - 1].x, pts[i - 1].y), b = pixelToLonLat(pts[i].x, pts[i].y);
    km += haversineKm(a.lon, a.lat, b.lon, b.lat);
  }
  return km;
}

/** "≈ 120 km", rounded to a sensible precision (these are approximations of ancient journeys). */
export function formatKm(km: number): string {
  const step = km < 100 ? 5 : km < 1000 ? 10 : 50;
  const v = Math.max(step, Math.round(km / step) * step);
  return fmt(ui().kmApprox, { v: v.toLocaleString('en-IN') });
}
