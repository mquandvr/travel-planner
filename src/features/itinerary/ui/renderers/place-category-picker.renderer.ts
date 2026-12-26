import {
    CLOSE_ICON_SVG,
    formatFullAddress,
    renderActionCluster,
    renderFilterChipGroup,
    renderFilterSummaryBar,
    renderSafeImage,
    renderVerifiedBadge
} from '../../../../common';
import { currentLang, escapeHtml, matchesBilingualQuery, t } from '../../../../core';
import type { FoodSubCategory, PlaySubCategory, TripPlace, TripPlan } from '../../../../core';
import { getCachedBilingualCatalog } from '../../../../services/bilingual-catalog.service';
import { buildCopyAddressText, renderCopyAddressButton } from '../../../map';
import { enrichPlaceMeta, getPlaceCategoryIcon } from '../../domain/place-media.helper';
import { getPlaceDays } from '../../domain/route-optimizer';
import { checkOpeningStatus, getDestinationTimeZone } from '../../domain/timezone-hours.helper';
import type { PlaceHoursFilter } from './itinerary-map-tab.renderer';

export type FoodSubFilter = 'all' | FoodSubCategory;
export type PlaySubFilter = 'all' | PlaySubCategory;
export type CategoryStepKind = 'food' | 'play';

export interface PlaceCategoryPickerOptions {
    subFilter: string;
    focusedPlaceId?: string | null;
    searchQuery?: string;
    hoursFilter?: PlaceHoursFilter;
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
    const searchQuery = opts.searchQuery || '';
    const hoursFilter = opts.hoursFilter || 'all';
    const subFilter = opts.subFilter || 'all';
    const focusedPlaceId = opts.focusedPlaceId ?? null;

    const stepPlaces = allPlaces.filter(p => p.category === stepKind);
    const statusById = new Map(stepPlaces.map(p => [p.id, checkOpeningStatus(p.openHours, destTz, undefined, lang)]));
    const subById = new Map(stepPlaces.map(p => [p.id, isFood ? classifyFoodSubCategory(p) : classifyPlaySubCategory(p)]));

    const openNowCount = stepPlaces.filter(p => {
        const st = statusById.get(p.id);
        return st && (st.code === 'open' || st.code === 'closing_soon' || st.code === 'open_24h');
    }).length;
    const lateNightCount = stepPlaces.filter(p => statusById.get(p.id)?.isLateNight).length;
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
        if (hoursFilter === 'open_now') {
            const st = statusById.get(p.id);
            if (!st || (st.code !== 'open' && st.code !== 'closing_soon' && st.code !== 'open_24h')) return false;
        } else if (hoursFilter === 'late_night') {
            if (!statusById.get(p.id)?.isLateNight) return false;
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

    const pickedCount = stepPlaces.filter(p => p.selected || getPlaceDays(p, totalDays).length > 0).length;
    const activeParts: string[] = [];
    if (q) activeParts.push(`“${q}”`);
    if (subFilter !== 'all') activeParts.push(subChipItems.find(item => item.key === subFilter)?.label || subFilter);
    if (hoursFilter !== 'all') activeParts.push(t(hoursFilter === 'open_now' ? 'place.filterOpenNow' : 'place.filterLateNight'));
    const summaryText = `${activeParts.length > 0 ? activeParts.join(' · ') : t('filter.summaryAll')} (${filteredPlaces.length}/${stepPlaces.length})`;

    return `
    <div class="tp-atlas-workspace tp-step-picker-ws">
        <div class="tp-atlas-frame">
            <aside class="tp-atlas-sidebar" aria-labelledby="tp-picker-heading">
                <div class="tp-atlas-side-head">
                    ${renderFilterSummaryBar({
                        tabKey: stepKind,
                        summaryText,
                        activeCount: activeParts.length,
                        expandLabel: t('filter.expandBtn')
                    })}
                    <div class="tp-atlas-filter-body">
                        <div class="tp-atlas-side-title-row">
                            <h3 id="tp-picker-heading" data-canonical-id="tp-picker-heading" title="${escapeHtml(t(`${prefix}.pickerTitle`))}">${escapeHtml(t(`${prefix}.pickerTitle`))}</h3>
                            <div class="tp-atlas-side-btns">
                                <button type="button" class="btn btn-sm tp-btn-add-place" id="btn-open-add-place" data-canonical-id="btn-open-add-place">${escapeHtml(t(`${prefix}.btnAdd`))}</button>
                            </div>
                        </div>
                        <div class="tp-place-search-row">
                            <input type="search" id="tp-place-search" data-canonical-id="tp-place-search" class="tp-place-search"
                                value="${escapeHtml(searchQuery)}"
                                placeholder="${escapeHtml(t(`${prefix}.searchPh`))}"
                                aria-label="${escapeHtml(t(`${prefix}.searchPh`))}">
                            <button type="button" class="btn btn-accent btn-sm tp-btn-place-search" data-place-search-submit="1">${escapeHtml(t('filter.searchBtn'))}</button>
                        </div>
                        <div class="tp-single-chip-row">
                            ${renderFilterChipGroup({
                                items: subChipItems,
                                dataAttr: 'data-step-subcat',
                                activeValue: subFilter,
                                ariaLabel: t('map.catFilterAria'),
                                listClass: 'tp-cat-filters',
                                chipClass: 'tp-cat-btn'
                            })}
                            ${renderFilterChipGroup({
                                items: [
                                    { key: 'open_now', label: t('place.filterOpenNow'), count: openNowCount, value: hoursFilter === 'open_now' ? 'all' : 'open_now', isActive: hoursFilter === 'open_now' },
                                    { key: 'late_night', label: t('place.filterLateNight'), count: lateNightCount, value: hoursFilter === 'late_night' ? 'all' : 'late_night', isActive: hoursFilter === 'late_night' }
                                ],
                                dataAttr: 'data-place-hours',
                                ariaLabel: t('map.filterGroupHours'),
                                listClass: 'tp-hours-filters',
                                chipClass: 'tp-hours-chip',
                                isPressable: true
                            })}
                        </div>
                    </div>
                </div>

                <ul class="tp-place-list" id="tp-place-list" data-canonical-id="tp-place-list">
                    ${filteredPlaces.length === 0 ? `
                        <li class="tp-place-empty">
                            <p class="tp-muted">${escapeHtml(t(`${prefix}.emptyFilter`))}</p>
                        </li>
                    ` : filteredPlaces.map(place => {
                        const isPicked = place.selected || getPlaceDays(place, totalDays).length > 0;
                        const isFocused = focusedPlaceId === place.id;
                        const rowCls = ['tp-place-row', isPicked ? 'is-selected' : '', isFocused ? 'is-focused' : ''].filter(Boolean).join(' ');
                        const openSt = statusById.get(place.id);
                        const statusCls = openSt?.code === 'open' || openSt?.code === 'open_24h' ? 'is-open'
                            : openSt?.code === 'closing_soon' ? 'is-closing' : openSt?.code === 'closed' ? 'is-closed' : 'is-unknown';
                        const subKey = subById.get(place.id) || '';
                        const subLabelKey = subKey === 'specialty' ? 'food.subSpecialty'
                            : subKey === 'restaurant' ? 'food.subRestaurant'
                                : subKey === 'cafe' ? 'food.subCafe'
                                    : subKey === 'sightseeing' ? 'play.subSightseeing'
                                        : subKey === 'entertainment' ? 'play.subEntertainment'
                                            : 'play.subCulture';
                        const meta = enrichPlaceMeta(place, lang);
                        const displayAddr = formatFullAddress({ address: place.address, area: place.area, name: place.name, destination: destCity });
                        return `
                        <li class="${rowCls}" data-place-row-id="${escapeHtml(place.id)}">
                            <trip-item-card kind="${stepKind}" data-item-id="${escapeHtml(place.id)}" selected="${isPicked ? 'true' : 'false'}" focused="${isFocused ? 'true' : 'false'}">
                            <div class="tp-place-row-content">
                                <button type="button" class="tp-place-row-btn" data-place-focus="${escapeHtml(place.id)}">
                                    <span class="tp-place-row-main">
                                        ${renderSafeImage({
                                            src: meta.coverUrl, alt: place.name, className: 'tp-place-thumb', width: 44, height: 44,
                                            emptyHtml: `<span class="tp-place-thumb tp-place-thumb-empty" aria-hidden="true">${getPlaceCategoryIcon(place.category)}</span>`
                                        })}
                                        <span class="tp-place-row-info">
                                            <span class="tp-place-row-top">
                                                <strong class="tp-place-name">${escapeHtml(place.name)}</strong>
                                                ${renderVerifiedBadge(place.verifiedSource, t('nb.verifiedBadge'))}
                                            </span>
                                            <span class="tp-place-row-sub">
                                                <span class="tp-cat-pill is-${place.category}">${escapeHtml(t(subLabelKey))}</span>
                                                ${openSt && openSt.code !== 'unknown' ? `<span class="tp-open-badge ${statusCls}">${escapeHtml(openSt.label)}</span>` : ''}
                                                ${place.priceNote ? `<span class="tp-mono tp-place-price">${escapeHtml(place.priceNote)}</span>` : ''}
                                            </span>
                                            <span class="tp-place-row-addr" title="${escapeHtml(displayAddr)}">📍 ${escapeHtml(displayAddr)}</span>
                                        </span>
                                    </span>
                                </button>
                                <div class="tp-place-row-controls">
                                    <button type="button" class="btn btn-sm tp-place-pick-btn${isPicked ? ' is-picked' : ''}" data-place-pick="${escapeHtml(place.id)}" aria-pressed="${isPicked ? 'true' : 'false'}">
                                        ${escapeHtml(t(isPicked ? `${prefix}.btnPicked` : `${prefix}.btnPick`))}
                                    </button>
                                    ${renderActionCluster([
                                        renderCopyAddressButton(buildCopyAddressText(place.name, displayAddr)),
                                        `<button type="button" class="tp-place-edit-btn" data-place-edit="${escapeHtml(place.id)}" aria-label="${escapeHtml(t('map.editPlaceAria'))}: ${escapeHtml(place.name)}">✎</button>`,
                                        `<button type="button" class="tp-place-del-btn tp-close-btn is-compact" data-place-remove="${escapeHtml(place.id)}" aria-label="${escapeHtml(t('map.removeCustomAria'))}: ${escapeHtml(place.name)}" title="${escapeHtml(t('map.removeCustomAria'))}">${CLOSE_ICON_SVG}</button>`
                                    ], { className: 'tp-place-row-btns' })}
                                </div>
                            </div>
                            </trip-item-card>
                        </li>`;
                    }).join('')}
                </ul>
            </aside>

            <div class="tp-atlas-canvas">
                <map-panel visible="true">
                    <tp-trip-map id="el-trip-map" data-canonical-id="el-trip-map"></tp-trip-map>
                </map-panel>
            </div>
        </div>

        <div class="tp-step-footer-cta">
            <span class="tp-muted tp-stay-picked"><strong class="tp-mono">${pickedCount}</strong>/${stepPlaces.length} ${escapeHtml(t(`${prefix}.pickedCount`))}</span>
            <button type="button" class="btn btn-accent btn-sm" data-next-tab="${nextTab}">${escapeHtml(t(nextCtaKey))}</button>
        </div>
    </div>`;
}
