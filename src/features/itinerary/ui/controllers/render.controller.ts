import { morphElementFromHtml } from '../../../../common';
import { filterAndSortHotels } from '../../../hotel';
import { buildTrainStationMapData } from '../../../transport';
import { TripMapElement } from '../../../map';
import { HotelMapElement } from '../../../hotel';
import { runViewTransition } from '../../../../services/ux.service';
import { enhanceCustomSelects } from '../../../../components/app-select';
import { syncGliders } from '../../../../core/ui/glider.helper';
import { renderInlineWeatherBar } from '../renderers/itinerary-weather.renderer';
import type { StepNavBarElement } from '../elements/step-nav-bar';
import type { ItineraryViewElement } from '../itinerary-view.element';

export class RenderMethods {
    renderView(this: ItineraryViewElement, focusSelector?: string, shouldSkipScrollRestore = false): void {
        const applyDom = () => {
            const prevWinX = window.scrollX;
            const prevWinY = window.scrollY;
            const prevListScroll = this.querySelector<HTMLElement>('#tp-place-list')?.scrollTop ?? 0;
            const prevHotelListScroll = this.querySelector<HTMLElement>('.tp-hotels-list-col')?.scrollTop ?? 0;
            const prevTabsScroll = this.querySelector<HTMLElement>('.tp-tabs')?.scrollLeft ?? 0;
            const prevDayPillsScroll = this.querySelector<HTMLElement>('.tp-day-pills')?.scrollLeft ?? 0;
            const prevCatFiltersScroll = this.querySelector<HTMLElement>('.tp-atlas-side-head .tp-cat-filters')?.scrollLeft ?? 0;
            const prevHoursFiltersScroll = this.querySelector<HTMLElement>('.tp-atlas-side-head .tp-hours-filters')?.scrollLeft ?? 0;
            const activeElId = document.activeElement instanceof HTMLElement ? document.activeElement.id : '';
            const focusedTextId = ['#tp-place-search', '#tp-hotel-search', '#tp-hotel-min-m', '#tp-hotel-max-m'].includes(`#${activeElId}`)
                ? activeElId
                : '';
            const curHotelMap = this.querySelector<HotelMapElement>('#el-hotel-map');
            if (curHotelMap && this._hotelDestKey) {
                const vp = curHotelMap.getViewportState();
                if (vp.lat !== 0 || vp.lng !== 0) {
                    this._hotelMapView = {
                        destinationKey: this._hotelDestKey,
                        lat: vp.lat,
                        lng: vp.lng,
                        zoom: vp.zoom,
                        isAreaDirty: vp.isAreaDirty
                    };
                }
            }
            const curTripMap = this.querySelector<TripMapElement>('#el-trip-map');
            if (curTripMap && (this._activeTab === 'map' || this._activeTab === 'food' || this._activeTab === 'play')) {
                const vp = curTripMap.getViewportState();
                if (vp.lat !== 0 || vp.lng !== 0) {
                    this._tripMapView = vp;
                }
            }
            const openPopIds = Array.from(this.querySelectorAll<HTMLDetailsElement>('details.tp-filter-pop[open]'))
                .map(el => el.id)
                .filter(Boolean);
            const prevTab = this.querySelector<HTMLElement>('.tp-tab-panel')?.getAttribute('aria-labelledby') || '';
            morphElementFromHtml(this, this.buildMarkup());
            if (this._plan) {
                const stepNavBar = this.querySelector<StepNavBarElement>('step-nav-bar');
                if (stepNavBar && typeof stepNavBar.syncWeatherHtml === 'function') {
                    stepNavBar.syncWeatherHtml(this._viewMode === 'timeline' ? renderInlineWeatherBar(this._plan, this._isWeatherLoading) : '');
                }
            }
            for (const popId of openPopIds) {
                const popEl = this.querySelector<HTMLDetailsElement>(`#${popId}`);
                if (popEl) popEl.open = true;
            }
            const nextPanel = this.querySelector<HTMLElement>('.tp-tab-panel');
            const nextTab = nextPanel?.getAttribute('aria-labelledby') || '';
            if (nextPanel && prevTab && nextTab && prevTab !== nextTab) {
                nextPanel.classList.remove('is-tab-entering');
                void nextPanel.offsetWidth;
                nextPanel.classList.add('is-tab-entering');
            }
            this.resetEventsAbort();
            this.bindEvents();
            enhanceCustomSelects(this);
            this.syncMapElement();
            this.syncHotelMapElement();
            this.syncGalleryDialog();
            syncGliders(this);
            const nextList = this.querySelector<HTMLElement>('#tp-place-list');
            if (nextList && prevListScroll > 0) nextList.scrollTop = prevListScroll;
            const nextHotelList = this.querySelector<HTMLElement>('.tp-hotels-list-col');
            if (nextHotelList && prevHotelListScroll > 0) nextHotelList.scrollTop = prevHotelListScroll;
            const nextTabsElement = this.querySelector<HTMLElement>('.tp-tabs');
            if (nextTabsElement) {
                nextTabsElement.scrollLeft = prevTabsScroll;
                const activeTabEl = nextTabsElement.querySelector<HTMLElement>('.tp-tab.is-active');
                if (activeTabEl) {
                    const tabLeft = activeTabEl.offsetLeft;
                    const tabRight = tabLeft + activeTabEl.offsetWidth;
                    if (tabLeft < nextTabsElement.scrollLeft) {
                        nextTabsElement.scrollLeft = Math.max(0, tabLeft - 12);
                    } else if (tabRight > nextTabsElement.scrollLeft + nextTabsElement.clientWidth) {
                        nextTabsElement.scrollLeft = tabRight - nextTabsElement.clientWidth + 12;
                    }
                }
            }
            const nextDayPillsElement = this.querySelector<HTMLElement>('.tp-day-pills');
            if (nextDayPillsElement && prevDayPillsScroll > 0) {
                nextDayPillsElement.scrollLeft = prevDayPillsScroll;
            }
            const nextCatFiltersElement = this.querySelector<HTMLElement>('.tp-atlas-side-head .tp-cat-filters');
            if (nextCatFiltersElement) {
                nextCatFiltersElement.scrollLeft = prevCatFiltersScroll;
                const activeChip = nextCatFiltersElement.querySelector<HTMLElement>('.tp-cat-btn.is-active');
                if (activeChip) {
                    const chipLeft = activeChip.offsetLeft;
                    const chipRight = chipLeft + activeChip.offsetWidth;
                    if (chipLeft < nextCatFiltersElement.scrollLeft) {
                        nextCatFiltersElement.scrollLeft = Math.max(0, chipLeft - 12);
                    } else if (chipRight > nextCatFiltersElement.scrollLeft + nextCatFiltersElement.clientWidth - 20) {
                        nextCatFiltersElement.scrollLeft = chipRight - nextCatFiltersElement.clientWidth + 28;
                    }
                }
            }
            const nextHoursFiltersElement = this.querySelector<HTMLElement>('.tp-atlas-side-head .tp-hours-filters');
            if (nextHoursFiltersElement && prevHoursFiltersScroll > 0) {
                nextHoursFiltersElement.scrollLeft = prevHoursFiltersScroll;
            }
            if (focusedTextId) {
                const inputInput = this.querySelector<HTMLInputElement>(`#${focusedTextId}`);
                if (inputInput) {
                    inputInput.focus({ preventScroll: true });
                    if (inputInput.type === 'text' || inputInput.type === 'search') {
                        inputInput.setSelectionRange(inputInput.value.length, inputInput.value.length);
                    }
                }
            } else if (focusSelector) {
                this.querySelector<HTMLElement>(focusSelector)?.focus({ preventScroll: true });
            }
            if (!shouldSkipScrollRestore) {
                window.scrollTo(prevWinX, prevWinY);
                requestAnimationFrame(() => {
                    window.scrollTo(prevWinX, prevWinY);
                });
            }
        };
        if (focusSelector?.startsWith('#tp-tab-') || focusSelector === '[data-tab]') {
            runViewTransition(applyDom);
        } else {
            applyDom();
        }
    }

    syncHotelMapElement(this: ItineraryViewElement): void {
        if (!this._plan || this._activeTab !== 'hotels' || !this._shouldShowHotelMap) return;
        const mapEl = this.querySelector<HotelMapElement>('#el-hotel-map');
        if (!mapEl) return;
        const destCtx = this.resolveDestinationCoords();
        const regionHotels = this._hotelCache.getHotelsInActiveBounds();
        const visible = filterAndSortHotels(regionHotels, this._hotelFilter);
        const guests = Math.max(1, (this._plan.request.adults || 1) + (this._plan.request.children || 0));
        const divisor = this._priceMode === 'perPerson' ? guests : 1;
        const preservedView = (this._hotelMapView && this._hotelMapView.destinationKey === destCtx.key)
            ? this._hotelMapView
            : null;
        mapEl.setHotels(visible, this._focusedHotelId, !preservedView, divisor, destCtx, preservedView);
        if (!preservedView) {
            const vp = mapEl.getViewportState();
            this._hotelMapView = {
                destinationKey: destCtx.key,
                lat: vp.lat,
                lng: vp.lng,
                zoom: vp.zoom,
                isAreaDirty: false
            };
            const stageElement = mapEl.querySelector<HTMLElement>('.tp-hmap-stage');
            if (this._hotelCache.getActiveBounds() === null && stageElement && stageElement.getBoundingClientRect().width > 120) {
                const initBounds = mapEl.getBounds();
                this._hotelCache.setActiveBounds(initBounds);
                this._hotelCache.upsertHotels([], initBounds);
            }
        }
        requestAnimationFrame(() => mapEl.invalidateSize());
    }

    syncGalleryDialog(this: ItineraryViewElement): void {
        const dialogElement = this.querySelector<HTMLDialogElement>('#tp-hotel-gallery-dialog');
        if (dialogElement && !dialogElement.open) {
            dialogElement.showModal();
        }
        const addPlaceDialogElement = this.querySelector<HTMLDialogElement>('#tp-add-place-dialog');
        if (addPlaceDialogElement && !addPlaceDialogElement.open) {
            addPlaceDialogElement.showModal();
        }
        const notebookDialogElement = this.querySelector<HTMLDialogElement>('#tp-notebook-bridge-dialog');
        if (notebookDialogElement && !notebookDialogElement.open) {
            notebookDialogElement.showModal();
        }
    }

    syncMapElement(this: ItineraryViewElement): void {
        const destCtx = this.resolveDestinationCoords();
        if (this._activeTab === 'flights' && this._activeTransportMode === 'train' && this._focusedTrainId && this._plan) {
            const trainMap = this.querySelector<TripMapElement>('#el-train-route-map');
            if (!trainMap) return;
            const list = this._activeFlightLeg === 'return' ? (this._plan.returnTrains || []) : (this._plan.trains || []);
            const tr = list.find(item => item.id === this._focusedTrainId);
            const mapData = tr ? buildTrainStationMapData(tr, this._plan) : null;
            if (!tr || !mapData) return;
            trainMap.setMapData({
                tripId: this._plan.id,
                places: mapData.places,
                routes: mapData.routes,
                activeDay: 1,
                focusedPlaceId: mapData.focusedPlaceId,
                destinationKey: `train-${tr.id}`,
                destinationCity: this._plan.request.destination,
                destLat: mapData.destLat,
                destLng: mapData.destLng
            }, true);
            requestAnimationFrame(() => trainMap.invalidateSize());
            return;
        }
        if (this._activeTab === 'map' || this._activeTab === 'food' || this._activeTab === 'play') {
            const mapEl = this.querySelector<TripMapElement>('#el-trip-map');
            if (!mapEl) return;
            const preservedTripView = (this._tripMapView && this._tripMapView.destinationKey === destCtx.key)
                ? this._tripMapView
                : null;
            const mapPlaces = (this._activeTab === 'food' || this._activeTab === 'play')
                ? this.getPlaces().filter(p => p.category === this._activeTab)
                : this.getPlaces();
            const mapRoutes = this._activeTab === 'map' ? this._routes : [];
            mapEl.setMapData({
                tripId: this._plan?.id,
                places: mapPlaces,
                routes: mapRoutes,
                activeDay: this._activeTab === 'map' ? this._mapDay : 0,
                focusedPlaceId: this._focusedPlaceId,
                destinationKey: destCtx.key,
                destinationCity: this._plan?.request.destination || '',
                destLat: destCtx.lat,
                destLng: destCtx.lng
            }, !this._focusedPlaceId && !preservedTripView, preservedTripView);
            requestAnimationFrame(() => mapEl.invalidateSize());
            return;
        }
        if (this._activeTab === 'days') {
            const tlMap = this.querySelector<TripMapElement>('#el-timeline-map');
            if (!tlMap) return;
            const basePlaces = this.getPlaces();
            const seenIds = new Set(basePlaces.map(p => p.id));
            const extraPlaces = [...basePlaces];
            for (const day of this._plan?.itinerary || []) {
                day.blocks.forEach((b, blockIdx) => {
                    if (typeof b.lat !== 'number' || typeof b.lng !== 'number' || !Number.isFinite(b.lat) || !Number.isFinite(b.lng)) return;
                    const id = b.placeId || `tl-blk-${day.day}-${blockIdx}`;
                    if (seenIds.has(id)) return;
                    seenIds.add(id);
                    extraPlaces.push({
                        id,
                        name: b.place,
                        category: b.category || 'play',
                        address: b.address || this._plan?.request.destination || '',
                        area: this._plan?.request.destination || '',
                        lat: b.lat,
                        lng: b.lng,
                        priceVnd: b.estimatedCostVnd || 0,
                        priceNote: b.costNote || '',
                        highlight: b.dishOrActivity || b.detail || '',
                        openHours: b.openHours,
                        signatureItems: b.signatureItems,
                        imageUrl: b.imageUrl,
                        images: b.images,
                        sourceLink: b.sourceLink,
                        dataOrigin: b.dataOrigin,
                        verifiedSource: b.verifiedSource,
                        transportHint: b.transport || '',
                        durationMin: b.durationMin || 60,
                        recommendedPeriod: 'morning',
                        selected: true,
                        day: day.day,
                        days: [day.day]
                    });
                });
            }
            tlMap.setMapData({
                tripId: this._plan?.id,
                places: extraPlaces,
                routes: this._routes,
                activeDay: this._activeDay,
                focusedPlaceId: this._tlFocusedPlaceId,
                destinationKey: destCtx.key,
                destinationCity: this._plan?.request.destination || '',
                destLat: destCtx.lat,
                destLng: destCtx.lng
            }, !this._tlFocusedPlaceId);
            requestAnimationFrame(() => tlMap.invalidateSize());
        }
    }
}
