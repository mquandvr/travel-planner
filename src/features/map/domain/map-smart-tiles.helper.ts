import {
    buildTileKey,
    computePaddedBounds,
    enumerateTilesForBounds,
    latLngToTileXY
} from './map-tile-bounds.helper';
import type { GeoBounds, LatLngPoint, TileCoord } from './map-tile-bounds.helper';

export const OVERVIEW_PRECACHE_ZOOMS: readonly number[] = [11, 12, 13];
export const DETAIL_PRECACHE_ZOOMS: readonly number[] = [14, 15, 16];
export const SMART_PRECACHE_MAX_TILES = 550;
export const DEFAULT_DETAIL_RADIUS_KM = 1.2;
export const MAX_OFFLINE_OVERZOOM = 18;
export const DEFAULT_OVERZOOM_MAX_DEPTH = 7;

export interface SmartPrecacheOptions {
    overviewZooms?: readonly number[];
    detailZooms?: readonly number[];
    overviewMarginKm?: number;
    detailRadiusKm?: number;
    maxTiles?: number;
}

export interface ParentTileLookup {
    parentZ: number;
    parentX: number;
    parentY: number;
    parentKey: string;
    deltaZ: number;
    cropX: number;
    cropY: number;
    cropSize: number;
}

export function computeParentTileLookup(
    z: number,
    x: number,
    y: number,
    deltaZ: number
): ParentTileLookup | null {
    if (!Number.isFinite(z) || !Number.isFinite(x) || !Number.isFinite(y)) return null;
    if (deltaZ < 1 || z - deltaZ < 0) return null;
    const scale = Math.pow(2, deltaZ);
    const parentZ = z - deltaZ;
    const parentX = Math.floor(x / scale);
    const parentY = Math.floor(y / scale);
    const offsetX = x - parentX * scale;
    const offsetY = y - parentY * scale;
    const cropSize = 1 / scale;
    return {
        parentZ,
        parentX,
        parentY,
        parentKey: buildTileKey(parentZ, parentX, parentY),
        deltaZ,
        cropX: offsetX * cropSize,
        cropY: offsetY * cropSize,
        cropSize
    };
}

export function findNearestParentLookupInIndex(
    cachedSizes: ReadonlyMap<string, number>,
    z: number,
    x: number,
    y: number,
    maxDepth = DEFAULT_OVERZOOM_MAX_DEPTH
): ParentTileLookup | null {
    const limit = Math.min(z, Math.max(1, Math.floor(maxDepth)));
    for (let deltaZ = 1; deltaZ <= limit; deltaZ++) {
        const lookup = computeParentTileLookup(z, x, y, deltaZ);
        if (!lookup) break;
        const size = cachedSizes.get(lookup.parentKey);
        if (size !== undefined && size > 0) return lookup;
    }
    return null;
}

function filterInlierPoints(points: LatLngPoint[]): LatLngPoint[] {
    const valid = points.filter(p => Number.isFinite(p.lat) && Number.isFinite(p.lng));
    if (valid.length <= 2) return valid;
    const lats = valid.map(p => p.lat).sort((a, b) => a - b);
    const lngs = valid.map(p => p.lng).sort((a, b) => a - b);
    const medLat = lats[Math.floor(lats.length / 2)];
    const medLng = lngs[Math.floor(lngs.length / 2)];
    const inliers = valid.filter(p => Math.abs(p.lat - medLat) <= 1.35 && Math.abs(p.lng - medLng) <= 1.35);
    return inliers.length > 0 ? inliers : valid;
}

function pointBoxBounds(point: LatLngPoint, radiusKm: number): GeoBounds {
    const safeRadius = Math.max(0.2, radiusKm);
    const latPad = safeRadius / 111.32;
    const cosLat = Math.max(0.2, Math.cos((point.lat * Math.PI) / 180));
    const lngPad = safeRadius / (111.32 * cosLat);
    return {
        minLat: Math.max(-85, point.lat - latPad),
        maxLat: Math.min(85, point.lat + latPad),
        minLng: Math.max(-180, point.lng - lngPad),
        maxLng: Math.min(180, point.lng + lngPad)
    };
}

/**
 * 2-layer smart tile enumeration:
 * 1) Overview layer (z11-z13) covering the full trip bounding box (including airport -> center).
 * 2) Detail layer (z14-z16) covering ~1.2 km radius around each stop/hotel, skipping empty gaps.
 */
export function enumerateSmartTripTiles(
    points: LatLngPoint[],
    opts: SmartPrecacheOptions = {}
): TileCoord[] {
    const inliers = filterInlierPoints(points);
    if (inliers.length === 0) return [];

    const cap = Math.max(1, Math.floor(opts.maxTiles ?? SMART_PRECACHE_MAX_TILES));
    const overviewZooms = opts.overviewZooms ?? OVERVIEW_PRECACHE_ZOOMS;
    const detailZooms = opts.detailZooms ?? DETAIL_PRECACHE_ZOOMS;
    const overviewMarginKm = opts.overviewMarginKm ?? 1.5;
    const detailRadiusKm = opts.detailRadiusKm ?? DEFAULT_DETAIL_RADIUS_KM;

    const out: TileCoord[] = [];
    const seen = new Set<string>();

    const overviewBounds = computePaddedBounds(inliers, overviewMarginKm);
    if (overviewBounds && overviewZooms.length > 0) {
        const overviewCap = Math.min(cap, Math.max(24, Math.floor(cap * 0.4)));
        const overviewTiles = enumerateTilesForBounds(overviewBounds, overviewZooms, overviewCap);
        for (const tk of overviewTiles) {
            if (out.length >= cap) return out;
            if (seen.has(tk.key)) continue;
            seen.add(tk.key);
            out.push(tk);
        }
    }

    for (const rawZ of detailZooms) {
        if (out.length >= cap) break;
        const z = Math.max(0, Math.min(MAX_OFFLINE_OVERZOOM, Math.round(rawZ)));
        const n = Math.pow(2, z);
        const levelMap = new Map<string, TileCoord & { dist2: number }>();

        for (const pt of inliers) {
            const box = pointBoxBounds(pt, detailRadiusKm);
            const nw = latLngToTileXY(box.maxLat, box.minLng, z);
            const se = latLngToTileXY(box.minLat, box.maxLng, z);
            const center = latLngToTileXY(pt.lat, pt.lng, z);
            const minY = Math.min(nw.y, se.y);
            const maxY = Math.max(nw.y, se.y);
            const minX = nw.x <= se.x ? nw.x : Math.max(0, center.x - 2);
            const maxX = nw.x <= se.x ? se.x : Math.min(n - 1, center.x + 2);

            for (let x = minX; x <= maxX; x++) {
                for (let y = minY; y <= maxY; y++) {
                    const key = buildTileKey(z, x, y);
                    if (seen.has(key)) continue;
                    const dx = x - center.x;
                    const dy = y - center.y;
                    const dist2 = dx * dx + dy * dy;
                    const prev = levelMap.get(key);
                    if (!prev || dist2 < prev.dist2) {
                        levelMap.set(key, { z, x, y, key, dist2 });
                    }
                }
            }
        }

        const sorted = Array.from(levelMap.values()).sort((a, b) => a.dist2 - b.dist2);
        for (const item of sorted) {
            if (out.length >= cap) break;
            seen.add(item.key);
            out.push({ z: item.z, x: item.x, y: item.y, key: item.key });
        }
    }

    return out;
}
