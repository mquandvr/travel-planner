import type { ItineraryBlock, ItineraryDay, LangCode, OptimizedDayRoute, RouteLeg, TripPlace, TripPlan } from '../../../core';
import { getSelectedLegTransport } from '../../transport';

export const HSR_ARRIVAL_BUFFER_MIN = 60;
export const HSR_GATE_CLOSE_MIN = 5;
export const INTL_FLIGHT_ARRIVAL_BUFFER_MIN = 180;
export const DOMESTIC_FLIGHT_ARRIVAL_BUFFER_MIN = 120;
export const DEFAULT_HOTEL_CHECKIN_MIN = 14 * 60;
export const DEFAULT_HOTEL_CHECKOUT_MIN = 12 * 60;
export const INTER_CITY_LEG_MAX_LOCAL_KM = 45;

export function normalizeCityToken(city?: string): string {
    return String(city || '')
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/\s+/g, ' ');
}

const INTER_CITY_BLOCK_RE = /(?:tàu cao tốc|tau cao toc|high-speed rail|\bhsr\b|máy bay|may bay|flight|airlines|đã gồm gói|da gom goi|vé tàu|ve tau)/i;
const EXPLICIT_LOCAL_MODE_RE = /(?:metro|buýt|bus|didi|taxi|grab|shuttle)/i;
const LOCAL_TRANSIT_BLOCK_RE = /(?:metro|buýt|bus|didi|taxi|grab|shuttle|di chuyển|di chuyen)/i;

export function isLocalUrbanTransitBlock(block: Pick<ItineraryBlock, 'category' | 'estimatedCostVnd' | 'transport' | 'costNote' | 'place'>): boolean {
    const unitVnd = Math.max(0, Number(block.estimatedCostVnd || 0));
    if (unitVnd <= 0 || block.category === 'food' || block.category === 'play') return false;
    const modeText = `${block.transport || ''} ${block.costNote || ''}`;
    if (EXPLICIT_LOCAL_MODE_RE.test(modeText)) return true;
    const fullText = `${modeText} ${block.place || ''}`;
    if (INTER_CITY_BLOCK_RE.test(fullText)) return false;
    return LOCAL_TRANSIT_BLOCK_RE.test(fullText);
}

export function filterLocalRouteLegs(route: OptimizedDayRoute | undefined): RouteLeg[] {
    if (!route || !Array.isArray(route.legs) || route.legs.length === 0) return [];
    const stopById = new Map((route.stops || []).map(s => [s.id, s]));
    return route.legs.filter(leg => !isInterCityRouteLeg(leg, stopById.get(leg.fromId), stopById.get(leg.toId)));
}

export interface ResolvedDayLocalTransit {
    source: 'blocks' | 'legs' | 'none';
    rawTotalVnd: number;
    displayedTotalVnd: number;
    totalDistanceKm: number;
    legCount: number;
    blockIndices: number[];
    localLegs: RouteLeg[];
}

export function resolveDayLocalTransit(
    day: ItineraryDay | undefined,
    dayRoute: OptimizedDayRoute | undefined,
    guests: number,
    priceMode: 'group' | 'perPerson'
): ResolvedDayLocalTransit {
    const scale = (vnd: number) => (priceMode === 'perPerson' ? Math.round(Math.max(0, Number(vnd) || 0) / guests) : Math.max(0, Number(vnd) || 0));
    const blocks = day?.blocks || [];
    const blockIndices: number[] = [];
    let rawBlockSum = 0;
    let dispBlockSum = 0;
    blocks.forEach((b, idx) => {
        if (!isLocalUrbanTransitBlock(b)) return;
        const raw = Number(b.estimatedCostVnd) * guests;
        blockIndices.push(idx);
        rawBlockSum += raw;
        dispBlockSum += scale(raw);
    });
    if (blockIndices.length > 0) {
        return { source: 'blocks', rawTotalVnd: rawBlockSum, displayedTotalVnd: dispBlockSum, totalDistanceKm: 0, legCount: blockIndices.length, blockIndices, localLegs: [] };
    }
    const localLegs = filterLocalRouteLegs(dayRoute);
    if (localLegs.length > 0) {
        const rawLegSum = localLegs.reduce((s, l) => s + Math.max(0, Number(l.estimatedCostVnd || 0)), 0);
        const dispLegSum = localLegs.reduce((s, l) => s + scale(l.estimatedCostVnd), 0);
        const totalKm = Math.round(localLegs.reduce((s, l) => s + Math.max(0, Number(l.distanceKm || 0)), 0) * 10) / 10;
        return { source: 'legs', rawTotalVnd: rawLegSum, displayedTotalVnd: dispLegSum, totalDistanceKm: totalKm, legCount: localLegs.length, blockIndices: [], localLegs };
    }
    return { source: 'none', rawTotalVnd: 0, displayedTotalVnd: 0, totalDistanceKm: 0, legCount: 0, blockIndices: [], localLegs: [] };
}

export function isInterCityRouteLeg(
    leg: Pick<RouteLeg, 'mode' | 'distanceKm'>,
    fromStop?: Pick<TripPlace, 'city'>,
    toStop?: Pick<TripPlace, 'city'>
): boolean {
    if (leg.mode === 'hsr') return true;
    if (Number(leg.distanceKm || 0) > INTER_CITY_LEG_MAX_LOCAL_KM) return true;
    const fromCity = normalizeCityToken(fromStop?.city);
    const toCity = normalizeCityToken(toStop?.city);
    if (fromCity && toCity && fromCity !== toCity) return true;
    return false;
}

const METRO_FIRST_CITY_RE = /(shanghai|thượng hải|thuong hai|suzhou|tô châu|to chau|hangzhou|hàng châu|hang chau|beijing|bắc kinh|guangzhou|quảng châu|shenzhen|thâm quyến|chengdu|thành đô|nanjing|nam kinh|tokyo|osaka|kyoto|seoul|busan|singapore|hong kong|hồng kông|taipei|đài bắc|paris|london|bangkok)/i;

const CHINA_METRO_LOCKER_RE = /(shanghai|thượng hải|thuong hai|suzhou|tô châu|to chau|hangzhou|hàng châu|hang chau|beijing|bắc kinh|guangzhou|quảng châu|shenzhen|thâm quyến|chengdu|thành đô|nanjing|nam kinh|china|trung quốc)/i;

export function isMetroFirstCity(cityOrDest?: string): boolean {
    return METRO_FIRST_CITY_RE.test(String(cityOrDest || ''));
}

export function parseHhMmToMin(hhmm?: string): number {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || '').trim());
    return m ? Number(m[1]) * 60 + Number(m[2]) : -1;
}

export function resolveArrivalBufferMin(mode: 'flight' | 'train' | undefined, isIntl: boolean): number {
    if (mode === 'train') return 35;
    return isIntl ? 90 : 60;
}

export function resolveDepartureLeadMin(mode: 'flight' | 'train' | undefined, isIntl: boolean): number {
    if (mode === 'train') return HSR_ARRIVAL_BUFFER_MIN;
    return isIntl ? INTL_FLIGHT_ARRIVAL_BUFFER_MIN : DOMESTIC_FLIGHT_ARRIVAL_BUFFER_MIN;
}

export function resolveTransitDayWindow(
    plan: TripPlan,
    dayIdx: number,
    totalDays: number,
    firstStopCategory: TripPlace['category'] | undefined,
    isIntl: boolean
): { startMin: number; endMin: number; isFlightDriven: boolean; securityLeadMin: number } {
    let startMin = 8 * 60 + 30;
    let endMin = 21 * 60;
    let isFlightDriven = false;
    let securityLeadMin = 0;

    if (dayIdx === 0) {
        const outFl = getSelectedLegTransport(plan, 'outbound');
        const arrMin = parseHhMmToMin(outFl?.arrivalTime);
        if (arrMin >= 0) {
            const isTransitFirst = firstStopCategory === 'airport' || firstStopCategory === 'station';
            const buffer = isTransitFirst ? 0 : resolveArrivalBufferMin(outFl?.mode, isIntl);
            const earliest = Math.min(22 * 60, Math.round((arrMin + buffer) / 5) * 5);
            if (earliest > startMin || outFl?.mode === 'train') {
                startMin = earliest;
                endMin = Math.max(startMin + 60, 22 * 60 + 30);
                isFlightDriven = true;
            }
        }
    } else if (dayIdx === totalDays - 1 && totalDays > 1) {
        const retFl = getSelectedLegTransport(plan, 'return');
        const depMin = parseHhMmToMin(retFl?.departureTime);
        if (depMin >= 0) {
            securityLeadMin = resolveDepartureLeadMin(retFl?.mode, isIntl);
            const latest = Math.round((depMin - securityLeadMin) / 5) * 5;
            if (latest < endMin) {
                endMin = Math.max(6 * 60, Math.min(21 * 60, latest));
                if (startMin > endMin) startMin = Math.max(6 * 60, endMin - 60);
                isFlightDriven = true;
            }
        }
    }

    const dayNum = dayIdx + 1;
    const hsrLeg = (plan.interCityLegs || []).find(l => l.day === dayNum);
    if (hsrLeg) {
        securityLeadMin = Math.max(securityLeadMin, hsrLeg.securityBufferMin || HSR_ARRIVAL_BUFFER_MIN);
    }

    return { startMin, endMin, isFlightDriven, securityLeadMin };
}

export function buildLuggageTransferNote(
    kind: 'early_arrival' | 'post_checkout' | 'hsr_boarding',
    destination: string,
    lang: LangCode
): string {
    const isEn = lang === 'en';
    const isCn = CHINA_METRO_LOCKER_RE.test(destination);
    if (kind === 'hsr_boarding') {
        return isEn
            ? `Arrive at the station ~${HSR_ARRIVAL_BUFFER_MIN} min early for passport security (gates close ${HSR_GATE_CLOSE_MIN} min before departure).`
            : `Có mặt tại ga tàu cao tốc sớm ~${HSR_ARRIVAL_BUFFER_MIN} phút để qua an ninh hộ chiếu (gate đóng trước ${HSR_GATE_CLOSE_MIN} phút).`;
    }
    if (kind === 'early_arrival') {
        if (isCn) {
            return isEn
                ? 'Before 14:00 check-in: store bags at hotel reception (free) or Metro smart lockers (Alipay/WeChat 小铁/丰巢, ~¥2–5/hr).'
                : 'Trước giờ nhận phòng 14:00: gửi đồ tại lễ tân KS hoặc tủ thông minh ga Metro (Alipay/WeChat 小铁/丰巢, ~¥2–5/giờ).';
        }
        return isEn
            ? 'Before 14:00 standard check-in: drop luggage at hotel reception or station lockers to explore hands-free.'
            : 'Trước giờ check-in 14:00: gửi tạm hành lý tại lễ tân khách sạn hoặc tủ khóa ga để đi chơi nhẹ nhàng.';
    }
    return isEn
        ? 'Check out before 12:00 and leave bags at reception; allow 3h buffer before international flights (2h domestic).'
        : 'Trả phòng trước 12:00 và gửi hành lý tại lễ tân; canh ra sân bay quốc tế trước 3 giờ (nội địa 2 giờ).';
}

export function estimateSmartRouteLeg(
    from: TripPlace,
    to: TripPlace,
    distanceKm: number,
    destination?: string
): RouteLeg {
    const cityHint = from.city || to.city || destination || '';
    const fromCity = normalizeCityToken(from.city);
    const toCity = normalizeCityToken(to.city);
    if (fromCity && toCity && fromCity !== toCity && distanceKm >= 35) {
        return {
            fromId: from.id,
            toId: to.id,
            distanceKm,
            durationMin: Math.max(25, Math.round(distanceKm / 3.2)),
            mode: 'hsr',
            estimatedCostVnd: Math.max(180000, Math.round((distanceKm * 2800) / 5000) * 5000)
        };
    }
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
    const isTransitHubLeg = from.category === 'airport' || to.category === 'airport'
        || from.category === 'station' || to.category === 'station';
    const metroCapKm = isTransitHubLeg ? 60 : 40;
    if (isMetroFirstCity(cityHint) && distanceKm >= 1.5 && distanceKm <= metroCapKm) {
        const metroCost = distanceKm <= 6 ? 19000 : distanceKm <= 18 ? 27000 : 35000;
        return {
            fromId: from.id,
            toId: to.id,
            distanceKm,
            durationMin: Math.max(12, Math.round(8 + distanceKm * 2.1)),
            mode: 'metro',
            estimatedCostVnd: metroCost
        };
    }
    if (distanceKm <= 4.5) {
        return {
            fromId: from.id,
            toId: to.id,
            distanceKm,
            durationMin: Math.max(6, Math.round(distanceKm * 3.4)),
            mode: 'bike',
            estimatedCostVnd: Math.max(15000, Math.round((distanceKm * 8000) / 1000) * 1000)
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
