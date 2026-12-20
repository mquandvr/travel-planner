export interface TileCoord {
    z: number;
    x: number;
    y: number;
    key: string;
}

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

export const DEFAULT_PRECACHE_ZOOMS: readonly number[] = [11, 12, 13, 14, 15, 16];
export const DEFAULT_PRECACHE_MARGIN_KM = 1.5;
export const DEFAULT_PRECACHE_MAX_TILES = 550;

export function buildTileKey(z: number, x: number, y: number): string {
    return `${z}/${x}/${y}`;
}

export function latLngToTileXY(lat: number, lng: number, zoom: number): { x: number; y: number } {
    const z = Math.max(0, Math.min(20, Math.round(zoom)));
    const n = Math.pow(2, z);
    const clampedLat = Math.max(-85.0511, Math.min(85.0511, lat));
    const rawX = Math.floor(((lng + 180) / 360) * n);
    const x = ((rawX % n) + n) % n;
    const rad = (clampedLat * Math.PI) / 180;
    const rawY = Math.floor(((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n);
    const y = Math.max(0, Math.min(n - 1, rawY));
    return { x, y };
}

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

export function enumerateTilesForBounds(
    bounds: GeoBounds,
    zooms: readonly number[] = DEFAULT_PRECACHE_ZOOMS,
    maxTiles = DEFAULT_PRECACHE_MAX_TILES
): TileCoord[] {
    const cap = Math.max(1, Math.floor(maxTiles));
    const midLat = (bounds.minLat + bounds.maxLat) / 2;
    const midLng = (bounds.minLng + bounds.maxLng) / 2;
    const out: TileCoord[] = [];
    const seen = new Set<string>();

    for (const rawZ of zooms) {
        if (out.length >= cap) break;
        const z = Math.max(0, Math.min(18, Math.round(rawZ)));
        const n = Math.pow(2, z);
        const nw = latLngToTileXY(bounds.maxLat, bounds.minLng, z);
        const se = latLngToTileXY(bounds.minLat, bounds.maxLng, z);
        const center = latLngToTileXY(midLat, midLng, z);

        const minY = Math.min(nw.y, se.y);
        const maxY = Math.max(nw.y, se.y);
        const minX = nw.x <= se.x ? nw.x : Math.max(0, center.x - 2);
        const maxX = nw.x <= se.x ? se.x : Math.min(n - 1, center.x + 2);

        const levelTiles: Array<TileCoord & { dist2: number }> = [];
        for (let x = minX; x <= maxX; x++) {
            for (let y = minY; y <= maxY; y++) {
                const key = buildTileKey(z, x, y);
                if (seen.has(key)) continue;
                const dx = x - center.x;
                const dy = y - center.y;
                levelTiles.push({ z, x, y, key, dist2: dx * dx + dy * dy });
            }
        }
        levelTiles.sort((a, b) => a.dist2 - b.dist2);

        for (const item of levelTiles) {
            if (out.length >= cap) break;
            seen.add(item.key);
            out.push({ z: item.z, x: item.x, y: item.y, key: item.key });
        }
    }

    return out;
}

function buildLevelTileBounds(
    bounds: GeoBounds,
    minCheckZoom: number,
    maxCheckZoom: number
): Map<number, { minX: number; maxX: number; minY: number; maxY: number }> {
    const map = new Map<number, { minX: number; maxX: number; minY: number; maxY: number }>();
    for (let z = minCheckZoom; z <= maxCheckZoom; z++) {
        const nw = latLngToTileXY(bounds.maxLat, bounds.minLng, z);
        const se = latLngToTileXY(bounds.minLat, bounds.maxLng, z);
        map.set(z, {
            minX: Math.min(nw.x, se.x),
            maxX: Math.max(nw.x, se.x),
            minY: Math.min(nw.y, se.y),
            maxY: Math.max(nw.y, se.y)
        });
    }
    return map;
}

export function filterCachedKeysInBounds(
    cachedSizes: ReadonlyMap<string, number>,
    bounds: GeoBounds,
    minCheckZoom = 9,
    maxCheckZoom = 18
): string[] {
    if (cachedSizes.size === 0) return [];
    const levelBounds = buildLevelTileBounds(bounds, minCheckZoom, maxCheckZoom);
    const matched: string[] = [];
    for (const key of cachedSizes.keys()) {
        const parts = key.split('/');
        if (parts.length !== 3) continue;
        const z = Number(parts[0]);
        const b = levelBounds.get(z);
        if (!b) continue;
        const x = Number(parts[1]);
        const y = Number(parts[2]);
        if (x >= b.minX && x <= b.maxX && y >= b.minY && y <= b.maxY) {
            matched.push(key);
        }
    }
    return matched;
}

export function computeCachedZoomRangeForBounds(
    cachedSizes: ReadonlyMap<string, number>,
    bounds: GeoBounds,
    minCheckZoom = 9,
    maxCheckZoom = 18
): CachedZoomRange | null {
    if (cachedSizes.size === 0) return null;
    const levelBounds = buildLevelTileBounds(bounds, minCheckZoom, maxCheckZoom);
    let minZoom = Infinity;
    let maxZoom = -Infinity;
    let count = 0;
    let totalBytes = 0;

    for (const [key, bytes] of cachedSizes.entries()) {
        if (!Number.isFinite(bytes) || bytes <= 0) continue;
        const parts = key.split('/');
        if (parts.length !== 3) continue;
        const z = Number(parts[0]);
        const b = levelBounds.get(z);
        if (!b) continue;
        const x = Number(parts[1]);
        const y = Number(parts[2]);
        if (x >= b.minX && x <= b.maxX && y >= b.minY && y <= b.maxY) {
            count++;
            totalBytes += bytes;
            if (z < minZoom) minZoom = z;
            if (z > maxZoom) maxZoom = z;
        }
    }

    if (count === 0 || !Number.isFinite(minZoom) || !Number.isFinite(maxZoom)) return null;
    return { minZoom, maxZoom, count, totalBytes };
}

export function clampZoomToRange(zoom: number, range: CachedZoomRange | null, fallbackMin = 9, fallbackMax = 16): number {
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
