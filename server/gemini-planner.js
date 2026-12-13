'use strict';

const { buildDemoResearch, buildDemoPlan, buildTripComLinks } = require('./demo-data');
const { fetchFreeFlightOptions } = require('./flights.service');
const { parseNotebookDossier } = require('./notebook-parser');
const { enrichPlacesWithFreeWeb } = require('./web-enricher');

const HOTEL_IMAGES = [
    'assets/hotels/hotel-city-design.webp',
    'assets/hotels/hotel-boutique-oldtown.webp',
    'assets/hotels/hotel-river-tower.webp',
    'assets/hotels/hotel-lobby-lounge.webp',
    'assets/hotels/hotel-luxury-bath.webp',
    'assets/hotels/hotel-family-suite.webp'
];

function hydrateNotebookHotels(parsedHotels, input, nights, rooms) {
    const isEn = input.lang === 'en';
    const dest = input.destination || '';
    return parsedHotels.map((h, idx) => {
        const img = h.imageUrl || HOTEL_IMAGES[idx % HOTEL_IMAGES.length];
        const nightly = Number(h.nightlyPriceVnd || h.estimatedNightlyVnd) || 1850000;
        const rating = h.rating || '9.2 / 10';
        const score = parseFloat(rating) || 9.2;
        const kw = encodeURIComponent(`${h.name} ${dest}`);
        const url = `https://www.trip.com/hotels/list?keyword=${kw}&checkin=${encodeURIComponent(input.departDate || '')}&checkout=${encodeURIComponent(input.returnDate || '')}`;
        return {
            id: h.id || `ht-nb-${idx + 1}`,
            name: h.name,
            stars: h.stars || '4★',
            propertyType: h.propertyType || 'hotel',
            area: h.area || dest,
            address: h.address || h.area || dest,
            distanceNote: h.distanceNote || h.area || dest,
            rating,
            ratingLabel: score >= 9.3 ? (isEn ? 'Superb' : 'Xuất sắc') : (isEn ? 'Very Good' : 'Tuyệt vời'),
            imageUrl: img,
            images: [img, HOTEL_IMAGES[(idx + 1) % HOTEL_IMAGES.length], HOTEL_IMAGES[(idx + 2) % HOTEL_IMAGES.length]],
            roomType: h.roomType || (isEn ? 'Standard King / Twin Room' : 'Phòng tiêu chuẩn King / Twin'),
            nightlyPriceVnd: nightly,
            totalEstimatedVnd: Number(h.totalEstimatedVnd) || nightly * nights * rooms,
            freeCancellation: h.freeCancellation !== false,
            breakfastIncluded: Boolean(h.breakfastIncluded),
            hasPool: Boolean(h.hasPool),
            nearBeach: Boolean(h.nearBeach),
            hasBidet: Boolean(h.hasBidet),
            bidetNote: h.bidetNote || (isEn ? 'Confirm bidet/washlet on Trip.com' : 'Kiểm tra lại vòi xịt trên Trip.com'),
            badge: idx === 0 ? 'NotebookLM Top Pick' : '',
            reason: h.reason || '',
            highlights: Array.isArray(h.highlights) && h.highlights.length > 0 ? h.highlights : [h.area || dest, 'NotebookLM'].filter(Boolean),
            amenities: Array.isArray(h.amenities) && h.amenities.length > 0
                ? h.amenities
                : (isEn ? ['Wi-Fi', 'Slippers', 'Toothbrush set', 'Hair dryer', 'Kettle', 'AC / Heating'] : ['Wi-Fi miễn phí', 'Dép đi trong phòng', 'Bàn chải & đồ vệ sinh', 'Máy sấy tóc', 'Ấm đun nước', 'Điều hòa']),
            ratingsBreakdown: { location: Math.min(9.9, score + 0.1), cleanliness: score, service: Math.max(8.6, score - 0.1), facilities: Math.max(8.5, score - 0.2) },
            reviews: [{ author: 'NotebookLM', travelerType: isEn ? 'Notebook Source' : 'Nguồn NotebookLM', score: String(score), date: '2026-12', comment: h.reason || h.area || dest }],
            reviewSummaryTag: isEn ? 'Parsed from NotebookLM' : 'Tổng hợp từ NotebookLM',
            selected: idx === 0,
            bookingUrl: url
        };
    });
}

function hydrateNotebookPlaces(parsed, basePlaces, input) {
    const isEn = input.lang === 'en';
    const days = Math.max(1, Math.min(14, Number(input.days || 3)));
    const center = basePlaces.find(p => p.category === 'hotel') || basePlaces[0] || { lat: 16.0544, lng: 108.2022 };
    const keepCore = basePlaces.filter(p => p.category === 'airport' || p.category === 'hotel');

    const mapGroup = (items, category) => items.map((it, idx) => {
        const hasGeo = Number.isFinite(Number(it.lat)) && Number.isFinite(Number(it.lng)) && Number(it.lat) !== 0;
        const angle = (idx * 0.67 + (category === 'play' ? 0.5 : 0)) % (Math.PI * 2);
        const rad = 0.008 + (idx % 5) * 0.006;
        return {
            id: it.id || `pl-nb-${category}-${idx + 1}`,
            name: it.name,
            category,
            address: it.address || input.destination,
            area: it.area || it.address || input.destination,
            lat: hasGeo ? Number(it.lat) : Math.round((center.lat + Math.sin(angle) * rad) * 10000) / 10000,
            lng: hasGeo ? Number(it.lng) : Math.round((center.lng + Math.cos(angle) * rad) * 10000) / 10000,
            needsGeo: !hasGeo,
            needsEnrich: true,
            priceVnd: Number(it.priceVnd) || 0,
            priceNote: it.priceNote || (Number(it.priceVnd) > 0 ? `~${Number(it.priceVnd).toLocaleString('vi-VN')} ₫` : (isEn ? 'See details' : 'Xem chi tiết')),
            openHours: it.openHours || (category === 'food' ? '08:00 – 21:30' : '08:30 – 18:00'),
            signatureItems: Array.isArray(it.signatureItems) && it.signatureItems.length > 0 ? it.signatureItems : [it.highlight || it.name].slice(0, 1),
            imageUrl: it.imageUrl || (category === 'food' ? 'assets/hotels/.webp' : 'assets/hotels/.webp'),
            highlight: it.highlight || it.name,
            transportHint: it.transportHint || (isEn ? 'Metro / Taxi' : 'Metro / Taxi địa phương'),
            durationMin: Number(it.durationMin) || (category === 'food' ? 60 : 90),
            recommendedPeriod: it.recommendedPeriod || (category === 'food' ? (idx % 2 === 0 ? 'lunch' : 'evening') : (idx % 2 === 0 ? 'morning' : 'afternoon')),
            selected: idx < Math.min(8, days * 2),
            day: Number(it.day) > 0 ? Math.min(days, Number(it.day)) : ((idx % days) + 1)
        };
    });

    const nbFood = mapGroup(parsed.food || [], 'food');
    const nbPlay = mapGroup(parsed.attractions || [], 'play');
    const finalFood = nbFood.length > 0 ? nbFood : basePlaces.filter(p => p.category === 'food');
    const finalPlay = nbPlay.length > 0 ? nbPlay : basePlaces.filter(p => p.category === 'play');
    return [...keepCore, ...finalFood, ...finalPlay];
}

async function collectTravelResearch(input) {
    const isEn = input.lang === 'en';
    const links = buildTripComLinks(input);
    const parsed = parseNotebookDossier(input.notebookNotes, input);
    const flightData = await fetchFreeFlightOptions(input, [], parsed?.flights || []);
    const base = buildDemoResearch(input);

    const parsedStats = parsed
        ? (isEn
            ? `Parsed NotebookLM (${parsed.format.toUpperCase()}): ${parsed.flights.length} flights, ${parsed.hotels.length} hotels, ${parsed.food.length} food spots, ${parsed.attractions.length} attractions + enriched via Free APIs.`
            : `Đã đọc dữ liệu NotebookLM (${parsed.format.toUpperCase()}): ${parsed.flights.length} chuyến bay, ${parsed.hotels.length} khách sạn, ${parsed.food.length} quán ăn, ${parsed.attractions.length} điểm vui chơi + tự cào bổ sung miễn phí.`)
        : (isEn
            ? `Loaded Google Flights (${flightData.origCode} → ${flightData.destCode}), Trip.com & OpenStreetMap free data.`
            : `Đã tổng hợp Google Flights (${flightData.origCode} → ${flightData.destCode}), Trip.com & dữ liệu địa điểm miễn phí.`);

    const citations = [
        { title: `Google Flights — ${flightData.origCode} → ${flightData.destCode}`, url: flightData.googleFlightsUrl, source: 'Google Flights' },
        ...(base.citations || []),
        { title: `OpenStreetMap & Wikipedia — ${input.destination}`, url: `https://en.wikipedia.org/wiki/${encodeURIComponent(input.destination)}`, source: 'Wikipedia / OSM' }
    ];

    return {
        ...base,
        mode: 'live',
        summary: `${parsedStats} ${base.summary}`,
        notebookUsed: Boolean(parsed || (input.notebookNotes && input.notebookNotes.trim())),
        citations: citations.filter((c, i, arr) => arr.findIndex(x => x.url === c.url) === i)
    };
}

async function refineTripPlan(input, research) {
    const baseResearch = research || await collectTravelResearch(input);
    const plan = buildDemoPlan(input, baseResearch);
    const parsed = parseNotebookDossier(input.notebookNotes, input);
    const days = Math.max(1, Math.min(14, Number(input.days || 3)));
    const nights = Math.max(1, days - 1);
    const totalGuests = Math.max(1, Number(input.adults || 2) + Number(input.children || 0));
    const rooms = Math.max(1, Math.ceil(totalGuests / 2));

    const flightResult = await fetchFreeFlightOptions(input, plan.flights, parsed?.flights || []);
    plan.flights = flightResult.flights;
    plan.mode = 'live';

    if (parsed) {
        if (parsed.hotels.length > 0) {
            plan.hotels = hydrateNotebookHotels(parsed.hotels, input, nights, rooms);
        }
        if (parsed.food.length > 0 || parsed.attractions.length > 0) {
            plan.places = hydrateNotebookPlaces(parsed, plan.places, input);
        }
        if (parsed.packing.length > 0 && plan.guide) {
            plan.guide.clothingTips = parsed.packing;
        }
        if (parsed.localNotes.length > 0 && plan.guide) {
            plan.guide.localTips = parsed.localNotes;
        }
        if (parsed.embassy && plan.guide) {
            plan.guide.embassy = { ...(plan.guide.embassy || {}), ...parsed.embassy };
        }
    }

    plan.places = await enrichPlacesWithFreeWeb(plan.places, input.destination, 8);
    if (plan.flights[0] && plan.hotels[0] && plan.budget?.items?.length >= 2) {
        plan.budget.items[0].amountVnd = plan.flights[0].estimatedPriceVnd;
        plan.budget.items[1].amountVnd = plan.hotels[0].totalEstimatedVnd;
        plan.budget.totalVnd = plan.budget.items.reduce((s, it) => s + Number(it.amountVnd || 0), 0);
        plan.budget.perPersonVnd = Math.round(plan.budget.totalVnd / totalGuests);
    }

    return plan;
}

module.exports = { collectTravelResearch, refineTripPlan };
