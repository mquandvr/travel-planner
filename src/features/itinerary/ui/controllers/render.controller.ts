import { morphElementFromHtml } from '../../../../common';
import { filterAndSortHotels, HotelMapElement } from '../../../hotel';
import { buildTrainStationMapData } from '../../../transport';
import { TripMapElement } from '../../../map';
import { enhanceCustomSelects } from '../../../../components/app-select';
import { syncGliders } from '../../../../core/ui/glider.helper';
import { renderInlineWeatherBar } from '../renderers/itinerary-weather.renderer';
import type { TripPlanTabsElement } from '../elements/trip-plan-tabs';
import type { ItineraryViewElement, TabKey } from '../itinerary-view.element';
import {
    activateKeepAlivePane, markTabsDirty, resetKeepAliveState, resolveEffectiveTab,
    syncActivePaneIds, syncShellChrome
} from './keep-alive.helper';
import { syncCollapsedFilterClass } from '../bindings/filter-collapse.helper';
import { logPerfPatch, logTabSwitch } from '../../../../services/test-telemetry.service';

export type DirtyTabScope = 'all' | 'active' | 'none' | TabKey[];

export class RenderMethods {
    switchTab(this: ItineraryViewElement, nextTab: TabKey, shouldScrollTop = false): void {
        if (!this._plan) return;
        const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
        this._activeTab = nextTab;
        this._focusedPlaceId = null;
        this._tripMapView = null;
        this._isMobileMapMode = false;
        this.renderView(`#tp-tab-${nextTab}`, shouldScrollTop, 'none');
        const elapsed = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt;
        logTabSwitch(this._viewMode, nextTab, elapsed);
        if (shouldScrollTop) {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }
    }

    renderView(
        this: ItineraryViewElement,
        focusSelector?: string,
        shouldSkipScrollRestore = false,
        dirtyScope: DirtyTabScope = 'all'
    ): void {
        if (!this._plan) {
            resetKeepAliveState(this);
            morphElementFromHtml(this, this.buildMarkup());
            this.bindShellEvents();
            return;
        }

        const effectiveTab = resolveEffectiveTab(this);
        const prevWinX = window.scrollX;
        const prevWinY = window.scrollY;
        const existingShell = this.querySelector<HTMLElement>('.tp-result-shell:not(.tp-empty-timeline-shell)');
        const isFreshShell = !existingShell || this._mountedPlanId !== this._plan.id;

        if (isFreshShell) {
            resetKeepAliveState(this);
            morphElementFromHtml(this, this.buildMarkup());
            this._mountedPlanId = this._plan.id;
            this.bindShellEvents();
            const heroEl = this.querySelector<HTMLElement>('.tp-hero-card');
            if (heroEl) enhanceCustomSelects(heroEl);
        } else if (dirtyScope !== 'none') {
            markTabsDirty(this, dirtyScope, effectiveTab);
        }

        const tabPanelEl = this.querySelector<HTMLElement>('.tp-tab-panel');
        if (!tabPanelEl) return;

        const isPaneMounted = this._mountedTabs.has(effectiveTab);
        const shouldMorphPane = !isPaneMounted || this._dirtyTabs.has(effectiveTab);

        if (shouldMorphPane) {
            const activeElId = document.activeElement instanceof HTMLElement ? document.activeElement.id : '';
            const focusedTextId = ['#tp-place-search', '#tp-hotel-search', '#tp-hotel-min-m', '#tp-hotel-max-m'].includes(`#${activeElId}`)
                ? activeElId
                : '';
            const curPane = tabPanelEl.querySelector<HTMLElement>(`:scope > .tp-keep-alive-pane[data-keep-alive-tab="${effectiveTab}"]`);
            const prevListScroll = curPane?.querySelector<HTMLElement>('[data-canonical-id="tp-place-list"], #tp-place-list')?.scrollTop ?? 0;
            const prevHotelListScroll = curPane?.querySelector<HTMLElement>('.tp-hotels-list-col')?.scrollTop ?? 0;
            const openPopIds = Array.from(curPane?.querySelectorAll<HTMLDetailsElement>('details.tp-filter-pop[open]') ?? [])
                .map(el => el.id)
                .filter(Boolean);

            this.captureActiveMapViewports();
            syncShellChrome(this, effectiveTab);
            const activePane = activateKeepAlivePane(tabPanelEl, effectiveTab);
            if (activePane) {
                morphElementFromHtml(activePane, this.buildTabPanelHtml(effectiveTab));
                this._mountedTabs.add(effectiveTab);
                this._dirtyTabs.delete(effectiveTab);
                syncActivePaneIds(tabPanelEl, effectiveTab);
                for (const popId of openPopIds) {
                    const popEl = activePane.querySelector<HTMLDetailsElement>(`#${popId}`);
                    if (popEl) popEl.open = true;
                }
                this.bindPaneEvents(effectiveTab, activePane);
                syncCollapsedFilterClass(this, effectiveTab, activePane);
                enhanceCustomSelects(activePane);
                const nextList = activePane.querySelector<HTMLElement>('#tp-place-list');
                if (nextList && prevListScroll > 0) nextList.scrollTop = prevListScroll;
                const nextHotelList = activePane.querySelector<HTMLElement>('.tp-hotels-list-col');
                if (nextHotelList && prevHotelListScroll > 0) nextHotelList.scrollTop = prevHotelListScroll;
            }
            this.syncMapElement();
            this.syncHotelMapElement();
            if (focusedTextId) {
                const inputEl = this.querySelector<HTMLInputElement>(`#${focusedTextId}`);
                if (inputEl) {
                    inputEl.focus({ preventScroll: true });
                    if (inputEl.type === 'text' || inputEl.type === 'search') {
                        inputEl.setSelectionRange(inputEl.value.length, inputEl.value.length);
                    }
                }
            } else if (focusSelector) {
                const targetEl = this.querySelector<HTMLElement>(focusSelector);
                const focusEl = targetEl?.tagName === 'SELECT'
                    ? (targetEl.closest('.tp-cselect-wrap')?.querySelector<HTMLElement>('.tp-cselect-trigger') ?? targetEl)
                    : targetEl;
                focusEl?.focus({ preventScroll: true });
            }
        } else {
            // Fast Keep-Alive Path: pure attribute toggle (0 DOM childList mutations)
            syncShellChrome(this, effectiveTab);
            const activePane = activateKeepAlivePane(tabPanelEl, effectiveTab);
            syncCollapsedFilterClass(this, effectiveTab, activePane);
            this.invalidateVisibleMaps();
            if (focusSelector) {
                this.querySelector<HTMLElement>(focusSelector)?.focus({ preventScroll: true });
            }
        }

        const planTabs = this.querySelector<TripPlanTabsElement>('trip-plan-tabs');
        planTabs?.syncWeatherHtml?.(renderInlineWeatherBar(this._plan, this._isWeatherLoading));
        this.syncBudgetRail(effectiveTab);
        this.syncDialogsHost(effectiveTab);
        syncGliders(this);
        this.dispatchEvent(new CustomEvent('tp:view-rendered', { bubbles: true, detail: { scope: this._viewMode, tab: effectiveTab } }));
        logPerfPatch(`itinerary:${this._viewMode}:${effectiveTab}`, 0, { isMorph: shouldMorphPane });

        if (!shouldSkipScrollRestore && !this.closest('[hidden]')) {
            window.scrollTo(prevWinX, prevWinY);
            requestAnimationFrame(() => { if (!this.closest('[hidden]')) window.scrollTo(prevWinX, prevWinY); });
        }
    }

    captureActiveMapViewports(this: ItineraryViewElement): void {
        const curHotelMap = this.querySelector<HotelMapElement>('#el-hotel-map');
        if (curHotelMap && this._hotelDestKey && this._activeTab === 'hotels') {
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
    }

    syncBudgetRail(this: ItineraryViewElement, effectiveTab: TabKey): void {
        const railEl = this.querySelector<HTMLElement>('.tp-budget-rail');
        if (!railEl) return;
        const shouldHide = effectiveTab === 'budget' || this._isBudgetRailCollapsed;
        railEl.hidden = shouldHide;
        if (shouldHide) return;
        const nextHtml = this.buildBudgetRailHtml(effectiveTab);
        if (this._lastRailHash !== nextHtml) {
            this._lastRailHash = nextHtml;
            morphElementFromHtml(railEl, nextHtml);
            this.bindBudgetRailEvents(railEl);
        }
    }

    syncDialogsHost(this: ItineraryViewElement, effectiveTab: TabKey): void {
        const hostEl = this.querySelector<HTMLElement>('.tp-dialogs-host, #tp-dialogs-host');
        if (!hostEl) return;
        const hasOpenDialog = Boolean(this._galleryHotelId || this._isAddPlaceOpen || this._isNotebookOpen || this._isBudgetDialogOpen);
        const nextHtml = hasOpenDialog ? this.buildDialogsHtml(effectiveTab) : '';
        if (this._lastDialogsHash !== nextHtml) {
            this._lastDialogsHash = nextHtml;
            morphElementFromHtml(hostEl, nextHtml);
            if (hasOpenDialog) {
                enhanceCustomSelects(hostEl);
                this.bindDialogsEvents(hostEl);
                this.syncGalleryDialog();
            }
        } else if (hasOpenDialog) {
            this.syncGalleryDialog();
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
            this._hotelMapView = { destinationKey: destCtx.key, lat: vp.lat, lng: vp.lng, zoom: vp.zoom, isAreaDirty: false };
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
        (['#tp-hotel-gallery-dialog', '#tp-add-place-dialog', '#tp-notebook-bridge-dialog', '#tp-budget-fs-dialog'] as const).forEach(sel => {
            const dlg = this.querySelector<HTMLDialogElement>(sel);
            if (dlg && !dlg.open) dlg.showModal();
        });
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
                tripId: this._plan.id, places: mapData.places, routes: mapData.routes, activeDay: 1,
                focusedPlaceId: mapData.focusedPlaceId, destinationKey: `train-${tr.id}`,
                destinationCity: this._plan.request.destination, destLat: mapData.destLat, destLng: mapData.destLng
            }, true);
            requestAnimationFrame(() => trainMap.invalidateSize());
            return;
        }
        if (this._activeTab === 'map' || this._activeTab === 'food' || this._activeTab === 'play') {
            const mapEl = this.querySelector<TripMapElement>('#el-trip-map');
            if (!mapEl) return;
            const preservedTripView = (this._tripMapView && this._tripMapView.destinationKey === destCtx.key) ? this._tripMapView : null;
            const mapPlaces = (this._activeTab === 'food' || this._activeTab === 'play')
                ? this.getPlaces().filter(p => p.category === this._activeTab)
                : this.getPlaces();
            const mapRoutes = this._activeTab === 'map' ? this._routes : [];
            mapEl.setMapData({
                tripId: this._plan?.id, places: mapPlaces, routes: mapRoutes,
                activeDay: this._activeTab === 'map' ? this._mapDay : 0, focusedPlaceId: this._focusedPlaceId,
                destinationKey: destCtx.key, destinationCity: this._plan?.request.destination || '',
                destLat: destCtx.lat, destLng: destCtx.lng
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
                        id, name: b.place, category: b.category || 'play', address: b.address || this._plan?.request.destination || '',
                        area: this._plan?.request.destination || '', lat: b.lat, lng: b.lng, priceVnd: b.estimatedCostVnd || 0,
                        priceNote: b.costNote || '', highlight: b.dishOrActivity || b.detail || '', openHours: b.openHours,
                        signatureItems: b.signatureItems, imageUrl: b.imageUrl, images: b.images, sourceLink: b.sourceLink,
                        dataOrigin: b.dataOrigin, verifiedSource: b.verifiedSource, transportHint: b.transport || '',
                        durationMin: b.durationMin || 60, recommendedPeriod: 'morning', selected: true, day: day.day, days: [day.day]
                    });
                });
            }
            tlMap.setMapData({
                tripId: this._plan?.id, places: extraPlaces, routes: this._routes, activeDay: this._activeDay,
                focusedPlaceId: this._tlFocusedPlaceId, destinationKey: destCtx.key,
                destinationCity: this._plan?.request.destination || '', destLat: destCtx.lat, destLng: destCtx.lng
            }, !this._tlFocusedPlaceId);
            requestAnimationFrame(() => tlMap.invalidateSize());
        }
    }
}
