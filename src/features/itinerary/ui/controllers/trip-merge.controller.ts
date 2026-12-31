import { currentLang, formatDateDdMmYyyy, t } from '../../../../core';
import type { TripPlace, TripPlan } from '../../../../core';
import { buildItineraryFromRoutes, getPlaceDays, optimizeTripRoutes } from '../../domain/route-optimizer';
import { resolveDayLocalTransit } from '../../domain/transit-buffer.helper';
import { formatTransportShortLabel, getSelectedLegTransport } from '../../../transport';
import { resolveValidCity } from '../../../trip-form';
import { calcDaysBetween, parseDisplayDate } from '../../../trip-form';
import type { ItineraryViewElement } from '../itinerary-view.element';

export class TripMergeMethods {
    recalcFlightHotelBudget(this: ItineraryViewElement, plan: TripPlan): TripPlan {
        const isEn = currentLang() === 'en';
        const guests = Math.max(1, (plan.request.adults || 1) + (plan.request.children || 0));
        const totalDays = Math.max(1, plan.request.days || 1);
        const nights = Math.max(1, (plan.request.days || 2) - 1);
        const rooms = Math.max(1, plan.request.hotelRooms || 1);
        const outFl = getSelectedLegTransport(plan, 'outbound');
        const retFl = getSelectedLegTransport(plan, 'return');
        const chosenHotels = plan.hotels.filter(h => h.selected);
        const nightUnit = isEn ? (nights === 1 ? 'night' : 'nights') : 'đêm';
        const roomUnit = isEn ? (rooms === 1 ? 'room' : 'rooms') : 'phòng';

        const calcHotelAmount = (h: TripPlan['hotels'][number]): number => {
            const nightly = Number(h.estimatedNightlyVnd || 0);
            if (nightly === 0 && Number(h.totalEstimatedVnd || 0) === 0) return 0;
            const stayNights = typeof h.stayNights === 'number' && h.stayNights >= 1 ? Math.round(h.stayNights) : nights;
            return nightly > 0 ? nightly * stayNights * rooms : Number(h.totalEstimatedVnd || 0);
        };
        const flightSum = (outFl ? Number(outFl.estimatedPriceVnd || 0) : 0) + (retFl ? Number(retFl.estimatedPriceVnd || 0) : 0);
        const hotelSum = chosenHotels.reduce((s, h) => s + calcHotelAmount(h), 0);
        const selectedPlaces = (plan.places || []).filter(p => p.selected);
        const placeDaysCount = (p: TripPlace) => Math.max(1, getPlaceDays(p, totalDays).length);
        const foodSum = selectedPlaces
            .filter(p => p.category === 'food')
            .reduce((s, p) => s + Math.max(0, Number(p.priceVnd || 0)) * guests * placeDaysCount(p), 0);
        const playSum = selectedPlaces
            .filter(p => p.category === 'play')
            .reduce((s, p) => s + Math.max(0, Number(p.priceVnd || 0)) * guests * placeDaysCount(p), 0);
        const routeByDay = new Map(this._routes.map(r => [r.day, r]));
        const dayByNum = new Map((plan.itinerary || []).map(d => [d.day, d]));
        const allDays = [...new Set([...dayByNum.keys(), ...routeByDay.keys()])];
        const transportSum = allDays.reduce(
            (sum, d) => sum + resolveDayLocalTransit(dayByNum.get(d), routeByDay.get(d), guests, 'group').rawTotalVnd,
            0
        );

        const nextItems = [
            {
                label: t('budget.itemFlights'),
                amountVnd: flightSum,
                subItems: [
                    ...(outFl ? [{ label: `${t('flight.departingLeg')}: ${formatTransportShortLabel(outFl)}`, amountVnd: Number(outFl.estimatedPriceVnd || 0) }] : []),
                    ...(retFl ? [{ label: `${t('flight.returnLeg')}: ${formatTransportShortLabel(retFl)}`, amountVnd: Number(retFl.estimatedPriceVnd || 0) }] : [])
                ]
            },
            {
                label: t('budget.itemHotel'),
                amountVnd: hotelSum,
                subItems: chosenHotels.map(h => {
                    const stayNights = typeof h.stayNights === 'number' && h.stayNights >= 1 ? Math.round(h.stayNights) : nights;
                    return {
                        label: `${h.name} (${stayNights} ${nightUnit} × ${rooms} ${roomUnit})`,
                        amountVnd: calcHotelAmount(h)
                    };
                })
            },
            { label: t('budget.itemFood'), amountVnd: foodSum },
            { label: t('budget.itemPlay'), amountVnd: playSum },
            { label: t('budget.itemTransport'), amountVnd: transportSum }
        ];
        const totalVnd = nextItems.reduce((sum, it) => sum + Number(it.amountVnd || 0), 0);
        return {
            ...plan,
            budget: {
                ...plan.budget,
                items: nextItems,
                totalVnd,
                perPersonVnd: Math.round(totalVnd / guests)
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
