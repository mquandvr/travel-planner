'use strict';

const GEO_CACHE = new Map();
const WIKI_CACHE = new Map();

async function fetchJsonTimed(url, timeoutMs = 2400) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const res = await fetch(url, {
            headers: { 'User-Agent': 'TravelPlannerLocalApp/1.0 (+https://localhost)', Accept: 'application/json' },
            signal: controller.signal
        });
        if (!res.ok) return null;
        return await res.json();
    } catch {
        return null;
    } finally {
        clearTimeout(timer);
    }
}

async function geocodeFree(query) {
    const key = String(query || '').trim().toLowerCase();
    if (!key) return null;
    if (GEO_CACHE.has(key)) return GEO_CACHE.get(key);
    const photon = await fetchJsonTimed(`https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=1`, 2200);
    const feat = Array.isArray(photon?.features) ? photon.features[0] : null;
    const coords = feat?.geometry?.coordinates;
    if (Array.isArray(coords) && coords.length >= 2) {
        const found = {
            lat: Math.round(Number(coords[1]) * 10000) / 10000,
            lng: Math.round(Number(coords[0]) * 10000) / 10000,
            address: [feat.properties?.street, feat.properties?.district, feat.properties?.city].filter(Boolean).join(', ')
        };
        GEO_CACHE.set(key, found);
        return found;
    }
    GEO_CACHE.set(key, null);
    return null;
}

async function fetchWikiSummary(title) {
    const clean = String(title || '').replace(/\([^)]*\)/g, '').trim();
    if (!clean || clean.length < 3) return null;
    const key = clean.toLowerCase();
    if (WIKI_CACHE.has(key)) return WIKI_CACHE.get(key);
    const url = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(clean.replace(/\s+/g, '_'))}`;
    const data = await fetchJsonTimed(url, 2000);
    if (data && data.type !== 'https://mediawiki.org/wiki/HyperSwitch/errors/not_found') {
        const info = {
            imageUrl: data.thumbnail?.source || '',
            extract: typeof data.extract === 'string' ? data.extract.slice(0, 180) : ''
        };
        WIKI_CACHE.set(key, info);
        return info;
    }
    WIKI_CACHE.set(key, null);
    return null;
}

async function enrichPlacesWithFreeWeb(places, destination, maxEnrich = 8) {
    if (!Array.isArray(places) || places.length === 0) return places;
    const dest = String(destination || '').trim();
    const targets = places.filter(p => p.selected || p.needsEnrich).slice(0, maxEnrich);

    await Promise.all(targets.map(async place => {
        const cleanName = String(place.name || '').replace(/\([^)]*\)/g, '').trim();
        const tasks = [];
        if (place.needsGeo || !Number.isFinite(place.lat) || !Number.isFinite(place.lng)) {
            tasks.push(
                geocodeFree(`${cleanName}, ${dest}`).then(geo => {
                    if (geo) {
                        place.lat = geo.lat;
                        place.lng = geo.lng;
                        if (!place.address && geo.address) place.address = geo.address;
                    }
                })
            );
        }
        if (place.category === 'play' && (!place.imageUrl || String(place.imageUrl).startsWith('assets/'))) {
            tasks.push(
                fetchWikiSummary(cleanName).then(wiki => {
                    if (wiki?.imageUrl) place.imageUrl = wiki.imageUrl;
                    if (wiki?.extract && (!place.highlight || place.highlight.length < 24)) {
                        place.highlight = wiki.extract;
                    }
                })
            );
        }
        await Promise.all(tasks);
        delete place.needsGeo;
        delete place.needsEnrich;
    }));

    return places;
}

module.exports = { geocodeFree, fetchWikiSummary, enrichPlacesWithFreeWeb };
