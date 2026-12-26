'use strict';

const { TtlCache, fetchJsonSafe, runWithConcurrency } = require('./http.client');
const { resolveGenericCenter } = require('../demo-places');

const GEO_CACHE = new TtlCache(30 * 60 * 1000, 250);
const WIKI_CACHE = new TtlCache(30 * 60 * 1000, 250);

const CITY_CENTERS = {
    'shanghai': { lat: 31.2304, lng: 121.4737 },
    'thuong hai': { lat: 31.2304, lng: 121.4737 },
    'da nang': { lat: 16.0544, lng: 108.2022 },
    'ho chi minh': { lat: 10.7769, lng: 106.7009 },
    'ha noi': { lat: 21.0285, lng: 105.8542 },
    'hanoi': { lat: 21.0285, lng: 105.8542 },
    'phu quoc': { lat: 10.2270, lng: 103.9570 },
    'da lat': { lat: 11.9404, lng: 108.4583 },
    'nha trang': { lat: 12.2388, lng: 109.1967 },
    'tokyo': { lat: 35.6762, lng: 139.6503 },
    'osaka': { lat: 34.6937, lng: 135.5023 },
    'seoul': { lat: 37.5665, lng: 126.9780 },
    'bangkok': { lat: 13.7563, lng: 100.5018 },
    'singapore': { lat: 1.3521, lng: 103.8198 },
    'taipei': { lat: 25.0330, lng: 121.5654 },
    'beijing': { lat: 39.9042, lng: 116.4074 },
    'hong kong': { lat: 22.3193, lng: 114.1694 }
};

function normCity(str) {
    return String(str || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').trim();
}

function haversineKm(lat1, lng1, lat2, lng2) {
    const toRad = d => (d * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function resolveCityCenter(dest, basePlaces) {
    const k = normCity(dest);
    for (const [name, coord] of Object.entries(CITY_CENTERS)) {
        if (k.includes(name)) return coord;
    }
    const [genLat, genLng] = resolveGenericCenter(dest);
    if (Math.abs(genLat - 16.05) > 0.001 || Math.abs(genLng - 108.22) > 0.001) {
        return { lat: genLat, lng: genLng };
    }
    const ref = (basePlaces || []).find(p => p.category === 'hotel') || (basePlaces || [])[0];
    if (ref && Number.isFinite(ref.lat) && Number.isFinite(ref.lng)) {
        return { lat: ref.lat, lng: ref.lng };
    }
    return { lat: 16.0544, lng: 108.2022 };
}

async function geocodePlaceNear(query, center, maxDistKm = 120) {
    const key = `${String(query || '').trim().toLowerCase()}@${center.lat.toFixed(1)},${center.lng.toFixed(1)}`;
    if (!query || !query.trim()) return null;
    const cached = GEO_CACHE.get(key);
    if (cached !== undefined) return cached;
    const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&lat=${center.lat}&lon=${center.lng}&limit=3`;
    const res = await fetchJsonSafe(url, { timeoutMs: 2200 });
    const feats = res.ok && Array.isArray(res.data?.features) ? res.data.features : [];
    for (const feat of feats) {
        const coords = feat?.geometry?.coordinates;
        if (!Array.isArray(coords) || coords.length < 2) continue;
        const lat = Math.round(Number(coords[1]) * 10000) / 10000;
        const lng = Math.round(Number(coords[0]) * 10000) / 10000;
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
        if (haversineKm(center.lat, center.lng, lat, lng) > maxDistKm) continue;
        const geo = {
            lat,
            lng,
            address: [feat.properties?.street, feat.properties?.district, feat.properties?.city].filter(Boolean).join(', ')
        };
        GEO_CACHE.set(key, geo);
        return geo;
    }
    GEO_CACHE.set(key, null);
    return null;
}

async function fetchLandmarkWiki(name) {
    const clean = String(name || '').replace(/\([^)]*\)/g, '').trim();
    if (clean.length < 3) return null;
    const key = clean.toLowerCase();
    const cached = WIKI_CACHE.get(key);
    if (cached !== undefined) return cached;
    const url = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(clean.replace(/\s+/g, '_'))}`;
    const res = await fetchJsonSafe(url, { timeoutMs: 2000 });
    if (res.ok && res.data && res.data.type !== 'https://mediawiki.org/wiki/HyperSwitch/errors/not_found') {
        const info = {
            imageUrl: res.data.thumbnail?.source || '',
            extract: typeof res.data.extract === 'string' ? res.data.extract.slice(0, 180) : ''
        };
        WIKI_CACHE.set(key, info);
        return info;
    }
    WIKI_CACHE.set(key, null);
    return null;
}

function mergeNotebookPlaces(parsed, basePlaces, input, center) {
    const isEn = input.lang === 'en';
    const days = Math.max(1, Math.min(14, Number(input.days || 3)));
    const keepCore = (basePlaces || []).filter(p => p.category === 'airport' || p.category === 'hotel');

    const mapGroup = (items, category) => {
        const pickedPerDay = new Map();
        const maxPerDay = category === 'food' ? 2 : 3;
        return items.map((it, idx) => {
            const latNum = Number(it.lat);
            const lngNum = Number(it.lng);
            const hasValidGeo = Number.isFinite(latNum) && Number.isFinite(lngNum) && latNum !== 0
                && haversineKm(center.lat, center.lng, latNum, lngNum) <= 120;
            const assignedDay = Number(it.day) > 0 ? Math.min(days, Number(it.day)) : ((idx % days) + 1);
            const countSoFar = pickedPerDay.get(assignedDay) || 0;
            const isSelected = countSoFar < maxPerDay;
            if (isSelected) pickedPerDay.set(assignedDay, countSoFar + 1);
            const angle = (idx * 0.67 + (category === 'play' ? 0.5 : 0)) % (Math.PI * 2);
            const rad = 0.008 + (idx % 5) * 0.006;
            return {
                id: it.id || `pl-nb-${category}-${idx + 1}`,
                name: it.name,
                category,
                address: it.address || input.destination,
                area: it.area || it.address || input.destination,
                lat: hasValidGeo ? latNum : Math.round((center.lat + Math.sin(angle) * rad) * 10000) / 10000,
                lng: hasValidGeo ? lngNum : Math.round((center.lng + Math.cos(angle) * rad) * 10000) / 10000,
                needsGeo: !hasValidGeo,
                needsEnrich: true,
                priceVnd: Number(it.priceVnd) || 0,
                priceNote: it.priceNote || (Number(it.priceVnd) > 0 ? `~${Number(it.priceVnd).toLocaleString('vi-VN')} ₫` : (isEn ? 'See details' : 'Xem chi tiết')),
                openHours: it.openHours || (category === 'food' ? '08:00 – 21:30' : '08:30 – 18:00'),
                signatureItems: Array.isArray(it.signatureItems) && it.signatureItems.length > 0 ? it.signatureItems : [it.highlight || it.name].slice(0, 1),
                imageUrl: it.imageUrl || (category === 'food' ? '' : ''),
                highlight: it.highlight || it.name,
                transportHint: it.transportHint || (isEn ? 'Metro / Taxi' : 'Metro / Taxi địa phương'),
                durationMin: Number(it.durationMin) || (category === 'food' ? 60 : 90),
                recommendedPeriod: it.recommendedPeriod || (category === 'food' ? (idx % 2 === 0 ? 'lunch' : 'evening') : (idx % 2 === 0 ? 'morning' : 'afternoon')),
                selected: isSelected,
                day: assignedDay
            };
        });
    };

    const nbFood = parsed ? mapGroup(parsed.food || [], 'food') : [];
    const nbPlay = parsed ? mapGroup(parsed.attractions || [], 'play') : [];
    const finalFood = nbFood.length > 0 ? nbFood : (basePlaces || []).filter(p => p.category === 'food');
    const finalPlay = nbPlay.length > 0 ? nbPlay : (basePlaces || []).filter(p => p.category === 'play');
    return [...keepCore, ...finalFood, ...finalPlay];
}

async function scrapeFoodAndAttractions(input, basePlaces, parsedDossier) {
    const started = Date.now();
    try {
        const dest = String(input.destination || '').trim();
        const center = resolveCityCenter(dest, basePlaces);
        const places = mergeNotebookPlaces(parsedDossier, basePlaces || [], input, center);
        const targets = places.filter(p => p.selected || p.needsEnrich).slice(0, 8);
        let enrichedGeoCount = 0;
        let enrichedImgCount = 0;

        await runWithConcurrency(targets, 4, async place => {
            const cleanName = String(place.name || '').replace(/\([^)]*\)/g, '').trim();
            const ops = [];
            if (place.needsGeo) {
                ops.push(
                    geocodePlaceNear(`${cleanName}, ${dest}`, center, 120).then(geo => {
                        if (geo) {
                            place.lat = geo.lat;
                            place.lng = geo.lng;
                            if (!place.address && geo.address) place.address = geo.address;
                            enrichedGeoCount++;
                        }
                    })
                );
            }
            if (place.category === 'play' && (!place.imageUrl || String(place.imageUrl).startsWith('assets/'))) {
                ops.push(
                    fetchLandmarkWiki(cleanName).then(wiki => {
                        if (wiki?.imageUrl) {
                            place.imageUrl = wiki.imageUrl;
                            enrichedImgCount++;
                        }
                        if (wiki?.extract && (!place.highlight || place.highlight.length < 24)) {
                            place.highlight = wiki.extract;
                        }
                    })
                );
            }
            await Promise.all(ops);
            delete place.needsGeo;
            delete place.needsEnrich;
        });

        const foodCount = places.filter(p => p.category === 'food').length;
        const playCount = places.filter(p => p.category === 'play').length;
        return {
            ok: foodCount > 0 && playCount > 0,
            status: foodCount > 0 && playCount > 0 ? 'ok' : 'error',
            places,
            foodCount,
            playCount,
            enrichedGeoCount,
            enrichedImgCount,
            ms: Date.now() - started,
            error: foodCount > 0 && playCount > 0 ? '' : 'NO_PLACES_FOUND'
        };
    } catch (err) {
        return {
            ok: false,
            status: 'error',
            places: [],
            foodCount: 0,
            playCount: 0,
            enrichedGeoCount: 0,
            enrichedImgCount: 0,
            ms: Date.now() - started,
            error: err instanceof Error ? err.message : 'PLACES_SCRAPE_FAILED'
        };
    }
}

module.exports = { scrapeFoodAndAttractions, haversineKm, resolveCityCenter };
