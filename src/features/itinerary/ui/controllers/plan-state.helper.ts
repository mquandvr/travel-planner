import type { FlightFilterState } from '../../../transport';
import { type FlightTimeFilter } from '../../../transport';
import { findCityEntry, type CalendarViewState } from '../../../trip-form';
import type {
    HotelBedFilter,
    HotelFilterState,
    HotelPropTypeFilter,
    HotelRatingFilter,
    HotelStarFilter
} from '../../../hotel';
import type { TripPlace, TripPlan } from '../../../../core';
import { toDestinationKey } from '../../../../services/bilingual-store.service';
import { haversineKm } from '../../../../services/place-reconcile.service';

export function buildInitialFlightFilter(plan: TripPlan): FlightFilterState {
    return {
        sort: 'best',
        stops: plan.request.directOnly ? 'direct' : 'all',
        airlines: [],
        timeWindow: (plan.request.flightTime && plan.request.flightTime !== 'any' ? plan.request.flightTime : 'all') as FlightTimeFilter,
        cabin: plan.request.flightCabin || '',
        hasCheckedBag: false,
        flightNotes: plan.request.flightNotes || ''
    };
}

export function buildInitialInlineCalendar(departDate: string): CalendarViewState {
    const dt = new Date(`${departDate}T00:00:00`);
    const ref = Number.isNaN(dt.getTime()) ? new Date() : dt;
    return { isOpen: false, picking: 'depart', viewYear: ref.getFullYear(), viewMonth: ref.getMonth() };
}

export function buildInitialHotelFilter(plan: TripPlan): HotelFilterState {
    const rawStar = String(plan.request.hotelStars || 'all').replace(/★/g, '').trim();
    const normalizedStar: HotelStarFilter = (rawStar === '3' || rawStar === '4' || rawStar === '5') ? rawStar : 'all';
    const rawProp = String(plan.request.hotelPropertyType || 'all').toLowerCase();
    const normalizedProp: HotelPropTypeFilter = (rawProp === 'hotel' || rawProp === 'resort' || rawProp === 'hotels') ? 'hotels'
        : ((rawProp === 'apartment' || rawProp === 'homes') ? 'homes' : (rawProp === 'hostels' ? 'hostels' : 'all'));
    const quickSet = new Set<string>();
    const extraSet = new Set<string>();
    for (const p of plan.request.hotelPerks || []) {
        const mapped = p === 'free_cancel' ? 'freeCancel' : (p === 'near_beach' ? 'beach' : p);
        if (['freeCancel', 'breakfast', 'bidet', 'beach', 'pool'].includes(mapped)) quickSet.add(mapped);
        else extraSet.add(mapped);
    }
    const rawMinRating = String(plan.request.hotelMinRating || 'all');
    const minRating: HotelRatingFilter = (rawMinRating === '8.0' || rawMinRating === '8.5' || rawMinRating === '9.0') ? rawMinRating : 'all';
    const rawBed = String(plan.request.hotelBedType || 'any');
    const bedType: HotelBedFilter = (rawBed === 'king' || rawBed === 'king_twin') ? 'king_twin'
        : (rawBed === 'twin' ? 'twin' : (rawBed === 'double' ? 'double' : 'any'));
    return {
        star: normalizedStar,
        propType: normalizedProp,
        quick: 'all',
        quickToggles: [...quickSet],
        extraPerks: [...extraSet],
        budgetPreset: 'all',
        minPriceM: '',
        maxPriceM: '',
        minRating,
        bedType,
        rooms: Math.max(1, Number(plan.request.hotelRooms || 1)),
        extraNotes: plan.request.hotelAmenities || '',
        sort: 'recommended'
    };
}

export function resolvePlanDestinationCoords(
    plan: TripPlan | null,
    places: TripPlace[]
): { key: string; city: string; lat: number; lng: number } {
    const dest = plan?.request.destination || '';
    const key = toDestinationKey(dest || 'da-nang');
    const citySeed = findCityEntry(dest);
    if (citySeed) return { key, city: dest, lat: citySeed.lat, lng: citySeed.lng };
    const ht = plan?.hotels.find(h => Number.isFinite(h.lat) && Number.isFinite(h.lng));
    if (ht) return { key, city: dest, lat: ht.lat!, lng: ht.lng! };
    const pl = places.find(p => Number.isFinite(p.lat) && Number.isFinite(p.lng));
    if (pl) return { key, city: dest, lat: pl.lat, lng: pl.lng };
    return { key, city: dest, lat: 16.0544, lng: 108.2222 };
}

export function sanitizePlanCoordsForCity(plan: TripPlan): TripPlan {
    const destSeed = findCityEntry(plan.request.destination || '');
    if (!destSeed) return plan;
    const staleLat = 16.0544;
    const staleLng = 108.2222;
    if (haversineKm(destSeed.lat, destSeed.lng, staleLat, staleLng) <= 150) return plan;
    const places = Array.isArray(plan.places) ? plan.places : [];
    let hasChanged = false;
    const nextPlaces = places.map(p => {
        if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng)) return p;
        if (haversineKm(p.lat, p.lng, staleLat, staleLng) < 35) {
            hasChanged = true;
            const dLat = Math.max(-0.04, Math.min(0.04, p.lat - 16.05));
            const dLng = Math.max(-0.04, Math.min(0.04, p.lng - 108.22));
            return {
                ...p,
                lat: Math.round((destSeed.lat + dLat) * 10000) / 10000,
                lng: Math.round((destSeed.lng + dLng) * 10000) / 10000
            };
        }
        return p;
    });
    if (!hasChanged) return plan;
    const byId = new Map(nextPlaces.map(p => [p.id, p]));
    const nextItin = (plan.itinerary || []).map(day => ({
        ...day,
        blocks: (day.blocks || []).map(b => {
            const match = b.placeId ? byId.get(b.placeId) : undefined;
            return match ? { ...b, lat: match.lat, lng: match.lng } : b;
        })
    }));
    return { ...plan, places: nextPlaces, itinerary: nextItin };
}

export function ensureReturnAirportPlace(plan: TripPlan): TripPlan {
    const days = Math.max(1, plan.request.days || 1);
    const places = Array.isArray(plan.places) ? plan.places : [];
    if (days < 2 || places.length === 0) return plan;
    const arriveAirport = places.find(p => p.category === 'airport');
    if (!arriveAirport || Array.isArray(arriveAirport.days)) return plan;
    const nextPlaces = places.map(p => (p.id === arriveAirport.id
        ? { ...p, selected: true, day: days, days: [days] }
        : p));
    return { ...plan, places: nextPlaces };
}
