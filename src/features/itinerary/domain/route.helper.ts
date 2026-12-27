import type {
    ItineraryBlock,
    ItineraryDay,
    LangCode,
    OptimizedDayRoute,
    RouteLeg,
    TripPlace,
    TripPlan
} from '../../../core';
import { getSelectedLegTransport } from '../../transport';

const ROAD_FACTOR = 1.25;

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const earthRadiusKm = 6371;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a = Math.sin(dLat / 2) ** 2
        + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    const straight = 2 * earthRadiusKm * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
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
            ? (isIntl ? 'Metro / Taxi / DiDi' : (isEn ? 'GrabBike / Scooter' : 'GrabBike / Xe máy'))
            : (isIntl ? 'Taxi / DiDi' : 'Taxi / GrabCar');
    const costLabel = leg.estimatedCostVnd === 0
        ? (isEn ? 'Free' : 'Miễn phí')
        : `~${leg.estimatedCostVnd.toLocaleString('vi-VN')} ₫`;
    const minUnit = isEn ? 'min' : 'phút';
    return `${modeLabel} · ${leg.distanceKm} km (~${leg.durationMin} ${minUnit} · ${costLabel})`;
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

function timeForSlot(idx: number, total: number, startMin = 8 * 60 + 30, endMin = 21 * 60): string {
    const safeEnd = Math.max(startMin, endMin);
    const step = total > 1 ? Math.min(120, Math.max(30, Math.floor((safeEnd - startMin) / (total - 1)))) : 0;
    return formatMins(startMin + idx * step);
}

function parseHhMm(hhmm?: string): number {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || '').trim());
    return m ? Number(m[1]) * 60 + Number(m[2]) : -1;
}

function resolveDayTimeWindow(
    plan: TripPlan,
    dayIdx: number,
    totalDays: number,
    firstStopCategory: TripPlace['category'] | undefined,
    isIntl: boolean
): { startMin: number; endMin: number; isFlightDriven: boolean } {
    let startMin = 8 * 60 + 30;
    let endMin = 21 * 60;
    let isFlightDriven = false;

    if (dayIdx === 0) {
        const outFl = getSelectedLegTransport(plan, 'outbound');
        const arrMin = parseHhMm(outFl?.arrivalTime);
        if (arrMin >= 0) {
            const isTransitFirst = firstStopCategory === 'airport' || firstStopCategory === 'station';
            const buffer = isTransitFirst ? 0 : (outFl?.mode === 'train' ? 30 : (isIntl ? 90 : 60));
            const earliest = Math.min(22 * 60, Math.round((arrMin + buffer) / 5) * 5);
            if (earliest > startMin || outFl?.mode === 'train') {
                startMin = earliest;
                endMin = Math.max(startMin + 60, 22 * 60 + 30);
                isFlightDriven = true;
            }
        }
    } else if (dayIdx === totalDays - 1 && totalDays > 1) {
        const retFl = getSelectedLegTransport(plan, 'return');
        const depMin = parseHhMm(retFl?.departureTime);
        if (depMin >= 0) {
            const lead = retFl?.mode === 'train' ? 45 : (isIntl ? 150 : 120);
            const latest = Math.round((depMin - lead) / 5) * 5;
            if (latest < endMin) {
                endMin = Math.max(6 * 60, Math.min(21 * 60, latest));
                if (startMin > endMin) startMin = Math.max(6 * 60, endMin - 60);
                isFlightDriven = true;
            }
        }
    }
    return { startMin, endMin, isFlightDriven };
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
        const prevBlockByPlace = new Map<string, ItineraryBlock>();
        for (const b of existingDay?.blocks || []) {
            if (b.placeId && !prevBlockByPlace.has(b.placeId)) {
                prevBlockByPlace.set(b.placeId, b);
            }
        }
        const total = route.stops.length;
        const { startMin: dayStartMin, endMin: dayEndMin, isFlightDriven } = resolveDayTimeWindow(
            plan,
            idx,
            routes.length,
            route.stops[0]?.category,
            isIntl
        );
        let lastAssignedMin = -1;
        const blocks: ItineraryBlock[] = route.stops.map((stop, stopIdx) => {
            const prevLeg = stopIdx > 0 ? route.legs[stopIdx - 1] : null;
            const isReturnHotel = stopIdx > 0 && stopIdx === total - 1 && stop.category === 'hotel'
                && (Boolean(plan.dayRoutePrefs?.[route.day]?.returnToHotel) || route.stops.some((s, i) => i < stopIdx && s.id === stop.id));
            const transport = prevLeg ? formatTransportLeg(prevLeg, lang, isIntl) : stop.transportHint;
            const defaultTime = timeForSlot(stopIdx, total, dayStartMin, dayEndMin);
            const prevBlock = !isReturnHotel ? prevBlockByPlace.get(stop.id) : undefined;
            const prevTime = prevBlock?.startTime || prevBlock?.time;
            const prevMin = prevTime ? toMins(prevTime) : -1;
            const defaultMin = toMins(defaultTime);
            const canKeepPrev = !isFlightDriven
                && prevTime !== undefined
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
            const isIncludedMainCost = stop.category === 'hotel' || stop.category === 'airport' || stop.category === 'station';
            const resolvedCostNote = isReturnHotel
                ? (isEn ? 'Back to hotel' : 'Về khách sạn')
                : (stop.category === 'hotel'
                    ? (isEn ? 'Included in hotel' : 'Đã tính trong tiền phòng')
                    : (stop.category === 'airport' || stop.category === 'station'
                        ? (isEn ? 'Included in ticket' : 'Đã tính trong vé chặng')
                        : stop.priceNote));
            return {
                period: periodForMins(assignedMin, lang),
                time,
                ...(canKeepPrev && prevBlock?.startTime ? { startTime: prevBlock.startTime } : {}),
                ...(canKeepPrev && prevBlock?.endTime ? { endTime: prevBlock.endTime } : {}),
                ...(prevBlock?.durationMin || stop.durationMin ? { durationMin: prevBlock?.durationMin || stop.durationMin } : {}),
                ...(canKeepPrev && prevBlock?.bufferMin ? { bufferMin: prevBlock.bufferMin } : {}),
                place: placeLabel,
                category: stop.category,
                placeId: stop.id,
                area: stop.area || prevBlock?.area,
                address: stop.address,
                addressEn: stop.addressEn || prevBlock?.addressEn,
                addressVi: stop.addressVi || prevBlock?.addressVi,
                addressLocal: stop.addressLocal || prevBlock?.addressLocal,
                openHours: stop.openHours,
                signatureItems: stop.signatureItems,
                imageUrl: stop.imageUrl,
                images: stop.images,
                sourceLink: stop.sourceLink || prevBlock?.sourceLink,
                dataOrigin: stop.dataOrigin || prevBlock?.dataOrigin,
                verifiedSource: stop.verifiedSource || prevBlock?.verifiedSource,
                travelNote: prevBlock?.travelNote,
                dishOrActivity: detailLabel,
                estimatedCostVnd: isIncludedMainCost ? 0 : stop.priceVnd,
                costNote: resolvedCostNote,
                transport,
                distanceKm: prevLeg ? prevLeg.distanceKm : 0,
                lat: stop.lat,
                lng: stop.lng,
                detail: detailLabel,
                tip: stop.transportHint
            };
        });

        const guests = Math.max(1, Number(plan.request.adults || 1) + Number(plan.request.children || 0));
        const estimatedDayCostVnd = blocks.reduce((sum, b) => sum + Math.max(0, Number(b.estimatedCostVnd || 0)) * guests, 0)
            + route.legs.reduce((sum, l) => sum + Math.max(0, Number(l.estimatedCostVnd || 0)), 0);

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
