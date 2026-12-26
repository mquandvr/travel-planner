import { currentLang, t, applyFieldErrors, clearAllFormErrors, type FieldErrorSpec } from '../../../../core';
import type { TripPlan } from '../../../../core';
import { buildItineraryFromRoutes, optimizeTripRoutes } from '../../domain/route-optimizer';
import { findCityEntry, resolveValidCity } from '../../../trip-form';
import { calcDaysBetween, parseDisplayDate } from '../../../trip-form';
import { showToast } from '../../../notifications';
import type { ItineraryViewElement } from '../itinerary-view.element';

export class TripEditMethods {
    applyInlineTripEdit(this: ItineraryViewElement): boolean {
        if (!this._plan) return false;
        const inlineForm = this.querySelector<HTMLFormElement>('#tp-inline-trip-form');
        const origEl = this.querySelector<HTMLInputElement>('#tp-inline-origin');
        const destEl = this.querySelector<HTMLInputElement>('#tp-inline-dest');
        const depDispEl = this.querySelector<HTMLInputElement>('#tp-inline-depart-display');
        const retDispEl = this.querySelector<HTMLInputElement>('#tp-inline-return-display');
        const adultsEl = this.querySelector<HTMLInputElement>('#tp-inline-adults');
        const childrenEl = this.querySelector<HTMLInputElement>('#tp-inline-children');

        const rawOrigin = origEl?.value.trim() || '';
        const rawDest = destEl?.value.trim() || '';
        const depDisp = depDispEl?.value.trim() || '';
        const retDisp = retDispEl?.value.trim() || '';
        const parsedDep = parseDisplayDate(depDisp) || this.querySelector<HTMLInputElement>('#tp-inline-depart')?.value.trim() || '';
        const parsedRet = parseDisplayDate(retDisp) || this.querySelector<HTMLInputElement>('#tp-inline-return')?.value.trim() || '';
        const rawAdults = adultsEl?.value.trim() ?? '';
        const parsedAdults = Number(rawAdults);

        const fieldErrors: FieldErrorSpec[] = [];
        if (!rawOrigin) {
            fieldErrors.push({ el: origEl, message: t('form.errOrigin') });
        }
        if (!rawDest) {
            fieldErrors.push({ el: destEl, message: t('form.errDestination') });
        }
        if (!depDisp || !parsedDep) {
            fieldErrors.push({ el: depDispEl, message: t('form.errDateFormat') });
        }
        if (!retDisp || !parsedRet) {
            fieldErrors.push({ el: retDispEl, message: t('form.errDateFormat') });
        } else if (parsedDep && calcDaysBetween(parsedDep, parsedRet) < 1) {
            fieldErrors.push({ el: retDispEl, message: t('res.inlineInvalidDate') });
        }
        if (!rawAdults || !Number.isFinite(parsedAdults) || parsedAdults < 1) {
            fieldErrors.push({ el: adultsEl, message: t('form.errAdults') });
        }

        if (fieldErrors.length > 0) {
            if (inlineForm) {
                applyFieldErrors(inlineForm, fieldErrors, { shouldScroll: true, shouldFocus: true });
            }
            showToast(t('toast.formInvalid'), 'warn');
            return false;
        }
        if (inlineForm) clearAllFormErrors(inlineForm);
        this._isEditingTripBar = false;

        const nextOrigin = resolveValidCity(rawOrigin, this._plan.request.origin, currentLang());
        const nextDest = resolveValidCity(rawDest, this._plan.request.destination, currentLang());
        const departInput = parsedDep || this._plan.request.departDate;
        const returnInput = parsedRet || this._plan.request.returnDate;
        const adults = Math.max(1, Math.min(12, Math.round(parsedAdults)));
        const children = Math.max(0, Math.min(8, Math.round(Number(childrenEl?.value ?? 0) || 0)));

        const nextDays = calcDaysBetween(departInput, returnInput);
        if (!departInput || !returnInput || nextDays < 1) {
            if (inlineForm) {
                applyFieldErrors(inlineForm, [{ el: retDispEl, message: t('res.inlineInvalidDate') }], { shouldScroll: true, shouldFocus: true });
            }
            showToast(t('res.inlineInvalidDate'), 'warn');
            return false;
        }
        this._inlineCal = { ...this._inlineCal, isOpen: false };

        const sameCity = (a: string, b: string): boolean => {
            const ca = findCityEntry(a);
            const cb = findCityEntry(b);
            if (ca && cb) return ca.vi === cb.vi;
            return a.trim().toLowerCase() === b.trim().toLowerCase();
        };

        const hasRouteChanged = !sameCity(nextOrigin, this._plan.request.origin)
            || !sameCity(nextDest, this._plan.request.destination);

        const nextRequest = {
            ...this._plan.request,
            origin: nextOrigin,
            destination: nextDest,
            departDate: departInput,
            returnDate: returnInput,
            days: Math.min(14, nextDays),
            adults,
            children,
            lang: currentLang()
        };

        if (hasRouteChanged) {
            this.dispatchEvent(new CustomEvent('tp:submit-trip', { bubbles: true, detail: nextRequest }));
            return true;
        }

        const startMs = Date.parse(`${departInput}T00:00:00Z`);
        const nextNights = Math.max(1, nextRequest.days - 1);
        const prevGuests = Math.max(1, this._plan.request.adults + this._plan.request.children);
        const nextGuests = Math.max(1, adults + children);
        const guestRatio = nextGuests / prevGuests;

        const nextFlights = this._plan.flights.map(f => ({
            ...f,
            estimatedPriceVnd: Math.round(f.estimatedPriceVnd * guestRatio)
        }));
        const nextReturnFlights = (this._plan.returnFlights || []).map(f => ({
            ...f,
            estimatedPriceVnd: Math.round(f.estimatedPriceVnd * guestRatio)
        }));
        const nextTrains = (this._plan.trains || []).map(tr => ({
            ...tr,
            estimatedPriceVnd: Math.round(tr.estimatedPriceVnd * guestRatio)
        }));
        const nextReturnTrains = (this._plan.returnTrains || []).map(tr => ({
            ...tr,
            estimatedPriceVnd: Math.round(tr.estimatedPriceVnd * guestRatio)
        }));
        const rooms = Math.max(1, Number(this._plan.request.hotelRooms || 1));
        const nextHotels = this._plan.hotels.map(h => ({
            ...h,
            totalEstimatedVnd: h.estimatedNightlyVnd > 0 ? h.estimatedNightlyVnd * nextNights * rooms : h.totalEstimatedVnd
        }));

        const dayRatio = nextRequest.days / Math.max(1, this._plan.request.days);
        const scaledBudgetItems = (this._plan.budget.items || []).map(item => {
            if (/máy bay|flight|vé bay|khách sạn|hotel|lưu trú|stay/i.test(item.label)) return item;
            const scaled = Math.round(item.amountVnd * dayRatio * guestRatio);
            return /di chuyển|transport/i.test(item.label)
                ? { ...item, amountVnd: Math.ceil(scaled / 100000) * 100000 }
                : { ...item, amountVnd: scaled };
        });

        const prevLastDay = Math.max(1, this._plan.request.days || 1);
        const clampedPlaces = this.getPlaces().map(p => {
            const isReturnAirport = p.category === 'airport' && (
                p.id.includes('return')
                || p.day === prevLastDay
                || (Array.isArray(p.days) && p.days.includes(prevLastDay))
            );
            if (isReturnAirport) {
                return {
                    ...p,
                    day: nextRequest.days,
                    days: p.selected ? [nextRequest.days] : []
                };
            }
            const nextDay = Math.min(nextRequest.days, Math.max(1, p.day || 1));
            const clampedDays = Array.isArray(p.days)
                ? [...new Set(p.days.map(d => Math.min(nextRequest.days, Math.max(1, d))))].sort((a, b) => a - b)
                : (p.selected ? [nextDay] : []);
            return {
                ...p,
                day: clampedDays[0] || nextDay,
                days: p.selected ? clampedDays : []
            };
        });
        const { routes, updatedPlaces } = optimizeTripRoutes(clampedPlaces, nextRequest.days, this._plan.dayRoutePrefs || {});
        this._routes = routes;
        const basePlan: TripPlan = {
            ...this._plan,
            headline: this.buildTripHeadline(nextRequest.days, nextRequest.destination),
            summary: this.buildTripSummary(nextRequest),
            updatedAt: new Date().toISOString(),
            request: nextRequest,
            flights: nextFlights,
            returnFlights: nextReturnFlights,
            trains: nextTrains,
            returnTrains: nextReturnTrains,
            hotels: nextHotels,
            places: updatedPlaces,
            budget: { ...this._plan.budget, items: scaledBudgetItems }
        };
        const syncedItinerary = buildItineraryFromRoutes(basePlan, routes, currentLang()).map((d, idx) => ({
            ...d,
            date: Number.isFinite(startMs) ? new Date(startMs + idx * 86400000).toISOString().slice(0, 10) : d.date
        }));
        const updated = this.recalcFlightHotelBudget({
            ...basePlan,
            itinerary: syncedItinerary
        });

        const toastMsg = `${t('res.inlineUpdated')} (${nextRequest.days} ${t('res.metaDays')} · ${nextGuests} ${t('res.metaGuests')})`;
        this.dispatchEvent(new CustomEvent('tp:inline-loading-update', {
            bubbles: true,
            detail: { plan: updated, toastMsg }
        }));
        return true;
    }
}
