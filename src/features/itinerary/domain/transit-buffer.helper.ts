import type { LangCode, RouteLeg, TripPlace, TripPlan } from '../../../core';
import { getSelectedLegTransport } from '../../transport';

export const HSR_ARRIVAL_BUFFER_MIN = 60;
export const HSR_GATE_CLOSE_MIN = 5;
export const INTL_FLIGHT_ARRIVAL_BUFFER_MIN = 180;
export const DOMESTIC_FLIGHT_ARRIVAL_BUFFER_MIN = 120;
export const DEFAULT_HOTEL_CHECKIN_MIN = 14 * 60;
export const DEFAULT_HOTEL_CHECKOUT_MIN = 12 * 60;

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
    if (from.city && to.city && from.city !== to.city && distanceKm >= 35) {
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
    if (isMetroFirstCity(cityHint) && distanceKm >= 1.5 && distanceKm <= 40) {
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
