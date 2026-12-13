'use strict';

const { fetchFreeFlightOptions } = require('../flights.service');

async function scrapeFlights(input, fallbackFlights = [], refresh = false) {
    const started = Date.now();
    try {
        const res = await fetchFreeFlightOptions(input, fallbackFlights, refresh);
        const list = Array.isArray(res?.flights) ? res.flights : [];
        const returnList = Array.isArray(res?.returnFlights) ? res.returnFlights : [];
        return {
            ok: list.length > 0,
            status: list.length > 0 ? 'ok' : 'error',
            source: res.source || 'google-flights',
            origCode: res.origCode,
            destCode: res.destCode,
            googleFlightsUrl: res.googleFlightsUrl,
            tripComUrl: res.tripComUrl,
            flights: list,
            returnFlights: returnList,
            count: list.length,
            ms: Date.now() - started,
            error: list.length > 0 ? '' : 'NO_FLIGHTS_FOUND'
        };
    } catch (err) {
        return {
            ok: false,
            status: 'error',
            source: 'google-flights',
            flights: [],
            count: 0,
            ms: Date.now() - started,
            error: err instanceof Error ? err.message : 'FLIGHT_SCRAPE_FAILED'
        };
    }
}

module.exports = { scrapeFlights };
