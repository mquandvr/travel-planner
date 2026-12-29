import type { AreaPillItem, FilterChipItem } from '../../../../common';
import { matchesSelectedAreaKey } from '../../../../common';
import { matchesBilingualQuery, t } from '../../../../core';
import type { TripPlace } from '../../../../core';
import { boundsContains, type GeoBounds } from '../../../hotel';
import { getCachedBilingualCatalog } from '../../../../services/bilingual-catalog.service';
import type { OpeningStatusResult } from '../../domain/timezone-hours.helper';
import type { PlaceHoursFilter } from './itinerary-map-tab-sections.renderer';
import type { SidebarChipOption, SurfaceSidebarOptions } from './surface-sidebar.renderer';

export type FoodPriceFilter = 'all' | 'budget' | 'mid' | 'premium';
export type PlaceSortKey = 'recommended' | 'ratingDesc' | 'priceAsc';

export function matchesFoodPriceFilter(priceVnd: number, filter: FoodPriceFilter): boolean {
    if (filter === 'all') return true;
    const price = Math.max(0, Number(priceVnd || 0));
    if (price <= 0) return false;
    if (filter === 'budget') return price <= 100_000;
    if (filter === 'mid') return price > 100_000 && price <= 300_000;
    return price > 300_000;
}

export function isFreePlayPlace(place: Pick<TripPlace, 'priceVnd' | 'priceNote'>): boolean {
    const price = Number(place.priceVnd || 0);
    if (price === 0) return true;
    return /mi[eễ]n\s*ph[ií]|free/i.test(String(place.priceNote || ''));
}

export interface FilterStepPlacesInput {
    stepKind: 'food' | 'play';
    stepPlaces: TripPlace[];
    subById: Map<string, string>;
    statusById: Map<string, OpeningStatusResult>;
    subFilter: string;
    activeArea: string;
    activeBounds?: GeoBounds | null;
    isSplitMap: boolean;
    hoursFilter: PlaceHoursFilter;
    foodPriceFilter: FoodPriceFilter;
    playFreeOnly: boolean;
    minRating: number;
    searchQuery: string;
    placeSort: PlaceSortKey;
}

export function filterAndSortStepPlaces(input: FilterStepPlacesInput): TripPlace[] {
    const {
        stepKind, stepPlaces, subById, statusById, subFilter, activeArea,
        activeBounds, isSplitMap, hoursFilter, foodPriceFilter, playFreeOnly: isPlayFreeOnly,
        minRating, searchQuery, placeSort
    } = input;
    const isFood = stepKind === 'food';
    const q = searchQuery.trim();
    const bilingualCatalog = q ? getCachedBilingualCatalog() : null;

    const filtered = stepPlaces.filter(p => {
        if (subFilter !== 'all' && subById.get(p.id) !== subFilter) return false;
        if (!matchesSelectedAreaKey(p.area, activeArea)) return false;
        if (isSplitMap && !activeArea && activeBounds && !boundsContains(activeBounds, p.lat, p.lng)) return false;
        if (minRating > 0 && Number(p.rating || 0) < minRating) return false;
        if (isFood && foodPriceFilter !== 'all' && !matchesFoodPriceFilter(p.priceVnd, foodPriceFilter)) return false;
        if (!isFood && isPlayFreeOnly && !isFreePlayPlace(p)) return false;
        if (hoursFilter === 'open_now') {
            const st = statusById.get(p.id);
            if (!st || (st.code !== 'open' && st.code !== 'closing_soon' && st.code !== 'open_24h')) return false;
        } else if (hoursFilter === 'late_night' && !statusById.get(p.id)?.isLateNight) {
            return false;
        }
        if (!q) return true;
        const catalogRec = isFood
            ? bilingualCatalog?.dining.find(d => d.id === p.id)
            : bilingualCatalog?.attractions.find(a => a.id === p.id);
        return matchesBilingualQuery(q, [
            p.name, p.area, p.address, p.highlight, p.signatureItems || [],
            catalogRec?.name, catalogRec?.area, catalogRec?.address, catalogRec?.description, catalogRec?.tags
        ]);
    });

    if (placeSort === 'ratingDesc') {
        return [...filtered].sort((a, b) => Number(b.rating || 0) - Number(a.rating || 0));
    }
    if (placeSort === 'priceAsc') {
        return [...filtered].sort((a, b) => {
            const pa = Number(a.priceVnd || 0);
            const pb = Number(b.priceVnd || 0);
            if (pa === 0 && pb > 0) return 1;
            if (pb === 0 && pa > 0) return -1;
            return pa - pb;
        });
    }
    return filtered;
}

export interface BuildPlaceSidebarInput {
    stepKind: 'food' | 'play';
    destination: string;
    filteredCount: number;
    totalCount: number;
    stepPlaces: TripPlace[];
    subChipItems: FilterChipItem[];
    subFilter: string;
    hoursFilter: PlaceHoursFilter;
    openNowCount: number;
    lateNightCount: number;
    foodPriceFilter: FoodPriceFilter;
    playFreeOnly: boolean;
    minRating: number;
    areaPills: AreaPillItem[];
}

export function buildPlaceSidebarOptions(input: BuildPlaceSidebarInput): SurfaceSidebarOptions {
    const isFood = input.stepKind === 'food';
    const categoryItems: SidebarChipOption[] = input.subChipItems.map(item => ({
        label: item.label,
        count: item.count,
        dataAttr: 'data-step-subcat',
        value: item.key,
        isActive: input.subFilter === item.key
    }));

    const statusItems: SidebarChipOption[] = [
        {
            label: t('place.filterOpenNow'),
            count: input.openNowCount,
            dataAttr: 'data-place-hours',
            value: input.hoursFilter === 'open_now' ? 'all' : 'open_now',
            isActive: input.hoursFilter === 'open_now'
        },
        {
            label: t('place.filterLateNight'),
            count: input.lateNightCount,
            dataAttr: 'data-place-hours',
            value: input.hoursFilter === 'late_night' ? 'all' : 'late_night',
            isActive: input.hoursFilter === 'late_night'
        }
    ];
    if (!isFood) {
        statusItems.push({
            label: t('play.filterFree'),
            count: input.stepPlaces.filter(isFreePlayPlace).length,
            dataAttr: 'data-play-free',
            value: input.playFreeOnly ? '0' : '1',
            isActive: input.playFreeOnly
        });
    }

    const priceItems: SidebarChipOption[] | undefined = isFood ? ([
        { key: 'all' as const, label: t('food.priceAll'), count: input.stepPlaces.length },
        { key: 'budget' as const, label: t('food.priceBudget'), count: input.stepPlaces.filter(p => matchesFoodPriceFilter(p.priceVnd, 'budget')).length },
        { key: 'mid' as const, label: t('food.priceMid'), count: input.stepPlaces.filter(p => matchesFoodPriceFilter(p.priceVnd, 'mid')).length },
        { key: 'premium' as const, label: t('food.pricePremium'), count: input.stepPlaces.filter(p => matchesFoodPriceFilter(p.priceVnd, 'premium')).length }
    ]).map(item => ({
        label: item.label,
        count: item.count,
        dataAttr: 'data-food-price',
        value: item.key,
        isActive: input.foodPriceFilter === item.key
    })) : undefined;

    const hasAnyRating = input.stepPlaces.some(p => Number(p.rating || 0) > 0);
    const ratingItems: SidebarChipOption[] = hasAnyRating
        ? [
            { key: '4.5', label: t('place.rating45') },
            { key: '4.0', label: t('place.rating40') },
            { key: '3.5', label: t('place.rating35') }
        ].map(item => ({
            label: item.label,
            count: input.stepPlaces.filter(p => Number(p.rating || 0) >= Number(item.key)).length,
            dataAttr: 'data-place-rating',
            value: item.key,
            isActive: input.minRating === Number(item.key)
        }))
        : [];

    return {
        surface: input.stepKind,
        destination: input.destination,
        countLabel: `${input.filteredCount}/${input.totalCount}`,
        popularItems: [],
        categoryItems,
        statusItems,
        priceItems,
        ratingItems,
        areaPills: input.areaPills
    };
}
