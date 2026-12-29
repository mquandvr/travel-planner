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
    const dateDiffNights = input.departDate && input.returnDate
        ? Math.round((Date.parse(`${input.returnDate}T00:00:00Z`) - Date.parse(`${input.departDate}T00:00:00Z`)) / 86400000)
        : NaN;
    const nights = Number.isFinite(dateDiffNights) && dateDiffNights >= 1 ? dateDiffNights : Math.max(1, days - 1);
    const totalGuests = Math.max(1, Number(input.adults || 2) + Number(input.children || 0));
    const rooms = Math.max(1, Math.ceil(totalGuests / 2));

    const parsed = parseNotebookDossier(input.notebookNotes, input);
    const baseResearch = buildDemoResearch(input);
    const plan = buildDemoPlan(input, baseResearch);

    const [flSettled, htSettled, plSettled] = await Promise.allSettled([
        scrapeFlights(input, plan.flights, true),
        scrapeHotelsAndImages(input, plan.hotels, parsed?.hotels || [], nights, rooms, true),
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
    plan.flights = flRes.flights.map(f => ({ ...f, selected: false }));
    plan.returnFlights = (flRes.returnFlights || []).map(f => ({ ...f, selected: false }));
    plan.hotels = htRes.hotels.map(h => ({ ...h, selected: false }));

    const totalDays = Math.max(1, Number(input.days || plan.request?.days || 4));
    let pickedAirport = false;
    let pickedHotel = false;
    plan.places = (plRes.places || []).map(p => {
        if (p.category === 'airport' && !pickedAirport) {
            pickedAirport = true;
            return { ...p, selected: true, day: totalDays, days: [totalDays] };
        }
        if (p.category === 'hotel' && !pickedHotel) {
            pickedHotel = true;
            return { ...p, selected: true, day: 1, days: [1] };
        }
        return { ...p, selected: false, days: [] };
    });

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

    if (plan.budget?.items?.length >= 2) {
        for (const item of plan.budget.items) {
            item.amountVnd = 0;
            item.subItems = [];
        }
        plan.budget.totalVnd = 0;
        plan.budget.perPersonVnd = 0;
    }

    return { ok: true, code: 'OK', error: '', plan, report };
}

module.exports = { scrapeFullTrip };
