import type {
    DayRoutePref,
    ItineraryBlock,
    ItineraryDay,
    LangCode,
    OptimizedDayRoute,
    RouteLeg,
    TripPlace,
    TripPlan
} from '../../../core';

const ROAD_FACTOR = 1.25;

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const R = 6371;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a = Math.sin(dLat / 2) ** 2
        + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    const straight = 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Math.round(straight * ROAD_FACTOR * 10) / 10;
}

export function estimateLeg(from: TripPlace, to: TripPlace): RouteLeg {
    const distanceKm = haversineKm(from.lat, from.lng, to.lat, to.lng);
    if (distanceKm <= 1.0) {
        return {
            fromId: from.id,
            toId: to.id,
            distanceKm,
            durationMin: Math.max(4, Math.round(distanceKm * 13)),
            mode: 'walk',
            estimatedCostVnd: 0
        };
    }
    if (distanceKm <= 4.5) {
        return {
            fromId: from.id,
            toId: to.id,
            distanceKm,
            durationMin: Math.max(6, Math.round(distanceKm * 3.4)),
            mode: 'bike',
            estimatedCostVnd: Math.max(15000, Math.round(distanceKm * 8000 / 1000) * 1000)
        };
    }
    return {
        fromId: from.id,
        toId: to.id,
        distanceKm,
        durationMin: Math.max(12, Math.round(distanceKm * 2.6)),
        mode: 'taxi',
        estimatedCostVnd: Math.max(45000, Math.round((15000 + distanceKm * 14500) / 5000) * 5000)
    };
}

export function formatTransportLeg(leg: RouteLeg, lang: LangCode, isIntl = false): string {
    const isEn = lang === 'en';
    const modeLabel = leg.mode === 'walk'
        ? (isEn ? 'Walk' : 'Đi bộ')
        : leg.mode === 'bike'
            ? (isIntl ? (isEn ? 'Metro / Taxi / DiDi' : 'Metro / Taxi / DiDi') : (isEn ? 'GrabBike / Scooter' : 'GrabBike / Xe máy'))
            : (isIntl ? (isEn ? 'Taxi / DiDi' : 'Taxi / DiDi') : (isEn ? 'Taxi / GrabCar' : 'Taxi / GrabCar'));
    const costLabel = leg.estimatedCostVnd === 0
        ? (isEn ? 'Free' : 'Miễn phí')
        : `~${leg.estimatedCostVnd.toLocaleString('vi-VN')} ₫`;
    const minUnit = isEn ? 'min' : 'phút';
    return `${modeLabel} · ${leg.distanceKm} km (~${leg.durationMin} ${minUnit} · ${costLabel})`;
}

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
    let improved = true;
    let guard = 0;
    while (improved && guard < 12) {
        improved = false;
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
                    improved = true;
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
    const selectedAirports = selected.filter(p => p.category === 'airport');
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

function addIsoDays(isoDate: string, offset: number): string {
    const parts = String(isoDate || '').split('-').map(Number);
    if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
    const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + offset));
    return d.toISOString().slice(0, 10);
}

function formatMins(mins: number): string {
    const clamped = Math.max(0, Math.min(23 * 60 + 45, Math.round(mins)));
    const hh = String(Math.floor(clamped / 60)).padStart(2, '0');
    const mm = String(clamped % 60).padStart(2, '0');
    return `${hh}:${mm}`;
}

function timeForSlot(idx: number, total: number): string {
    const startMin = 8 * 60 + 30;
    const endMin = 21 * 60;
    const step = total > 1 ? Math.min(120, Math.max(30, Math.floor((endMin - startMin) / (total - 1)))) : 0;
    return formatMins(startMin + idx * step);
}

function periodForMins(mins: number, lang: LangCode): string {
    const isEn = lang === 'en';
    if (mins < 11 * 60 + 30) return isEn ? 'Morning' : 'Sáng';
    if (mins < 14 * 60) return isEn ? 'Lunch' : 'Trưa';
    if (mins < 17 * 60 + 30) return isEn ? 'Afternoon' : 'Chiều';
    return isEn ? 'Evening' : 'Tối';
}

export function buildItineraryFromRoutes(
    plan: TripPlan,
    routes: OptimizedDayRoute[],
    lang: LangCode
): ItineraryDay[] {
    const isEn = lang === 'en';
    const isIntl = Boolean(plan.guide?.isInternational);
    const toMins = (hhmm: string): number => {
        const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm);
        return m ? Number(m[1]) * 60 + Number(m[2]) : -1;
    };
    return routes.map((route, idx) => {
        const existingDay = plan.itinerary[idx];
        const prevTimeByPlace = new Map<string, string>();
        for (const b of existingDay?.blocks || []) {
            if (b.placeId && b.time && !prevTimeByPlace.has(b.placeId)) {
                prevTimeByPlace.set(b.placeId, b.time);
            }
        }
        const total = route.stops.length;
        let lastAssignedMin = -1;
        const blocks: ItineraryBlock[] = route.stops.map((stop, stopIdx) => {
            const prevLeg = stopIdx > 0 ? route.legs[stopIdx - 1] : null;
            const isReturnHotel = stopIdx > 0 && stopIdx === total - 1 && stop.category === 'hotel'
                && (Boolean(plan.dayRoutePrefs?.[route.day]?.returnToHotel) || route.stops.some((s, i) => i < stopIdx && s.id === stop.id));
            const transport = prevLeg
                ? formatTransportLeg(prevLeg, lang, isIntl)
                : stop.transportHint;
            const defaultTime = timeForSlot(stopIdx, total);
            const prevTime = !isReturnHotel ? prevTimeByPlace.get(stop.id) : undefined;
            const prevMin = prevTime ? toMins(prevTime) : -1;
            const defaultMin = toMins(defaultTime);
            const canKeepPrev = prevTime !== undefined
                && prevMin >= 0
                && prevMin > lastAssignedMin
                && (stopIdx === 0 ? prevMin <= 11 * 60 : prevMin <= defaultMin + 120);
            const assignedMin = canKeepPrev
                ? prevMin
                : (lastAssignedMin >= 0 ? Math.max(defaultMin, lastAssignedMin + 30) : defaultMin);
            const time = canKeepPrev ? prevTime! : formatMins(assignedMin);
            lastAssignedMin = Math.max(lastAssignedMin, assignedMin);
            const placeLabel = isReturnHotel
                ? (isEn ? `Return to ${stop.name}` : `Quay về ${stop.name}`)
                : stop.name;
            const detailLabel = isReturnHotel
                ? (isEn ? 'End of day — return to hotel to rest.' : 'Kết thúc ngày tham quan, quay về khách sạn nghỉ ngơi.')
                : stop.highlight;
            return {
                period: periodForMins(assignedMin, lang),
                time,
                place: placeLabel,
                category: stop.category,
                placeId: stop.id,
                address: stop.address,
                openHours: stop.openHours,
                signatureItems: stop.signatureItems,
                imageUrl: stop.imageUrl,
                dishOrActivity: detailLabel,
                estimatedCostVnd: stop.category === 'hotel' ? 0 : stop.priceVnd,
                costNote: isReturnHotel ? (isEn ? 'Back to hotel' : 'Về khách sạn') : stop.priceNote,
                transport,
                distanceKm: prevLeg ? prevLeg.distanceKm : 0,
                lat: stop.lat,
                lng: stop.lng,
                detail: detailLabel,
                tip: stop.transportHint
            };
        });

        const estimatedDayCostVnd = blocks.reduce((sum, b) => sum + (b.estimatedCostVnd || 0), 0)
            + route.legs.reduce((sum, l) => sum + l.estimatedCostVnd, 0);

        return {
            day: route.day,
            date: existingDay?.date || addIsoDays(plan.request.departDate, idx),
            title: existingDay?.title || (isEn ? `Optimized Route · Day ${route.day}` : `Lộ trình tối ưu · Ngày ${route.day}`),
            totalDistanceKm: route.totalDistanceKm,
            estimatedDayCostVnd,
            blocks
        };
    });
}
