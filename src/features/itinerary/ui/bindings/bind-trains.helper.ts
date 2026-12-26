import { currentLang, t } from '../../../../core';
import type { FlightOption, TripPlace, TripPlan } from '../../../../core';
import { buildItineraryFromRoutes, optimizeTripRoutes } from '../../domain/route-optimizer';
import {
    DEFAULT_TRAIN_FILTER,
    type FlightLegTab,
    type TrainSeatClassFilter,
    type TrainSortMode,
    type TrainTimeFilter,
    type TrainTypeFilter
} from '../../../transport';
import { showToast } from '../../../notifications';
import type { ItineraryViewElement } from '../itinerary-view.element';

export function syncTrainStationPlace(plan: TripPlan, places: TripPlace[]): TripPlace[] {
    const outTrain = (plan.trains || []).find(tr => tr.selected) || null;
    const retTrain = (plan.returnTrains || []).find(tr => tr.selected) || null;
    const days = Math.max(1, plan.request.days || 1);
    const stationDays: number[] = [];
    if (outTrain) stationDays.push(1);
    if (retTrain && !stationDays.includes(days)) stationDays.push(days);

    const existingIdx = places.findIndex(p => p.id === 'pl-station-dest');
    if (stationDays.length === 0) {
        if (existingIdx === -1) return places;
        return places.filter(p => p.id !== 'pl-station-dest');
    }

    const refTrain: FlightOption = outTrain || retTrain!;
    const isDestFromOut = Boolean(outTrain);
    const stationName = isDestFromOut
        ? (refTrain.arrivalStation || `${plan.request.destination} Station`)
        : (refTrain.departureStation || `${plan.request.destination} Station`);
    const lat = isDestFromOut
        ? (refTrain.stationLat ?? refTrain.lat)
        : (refTrain.departureStationLat ?? refTrain.stationLat ?? refTrain.lat);
    const lng = isDestFromOut
        ? (refTrain.stationLng ?? refTrain.lng)
        : (refTrain.departureStationLng ?? refTrain.stationLng ?? refTrain.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return places;

    const isEn = currentLang() === 'en';
    const noteParts: string[] = [];
    if (outTrain) {
        noteParts.push(isEn
            ? `Arrive ${outTrain.arrivalTime} (${outTrain.trainCode || outTrain.airline} from ${outTrain.departureStation || plan.request.origin} at ${outTrain.departureTime})`
            : `Đến ga ${outTrain.arrivalTime} (${outTrain.trainCode || outTrain.airline} xuất phát ${outTrain.departureStation || plan.request.origin} lúc ${outTrain.departureTime})`);
    }
    if (retTrain) {
        noteParts.push(isEn
            ? `Depart ${retTrain.departureTime} (${retTrain.trainCode || retTrain.airline} → ${retTrain.arrivalStation || plan.request.origin})`
            : `Khởi hành ${retTrain.departureTime} (${retTrain.trainCode || retTrain.airline} → ${retTrain.arrivalStation || plan.request.origin})`);
    }

    const stationPlace: TripPlace = {
        id: 'pl-station-dest',
        name: stationName,
        category: 'station',
        address: stationName,
        area: plan.request.destination,
        lat: lat!,
        lng: lng!,
        priceVnd: 0,
        priceNote: isEn ? 'Rail station' : 'Ga tàu hỏa',
        highlight: noteParts.join(' · '),
        openHours: '24/7',
        transportHint: isEn ? 'Taxi / City bus from station' : 'Taxi / Xe buýt từ nhà ga',
        durationMin: 30,
        recommendedPeriod: outTrain ? 'morning' : 'afternoon',
        selected: true,
        day: stationDays[0],
        days: stationDays
    };

    if (existingIdx >= 0) {
        return places.map((p, idx) => (idx === existingIdx ? stationPlace : p));
    }
    return [stationPlace, ...places];
}

export function bindTrainInteractions(view: ItineraryViewElement): void {
    const root = view.getBindRoot();
    root.querySelectorAll<HTMLButtonElement>('[data-train-type]').forEach(btn => {
        btn.addEventListener('click', () => {
            const trainType = btn.dataset.trainType as TrainTypeFilter | undefined;
            if (!trainType) return;
            view._trainFilter = { ...view._trainFilter, trainType };
            view.renderView(`[data-train-type="${trainType}"]`, false, 'active');
        }, { signal: view.getBindSignal() });
    });

    root.querySelector<HTMLSelectElement>('#tp-train-seat-select')?.addEventListener('change', e => {
        const seatClass = ((e.target as HTMLSelectElement).value || 'all') as TrainSeatClassFilter;
        view._trainFilter = { ...view._trainFilter, seatClass };
        view.renderView('#tp-train-seat-select', false, 'active');
    }, { signal: view.getBindSignal() });

    root.querySelector<HTMLSelectElement>('#tp-train-time-select')?.addEventListener('change', e => {
        const timeWindow = ((e.target as HTMLSelectElement).value || 'all') as TrainTimeFilter;
        view._trainFilter = { ...view._trainFilter, timeWindow };
        view.renderView('#tp-train-time-select', false, 'active');
    }, { signal: view.getBindSignal() });

    root.querySelectorAll<HTMLButtonElement>('[data-train-sort]').forEach(btn => {
        btn.addEventListener('click', () => {
            const sort = btn.dataset.trainSort as TrainSortMode | undefined;
            if (!sort) return;
            view._trainFilter = { ...view._trainFilter, sort };
            view.renderView(`[data-train-sort="${sort}"]`, false, 'active');
        }, { signal: view.getBindSignal() });
    });

    root.querySelector('#btn-train-reset-filter')?.addEventListener('click', () => {
        view._trainFilter = { ...DEFAULT_TRAIN_FILTER };
        view.renderView(undefined, false, 'active');
    }, { signal: view.getBindSignal() });

    root.querySelector('#btn-close-train-map')?.addEventListener('click', () => {
        view._focusedTrainId = null;
        view.renderView(undefined, false, 'active');
    }, { signal: view.getBindSignal() });

    root.querySelectorAll<HTMLElement>('[data-train-focus-id]').forEach(el => {
        const handleFocus = (e: Event) => {
            const target = e.target as HTMLElement | null;
            if (target?.closest('button[data-select-train-id], button[data-expand-flight-id], a')) return;
            const id = el.dataset.trainFocusId || null;
            if (!id) return;
            view._focusedTrainId = id;
            view.renderView(undefined, false, 'active');
            view.querySelector('#tp-train-map-preview')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        };
        el.addEventListener('click', handleFocus, { signal: view.getBindSignal() });
        if (el.tagName !== 'BUTTON') {
            el.addEventListener('keydown', e => {
                if ((e as KeyboardEvent).key === 'Enter' || (e as KeyboardEvent).key === ' ') {
                    e.preventDefault();
                    handleFocus(e);
                }
            }, { signal: view.getBindSignal() });
        }
    });

    root.querySelectorAll<HTMLButtonElement>('[data-select-train-id]').forEach(btn => {
        btn.addEventListener('click', e => {
            e.stopPropagation();
            if (!view._plan) return;
            const trainId = btn.dataset.selectTrainId;
            const leg = (btn.dataset.selectTrainLeg as FlightLegTab | undefined) || view._activeFlightLeg;
            const hasRet = (view._plan.returnTrains || []).length > 0 || (view._plan.returnFlights || []).length > 0;
            const isRet = leg === 'return' && hasRet;
            const targetList = isRet ? (view._plan.returnTrains || []) : (view._plan.trains || []);
            const isCurrentlySelected = Boolean(targetList.find(tr => tr.id === trainId)?.selected);

            const nextTrains = isRet
                ? (view._plan.trains || [])
                : (view._plan.trains || []).map(tr => ({ ...tr, selected: tr.id === trainId ? !isCurrentlySelected : false }));
            const nextReturnTrains = isRet
                ? (view._plan.returnTrains || []).map(tr => ({ ...tr, selected: tr.id === trainId ? !isCurrentlySelected : false }))
                : (view._plan.returnTrains || []);
            const nextFlights = !isRet && !isCurrentlySelected
                ? view._plan.flights.map(f => ({ ...f, selected: false }))
                : view._plan.flights;
            const nextReturnFlights = isRet && !isCurrentlySelected
                ? (view._plan.returnFlights || []).map(f => ({ ...f, selected: false }))
                : view._plan.returnFlights;

            const draftPlan: TripPlan = {
                ...view._plan,
                updatedAt: new Date().toISOString(),
                flights: nextFlights,
                returnFlights: nextReturnFlights,
                trains: nextTrains,
                returnTrains: nextReturnTrains
            };
            const syncedPlaces = syncTrainStationPlace(draftPlan, view.getPlaces());
            const { routes, updatedPlaces } = optimizeTripRoutes(syncedPlaces, draftPlan.request.days, draftPlan.dayRoutePrefs || {});
            view._routes = routes;
            const withPlaces: TripPlan = { ...draftPlan, places: updatedPlaces };
            const nextItinerary = routes.length > 0
                ? buildItineraryFromRoutes(withPlaces, routes, currentLang())
                : withPlaces.itinerary;
            const updated = view.recalcFlightHotelBudget({ ...withPlaces, itinerary: nextItinerary });
            view.persistPlan(updated);

            const hasRetSelected = nextReturnTrains.some(tr => tr.selected) || (nextReturnFlights || []).some(f => f.selected);
            const shouldAutoSwitchRet = !isRet && !isCurrentlySelected && hasRet && !hasRetSelected;
            if (shouldAutoSwitchRet) {
                view._activeFlightLeg = 'return';
                view._expandedFlightId = null;
                view.renderView('[data-flight-leg="return"]');
                showToast(t('train.pickedOutboundNext'), 'success');
            } else {
                view.renderView(`[data-select-train-id="${trainId}"]`);
                if (!isCurrentlySelected) showToast(t('toast.trainSelected'), 'success');
            }
        }, { signal: view.getBindSignal() });
    });
}
