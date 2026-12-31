import type { HotelOption, ItineraryDay, LangCode, TripPlace, TripPlan, TripRequest } from '../../../core';
import { buildInterCityTransitLegs, findCityEntry } from '../../trip-form';
import { ensureDefaultTransportsRegistered } from '../../transport/domain/flight-transport.strategy';
import { TransportRegistry } from '../../transport/domain/transport-registry';
import { buildItineraryFromRoutes, optimizeTripRoutes } from './route-optimizer';
import { generateSimulatedTripWeather } from './weather-simulation.helper';

function addIsoDays(isoDate: string, offset: number): string {
    const parts = String(isoDate || '').split('-').map(Number);
    if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
    const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + offset));
    return d.toISOString().slice(0, 10);
}

export function createManualTripPlan(req: TripRequest, lang: LangCode): TripPlan {
    const isEn = lang === 'en';
    const days = Math.max(1, Math.min(14, Math.round(req.days || 3)));
    const dest = req.destination || (isEn ? 'My Trip' : 'Chuyến đi mới');
    const orig = req.origin || '';
    const itinerary: ItineraryDay[] = Array.from({ length: days }, (_, idx) => ({
        day: idx + 1,
        date: addIsoDays(req.departDate, idx),
        title: isEn ? `Day ${idx + 1} — Manual Schedule` : `Ngày ${idx + 1} — Lịch trình tự lập`,
        totalDistanceKm: 0,
        estimatedDayCostVnd: 0,
        blocks: []
    }));

    return {
        id: `trip-manual-${Date.now()}`,
        mode: 'manual',
        createdAt: new Date().toISOString(),
        request: { ...req, days, lang },
        headline: isEn ? `${days}-Day ${dest} Plan (Manual)` : `Hành trình ${days} ngày tại ${dest} (Thủ công)`,
        summary: isEn
            ? `Manual offline trip from ${orig} to ${dest} (${req.departDate} → ${req.returnDate}). Add your own hotels, restaurants, and stops on the Map tab or import a JSON plan.`
            : `Kế hoạch thủ công không dùng API key từ ${orig} đến ${dest} (${req.departDate} → ${req.returnDate}). Hãy tự thêm khách sạn, quán ăn, điểm vui chơi ở tab Bản đồ hoặc nhập từ file JSON.`,
        flights: [],
        hotels: [],
        places: [],
        itinerary,
        budget: { currency: 'VND', totalVnd: 0, perPersonVnd: 0, items: [] },
        checklist: isEn
            ? [
                { id: 'ck-m-1', text: 'Add your hotel, restaurants & activities on Map & Places', done: false },
                { id: 'ck-m-2', text: 'Click Optimize Daily Route & Apply to Itinerary', done: false },
                { id: 'ck-m-3', text: 'Export JSON backup to share or reopen on another device', done: false }
            ]
            : [
                { id: 'ck-m-1', text: 'Thêm khách sạn, quán ăn & điểm vui chơi ở tab Bản đồ & Chọn điểm', done: false },
                { id: 'ck-m-2', text: 'Bấm Tối ưu đường đi theo ngày & Áp dụng vào Lịch trình', done: false },
                { id: 'ck-m-3', text: 'Xuất file JSON để sao lưu hoặc mở lại trên thiết bị khác', done: false }
            ],
        sources: [],
        notebookSummary: ''
    };
}

function resolveCitySeed(cityName: string, fallbackIata: string): { iata: string; lat: number; lng: number; isIntl: boolean } {
    const hit = findCityEntry(cityName);
    if (hit) {
        return { iata: hit.iata, lat: hit.lat, lng: hit.lng, isIntl: hit.group === 'intl' };
    }
    return { iata: fallbackIata, lat: 16.0544, lng: 108.2222, isIntl: false };
}

function computeDatePriceFactor(isoDate: string): number {
    const dt = new Date(`${isoDate}T00:00:00Z`);
    if (Number.isNaN(dt.getTime())) return 1;
    const dow = dt.getUTCDay();
    const month = dt.getUTCMonth() + 1;
    const day = dt.getUTCDate();
    const weekendFactor = (dow === 5 || dow === 6 || dow === 0) ? 1.13 : (dow === 2 || dow === 3 ? 0.93 : 1.0);
    const peakSeason = (month === 1 || month === 2 || month === 6 || month === 7 || month === 12) ? 1.12 : 0.98;
    const dayWave = 0.96 + ((day * 7 + month * 3) % 11) * 0.012;
    return Math.round(weekendFactor * peakSeason * dayWave * 100) / 100;
}

export function createServerlessTripPlan(req: TripRequest, lang: LangCode): TripPlan {
    ensureDefaultTransportsRegistered();
    const isEn = lang === 'en';
    const days = Math.max(1, Math.min(14, Math.round(req.days || 4)));
    const nights = Math.max(1, days - 1);
    const rooms = Math.max(1, req.hotelRooms || 1);
    const orig = req.origin || (isEn ? 'Ho Chi Minh City' : 'TP. Hồ Chí Minh');
    const dest = req.destination || (isEn ? 'Da Nang' : 'Đà Nẵng');
    const origSeed = resolveCitySeed(orig, 'SGN');
    const destSeed = resolveCitySeed(dest, 'DAD');
    const depDateFactor = computeDatePriceFactor(req.departDate);
    const cabin = req.flightCabin || '';

    const flightStrategy = TransportRegistry.get('flight')!;
    const searchRes = flightStrategy.search({
        origin: orig,
        destination: dest,
        departDate: req.departDate,
        returnDate: req.returnDate,
        adults: req.adults,
        children: req.children,
        cabin,
        directOnly: Boolean(req.directOnly),
        lang
    });
    const flights = searchRes.outbound.map(f => ({ ...f, selected: false }));
    const returnFlights = searchRes.returnLeg.map(f => ({ ...f, selected: false }));
    const trainStrategy = TransportRegistry.get('train')!;
    const trainRes = trainStrategy.search({
        origin: orig,
        destination: dest,
        departDate: req.departDate,
        returnDate: req.returnDate,
        adults: req.adults,
        children: req.children,
        lang
    });
    const trains = trainRes.outbound.map(tr => ({ ...tr, selected: false }));
    const returnTrains = trainRes.returnLeg.map(tr => ({ ...tr, selected: false }));

    const coastalIatas = new Set(['DAD', 'PQC', 'CXR', 'UIH', 'HKT', 'DPS', 'PUS', 'SYD']);
    const isCoastal = coastalIatas.has(destSeed.iata);

    const hotelSpecs: Array<[string, string, 'hotel' | 'resort' | 'apartment', string, number, number, number, string]> = [
        [`${dest} Central Signature Hotel`, '4★', 'hotel', '', 1950000, 0.004, 0.003, dest],
        [`${dest} Grand Riverside Hotel`, '5★', 'hotel', '', 2950000, -0.006, 0.008, dest],
        [`${dest} Boutique Old Quarter`, '3★', 'hotel', '', 1280000, 0.009, -0.005, dest],
        [`${dest} Panorama Resort & Spa`, '5★', 'resort', '', 3650000, -0.011, 0.012, dest],
        [`${dest} Skyline Serviced Apartment`, '4★', 'apartment', '', 1680000, 0.007, 0.009, dest],
        [`${dest} Metropolo Heritage Hotel`, '4★', 'hotel', '', 2180000, 0.002, -0.008, dest],
        [`${dest} Garden Residence Suites`, '4★', 'apartment', '', 1540000, -0.008, -0.006, dest],
        [`${dest} Urban Comfort Inn`, '3★', 'hotel', '', 1120000, 0.012, 0.004, dest],
        [`${dest} Horizon Executive Hotel`, '5★', 'hotel', '', 3280000, -0.004, 0.014, dest],
        [`${dest} Oasis Villa & Retreat`, '4★', 'resort', '', 2490000, 0.014, -0.011, dest]
    ];

    const hotels: HotelOption[] = hotelSpecs.map((h, i) => {
        const nightly = Math.round((h[4] * depDateFactor) / 10000) * 10000;
        return {
            id: `ht-gh-${i + 1}`,
            name: h[0],
            stars: h[1],
            area: isEn ? `${dest} Center` : `Trung tâm ${dest}`,
            address: h[7],
            distanceNote: isEn ? 'Central transit access' : 'Trung tâm, thuận tiện di chuyển',
            rating: h[3],
            ratingLabel: '',
            imageUrl: undefined,
            images: [],
            propertyType: h[2],
            roomType: isEn ? 'Superior King / Twin' : 'Phòng Superior King / Twin',
            checkInTime: '14:00',
            checkOutTime: '12:00',
            freeCancellation: true,
            breakfastIncluded: i !== 2,
            hasPool: i === 1 || i === 3,
            nearBeach: isCoastal,
            hasBidet: true,
            estimatedNightlyVnd: nightly,
            totalEstimatedVnd: nightly * nights * rooms,
            highlights: [isEn ? 'Central location' : 'Vị trí trung tâm'],
            amenities: isEn
                ? ['Free Wi-Fi', 'Room slippers', 'Toothbrush kit', 'Hair dryer', 'Kettle', 'AC']
                : ['Wi-Fi miễn phí', 'Dép đi trong phòng', 'Bàn chải & đồ vệ sinh', 'Máy sấy tóc', 'Ấm đun nước', 'Điều hòa'],
            badge: i === 0 ? (isEn ? 'Top Pick' : 'Đề xuất hàng đầu') : '',
            reason: isEn ? 'Well-located stay with easy transit access. Verify live ratings and photos on OTA links.' : 'Vị trí trung tâm thuận tiện di chuyển. Kiểm tra ảnh và đánh giá thực tế qua liên kết OTA.',
            bookingUrl: 'https://www.google.com/travel/hotels',
            lat: Number((destSeed.lat + h[5]).toFixed(5)),
            lng: Number((destSeed.lng + h[6]).toFixed(5)),
            selected: false
        };
    });

    const rawPlaces: TripPlace[] = [
        {
            id: 'pl-airport-1',
            name: isEn ? `${dest} Airport (${destSeed.iata})` : `Sân bay ${dest} (${destSeed.iata})`,
            category: 'airport',
            address: `${dest} (${destSeed.iata})`,
            area: `${dest} Airport`,
            lat: Number((destSeed.lat - 0.032).toFixed(5)),
            lng: Number((destSeed.lng - 0.028).toFixed(5)),
            priceVnd: 0,
            priceNote: isEn ? 'Flight' : 'Chuyến bay',
            highlight: isEn ? `Airport hub for ${dest} (${destSeed.iata}).` : `Sân bay cửa ngõ tại ${dest} (${destSeed.iata}).`,
            openHours: '24/7',
            transportHint: isEn ? 'Airport Express / Taxi' : 'Tàu sân bay / Taxi',
            durationMin: 60,
            recommendedPeriod: 'afternoon',
            selected: true,
            day: days,
            days: [days]
        },
        { id: 'pl-gh-2', name: isEn ? `${dest} Old Quarter & Promenade` : `Phố cổ & Đại lộ trung tâm ${dest}`, category: 'play', address: dest, area: dest, lat: Number((destSeed.lat + 0.008).toFixed(5)), lng: Number((destSeed.lng + 0.006).toFixed(5)), priceVnd: 0, priceNote: isEn ? 'Free' : 'Miễn phí', highlight: isEn ? 'Iconic architecture and evening stroll.' : 'Kiến trúc biểu tượng và dạo phố buổi tối.', openHours: '07:00–22:00', transportHint: isEn ? 'Walk / Metro' : 'Đi bộ / Metro', durationMin: 90, recommendedPeriod: 'morning', selected: false, day: 1, days: [] },
        { id: 'pl-gh-3', name: isEn ? `${dest} Local Signature Kitchen` : `Quán đặc sản bản địa ${dest}`, category: 'food', address: dest, area: dest, lat: Number((destSeed.lat - 0.005).toFixed(5)), lng: Number((destSeed.lng + 0.004).toFixed(5)), priceVnd: 250000, priceNote: '250.000đ', highlight: isEn ? 'Authentic regional specialties.' : 'Đặc sản địa phương được đánh giá cao.', openHours: '10:00–21:30', transportHint: isEn ? 'Walk / Taxi' : 'Đi bộ / Taxi', durationMin: 60, recommendedPeriod: 'lunch', selected: false, day: 1, days: [] },
        { id: 'pl-gh-4', name: isEn ? `${dest} Cultural Museum & Park` : `Bảo tàng & Công viên văn hóa ${dest}`, category: 'play', address: dest, area: dest, lat: Number((destSeed.lat + 0.012).toFixed(5)), lng: Number((destSeed.lng - 0.009).toFixed(5)), priceVnd: 150000, priceNote: '150.000đ', highlight: isEn ? 'History, art, and scenic photo spots.' : 'Không gian văn hóa, lịch sử và điểm check-in nổi bật.', openHours: '08:30–17:30', transportHint: 'Metro / Taxi', durationMin: 120, recommendedPeriod: 'morning', selected: false, day: Math.min(2, days), days: [] },
        { id: 'pl-gh-5', name: isEn ? `${dest} Night Food Street` : `Phố ẩm thực đêm ${dest}`, category: 'food', address: dest, area: dest, lat: Number((destSeed.lat - 0.009).toFixed(5)), lng: Number((destSeed.lng - 0.004).toFixed(5)), priceVnd: 300000, priceNote: '300.000đ', highlight: isEn ? 'Vibrant street food and local desserts.' : 'Ẩm thực đường phố sôi động buổi tối.', openHours: '17:00–23:30', transportHint: isEn ? 'Walk / Taxi' : 'Đi bộ / Taxi', durationMin: 90, recommendedPeriod: 'evening', selected: false, day: Math.min(2, days), days: [] }
    ];
    const places: TripPlace[] = rawPlaces.map(p => ({ ...p, imageUrl: undefined, images: [] }));

    const cleanReq: TripRequest = { ...req, origin: orig, destination: dest, days, hotelRooms: rooms, flightCabin: cabin, lang };
    const totalGuests = Math.max(1, Number(req.adults || 1) + Number(req.children || 0));
    const interCityLegs = buildInterCityTransitLegs(dest, req.sideCities, days, totalGuests, lang);

    const draftPlan: TripPlan = {
        id: `trip-web-${Date.now()}`,
        mode: 'live',
        createdAt: new Date().toISOString(),
        request: cleanReq,
        headline: isEn ? `${days}-Day ${dest} Travel Plan` : `Hành trình ${days} ngày khám phá ${dest}`,
        summary: `${orig} → ${dest} (${req.departDate} — ${req.returnDate})`,
        flights,
        returnFlights,
        trains,
        returnTrains,
        ...(interCityLegs.length > 0 ? { interCityLegs } : {}),
        hotels,
        places,
        itinerary: [],
        budget: {
            currency: 'VND',
            totalVnd: 0,
            perPersonVnd: 0,
            items: [
                { label: isEn ? 'Transport (round-trip)' : 'Phương tiện (khứ hồi)', amountVnd: 0, subItems: [] },
                { label: isEn ? 'Hotels & Stays' : 'Khách sạn & Lưu trú', amountVnd: 0, subItems: [] },
                { label: isEn ? 'Dining & Coffee' : 'Ăn uống & Cà phê', amountVnd: 0 },
                { label: isEn ? 'Attractions & Tickets' : 'Vé tham quan & Trải nghiệm', amountVnd: 0 },
                { label: isEn ? 'Local transport' : 'Di chuyển nội địa', amountVnd: 0 }
            ]
        },
        checklist: isEn
            ? [
                { id: 'ck-1', text: 'Verify passport / ID and transport check-in window', done: false },
                { id: 'ck-2', text: 'Compare live fares on Google Flights & Trip.com', done: false },
                { id: 'ck-3', text: 'Save offline JSON backup before departure', done: false }
            ]
            : [
                { id: 'ck-1', text: 'Kiểm tra hộ chiếu / CCCD và giờ làm thủ tục', done: false },
                { id: 'ck-2', text: 'Đối chiếu giá thực tế qua liên kết Google Flights & Trip.com', done: false },
                { id: 'ck-3', text: 'Xuất file JSON hoặc Google Sheet để xem ngoại tuyến', done: false }
            ],
        sources: [
            { title: `Google Flights — ${orig} (${origSeed.iata}) → ${dest} (${destSeed.iata})`, url: 'https://www.google.com/travel/flights', source: 'Google Flights' },
            { title: `Trip.com — ${dest}`, url: 'https://www.trip.com/', source: 'Trip.com' }
        ],
        weather: generateSimulatedTripWeather({
            origin: orig,
            destination: dest,
            departDate: req.departDate,
            returnDate: req.returnDate,
            destLat: destSeed.lat,
            originLat: origSeed.lat,
            lang
        }),
        notebookSummary: ''
    };

    const { routes, updatedPlaces } = optimizeTripRoutes(places, days, {});
    return {
        ...draftPlan,
        places: updatedPlaces,
        itinerary: buildItineraryFromRoutes(draftPlan, routes, lang)
    };
}
