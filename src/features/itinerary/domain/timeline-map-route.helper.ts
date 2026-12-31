import type { ItineraryBlock, ItineraryDay, OptimizedDayRoute, RouteLeg, TripPlace, TripPlan } from '../../../core';
import { findCityEntry } from '../../trip-form';
import { normalizeEntityNameKey, resolveItemDisplayImage } from './place-media.helper';
import { estimateLeg } from './route.helper';

const CITY_SPLIT_RE = /\s*(?:→|->|–|—|-|\/|,)\s*/;
const TRANSIT_ROUTINE_TITLE_RE = /^(?:dậy trễ|day tre|di chuyển|di chuyen|bay\s|nhập cảnh|nhap canh|làm thủ tục|lam thu tuc|thủ tục|thu tuc|có mặt ga|co mat ga|có mặt sân bay|co mat san bay|trả phòng|tra phong|check-?out|gửi hành lý|gui hanh ly|gửi đồ|gui do|về ks|ve ks|metro\s|tàu\s|tau\s|wake up late|transfer|airport|board\s|immigration|check-?out)/i;

function isValidLatLng(lat: unknown, lng: unknown): lat is number {
    return typeof lat === 'number' && typeof lng === 'number'
        && Number.isFinite(lat) && Number.isFinite(lng)
        && (Math.abs(lat) > 0.001 || Math.abs(lng) > 0.001);
}

export function resolveCityNameCoords(cityLabel?: string): { city: string; lat: number; lng: number } | null {
    const raw = String(cityLabel || '').trim();
    if (!raw) return null;
    const direct = findCityEntry(raw);
    if (direct) return { city: raw, lat: direct.lat, lng: direct.lng };
    const parts = raw.split(CITY_SPLIT_RE).map(p => p.trim()).filter(Boolean);
    for (let i = parts.length - 1; i >= 0; i--) {
        const hit = findCityEntry(parts[i]);
        if (hit) return { city: parts[i], lat: hit.lat, lng: hit.lng };
    }
    return null;
}

export function isTimelineTransitOrRoutineBlock(
    block: Pick<ItineraryBlock, 'category' | 'placeId' | 'place'>,
    linkedPlace?: TripPlace | null
): boolean {
    const cat = block.category || linkedPlace?.category;
    if (cat === 'airport' || cat === 'station') return true;
    const title = String(block.place || '').trim();
    if (!block.placeId && !linkedPlace) return true;
    if (cat === 'hotel' && /(?:trả phòng|check-?out|gửi đồ|gửi hành lý|về ks)/i.test(title)) return true;
    if (TRANSIT_ROUTINE_TITLE_RE.test(title) && cat !== 'food' && cat !== 'play') return true;
    return false;
}

function findNightHotelCoords(plan: TripPlan, day: ItineraryDay): { lat: number; lng: number } | null {
    const hotels = (plan.hotels || []).filter(h => isValidLatLng(h.lat, h.lng));
    if (hotels.length === 0) return null;
    const byNight = hotels.find(h => {
        if (typeof h.checkInDay !== 'number') return false;
        const stay = typeof h.stayNights === 'number' && h.stayNights >= 1 ? h.stayNights : 1;
        return day.day >= h.checkInDay && day.day < h.checkInDay + stay;
    });
    if (byNight) return { lat: byNight.lat as number, lng: byNight.lng as number };
    const dayCityKey = normalizeEntityNameKey(day.city || '');
    if (dayCityKey) {
        const byCity = hotels.find(h => h.city && dayCityKey.includes(normalizeEntityNameKey(h.city)));
        if (byCity) return { lat: byCity.lat as number, lng: byCity.lng as number };
    }
    return null;
}

export function resolveBlockMapCoords(
    plan: TripPlan,
    day: ItineraryDay,
    block: ItineraryBlock,
    blockIdx: number
): { lat: number; lng: number } | null {
    // Tier 1: Direct block coordinates
    if (isValidLatLng(block.lat, block.lng)) {
        return { lat: block.lat as number, lng: block.lng as number };
    }
    // Tier 2: Lookup by placeId or normalized name in plan.places & plan.hotels
    const places = plan.places || [];
    const hotels = plan.hotels || [];
    const normPlace = normalizeEntityNameKey(block.place);
    const matchedPlace = (block.placeId ? places.find(p => p.id === block.placeId) : undefined)
        || places.find(p => normalizeEntityNameKey(p.name) === normPlace);
    if (matchedPlace && isValidLatLng(matchedPlace.lat, matchedPlace.lng)) {
        return { lat: matchedPlace.lat, lng: matchedPlace.lng };
    }
    const matchedHotel = (block.placeId ? hotels.find(h => h.id === block.placeId) : undefined)
        || hotels.find(h => normalizeEntityNameKey(h.name) === normPlace);
    if (matchedHotel && isValidLatLng(matchedHotel.lat, matchedHotel.lng)) {
        return { lat: matchedHotel.lat as number, lng: matchedHotel.lng as number };
    }
    // Tier 3: Interpolate from night hotel or nearest valid sibling block in the same day
    const hotelCoords = findNightHotelCoords(plan, day);
    if (hotelCoords) return hotelCoords;
    const blocks = day.blocks || [];
    for (let offset = 1; offset < blocks.length; offset++) {
        for (const candIdx of [blockIdx + offset, blockIdx - offset]) {
            const sib = blocks[candIdx];
            if (!sib) continue;
            if (isValidLatLng(sib.lat, sib.lng)) return { lat: sib.lat as number, lng: sib.lng as number };
            const sibPlace = sib.placeId ? places.find(p => p.id === sib.placeId) : undefined;
            if (sibPlace && isValidLatLng(sibPlace.lat, sibPlace.lng)) return { lat: sibPlace.lat, lng: sibPlace.lng };
        }
    }
    // Tier 4: City center coordinates for block.city -> day.city -> request.destination
    return resolveCityNameCoords(block.city)
        || resolveCityNameCoords(day.city)
        || resolveCityNameCoords(plan.request.destination);
}

export function getTimelineBlockFocusId(
    plan: TripPlan,
    day: ItineraryDay,
    block: ItineraryBlock,
    blockIdx: number
): string {
    const places = plan.places || [];
    const linked = (block.placeId ? places.find(p => p.id === block.placeId) : undefined)
        || places.find(p => normalizeEntityNameKey(p.name) === normalizeEntityNameKey(block.place));
    if (linked?.id) return linked.id;
    if (block.placeId) return block.placeId;
    const coords = resolveBlockMapCoords(plan, day, block, blockIdx);
    return coords ? `tl-blk-${day.day}-${blockIdx}` : '';
}

export interface TimelineMapModel {
    places: TripPlace[];
    routes: OptimizedDayRoute[];
    activeDayAreaPlaces: TripPlace[];
    activeCityCoords: { key: string; city: string; lat: number; lng: number } | null;
}

export function getTimelineDayAreaPlaces(plan: TripPlan, activeDay: number): TripPlace[] {
    const allPlaces = plan.places || [];
    if (activeDay <= 0) return allPlaces;
    const day = (plan.itinerary || []).find(d => d.day === activeDay);
    if (!day) return allPlaces.filter(p => (p.days?.includes(activeDay) || p.day === activeDay));
    const placeById = new Map(allPlaces.map(p => [p.id, p]));
    const placeByName = new Map(allPlaces.map(p => [normalizeEntityNameKey(p.name), p]));
    const out: TripPlace[] = [];
    const seen = new Set<string>();
    for (const b of day.blocks || []) {
        const linked = (b.placeId ? placeById.get(b.placeId) : undefined)
            || placeByName.get(normalizeEntityNameKey(b.place));
        if (linked && !seen.has(linked.id)) {
            seen.add(linked.id);
            out.push(linked);
        }
    }
    return out.length > 0 ? out : allPlaces.filter(p => (p.days?.includes(activeDay) || p.day === activeDay));
}

export function buildChronologicalTimelineMapModel(
    plan: TripPlan,
    activeDay: number,
    cacheLookup?: (name: string, dest?: string) => string
): TimelineMapModel {
    const basePlaces = (plan.places || []).map(p => {
        const img = resolveItemDisplayImage(p, plan, cacheLookup);
        if (!img || p.imageUrl) return p;
        return { ...p, imageUrl: img, images: [img, ...(p.images || []).filter(u => u !== img)] };
    });
    const placeById = new Map(basePlaces.map(p => [p.id, p]));
    const placeByName = new Map(basePlaces.map(p => [normalizeEntityNameKey(p.name), p]));
    const allMapPlaces: TripPlace[] = [...basePlaces];
    const routes: OptimizedDayRoute[] = [];

    for (const day of plan.itinerary || []) {
        const dayStops: TripPlace[] = [];
        const seenStopIds = new Set<string>();
        const dayCityFallback = day.city || plan.request.destination;

        (day.blocks || []).forEach((b, blockIdx) => {
            const coords = resolveBlockMapCoords(plan, day, b, blockIdx);
            if (!coords) return;
            const linked = (b.placeId ? placeById.get(b.placeId) : undefined)
                || placeByName.get(normalizeEntityNameKey(b.place));
            const id = linked?.id || b.placeId || `tl-blk-${day.day}-${blockIdx}`;

            let placeObj = placeById.get(id);
            if (!placeObj) {
                const img = resolveItemDisplayImage(b, plan, cacheLookup);
                const mergedImgs = img ? [img, ...(b.images || []).filter(u => u !== img)] : b.images;
                placeObj = {
                    id, name: b.place, localName: b.localName, city: b.city || dayCityFallback,
                    category: b.category || 'play', address: b.address || dayCityFallback,
                    addressEn: b.addressEn, addressVi: b.addressVi, addressLocal: b.addressLocal,
                    area: b.area || dayCityFallback, lat: coords.lat, lng: coords.lng,
                    priceVnd: b.estimatedCostVnd || 0, priceNote: b.costNote || '',
                    highlight: b.dishOrActivity || b.detail || '', openHours: b.openHours,
                    signatureItems: b.signatureItems, imageUrl: img || b.imageUrl, images: mergedImgs,
                    sourceLink: b.sourceLink, dataOrigin: b.dataOrigin, verifiedSource: b.verifiedSource,
                    transportHint: b.transport || '', durationMin: b.durationMin || 60,
                    recommendedPeriod: 'morning', selected: true, day: day.day, days: [day.day]
                };
                placeById.set(id, placeObj);
                allMapPlaces.push(placeObj);
            }

            // Include chronological meaningful stops (skip non-POI routine placeholders unless they are the only points)
            const isRoutine = isTimelineTransitOrRoutineBlock(b, linked);
            if (!isRoutine && !seenStopIds.has(id)) {
                seenStopIds.add(id);
                dayStops.push(placeObj);
            }
        });

        const legs: RouteLeg[] = [];
        for (let i = 0; i < dayStops.length - 1; i++) {
            legs.push(estimateLeg(dayStops[i], dayStops[i + 1], dayCityFallback));
        }
        const totalDistanceKm = Math.round(legs.reduce((s, l) => s + l.distanceKm, 0) * 10) / 10;
        const totalDurationMin = legs.reduce((s, l) => s + l.durationMin, 0);
        routes.push({ day: day.day, stops: dayStops, legs, totalDistanceKm, totalDurationMin });
    }

    const activeDayObj = activeDay > 0 ? (plan.itinerary || []).find(d => d.day === activeDay) : undefined;
    const activeRoute = activeDay > 0 ? routes.find(r => r.day === activeDay) : undefined;
    let activeCityCoords: { key: string; city: string; lat: number; lng: number } | null = null;
    if (activeDayObj) {
        const fromCity = resolveCityNameCoords(activeDayObj.city);
        if (fromCity) {
            activeCityCoords = { key: `${plan.id}-d${activeDay}-${fromCity.city}`, ...fromCity };
        } else if (activeRoute && activeRoute.stops.length > 0) {
            const first = activeRoute.stops[0];
            activeCityCoords = { key: `${plan.id}-d${activeDay}`, city: first.city || activeDayObj.city || plan.request.destination, lat: first.lat, lng: first.lng };
        }
    }

    return {
        places: allMapPlaces,
        routes,
        activeDayAreaPlaces: getTimelineDayAreaPlaces(plan, activeDay),
        activeCityCoords
    };
}
