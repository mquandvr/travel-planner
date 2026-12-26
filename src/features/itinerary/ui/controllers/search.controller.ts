import { currentLang, FAIL_FAST_TIMEOUT_MS, fetchWithFailFastTimeout, isOfflineOrDataSaverMode, t } from '../../../../core';
import type { HotelOption, TripPlan } from '../../../../core';
import { ensureDefaultTransportsRegistered, searchTrains, TransportRegistry } from '../../../transport';
import { showToast } from '../../../notifications';
import {
    getReviewsForTarget,
    mapHotelRecordToOption,
    syncDynamicBilingualCatalog
} from '../../../../services/bilingual-catalog.service';
import { focusResultsRegion, isMobileFilterViewport, resolvePaneElement } from '../bindings/filter-collapse.helper';
import type { ItineraryViewElement } from '../itinerary-view.element';

export class SearchMethods {
    async searchFlightsExplicit(this: ItineraryViewElement): Promise<void> {
        if (!this._plan || this._isFlightsLoading) return;
        ensureDefaultTransportsRegistered();
        const isLocal = typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1)$/i.test(location.hostname);
        const isProdBuild = typeof __TP_PROD_BUILD__ !== 'undefined' && Boolean(__TP_PROD_BUILD__);
        const isStatic = (typeof __TP_STATIC_MODE__ !== 'undefined' && __TP_STATIC_MODE__) || isProdBuild || !isLocal;
        if (!isStatic && !isOfflineOrDataSaverMode()) {
            await this.reloadFlights();
            return;
        }
        const req = this._plan.request;
        this._isFlightsLoading = true;
        this.renderView('#btn-search-flights');
        try {
            await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
            const strategy = TransportRegistry.get('flight')!;
            const res = strategy.search({
                origin: req.origin,
                destination: req.destination,
                departDate: req.departDate,
                returnDate: req.returnDate,
                adults: req.adults,
                children: req.children,
                cabin: this._flightFilter.cabin || req.flightCabin || '',
                directOnly: this._flightFilter.stops === 'direct',
                lang: currentLang()
            });
            const prevOutId = this._plan.flights.find(f => f.selected)?.id;
            const prevRetId = (this._plan.returnFlights || []).find(f => f.selected)?.id;
            const nextOut = res.outbound.map(f => ({ ...f, selected: Boolean(prevOutId && f.id === prevOutId) }));
            const nextRet = res.returnLeg.map(f => ({ ...f, selected: Boolean(prevRetId && f.id === prevRetId) }));
            this._flightPage = 1;
            const nextPlan = this.recalcFlightHotelBudget({
                ...this._plan,
                updatedAt: new Date().toISOString(),
                flights: nextOut,
                returnFlights: nextRet
            });
            this.persistPlan(nextPlan);
            showToast(`${t('flight.reloadedToast')} (${nextOut.length})`, 'success');
        } finally {
            this._isFlightsLoading = false;
            const isCollapsed = isMobileFilterViewport() && this._collapsedFilterTabs.has('flights');
            this.renderView(isCollapsed ? undefined : '#btn-search-flights', isCollapsed);
            if (isCollapsed) focusResultsRegion(resolvePaneElement(this, 'flights'));
        }
    }

    async searchTrainsExplicit(this: ItineraryViewElement): Promise<void> {
        if (!this._plan || this._isFlightsLoading) return;
        const req = this._plan.request;
        this._isFlightsLoading = true;
        this.renderView('#btn-search-trains');
        try {
            await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
            const res = searchTrains({
                origin: req.origin,
                destination: req.destination,
                departDate: req.departDate,
                returnDate: req.returnDate,
                adults: req.adults,
                children: req.children,
                lang: currentLang()
            });
            const prevOutId = (this._plan.trains || []).find(tr => tr.selected)?.id;
            const prevRetId = (this._plan.returnTrains || []).find(tr => tr.selected)?.id;
            const nextOut = res.outbound.map(tr => ({ ...tr, selected: Boolean(prevOutId && tr.id === prevOutId) }));
            const nextRet = res.returnLeg.map(tr => ({ ...tr, selected: Boolean(prevRetId && tr.id === prevRetId) }));
            this.persistPlan(this.recalcFlightHotelBudget({
                ...this._plan,
                updatedAt: new Date().toISOString(),
                trains: nextOut,
                returnTrains: nextRet
            }));
            showToast(`${t('train.reloadedToast')} (${nextOut.length})`, 'success');
        } finally {
            this._isFlightsLoading = false;
            const isCollapsed = isMobileFilterViewport() && this._collapsedFilterTabs.has('flights');
            this.renderView(isCollapsed ? undefined : '#btn-search-trains', isCollapsed);
            if (isCollapsed) focusResultsRegion(resolvePaneElement(this, 'flights'));
        }
    }

    async searchHotelsExplicit(this: ItineraryViewElement): Promise<void> {
        if (!this._plan || this._isHotelsLoading) return;
        const isLocal = typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1)$/i.test(location.hostname);
        const isProdBuild = typeof __TP_PROD_BUILD__ !== 'undefined' && Boolean(__TP_PROD_BUILD__);
        const isStatic = (typeof __TP_STATIC_MODE__ !== 'undefined' && __TP_STATIC_MODE__) || isProdBuild || !isLocal;
        if (!isStatic && !isOfflineOrDataSaverMode()) {
            await this.reloadHotels();
            return;
        }
        const startPlanId = this._plan.id;
        this._isHotelsLoading = true;
        this.renderView('#btn-search-hotels');
        try {
            const cat = await syncDynamicBilingualCatalog(this._plan);
            if (!this._plan || this._plan.id !== startPlanId) return;
            const nights = Math.max(1, (this._plan.request.days || 2) - 1);
            const rooms = Math.max(1, Number(this._hotelFilter.rooms || this._plan.request.hotelRooms || 1));
            const prevSelected = new Set(this._plan.hotels.filter(h => h.selected).map(h => h.id));
            const lang = currentLang();
            const mapped = cat.hotels.map(rec => {
                const opt = mapHotelRecordToOption(rec, lang, nights, getReviewsForTarget('hotels', rec.id, cat));
                return {
                    ...opt,
                    totalEstimatedVnd: opt.estimatedNightlyVnd * nights * rooms,
                    selected: prevSelected.has(opt.id)
                };
            });
            this._hotelCache.upsertHotels(mapped);
            this._hotelPage = 1;
            this.persistPlan(this.recalcFlightHotelBudget({
                ...this._plan,
                updatedAt: new Date().toISOString(),
                hotels: this._hotelCache.getAllCached()
            }));
            showToast(`${t('hotel.reloadedToast')} (${this._hotelCache.getHotelsInActiveBounds().length})`, 'success');
        } catch {
            if (this._plan && this._plan.id === startPlanId) showToast(t('hotel.reloadFailed'), 'error');
        } finally {
            this._isHotelsLoading = false;
            if (this._plan && this._plan.id === startPlanId) {
                const isCollapsed = isMobileFilterViewport() && this._collapsedFilterTabs.has('hotels');
                this.renderView(isCollapsed ? undefined : '#btn-search-hotels', isCollapsed);
                if (isCollapsed) focusResultsRegion(resolvePaneElement(this, 'hotels'));
            }
        }
    }

    async reloadFlights(this: ItineraryViewElement): Promise<void> {
        if (!this._plan || this._isFlightsLoading) return;
        const startPlanId = this._plan.id;
        const req = this._plan.request;
        this._flightReloadCtrl?.abort();
        const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        this._flightReloadCtrl = ctrl;
        this._isFlightsLoading = true;
        this.renderView('#btn-search-flights');
        try {
            const qs = new URLSearchParams({
                origin: req.origin,
                destination: req.destination,
                departDate: req.departDate,
                returnDate: req.returnDate,
                adults: String(req.adults || 2),
                children: String(req.children || 0),
                cabin: req.flightCabin || 'Economy',
                directOnly: String(Boolean(req.directOnly)),
                lang: currentLang(),
                refresh: '1'
            });
            const res = await fetchWithFailFastTimeout(`/api/flights?${qs.toString()}`, ctrl ? { signal: ctrl.signal } : {}, FAIL_FAST_TIMEOUT_MS);
            const data = await res.json() as { ok?: boolean; flights?: TripPlan['flights']; returnFlights?: TripPlan['returnFlights'] };
            if (ctrl?.signal.aborted || !this._plan || this._plan.id !== startPlanId) return;
            if (!res.ok || !data?.ok || !Array.isArray(data.flights) || data.flights.length === 0) {
                throw new Error('FLIGHT_RELOAD_FAILED');
            }
            this._flightPage = 1;
            const prevOutId = this._plan.flights.find(f => f.selected)?.id;
            const prevRetId = (this._plan.returnFlights || []).find(f => f.selected)?.id;
            const nextFlights = data.flights.map(f => ({ ...f, selected: Boolean(prevOutId && f.id === prevOutId) }));
            const nextReturn = Array.isArray(data.returnFlights) && data.returnFlights.length > 0
                ? data.returnFlights.map(f => ({ ...f, selected: Boolean(prevRetId && f.id === prevRetId) }))
                : this._plan.returnFlights;
            const nextPlan = this.recalcFlightHotelBudget({
                ...this._plan,
                updatedAt: new Date().toISOString(),
                flights: nextFlights,
                returnFlights: nextReturn
            });
            this.persistPlan(nextPlan);
            showToast(`${t('flight.reloadedToast')} (${nextFlights.length})`, 'success');
        } catch (err) {
            if ((err as { name?: string })?.name === 'AbortError' || ctrl?.signal.aborted) return;
            if (this._plan && this._plan.id === startPlanId) showToast(t('flight.reloadFailed'), 'error');
        } finally {
            if (this._flightReloadCtrl === ctrl) this._flightReloadCtrl = null;
            this._isFlightsLoading = false;
            if (this._plan && this._plan.id === startPlanId) {
                const isCollapsed = isMobileFilterViewport() && this._collapsedFilterTabs.has('flights');
                this.renderView(isCollapsed ? undefined : '#btn-search-flights', isCollapsed);
                if (isCollapsed) focusResultsRegion(resolvePaneElement(this, 'flights'));
            }
        }
    }

    async reloadHotels(this: ItineraryViewElement): Promise<void> {
        if (!this._plan || this._isHotelsLoading) return;
        const startPlanId = this._plan.id;
        const req = this._plan.request;
        this._hotelReloadCtrl?.abort();
        const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        this._hotelReloadCtrl = ctrl;
        this._isHotelsLoading = true;
        this.renderView('#btn-search-hotels');
        try {
            const qs = new URLSearchParams({
                destination: req.destination,
                departDate: req.departDate,
                returnDate: req.returnDate,
                days: String(req.days || 4),
                adults: String(req.adults || 2),
                children: String(req.children || 0),
                lang: currentLang(),
                refresh: '1'
            });
            const res = await fetchWithFailFastTimeout(`/api/hotels?${qs.toString()}`, ctrl ? { signal: ctrl.signal } : {}, FAIL_FAST_TIMEOUT_MS);
            const data = await res.json() as { ok?: boolean; hotels?: HotelOption[] };
            if (ctrl?.signal.aborted || !this._plan || this._plan.id !== startPlanId) return;
            if (!res.ok || !data?.ok || !Array.isArray(data.hotels) || data.hotels.length === 0) {
                throw new Error('HOTEL_RELOAD_FAILED');
            }
            this._hotelPage = 1;
            const rooms = Math.max(1, Number(req.hotelRooms || 1));
            const nights = Math.max(1, (req.days || 2) - 1);
            const scaledHotels = data.hotels.map(h => ({
                ...h,
                selected: Boolean(this._hotelCache.getAllCached().find(c => c.id === h.id)?.selected),
                totalEstimatedVnd: h.estimatedNightlyVnd > 0
                    ? h.estimatedNightlyVnd * nights * rooms
                    : h.totalEstimatedVnd
            }));
            this._hotelCache.upsertHotels(scaledHotels);
            this._focusedHotelId = null;
            this.persistPlan(this.recalcFlightHotelBudget({
                ...this._plan,
                updatedAt: new Date().toISOString(),
                hotels: this._hotelCache.getAllCached()
            }));
            showToast(`${t('hotel.reloadedToast')} (${this._hotelCache.getHotelsInActiveBounds().length})`, 'success');
        } catch (err) {
            if ((err as { name?: string })?.name === 'AbortError' || ctrl?.signal.aborted) return;
            if (this._plan && this._plan.id === startPlanId) showToast(t('hotel.reloadFailed'), 'error');
        } finally {
            if (this._hotelReloadCtrl === ctrl) this._hotelReloadCtrl = null;
            this._isHotelsLoading = false;
            if (this._plan && this._plan.id === startPlanId) {
                const isCollapsed = isMobileFilterViewport() && this._collapsedFilterTabs.has('hotels');
                this.renderView(isCollapsed ? undefined : '#btn-search-hotels', isCollapsed);
                if (isCollapsed) focusResultsRegion(resolvePaneElement(this, 'hotels'));
            }
        }
    }
}
