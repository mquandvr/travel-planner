import type { ItineraryBlock, ItineraryDay, LangCode, OptimizedDayRoute, RouteLeg, TripPlace, TripPlan } from '../../../core';
import { allocateMultiCityDayMap } from '../../trip-form';
import { detectHolidayPeakAdvisory, formatLunarDayBadge } from './lunar-calendar.helper';
import { parseOpeningShifts } from './timezone-hours.helper';
import {
    buildLuggageTransferNote,
    DEFAULT_HOTEL_CHECKIN_MIN,
    estimateSmartRouteLeg,
    filterLocalRouteLegs,
    parseHhMmToMin,
    resolveTransitDayWindow
} from './transit-buffer.helper';

const ROAD_FACTOR = 1.25;
const HOTEL_PREFIX_RE = /^(?:Nhận phòng · |Trả phòng · |Khởi hành từ |Quay về |Check-in · |Check-out · |Depart from |Return to )/i;

function resolveHotelBlockRole(
    stop: TripPlace,
    stopIdx: number,
    dayIdx: number,
    totalDays: number,
    isReturnHotel: boolean,
    isEn: boolean
): { label: string; detail: string; durationMin: number; costNote: string } {
    const cleanName = String(stop.name || '').replace(HOTEL_PREFIX_RE, '').trim();
    if (isReturnHotel) {
        return {
            label: isEn ? `Return to ${cleanName}` : `Quay về ${cleanName}`,
            detail: isEn ? 'End of day — return to hotel to rest.' : 'Kết thúc ngày tham quan, quay về khách sạn nghỉ ngơi.',
            durationMin: 0,
            costNote: isEn ? 'Back to hotel' : 'Về khách sạn'
        };
    }
    const includedNote = isEn ? 'Included in hotel' : 'Đã tính trong tiền phòng';
    if (dayIdx === 0) {
        return {
            label: isEn ? `Check-in · ${cleanName}` : `Nhận phòng · ${cleanName}`,
            detail: stop.highlight || (isEn ? 'Drop luggage and check in.' : 'Gửi hành lý và nhận phòng khách sạn.'),
            durationMin: 20,
            costNote: includedNote
        };
    }
    if (totalDays > 1 && dayIdx === totalDays - 1 && stopIdx === 0) {
        return {
            label: isEn ? `Check-out · ${cleanName}` : `Trả phòng · ${cleanName}`,
            detail: isEn ? 'Pack luggage and check out of hotel.' : 'Thu dọn hành lý và làm thủ tục trả phòng.',
            durationMin: 15,
            costNote: includedNote
        };
    }
    return {
        label: isEn ? `Depart from ${cleanName}` : `Khởi hành từ ${cleanName}`,
        detail: isEn ? 'Morning departure from hotel.' : 'Xuất phát buổi sáng từ khách sạn.',
        durationMin: 0,
        costNote: includedNote
    };
}

function adjustStartForOpeningHours(assignedMin: number, openHours: string | undefined, dayEndMin: number): number {
    const { is24h, shifts } = parseOpeningShifts(openHours);
    if (is24h || shifts.length === 0) return assignedMin;
    const isOpenAt = (m: number) => shifts.some(s => (s.isOvernight ? (m >= s.startMin || m < s.endMin) : (m >= s.startMin && m < s.endMin)));
    if (isOpenAt(assignedMin)) return assignedMin;
    const nextShift = shifts.find(s => s.startMin > assignedMin && s.startMin <= dayEndMin);
    return nextShift ? nextShift.startMin : assignedMin;
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return Math.round(2 * 6371 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * ROAD_FACTOR * 10) / 10;
}

export function estimateLeg(from: TripPlace, to: TripPlace, destination?: string): RouteLeg {
    const distanceKm = haversineKm(from.lat, from.lng, to.lat, to.lng);
    return estimateSmartRouteLeg(from, to, distanceKm, destination);
}

export function formatTransportLeg(leg: RouteLeg, lang: LangCode, isIntl = false): string {
    const isEn = lang === 'en';
    const modeLabel = leg.mode === 'walk'
        ? (isEn ? 'Walk' : 'Đi bộ')
        : leg.mode === 'metro'
            ? (isEn ? 'Metro / Transit' : 'Tàu điện ngầm (Metro)')
            : leg.mode === 'hsr'
                ? (isEn ? 'High-Speed Rail (HSR)' : 'Tàu cao tốc (HSR)')
                : leg.mode === 'bike'
                    ? (isIntl ? 'Metro / Taxi / DiDi' : (isEn ? 'GrabBike / Scooter' : 'GrabBike / Xe máy'))
                    : (isIntl ? 'Taxi / DiDi' : 'Taxi / GrabCar');
    const costLabel = leg.estimatedCostVnd === 0 ? (isEn ? 'Free' : 'Miễn phí') : `~${leg.estimatedCostVnd.toLocaleString('vi-VN')} ₫`;
    return `${modeLabel} · ${leg.distanceKm} km (~${leg.durationMin} ${isEn ? 'min' : 'phút'} · ${costLabel})`;
}

function addIsoDays(isoDate: string, offset: number): string {
    const parts = String(isoDate || '').split('-').map(Number);
    if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
    return new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + offset)).toISOString().slice(0, 10);
}

function formatMins(mins: number): string {
    const clamped = Math.max(0, Math.min(23 * 60 + 45, Math.round(mins)));
    return `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(2, '0')}`;
}

function timeForSlot(idx: number, total: number, startMin = 8 * 60 + 30, endMin = 21 * 60): string {
    const safeEnd = Math.max(startMin, endMin);
    const step = total > 1 ? Math.min(120, Math.max(30, Math.floor((safeEnd - startMin) / (total - 1)))) : 0;
    return formatMins(startMin + idx * step);
}

function periodForMins(mins: number, lang: LangCode): string {
    const isEn = lang === 'en';
    if (mins < 11 * 60 + 30) return isEn ? 'Morning' : 'Sáng';
    if (mins < 14 * 60) return isEn ? 'Lunch' : 'Trưa';
    if (mins < 17 * 60 + 30) return isEn ? 'Afternoon' : 'Chiều';
    return isEn ? 'Evening' : 'Tối';
}

export function buildItineraryFromRoutes(plan: TripPlan, routes: OptimizedDayRoute[], lang: LangCode): ItineraryDay[] {
    const isEn = lang === 'en';
    const isIntl = Boolean(plan.guide?.isInternational);
    const dayCityMap = allocateMultiCityDayMap(plan.request.destination, plan.request.sideCities, routes.length, lang);
    const holidayAdv = detectHolidayPeakAdvisory(plan.request.departDate, plan.request.returnDate, plan.request.destination, lang);
    return routes.map((route, idx) => {
        const existingDay = plan.itinerary[idx];
        if (route.stops.length === 0 && (existingDay?.blocks?.length || 0) > 0) {
            return existingDay;
        }
        const prevBlockByPlace = new Map<string, ItineraryBlock>();
        for (const b of existingDay?.blocks || []) {
            if (b.placeId && !prevBlockByPlace.has(b.placeId)) prevBlockByPlace.set(b.placeId, b);
        }
        const total = route.stops.length;
        const { startMin: dayStartMin, endMin: dayEndMin, isFlightDriven } = resolveTransitDayWindow(
            plan, idx, routes.length, route.stops[0]?.category, isIntl
        );
        let lastAssignedMin = -1;
        let lastEndMin = -1;
        const blocks: ItineraryBlock[] = route.stops.map((stop, stopIdx) => {
            const prevLeg = stopIdx > 0 ? route.legs[stopIdx - 1] : null;
            const isReturnHotel = stopIdx > 0 && stopIdx === total - 1 && stop.category === 'hotel'
                && (Boolean(plan.dayRoutePrefs?.[route.day]?.returnToHotel) || route.stops.some((s, i) => i < stopIdx && s.id === stop.id));
            const hotelRole = stop.category === 'hotel'
                ? resolveHotelBlockRole(stop, stopIdx, idx, routes.length, isReturnHotel, isEn)
                : null;
            const transport = prevLeg ? formatTransportLeg(prevLeg, lang, isIntl) : stop.transportHint;
            const defaultTime = timeForSlot(stopIdx, total, dayStartMin, dayEndMin);
            const prevBlock = !isReturnHotel ? prevBlockByPlace.get(stop.id) : undefined;
            const prevTime = prevBlock?.startTime || prevBlock?.time;
            const prevMin = prevTime ? parseHhMmToMin(prevTime) : -1;
            const defaultMin = parseHhMmToMin(defaultTime);
            const travelMin = prevLeg ? Math.max(5, Number(prevLeg.durationMin || 0)) : 0;
            const minAfterPrev = lastEndMin >= 0 ? lastEndMin + travelMin : 0;
            const canKeepPrev = !isFlightDriven
                && prevTime !== undefined && prevMin >= 0
                && prevMin >= minAfterPrev && prevMin > lastAssignedMin
                && (stopIdx === 0 ? prevMin <= 11 * 60 : prevMin <= defaultMin + 120);
            let assignedMin = canKeepPrev
                ? prevMin
                : (lastAssignedMin >= 0 ? Math.max(defaultMin, minAfterPrev) : defaultMin);
            if (!canKeepPrev && (stop.category === 'food' || stop.category === 'play')) {
                assignedMin = adjustStartForOpeningHours(assignedMin, stop.openHours, dayEndMin);
            }
            const resolvedDurationMin = hotelRole ? hotelRole.durationMin : (prevBlock?.durationMin || stop.durationMin || 0);
            const time = canKeepPrev ? prevTime! : formatMins(assignedMin);
            lastAssignedMin = Math.max(lastAssignedMin, assignedMin);
            lastEndMin = Math.max(lastEndMin, assignedMin + resolvedDurationMin);
            const placeLabel = hotelRole ? hotelRole.label : stop.name;
            const detailLabel = hotelRole ? hotelRole.detail : stop.highlight;
            const isIncludedMainCost = stop.category === 'hotel' || stop.category === 'airport' || stop.category === 'station';
            const resolvedCostNote = hotelRole
                ? hotelRole.costNote
                : (stop.category === 'airport' || stop.category === 'station'
                    ? (isEn ? 'Included in ticket' : 'Đã tính trong vé chặng')
                    : stop.priceNote);
            const autoTip = stop.category === 'hotel' && idx === 0 && assignedMin < DEFAULT_HOTEL_CHECKIN_MIN
                ? buildLuggageTransferNote('early_arrival', plan.request.destination, lang)
                : stop.category === 'hotel' && idx === routes.length - 1 && routes.length > 1 && stopIdx === 0
                    ? buildLuggageTransferNote('post_checkout', plan.request.destination, lang)
                    : stop.category === 'station'
                        ? buildLuggageTransferNote('hsr_boarding', plan.request.destination, lang)
                        : (stop.crowdTips || stop.transportHint);
            return {
                period: periodForMins(assignedMin, lang),
                time,
                ...(canKeepPrev && prevBlock?.startTime ? { startTime: prevBlock.startTime } : {}),
                ...(canKeepPrev && prevBlock?.endTime ? { endTime: prevBlock.endTime } : {}),
                ...(resolvedDurationMin > 0 ? { durationMin: resolvedDurationMin } : {}),
                ...(canKeepPrev && prevBlock?.bufferMin ? { bufferMin: prevBlock.bufferMin } : {}),
                place: placeLabel,
                ...(stop.localName || prevBlock?.localName ? { localName: stop.localName || prevBlock?.localName } : {}),
                ...(stop.city || prevBlock?.city ? { city: stop.city || prevBlock?.city } : {}),
                category: stop.category,
                placeId: stop.id,
                area: stop.area || prevBlock?.area,
                address: stop.address,
                addressEn: stop.addressEn || prevBlock?.addressEn,
                addressVi: stop.addressVi || prevBlock?.addressVi,
                addressLocal: stop.addressLocal || prevBlock?.addressLocal,
                openHours: stop.openHours,
                ...(stop.lastEntry || prevBlock?.lastEntry ? { lastEntry: stop.lastEntry || prevBlock?.lastEntry } : {}),
                ...(stop.bookingRule || prevBlock?.bookingRule ? { bookingRule: stop.bookingRule || prevBlock?.bookingRule } : {}),
                ...(stop.crowdTips || prevBlock?.crowdTips ? { crowdTips: stop.crowdTips || prevBlock?.crowdTips } : {}),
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
                tip: autoTip
            };
        });

        const guests = Math.max(1, Number(plan.request.adults || 1) + Number(plan.request.children || 0));
        const localLegs = filterLocalRouteLegs(route);
        const estimatedDayCostVnd = blocks.reduce((sum, b) => sum + Math.max(0, Number(b.estimatedCostVnd || 0)) * guests, 0)
            + localLegs.reduce((sum, l) => sum + Math.max(0, Number(l.estimatedCostVnd || 0)), 0);
        const dayDate = existingDay?.date || addIsoDays(plan.request.departDate, idx);
        const lunarLabel = existingDay?.lunarLabel || formatLunarDayBadge(dayDate, lang);
        const dayCity = existingDay?.city || dayCityMap[route.day];

        return {
            day: route.day,
            date: dayDate,
            title: existingDay?.title || (isEn ? `Optimized Route · Day ${route.day}` : `Lộ trình tối ưu · Ngày ${route.day}`),
            ...(dayCity ? { city: dayCity } : {}),
            ...(lunarLabel ? { lunarLabel } : {}),
            ...(holidayAdv.isPeak && idx === 0 ? { holidayAdvisory: isEn ? holidayAdv.badgeEn : holidayAdv.badgeVi } : {}),
            totalDistanceKm: route.totalDistanceKm,
            estimatedDayCostVnd,
            blocks
        };
    });
}
