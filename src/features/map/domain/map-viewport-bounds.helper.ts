export interface LatLngPoint {
    lat: number;
    lng: number;
}

export interface GeoBounds {
    minLat: number;
    maxLat: number;
    minLng: number;
    maxLng: number;
}

export interface CachedZoomRange {
    minZoom: number;
    maxZoom: number;
    count: number;
    totalBytes: number;
}

export interface FitViewportOptions {
    width: number;
    height: number;
    padX: number;
    padY: number;
    fallbackLat: number | null;
    fallbackLng: number | null;
    fallbackZoom?: number;
    outlierDelta?: number;
}

export const DEFAULT_PRECACHE_MARGIN_KM = 1.5;

export function computePaddedBounds(
    points: LatLngPoint[],
    marginKm = DEFAULT_PRECACHE_MARGIN_KM
): GeoBounds | null {
    const valid = points.filter(p => Number.isFinite(p.lat) && Number.isFinite(p.lng));
    if (valid.length === 0) return null;

    let list = valid;
    if (valid.length > 2) {
        const lats = valid.map(p => p.lat).sort((a, b) => a - b);
        const lngs = valid.map(p => p.lng).sort((a, b) => a - b);
        const medLat = lats[Math.floor(lats.length / 2)];
        const medLng = lngs[Math.floor(lngs.length / 2)];
        const inliers = valid.filter(p => Math.abs(p.lat - medLat) <= 1.35 && Math.abs(p.lng - medLng) <= 1.35);
        if (inliers.length > 0) list = inliers;
    }

    let minLat = Infinity;
    let maxLat = -Infinity;
    let minLng = Infinity;
    let maxLng = -Infinity;
    for (const p of list) {
        if (p.lat < minLat) minLat = p.lat;
        if (p.lat > maxLat) maxLat = p.lat;
        if (p.lng < minLng) minLng = p.lng;
        if (p.lng > maxLng) maxLng = p.lng;
    }

    const safeMargin = Math.max(0.2, marginKm);
    const midLat = (minLat + maxLat) / 2;
    const latPad = safeMargin / 111.32;
    const cosLat = Math.max(0.2, Math.cos((midLat * Math.PI) / 180));
    const lngPad = safeMargin / (111.32 * cosLat);

    return {
        minLat: Math.max(-85, minLat - latPad),
        maxLat: Math.min(85, maxLat + latPad),
        minLng: Math.max(-180, minLng - lngPad),
        maxLng: Math.min(180, maxLng + lngPad)
    };
}

export function clampZoomToRange(
    zoom: number,
    range: CachedZoomRange | null,
    fallbackMin = 9,
    fallbackMax = 16
): number {
    const minZ = range ? range.minZoom : fallbackMin;
    const maxZ = range ? range.maxZoom : fallbackMax;
    return Math.max(minZ, Math.min(maxZ, Math.round(zoom)));
}

export function formatTileCacheBytes(bytes: number): string {
    if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
    if (bytes < 1024 * 1024) {
        return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    }
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function projectToWorldPx(lat: number, lng: number, zoom: number): { x: number; y: number } {
    const scale = 256 * Math.pow(2, zoom);
    const x = ((lng + 180) / 360) * scale;
    const sinLat = Math.max(-0.9999, Math.min(0.9999, Math.sin((lat * Math.PI) / 180)));
    const y = (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * scale;
    return { x, y };
}

export function computeFitViewport(
    points: LatLngPoint[],
    opts: FitViewportOptions
): { lat: number; lng: number; zoom: number } | null {
    const valid = points.filter(p => Number.isFinite(p.lat) && Number.isFinite(p.lng));
    if (valid.length === 0) {
        return opts.fallbackLat !== null && opts.fallbackLng !== null
            ? { lat: opts.fallbackLat, lng: opts.fallbackLng, zoom: opts.fallbackZoom ?? 12 }
            : null;
    }

    const delta = opts.outlierDelta ?? 1.35;
    const lats = valid.map(p => p.lat).sort((a, b) => a - b);
    const lngs = valid.map(p => p.lng).sort((a, b) => a - b);
    const medLat = lats[Math.floor(lats.length / 2)];
    const medLng = lngs[Math.floor(lngs.length / 2)];
    const inliers = valid.filter(p => Math.abs(p.lat - medLat) <= delta && Math.abs(p.lng - medLng) <= delta);
    const list = inliers.length > 0 ? inliers : valid;

    let minLat = Infinity, maxLat = -Infinity, minLng = Infinity, maxLng = -Infinity;
    for (const p of list) {
        if (p.lat < minLat) minLat = p.lat;
        if (p.lat > maxLat) maxLat = p.lat;
        if (p.lng < minLng) minLng = p.lng;
        if (p.lng > maxLng) maxLng = p.lng;
    }
    const lat = (minLat + maxLat) / 2;
    const lng = (minLng + maxLng) / 2;
    if (list.length === 1) return { lat, lng, zoom: 14 };

    const availW = Math.max(160, opts.width - opts.padX);
    const availH = Math.max(160, opts.height - opts.padY);
    for (let z = 15; z >= 10; z--) {
        const nw = projectToWorldPx(maxLat, minLng, z);
        const se = projectToWorldPx(minLat, maxLng, z);
        if (Math.abs(se.x - nw.x) <= availW && Math.abs(se.y - nw.y) <= availH) {
            return { lat, lng, zoom: z };
        }
    }
    return { lat, lng, zoom: 11 };
}
