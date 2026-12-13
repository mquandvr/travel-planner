import type { FlightOption, HotelOption, LangCode, TripPlace, TripPlan, TripRequest } from '../../../core';
import { findCityEntry } from '../../trip-form/domain/city-catalog';
import { buildItineraryFromRoutes, optimizeTripRoutes } from './route-optimizer';

function resolveCitySeed(cityName: string, fallbackIata: string): { iata: string; lat: number; lng: number; isIntl: boolean } {
    const hit = findCityEntry(cityName);
    if (hit) {
        return { iata: hit.iata, lat: hit.lat, lng: hit.lng, isIntl: hit.group === 'intl' };
    }
    return { iata: fallbackIata, lat: 16.0544, lng: 108.2222, isIntl: false };
}

export function createServerlessTripPlan(req: TripRequest, lang: LangCode): TripPlan {
    const isEn = lang === 'en';
    const days = Math.max(1, Math.min(14, Math.round(req.days || 4)));
    const nights = Math.max(1, days - 1);
    const guests = Math.max(1, (req.adults || 2) + (req.children || 0));
    const rooms = Math.max(1, req.hotelRooms || Math.ceil(guests / 2));
    const orig = req.origin || (isEn ? 'Ho Chi Minh City' : 'TP. Hồ Chí Minh');
    const dest = req.destination || (isEn ? 'Da Nang' : 'Đà Nẵng');
    const origSeed = resolveCitySeed(orig, 'SGN');
    const destSeed = resolveCitySeed(dest, 'DAD');
    const isIntlRoute = origSeed.isIntl || destSeed.isIntl;
    const cabin = req.flightCabin || 'Economy';
    const cabinMult = cabin === 'Business' ? 2.15 : cabin === 'Premium Economy' ? 1.4 : 1;
    const directLabel = isEn ? 'Direct' : 'Bay thẳng';
    const stopLabel = isEn ? '1 stop' : '1 điểm dừng';

    const rawSpecs: Array<[string, string, string, string, string, string, string, number, string]> = isIntlRoute
        ? [
            ['Vietnam Airlines', 'VN', 'VN 522', 'Boeing 787', '08:40', '13:15', '3h 35m', 4680000, directLabel],
            ['VietJet Air', 'VJ', 'VJ 3900', 'Airbus A321', '14:15', '19:15', '4h 00m', 3180000, directLabel],
            ['Cathay / Regional Express', 'CX', 'CX 766', 'Airbus A330', '11:20', '16:10', '3h 50m', 4120000, directLabel],
            ['Singapore / Partner Air', 'SQ', 'SQ 178', 'Boeing 787', '19:30', '00:15', '3h 45m', 4420000, directLabel],
            ['Regional Air', 'MU', 'MU 282', 'Airbus A320neo', '23:05', '04:05', '4h 00m', 2890000, directLabel],
            ['Connecting Carrier', 'CZ', 'CZ 3070', 'Airbus A321neo', '10:50', '16:40', '4h 50m', 3350000, stopLabel]
        ]
        : [
            ['Vietnam Airlines', 'VN', 'VN 118', 'Airbus A321', '08:15', '09:45', '1h 30m', 1530000, directLabel],
            ['VietJet Air', 'VJ', 'VJ 642', 'Airbus A321', '11:10', '12:40', '1h 30m', 1120000, directLabel],
            ['Bamboo Airways', 'QH', 'QH 152', 'Airbus A320neo', '13:30', '15:00', '1h 30m', 1270000, directLabel],
            ['Vietravel Airlines', 'VU', 'VU 608', 'Airbus A321', '16:20', '17:50', '1h 30m', 1190000, directLabel],
            ['Vietnam Airlines', 'VN', 'VN 134', 'Airbus A321', '19:45', '21:15', '1h 30m', 1390000, directLabel],
            ['VietJet Air', 'VJ', 'VJ 620', 'Airbus A320', '06:05', '07:35', '1h 30m', 1030000, directLabel]
        ];

    const outSpecs = req.directOnly
        ? rawSpecs.filter(s => s[8] === directLabel)
        : rawSpecs;

    const flights: FlightOption[] = outSpecs.map((s, i) => ({
        id: `fl-out-${i + 1}`,
        leg: 'outbound',
        airline: s[0],
        airlineCode: s[1],
        flightNumber: s[2],
        aircraft: s[3],
        originAirport: `${orig} (${origSeed.iata})`,
        destinationAirport: `${dest} (${destSeed.iata})`,
        route: `${orig} (${origSeed.iata}) → ${dest} (${destSeed.iata})`,
        departureTime: s[4],
        arrivalTime: s[5],
        duration: s[6],
        stops: s[8],
        cabin,
        estimatedPriceVnd: Math.round(s[7] * cabinMult) * guests,
        badge: i === 0 ? (isEn ? 'Best Balance' : 'Cân bằng nhất') : (i === 1 ? (isEn ? 'Best Value' : 'Giá tốt') : ''),
        reason: isEn ? 'Reference schedule with direct Google Flights & Trip.com links.' : 'Lịch bay tham khảo kèm liên kết tra giá trực tiếp Google Flights & Trip.com.',
        bookingUrl: 'https://www.google.com/travel/flights',
        selected: i === 0
    }));

    const returnFlights: FlightOption[] = outSpecs.map((s, i) => ({
        id: `fl-ret-${i + 1}`,
        leg: 'return',
        airline: s[0],
        airlineCode: s[1],
        flightNumber: `${s[1]} ${Number(s[2].split(' ')[1] || 200) + 1}`,
        aircraft: s[3],
        originAirport: `${dest} (${destSeed.iata})`,
        destinationAirport: `${orig} (${origSeed.iata})`,
        route: `${dest} (${destSeed.iata}) → ${orig} (${origSeed.iata})`,
        departureTime: ['14:25', '17:50', '20:15', '09:30', '12:10', '16:40'][i % 6],
        arrivalTime: ['18:10', '21:45', '00:05', '13:20', '16:05', '20:30'][i % 6],
        duration: s[6],
        stops: s[8],
        cabin,
        estimatedPriceVnd: Math.round(s[7] * 0.92 * cabinMult) * guests,
        badge: i === 0 ? (isEn ? 'Best Balance' : 'Cân bằng nhất') : '',
        reason: isEn ? 'Return leg schedule with direct Google Flights & Trip.com links.' : 'Chuyến chiều về kèm liên kết tra giá trực tiếp Google Flights & Trip.com.',
        bookingUrl: 'https://www.google.com/travel/flights',
        selected: i === 0
    }));

    const coastalIatas = new Set(['DAD', 'PQC', 'CXR', 'UIH', 'HKT', 'DPS', 'PUS', 'SYD']);
    const isCoastal = coastalIatas.has(destSeed.iata);

    const hotelSpecs: Array<[string, string, 'hotel' | 'resort' | 'apartment', string, number, string, number, number]> = [
        [`${dest} Central Signature Hotel`, '4★', 'hotel', '9.4 / 10', 1950000, 'assets/hotels/hotel-city-design.webp', 0.004, 0.003],
        [`${dest} Grand Riverside Hotel`, '5★', 'hotel', '9.5 / 10', 2950000, 'assets/hotels/hotel-river-tower.webp', -0.006, 0.008],
        [`${dest} Boutique Old Quarter`, '3★', 'hotel', '9.2 / 10', 1280000, 'assets/hotels/hotel-boutique-oldtown.webp', 0.009, -0.005],
        [`${dest} Panorama Resort & Spa`, '5★', 'resort', '9.6 / 10', 3650000, 'assets/hotels/hotel-beach-infinity.webp', -0.011, 0.012],
        [`${dest} Skyline Serviced Apartment`, '4★', 'apartment', '9.3 / 10', 1680000, 'assets/hotels/hotel-balcony-sea.webp', 0.007, 0.009]
    ];

    const filteredHotels = hotelSpecs.filter(h => {
        if (req.hotelStars && req.hotelStars !== 'all' && h[1] !== req.hotelStars) return false;
        if (req.hotelPropertyType && req.hotelPropertyType !== 'all' && h[2] !== req.hotelPropertyType) return false;
        return true;
    });
    const activeHotelSpecs = filteredHotels.length > 0 ? filteredHotels : hotelSpecs;

    const hotels: HotelOption[] = activeHotelSpecs.map((h, i) => ({
        id: `ht-gh-${i + 1}`,
        name: h[0],
        stars: h[1],
        area: isEn ? `${dest} Center` : `Trung tâm ${dest}`,
        address: `${dest}`,
        distanceNote: isEn ? 'Central transit access' : 'Trung tâm, thuận tiện di chuyển',
        rating: h[3],
        ratingLabel: isEn ? 'Superb' : 'Xuất sắc',
        reviewCountLabel: isEn ? 'Reviews from Trip.com / Google' : 'Đánh giá từ Trip.com / Google',
        imageUrl: h[5],
        images: [h[5], 'assets/hotels/hotel-lobby-lounge.webp', 'assets/hotels/hotel-luxury-bath.webp'],
        propertyType: h[2],
        roomType: isEn ? 'Superior King / Twin' : 'Phòng Superior King / Twin',
        checkInTime: '14:00',
        checkOutTime: '12:00',
        freeCancellation: true,
        breakfastIncluded: i !== 2,
        hasPool: i === 1 || i === 3,
        nearBeach: isCoastal,
        hasBidet: true,
        estimatedNightlyVnd: h[4],
        totalEstimatedVnd: h[4] * nights * rooms,
        highlights: [isEn ? 'Central location' : 'Vị trí trung tâm'],
        amenities: isEn
            ? ['Free Wi-Fi', 'Room slippers', 'Toothbrush kit', 'Hair dryer', 'Kettle', 'AC']
            : ['Wi-Fi miễn phí', 'Dép đi trong phòng', 'Bàn chải & đồ vệ sinh', 'Máy sấy tóc', 'Ấm đun nước', 'Điều hòa'],
        ratingsBreakdown: { location: 9.5, cleanliness: 9.4, service: 9.3, facilities: 9.2 },
        reviews: [{ author: 'Trip.com / Google', travelerType: isEn ? 'Verified Guest' : 'Khách lưu trú', score: '9.4', date: '2026-12', comment: isEn ? 'Clean rooms and very convenient central location.' : 'Phòng sạch đẹp, vị trí trung tâm rất tiện di chuyển.' }],
        badge: i === 0 ? (isEn ? 'Top Pick' : 'Đề xuất hàng đầu') : '',
        reason: isEn ? 'Well-located stay with high guest satisfaction and easy transit access.' : 'Vị trí trung tâm thuận tiện, điểm đánh giá khách lưu trú cao.',
        bookingUrl: 'https://www.google.com/travel/hotels',
        lat: Number((destSeed.lat + h[6]).toFixed(5)),
        lng: Number((destSeed.lng + h[7]).toFixed(5)),
        selected: i === 0
    }));

    const places: TripPlace[] = [
        {
            id: 'pl-airport-arrive',
            name: isEn ? `${dest} Airport (${destSeed.iata}) — Arrival` : `Sân bay ${dest} (${destSeed.iata}) — Chiều đến`,
            category: 'airport',
            address: `${dest} (${destSeed.iata})`,
            area: `${dest} Airport`,
            lat: Number((destSeed.lat - 0.032).toFixed(5)),
            lng: Number((destSeed.lng - 0.028).toFixed(5)),
            priceVnd: 0,
            priceNote: isEn ? 'Arrival' : 'Hạ cánh',
            highlight: isEn ? `Outbound flight ${flights[0].airline} (${flights[0].departureTime} → ${flights[0].arrivalTime}).` : `Chuyến đi ${flights[0].airline} (${flights[0].departureTime} → ${flights[0].arrivalTime}).`,
            openHours: '24/7',
            transportHint: isEn ? 'Airport Express / Taxi' : 'Tàu sân bay / Taxi',
            durationMin: 45,
            recommendedPeriod: 'morning',
            selected: true,
            day: 1
        },
        ...(days >= 2 ? [{
            id: 'pl-airport-return',
            name: isEn ? `${dest} Airport (${destSeed.iata}) — Return Flight` : `Sân bay ${dest} (${destSeed.iata}) — Chiều về`,
            category: 'airport' as const,
            address: `${dest} (${destSeed.iata})`,
            area: `${dest} Airport`,
            lat: Number((destSeed.lat - 0.032).toFixed(5)),
            lng: Number((destSeed.lng - 0.028).toFixed(5)),
            priceVnd: 0,
            priceNote: isEn ? 'Departure' : 'Bay về',
            highlight: isEn ? `Return flight ${returnFlights[0].airline} (${returnFlights[0].departureTime} → ${returnFlights[0].arrivalTime}).` : `Chuyến về ${returnFlights[0].airline} (${returnFlights[0].departureTime} → ${returnFlights[0].arrivalTime}).`,
            openHours: '24/7',
            transportHint: isEn ? 'Arrive 2–3h before flight' : 'Có mặt trước giờ bay 2–3 tiếng',
            durationMin: 60,
            recommendedPeriod: 'afternoon' as const,
            selected: true,
            day: days
        }] : []),
        {
            id: 'pl-gh-1',
            name: hotels[0].name,
            category: 'hotel',
            address: dest,
            area: hotels[0].area,
            lat: hotels[0].lat!,
            lng: hotels[0].lng!,
            priceVnd: hotels[0].estimatedNightlyVnd,
            priceNote: `${hotels[0].estimatedNightlyVnd.toLocaleString('vi-VN')}đ`,
            highlight: hotels[0].reason,
            openHours: '24/7',
            transportHint: 'Taxi / Metro',
            durationMin: 30,
            recommendedPeriod: 'afternoon',
            selected: true,
            day: 1
        },
        { id: 'pl-gh-2', name: isEn ? `${dest} Old Quarter & Promenade` : `Phố cổ & Đại lộ trung tâm ${dest}`, category: 'play', address: dest, area: dest, lat: Number((destSeed.lat + 0.008).toFixed(5)), lng: Number((destSeed.lng + 0.006).toFixed(5)), priceVnd: 0, priceNote: isEn ? 'Free' : 'Miễn phí', highlight: isEn ? 'Iconic architecture and evening stroll.' : 'Kiến trúc biểu tượng và dạo phố buổi tối.', openHours: '07:00–22:00', transportHint: isEn ? 'Walk / Metro' : 'Đi bộ / Metro', durationMin: 90, recommendedPeriod: 'morning', selected: false, day: 1 },
        { id: 'pl-gh-3', name: isEn ? `${dest} Local Signature Kitchen` : `Quán đặc sản bản địa ${dest}`, category: 'food', address: dest, area: dest, lat: Number((destSeed.lat - 0.005).toFixed(5)), lng: Number((destSeed.lng + 0.004).toFixed(5)), priceVnd: 250000, priceNote: '250.000đ', highlight: isEn ? 'Authentic regional specialties.' : 'Đặc sản địa phương được đánh giá cao.', openHours: '10:00–21:30', transportHint: isEn ? 'Walk / Taxi' : 'Đi bộ / Taxi', durationMin: 60, recommendedPeriod: 'lunch', selected: false, day: 1 },
        { id: 'pl-gh-4', name: isEn ? `${dest} Cultural Museum & Park` : `Bảo tàng & Công viên văn hóa ${dest}`, category: 'play', address: dest, area: dest, lat: Number((destSeed.lat + 0.012).toFixed(5)), lng: Number((destSeed.lng - 0.009).toFixed(5)), priceVnd: 150000, priceNote: '150.000đ', highlight: isEn ? 'History, art, and scenic photo spots.' : 'Không gian văn hóa, lịch sử và điểm check-in nổi bật.', openHours: '08:30–17:30', transportHint: 'Metro / Taxi', durationMin: 120, recommendedPeriod: 'morning', selected: false, day: Math.min(2, days) },
        { id: 'pl-gh-5', name: isEn ? `${dest} Night Food Street` : `Phố ẩm thực đêm ${dest}`, category: 'food', address: dest, area: dest, lat: Number((destSeed.lat - 0.009).toFixed(5)), lng: Number((destSeed.lng - 0.004).toFixed(5)), priceVnd: 300000, priceNote: '300.000đ', highlight: isEn ? 'Vibrant street food and local desserts.' : 'Ẩm thực đường phố sôi động buổi tối.', openHours: '17:00–23:30', transportHint: isEn ? 'Walk / Taxi' : 'Đi bộ / Taxi', durationMin: 90, recommendedPeriod: 'evening', selected: false, day: Math.min(2, days) }
    ];

    const flightSum = flights[0].estimatedPriceVnd + returnFlights[0].estimatedPriceVnd;
    const hotelSum = hotels[0].totalEstimatedVnd;
    const foodSum = 600000 * days * guests;
    const playSum = 450000 * days * guests;
    const transportSum = Math.ceil((220000 * days * guests) / 100000) * 100000;
    const totalVnd = flightSum + hotelSum + foodSum + playSum + transportSum;

    const draftPlan: TripPlan = {
        id: `trip-web-${Date.now()}`,
        mode: 'live',
        createdAt: new Date().toISOString(),
        request: { ...req, origin: orig, destination: dest, days, hotelRooms: rooms, flightCabin: cabin, lang },
        headline: isEn ? `${days}-Day ${dest} Travel Plan` : `Hành trình ${days} ngày khám phá ${dest}`,
        summary: `${orig} → ${dest} (${req.departDate} — ${req.returnDate})`,
        flights,
        returnFlights,
        hotels,
        places,
        itinerary: [],
        budget: {
            currency: 'VND',
            totalVnd,
            perPersonVnd: Math.round(totalVnd / guests),
            items: [
                {
                    label: isEn ? 'Round-trip flights' : 'Vé máy bay khứ hồi',
                    amountVnd: flightSum,
                    subItems: [
                        { label: `${isEn ? 'Outbound' : 'Chiều đi'}: ${flights[0].airline} (${flights[0].departureTime})`, amountVnd: flights[0].estimatedPriceVnd },
                        { label: `${isEn ? 'Return' : 'Chiều về'}: ${returnFlights[0].airline} (${returnFlights[0].departureTime})`, amountVnd: returnFlights[0].estimatedPriceVnd }
                    ]
                },
                {
                    label: isEn ? `Hotel (${nights} nights, ${rooms} rooms)` : `Khách sạn (${nights} đêm, ${rooms} phòng)`,
                    amountVnd: hotelSum,
                    subItems: [{ label: `${hotels[0].name} (${nights} ${isEn ? 'nights' : 'đêm'} × ${rooms} ${isEn ? 'rooms' : 'phòng'})`, amountVnd: hotelSum }]
                },
                { label: isEn ? 'Dining & Coffee' : 'Ăn uống & Cà phê', amountVnd: foodSum },
                { label: isEn ? 'Attractions & Tickets' : 'Vé tham quan & Trải nghiệm', amountVnd: playSum },
                { label: isEn ? 'Local transport' : 'Di chuyển nội địa', amountVnd: transportSum }
            ]
        },
        checklist: isEn
            ? [
                { id: 'ck-1', text: 'Verify passport / ID and flight check-in window', done: false },
                { id: 'ck-2', text: 'Compare live fares on Google Flights & Trip.com', done: false },
                { id: 'ck-3', text: 'Save offline JSON backup before departure', done: false }
            ]
            : [
                { id: 'ck-1', text: 'Kiểm tra hộ chiếu / CCCD và giờ làm thủ tục bay', done: false },
                { id: 'ck-2', text: 'Đối chiếu giá thực tế qua liên kết Google Flights & Trip.com', done: false },
                { id: 'ck-3', text: 'Xuất file JSON hoặc Google Sheet để xem ngoại tuyến', done: false }
            ],
        sources: [
            { title: `Google Flights — ${orig} (${origSeed.iata}) → ${dest} (${destSeed.iata})`, url: 'https://www.google.com/travel/flights', source: 'Google Flights' },
            { title: `Trip.com — ${dest}`, url: 'https://www.trip.com/', source: 'Trip.com' }
        ],
        notebookSummary: ''
    };

    const { routes, updatedPlaces } = optimizeTripRoutes(places, days, {});
    return {
        ...draftPlan,
        places: updatedPlaces,
        itinerary: buildItineraryFromRoutes(draftPlan, routes, lang)
    };
}
