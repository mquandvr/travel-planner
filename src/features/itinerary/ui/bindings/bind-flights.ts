import { currentLang, t } from '../../../../core';
import type { TripPlan } from '../../../../core';
import { formatVnd } from '../../domain/itinerary-export';
import { buildItineraryFromRoutes, optimizeTripRoutes } from '../../domain/route-optimizer';
import {
    type FlightLegTab,
    type FlightSortMode,
    type FlightStopsFilter,
    type FlightTimeFilter
} from '../../../transport';
import { showToast } from '../../../notifications';
import type { ItineraryViewElement } from '../itinerary-view.element';
import type { TabKey } from '../itinerary-view.element';
import { bindTrainInteractions, syncTrainStationPlace } from './bind-trains.helper';

export class BindFlightsMethods {
    bindFlightFilters(this: ItineraryViewElement): void {
        this.querySelectorAll<HTMLButtonElement>('[data-flight-sort]').forEach(btn => {
            btn.addEventListener('click', () => {
                const sort = btn.dataset.flightSort as FlightSortMode;
                if (!sort) return;
                this._flightFilter = { ...this._flightFilter, sort };
                this._flightPage = 1;
                this.renderView(`[data-flight-sort="${sort}"]`);
            }, { signal: this.getBindSignal() });
        });

        this.querySelectorAll<HTMLButtonElement>('[data-flight-stops]').forEach(btn => {
            btn.addEventListener('click', () => {
                const stops = btn.dataset.flightStops as FlightStopsFilter;
                if (!stops) return;
                this._flightFilter = { ...this._flightFilter, stops };
                this._flightPage = 1;
                if (this._plan) {
                    this.persistPlan({ ...this._plan, request: { ...this._plan.request, directOnly: stops === 'direct' } });
                }
                this.renderView(`[data-flight-stops="${stops}"]`);
            }, { signal: this.getBindSignal() });
        });

        this.querySelector<HTMLSelectElement>('#tp-flight-time-select')?.addEventListener('change', e => {
            const timeWindow = ((e.target as HTMLSelectElement).value || 'all') as FlightTimeFilter;
            this._flightFilter = { ...this._flightFilter, timeWindow };
            this._flightPage = 1;
            if (this._plan) {
                const mapped = timeWindow === 'all' ? 'any' : timeWindow;
                this.persistPlan({ ...this._plan, request: { ...this._plan.request, flightTime: mapped as TripPlan['request']['flightTime'] } });
            }
            this.renderView('#tp-flight-time-select');
        }, { signal: this.getBindSignal() });

        this.querySelectorAll<HTMLInputElement>('[data-flight-airline-chk]').forEach(chk => {
            chk.addEventListener('change', () => {
                const airline = chk.dataset.flightAirlineChk || '';
                if (!airline) return;
                const cur = new Set(this._flightFilter.airlines || []);
                if (chk.checked) cur.add(airline);
                else cur.delete(airline);
                this._flightFilter = { ...this._flightFilter, airlines: [...cur] };
                this._flightPage = 1;
                this.renderView(`#tp-flight-airline-pop > summary`);
            }, { signal: this.getBindSignal() });
        });

        this.querySelector('#btn-flight-airlines-clear')?.addEventListener('click', () => {
            this._flightFilter = { ...this._flightFilter, airlines: [] };
            this._flightPage = 1;
            this.renderView('#tp-flight-airline-pop > summary');
        }, { signal: this.getBindSignal() });

        this.querySelector<HTMLInputElement>('#tp-flight-checked-bag')?.addEventListener('change', e => {
            this._flightFilter = { ...this._flightFilter, hasCheckedBag: Boolean((e.target as HTMLInputElement).checked) };
            this._flightPage = 1;
            this.renderView('#tp-flight-checked-bag');
        }, { signal: this.getBindSignal() });

        this.querySelector<HTMLInputElement>('#tp-flight-notes-input')?.addEventListener('change', e => {
            const notes = (e.target as HTMLInputElement).value.trim();
            this._flightFilter = { ...this._flightFilter, flightNotes: notes };
            if (this._plan) {
                this.persistPlan({ ...this._plan, request: { ...this._plan.request, flightNotes: notes } });
            }
            const sumSpan = this.querySelector('#tp-flight-more-pop > summary span');
            if (sumSpan) {
                const cnt = (this._flightFilter.hasCheckedBag ? 1 : 0) + (notes ? 1 : 0);
                sumSpan.textContent = cnt > 0 ? `${t('flight.moreBtn')} (${cnt})` : t('flight.moreBtn');
            }
        }, { signal: this.getBindSignal() });

        this.querySelector('#btn-flight-reset-filter')?.addEventListener('click', () => {
            this._flightFilter = { sort: 'best', stops: 'all', airlines: [], timeWindow: 'all', hasCheckedBag: false, flightNotes: '' };
            this._flightPage = 1;
            if (this._plan) {
                this.persistPlan({
                    ...this._plan,
                    request: { ...this._plan.request, directOnly: false, flightTime: 'any', flightNotes: '' }
                });
            }
            this.renderView();
        }, { signal: this.getBindSignal() });

        this.querySelectorAll<HTMLButtonElement>('[data-expand-flight-id]').forEach(btn => {
            btn.addEventListener('click', () => {
                const id = btn.dataset.expandFlightId || null;
                this._expandedFlightId = this._expandedFlightId === id ? null : id;
                this.renderView(`[data-expand-flight-id="${id}"]`);
            }, { signal: this.getBindSignal() });
        });

        this.querySelectorAll<HTMLButtonElement>('[data-flight-page]').forEach(btn => {
            btn.addEventListener('click', () => {
                const next = Number(btn.dataset.flightPage || 1);
                if (!Number.isFinite(next) || next < 1) return;
                this._flightPage = next;
                this.renderView('#tp-flights-title');
            }, { signal: this.getBindSignal() });
        });

        bindTrainInteractions(this);
    }

    bindSelection(this: ItineraryViewElement): void {
        this.querySelectorAll<HTMLButtonElement>('[data-next-tab]').forEach(btn => {
            btn.addEventListener('click', () => {
                const next = btn.dataset.nextTab as TabKey | undefined;
                if (!next) return;
                this._activeTab = next;
                this.renderView(`#tp-tab-${next}`, true);
                window.scrollTo({ top: 0, behavior: 'smooth' });
            }, { signal: this.getBindSignal() });
        });

        this.querySelectorAll<HTMLButtonElement>('[data-select-flight-id]').forEach(btn => {
            btn.addEventListener('click', () => {
                if (!this._plan) return;
                const flightId = btn.dataset.selectFlightId;
                const leg = (btn.dataset.selectFlightLeg as FlightLegTab | undefined) || this._activeFlightLeg;
                const hasRet = Array.isArray(this._plan.returnFlights) && this._plan.returnFlights.length > 0;
                const isRet = leg === 'return' && hasRet;
                const targetList = isRet ? (this._plan.returnFlights || []) : this._plan.flights;
                const isCurrentlySelected = Boolean(targetList.find(f => f.id === flightId)?.selected);
                const nextFlights = isRet
                    ? this._plan.flights
                    : this._plan.flights.map(f => ({ ...f, selected: f.id === flightId ? !isCurrentlySelected : false }));
                const nextReturn = isRet
                    ? (this._plan.returnFlights || []).map(f => ({ ...f, selected: f.id === flightId ? !isCurrentlySelected : false }))
                    : this._plan.returnFlights;
                const nextTrains = !isRet && !isCurrentlySelected
                    ? (this._plan.trains || []).map(tr => ({ ...tr, selected: false }))
                    : this._plan.trains;
                const nextReturnTrains = isRet && !isCurrentlySelected
                    ? (this._plan.returnTrains || []).map(tr => ({ ...tr, selected: false }))
                    : this._plan.returnTrains;
                const draftWithFlights: TripPlan = {
                    ...this._plan,
                    updatedAt: new Date().toISOString(),
                    flights: nextFlights,
                    returnFlights: nextReturn,
                    trains: nextTrains,
                    returnTrains: nextReturnTrains
                };
                const syncedPlaces = syncTrainStationPlace(draftWithFlights, this.getPlaces());
                const { routes, updatedPlaces } = optimizeTripRoutes(syncedPlaces, draftWithFlights.request.days, draftWithFlights.dayRoutePrefs || {});
                this._routes = routes;
                const withFlights: TripPlan = { ...draftWithFlights, places: updatedPlaces };
                const nextItinerary = this._routes.length > 0
                    ? buildItineraryFromRoutes(withFlights, this._routes, currentLang())
                    : withFlights.itinerary;
                const updated = this.recalcFlightHotelBudget({
                    ...withFlights,
                    itinerary: nextItinerary
                });
                this.persistPlan(updated);
                const hasRetSelected = (nextReturn || []).some(f => f.selected) || (nextReturnTrains || []).some(tr => tr.selected);
                const shouldAutoSwitchRet = !isRet && !isCurrentlySelected && hasRet && !hasRetSelected;
                if (shouldAutoSwitchRet) {
                    this._activeFlightLeg = 'return';
                    this._flightPage = 1;
                    this._expandedFlightId = null;
                    this.renderView('[data-flight-leg="return"]');
                    showToast(t('flight.pickedOutboundNext'), 'success');
                } else {
                    this.renderView(`[data-select-flight-id="${flightId}"]`);
                    if (!isCurrentlySelected) showToast(t('toast.flightSelected'), 'success');
                }
            }, { signal: this.getBindSignal() });
        });

        this.querySelectorAll<HTMLButtonElement>('[data-select-hotel-id]').forEach(btn => {
            btn.addEventListener('click', () => {
                if (!this._plan) return;
                const hotelId = btn.dataset.selectHotelId;
                const chosen = this._plan.hotels.find(h => h.id === hotelId);
                if (!chosen) return;
                const isNextSelected = !chosen.selected;
                const nextHotels = this._plan.hotels.map(h =>
                    h.id === hotelId ? { ...h, selected: isNextSelected } : h
                );
                this._hotelCache.syncFromPlanHotels(nextHotels);
                const chosenNorm = chosen.name.trim().toLowerCase();
                let hasMatchedPlace = false;
                let nextPlaces = this.getPlaces().map(p => {
                    if (p.category === 'hotel' && (p.name.trim().toLowerCase() === chosenNorm || p.id === `pl-ht-${chosen.id}`)) {
                        hasMatchedPlace = true;
                        const existingDays = Array.isArray(p.days) && p.days.length > 0 ? p.days : [Math.max(1, p.day || 1)];
                        return { ...p, selected: isNextSelected, days: isNextSelected ? existingDays : [] };
                    }
                    return p;
                });
                if (!hasMatchedPlace && isNextSelected) {
                    const destCenter = this.resolveDestinationCoords();
                    const baseLat = chosen.lat ?? this.getPlaces()[0]?.lat ?? destCenter.lat;
                    const baseLng = chosen.lng ?? this.getPlaces()[0]?.lng ?? destCenter.lng;
                    nextPlaces = [{
                        id: `pl-ht-${chosen.id}`,
                        name: chosen.name,
                        category: 'hotel',
                        area: chosen.area,
                        address: chosen.address || chosen.area,
                        lat: baseLat,
                        lng: baseLng,
                        day: 1,
                        days: [1],
                        selected: true,
                        priceVnd: chosen.estimatedNightlyVnd,
                        priceNote: formatVnd(chosen.estimatedNightlyVnd),
                        highlight: chosen.reason || chosen.area,
                        imageUrl: chosen.imageUrl,
                        images: chosen.images,
                        transportHint: chosen.area,
                        durationMin: 30,
                        recommendedPeriod: 'afternoon'
                    }, ...nextPlaces];
                }
                const dayPrefs = this._plan.dayRoutePrefs ?? {};
                const { routes, updatedPlaces } = optimizeTripRoutes(nextPlaces, this._plan.request.days, dayPrefs);
                this._routes = routes;
                const withHotels: TripPlan = {
                    ...this._plan,
                    updatedAt: new Date().toISOString(),
                    hotels: nextHotels,
                    places: updatedPlaces,
                    itinerary: buildItineraryFromRoutes(this._plan, routes, currentLang())
                };
                this.persistPlan(this.recalcFlightHotelBudget(withHotels));
                this.renderView(`[data-select-hotel-id="${hotelId}"]`);
                if (isNextSelected) {
                    showToast(t('toast.hotelSelected'), 'success');
                    void this.enrichHotelAddress(chosen.id);
                }
            }, { signal: this.getBindSignal() });
        });
    }
}
