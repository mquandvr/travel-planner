import type { CachedZoomRange, GeoBounds } from './map-viewport-bounds.helper';

export {
    DEFAULT_PRECACHE_MARGIN_KM,
    clampZoomToRange,
    computeFitViewport,
    computePaddedBounds,
    formatTileCacheBytes
} from './map-viewport-bounds.helper';
export type {
    CachedZoomRange,
    FitViewportOptions,
    GeoBounds,
    LatLngPoint
} from './map-viewport-bounds.helper';

export interface TileCoord {
    z: number;
    x: number;
    y: number;
    key: string;
}

export const DEFAULT_PRECACHE_ZOOMS: readonly number[] = [11, 12, 13, 14, 15, 16];
export const DEFAULT_PRECACHE_MAX_TILES = 550;

export type MapTileLang = 'vi' | 'en';

export function buildTileKey(z: number, x: number, y: number, lang?: MapTileLang): string {
    return lang ? `${lang}/${z}/${x}/${y}` : `${z}/${x}/${y}`;
}

export function buildLocalizedTileUrl(
    z: number,
    x: number,
    y: number,
    lang: MapTileLang = 'vi',
    isLocalProxy = false,
    isCorsFetch = false,
    proxyBaseUrl = ''
): string {
    if (isLocalProxy) return `/api/map-tile/${z}/${x}/${y}.png?lang=${lang}`;
    const cleanProxy = String(proxyBaseUrl || '').trim().replace(/\/+$/, '');
    if (cleanProxy) return `${cleanProxy}/api/map-tile/${z}/${x}/${y}.png?lang=${lang}`;
    if (isCorsFetch) return `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
    return `https://mt1.google.com/vt/lyrs=m&x=${x}&y=${y}&z=${z}&hl=${lang}`;
}

function parseTileKey(key: string, expectedLang?: MapTileLang): { z: number; x: number; y: number } | null {
    const parts = key.split('/');
    if (parts.length === 4) {
        if (expectedLang && parts[0] !== expectedLang) return null;
        return { z: Number(parts[1]), x: Number(parts[2]), y: Number(parts[3]) };
    }
    return parts.length === 3 && !expectedLang ? { z: Number(parts[0]), x: Number(parts[1]), y: Number(parts[2]) } : null;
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
    maxCheckZoom = 18,
    lang?: MapTileLang
): string[] {
    if (cachedSizes.size === 0) return [];
    const levelBounds = buildLevelTileBounds(bounds, minCheckZoom, maxCheckZoom);
    const matched: string[] = [];
    for (const key of cachedSizes.keys()) {
        const parsed = parseTileKey(key, lang);
        if (!parsed) continue;
        const b = levelBounds.get(parsed.z);
        if (b && parsed.x >= b.minX && parsed.x <= b.maxX && parsed.y >= b.minY && parsed.y <= b.maxY) matched.push(key);
    }
    return matched;
}

export function computeCachedZoomRangeForBounds(
    cachedSizes: ReadonlyMap<string, number>,
    bounds: GeoBounds,
    minCheckZoom = 9,
    maxCheckZoom = 18,
    lang?: MapTileLang
): CachedZoomRange | null {
    if (cachedSizes.size === 0) return null;
    const levelBounds = buildLevelTileBounds(bounds, minCheckZoom, maxCheckZoom);
    let minZoom = Infinity, maxZoom = -Infinity, count = 0, totalBytes = 0;

    for (const [key, bytes] of cachedSizes.entries()) {
        if (!Number.isFinite(bytes) || bytes <= 0) continue;
        const parsed = parseTileKey(key, lang);
        if (!parsed) continue;
        const b = levelBounds.get(parsed.z);
        if (b && parsed.x >= b.minX && parsed.x <= b.maxX && parsed.y >= b.minY && parsed.y <= b.maxY) {
            count++;
            totalBytes += bytes;
            if (parsed.z < minZoom) minZoom = parsed.z;
            if (parsed.z > maxZoom) maxZoom = parsed.z;
        }
    }

    if (count === 0) return null;
    return { minZoom, maxZoom, count, totalBytes };
}
