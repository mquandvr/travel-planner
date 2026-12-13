import type { FlightOption, HotelOption, ItineraryDay, LangCode, TripPlace, TripPlan, TripRequest } from '../../../core';

function addIsoDays(isoDate: string, offset: number): string {
    const parts = String(isoDate || '').split('-').map(Number);
    if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
    const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + offset));
    return d.toISOString().slice(0, 10);
}

function norm(s: string): string {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').trim();
}

function resolveCitySeed(dest: string): { iata: string; lat: number; lng: number; isIntl: boolean } {
    const k = norm(dest);
    if (k.includes('thuong hai') || k.includes('shanghai')) return { iata: 'PVG', lat: 31.2304, lng: 121.4737, isIntl: true };
    if (k.includes('tokyo') || k.includes('nhat ban')) return { iata: 'NRT', lat: 35.6762, lng: 139.6503, isIntl: true };
    if (k.includes('seoul') || k.includes('han quoc')) return { iata: 'ICN', lat: 37.5665, lng: 126.978, isIntl: true };
    if (k.includes('bangkok') || k.includes('thai lan')) return { iata: 'BKK', lat: 13.7563, lng: 100.5018, isIntl: true };
    if (k.includes('singapore')) return { iata: 'SIN', lat: 1.3521, lng: 103.8198, isIntl: true };
    if (k.includes('ha noi') || k.includes('hanoi')) return { iata: 'HAN', lat: 21.0285, lng: 105.8542, isIntl: false };
    if (k.includes('phu quoc')) return { iata: 'PQC', lat: 10.227, lng: 103.9672, isIntl: false };
    return { iata: 'DAD', lat: 16.0544, lng: 108.2222, isIntl: false };
}

export function createServerlessTripPlan(req: TripRequest, lang: LangCode): TripPlan {
    const isEn = lang === 'en';
    const days = Math.max(1, Math.min(14, Math.round(req.days || 4)));
    const nights = Math.max(1, days - 1);
    const guests = Math.max(1, (req.adults || 2) + (req.children || 0));
    const rooms = Math.max(1, req.hotelRooms || Math.ceil(guests / 2));
    const orig = req.origin || (isEn ? 'Ho Chi Minh City' : 'TP. Hồ Chí Minh');
    const dest = req.destination || (isEn ? 'Da Nang' : 'Đà Nẵng');
    const seed = resolveCitySeed(dest);
    const cabin = req.flightCabin || (isEn ? 'Economy' : 'Phổ thông');
    const directLabel = isEn ? 'Direct' : 'Bay thẳng';
    const stopLabel = isEn ? '1 stop' : '1 điểm dừng';

    const outSpecs: Array<[string, string, string, string, string, string, string, number, string]> = seed.isIntl
        ? [
            ['China Eastern Airlines', 'MU', 'MU 282', 'Airbus A330', '02:00', '07:15', '3h 15m', 4420000, directLabel],
            ['Spring Airlines', '9C', '9C 7558', 'Airbus A320', '23:05', '04:05', '4h 00m', 2680000, directLabel],
            ['Vietnam Airlines', 'VN', 'VN 522', 'Boeing 787', '08:40', '13:15', '3h 35m', 4680000, directLabel],
            ['VietJet Air', 'VJ', 'VJ 3900', 'Airbus A321', '14:15', '19:15', '4h 00m', 3180000, directLabel],
            ['Juneyao Air', 'HO', 'HO 1328', 'Airbus A320neo', '13:15', '18:20', '4h 05m', 3770000, directLabel],
            ['China Southern Airlines', 'CZ', 'CZ 3070', 'Airbus A321neo', '10:50', '16:40', '4h 50m', 3350000, stopLabel]
        ]
        : [
            ['Vietnam Airlines', 'VN', 'VN 118', 'Airbus A321', '08:15', '09:45', '1h 30m', 1530000, directLabel],
            ['VietJet Air', 'VJ', 'VJ 642', 'Airbus A321', '11:10', '12:40', '1h 30m', 1120000, directLabel],
            ['Bamboo Airways', 'QH', 'QH 152', 'Airbus A320neo', '13:30', '15:00', '1h 30m', 1270000, directLabel],
            ['Vietravel Airlines', 'VU', 'VU 608', 'Airbus A321', '16:20', '17:50', '1h 30m', 1190000, directLabel],
            ['Vietnam Airlines', 'VN', 'VN 134', 'Airbus A321', '19:45', '21:15', '1h 30m', 1390000, directLabel],
            ['VietJet Air', 'VJ', 'VJ 620', 'Airbus A320', '06:05', '07:35', '1h 30m', 1030000, directLabel]
        ];

    const flights: FlightOption[] = outSpecs.map((s, i) => ({
        id: `fl-out-${i + 1}`,
        leg: 'outbound',
        airline: s[0],
        airlineCode: s[1],
        flightNumber: s[2],
        aircraft: s[3],
        originAirport: `${orig} (SGN)`,
        destinationAirport: `${dest} (${seed.iata})`,
        route: `${orig} (SGN) → ${dest} (${seed.iata})`,
        departureTime: s[4],
        arrivalTime: s[5],
        duration: s[6],
        stops: s[8],
        cabin,
        estimatedPriceVnd: s[7] * guests,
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
        originAirport: `${dest} (${seed.iata})`,
        destinationAirport: `${orig} (SGN)`,
        route: `${dest} (${seed.iata}) → ${orig} (SGN)`,
        departureTime: ['14:25', '17:50', '20:15', '09:30', '12:10', '16:40'][i % 6],
        arrivalTime: ['18:10', '21:45', '00:05', '13:20', '16:05', '20:30'][i % 6],
        duration: s[6],
        stops: s[8],
        cabin,
        estimatedPriceVnd: Math.round(s[7] * 0.92) * guests,
        badge: i === 0 ? (isEn ? 'Best Balance' : 'Cân bằng nhất') : '',
        reason: isEn ? 'Return leg schedule with direct Google Flights & Trip.com links.' : 'Chuyến chiều về kèm liên kết tra giá trực tiếp Google Flights & Trip.com.',
        bookingUrl: 'https://www.google.com/travel/flights',
        selected: i === 0
    }));

    const hotelSpecs: Array<[string, string, string, number, string, number, number]> = [
        [`${dest} Central Signature Hotel`, '4★', '9.4 / 10', 1950000, 'assets/hotels/hotel-city-design.webp', 0.004, 0.003],
        [`${dest} Grand Riverside Hotel`, '5★', '9.5 / 10', 2950000, 'assets/hotels/hotel-river-tower.webp', -0.006, 0.008],
        [`${dest} Boutique Old Quarter`, '4★', '9.2 / 10', 1420000, 'assets/hotels/hotel-boutique-oldtown.webp', 0.009, -0.005],
        [`${dest} Panorama Resort & Spa`, '5★', '9.6 / 10', 3650000, 'assets/hotels/hotel-beach-infinity.webp', -0.011, 0.012]
    ];

    const hotels: HotelOption[] = hotelSpecs.map((h, i) => ({
        id: `ht-gh-${i + 1}`,
        name: h[0],
        stars: h[1],
        area: isEn ? `${dest} Center` : `Trung tâm ${dest}`,
        address: `${dest}`,
        distanceNote: isEn ? 'Central transit access' : 'Trung tâm, thuận tiện di chuyển',
        rating: h[2],
        ratingLabel: isEn ? 'Superb' : 'Xuất sắc',
        reviewCountLabel: isEn ? 'Reviews from Trip.com / Google' : 'Đánh giá từ Trip.com / Google',
        imageUrl: h[4],
        images: [h[4], 'assets/hotels/hotel-lobby-lounge.webp', 'assets/hotels/hotel-luxury-bath.webp'],
        propertyType: 'hotel',
        roomType: isEn ? 'Superior King / Twin' : 'Phòng Superior King / Twin',
        checkInTime: '14:00',
        checkOutTime: '12:00',
        freeCancellation: true,
        breakfastIncluded: i !== 2,
        hasPool: i === 1 || i === 3,
        nearBeach: !seed.isIntl,
        hasBidet: true,
        estimatedNightlyVnd: h[3],
        totalEstimatedVnd: h[3] * nights * rooms,
        highlights: [isEn ? 'Central location' : 'Vị trí trung tâm'],
        amenities: isEn
            ? ['Free Wi-Fi', 'Room slippers', 'Toothbrush kit', 'Hair dryer', 'Kettle', 'AC']
            : ['Wi-Fi miễn phí', 'Dép đi trong phòng', 'Bàn chải & đồ vệ sinh', 'Máy sấy tóc', 'Ấm đun nước', 'Điều hòa'],
        ratingsBreakdown: { location: 9.5, cleanliness: 9.4, service: 9.3, facilities: 9.2 },
        reviews: [{ author: 'Trip.com / Google', travelerType: isEn ? 'Verified Guest' : 'Khách lưu trú', score: '9.4', date: '2026-12', comment: isEn ? 'Clean rooms and very convenient central location.' : 'Phòng sạch đẹp, vị trí trung tâm rất tiện di chuyển.' }],
        badge: i === 0 ? (isEn ? 'Top Pick' : 'Đề xuất hàng đầu') : '',
        reason: isEn ? 'Well-located stay with high guest satisfaction and easy transit access.' : 'Vị trí trung tâm thuận tiện, điểm đánh giá khách lưu trú cao.',
        bookingUrl: 'https://www.google.com/travel/hotels',
        lat: Number((seed.lat + h[5]).toFixed(5)),
        lng: Number((seed.lng + h[6]).toFixed(5)),
        selected: i === 0
    }));

    const places: TripPlace[] = [
        { id: 'pl-gh-1', name: hotels[0].name, category: 'hotel', address: dest, area: hotels[0].area, lat: hotels[0].lat!, lng: hotels[0].lng!, priceVnd: hotels[0].estimatedNightlyVnd, priceNote: `${hotels[0].estimatedNightlyVnd.toLocaleString('vi-VN')}đ`, highlight: hotels[0].reason, openHours: '24/7', transportHint: 'Taxi / Metro', durationMin: 30, recommendedPeriod: 'afternoon', selected: true, day: 1 },
        { id: 'pl-gh-2', name: isEn ? `${dest} Old Quarter & Promenade` : `Phố cổ & Đại lộ trung tâm ${dest}`, category: 'play', address: dest, area: dest, lat: Number((seed.lat + 0.008).toFixed(5)), lng: Number((seed.lng + 0.006).toFixed(5)), priceVnd: 0, priceNote: isEn ? 'Free' : 'Miễn phí', highlight: isEn ? 'Iconic architecture and evening stroll.' : 'Kiến trúc biểu tượng và dạo phố buổi tối.', openHours: '07:00–22:00', transportHint: 'Đi bộ / Metro', durationMin: 90, recommendedPeriod: 'morning', selected: true, day: 1 },
        { id: 'pl-gh-3', name: isEn ? `${dest} Local Signature Kitchen` : `Quán đặc sản bản địa ${dest}`, category: 'food', address: dest, area: dest, lat: Number((seed.lat - 0.005).toFixed(5)), lng: Number((seed.lng + 0.004).toFixed(5)), priceVnd: 250000, priceNote: '250.000đ', highlight: isEn ? 'Authentic regional specialties.' : 'Đặc sản địa phương được đánh giá cao.', openHours: '10:00–21:30', transportHint: 'Đi bộ / Taxi', durationMin: 60, recommendedPeriod: 'lunch', selected: true, day: 1 },
        { id: 'pl-gh-4', name: isEn ? `${dest} Cultural Museum & Park` : `Bảo tàng & Công viên văn hóa ${dest}`, category: 'play', address: dest, area: dest, lat: Number((seed.lat + 0.012).toFixed(5)), lng: Number((seed.lng - 0.009).toFixed(5)), priceVnd: 150000, priceNote: '150.000đ', highlight: isEn ? 'History, art, and scenic photo spots.' : 'Không gian văn hóa, lịch sử và điểm check-in nổi bật.', openHours: '08:30–17:30', transportHint: 'Metro / Taxi', durationMin: 120, recommendedPeriod: 'morning', selected: true, day: Math.min(2, days) },
        { id: 'pl-gh-5', name: isEn ? `${dest} Night Food Street` : `Phố ẩm thực đêm ${dest}`, category: 'food', address: dest, area: dest, lat: Number((seed.lat - 0.009).toFixed(5)), lng: Number((seed.lng - 0.004).toFixed(5)), priceVnd: 300000, priceNote: '300.000đ', highlight: isEn ? 'Vibrant street food and local desserts.' : 'Ẩm thực đường phố sôi động buổi tối.', openHours: '17:00–23:30', transportHint: 'Đi bộ / Taxi', durationMin: 90, recommendedPeriod: 'evening', selected: true, day: Math.min(2, days) }
    ];

    const itinerary: ItineraryDay[] = Array.from({ length: days }, (_, idx) => {
        const dNum = idx + 1;
        const dayPlaces = places.filter(p => p.day === dNum);
        return {
            day: dNum,
            date: addIsoDays(req.departDate, idx),
            title: isEn ? `Day ${dNum} — Explore ${dest}` : `Ngày ${dNum} — Khám phá ${dest}`,
            totalDistanceKm: dayPlaces.length > 1 ? 6.5 : 0,
            estimatedDayCostVnd: dayPlaces.reduce((s, p) => s + p.priceVnd, 0),
            blocks: dayPlaces.map((p, bIdx) => ({
                period: p.recommendedPeriod,
                time: ['09:00', '12:00', '15:00', '18:30'][bIdx % 4],
                place: p.name,
                category: p.category,
                placeId: p.id,
                address: p.address,
                openHours: p.openHours,
                estimatedCostVnd: p.priceVnd,
                costNote: p.priceNote,
                transport: p.transportHint,
                lat: p.lat,
                lng: p.lng,
                detail: p.highlight,
                tip: p.transportHint
            }))
        };
    });

    const flightSum = flights[0].estimatedPriceVnd + returnFlights[0].estimatedPriceVnd;
    const hotelSum = hotels[0].totalEstimatedVnd;
    const foodSum = 600000 * days * guests;
    const playSum = 450000 * days * guests;
    const transportSum = Math.ceil((220000 * days * guests) / 100000) * 100000;
    const totalVnd = flightSum + hotelSum + foodSum + playSum + transportSum;

    return {
        id: `trip-web-${Date.now()}`,
        mode: 'live',
        createdAt: new Date().toISOString(),
        request: { ...req, origin: orig, destination: dest, days, lang },
        headline: isEn ? `${days}-Day ${dest} Travel Plan` : `Hành trình ${days} ngày khám phá ${dest}`,
        summary: `${orig} → ${dest} (${req.departDate} — ${req.returnDate})`,
        flights,
        returnFlights,
        hotels,
        places,
        itinerary,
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
                    label: isEn ? `Hotel (${nights} nights, ${rooms} room)` : `Khách sạn (${nights} đêm, ${rooms} phòng)`,
                    amountVnd: hotelSum,
                    subItems: [{ label: `${hotels[0].name} (${nights} ${isEn ? 'nights' : 'đêm'} × ${rooms} ${isEn ? 'room' : 'phòng'})`, amountVnd: hotelSum }]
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
            { title: `Google Flights — ${orig} → ${dest}`, url: 'https://www.google.com/travel/flights', source: 'Google Flights' },
            { title: `Trip.com — ${dest}`, url: 'https://www.trip.com/', source: 'Trip.com' }
        ],
        notebookSummary: ''
    };
}
