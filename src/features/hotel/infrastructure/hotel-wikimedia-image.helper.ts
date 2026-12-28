import type { HotelOption } from '../../../core';
import { loadUiPreferences } from '../../../core/ui/ui-preferences.store';
import {
    batchPreResolveWikipediaImages,
    clearPlaceImageCache,
    resolvePlaceRealImage,
    TARGET_GALLERY_PHOTOS,
    type PlaceImageResolveOptions,
    type PlaceImageSource
} from '../../../services/place-image.helper';

export interface HotelWikimediaQuery {
    name: string;
    destination?: string;
    lat?: number;
    lng?: number;
    osmTags?: Record<string, string>;
}

export interface HotelImageResolution {
    url: string;
    urls: string[];
    source: PlaceImageSource;
    isCached: boolean;
}

export type WikimediaImageOptions = PlaceImageResolveOptions;

export const LOCAL_HOTEL_FALLBACK_IMAGES: readonly string[] = [];

export function pickLocalHotelFallbackGallery(_seed: string, _count = TARGET_GALLERY_PHOTOS): string[] {
    return [];
}

export function clearHotelWikimediaImageCache(): void {
    clearPlaceImageCache();
}

export async function resolveHotelImageFromWikimedia(
    input: HotelWikimediaQuery,
    opts: WikimediaImageOptions = {}
): Promise<HotelImageResolution> {
    if (loadUiPreferences().imageQuality === 'text_only') {
        return { url: '', urls: [], source: 'local-fallback', isCached: false };
    }
    const resolved = await resolvePlaceRealImage({
        name: input.name,
        destination: input.destination,
        category: 'hotel',
        lat: input.lat,
        lng: input.lng,
        osmTags: input.osmTags
    }, opts);

    if (resolved && resolved.urls.length > 0) return resolved;

    return { url: '', urls: [], source: 'local-fallback', isCached: false };
}

export type OsmTagMap = Record<string, Record<string, string>>;

function countRealHotelUrls(hotel: HotelOption): number {
    const set = new Set<string>();
    const all = [hotel.imageUrl, ...(hotel.images || [])];
    for (const raw of all) {
        const clean = String(raw || '').trim();
        if (/^(https?:\/\/|blob:)/i.test(clean)) set.add(clean);
    }
    return set.size;
}

export async function enrichHotelsWithWikimediaImages(
    hotels: HotelOption[],
    destination: string,
    osmTagsByHotelId: OsmTagMap = {},
    opts: WikimediaImageOptions = {},
    maxCount = 12
): Promise<HotelOption[]> {
    const out = hotels.map(h => ({ ...h }));
    const targets = out.filter(h => countRealHotelUrls(h) < 1).slice(0, Math.max(0, maxCount));
    if (targets.length === 0) return out;
    await batchPreResolveWikipediaImages(
        targets.map(h => ({ name: h.name, destination, category: 'hotel' as const, lat: h.lat, lng: h.lng, osmTags: osmTagsByHotelId[h.id] })),
        destination,
        opts
    ).catch(() => undefined);
    const queue = [...targets];
    const perItemOpts: WikimediaImageOptions = { ...opts, targetCount: opts.targetCount ?? 1 };
    const worker = async () => {
        while (queue.length > 0 && !opts.signal?.aborted) {
            const hotel = queue.shift()!;
            const resolved = await resolveHotelImageFromWikimedia(
                {
                    name: hotel.name,
                    destination,
                    lat: hotel.lat,
                    lng: hotel.lng,
                    osmTags: osmTagsByHotelId[hotel.id]
                },
                perItemOpts
            );
            const existingReal = [hotel.imageUrl, ...(hotel.images || [])]
                .filter((u): u is string => /^(https?:\/\/|blob:)/i.test(String(u || '').trim()));
            const merged = [...new Set([...existingReal, ...resolved.urls])];
            hotel.imageUrl = merged[0];
            hotel.images = merged;
        }
    };
    const concurrency = Math.max(1, Math.min(2, opts.concurrency ?? 2, targets.length));
    await Promise.all(Array.from({ length: concurrency }, () => worker()));
    return out;
}
