import { claimCanonicalMediaKeys, collectUsedCanonicalKeys, extractCanonicalMediaFilenameKey } from '../../../../common';
import type { HotelOption, PlaceCategory, TripPlace, TripPlan } from '../../../../core';
import { normalizeEntityNameKey, resolveItemDisplayImage } from '../../domain/place-media.helper';

export const MIN_GALLERY_PHOTOS = 4;

export interface EnrichTask {
    kind: 'place' | 'hotel' | 'block';
    id: string;
    name: string;
    localName?: string;
    englishName?: string;
    city?: string;
    address?: string;
    osmTags?: Record<string, string>;
    category?: PlaceCategory;
    lat?: number;
    lng?: number;
    highlight?: string;
    signatureItems?: string[];
    priority: number;
}

export function countRealPhotos(item: { imageUrl?: string; images?: string[] }): number {
    const seen = new Set<string>();
    for (const raw of [item.imageUrl, ...(item.images || [])]) {
        const clean = String(raw || '').trim();
        if (/^(https?:\/\/|blob:)/i.test(clean)) {
            const key = extractCanonicalMediaFilenameKey(clean);
            seen.add(key);
        }
    }
    return seen.size;
}

export function mergePhotoUrls(
    existing: { imageUrl?: string; images?: string[] },
    added: string[],
    usedCanonicalKeys?: Set<string>
): string[] {
    const out: string[] = [];
    const seen = new Set<string>();
    const push = (raw: string | undefined, shouldCheckPool: boolean) => {
        const clean = String(raw || '').trim();
        if (!/^(https?:\/\/|blob:)/i.test(clean)) return;
        const key = extractCanonicalMediaFilenameKey(clean);
        if (seen.has(key) || (shouldCheckPool && usedCanonicalKeys?.has(key))) return;
        seen.add(key);
        out.push(clean);
    };
    push(existing.imageUrl, false);
    for (const u of existing.images || []) push(u, false);
    for (const u of added) push(u, true);
    return out;
}

export function buildUsedImagePoolsFromPlan(plan: TripPlan, excludeId?: string): Map<string, Set<string>> {
    const pools = new Map<string, Set<string>>();
    pools.set('hotel', collectUsedCanonicalKeys(plan.hotels || [], excludeId));
    const placesByCat = new Map<string, TripPlace[]>();
    for (const p of plan.places || []) {
        const cat = String(p.category || 'play');
        const list = placesByCat.get(cat) || [];
        list.push(p);
        placesByCat.set(cat, list);
    }
    for (const [cat, list] of placesByCat) {
        pools.set(cat, collectUsedCanonicalKeys(list, excludeId));
    }
    return pools;
}

export function applyResolvedPlacePhotos(
    plan: TripPlan,
    placePhotosById: Map<string, string[]>,
    hotelPhotosById: Map<string, string[]>,
    blockPhotosByName: Map<string, string[]> = new Map()
): TripPlan {
    const usedByCat = new Map<string, Set<string>>();
    const getPool = (cat: string): Set<string> => {
        let pool = usedByCat.get(cat);
        if (!pool) { pool = new Set<string>(); usedByCat.set(cat, pool); }
        return pool;
    };
    for (const p of plan.places || []) {
        if (!placePhotosById.has(p.id)) claimCanonicalMediaKeys(mergePhotoUrls(p, []), getPool(String(p.category || 'play')));
    }
    for (const h of plan.hotels || []) {
        if (!hotelPhotosById.has(h.id)) claimCanonicalMediaKeys(mergePhotoUrls(h, []), getPool('hotel'));
    }

    const placePhotosByName = new Map<string, string[]>();
    const nextPlaces: TripPlace[] = (plan.places || []).map(p => {
        const urls = placePhotosById.get(p.id);
        const pool = getPool(String(p.category || 'play'));
        const merged = urls?.length ? mergePhotoUrls(p, urls, pool) : mergePhotoUrls(p, []);
        claimCanonicalMediaKeys(merged, pool);
        if (merged.length > 0) {
            const nameKey = normalizeEntityNameKey(p.name);
            if (nameKey) placePhotosByName.set(nameKey, merged);
        }
        return urls?.length && merged.length > 0 ? { ...p, imageUrl: merged[0], images: merged } : p;
    });
    const hotelPhotosByName = new Map<string, string[]>();
    const hotelPool = getPool('hotel');
    const nextHotels: HotelOption[] = (plan.hotels || []).map(h => {
        const urls = hotelPhotosById.get(h.id);
        const merged = urls?.length ? mergePhotoUrls(h, urls, hotelPool) : mergePhotoUrls(h, []);
        claimCanonicalMediaKeys(merged, hotelPool);
        if (merged.length > 0) {
            const nameKey = normalizeEntityNameKey(h.name);
            if (nameKey) hotelPhotosByName.set(nameKey, merged);
        }
        return urls?.length && merged.length > 0 ? { ...h, imageUrl: merged[0], images: merged } : h;
    });
    const nextItinerary = (plan.itinerary || []).map(day => ({
        ...day,
        blocks: (day.blocks || []).map(b => {
            const nameKey = normalizeEntityNameKey(b.place);
            const urls = (b.placeId ? placePhotosById.get(b.placeId) : undefined)
                || (b.placeId ? hotelPhotosById.get(b.placeId) : undefined)
                || (nameKey ? placePhotosByName.get(nameKey) : undefined)
                || (nameKey ? hotelPhotosByName.get(nameKey) : undefined)
                || (nameKey ? blockPhotosByName.get(nameKey) : undefined);
            if (!urls?.length) return b;
            const merged = mergePhotoUrls(b, urls);
            return { ...b, imageUrl: merged[0], images: merged };
        })
    }));
    return { ...plan, places: nextPlaces, hotels: nextHotels, itinerary: nextItinerary };
}

export function collectPlanPreloadImageUrls(plan: TripPlan | null): string[] {
    if (!plan) return [];
    const seen = new Set<string>();
    const add = (url: string) => {
        if (url && /^https?:\/\//i.test(url)) seen.add(url);
    };
    for (const day of plan.itinerary || []) {
        for (const b of day.blocks || []) add(resolveItemDisplayImage(b, plan));
    }
    for (const h of plan.hotels || []) add(resolveItemDisplayImage(h, plan));
    for (const p of plan.places || []) add(resolveItemDisplayImage(p, plan));
    return [...seen];
}

export function buildEnrichImageTasks(
    plan: TripPlan,
    allPlaces: TripPlace[],
    preferredCategory?: PlaceCategory | 'all'
): EnrichTask[] {
    const timelineKeys = new Set<string>();
    for (const day of plan.itinerary || []) {
        for (const b of day.blocks || []) {
            if (b.placeId) timelineKeys.add(b.placeId);
            const nameKey = normalizeEntityNameKey(b.place);
            if (nameKey) timelineKeys.add(nameKey);
        }
    }

    const tasks: EnrichTask[] = [];
    for (const h of plan.hotels || []) {
        if (countRealPhotos(h) >= MIN_GALLERY_PHOTOS) continue;
        const isTimelineHotel = h.selected || timelineKeys.has(h.id) || timelineKeys.has(normalizeEntityNameKey(h.name));
        tasks.push({
            kind: 'hotel', id: h.id, name: h.name, localName: h.localName, englishName: h.bilingual?.name?.en,
            city: h.city, address: h.addressEn || h.address, category: 'hotel',
            lat: h.lat, lng: h.lng, priority: isTimelineHotel ? 0 : 2
        });
    }
    for (const p of allPlaces) {
        if (countRealPhotos(p) >= MIN_GALLERY_PHOTOS) continue;
        const isTimelinePlace = p.selected || timelineKeys.has(p.id) || timelineKeys.has(normalizeEntityNameKey(p.name));
        const isPrefCat = Boolean(preferredCategory && preferredCategory !== 'all' && p.category === preferredCategory);
        tasks.push({
            kind: 'place', id: p.id, name: p.name, localName: p.localName, englishName: p.bilingual?.name?.en,
            city: p.city, address: p.addressEn || p.address,
            osmTags: (p as TripPlace & { osmTags?: Record<string, string> }).osmTags,
            category: p.category, lat: p.lat, lng: p.lng,
            highlight: p.highlight, signatureItems: p.signatureItems,
            priority: isTimelinePlace ? 0 : (isPrefCat ? 1 : 3)
        });
    }

    const placeIds = new Set((plan.places || []).map(p => p.id));
    const placeNames = new Set((plan.places || []).map(p => normalizeEntityNameKey(p.name)));
    const hotelIds = new Set((plan.hotels || []).map(h => h.id));
    const hotelNames = new Set((plan.hotels || []).map(h => normalizeEntityNameKey(h.name)));
    const seenBlockNames = new Set<string>();
    for (const day of plan.itinerary || []) {
        for (const b of day.blocks || []) {
            if (countRealPhotos(b) >= 1) continue;
            const nameKey = normalizeEntityNameKey(b.place);
            if (!nameKey || seenBlockNames.has(nameKey)) continue;
            if ((b.placeId && (placeIds.has(b.placeId) || hotelIds.has(b.placeId))) || placeNames.has(nameKey) || hotelNames.has(nameKey)) continue;
            seenBlockNames.add(nameKey);
            tasks.push({
                kind: 'block', id: b.placeId || nameKey, name: b.place, localName: b.localName, city: b.city,
                category: b.category || 'play',
                lat: b.lat, lng: b.lng, highlight: b.dishOrActivity || b.detail, signatureItems: b.signatureItems,
                priority: 0
            });
        }
    }
    tasks.sort((a, b) => a.priority - b.priority);
    return tasks;
}
