import {
    CLOSE_ICON_SVG,
    extractQuickAreaPills,
    formatVnd,
    matchesSelectedAreaKey,
    renderFilterChipGroup,
    renderFilterSummaryBar,
    renderMobileMapChip,
    renderSplitMapOverlayChrome,
    renderTripPlaceCard
} from '../../../../common';
import { currentLang, escapeHtml, matchesBilingualQuery, t } from '../../../../core';
import type { FoodSubCategory, PlaySubCategory, TripPlace, TripPlan } from '../../../../core';
import { getCachedBilingualCatalog } from '../../../../services/bilingual-catalog.service';
import type { PriceDisplayMode } from '../../../transport';
import { enrichPlaceMeta } from '../../domain/place-media.helper';
import { getPlaceDays } from '../../domain/route-optimizer';
import { checkOpeningStatus, getDestinationTimeZone } from '../../domain/timezone-hours.helper';
import type { PlaceHoursFilter } from './itinerary-map-tab.renderer';
import { renderSurfaceListSidebar } from './surface-sidebar.renderer';

export type FoodSubFilter = 'all' | FoodSubCategory;
export type PlaySubFilter = 'all' | PlaySubCategory;
export type CategoryStepKind = 'food' | 'play';

export interface PlaceCategoryPickerOptions {
    subFilter: string;
    focusedPlaceId?: string | null;
    searchQuery?: string;
    hoursFilter?: PlaceHoursFilter;
    isSplitMap?: boolean;
    isSplitCollapsed?: boolean;
    activeArea?: string;
    minRating?: number;
    priceMode?: PriceDisplayMode;
}

const CAFE_RE = /c[aà]\s*ph[eê]|coffee|cafe|espresso|latte|matcha|bakery|patisserie|dessert|gelato|kem|ch[eè]|tr[aà]\s*s[uữ]a|boba|ti[eệ]m\s*b[aá]nh|pastry|tea\s*house/i;
const SPECIALTY_RE = /[đd][aặ]c\s*s[aả]n|specialty|signature|michelin|m[iì]\s*qu[aả]ng|cao\s*l[aầ]u|ph[oở]|b[uú]n\s*b[oò]|b[uú]n\s*ch[aả]|b[aá]nh\s*m[iì]|b[aá]nh\s*x[eè]o|b[aá]nh\s*cu[oố]n|h[aả]i\s*s[aả]n|seafood|truy[eề]n\s*th[oố]ng|local\s*dish|gia\s*truy[eề]n|street\s*food/i;
const CULTURE_RE = /b[aả]o\s*t[aà]ng|museum|ch[uù]a|pagoda|temple|[đd][eề]n|nh[aà]\s*th[oờ]|cathedral|church|l[aă]ng|di\s*t[ií]ch|c[oố]\s*[đd][oô]|ph[oố]\s*c[oổ]|old\s*town|gallery|v[aă]n\s*h[oó]a|culture|cultural|heritage|check-?in|ngh[eệ]\s*thu[aậ]t|historic/i;
const ENTERTAINMENT_RE = /c[oô]ng\s*vi[eê]n|park|vui\s*ch[oơ]i|theme|gi[aả]i\s*tr[ií]|show|c[aá]p\s*treo|cable\s*car|water\s*park|beach|b[aã]i\s*bi[eể]n|bar|club|nightlife|cruise|du\s*thuy[eề]n|shopping|ch[oợ]\s*[đd][eê]m|night\s*market|spa|wellness|kayak|tour|experience|tr[aả]i\s*nghi[eệ]m/i;

export function classifyFoodSubCategory(place: TripPlace): FoodSubCategory {
    if (place.subCategory === 'specialty' || place.subCategory === 'restaurant' || place.subCategory === 'cafe') {
        return place.subCategory;
    }
    const bag = [place.name, place.highlight, ...(place.signatureItems || [])].join(' ');
    if (CAFE_RE.test(bag)) return 'cafe';
    if (SPECIALTY_RE.test(bag)) return 'specialty';
    return 'restaurant';
}

export function classifyPlaySubCategory(place: TripPlace): PlaySubCategory {
    if (place.subCategory === 'sightseeing' || place.subCategory === 'entertainment' || place.subCategory === 'culture') {
        return place.subCategory;
    }
    const bag = [place.name, place.highlight, ...(place.signatureItems || [])].join(' ');
    if (CULTURE_RE.test(bag)) return 'culture';
    if (ENTERTAINMENT_RE.test(bag)) return 'entertainment';
    return 'sightseeing';
}

export function renderPlaceCategoryPickerTab(
    plan: TripPlan,
    allPlaces: TripPlace[],
    stepKind: CategoryStepKind,
    opts: PlaceCategoryPickerOptions
): string {
    const lang = currentLang();
    const isFood = stepKind === 'food';
    const prefix = isFood ? 'food' : 'play';
    const nextTab = isFood ? 'play' : 'map';
    const nextCtaKey = isFood ? 'stay.btnNextPlay' : 'stay.btnNextMap';
    const destCity = plan.request.destination;
    const destTz = getDestinationTimeZone(destCity);
    const totalDays = Math.max(1, plan.request.days || 1);
    const guests = Math.max(1, Number(plan.request.adults || 1) + Number(plan.request.children || 0));
    const searchQuery = opts.searchQuery || '';
    const hoursFilter = opts.hoursFilter || 'all';
    const subFilter = opts.subFilter || 'all';
    const focusedPlaceId = opts.focusedPlaceId ?? null;
    const isSplitMap = Boolean(opts.isSplitMap);
    const isSplitCollapsed = Boolean(opts.isSplitCollapsed);
    const activeArea = opts.activeArea || '';
    const minRating = Number(opts.minRating || 0);
    const priceMode = opts.priceMode || 'group';

    const stepPlaces = allPlaces.filter(p => p.category === stepKind);
    const statusById = new Map(stepPlaces.map(p => [p.id, checkOpeningStatus(p.openHours, destTz, undefined, lang)]));
    const subById = new Map(stepPlaces.map(p => [p.id, isFood ? classifyFoodSubCategory(p) : classifyPlaySubCategory(p)]));
    const areaPills = extractQuickAreaPills(stepPlaces, activeArea, lang);

    const openNowCount = stepPlaces.filter(p => {
        const st = statusById.get(p.id)!;
        return st.code === 'open' || st.code === 'closing_soon' || st.code === 'open_24h';
    }).length;
    const lateNightCount = stepPlaces.filter(p => statusById.get(p.id)!.isLateNight).length;
    const countSub = (key: string) => key === 'all' ? stepPlaces.length : stepPlaces.filter(p => subById.get(p.id) === key).length;

    const subChipItems = isFood
        ? [
            { key: 'all', label: t('food.subAll'), count: countSub('all') },
            { key: 'specialty', label: t('food.subSpecialty'), count: countSub('specialty') },
            { key: 'restaurant', label: t('food.subRestaurant'), count: countSub('restaurant') },
            { key: 'cafe', label: t('food.subCafe'), count: countSub('cafe') }
        ]
        : [
            { key: 'all', label: t('play.subAll'), count: countSub('all') },
            { key: 'sightseeing', label: t('play.subSightseeing'), count: countSub('sightseeing') },
            { key: 'entertainment', label: t('play.subEntertainment'), count: countSub('entertainment') },
            { key: 'culture', label: t('play.subCulture'), count: countSub('culture') }
        ];
    const q = searchQuery.trim();
    const bilingualCatalog = q ? getCachedBilingualCatalog() : null;
    const filteredPlaces = stepPlaces.filter(p => {
        if (subFilter !== 'all' && subById.get(p.id) !== subFilter) return false;
        if (!matchesSelectedAreaKey(p.area, activeArea)) return false;
        if (minRating > 0 && Number(p.rating || 0) < minRating) return false;
        if (hoursFilter === 'open_now') {
            const st = statusById.get(p.id)!;
            if (st.code !== 'open' && st.code !== 'closing_soon' && st.code !== 'open_24h') return false;
        } else if (hoursFilter === 'late_night' && !statusById.get(p.id)!.isLateNight) return false;
        if (!q) return true;
        const catalogRec = isFood ? bilingualCatalog?.dining.find(d => d.id === p.id) : bilingualCatalog?.attractions.find(a => a.id === p.id);
        return matchesBilingualQuery(q, [p.name, p.area, p.address, p.highlight, p.signatureItems || [], catalogRec?.name, catalogRec?.area, catalogRec?.address, catalogRec?.description, catalogRec?.tags]);
    });
    const pickedCount = stepPlaces.filter(p => p.selected || getPlaceDays(p, totalDays).length > 0).length;
    const activeParts = [q ? `“${q}”` : '', subFilter !== 'all' ? (subChipItems.find(item => item.key === subFilter)?.label || subFilter) : '', hoursFilter !== 'all' ? t(hoursFilter === 'open_now' ? 'place.filterOpenNow' : 'place.filterLateNight') : ''].filter(Boolean);
    const summaryText = `${activeParts.length > 0 ? activeParts.join(' · ') : t('filter.summaryAll')} (${filteredPlaces.length}/${stepPlaces.length})`;

    const cardsListHtml = `
        <ul class="tp-place-list" id="tp-place-list" data-canonical-id="tp-place-list">
            ${filteredPlaces.length === 0 ? `<li class="tp-place-empty"><p class="tp-muted">${escapeHtml(t(`${prefix}.emptyFilter`))}</p></li>` : filteredPlaces.map(place => {
                const isPicked = place.selected || getPlaceDays(place, totalDays).length > 0;
                const isFocused = focusedPlaceId === place.id;
                const rowCls = ['tp-place-row', isPicked ? 'is-selected' : '', isFocused ? 'is-focused' : ''].filter(Boolean).join(' ');
                const openSt = statusById.get(place.id)!;
                const statusCls = openSt.code === 'open' || openSt.code === 'open_24h' ? 'is-open' : openSt.code === 'closing_soon' ? 'is-closing' : openSt.code === 'closed' ? 'is-closed' : 'is-unknown';
                const subKey = subById.get(place.id)!;
                const subLabelMap: Record<string, string> = { specialty: 'food.subSpecialty', restaurant: 'food.subRestaurant', cafe: 'food.subCafe', sightseeing: 'play.subSightseeing', entertainment: 'play.subEntertainment', culture: 'play.subCulture' };
                const meta = enrichPlaceMeta(place, lang);
                const rawCost = Math.max(0, Number(place.priceVnd || 0));
                const priceDisplay = rawCost > 0 ? formatVnd(priceMode === 'perPerson' ? rawCost : rawCost * guests) : place.priceNote;
                const placeInput = { name: place.name, address: place.address, addressEn: place.addressEn, addressVi: place.addressVi, addressLocal: place.addressLocal, area: place.area, destination: destCity, lat: place.lat, lng: place.lng, googlePlaceId: place.googlePlaceId, bilingual: place.bilingual };
                return `
                <li class="${rowCls}" data-place-row-id="${escapeHtml(place.id)}">
                    ${renderTripPlaceCard({
                        id: place.id, kind: stepKind, category: place.category, place: placeInput, lang,
                        layout: isSplitMap ? 'compact' : 'rich', surface: stepKind, isSelected: isPicked, isFocused,
                        coverUrl: meta.coverUrl, categoryBadgeLabel: t(subLabelMap[subKey]), verifiedSource: place.verifiedSource,
                        openStatusLabel: openSt.code !== 'unknown' ? openSt.label : undefined, openStatusClass: statusCls,
                        ratingText: meta.hasRating ? meta.ratingText : undefined, ratingScale: '5', highlightText: place.highlight, priceNote: priceDisplay,
                        actions: {
                            variant: 'compact',
                            selectAction: { attrName: 'data-place-pick', value: place.id, label: t(isPicked ? `${prefix}.btnPicked` : `${prefix}.btnPick`), isSelected: isPicked, extraClass: 'tp-place-pick-btn' },
                            locateAction: { attrName: 'data-place-focus', value: place.id },
                            extraButtonsHtml: [
                                `<button type="button" class="tp-place-edit-btn" data-place-edit="${escapeHtml(place.id)}" aria-label="${escapeHtml(t('map.editPlaceAria'))}: ${escapeHtml(place.name)}">✎</button>`,
                                `<button type="button" class="tp-place-del-btn tp-close-btn is-compact" data-place-remove="${escapeHtml(place.id)}" aria-label="${escapeHtml(t('map.removeCustomAria'))}: ${escapeHtml(place.name)}" title="${escapeHtml(t('map.removeCustomAria'))}">${CLOSE_ICON_SVG}</button>`
                            ]
                        }
                    })}
                </li>`;
            }).join('')}
        </ul>`;

    const filterHeaderHtml = `
        <div class="tp-atlas-side-head${isSplitMap ? ' tp-split-top-toolbar tp-split-sticky-bar' : ''}">
            ${renderFilterSummaryBar({ tabKey: stepKind, summaryText, activeCount: activeParts.length, expandLabel: t('filter.expandBtn') })}
            <div class="tp-atlas-filter-body">
                <div class="tp-atlas-side-title-row">
                    <h3 id="tp-picker-heading" data-canonical-id="tp-picker-heading" title="${escapeHtml(t(`${prefix}.pickerTitle`))}">${escapeHtml(t(`${prefix}.pickerTitle`))}</h3>
                    <div class="tp-atlas-side-btns">
                        <button type="button" class="btn btn-sm tp-btn-add-place" id="btn-open-add-place" data-canonical-id="btn-open-add-place">${escapeHtml(t(`${prefix}.btnAdd`))}</button>
                    </div>
                </div>
                <div class="tp-place-search-row">
                    <input type="search" id="tp-place-search" data-canonical-id="tp-place-search" class="tp-place-search"
                        value="${escapeHtml(searchQuery)}" placeholder="${escapeHtml(t(`${prefix}.searchPh`))}" aria-label="${escapeHtml(t(`${prefix}.searchPh`))}">
                    <button type="button" class="btn btn-accent btn-sm tp-btn-place-search" data-place-search-submit="1">${escapeHtml(t('filter.searchBtn'))}</button>
                </div>
                <div class="tp-single-chip-row">
                    ${renderFilterChipGroup({
                        items: subChipItems, dataAttr: 'data-step-subcat', activeValue: subFilter,
                        ariaLabel: t('map.catFilterAria'), listClass: 'tp-cat-filters', chipClass: 'tp-cat-btn',
                        trailingHtml: renderMobileMapChip({ surface: stepKind, label: t('map.showOnMap') })
                    })}
                    ${renderFilterChipGroup({
                        items: [
                            { key: 'open_now', label: t('place.filterOpenNow'), count: openNowCount, value: hoursFilter === 'open_now' ? 'all' : 'open_now', isActive: hoursFilter === 'open_now' },
                            { key: 'late_night', label: t('place.filterLateNight'), count: lateNightCount, value: hoursFilter === 'late_night' ? 'all' : 'late_night', isActive: hoursFilter === 'late_night' }
                        ],
                        dataAttr: 'data-place-hours', ariaLabel: t('map.filterGroupHours'),
                        listClass: 'tp-hours-filters', chipClass: 'tp-hours-chip', isPressable: true
                    })}
                </div>
            </div>
        </div>`;

    const mapCanvasHtml = `
        <div class="tp-atlas-canvas tp-split-map-col">
            ${isSplitMap ? renderSplitMapOverlayChrome({
                surface: stepKind, closeLabel: t('map.closeMap'), collapseLabel: t('map.collapseList'),
                expandLabel: t('map.expandList'), isListCollapsed: isSplitCollapsed, areaPills,
                areaAriaLabel: t('map.areaPillsAria'), allAreasLabel: t('map.allAreas')
            }) : ''}
            <map-panel visible="true">
                <tp-trip-map id="el-trip-map" data-canonical-id="el-trip-map"></tp-trip-map>
            </map-panel>
        </div>`;

    const surfaceCls = ['tp-atlas-workspace tp-step-picker-ws tp-split-surface', isSplitMap ? 'is-split-map' : 'is-list-mode', isSplitCollapsed && isSplitMap ? 'is-list-collapsed' : ''].filter(Boolean).join(' ');

    return `
    <div class="${surfaceCls}" data-split-surface="${stepKind}">
        ${isSplitMap ? `
            <div class="tp-atlas-frame tp-split-grid">
                ${filterHeaderHtml}
                <aside class="tp-atlas-sidebar tp-split-list-col" aria-labelledby="tp-picker-heading">${cardsListHtml}</aside>
                ${mapCanvasHtml}
            </div>
        ` : `
            <div class="tp-atlas-frame tp-list-desktop-grid">
                ${renderSurfaceListSidebar({
                    surface: stepKind, destination: destCity, countLabel: `${filteredPlaces.length}/${stepPlaces.length}`,
                    popularItems: [
                        { label: t('place.filterOpenNow'), count: openNowCount, dataAttr: 'data-place-hours', value: hoursFilter === 'open_now' ? 'all' : 'open_now', isActive: hoursFilter === 'open_now' },
                        { label: t('place.filterLateNight'), count: lateNightCount, dataAttr: 'data-place-hours', value: hoursFilter === 'late_night' ? 'all' : 'late_night', isActive: hoursFilter === 'late_night' }
                    ],
                    categoryItems: subChipItems.map(c => ({ label: c.label, count: c.count, dataAttr: 'data-step-subcat', value: c.key, isActive: subFilter === c.key })),
                    ratingItems: [
                        { label: '4.5★+', dataAttr: 'data-place-rating', value: minRating === 4.5 ? '0' : '4.5', isActive: minRating === 4.5 },
                        { label: '4.0★+', dataAttr: 'data-place-rating', value: minRating === 4.0 ? '0' : '4.0', isActive: minRating === 4.0 }
                    ],
                    areaPills
                })}
                <aside class="tp-atlas-sidebar" aria-labelledby="tp-picker-heading">${filterHeaderHtml}${cardsListHtml}</aside>
            </div>
            ${mapCanvasHtml}
        `}
        <div class="tp-step-footer-cta">
            <span class="tp-muted tp-stay-picked"><strong class="tp-mono">${pickedCount}</strong>/${stepPlaces.length} ${escapeHtml(t(`${prefix}.pickedCount`))}</span>
            <button type="button" class="btn btn-accent btn-sm" data-next-tab="${nextTab}">${escapeHtml(t(nextCtaKey))}</button>
        </div>
    </div>`;
}
