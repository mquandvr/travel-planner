import type {
    DayRoutePref,
    OptimizedDayRoute,
    RouteLeg,
    TripPlace
} from '../../../core';
import { buildItineraryFromRoutes, estimateLeg, formatTransportLeg, haversineKm } from './route.helper';

export { estimateLeg, formatTransportLeg, haversineKm, buildItineraryFromRoutes };

function calcPathDistance(points: TripPlace[]): number {
    let total = 0;
    for (let i = 0; i < points.length - 1; i++) {
        total += haversineKm(points[i].lat, points[i].lng, points[i + 1].lat, points[i + 1].lng);
    }
    return total;
}

export function optimizeDayStops(anchor: TripPlace | null, stops: TripPlace[]): TripPlace[] {
    if (stops.length <= 1) return anchor ? [anchor, ...stops] : [...stops];

    const remaining = [...stops];
    const ordered: TripPlace[] = [];
    let current = anchor ?? remaining.shift()!;
    if (anchor) ordered.push(anchor);
    else ordered.push(current);

    while (remaining.length > 0) {
        let bestIdx = 0;
        let bestDist = Infinity;
        for (let i = 0; i < remaining.length; i++) {
            const d = haversineKm(current.lat, current.lng, remaining[i].lat, remaining[i].lng);
            if (d < bestDist) {
                bestDist = d;
                bestIdx = i;
            }
        }
        current = remaining.splice(bestIdx, 1)[0];
        ordered.push(current);
    }

    // Light 2-opt refinement keeping anchor fixed at index 0
    const startIdx = anchor ? 1 : 0;
    let hasImproved = true;
    let guard = 0;
    while (hasImproved && guard < 12) {
        hasImproved = false;
        guard++;
        for (let i = startIdx; i < ordered.length - 1; i++) {
            for (let j = i + 1; j < ordered.length; j++) {
                const seg = ordered.slice(i, j + 1);
                const revSeg: TripPlace[] = [];
                for (let k = seg.length - 1; k >= 0; k--) revSeg.push(seg[k]);
                const candidate = [
                    ...ordered.slice(0, i),
                    ...revSeg,
                    ...ordered.slice(j + 1)
                ];
                if (calcPathDistance(candidate) + 0.05 < calcPathDistance(ordered)) {
                    ordered.splice(0, ordered.length, ...candidate);
                    hasImproved = true;
                }
            }
        }
    }

    return ordered;
}

export function getPlaceDays(place: TripPlace, maxDays = 14): number[] {
    if (Array.isArray(place.days)) {
        const cleaned = place.days
            .map(d => Math.min(maxDays, Math.max(1, Math.round(Number(d) || 1))))
            .filter((d, i, arr) => Number.isFinite(d) && arr.indexOf(d) === i)
            .sort((a, b) => a - b);
        return cleaned;
    }
    if (!place.selected) return [];
    return [Math.min(maxDays, Math.max(1, Math.round(Number(place.day) || 1)))];
}

export function optimizeTripRoutes(
    places: TripPlace[],
    totalDays: number,
    dayPrefs: Record<number, DayRoutePref> = {}
): { routes: OptimizedDayRoute[]; updatedPlaces: TripPlace[] } {
    const safeDays = Math.max(1, Math.min(14, Math.round(totalDays || 1)));
    const selected = places.filter(p => getPlaceDays(p, safeDays).length > 0);
    const selectedAirports = selected.filter(p => p.category === 'airport' || p.category === 'station');
    const selectedHotels = selected
        .filter(p => p.category === 'hotel')
        .sort((a, b) => (getPlaceDays(a, safeDays)[0] || 1) - (getPlaceDays(b, safeDays)[0] || 1));

    const routes: OptimizedDayRoute[] = [];

    for (let d = 0; d < safeDays; d++) {
        const dayNum = d + 1;
        const pref = dayPrefs[dayNum] || {};

        const prevHotel = selectedHotels.filter(h => (getPlaceDays(h, safeDays)[0] || 1) < dayNum).slice(-1)[0]
            ?? selectedHotels.find(h => (getPlaceDays(h, safeDays)[0] || 1) <= dayNum)
            ?? (dayNum > 1 ? selectedHotels[0] : null)
            ?? null;
        const checkInHotelsToday = selectedHotels.filter(h => getPlaceDays(h, safeDays).includes(dayNum));
        const endHotelForNight = checkInHotelsToday[checkInHotelsToday.length - 1] ?? prevHotel;
        const dayAirports = selectedAirports.filter(a => getPlaceDays(a, safeDays).includes(dayNum));
        const isLastDayReturn = dayNum === safeDays && safeDays > 1 && dayAirports.length > 0;

        const customStart = pref.startPlaceId
            ? selected.find(p => p.id === pref.startPlaceId) ?? null
            : null;

        const startAnchor: TripPlace | null = customStart
            ?? (!isLastDayReturn ? dayAirports[0] : null)
            ?? prevHotel
            ?? checkInHotelsToday[0]
            ?? dayAirports[0]
            ?? null;

        const dayActivities = selected.filter(
            p => (p.category === 'food' || p.category === 'play') && getPlaceDays(p, safeDays).includes(dayNum)
        );

        const dayStopsRaw: TripPlace[] = [];
        for (const h of checkInHotelsToday) {
            if (!startAnchor || h.id !== startAnchor.id) {
                dayStopsRaw.push(h);
            }
        }
        if (!isLastDayReturn) {
            for (const a of dayAirports) {
                if (!startAnchor || a.id !== startAnchor.id) {
                    dayStopsRaw.push(a);
                }
            }
        }
        for (const act of dayActivities) {
            if (!startAnchor || act.id !== startAnchor.id) {
                dayStopsRaw.push(act);
            }
        }

        const stops = optimizeDayStops(startAnchor, dayStopsRaw);

        if (isLastDayReturn) {
            for (const a of dayAirports) {
                if (!stops.some(s => s.id === a.id)) {
                    stops.push(a);
                }
            }
        } else if (pref.returnToHotel && endHotelForNight && stops.length > 0 && stops[stops.length - 1].id !== endHotelForNight.id) {
            stops.push(endHotelForNight);
        }

        const legs: RouteLeg[] = [];
        let totalDistanceKm = 0;
        let totalDurationMin = 0;

        for (let i = 0; i < stops.length - 1; i++) {
            const leg = estimateLeg(stops[i], stops[i + 1]);
            legs.push(leg);
            totalDistanceKm += leg.distanceKm;
            totalDurationMin += leg.durationMin;
        }

        routes.push({
            day: dayNum,
            stops,
            legs,
            totalDistanceKm: Math.round(totalDistanceKm * 10) / 10,
            totalDurationMin
        });
    }

    const updatedPlaces = places.map(p => ({
        ...p,
        day: Math.min(safeDays, Math.max(1, p.day || 1))
    }));

    return { routes, updatedPlaces };
}
