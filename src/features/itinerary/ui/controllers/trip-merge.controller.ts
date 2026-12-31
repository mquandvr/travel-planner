import { currentLang, formatDateDdMmYyyy } from '../../../../core';
import type { TripPlan } from '../../../../core';
import { buildItineraryFromRoutes, optimizeTripRoutes } from '../../domain/route-optimizer';
import { buildUnifiedBudgetLedger } from '../../domain/budget-ledger.helper';
import { resolveValidCity } from '../../../trip-form';
import { calcDaysBetween, parseDisplayDate } from '../../../trip-form';
import type { ItineraryViewElement } from '../itinerary-view.element';

export class TripMergeMethods {
    recalcFlightHotelBudget(this: ItineraryViewElement, plan: TripPlan): TripPlan {
        const lang = currentLang();
        const isEn = lang === 'en';
        const ledger = buildUnifiedBudgetLedger(plan, this._routes, 'group', lang);
        const rooms = Math.max(1, Number(plan.request.hotelRooms || 1));
        const roomSuffix = `${rooms} ${isEn ? (rooms === 1 ? 'room' : 'rooms') : 'phòng'}`;
        const nextItems = ledger.groups.map(group => {
            const visibleLines = group.id === 'hotels'
                ? group.lines.filter(l => !l.isEmpty || l.statusBadge === 'included_combo' || l.statusBadge === 'booked')
                : group.lines.filter(l => !l.isEmpty);
            return {
                label: group.title,
                amountVnd: group.subtotalVnd,
                ...(visibleLines.length > 0
                    ? {
                        subItems: visibleLines.map(l => {
                            const detailPart = l.detail
                                ? (group.id === 'hotels' && !/room|phòng/i.test(l.detail) ? `${l.detail} · ${roomSuffix}` : l.detail)
                                : '';
                            return { label: detailPart ? `${l.label} (${detailPart})` : l.label, amountVnd: l.amountVnd };
                        })
                    }
                    : {})
            };
        });
        const totalVnd = ledger.summary.grandAvgVnd;
        return {
            ...plan,
            budget: {
                ...plan.budget,
                currency: plan.budget?.currency || 'VND',
                items: nextItems,
                totalVnd,
                perPersonVnd: ledger.summary.grandPerPersonAvgVnd
            }
        };
    }

    buildTripHeadline(this: ItineraryViewElement, days: number, destination: string): string {
        return currentLang() === 'en'
            ? `${days}-Day ${destination} Itinerary`
            : `Hành trình ${days} ngày khám phá ${destination}`;
    }

    buildTripSummary(this: ItineraryViewElement, req: TripPlan['request']): string {
        const guests = Math.max(1, (req.adults || 0) + (req.children || 0));
        const dep = formatDateDdMmYyyy(req.departDate);
        const ret = formatDateDdMmYyyy(req.returnDate);
        return currentLang() === 'en'
            ? `${req.origin} → ${req.destination} · ${req.days} days, ${guests} guests (${dep} — ${ret})`
            : `${req.origin} → ${req.destination} · ${req.days} ngày, ${guests} khách (${dep} — ${ret})`;
    }

    mergeInlineInputsIntoPlan(this: ItineraryViewElement, base: TripPlan): TripPlan {
        const origEl = this.querySelector<HTMLInputElement>('#tp-inline-origin');
        const destEl = this.querySelector<HTMLInputElement>('#tp-inline-dest');
        if (!origEl && !destEl) return base;
        const nextOrigin = resolveValidCity(origEl?.value || '', base.request.origin, currentLang());
        const nextDest = resolveValidCity(destEl?.value || '', base.request.destination, currentLang());
        const depDisp = this.querySelector<HTMLInputElement>('#tp-inline-depart-display')?.value.trim() || '';
        const retDisp = this.querySelector<HTMLInputElement>('#tp-inline-return-display')?.value.trim() || '';
        const departInput = parseDisplayDate(depDisp) || this.querySelector<HTMLInputElement>('#tp-inline-depart')?.value.trim() || base.request.departDate;
        const returnInput = parseDisplayDate(retDisp) || this.querySelector<HTMLInputElement>('#tp-inline-return')?.value.trim() || base.request.returnDate;
        const rawDays = calcDaysBetween(departInput, returnInput);
        const days = rawDays >= 1 ? Math.min(14, rawDays) : base.request.days;
        const adults = Math.max(1, Math.min(12, Number(this.querySelector<HTMLInputElement>('#tp-inline-adults')?.value || base.request.adults || 2)));
        const children = Math.max(0, Math.min(8, Number(this.querySelector<HTMLInputElement>('#tp-inline-children')?.value ?? base.request.children ?? 0)));
        const hasRouteChanged = nextOrigin.trim().toLowerCase() !== base.request.origin.trim().toLowerCase()
            || nextDest.trim().toLowerCase() !== base.request.destination.trim().toLowerCase();
        const nextDepart = rawDays >= 1 ? departInput : base.request.departDate;
        const nextReturn = rawDays >= 1 ? returnInput : base.request.returnDate;
        const hasDatesChanged = days !== base.request.days || nextDepart !== base.request.departDate || nextReturn !== base.request.returnDate;
        const prevGuests = Math.max(1, (base.request.adults || 0) + (base.request.children || 0));
        const nextGuests = Math.max(1, adults + children);
        const hasGuestsChanged = nextGuests !== prevGuests;
        const nextRequest: TripPlan['request'] = {
            ...base.request,
            origin: nextOrigin,
            destination: nextDest,
            departDate: nextDepart,
            returnDate: nextReturn,
            days,
            adults,
            children
        };
        let nextPlan: TripPlan = {
            ...base,
            id: hasRouteChanged ? `trip-${Date.now()}` : base.id,
            headline: this.buildTripHeadline(days, nextDest),
            summary: this.buildTripSummary(nextRequest),
            updatedAt: new Date().toISOString(),
            request: nextRequest
        };
        if (hasDatesChanged || hasGuestsChanged) {
            const rooms = Math.max(1, Number(base.request.hotelRooms || 1));
            const startMs = Date.parse(`${nextDepart}T00:00:00Z`);
            const nextNights = Math.max(1, days - 1);
            const guestRatio = nextGuests / prevGuests;
            const dayRatio = days / Math.max(1, base.request.days);
            const nextFlights = hasGuestsChanged
                ? base.flights.map(f => ({ ...f, estimatedPriceVnd: Math.round(f.estimatedPriceVnd * guestRatio) }))
                : base.flights;
            const nextReturnFlights = hasGuestsChanged
                ? (base.returnFlights || []).map(f => ({ ...f, estimatedPriceVnd: Math.round(f.estimatedPriceVnd * guestRatio) }))
                : (base.returnFlights || []);
            const nextTrains = hasGuestsChanged
                ? (base.trains || []).map(tr => ({ ...tr, estimatedPriceVnd: Math.round(tr.estimatedPriceVnd * guestRatio) }))
                : (base.trains || []);
            const nextReturnTrains = hasGuestsChanged
                ? (base.returnTrains || []).map(tr => ({ ...tr, estimatedPriceVnd: Math.round(tr.estimatedPriceVnd * guestRatio) }))
                : (base.returnTrains || []);
            const nextHotels = base.hotels.map(h => ({
                ...h,
                totalEstimatedVnd: h.estimatedNightlyVnd > 0 ? h.estimatedNightlyVnd * nextNights * rooms : h.totalEstimatedVnd
            }));
            const scaledBudgetItems = (base.budget.items || []).map(item => {
                if (/máy bay|flight|vé bay|khách sạn|hotel|lưu trú|stay/i.test(item.label)) return item;
                const scaled = Math.round(item.amountVnd * dayRatio * guestRatio);
                return /di chuyển|transport/i.test(item.label)
                    ? { ...item, amountVnd: Math.ceil(scaled / 100000) * 100000 }
                    : { ...item, amountVnd: scaled };
            });
            let nextPlaces = this.getPlaces();
            let nextItinerary = base.itinerary;
            if (hasDatesChanged) {
                const prevLastDay = Math.max(1, base.request.days || 1);
                const clampedPlaces = nextPlaces.map(p => {
                    const isReturnAirport = p.category === 'airport' && (
                        p.id.includes('return')
                        || p.day === prevLastDay
                        || (Array.isArray(p.days) && p.days.includes(prevLastDay))
                    );
                    if (isReturnAirport) {
                        return { ...p, day: days, days: p.selected ? [days] : [] };
                    }
                    const nextDay = Math.min(days, Math.max(1, p.day || 1));
                    const nextDays = Array.isArray(p.days)
                        ? [...new Set(p.days.map(d => Math.min(days, Math.max(1, d))))].sort((a, b) => a - b)
                        : (p.selected ? [nextDay] : []);
                    return { ...p, day: nextDays[0] || nextDay, days: p.selected ? nextDays : [] };
                });
                const { routes, updatedPlaces } = optimizeTripRoutes(clampedPlaces, days, base.dayRoutePrefs || {});
                this._routes = routes;
                nextPlaces = updatedPlaces;
                const draftForItin: TripPlan = { ...nextPlan, hotels: nextHotels, places: updatedPlaces };
                nextItinerary = buildItineraryFromRoutes(draftForItin, routes, currentLang()).map((d, idx) => ({
                    ...d,
                    date: Number.isFinite(startMs) ? new Date(startMs + idx * 86400000).toISOString().slice(0, 10) : d.date
                }));
            }
            nextPlan = this.recalcFlightHotelBudget({
                ...nextPlan,
                flights: nextFlights,
                returnFlights: nextReturnFlights,
                trains: nextTrains,
                returnTrains: nextReturnTrains,
                hotels: nextHotels,
                places: nextPlaces,
                itinerary: nextItinerary,
                budget: { ...base.budget, items: scaledBudgetItems }
            });
        }
        return nextPlan;
    }
}
