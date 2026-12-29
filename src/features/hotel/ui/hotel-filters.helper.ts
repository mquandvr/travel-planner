import { matchesBilingualQuery } from '../../../core';
import type { HotelOption } from '../../../core';
import { getCachedBilingualCatalog } from '../../../services/bilingual-catalog.service';

export const HOTELS_PER_PAGE = 40;

export type HotelStarFilter = 'all' | '3' | '4' | '5';
export type HotelPropTypeFilter = 'all' | 'hotels' | 'homes' | 'hostels';
export type HotelQuickFilter = 'all' | 'freeCancel' | 'breakfast' | 'pool' | 'beach' | 'bidet' | 'under1500';
export type HotelBudgetPreset = 'all' | 'under1' | '1to2' | '2to35' | 'over35' | 'custom';
export type HotelRatingFilter = 'all' | '8.0' | '8.5' | '9.0';
export type HotelBedFilter = 'any' | 'double' | 'twin' | 'king_twin';
export type HotelSortKey = 'recommended' | 'priceAsc' | 'ratingDesc';

export interface HotelFilterState {
    star: HotelStarFilter;
    propType?: HotelPropTypeFilter;
    quick: HotelQuickFilter;
    quickToggles?: string[];
    extraPerks?: string[];
    budgetPreset?: HotelBudgetPreset;
    minPriceM?: string;
    maxPriceM?: string;
    minRating?: HotelRatingFilter;
    bedType?: HotelBedFilter;
    rooms?: number;
    extraNotes?: string;
    sort: HotelSortKey;
    query?: string;
}

export interface HotelGroup {
    lead: HotelOption;
    areaLabel: string;
    siblings: HotelOption[];
}

export function classifyHotelPropType(h: HotelOption): 'hotels' | 'homes' | 'hostels' {
    const raw = `${h.propertyType || ''} ${h.name || ''}`.toLowerCase();
    if (/căn hộ|apartment|villa|biệt thự|nhà|home|residence|suite/.test(raw) && !/hotel|resort/.test(raw)) {
        return 'homes';
    }
    if (/nhà nghỉ|nhà trọ|hostel|guesthouse|inn|homestay|lodge/.test(raw)) {
        return 'hostels';
    }
    return 'hotels';
}

function parseRatingNum(rating: string): number {
    const m = /([\d.]+)/.exec(String(rating || ''));
    return m ? Number(m[1]) : 0;
}

export function matchesQuickFlag(h: HotelOption, key: string): boolean {
    if (key === 'freeCancel') return Boolean(h.freeCancellation);
    if (key === 'breakfast') return Boolean(h.breakfastIncluded);
    if (key === 'pool') return Boolean(h.hasPool);
    if (key === 'beach') return Boolean(h.nearBeach);
    if (key === 'bidet') return Boolean(h.hasBidet);
    if (key === 'under1500') return h.estimatedNightlyVnd > 0 && h.estimatedNightlyVnd <= 1500000;
    const amenText = `${h.roomType || ''} ${h.reason || ''} ${(h.amenities || []).join(' ')} ${(h.highlights || []).join(' ')}`.toLowerCase();
    if (key === 'bathtub') return /bồn tắm|bathtub|tub/.test(amenText);
    if (key === 'family') return /gia đình|family|trẻ em|children/.test(amenText);
    if (key === 'airport_shuttle') return /đưa đón|shuttle|airport/.test(amenText);
    if (key === 'parking') return /đỗ xe|bãi xe|parking/.test(amenText);
    if (key === 'gym_spa') return /gym|fitness|spa|massage|sauna/.test(amenText);
    return true;
}

function matchesBudgetFilter(nightlyVnd: number, state: HotelFilterState): boolean {
    const preset = state.budgetPreset || 'all';
    const rawMin = String(state.minPriceM || '').trim().replace(',', '.');
    const rawMax = String(state.maxPriceM || '').trim().replace(',', '.');
    const minM = rawMin !== '' ? Number(rawMin) : NaN;
    const maxM = rawMax !== '' ? Number(rawMax) : NaN;
    const hasCustom = Number.isFinite(minM) || Number.isFinite(maxM);
    if (preset === 'all' && !hasCustom) return true;
    if (nightlyVnd <= 0) return false;
    if (hasCustom) {
        if (Number.isFinite(minM) && nightlyVnd < minM * 1000000) return false;
        if (Number.isFinite(maxM) && nightlyVnd > maxM * 1000000) return false;
        return true;
    }
    if (preset === 'under1') return nightlyVnd < 1000000;
    if (preset === '1to2') return nightlyVnd >= 1000000 && nightlyVnd <= 2000000;
    if (preset === '2to35') return nightlyVnd > 2000000 && nightlyVnd <= 3500000;
    if (preset === 'over35') return nightlyVnd > 3500000;
    return true;
}

function matchesBedType(h: HotelOption, bed: HotelBedFilter | undefined): boolean {
    if (!bed || bed === 'any') return true;
    const raw = `${h.roomType || ''} ${h.reason || ''}`.toLowerCase();
    if (bed === 'double') return /double|đôi|queen|king/.test(raw);
    if (bed === 'twin') return /twin|2 giường|two/.test(raw);
    if (bed === 'king_twin') return /king|twin/.test(raw);
    return true;
}

export function filterAndSortHotels(hotels: HotelOption[], state: HotelFilterState): HotelOption[] {
    const q = String(state.query || '').trim().toLowerCase();
    const propFilter = state.propType || 'all';
    const quickToggles = Array.isArray(state.quickToggles) ? state.quickToggles : [];
    const extraPerks = Array.isArray(state.extraPerks) ? state.extraPerks : [];
    const minScore = state.minRating && state.minRating !== 'all' ? Number(state.minRating) : 0;
    const filtered = hotels.filter(h => {
        if (state.star !== 'all' && !String(h.stars || '').includes(state.star)) return false;
        if (propFilter !== 'all' && classifyHotelPropType(h) !== propFilter) return false;
        if (state.quick !== 'all' && !matchesQuickFlag(h, state.quick)) return false;
        for (const qt of quickToggles) {
            if (!matchesQuickFlag(h, qt)) return false;
        }
        for (const ep of extraPerks) {
            if (!matchesQuickFlag(h, ep)) return false;
        }
        if (!matchesBudgetFilter(h.estimatedNightlyVnd || 0, state)) return false;
        if (minScore > 0 && parseRatingNum(h.rating) < minScore) return false;
        if (!matchesBedType(h, state.bedType)) return false;
        if (q) {
            const cat = getCachedBilingualCatalog();
            const rec = cat?.hotels.find(item => item.id === h.id);
            const isMatched = matchesBilingualQuery(q, [
                h.name,
                h.area,
                h.address || '',
                h.propertyType || '',
                h.amenities || [],
                rec?.name,
                rec?.area,
                rec?.address,
                rec?.description,
                rec?.amenities
            ]);
            if (!isMatched) return false;
        }
        return true;
    });

    if (state.sort === 'priceAsc') {
        return [...filtered].sort((a, b) => a.estimatedNightlyVnd - b.estimatedNightlyVnd);
    }
    if (state.sort === 'ratingDesc') {
        return [...filtered].sort((a, b) => parseRatingNum(b.rating) - parseRatingNum(a.rating));
    }
    return filtered;
}

function normHotelKey(str: string): string {
    return String(str || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}

export function dedupeHotelsByName(hotels: HotelOption[]): HotelOption[] {
    const seenNames = new Set<string>();
    const deduped: HotelOption[] = [];
    for (const h of hotels) {
        const nk = normHotelKey(h.name);
        if (nk && seenNames.has(nk)) continue;
        if (nk) seenNames.add(nk);
        deduped.push(h);
    }
    return deduped;
}

export function groupHotelsByAddress(hotels: HotelOption[], destination = ''): HotelGroup[] {
    const deduped = dedupeHotelsByName(hotels);
    const destKey = normHotelKey(destination);
    const groups = new Map<string, HotelGroup>();
    for (const h of deduped) {
        const rawAddr = String(h.address || '').replace(/\s*\([^)]*\)\s*/g, '').trim();
        const addrKey = normHotelKey(rawAddr);
        const areaKey = normHotelKey(h.area || '');
        const hasStreetSignal = /\d/.test(rawAddr)
            || /\b(duong|pho|so|road|rd|street|st|avenue|ave|blvd|lane|alley|no|lu|jie)\b/i.test(addrKey)
            || addrKey.split(' ').length >= 4;
        const hasSpecificAddress = addrKey.length >= 10
            && addrKey !== areaKey
            && addrKey !== destKey
            && !areaKey.includes(addrKey)
            && hasStreetSignal;
        const groupKey = hasSpecificAddress ? `addr:${addrKey}` : `id:${h.id || normHotelKey(h.name)}`;
        const existing = groups.get(groupKey);
        if (!existing) {
            groups.set(groupKey, { lead: h, areaLabel: rawAddr || h.area || '', siblings: [] });
        } else if (h.selected && !existing.lead.selected) {
            existing.siblings.unshift(existing.lead);
            existing.lead = h;
        } else {
            existing.siblings.push(h);
        }
    }
    return [...groups.values()];
}
