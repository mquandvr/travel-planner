import type { FlightOption, LangCode, OptimizedDayRoute, TrainSeatClass, TrainServiceType, TripPlace, TripPlan } from '../../../core';
import { searchTrains } from '../domain/train-transport.strategy';

export type TrainSortMode = 'best' | 'fastest' | 'cheapest';
export type TrainTypeFilter = 'all' | TrainServiceType;
export type TrainSeatClassFilter = 'all' | TrainSeatClass;
export type TrainTimeFilter = 'all' | 'morning' | 'afternoon' | 'night';

export interface TrainFilterState {
    sort: TrainSortMode;
    trainType: TrainTypeFilter;
    seatClass: TrainSeatClassFilter;
    timeWindow: TrainTimeFilter;
}

export const DEFAULT_TRAIN_FILTER: TrainFilterState = {
    sort: 'best',
    trainType: 'all',
    seatClass: 'all',
    timeWindow: 'all'
};

export function classifyTrainTimeWindow(hhmm: string): 'morning' | 'afternoon' | 'night' {
    const m = /^(\d{1,2})/.exec(String(hhmm || ''));
    const h = m ? Number(m[1]) : 12;
    if (h >= 6 && h < 12) return 'morning';
    if (h >= 12 && h < 18) return 'afternoon';
    return 'night';
}

export function parseDurationMinutes(durationStr?: string): number {
    const raw = String(durationStr || '').toLowerCase();
    const hMatch = /(\d+)\s*(?:h|g|giờ|hr)/.exec(raw);
    const mMatch = /(\d+)\s*(?:m|p|phút|min)/.exec(raw);
    const hours = hMatch ? Number(hMatch[1]) : 0;
    const mins = mMatch ? Number(mMatch[1]) : 0;
    if (hours === 0 && mins === 0) return 9999;
    return hours * 60 + mins;
}

export function normalizeTrainSeatClass(raw?: string): TrainSeatClass {
    const val = String(raw || '').toLowerCase().trim();
    if (val === 'business_hsr' || /thương gia|business|khoang 2|vip 2|green car|first class/.test(val)) return 'business_hsr';
    if (val === 'berth_4_vip' || /khoang 4|4-berth|4 berth|giường nằm vip/.test(val)) return 'berth_4_vip';
    if (val === 'berth_6' || /khoang 6|6-berth|6 berth/.test(val)) return 'berth_6';
    return 'soft_seat';
}

export function filterAndSortTrains(trains: FlightOption[], state: TrainFilterState): FlightOption[] {
    const list = (trains || []).filter(tr => {
        const type: TrainServiceType = tr.trainType === 'high-speed' ? 'high-speed' : 'regular';
        if (state.trainType !== 'all' && type !== state.trainType) return false;
        if (state.seatClass !== 'all' && normalizeTrainSeatClass(tr.seatClass || tr.cabin) !== state.seatClass) return false;
        if (state.timeWindow !== 'all' && classifyTrainTimeWindow(tr.departureTime) !== state.timeWindow) return false;
        return true;
    });

    if (state.sort === 'cheapest') {
        return [...list].sort((a, b) => (a.estimatedPriceVnd || 0) - (b.estimatedPriceVnd || 0));
    }
    if (state.sort === 'fastest') {
        return [...list].sort((a, b) => parseDurationMinutes(a.duration) - parseDurationMinutes(b.duration));
    }
    return [...list].sort((a, b) => {
        const score = (tr: FlightOption) => {
            const mins = parseDurationMinutes(tr.duration);
            const priceM = (tr.estimatedPriceVnd || 0) / 1000000;
            const hsrBonus = tr.trainType === 'high-speed' ? -1.5 : 0;
            return mins / 120 + priceM * 0.65 + hsrBonus;
        };
        return score(a) - score(b);
    });
}

export function getSelectedLegTransport(plan: TripPlan, leg: 'outbound' | 'return'): FlightOption | null {
    if (leg === 'return') {
        const retTrain = (plan.returnTrains || []).find(tr => tr.selected) || null;
        if (retTrain) return retTrain;
        return (plan.returnFlights || []).find(fl => fl.selected) || null;
    }
    const outTrain = (plan.trains || []).find(tr => tr.selected) || null;
    if (outTrain) return outTrain;
    return (plan.flights || []).find(fl => fl.selected) || null;
}

export function formatTransportShortLabel(item: FlightOption): string {
    if (item.mode === 'train') {
        const code = item.trainCode || item.flightNumber || item.airline;
        return `🚆 ${code} (${item.departureTime})`;
    }
    return `✈️ ${item.airline} (${item.departureTime})`;
}

export function ensurePlanTrains(plan: TripPlan, lang: LangCode): TripPlan {
    if (Array.isArray(plan.trains) && plan.trains.length > 0) return plan;
    const res = searchTrains({
        origin: plan.request.origin,
        destination: plan.request.destination,
        departDate: plan.request.departDate,
        returnDate: plan.request.returnDate,
        adults: plan.request.adults,
        children: plan.request.children,
        lang
    });
    return res.outbound.length > 0 ? { ...plan, trains: res.outbound, returnTrains: res.returnLeg } : plan;
}

export function buildTrainStationMapData(
    tr: FlightOption,
    plan: TripPlan
): { places: TripPlace[]; routes: OptimizedDayRoute[]; focusedPlaceId: string | null; destLat: number; destLng: number } | null {
    const hasDep = Number.isFinite(tr.departureStationLat) && Number.isFinite(tr.departureStationLng);
    const hasArr = Number.isFinite(tr.stationLat) && Number.isFinite(tr.stationLng);
    if (!hasDep && !hasArr) return null;
    const places: TripPlace[] = [];
    if (hasDep) {
        places.push({
            id: `st-dep-${tr.id}`,
            name: tr.departureStation || plan.request.origin,
            category: 'station',
            address: tr.departureStation || plan.request.origin,
            area: plan.request.origin,
            lat: tr.departureStationLat!,
            lng: tr.departureStationLng!,
            priceVnd: tr.estimatedPriceVnd,
            priceNote: `${tr.trainCode || tr.airline} · ${tr.departureTime}`,
            highlight: `${tr.airline} (${tr.departureTime} → ${tr.arrivalTime})`,
            transportHint: tr.duration,
            durationMin: 30,
            recommendedPeriod: 'morning',
            selected: true,
            day: 1,
            days: [1]
        });
    }
    if (hasArr) {
        places.push({
            id: `st-arr-${tr.id}`,
            name: tr.arrivalStation || plan.request.destination,
            category: 'station',
            address: tr.arrivalStation || plan.request.destination,
            area: plan.request.destination,
            lat: tr.stationLat!,
            lng: tr.stationLng!,
            priceVnd: tr.estimatedPriceVnd,
            priceNote: `${tr.trainCode || tr.airline} · ${tr.arrivalTime}`,
            highlight: `${tr.airline} (${tr.departureTime} → ${tr.arrivalTime})`,
            transportHint: tr.duration,
            durationMin: 30,
            recommendedPeriod: 'afternoon',
            selected: true,
            day: 1,
            days: [1]
        });
    }
    const last = places[places.length - 1];
    return {
        places,
        routes: places.length === 2 ? [{ day: 1, stops: places, legs: [], totalDistanceKm: 0, totalDurationMin: 0 }] : [],
        focusedPlaceId: last?.id || null,
        destLat: last.lat,
        destLng: last.lng
    };
}
