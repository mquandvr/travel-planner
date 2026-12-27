import {
    DEFAULT_OVERZOOM_MAX_DEPTH,
    findNearestParentLookupInIndex
} from '../domain/map-smart-tiles.helper';
import type { ParentTileLookup } from '../domain/map-smart-tiles.helper';
import { buildTileKey, type MapTileLang } from '../domain/map-tile-bounds.helper';

export interface ResolvedTileResult {
    url: string;
    isOverzoomed: boolean;
    parentZ: number;
    deltaZ: number;
}

const MAX_OVERZOOM_CACHE_ENTRIES = 180;
const overzoomUrlMap = new Map<string, string>();
const overzoomInFlight = new Map<string, Promise<string | null>>();

function revokeIfBlobUrl(url: string): void {
    if (url.startsWith('blob:') && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
        try { URL.revokeObjectURL(url); } catch { /* ignore */ }
    }
}

function storeOverzoomUrl(key: string, url: string): void {
    if (overzoomUrlMap.size >= MAX_OVERZOOM_CACHE_ENTRIES) {
        const oldestKey = overzoomUrlMap.keys().next().value!;
        revokeIfBlobUrl(overzoomUrlMap.get(oldestKey)!);
        overzoomUrlMap.delete(oldestKey);
    }
    overzoomUrlMap.set(key, url);
}

async function loadImageFromBlob(blob: Blob): Promise<HTMLImageElement | null> {
    if (typeof Image === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
        return null;
    }
    const tempUrl = URL.createObjectURL(blob);
    return new Promise<HTMLImageElement | null>(resolve => {
        const tileImageElement = new Image();
        tileImageElement.onload = () => {
            revokeIfBlobUrl(tempUrl);
            resolve(tileImageElement);
        };
        tileImageElement.onerror = () => {
            revokeIfBlobUrl(tempUrl);
            resolve(null);
        };
        tileImageElement.src = tempUrl;
    });
}

async function canvasToObjectUrl(canvas: HTMLCanvasElement): Promise<string | null> {
    if (typeof canvas.toBlob === 'function' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
        const outBlob = await new Promise<Blob | null>(resolve => {
            try {
                canvas.toBlob(b => resolve(b), 'image/png');
            } catch {
                resolve(null);
            }
        });
        if (outBlob && outBlob.size > 0) {
            return URL.createObjectURL(outBlob);
        }
    }
    try {
        return canvas.toDataURL('image/png');
    } catch {
        return null;
    }
}

async function cropBlobOnCanvas(
    parentBlob: Blob,
    lookup: ParentTileLookup,
    tileSize: number
): Promise<string | null> {
    if (typeof document === 'undefined') return null;

    let bitmap: ImageBitmap | null = null;
    let source: CanvasImageSource | null = null;
    let srcW = tileSize;
    let srcH = tileSize;

    let outUrl: string | null = null;
    try {
        if (typeof createImageBitmap === 'function') {
            try {
                bitmap = await createImageBitmap(parentBlob);
                source = bitmap;
                srcW = bitmap.width || tileSize;
                srcH = bitmap.height || tileSize;
            } catch {
                bitmap = null;
            }
        }

        if (!source) {
            const tileImageElement = await loadImageFromBlob(parentBlob);
            if (!tileImageElement) return null;
            source = tileImageElement;
            srcW = tileImageElement.naturalWidth || tileImageElement.width || tileSize;
            srcH = tileImageElement.naturalHeight || tileImageElement.height || tileSize;
        }

        const canvasCanvas = document.createElement('canvas');
        canvasCanvas.width = tileSize;
        canvasCanvas.height = tileSize;
        const ctx = canvasCanvas.getContext('2d');
        if (ctx) {
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';

            const sx = lookup.cropX * srcW;
            const sy = lookup.cropY * srcH;
            const sw = Math.max(1, lookup.cropSize * srcW);
            const sh = Math.max(1, lookup.cropSize * srcH);

            ctx.drawImage(source, sx, sy, sw, sh, 0, 0, tileSize, tileSize);
            outUrl = await canvasToObjectUrl(canvasCanvas);
        }
    } catch {
        outUrl = null;
    }
    if (bitmap && typeof bitmap.close === 'function') {
        try { bitmap.close(); } catch { /* ignore */ }
    }
    return outUrl;
}

export async function renderOverzoomTileUrl(
    targetKey: string,
    parentBlob: Blob,
    lookup: ParentTileLookup,
    tileSize = 256
): Promise<string | null> {
    const cacheKey = `${targetKey}|${lookup.parentKey}`;
    const cached = overzoomUrlMap.get(cacheKey);
    if (cached) return cached;

    const pending = overzoomInFlight.get(cacheKey);
    if (pending) return pending;

    const task = cropBlobOnCanvas(parentBlob, lookup, tileSize)
        .then(url => {
            if (url) storeOverzoomUrl(cacheKey, url);
            return url;
        })
        .finally(() => {
            overzoomInFlight.delete(cacheKey);
        });

    overzoomInFlight.set(cacheKey, task);
    return task;
}

export async function resolveOverzoomTile(
    keySizeMap: ReadonlyMap<string, number>,
    readTileBlob: (z: number, x: number, y: number) => Promise<Blob | null>,
    z: number,
    x: number,
    y: number,
    maxDepth = DEFAULT_OVERZOOM_MAX_DEPTH,
    lang?: MapTileLang
): Promise<ResolvedTileResult | null> {
    const lookup = findNearestParentLookupInIndex(keySizeMap, z, x, y, maxDepth, lang);
    if (!lookup) return null;
    const parentBlob = await readTileBlob(lookup.parentZ, lookup.parentX, lookup.parentY);
    if (!parentBlob) return null;
    const url = await renderOverzoomTileUrl(buildTileKey(z, x, y, lang), parentBlob, lookup);
    if (!url) return null;
    return { url, isOverzoomed: true, parentZ: lookup.parentZ, deltaZ: lookup.deltaZ };
}

export function clearOverzoomTileCache(): void {
    for (const url of overzoomUrlMap.values()) {
        revokeIfBlobUrl(url);
    }
    overzoomUrlMap.clear();
    overzoomInFlight.clear();
}
