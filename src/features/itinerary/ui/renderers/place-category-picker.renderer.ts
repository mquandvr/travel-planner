import {
    CLOSE_ICON_SVG,
    extractQuickAreaPills,
    formatVnd,
    getItemImageState,
    matchesSelectedAreaKey,
    renderSplitMapOverlayChrome,
    renderTripPlaceCard
} from '../../../../common';
import { currentLang, escapeHtml, getActiveUiPlatform, t, type FoodSubCategory, type PlaySubCategory, type TripPlace, type TripPlan, type UiPlatform } from '../../../../core';
import { boundsContains, type GeoBounds } from '../../../hotel';
import type { PriceDisplayMode } from '../../../transport';
import { enrichPlaceMeta } from '../../domain/place-media.helper';
import { getPlaceDays } from '../../domain/route-optimizer';
import { checkOpeningStatus, getDestinationTimeZone } from '../../domain/timezone-hours.helper';
import type { PlaceHoursFilter } from './itinerary-map-tab.renderer';
import { renderPlaceFilterBar } from './place-filter-bar.helper';
import { renderPlaceTabletFilterBar } from './place-tablet-filter-bar.helper';
import {
    buildPlaceSidebarOptions,
    filterAndSortStepPlaces,
    type FoodPriceFilter,
    type PlaceSortKey
} from './place-picker-filters.helper';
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
    activeBounds?: GeoBounds | null;
    minRating?: number;
    foodPriceFilter?: FoodPriceFilter;
    playFreeOnly?: boolean;
    placeSort?: PlaceSortKey;
    priceMode?: PriceDisplayMode;
    platform?: UiPlatform;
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
    const activeBounds = opts.activeBounds ?? null;
    const minRating = Number(opts.minRating || 0);
    const foodPriceFilter = opts.foodPriceFilter || 'all';
    const isPlayFreeOnly = Boolean(opts.playFreeOnly);
    const placeSort = opts.placeSort || 'recommended';
    const priceMode = opts.priceMode || 'group';
    const platform = opts.platform ?? getActiveUiPlatform();
    const isDesktopPlatform = platform === 'desktop';
    const isTabletPlatform = platform === 'tablet';
    const shortPriceUnit = priceMode === 'perPerson'
        ? (lang === 'en' ? '/person' : '/người')
        : (lang === 'en' ? '/group' : '/nhóm');

    const stepPlaces = allPlaces.filter(p => p.category === stepKind);
    const statusById = new Map(stepPlaces.map(p => [p.id, checkOpeningStatus(p.openHours, destTz, undefined, lang)]));
    const subById = new Map(stepPlaces.map(p => [p.id, isFood ? classifyFoodSubCategory(p) : classifyPlaySubCategory(p)]));
    const areaPills = extractQuickAreaPills(stepPlaces, activeArea, lang);
    const scopedStepPlaces = stepPlaces
        .filter(p => matchesSelectedAreaKey(p.area, activeArea))
        .filter(p => (!isSplitMap || activeArea || !activeBounds || boundsContains(activeBounds, p.lat, p.lng)));

    const openNowCount = scopedStepPlaces.filter(p => {
        const st = statusById.get(p.id)!;
        return st.code === 'open' || st.code === 'closing_soon' || st.code === 'open_24h';
    }).length;
    const lateNightCount = scopedStepPlaces.filter(p => statusById.get(p.id)!.isLateNight).length;
    const countSub = (key: string) => key === 'all' ? scopedStepPlaces.length : scopedStepPlaces.filter(p => subById.get(p.id) === key).length;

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
    const filteredPlaces = filterAndSortStepPlaces({
        stepKind, stepPlaces, subById, statusById, subFilter, activeArea,
        activeBounds, isSplitMap, hoursFilter, foodPriceFilter, playFreeOnly: isPlayFreeOnly,
        minRating, searchQuery, placeSort
    });
    const pickedCount = stepPlaces.filter(p => p.selected || getPlaceDays(p, totalDays).length > 0).length;
    const activeParts = [searchQuery.trim() ? `“${searchQuery.trim()}”` : '', subFilter !== 'all' ? (subChipItems.find(item => item.key === subFilter)?.label || subFilter) : '', hoursFilter !== 'all' ? t(hoursFilter === 'open_now' ? 'place.filterOpenNow' : 'place.filterLateNight') : ''].filter(Boolean);
    const summaryText = `${activeParts.length > 0 ? activeParts.join(' · ') : t('filter.summaryAll')} (${filteredPlaces.length}/${scopedStepPlaces.length})`;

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
                const rawPriceNote = String(place.priceNote || '').trim();
                const localizedNote = /^mi[eễ]n\s*ph[ií]$|^free$/i.test(rawPriceNote) ? t('tl.freeLabel') : rawPriceNote;
                const priceDisplay = rawCost > 0 ? formatVnd(priceMode === 'perPerson' ? rawCost : rawCost * guests) : localizedNote;
                const placeInput = { name: place.name, localName: place.localName, address: place.address, addressEn: place.addressEn, addressVi: place.addressVi, addressLocal: place.addressLocal, area: place.area, destination: place.city || destCity, lat: place.lat, lng: place.lng, googlePlaceId: place.googlePlaceId, bilingual: place.bilingual };
                return `
                <li class="${rowCls}" data-place-row-id="${escapeHtml(place.id)}">
                    ${renderTripPlaceCard({
                        id: place.id, kind: stepKind, category: place.category, place: placeInput, lang, platform,
                        layout: isSplitMap ? 'compact' : 'rich', surface: stepKind, isSelected: isPicked, isFocused,
                        coverUrl: meta.coverUrl, images: meta.images, imageState: getItemImageState(`place:${place.id}`), categoryBadgeLabel: t(subLabelMap[subKey]), verifiedSource: place.verifiedSource,
                        openStatusLabel: openSt.code !== 'unknown' ? openSt.label : undefined, openStatusClass: statusCls,
                        ratingText: meta.hasRating ? meta.ratingText : undefined, ratingScale: '5', highlightText: place.highlight,
                        priceNote: priceDisplay, priceUnitLabel: rawCost > 0 ? shortPriceUnit : undefined,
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

    const filterBarHtml = renderPlaceFilterBar({
        tabKey: stepKind,
        surface: stepKind,
        headingTitle: t(`${prefix}.pickerTitle`),
        summaryText,
        activeSummaryCount: activeParts.length,
        filteredCount: filteredPlaces.length,
        totalCount: scopedStepPlaces.length,
        unitLabel: t(isFood ? 'step5.foodsUnit' : 'step5.activitiesUnit'),
        addLabel: t(`${prefix}.btnAdd`),
        searchQuery,
        searchPlaceholder: t(`${prefix}.searchPh`),
        categoryItems: subChipItems,
        categoryDataAttr: 'data-step-subcat',
        activeCategoryValue: subFilter,
        hoursFilter,
        openNowCount,
        lateNightCount,
        isSplitMap,
        sortKey: placeSort,
        platform,
        foodPriceFilter,
        isPlayFreeOnly,
        minRating
    });

    const listFilterBarHtml = isTabletPlatform
        ? renderPlaceTabletFilterBar({
            stepKind, headingTitle: t(`${prefix}.pickerTitle`), filteredCount: filteredPlaces.length,
            totalCount: scopedStepPlaces.length, unitLabel: t(isFood ? 'step5.foodsUnit' : 'step5.activitiesUnit'),
            addLabel: t(`${prefix}.btnAdd`), searchQuery, searchPlaceholder: t(`${prefix}.searchPh`),
            categoryItems: subChipItems, activeCategoryValue: subFilter, hoursFilter, openNowCount, lateNightCount,
            foodPriceFilter, isPlayFreeOnly, minRating, sortKey: placeSort, areaPills
        })
        : filterBarHtml;

    const sidebarHtml = isDesktopPlatform ? renderSurfaceListSidebar(buildPlaceSidebarOptions({
        stepKind, destination: destCity, filteredCount: filteredPlaces.length,
        totalCount: scopedStepPlaces.length, stepPlaces: scopedStepPlaces, subChipItems, subFilter,
        hoursFilter, openNowCount, lateNightCount, foodPriceFilter,
        playFreeOnly: isPlayFreeOnly, minRating, areaPills
    })) : '';

    const mapCanvasHtml = `
        <div class="tp-atlas-canvas tp-split-map-col">
            ${isSplitMap ? renderSplitMapOverlayChrome({
                surface: stepKind, closeLabel: t('map.closeMap'), collapseLabel: t('map.collapseList'),
                expandLabel: t('map.expandList'), isListCollapsed: isSplitCollapsed, hideCloseBtn: isDesktopPlatform, areaPills,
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
                ${filterBarHtml}
                <aside class="tp-atlas-sidebar tp-split-list-col" aria-labelledby="tp-picker-heading"><div class="tp-list-items-wrap">${cardsListHtml}</div><div class="tp-inline-detail-host" hidden></div></aside>
                ${mapCanvasHtml}
            </div>
        ` : `
            ${isDesktopPlatform ? listFilterBarHtml : ''}
            <div class="tp-atlas-frame ${isDesktopPlatform ? 'tp-list-desktop-grid' : 'is-list-single-col'}">
                ${sidebarHtml}
                <div class="tp-places-list-col">
                    ${isDesktopPlatform ? '' : listFilterBarHtml}
                    <aside class="tp-atlas-sidebar" aria-labelledby="tp-picker-heading">${cardsListHtml}</aside>
                </div>
            </div>
            ${mapCanvasHtml}
        `}
        <div class="tp-step-footer-cta">
            <span class="tp-muted tp-stay-picked"><strong class="tp-mono">${pickedCount}</strong>/${stepPlaces.length} ${escapeHtml(t(`${prefix}.pickedCount`))}</span>
            <button type="button" class="btn btn-accent btn-sm" data-next-tab="${nextTab}">${escapeHtml(t(nextCtaKey))}</button>
        </div>
    </div>`;
}
