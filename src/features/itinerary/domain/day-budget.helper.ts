import type { OptimizedDayRoute, TripPlace, TripPlan } from '../../../core/types/models';
import { normalizeEntityNameKey } from './place-media.helper';
import { getPlaceDays } from './route-optimizer';
import { resolveDayLocalTransit } from './transit-buffer.helper';

export type BudgetPriceMode = 'group' | 'perPerson';

export type DayBlockCostKind = 'activity' | 'included_hotel' | 'included_transport' | 'local_transit' | 'free';

export type BudgetLineStatusBadge = 'booked' | 'paid' | 'pending' | 'included_combo' | 'estimated' | 'free';

export interface DayBlockCostEntry {
    stopCostVnd: number;
    transitCostVnd: number;
    transitDistanceKm: number;
    transitLegCount: number;
    totalCostVnd: number;
    kind: DayBlockCostKind;
}

export interface DayScheduleCostSummary {
    day: number;
    dayTotalVnd: number;
    blocks: DayBlockCostEntry[];
    unmatchedTransitCostVnd: number;
    unmatchedTransitDistanceKm: number;
    unmatchedTransitLegCount: number;
}

export interface DetailedBudgetLine {
    label: string;
    detail?: string;
    amountVnd: number;
    day?: number;
    isEmpty?: boolean;
    statusBadge?: BudgetLineStatusBadge;
}

export interface DetailedBudgetSection {
    id: 'flights' | 'hotels' | 'food' | 'play' | 'transport';
    title: string;
    subtotalVnd: number;
    note?: string;
    lines: DetailedBudgetLine[];
}

export interface DetailedBudgetReport {
    guests: number;
    nights: number;
    rooms: number;
    totalVnd: number;
    perPersonVnd: number;
    displayedTotalVnd: number;
    displayedSecondaryVnd: number;
    sections: DetailedBudgetSection[];
    dayTotals: Record<number, number>;
    daySchedules: Record<number, DayScheduleCostSummary>;
}

export function scaleBudgetVnd(rawVnd: number, guests: number, priceMode: BudgetPriceMode): number {
    const safe = Math.max(0, Number(rawVnd) || 0);
    return priceMode === 'perPerson' ? Math.round(safe / guests) : safe;
}

function resolveMatchedSelectedPlace(
    placeId: string | undefined,
    placeName: string,
    category: 'food' | 'play',
    dayNum: number,
    selectedById: Map<string, { place: TripPlace; days: number[] }>,
    selectedByName: Map<string, Array<{ place: TripPlace; days: number[] }>>,
    consumedIds: Set<string>
): TripPlace | null {
    if (placeId) {
        const hit = selectedById.get(placeId);
        if (hit && hit.place.category === category && hit.days.includes(dayNum) && !consumedIds.has(hit.place.id)) {
            return hit.place;
        }
    }
    const candidates = selectedByName.get(normalizeEntityNameKey(placeName)) || [];
    for (const hit of candidates) {
        if (hit.place.category === category && hit.days.includes(dayNum) && !consumedIds.has(hit.place.id)) {
            return hit.place;
        }
    }
    return null;
}

export function buildDayScheduleCosts(
    plan: TripPlan,
    routes: OptimizedDayRoute[],
    guests: number,
    totalDays: number,
    priceMode: BudgetPriceMode
): Record<number, DayScheduleCostSummary> {
    const scale = (vnd: number) => scaleBudgetVnd(vnd, guests, priceMode);
    const allPlaces = plan.places || [];
    const placeById = new Map(allPlaces.map(p => [p.id, p]));
    const placeByName = new Map(allPlaces.map(p => [normalizeEntityNameKey(p.name), p]));

    const selectedPlaces = allPlaces.filter(p => p.selected);
    const hasSelectedByCat = {
        food: selectedPlaces.some(p => p.category === 'food'),
        play: selectedPlaces.some(p => p.category === 'play')
    };

    const selectedById = new Map<string, { place: TripPlace; days: number[] }>();
    const selectedByName = new Map<string, Array<{ place: TripPlace; days: number[] }>>();
    for (const p of selectedPlaces) {
        if (p.category !== 'food' && p.category !== 'play') continue;
        const days = getPlaceDays(p, totalDays);
        const useDays = days.length > 0 ? days : [Math.max(1, Math.min(totalDays, p.day || 1))];
        const entry = { place: p, days: useDays };
        selectedById.set(p.id, entry);
        const key = normalizeEntityNameKey(p.name);
        const list = selectedByName.get(key) || [];
        list.push(entry);
        selectedByName.set(key, list);
    }

    const routeByDay = new Map(routes.map(r => [r.day, r]));
    const schedules: Record<number, DayScheduleCostSummary> = {};

    for (const day of plan.itinerary || []) {
        const blocks = day.blocks || [];
        const consumedIds = new Set<string>();
        const blockPlaceIds: string[] = [];

        const dayRoute = routeByDay.get(day.day);
        const localTransit = resolveDayLocalTransit(day, dayRoute, guests, priceMode);
        const transitBlockIdxSet = new Set(localTransit.blockIndices);

        const entries: DayBlockCostEntry[] = blocks.map((b, blockIdx) => {
            const linked = (b.placeId ? placeById.get(b.placeId) : undefined)
                || placeByName.get(normalizeEntityNameKey(b.place));
            blockPlaceIds.push(linked?.id || b.placeId || '');
            const cat = b.category || linked?.category;

            if (transitBlockIdxSet.has(blockIdx)) {
                const rawTransit = Math.max(0, Number(b.estimatedCostVnd || 0)) * guests;
                const scaledTransit = scale(rawTransit);
                return {
                    stopCostVnd: 0,
                    transitCostVnd: scaledTransit,
                    transitDistanceKm: Math.max(0, Number(b.distanceKm || 0)),
                    transitLegCount: 1,
                    totalCostVnd: scaledTransit,
                    kind: 'local_transit'
                };
            }
            if (cat === 'hotel') {
                return { stopCostVnd: 0, transitCostVnd: 0, transitDistanceKm: 0, transitLegCount: 0, totalCostVnd: 0, kind: 'included_hotel' };
            }
            if (cat === 'airport' || cat === 'station') {
                return { stopCostVnd: 0, transitCostVnd: 0, transitDistanceKm: 0, transitLegCount: 0, totalCostVnd: 0, kind: 'included_transport' };
            }
            if (cat === 'food' || cat === 'play') {
                let stopCostVnd = 0;
                if (hasSelectedByCat[cat]) {
                    const matched = resolveMatchedSelectedPlace(
                        b.placeId, b.place, cat, day.day, selectedById, selectedByName, consumedIds
                    );
                    if (matched) {
                        consumedIds.add(matched.id);
                        stopCostVnd = scale(Math.max(0, Number(matched.priceVnd || 0)) * guests);
                    }
                } else {
                    stopCostVnd = scale(Math.max(0, Number(b.estimatedCostVnd || 0)) * guests);
                }
                return {
                    stopCostVnd,
                    transitCostVnd: 0,
                    transitDistanceKm: 0,
                    transitLegCount: 0,
                    totalCostVnd: stopCostVnd,
                    kind: stopCostVnd > 0 ? 'activity' : 'free'
                };
            }
            return { stopCostVnd: 0, transitCostVnd: 0, transitDistanceKm: 0, transitLegCount: 0, totalCostVnd: 0, kind: 'free' };
        });

        let unmatchedTransitCostVnd = 0;
        let unmatchedTransitDistanceKm = 0;
        let unmatchedTransitLegCount = 0;
        const legs = localTransit.source === 'legs' ? localTransit.localLegs : [];
        for (let legIdx = 0; legIdx < legs.length; legIdx++) {
            const leg = legs[legIdx];
            const rawLeg = Math.max(0, Number(leg.estimatedCostVnd || 0));
            if (rawLeg <= 0) continue;
            const scaledLeg = scale(rawLeg);
            const legKm = Math.max(0, Number(leg.distanceKm || 0));

            const targetToId = leg.toId || '';
            let targetIdx = targetToId
                ? blockPlaceIds.findIndex((id, idx) => idx > 0 && id === targetToId && entries[idx].transitLegCount === 0)
                : -1;
            if (targetIdx < 0 && targetToId) targetIdx = blockPlaceIds.findIndex(id => id === targetToId);
            if (targetIdx < 0 && legIdx + 1 < entries.length) targetIdx = legIdx + 1;
            if (targetIdx < 0 && entries.length > 0) targetIdx = entries.length - 1;

            if (targetIdx >= 0) {
                entries[targetIdx].transitCostVnd += scaledLeg;
                entries[targetIdx].transitDistanceKm = Math.round((entries[targetIdx].transitDistanceKm + legKm) * 10) / 10;
                entries[targetIdx].transitLegCount += 1;
                entries[targetIdx].totalCostVnd = entries[targetIdx].stopCostVnd + entries[targetIdx].transitCostVnd;
            } else {
                unmatchedTransitCostVnd += scaledLeg;
                unmatchedTransitDistanceKm = Math.round((unmatchedTransitDistanceKm + legKm) * 10) / 10;
                unmatchedTransitLegCount += 1;
            }
        }

        const dayTotalVnd = entries.reduce((sum, e) => sum + e.totalCostVnd, 0) + unmatchedTransitCostVnd;
        schedules[day.day] = {
            day: day.day,
            dayTotalVnd,
            blocks: entries,
            unmatchedTransitCostVnd,
            unmatchedTransitDistanceKm,
            unmatchedTransitLegCount
        };
    }

    return schedules;
}
