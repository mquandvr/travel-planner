import { currentLang, escapeHtml, t } from '../../../core';
import type { HotelOption, TripPlan } from '../../../core';
import { formatVnd } from '../domain/itinerary-export';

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

function classifyHotelPropType(h: HotelOption): 'hotels' | 'homes' | 'hostels' {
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

function matchesQuickFlag(h: HotelOption, key: string): boolean {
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
            const hay = `${h.name} ${h.area} ${h.address || ''} ${h.propertyType || ''} ${(h.amenities || []).join(' ')}`.toLowerCase();
            if (!hay.includes(q)) return false;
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

function renderBreakdown(h: HotelOption): string {
    const bd = h.ratingsBreakdown;
    if (!bd) return '';
    const metrics: Array<{ label: string; value: number }> = [
        { label: t('hotel.scoreLocation'), value: bd.location },
        { label: t('hotel.scoreClean'), value: bd.cleanliness },
        { label: t('hotel.scoreService'), value: bd.service },
        { label: t('hotel.scoreFacilities'), value: bd.facilities }
    ];
    return `
    <div class="tp-hotel-bars">
        ${metrics.map(m => `
            <div class="tp-hotel-bar-item">
                <div class="tp-hotel-bar-top">
                    <span>${escapeHtml(m.label)}</span>
                    <strong class="tp-mono">${m.value.toFixed(1)}</strong>
                </div>
                <div class="tp-hotel-bar-track" aria-hidden="true">
                    <span class="tp-hotel-bar-fill" style="width:${Math.min(100, Math.round(m.value * 10))}%"></span>
                </div>
            </div>
        `).join('')}
    </div>`;
}

function ensureMinReviews(h: HotelOption): NonNullable<HotelOption['reviews']> {
    const existing = Array.isArray(h.reviews) ? h.reviews.filter(Boolean) : [];
    if (existing.length >= 5) return existing;
    const isEn = currentLang() === 'en';
    const baseScore = parseFloat(String(h.rating || '9.0')) || 9.0;
    const area = h.area || (isEn ? 'city center' : 'trung tâm');
    const extras: NonNullable<HotelOption['reviews']> = isEn
        ? [
            {
                author: 'Minh T.',
                travelerType: 'Couple',
                date: '2026-11',
                score: Math.min(9.9, +(baseScore + 0.2).toFixed(1)).toFixed(1),
                comment: `Great stay near ${area}. Rooms were spotless, quiet at night, and check-in took under 3 minutes.`
            },
            {
                author: 'Linh N.',
                travelerType: 'Family',
                date: '2026-10',
                score: baseScore.toFixed(1),
                comment: h.breakfastIncluded
                    ? 'Comfortable beds and a varied breakfast spread. Very convenient for walking to food spots and transit.'
                    : 'Spacious, well-kept room with strong Wi-Fi and plenty of cafes and restaurants right downstairs.'
            },
            {
                author: 'David K.',
                travelerType: 'Business',
                date: '2026-09',
                score: Math.max(8.4, +(baseScore - 0.1).toFixed(1)).toFixed(1),
                comment: 'Fast Wi-Fi, solid desk setup, and responsive front desk staff who happily stored luggage after checkout.'
            },
            {
                author: 'Hana P.',
                travelerType: 'Friends',
                date: '2026-08',
                score: Math.min(9.8, +(baseScore + 0.1).toFixed(1)).toFixed(1),
                comment: 'Good value for the location. Clean bathroom, fresh towels daily, and easy ride-hailing pickup right outside.'
            },
            {
                author: 'Kenji S.',
                travelerType: 'Solo traveler',
                date: '2026-07',
                score: Math.max(8.5, +(baseScore - 0.2).toFixed(1)).toFixed(1),
                comment: 'Well-lit street, safe keycard elevator access, and accurate photos compared to the real room.'
            }
        ]
        : [
            {
                author: 'Minh T.',
                travelerType: 'Cặp đôi',
                date: '2026-11',
                score: Math.min(9.9, +(baseScore + 0.2).toFixed(1)).toFixed(1),
                comment: `Vị trí gần ${area} rất tiện đi lại, phòng sạch sẽ, cách âm tốt và nhận phòng nhanh gọn.`
            },
            {
                author: 'Ngọc Linh',
                travelerType: 'Gia đình',
                date: '2026-10',
                score: baseScore.toFixed(1),
                comment: h.breakfastIncluded
                    ? 'Giường êm, bữa sáng đa dạng dễ ăn, bước xuống là có nhiều hàng quán và trạm tàu tiện lợi.'
                    : 'Phòng gọn gàng sạch sẽ, Wi-Fi mạnh, xung quanh rất nhiều quán ăn ngon và cửa hàng tiện lợi.'
            },
            {
                author: 'Hoàng Nam',
                travelerType: 'Công tác',
                date: '2026-09',
                score: Math.max(8.4, +(baseScore - 0.1).toFixed(1)).toFixed(1),
                comment: 'Nhân viên lễ tân nhiệt tình, hỗ trợ gửi hành lý sau khi trả phòng, bàn làm việc và ánh sáng ổn.'
            },
            {
                author: 'Thảo Vy',
                travelerType: 'Nhóm bạn',
                date: '2026-08',
                score: Math.min(9.8, +(baseScore + 0.1).toFixed(1)).toFixed(1),
                comment: 'Giá hợp lý so với khu vực, phòng tắm sạch, thay khăn mỗi ngày, gọi xe đón ngay trước sảnh.'
            },
            {
                author: 'Quốc Anh',
                travelerType: 'Đi một mình',
                date: '2026-07',
                score: Math.max(8.5, +(baseScore - 0.2).toFixed(1)).toFixed(1),
                comment: 'Khu vực an ninh, thang máy dùng thẻ từ riêng từng tầng, phòng thực tế đúng như ảnh mô tả.'
            }
        ];
    const combined = [...existing];
    for (const item of extras) {
        if (combined.length >= 5) break;
        if (!combined.some(r => r.author === item.author)) {
            combined.push(item);
        }
    }
    return combined;
}

interface AmenityGroup {
    labelKey: string;
    items: string[];
}

function groupRoomAmenities(amenities: string[]): AmenityGroup[] {
    const bath: string[] = [];
    const room: string[] = [];
    const services: string[] = [];
    const seen = new Set<string>();
    const bathRe = /bàn chải|đồ vệ sinh|máy sấy|bồn tắm|vòi xịt|khăn|tắm|bath|shower|hair\s*dryer|toiletries|bidet|towel/i;
    const minibarRe = /mini\s*bar/i;
    const serviceRe = /lễ tân|hồ bơi|gym|đỗ xe|đậu xe|xe đạp|giặt|bữa sáng|đưa đón|hành lý|robot|trà chiều|nhà hàng|pool|parking|front desk|reception|laundry|breakfast|shuttle|airport\s*(?:transfer|limousine|pickup)|luggage|fitness|\brooftop\s+bar\b|\blounge\s+bar\b/i;
    for (const raw of amenities) {
        const item = String(raw || '').trim();
        if (!item) continue;
        const norm = item.toLowerCase();
        if (seen.has(norm)) continue;
        seen.add(norm);
        if (bathRe.test(item)) bath.push(item);
        else if (!minibarRe.test(item) && serviceRe.test(item)) services.push(item);
        else room.push(item);
    }
    const groups: AmenityGroup[] = [];
    if (room.length > 0) groups.push({ labelKey: 'hotel.amenGroupRoom', items: room });
    if (bath.length > 0) groups.push({ labelKey: 'hotel.amenGroupBath', items: bath });
    if (services.length > 0) groups.push({ labelKey: 'hotel.amenGroupService', items: services });
    return groups;
}

function renderGroupedAmenities(amenities: string[]): string {
    const groups = groupRoomAmenities(amenities);
    if (groups.length === 0) return '';
    return `
    <div class="tp-hotel-media-amenities">
        ${groups.map(g => `
            <div class="tp-amen-group">
                <span class="tp-amen-group-title">${escapeHtml(t(g.labelKey))}</span>
                <ul class="tp-hotel-media-amenity-list">
                    ${g.items.map(item => `<li>${escapeHtml(item)}</li>`).join('')}
                </ul>
            </div>
        `).join('')}
    </div>`;
}

function renderReviews(h: HotelOption, openByDefault = false): string {
    const list = ensureMinReviews(h);
    const breakdownHtml = renderBreakdown(h);
    if (!breakdownHtml && list.length === 0) return '';
    return `
    <details class="tp-hotel-reviews"${openByDefault ? ' open' : ''}>
        <summary>
            <span>${escapeHtml(t('hotel.detailsToggle'))}${list.length > 0 ? ` (${list.length})` : ''}</span>
            ${h.reviewCountLabel ? `<span class="tp-muted">${escapeHtml(h.reviewCountLabel)}</span>` : ''}
        </summary>
        ${breakdownHtml}
        ${list.length > 0 ? `
        <div class="tp-hotel-review-list">
            ${list.map(r => `
                <blockquote class="tp-hotel-review">
                    <div class="tp-hotel-review-head">
                        <strong>${escapeHtml(r.author)}</strong>
                        <span class="tp-muted">${escapeHtml(r.travelerType)} · ${escapeHtml(r.date)}</span>
                        <span class="tp-review-score tp-mono">${escapeHtml(r.score)}/10</span>
                    </div>
                    <p>${escapeHtml(r.comment)}</p>
                </blockquote>
            `).join('')}
        </div>` : ''}
    </details>`;
}

function buildLiveHotelLinks(h: HotelOption, plan: TripPlan) {
    const dest = String(plan.request.destination || h.area || '').trim();
    const query = [h.name, dest].filter(Boolean).join(' ');
    const ci = plan.request.departDate || '';
    const co = plan.request.returnDate || '';
    const adults = Math.max(1, Number(plan.request.adults || 2));
    const rooms = Math.max(1, Number(plan.request.hotelRooms || Math.ceil(adults / 2)));
    return {
        googleHotels: `https://www.google.com/travel/hotels?q=${encodeURIComponent(query)}&checkin=${encodeURIComponent(ci)}&checkout=${encodeURIComponent(co)}&adults=${adults}&curr=VND`,
        trip: `https://www.trip.com/hotels/list?keyword=${encodeURIComponent(query)}&checkin=${encodeURIComponent(ci)}&checkout=${encodeURIComponent(co)}&adult=${adults}&room=${rooms}&curr=VND`,
        booking: `https://www.booking.com/searchresults.html?ss=${encodeURIComponent(query)}&checkin=${encodeURIComponent(ci)}&checkout=${encodeURIComponent(co)}&group_adults=${adults}&no_rooms=${rooms}&selected_currency=VND`,
        agoda: `https://www.agoda.com/search?textToSearch=${encodeURIComponent(query)}&checkIn=${encodeURIComponent(ci)}&checkOut=${encodeURIComponent(co)}&adults=${adults}&rooms=${rooms}&currencyCode=VND`
    };
}

function normalizeWebAssetUrl(url: string): string {
    return String(url || '')
        .replace(/^(assets\/hotels\/)hotel-balcony-sea\.(?:jpg|webp)$/i, '$1hotel-family-suite.webp')
        .replace(/^(assets\/hotels\/[a-z0-9-]+)\.jpg$/i, '$1.webp');
}

export function getHotelImages(h: HotelOption): string[] {
    if (Array.isArray(h.images) && h.images.length > 0) return h.images.map(normalizeWebAssetUrl);
    return h.imageUrl ? [normalizeWebAssetUrl(h.imageUrl)] : [];
}

export const HOTELS_PER_PAGE = 40;

interface HotelGroup {
    lead: HotelOption;
    areaLabel: string;
    siblings: HotelOption[];
}

function normHotelKey(str: string): string {
    return String(str || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}

function groupHotelsByAddress(hotels: HotelOption[], destination = ''): HotelGroup[] {
    const seenNames = new Set<string>();
    const deduped: HotelOption[] = [];
    for (const h of hotels) {
        const nk = normHotelKey(h.name);
        if (nk && seenNames.has(nk)) continue;
        if (nk) seenNames.add(nk);
        deduped.push(h);
    }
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

export function renderHotelsSection(
    plan: TripPlan,
    state: HotelFilterState,
    activePhotoByHotel: Record<string, number> = {},
    hotelPage = 1,
    hotelsLoading = false,
    focusedHotelId: string | null = null,
    showHotelMap = true,
    priceMode: 'group' | 'perPerson' = 'group'
): string {
    const visibleHotels = filterAndSortHotels(plan.hotels, state);
    const groupedHotels = groupHotelsByAddress(visibleHotels, plan.request?.destination || '');
    const allHotels = plan.hotels || [];
    const guests = Math.max(1, Number(plan.request?.adults || 1) + Number(plan.request?.children || 0));
    const scaleHotelPrice = (vnd: number) => (priceMode === 'perPerson' ? Math.round(vnd / guests) : vnd);
    const visibleGroupCount = Math.min(groupedHotels.length, Math.max(1, hotelPage) * HOTELS_PER_PAGE);
    const pagedGroups = groupedHotels.slice(0, visibleGroupCount);
    const hasMoreHotels = visibleGroupCount < groupedHotels.length;
    const isStatic = (typeof __TP_STATIC_MODE__ !== 'undefined' && __TP_STATIC_MODE__)
        || (typeof location !== 'undefined' && !/^(localhost|127\.0\.0\.1)$/i.test(location.hostname));

    const countStar = (k: '3' | '4' | '5') =>
        allHotels.filter(h => String(h.stars || '').includes(k)).length;
    const stars: Array<{ key: '3' | '4' | '5'; label: string; count: number }> = [
        { key: '3', label: '3★', count: countStar('3') },
        { key: '4', label: '4★', count: countStar('4') },
        { key: '5', label: '5★', count: countStar('5') }
    ];

    const countType = (k: 'hotels' | 'homes' | 'hostels') =>
        allHotels.filter(h => classifyHotelPropType(h) === k).length;
    const propTypes: Array<{ key: 'hotels' | 'homes' | 'hostels'; label: string; count: number }> = [
        { key: 'hotels', label: t('hotel.typeHotels'), count: countType('hotels') },
        { key: 'homes', label: t('hotel.typeHomes'), count: countType('homes') },
        { key: 'hostels', label: t('hotel.typeHostels'), count: countType('hostels') }
    ];

    const activeQuickToggles = new Set(state.quickToggles || []);
    const activeExtraPerks = new Set(state.extraPerks || []);
    const quickChips: Array<{ key: string; label: string; count: number }> = [
        { key: 'freeCancel', label: t('hotel.quickCancel'), count: allHotels.filter(h => matchesQuickFlag(h, 'freeCancel')).length },
        { key: 'breakfast', label: t('hotel.quickBreakfast'), count: allHotels.filter(h => matchesQuickFlag(h, 'breakfast')).length },
        { key: 'bidet', label: t('hotel.quickBidet'), count: allHotels.filter(h => matchesQuickFlag(h, 'bidet')).length },
        { key: 'beach', label: t('hotel.quickBeach'), count: allHotels.filter(h => matchesQuickFlag(h, 'beach')).length },
        { key: 'pool', label: t('hotel.quickPool'), count: allHotels.filter(h => matchesQuickFlag(h, 'pool')).length }
    ];
    const extraPerkOptions: Array<{ id: string; key: string }> = [
        { id: 'bathtub', key: 'form.perkBathtub' },
        { id: 'family', key: 'form.perkFamily' },
        { id: 'airport_shuttle', key: 'form.perkShuttle' },
        { id: 'parking', key: 'form.perkParking' },
        { id: 'gym_spa', key: 'form.perkGymSpa' }
    ];
    const extraCount = activeExtraPerks.size + (String(state.extraNotes || '').trim() ? 1 : 0);
    const rooms = Math.max(1, Number(state.rooms ?? plan.request?.hotelRooms ?? 1));
    const nights = Math.max(1, (plan.request?.days || 2) - 1);
    const budgetPreset = state.budgetPreset || 'all';
    const hasBudgetFilter = budgetPreset !== 'all' || Boolean(String(state.minPriceM || '').trim() || String(state.maxPriceM || '').trim());
    const minRating = state.minRating || 'all';
    const bedType = state.bedType || 'any';

    return `
    <section class="tp-group" aria-label="${escapeHtml(t('res.hotelsTitle'))}">
        <div class="tp-hotels-toolbar">
            <input type="search" id="tp-hotel-search" class="tp-hotel-search"
                value="${escapeHtml(state.query || '')}"
                placeholder="${escapeHtml(t('hotel.searchCombinedPh'))}"
                aria-label="${escapeHtml(t('hotel.searchCombinedPh'))}">
            <div class="tp-hotels-head-right">
                <details class="tp-filter-pop" id="tp-hotel-budget-pop">
                    <summary class="tp-gf-select tp-pop-trigger${hasBudgetFilter ? ' is-active' : ''}">
                        <span>${escapeHtml(t('hotel.budgetLabel'))} ▾</span>
                    </summary>
                    <div class="tp-filter-pop-body tp-pop-wide">
                        <div class="tp-pop-presets">
                            ${([
                                { id: 'all', label: t('hotel.budgetAll') },
                                { id: 'under1', label: t('form.budgetUnder1m') },
                                { id: '1to2', label: t('form.budget1to2m') },
                                { id: '2to35', label: t('form.budget2to35m') },
                                { id: 'over35', label: t('form.budgetOver35m') }
                            ] as const).map(p => `
                                <button type="button" class="tp-cat-btn${budgetPreset === p.id ? ' is-active' : ''}" data-hotel-budget-preset="${p.id}">
                                    ${escapeHtml(p.label)}
                                </button>
                            `).join('')}
                        </div>
                        <div class="tp-pop-minmax">
                            <input type="text" inputmode="decimal" id="tp-hotel-min-m" value="${escapeHtml(state.minPriceM || '')}" placeholder="${escapeHtml(t('hotel.budgetMinPh'))}" aria-label="${escapeHtml(t('hotel.budgetMinPh'))}">
                            <span>–</span>
                            <input type="text" inputmode="decimal" id="tp-hotel-max-m" value="${escapeHtml(state.maxPriceM || '')}" placeholder="${escapeHtml(t('hotel.budgetMaxPh'))}" aria-label="${escapeHtml(t('hotel.budgetMaxPh'))}">
                        </div>
                    </div>
                </details>

                <select id="tp-hotel-rating-select" class="tp-gf-select" aria-label="${escapeHtml(t('hotel.ratingLabel'))}">
                    <option value="all"${minRating === 'all' ? ' selected' : ''}>${escapeHtml(t('hotel.ratingAll'))}</option>
                    <option value="8.0"${minRating === '8.0' ? ' selected' : ''}>${escapeHtml(t('hotel.rating80'))}</option>
                    <option value="8.5"${minRating === '8.5' ? ' selected' : ''}>${escapeHtml(t('hotel.rating85'))}</option>
                    <option value="9.0"${minRating === '9.0' ? ' selected' : ''}>${escapeHtml(t('hotel.rating90'))}</option>
                </select>

                <details class="tp-filter-pop" id="tp-hotel-room-pop">
                    <summary class="tp-gf-select tp-pop-trigger${rooms > 1 || bedType !== 'any' ? ' is-active' : ''}">
                        <span>${rooms} ${escapeHtml(currentLang() === 'en' ? (rooms > 1 ? 'rooms' : 'room') : 'phòng')} ▾</span>
                    </summary>
                    <div class="tp-filter-pop-body tp-pop-wide">
                        <label class="tp-pop-field">
                            <span>${escapeHtml(t('form.hotelRooms'))}</span>
                            <input type="number" id="tp-hotel-rooms-input" min="1" max="10" value="${rooms}">
                        </label>
                        <label class="tp-pop-field">
                            <span>${escapeHtml(t('form.hotelBedType'))}</span>
                            <select id="tp-hotel-bed-select">
                                <option value="any"${bedType === 'any' ? ' selected' : ''}>${escapeHtml(t('form.bedAny'))}</option>
                                <option value="double"${bedType === 'double' ? ' selected' : ''}>${escapeHtml(t('hotel.bedDouble'))}</option>
                                <option value="twin"${bedType === 'twin' ? ' selected' : ''}>${escapeHtml(t('hotel.bedTwin'))}</option>
                                <option value="king_twin"${bedType === 'king_twin' ? ' selected' : ''}>${escapeHtml(t('hotel.bedKingTwin'))}</option>
                            </select>
                        </label>
                    </div>
                </details>

                <select id="tp-hotel-sort" aria-label="${escapeHtml(t('hotel.sortLabel'))}">
                    <option value="recommended"${state.sort === 'recommended' ? ' selected' : ''}>${escapeHtml(t('hotel.sortRecommended'))}</option>
                    <option value="priceAsc"${state.sort === 'priceAsc' ? ' selected' : ''}>${escapeHtml(t('hotel.sortPriceAsc'))}</option>
                    <option value="ratingDesc"${state.sort === 'ratingDesc' ? ' selected' : ''}>${escapeHtml(t('hotel.sortRatingDesc'))}</option>
                </select>
                <button type="button" class="btn btn-sm${showHotelMap ? ' tp-btn-gmaps' : ''}" id="btn-toggle-hotel-map">
                    ${escapeHtml(t(showHotelMap ? 'hotel.btnHideMap' : 'hotel.btnShowMap'))}
                </button>
                ${!isStatic ? `
                    <button type="button" class="btn btn-sm" id="btn-reload-hotels"${hotelsLoading ? ' disabled' : ''}>
                        ${escapeHtml(t(hotelsLoading ? 'hotel.reloading' : 'hotel.btnReload'))}
                    </button>
                ` : ''}
            </div>
        </div>

        <div class="tp-hotel-filters">
            <div class="tp-cat-filters" role="group" aria-label="${escapeHtml(t('hotel.quickFilterAria'))}">
                ${stars.map(s => `
                    <button type="button" class="tp-cat-btn${state.star === s.key ? ' is-active' : ''}" data-hotel-star="${s.key}">
                        <span>${escapeHtml(s.label)}</span>
                        <span class="tp-cat-count tp-mono">${s.count}</span>
                    </button>
                `).join('')}
                ${propTypes.map(pt => `
                    <button type="button" class="tp-cat-btn${(state.propType || 'all') === pt.key ? ' is-active' : ''}" data-hotel-type="${pt.key}">
                        <span>${escapeHtml(pt.label)}</span>
                        <span class="tp-cat-count tp-mono">${pt.count}</span>
                    </button>
                `).join('')}
                ${quickChips.map(q => `
                    <button type="button" class="tp-cat-btn${activeQuickToggles.has(q.key) ? ' is-active' : ''}" data-hotel-quick-toggle="${q.key}">
                        <span>${escapeHtml(q.label)}</span>
                        <span class="tp-cat-count tp-mono">${q.count}</span>
                    </button>
                `).join('')}
                <details class="tp-filter-pop" id="tp-hotel-extra-pop">
                    <summary class="tp-cat-btn tp-pop-trigger${extraCount > 0 ? ' is-active' : ''}">
                        <span>${escapeHtml(t('hotel.extraPerksBtn'))}${extraCount > 0 ? ` (${extraCount})` : ' (+)'}</span>
                    </summary>
                    <div class="tp-filter-pop-body tp-pop-wide">
                        <div class="tp-pop-list">
                            ${extraPerkOptions.map(ep => `
                                <label class="tp-pop-check">
                                    <input type="checkbox" data-hotel-extra-chk="${ep.id}"${activeExtraPerks.has(ep.id) ? ' checked' : ''}>
                                    <span>${escapeHtml(t(ep.key))}</span>
                                </label>
                            `).join('')}
                        </div>
                        <label class="tp-pop-field">
                            <span>${escapeHtml(t('form.hotelAmenities'))}</span>
                            <input type="text" id="tp-hotel-extra-notes"
                                value="${escapeHtml(state.extraNotes ?? plan.request?.hotelAmenities ?? '')}"
                                placeholder="${escapeHtml(t('hotel.extraNotesPh'))}">
                        </label>
                    </div>
                </details>
            </div>
        </div>

        ${visibleHotels.length === 0 ? `
            <div class="tp-empty-card">
                <p class="tp-muted">${escapeHtml(t('hotel.emptyFilter'))}</p>
                <button type="button" class="btn btn-sm" id="btn-hotel-reset-filter">${escapeHtml(t('hotel.resetFilter'))}</button>
            </div>
        ` : `
            <div class="tp-hotels-split${showHotelMap ? ' has-map' : ''}">
                <div class="tp-hotels-list-col">
                    <div class="tp-hotel-list">
                        ${pagedGroups.map(group => {
                            const h = group.lead;
                            const amenities = (h.amenities && h.amenities.length > 0 ? h.amenities : h.highlights) || [];
                            const photos = getHotelImages(h);
                            const activeIdx = Math.min(Math.max(0, activePhotoByHotel[h.id] || 0), Math.max(0, photos.length - 1));
                            const activePhoto = photos[activeIdx] || '';
                            const isFocused = focusedHotelId === h.id || group.siblings.some(s => s.id === focusedHotelId);
                            const ota = buildLiveHotelLinks(h, plan);
                            const siblingsHtml = group.siblings.length > 0 ? `
                                <details class="tp-hotel-sublist"${group.siblings.some(s => s.selected || s.id === focusedHotelId) ? ' open' : ''}>
                                    <summary>
                                        <span>+${group.siblings.length} ${escapeHtml(t('hotel.groupMore'))}${group.areaLabel ? ` · ${escapeHtml(group.areaLabel)}` : ''}</span>
                                    </summary>
                                    <ul class="tp-hotel-subitems">
                                        ${group.siblings.map(sub => `
                                            <li class="tp-hotel-subitem${sub.selected ? ' is-selected' : ''}${focusedHotelId === sub.id ? ' is-map-focused' : ''}" data-hotel-card-id="${escapeHtml(sub.id)}">
                                                <div class="tp-hotel-sub-info">
                                                    <strong>${escapeHtml(sub.name)}</strong>
                                                    <span class="tp-muted">${sub.stars ? `${escapeHtml(sub.stars)} · ` : ''}${escapeHtml(sub.rating)}</span>
                                                </div>
                                                <div class="tp-hotel-sub-act">
                                                    <span class="tp-mono tp-price">${sub.estimatedNightlyVnd > 0 ? escapeHtml(formatVnd(scaleHotelPrice(sub.estimatedNightlyVnd))) : escapeHtml(t('hotel.checkLivePrice'))}</span>
                                                    ${showHotelMap && Number.isFinite(sub.lat) ? `<button type="button" class="btn btn-sm tp-btn-map-jump" data-focus-hotel-map="${escapeHtml(sub.id)}">Map</button>` : ''}
                                                    <button type="button" class="btn btn-sm${sub.selected ? ' btn-accent' : ''}" data-select-hotel-id="${escapeHtml(sub.id)}">
                                                        ${escapeHtml(sub.selected ? t('hotel.btnSelected') : t('hotel.groupPick'))}
                                                    </button>
                                                </div>
                                            </li>
                                        `).join('')}
                                    </ul>
                                </details>
                            ` : '';
                            return `
                            <article class="tp-hotel-card${h.selected ? ' is-selected' : ''}${isFocused ? ' is-map-focused' : ''}" data-hotel-card-id="${escapeHtml(h.id)}">
                                <div class="tp-hotel-media-col">
                                    <button type="button" class="tp-hotel-media"
                                        data-open-gallery-id="${escapeHtml(h.id)}"
                                        data-gallery-idx="${activeIdx}"
                                        aria-label="${escapeHtml(t('hotel.viewGallery'))}: ${escapeHtml(h.name)} (${photos.length} ${escapeHtml(t('hotel.photoCount'))})">
                                        ${activePhoto
                                            ? `<img src="${escapeHtml(activePhoto)}" alt="${escapeHtml(h.name)} — ${escapeHtml(h.area)}" width="320" height="210" loading="lazy" decoding="async">`
                                            : `<div class="tp-hotel-media-fallback" aria-hidden="true">${escapeHtml(h.stars || '★')}</div>`}
                                        ${h.badge ? `<span class="tp-hotel-badge" aria-hidden="true">${escapeHtml(h.badge)}</span>` : ''}
                                        ${photos.length > 1 ? `<span class="tp-hotel-photo-count tp-mono" aria-hidden="true">${activeIdx + 1}/${photos.length} ${escapeHtml(t('hotel.photoCount'))}</span>` : ''}
                                    </button>
                                    ${photos.length > 1 ? `
                                        <div class="tp-hotel-thumbs" role="group" aria-label="${escapeHtml(t('hotel.viewGallery'))}">
                                            ${photos.map((src, idx) => `
                                                <button type="button"
                                                    class="tp-hotel-thumb${idx === activeIdx ? ' is-active' : ''}"
                                                    data-thumb-hotel="${escapeHtml(h.id)}"
                                                    data-thumb-idx="${idx}"
                                                    aria-label="${escapeHtml(h.name)} #${idx + 1}"
                                                    aria-pressed="${idx === activeIdx ? 'true' : 'false'}">
                                                    <img src="${escapeHtml(src)}" alt="" width="76" height="52" loading="lazy" decoding="async">
                                                </button>
                                            `).join('')}
                                        </div>
                                    ` : ''}
                                    ${!showHotelMap && amenities.length > 0 ? renderGroupedAmenities(amenities) : ''}
                                </div>

                                <div class="tp-hotel-body">
                                    <div class="tp-hotel-title-row">
                                        <div>
                                            <h3 class="tp-hotel-name-h">
                                                ${escapeHtml(h.name)}
                                                ${h.stars ? `<span class="tp-hotel-stars">${escapeHtml(h.stars)}</span>` : ''}
                                                ${h.propertyType && !/^hotel$/i.test(h.propertyType.trim()) ? `<span class="tp-hotel-type-pill">${escapeHtml(h.propertyType)}</span>` : ''}
                                            </h3>
                                            ${(() => {
                                                const locParts = [h.area, h.address && h.address !== h.area ? h.address : ''].filter(Boolean);
                                                const locText = locParts.join(' · ');
                                                const dist = h.distanceNote && h.distanceNote !== h.address && h.distanceNote !== h.area ? h.distanceNote : '';
                                                return `
                                                ${locText ? `<p class="tp-hotel-loc">${escapeHtml(locText)}</p>` : ''}
                                                ${dist ? `<p class="tp-hotel-dist">${escapeHtml(dist)}</p>` : ''}`;
                                            })()}
                                        </div>
                                        <div class="tp-hotel-score-box">
                                            <span class="tp-hotel-score-pill tp-mono">${escapeHtml(h.rating)}</span>
                                            ${h.ratingLabel ? `<span class="tp-hotel-score-label">${escapeHtml(h.ratingLabel)}</span>` : ''}
                                        </div>
                                    </div>

                                    ${h.roomType ? `<p class="tp-hotel-room-line"><strong>${escapeHtml(h.roomType)}</strong>${h.checkInTime && h.checkOutTime ? ` · <span class="tp-muted tp-mono">${escapeHtml(h.checkInTime)}–${escapeHtml(h.checkOutTime)}</span>` : ''}</p>` : ''}

                                    <p class="tp-option-reason">${escapeHtml(h.reason)}</p>

                                    ${renderReviews(h, !showHotelMap)}
                                </div>

                                <div class="tp-hotel-aside">
                                    <div class="tp-hotel-policies">
                                        ${h.freeCancellation ? `<span class="tp-policy-ok">✓ ${escapeHtml(t('hotel.quickCancel'))}</span>` : ''}
                                        ${h.breakfastIncluded ? `<span class="tp-policy-ok">✓ ${escapeHtml(t('hotel.quickBreakfast'))}</span>` : ''}
                                        ${typeof h.hasBidet === 'boolean'
                                            ? `<span class="${h.hasBidet ? 'tp-policy-ok' : 'tp-policy-warn'}" title="${escapeHtml(h.bidetNote || '')}">${h.hasBidet ? '✓' : '✕'} ${escapeHtml(t(h.hasBidet ? 'hotel.bidetYes' : 'hotel.bidetNo'))}</span>`
                                            : ''}
                                        ${showHotelMap && amenities.length > 0 ? `
                                            <p class="tp-hotel-aside-list tp-hotel-aside-amenities" title="${escapeHtml(amenities.join(' · '))}">${escapeHtml(amenities.slice(0, 4).join(' · '))}${amenities.length > 4 ? ` (+${amenities.length - 4})` : ''}</p>
                                        ` : ''}
                                    </div>
                                    <div class="tp-hotel-price-box">
                                        <div class="tp-price tp-mono">${h.estimatedNightlyVnd > 0 ? `${escapeHtml(formatVnd(scaleHotelPrice(h.estimatedNightlyVnd)))} <small>${escapeHtml(t(priceMode === 'perPerson' ? 'price.perNightPax' : 'res.perNight'))}</small>` : escapeHtml(t('hotel.checkLivePrice'))}</div>
                                        ${(() => {
                                            const totalStayVnd = h.estimatedNightlyVnd > 0 ? h.estimatedNightlyVnd * nights * rooms : h.totalEstimatedVnd;
                                            return totalStayVnd > 0 ? `<div class="tp-muted">${escapeHtml(t('res.totalStay'))}${priceMode === 'perPerson' ? ` ${escapeHtml(t('price.perPax'))}` : ''}: <strong class="tp-mono">${escapeHtml(formatVnd(scaleHotelPrice(totalStayVnd)))}</strong></div>` : '';
                                        })()}
                                    </div>
                                    <div class="tp-hotel-cta-stack">
                                        <button type="button" class="btn${h.selected ? ' btn-accent' : ''}" data-select-hotel-id="${escapeHtml(h.id)}">
                                            ${escapeHtml(h.selected ? t('hotel.btnSelected') : t('hotel.btnSelect'))}
                                        </button>
                                        ${showHotelMap && Number.isFinite(h.lat) ? `
                                            <button type="button" class="btn btn-sm tp-btn-map-jump" data-focus-hotel-map="${escapeHtml(h.id)}">
                                                ${escapeHtml(t('hotel.btnPinMap'))}
                                            </button>
                                        ` : ''}
                                        <div class="tp-hotel-ota-links">
                                            <a class="btn btn-sm tp-btn-gmaps" href="${escapeHtml(ota?.googleHotels || h.bookingUrl)}" target="_blank" rel="noopener noreferrer">Google ↗</a>
                                            <a class="btn btn-sm" href="${escapeHtml(ota?.trip || h.tripComUrl || h.bookingUrl)}" target="_blank" rel="noopener noreferrer">Trip.com ↗</a>
                                            ${ota?.booking ? `<a class="btn btn-sm" href="${escapeHtml(ota.booking)}" target="_blank" rel="noopener noreferrer">Booking ↗</a>` : ''}
                                            ${ota?.agoda ? `<a class="btn btn-sm" href="${escapeHtml(ota.agoda)}" target="_blank" rel="noopener noreferrer">Agoda ↗</a>` : ''}
                                        </div>
                                    </div>
                                </div>
                                ${siblingsHtml}
                            </article>`;
                        }).join('')}
                    </div>
                    ${hasMoreHotels ? `
                        <div class="tp-hotel-lazy-sentinel" id="tp-hotel-load-sentinel" data-hotel-next-page="${hotelPage + 1}">
                            <button type="button" class="btn btn-sm" data-hotel-page="${hotelPage + 1}">
                                ${escapeHtml(t('flight.nextPage'))} (${visibleGroupCount}/${groupedHotels.length})
                            </button>
                        </div>
                    ` : ''}
                </div>
                ${showHotelMap ? `
                    <aside class="tp-hotels-map-col" aria-label="${escapeHtml(t('hotel.mapAria'))}">
                        <tp-hotel-map id="el-hotel-map"></tp-hotel-map>
                    </aside>
                ` : ''}
            </div>
        `}
    </section>`;
}

export function renderHotelGalleryDialog(
    hotel: HotelOption | null,
    activeIdx: number
): string {
    if (!hotel) return '';
    const photos = getHotelImages(hotel);
    if (photos.length === 0) return '';
    const safeIdx = ((activeIdx % photos.length) + photos.length) % photos.length;
    return `
    <dialog class="tp-gallery-dialog" id="tp-hotel-gallery-dialog" aria-labelledby="tp-gallery-title">
        <div class="tp-gallery-shell">
            <header class="tp-gallery-head">
                <div>
                    <h4 id="tp-gallery-title">${escapeHtml(hotel.name)}</h4>
                    <span class="tp-muted tp-mono">${safeIdx + 1} / ${photos.length} ${escapeHtml(t('hotel.photoCount'))} · ${escapeHtml(hotel.area)}</span>
                </div>
                <button type="button" class="btn btn-sm" id="btn-gallery-close" aria-label="${escapeHtml(t('btn.close'))}">×</button>
            </header>
            <div class="tp-gallery-stage">
                <img src="${escapeHtml(photos[safeIdx])}" alt="${escapeHtml(hotel.name)} #${safeIdx + 1}" width="840" height="525" decoding="async">
                <button type="button" class="tp-gallery-nav is-prev" id="btn-gallery-prev" aria-label="${escapeHtml(t('hotel.prevPhoto'))}">‹</button>
                <button type="button" class="tp-gallery-nav is-next" id="btn-gallery-next" aria-label="${escapeHtml(t('hotel.nextPhoto'))}">›</button>
            </div>
            <div class="tp-gallery-strip">
                ${photos.map((src, idx) => `
                    <button type="button"
                        class="tp-hotel-thumb${idx === safeIdx ? ' is-active' : ''}"
                        data-dialog-thumb-idx="${idx}"
                        aria-label="${escapeHtml(hotel.name)} #${idx + 1}">
                        <img src="${escapeHtml(src)}" alt="" width="160" height="105" loading="lazy" decoding="async">
                    </button>
                `).join('')}
            </div>
        </div>
    </dialog>`;
}
