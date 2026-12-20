import type { HotelOption } from '../../../core';
import {
    clearPlaceImageCache,
    isAcceptableRealPhotoUrl,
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
    cached: boolean;
}

export type WikimediaImageOptions = PlaceImageResolveOptions;

export const LOCAL_HOTEL_FALLBACK_IMAGES: readonly string[] = [
    './assets/hotels/hotel-city-design.webp',
    './assets/hotels/hotel-boutique-oldtown.webp',
    './assets/hotels/hotel-river-tower.webp',
    './assets/hotels/hotel-beach-infinity.webp',
    './assets/hotels/hotel-resort-villa.webp',
    './assets/hotels/hotel-lobby-lounge.webp'
];

function stableHash(str: string): number {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return Math.abs(h);
}

export function pickLocalHotelFallbackImage(seed: string): string {
    const idx = stableHash(String(seed || 'hotel')) % LOCAL_HOTEL_FALLBACK_IMAGES.length;
    return LOCAL_HOTEL_FALLBACK_IMAGES[idx];
}

export function pickLocalHotelFallbackGallery(seed: string, count = TARGET_GALLERY_PHOTOS): string[] {
    const start = stableHash(String(seed || 'hotel')) % LOCAL_HOTEL_FALLBACK_IMAGES.length;
    const total = Math.min(Math.max(1, count), LOCAL_HOTEL_FALLBACK_IMAGES.length);
    const out: string[] = [];
    for (let i = 0; i < total; i++) {
        out.push(LOCAL_HOTEL_FALLBACK_IMAGES[(start + i) % LOCAL_HOTEL_FALLBACK_IMAGES.length]);
    }
    return out;
}

export function isAcceptableWikimediaImageUrl(url: string): boolean {
    return isAcceptableRealPhotoUrl(url);
}

export function clearHotelWikimediaImageCache(): void {
    clearPlaceImageCache();
}

export async function resolveHotelImageFromWikimedia(
    input: HotelWikimediaQuery,
    opts: WikimediaImageOptions = {}
): Promise<HotelImageResolution> {
    const resolved = await resolvePlaceRealImage({
        name: input.name,
        destination: input.destination,
        category: 'hotel',
        lat: input.lat,
        lng: input.lng,
        osmTags: input.osmTags
    }, opts);

    if (resolved && resolved.urls.length > 0) return resolved;

    const searchQuery = [input.name, input.destination].filter(Boolean).join(' ').trim();
    const fallbacks = pickLocalHotelFallbackGallery(searchQuery, opts.targetCount ?? TARGET_GALLERY_PHOTOS);
    return {
        url: fallbacks[0],
        urls: fallbacks,
        source: 'local-fallback',
        cached: false
    };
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
    const targets = out.filter(h => countRealHotelUrls(h) < 3).slice(0, Math.max(0, maxCount));
    const queue = [...targets];
    const worker = async () => {
        while (queue.length > 0 && !opts.signal?.aborted) {
            const hotel = queue.shift();
            if (!hotel) break;
            const resolved = await resolveHotelImageFromWikimedia(
                {
                    name: hotel.name,
                    destination,
                    lat: hotel.lat,
                    lng: hotel.lng,
                    osmTags: osmTagsByHotelId[hotel.id]
                },
                opts
            );
            const existingReal = [hotel.imageUrl, ...(hotel.images || [])]
                .filter((u): u is string => /^(https?:\/\/|blob:)/i.test(String(u || '').trim()));
            const merged = [...new Set([...existingReal, ...resolved.urls])];
            hotel.imageUrl = merged[0];
            hotel.images = merged;
        }
    };
    const concurrency = Math.min(4, targets.length);
    await Promise.all(Array.from({ length: concurrency }, () => worker()));
    return out;
}
