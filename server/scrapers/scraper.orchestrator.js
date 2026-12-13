'use strict';

const { buildDemoResearch, buildDemoPlan } = require('../demo-data');
const { parseNotebookDossier } = require('../notebook-parser');
const { scrapeFlights } = require('./flights.scraper');
const { scrapeHotelsAndImages } = require('./hotels.scraper');
const { scrapeFoodAndAttractions } = require('./places.scraper');
const { translateListToVi } = require('./translate.helper');

async function scrapeFullTrip(input) {
    const started = Date.now();
    const origin = String(input?.origin || '').trim();
    const destination = String(input?.destination || '').trim();
    if (!origin || !destination) {
        return {
            ok: false,
            code: 'INVALID_INPUT',
            error: 'Origin and destination are required.',
            plan: null,
            report: null
        };
    }

    const days = Math.max(1, Math.min(14, Number(input.days || 3)));
    const nights = Math.max(1, days - 1);
    const totalGuests = Math.max(1, Number(input.adults || 2) + Number(input.children || 0));
    const rooms = Math.max(1, Math.ceil(totalGuests / 2));

    const parsed = parseNotebookDossier(input.notebookNotes, input);
    const baseResearch = buildDemoResearch(input);
    const plan = buildDemoPlan(input, baseResearch);

    const [flSettled, htSettled, plSettled] = await Promise.allSettled([
        scrapeFlights(input, plan.flights, false),
        scrapeHotelsAndImages(input, plan.hotels, parsed?.hotels || [], nights, rooms),
        scrapeFoodAndAttractions(input, plan.places, parsed)
    ]);

    const flRes = flSettled.status === 'fulfilled' ? flSettled.value : { ok: false, status: 'error', flights: [], count: 0, ms: 0, error: 'FLIGHT_SCRAPER_CRASHED' };
    const htRes = htSettled.status === 'fulfilled' ? htSettled.value : { ok: false, status: 'error', hotels: [], count: 0, imageCount: 0, ms: 0, error: 'HOTEL_SCRAPER_CRASHED' };
    const plRes = plSettled.status === 'fulfilled' ? plSettled.value : { ok: false, status: 'error', places: [], foodCount: 0, playCount: 0, enrichedGeoCount: 0, enrichedImgCount: 0, ms: 0, error: 'PLACES_SCRAPER_CRASHED' };

    const report = {
        totalMs: Date.now() - started,
        stages: {
            flights: { ok: flRes.ok, count: flRes.count, ms: flRes.ms, error: flRes.error },
            hotels: { ok: htRes.ok, count: htRes.count, imageCount: htRes.imageCount, ms: htRes.ms, error: htRes.error },
            food: { ok: plRes.ok && plRes.foodCount > 0, count: plRes.foodCount, ms: plRes.ms, error: plRes.error },
            attractions: { ok: plRes.ok && plRes.playCount > 0, count: plRes.playCount, ms: plRes.ms, error: plRes.error },
            images: { ok: htRes.imageCount > 0 || plRes.enrichedImgCount > 0, count: htRes.imageCount + plRes.enrichedImgCount, ms: Math.max(htRes.ms, plRes.ms) }
        }
    };

    if (!flRes.ok || !htRes.ok || !plRes.ok) {
        const failedParts = [];
        if (!flRes.ok) failedParts.push(`flights(${flRes.error})`);
        if (!htRes.ok) failedParts.push(`hotels(${htRes.error})`);
        if (!plRes.ok) failedParts.push(`places(${plRes.error})`);
        return {
            ok: false,
            code: 'SCRAPE_INCOMPLETE',
            error: `Failed to scrape required data: ${failedParts.join(', ')}`,
            plan: null,
            report
        };
    }

    plan.mode = 'live';
    plan.flights = flRes.flights;
    plan.returnFlights = flRes.returnFlights || [];
    plan.hotels = htRes.hotels;

    const totalDays = Math.max(1, Number(input.days || plan.request?.days || 4));
    const isEnLang = input.lang === 'en';
    const basePlaces = (plRes.places || []).map(p => ({
        ...p,
        selected: p.category === 'airport' || p.category === 'hotel' ? Boolean(p.selected) : false
    }));
    const arriveAirport = basePlaces.find(p => p.category === 'airport');
    const hasReturnAirport = basePlaces.some(p => p.category === 'airport' && p.day === totalDays && totalDays >= 2);
    if (arriveAirport && totalDays >= 2 && !hasReturnAirport) {
        const retFl = plan.returnFlights[0];
        basePlaces.push({
            ...arriveAirport,
            id: 'pl-airport-return',
            name: isEnLang
                ? `${arriveAirport.name} — Return Flight`
                : `${arriveAirport.name} — Chiều về`,
            day: totalDays,
            selected: true,
            recommendedPeriod: 'afternoon',
            priceNote: isEnLang ? 'Return Flight' : 'Bay về',
            highlight: retFl
                ? (isEnLang ? `Return ${retFl.airline} (${retFl.departureTime} → ${retFl.arrivalTime})` : `Chuyến về ${retFl.airline} (${retFl.departureTime} → ${retFl.arrivalTime})`)
                : arriveAirport.highlight
        });
    }
    plan.places = basePlaces;

    if (flRes.googleFlightsUrl) {
        plan.sources = [
            { title: `Google Flights — ${flRes.origCode} → ${flRes.destCode}`, url: flRes.googleFlightsUrl, source: 'Google Flights' },
            ...(plan.sources || []).filter(s => s.source !== 'Google Flights')
        ];
    }

    if (parsed) {
        const isVi = input.lang !== 'en';
        if (parsed.packing.length > 0 && plan.guide) {
            plan.guide.clothingTips = isVi ? await translateListToVi(parsed.packing) : parsed.packing;
        }
        if (parsed.localNotes.length > 0 && plan.guide) {
            plan.guide.localTips = isVi ? await translateListToVi(parsed.localNotes) : parsed.localNotes;
        }
        if (parsed.embassy && plan.guide) {
            plan.guide.embassy = { ...(plan.guide.embassy || {}), ...parsed.embassy };
        }
    }

    if (plan.flights[0] && plan.hotels[0] && plan.budget?.items?.length >= 2) {
        const isEn = input.lang === 'en';
        const outFl = plan.flights[0];
        const retFl = plan.returnFlights[0] || null;
        const flightSum = Number(outFl.estimatedPriceVnd || 0) + Number(retFl?.estimatedPriceVnd || 0);
        plan.budget.items[0].amountVnd = flightSum;
        plan.budget.items[0].subItems = [
            { label: `${isEn ? 'Outbound' : 'Chiều đi'}: ${outFl.airline} (${outFl.departureTime})`, amountVnd: Number(outFl.estimatedPriceVnd || 0) },
            ...(retFl ? [{ label: `${isEn ? 'Return' : 'Chiều về'}: ${retFl.airline} (${retFl.departureTime})`, amountVnd: Number(retFl.estimatedPriceVnd || 0) }] : [])
        ];
        plan.budget.items[1].amountVnd = plan.hotels[0].totalEstimatedVnd;
        plan.budget.items[1].subItems = [
            { label: `${plan.hotels[0].name} (${nights} ${isEn ? 'nights' : 'đêm'} × ${rooms} ${isEn ? 'room' : 'phòng'})`, amountVnd: plan.hotels[0].totalEstimatedVnd }
        ];
        for (const item of plan.budget.items) {
            if (/di chuyển|transport/i.test(String(item.label || ''))) {
                item.amountVnd = Math.ceil(Number(item.amountVnd || 0) / 100000) * 100000;
            }
        }
        plan.budget.totalVnd = plan.budget.items.reduce((s, it) => s + Number(it.amountVnd || 0), 0);
        plan.budget.perPersonVnd = Math.round(plan.budget.totalVnd / totalGuests);
    }

    return { ok: true, code: 'OK', error: '', plan, report };
}

module.exports = { scrapeFullTrip };
