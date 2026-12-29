import {
    extractQuickAreaPills,
    formatHotelStars,
    formatVnd,
    getDisplayPlaceName,
    matchesSelectedAreaKey,
    renderCloseButton,
    renderSplitMapOverlayChrome,
    renderTripMediaGallery,
    resolveStayNights
} from '../../../common';
import { currentLang, escapeHtml, getActiveUiPlatform, t, type HotelOption, type TripPlan, type UiPlatform } from '../../../core';
import { buildHotelGalleryPhotos } from '../domain/hotel-gallery.helper';
import { HOTELS_PER_PAGE, dedupeHotelsByName, filterAndSortHotels, groupHotelsByAddress } from './hotel-filters.helper';
import type { HotelFilterState } from './hotel-filters.helper';
import { renderHotelGroupCard } from './hotel-card.renderer';
import { renderHotelDesktopToolbar } from './hotel-desktop-toolbar.renderer';
import { renderHotelListSidebar } from './hotel-sidebar.renderer';
import { renderHotelTabletCompactToolbar } from './hotel-tablet-toolbar.renderer';
import { renderHotelSplitCompactHeader, renderHotelToolbar } from './hotel-toolbar.renderer';

export type {
    HotelStarFilter, HotelPropTypeFilter, HotelQuickFilter, HotelBudgetPreset,
    HotelRatingFilter, HotelBedFilter, HotelSortKey, HotelFilterState
} from './hotel-filters.helper';
export { filterAndSortHotels, HOTELS_PER_PAGE } from './hotel-filters.helper';
export { getHotelImages } from './hotel-card.renderer';

export function renderHotelGalleryDialog(
    hotel: HotelOption | null,
    activeIdx: number
): string {
    if (!hotel) return '';
    const slides = buildHotelGalleryPhotos(hotel);
    if (slides.length === 0) return '';
    const safeIdx = ((activeIdx % slides.length) + slides.length) % slides.length;
    const active = slides[safeIdx];
    const photoPrefix = currentLang() === 'en' ? 'Photo' : 'Ảnh';
    return `
    <dialog class="tp-gallery-dialog" id="tp-hotel-gallery-dialog" aria-labelledby="tp-gallery-title">
        <div class="tp-gallery-shell">
            <header class="tp-gallery-head">
                <div>
                    <h4 id="tp-gallery-title">${escapeHtml(getDisplayPlaceName({ name: hotel.name, bilingual: hotel.bilingual }, currentLang()))}</h4>
                    <span class="tp-muted tp-mono">${safeIdx + 1} / ${slides.length} ${escapeHtml(t('hotel.photoCount'))} · ${escapeHtml(hotel.area)}</span>
                </div>
                ${renderCloseButton({ id: 'btn-gallery-close', ariaLabel: t('btn.close') })}
            </header>
            <figure class="tp-gallery-figure">
                ${renderTripMediaGallery({
                    topic: 'hotel',
                    images: slides.map(s => s.url),
                    alt: `${getDisplayPlaceName({ name: hotel.name, bilingual: hotel.bilingual }, currentLang())} — ${t(active.captionKey)}`,
                    activeIndex: safeIdx,
                    aspect: '16/10',
                    variant: 'dialog',
                    maxThumbs: 5,
                    thumbLabels: slides.map(s => t(s.thumbKey)),
                    noPhotoLabel: t('media.noRealPhoto'),
                    loadingLabel: t('media.loadingPhoto'),
                    topicLabel: t('media.topic.hotel'),
                    prevLabel: t('hotel.prevPhoto'),
                    nextLabel: t('hotel.nextPhoto'),
                    thumbsAriaLabel: t('hotel.viewGallery'),
                    prevButtonId: 'btn-gallery-prev',
                    nextButtonId: 'btn-gallery-next'
                })}
                <figcaption class="tp-gallery-caption">
                    <span class="tp-gallery-cap-badge tp-mono">${photoPrefix} ${safeIdx + 1}</span>
                    <span>${escapeHtml(t(active.captionKey))}</span>
                </figcaption>
            </figure>
        </div>
    </dialog>`;
}

export interface HotelsSectionOptions {
    activePhotoByHotel?: Record<string, number>;
    hotelPage?: number;
    isHotelsLoading?: boolean;
    focusedHotelId?: string | null;
    shouldShowHotelMap?: boolean;
    isSplitCollapsed?: boolean;
    activeArea?: string;
    priceMode?: 'group' | 'perPerson';
    regionHotels?: HotelOption[];
    outOfBoundsSelected?: HotelOption[];
    platform?: UiPlatform;
}

export function renderHotelsSection(
    plan: TripPlan,
    state: HotelFilterState,
    opts: HotelsSectionOptions = {}
): string {
    const lang = currentLang();
    const platform = opts.platform ?? getActiveUiPlatform();
    const isDesktopPlatform = platform === 'desktop';
    const isTabletPlatform = platform === 'tablet';
    const activePhotoByHotel = opts.activePhotoByHotel ?? {};
    const hotelPage = opts.hotelPage ?? 1;
    const isHotelsLoading = opts.isHotelsLoading ?? false;
    const focusedHotelId = opts.focusedHotelId ?? null;
    const shouldShowHotelMap = opts.shouldShowHotelMap ?? true;
    const isSplitCollapsed = Boolean(opts.isSplitCollapsed);
    const activeArea = opts.activeArea ?? '';
    const priceMode = opts.priceMode ?? 'group';
    const regionHotels = opts.regionHotels;
    const outOfBoundsSelected = opts.outOfBoundsSelected ?? [];
    const allHotels = dedupeHotelsByName(regionHotels ?? plan.hotels ?? []);
    const areaPills = extractQuickAreaPills(allHotels, activeArea, lang);
    const areaScopedHotels = activeArea ? allHotels.filter(h => matchesSelectedAreaKey(h.area, activeArea)) : allHotels;
    const visibleHotels = filterAndSortHotels(areaScopedHotels, state);
    const groupedHotels = groupHotelsByAddress(visibleHotels, plan.request?.destination || '');
    const guests = Math.max(1, Number(plan.request?.adults || 1) + Number(plan.request?.children || 0));
    const scaleHotelPrice = (vnd: number) => (priceMode === 'perPerson' ? Math.round(vnd / guests) : vnd);
    const visibleGroupCount = Math.min(groupedHotels.length, Math.max(1, hotelPage) * HOTELS_PER_PAGE);
    const pagedGroups = groupedHotels.slice(0, visibleGroupCount);
    const hasMoreHotels = visibleGroupCount < groupedHotels.length;

    const rooms = Math.max(1, Number(state.rooms ?? plan.request?.hotelRooms ?? 1));
    const nights = resolveStayNights(plan.request);
    const pinnedOobHtml = outOfBoundsSelected.length > 0 ? `
        <aside class="tp-hotel-pinned-oob" role="status">
            <div class="tp-hotel-pinned-oob-head">
                <span>${escapeHtml(t('hotel.selectedOutsideArea'))}</span>
            </div>
            <ul class="tp-hotel-pinned-oob-list">
                ${outOfBoundsSelected.map(ph => {
                    const stayTotal = ph.estimatedNightlyVnd > 0 ? ph.estimatedNightlyVnd * nights * rooms : ph.totalEstimatedVnd;
                    const phStars = formatHotelStars(ph.stars);
                    return `
                    <li class="tp-hotel-pinned-oob-item">
                        <div class="tp-hotel-pinned-oob-info">
                            <strong>${escapeHtml(getDisplayPlaceName({ name: ph.name, bilingual: ph.bilingual }, lang))}${phStars ? ` <span class="tp-hotel-stars">${escapeHtml(phStars)}</span>` : ''}</strong>
                            ${stayTotal > 0 ? `<span class="tp-mono tp-price">${escapeHtml(formatVnd(scaleHotelPrice(stayTotal)))}</span>` : ''}
                        </div>
                        <div class="tp-hotel-pinned-oob-actions">
                            ${shouldShowHotelMap && Number.isFinite(ph.lat) ? `<button type="button" class="btn btn-sm" data-focus-pinned-hotel="${escapeHtml(ph.id)}">${escapeHtml(t('hotel.jumpToSelected'))}</button>` : ''}
                            <button type="button" class="btn btn-sm" data-select-hotel-id="${escapeHtml(ph.id)}">${escapeHtml(t('hotel.deselectShort'))}</button>
                        </div>
                    </li>`;
                }).join('')}
            </ul>
        </aside>` : '';

    const cardCtx = { activePhotoByHotel, focusedHotelId, shouldShowHotelMap, priceMode, nights, rooms, scaleHotelPrice, platform };
    const listInnerHtml = `
        ${pinnedOobHtml}
        ${visibleHotels.length === 0 ? `
            <div class="tp-empty-card">
                <p class="tp-muted">${escapeHtml(t('hotel.emptyFilter'))}</p>
                <button type="button" class="btn btn-sm" id="btn-hotel-reset-filter">${escapeHtml(t('hotel.resetFilter'))}</button>
            </div>
        ` : `
            <div class="tp-hotel-list">
                ${pagedGroups.map(group => renderHotelGroupCard(group, plan, cardCtx)).join('')}
            </div>
            ${hasMoreHotels ? `
                <div class="tp-hotel-lazy-sentinel" id="tp-hotel-load-sentinel" data-hotel-next-page="${hotelPage + 1}">
                    <button type="button" class="btn btn-sm" data-hotel-page="${hotelPage + 1}">
                        ${escapeHtml(t('flight.nextPage'))} (${visibleGroupCount}/${groupedHotels.length})
                    </button>
                </div>
            ` : ''}
        `}`;

    const surfaceCls = [
        'tp-hotels-split tp-results-region tp-split-surface',
        shouldShowHotelMap ? 'has-map is-split-map' : 'is-list-mode',
        isSplitCollapsed && shouldShowHotelMap ? 'is-list-collapsed' : '',
        isHotelsLoading ? 'is-loading-locked' : ''
    ].filter(Boolean).join(' ');

    const sectionCls = ['tp-group tp-hotel-section', shouldShowHotelMap ? 'is-split-map' : 'is-list-mode'].join(' ');
    const toolbarOpts = { plan, state, allHotels: areaScopedHotels, visibleCount: visibleHotels.length, rooms, isHotelsLoading, shouldShowHotelMap };
    const splitHeaderHtml = isDesktopPlatform
        ? renderHotelDesktopToolbar(toolbarOpts)
        : renderHotelSplitCompactHeader(toolbarOpts);

    const listToolbarHtml = isDesktopPlatform
        ? renderHotelDesktopToolbar(toolbarOpts)
        : (isTabletPlatform
            ? renderHotelTabletCompactToolbar({ plan, state, allHotels, visibleCount: visibleHotels.length, rooms, isHotelsLoading, areaPills })
            : renderHotelToolbar(toolbarOpts));

    return `
    <section class="${sectionCls}" aria-label="${escapeHtml(t('res.hotelsTitle'))}">
        ${shouldShowHotelMap ? '' : listToolbarHtml}

        ${isHotelsLoading ? `
            <div class="tp-inline-scraper-wrap">
                <app-scraper-stage mode="compact"
                    title="${escapeHtml(t('load.searching'))}"
                    route-label="${escapeHtml(plan.request.destination)}"
                    channels="hotels,images"
                    cancel-event="tp:cancel-hotel-search"></app-scraper-stage>
            </div>` : ''}

        <div class="${surfaceCls}" data-split-surface="hotels" aria-busy="${isHotelsLoading ? 'true' : 'false'}">
            ${shouldShowHotelMap ? `
                <div class="tp-split-grid">
                    ${splitHeaderHtml}
                    <div class="tp-hotels-list-col tp-split-list-col">${listInnerHtml}</div>
                    <aside class="tp-hotels-map-col tp-split-map-col" aria-label="${escapeHtml(t('hotel.mapAria'))}">
                        ${renderSplitMapOverlayChrome({
                            surface: 'hotels',
                            closeLabel: t('map.closeMap'),
                            collapseLabel: t('map.collapseList'),
                            expandLabel: t('map.expandList'),
                            isListCollapsed: isSplitCollapsed,
                            hideCloseBtn: isDesktopPlatform,
                            areaPills,
                            areaAriaLabel: t('map.areaPillsAria'),
                            allAreasLabel: t('map.allAreas')
                        })}
                        <tp-hotel-map id="el-hotel-map"></tp-hotel-map>
                    </aside>
                </div>
            ` : `
                <div class="${isDesktopPlatform ? 'tp-list-desktop-grid' : 'tp-list-adaptive-single'}">
                    ${isDesktopPlatform ? renderHotelListSidebar({
                        destination: plan.request.destination,
                        allHotels: areaScopedHotels,
                        visibleCount: visibleHotels.length,
                        state,
                        areaPills
                    }) : ''}
                    <div class="tp-hotels-list-col">${listInnerHtml}</div>
                </div>
                <aside class="tp-hotels-map-col tp-split-map-col" aria-label="${escapeHtml(t('hotel.mapAria'))}">
                    <tp-hotel-map id="el-hotel-map"></tp-hotel-map>
                </aside>
            `}
        </div>
    </section>`;
}
