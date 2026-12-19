import type { FlightOption, HotelOption, LangCode, TripPlace, TripPlan, TripRequest } from '../../../core';
import { findCityEntry } from '../../trip-form/domain/city-catalog';
import { buildItineraryFromRoutes, optimizeTripRoutes } from './route-optimizer';
import { generateSimulatedTripWeather } from './weather-sim.helper';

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

function buildGoogleFlightsDeepLink(origIata: string, destIata: string, dep: string, ret: string, airline: string): string {
    const q = ret
        ? `Flights from ${origIata} to ${destIata} on ${dep} through ${ret} ${airline}`
        : `Flights from ${origIata} to ${destIata} on ${dep} ${airline}`;
    return `https://www.google.com/travel/flights?q=${encodeURIComponent(q)}&curr=VND`;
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

    const depDateFactor = computeDatePriceFactor(req.departDate);
    const retDateFactor = computeDatePriceFactor(req.returnDate || req.departDate);
    const rawSpecs: Array<[string, string, string, string, string, string, string, number, string]> = isIntlRoute
        ? [
            ['China Eastern Airlines', 'MU', 'MU 282', 'Airbus A320neo', '01:15', '06:25', '4h 10m', 3850000, directLabel],
            ['Spring Airlines', '9C', '9C 7552', 'Airbus A320', '02:30', '07:30', '4h 00m', 2590000, directLabel],
            ['VietJet Air', 'VJ', 'VJ 3908', 'Airbus A321neo', '04:10', '09:10', '4h 00m', 2790000, directLabel],
            ['Cathay Pacific', 'CX', 'CX 764', 'Airbus A330', '05:20', '11:55', '5h 35m', 4650000, stopLabel],
            ['Vietnam Airlines', 'VN', 'VN 520', 'Boeing 787', '06:40', '11:25', '3h 45m', 4520000, directLabel],
            ['China Southern Airlines', 'CZ', 'CZ 3068', 'Airbus A321neo', '07:30', '13:15', '4h 45m', 3420000, stopLabel],
            ['Vietnam Airlines', 'VN', 'VN 522', 'Boeing 787', '08:40', '13:15', '3h 35m', 4680000, directLabel],
            ['Juneyao Air', 'HO', 'HO 1326', 'Airbus A321neo', '09:35', '14:40', '4h 05m', 3590000, directLabel],
            ['Air China', 'CA', 'CA 902', 'Airbus A330', '10:25', '15:30', '4h 05m', 4180000, directLabel],
            ['China Eastern Airlines', 'MU', 'MU 284', 'Airbus A321', '11:20', '16:15', '3h 55m', 4020000, directLabel],
            ['EVA Air', 'BR', 'BR 392', 'Boeing 787', '12:50', '19:40', '5h 50m', 4420000, stopLabel],
            ['Juneyao Air', 'HO', 'HO 1328', 'Airbus A321neo', '13:15', '18:20', '4h 05m', 3690000, directLabel],
            ['VietJet Air', 'VJ', 'VJ 3900', 'Airbus A321', '14:15', '19:15', '4h 00m', 3180000, directLabel],
            ['Singapore Airlines', 'SQ', 'SQ 178', 'Boeing 787', '15:55', '23:50', '6h 55m', 5350000, stopLabel],
            ['Vietnam Airlines', 'VN', 'VN 524', 'Airbus A350', '16:50', '21:35', '3h 45m', 4920000, directLabel],
            ['China Southern Airlines', 'CZ', 'CZ 3070', 'Airbus A321neo', '17:35', '23:25', '4h 50m', 3350000, stopLabel],
            ['Air China', 'CA', 'CA 904', 'Airbus A330', '18:30', '23:35', '4h 05m', 4280000, directLabel],
            ['Cathay Pacific', 'CX', 'CX 766', 'Airbus A330', '19:45', '02:20', '5h 35m', 4850000, stopLabel],
            ['VietJet Air', 'VJ', 'VJ 3902', 'Airbus A321neo', '21:25', '02:25', '4h 00m', 2980000, directLabel],
            ['Spring Airlines', '9C', '9C 7558', 'Airbus A320', '23:05', '04:05', '4h 00m', 2690000, directLabel]
        ]
        : [
            ['VietJet Air', 'VJ', 'VJ 612', 'Airbus A320', '00:45', '02:15', '1h 30m', 920000, directLabel],
            ['Vietnam Airlines', 'VN', 'VN 104', 'Airbus A321', '04:55', '06:25', '1h 30m', 1290000, directLabel],
            ['Pacific Airlines', 'BL', 'BL 6012', 'Airbus A320', '05:30', '07:00', '1h 30m', 980000, directLabel],
            ['VietJet Air', 'VJ', 'VJ 620', 'Airbus A320', '06:05', '07:35', '1h 30m', 1030000, directLabel],
            ['Vietnam Airlines', 'VN', 'VN 112', 'Boeing 787', '07:00', '08:30', '1h 30m', 1620000, directLabel],
            ['Vietnam Airlines', 'VN', 'VN 118', 'Airbus A321', '08:15', '09:45', '1h 30m', 1530000, directLabel],
            ['Bamboo Airways', 'QH', 'QH 156', 'Airbus A321', '09:20', '10:50', '1h 30m', 1310000, directLabel],
            ['Vietravel Airlines', 'VU', 'VU 604', 'Airbus A321', '10:15', '11:45', '1h 30m', 1120000, directLabel],
            ['VietJet Air', 'VJ', 'VJ 642', 'Airbus A321', '11:10', '12:40', '1h 30m', 1120000, directLabel],
            ['Pacific Airlines', 'BL', 'BL 6024', 'Airbus A320', '12:25', '13:55', '1h 30m', 1140000, directLabel],
            ['Bamboo Airways', 'QH', 'QH 152', 'Airbus A320neo', '13:30', '15:00', '1h 30m', 1270000, directLabel],
            ['Vietnam Airlines', 'VN', 'VN 126', 'Airbus A321', '14:40', '16:10', '1h 30m', 1480000, directLabel],
            ['Vietravel Airlines', 'VU', 'VU 608', 'Airbus A321', '15:45', '17:15', '1h 30m', 1190000, directLabel],
            ['Vietnam Airlines', 'VN', 'VN 128', 'Airbus A350', '16:30', '19:45', '3h 15m', 1680000, stopLabel],
            ['VietJet Air', 'VJ', 'VJ 648', 'Airbus A321neo', '17:45', '19:15', '1h 30m', 1090000, directLabel],
            ['Bamboo Airways', 'QH', 'QH 164', 'Airbus A320neo', '18:20', '21:30', '3h 10m', 1350000, stopLabel],
            ['Vietnam Airlines', 'VN', 'VN 134', 'Airbus A321', '19:45', '21:15', '1h 30m', 1390000, directLabel],
            ['Bamboo Airways', 'QH', 'QH 168', 'Airbus A320neo', '20:30', '22:00', '1h 30m', 1240000, directLabel],
            ['VietJet Air', 'VJ', 'VJ 656', 'Airbus A321', '21:55', '23:25', '1h 30m', 1010000, directLabel],
            ['Pacific Airlines', 'BL', 'BL 6040', 'Airbus A320', '23:10', '00:40', '1h 30m', 960000, directLabel]
        ];

    const outSpecs = req.directOnly
        ? rawSpecs.filter(s => s[8] === directLabel)
        : rawSpecs;

    const flights: FlightOption[] = outSpecs.map((s, i) => {
        const hasChecked = !/vietjet|spring|airasia|pacific/i.test(s[0]);
        return {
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
            estimatedPriceVnd: Math.round((s[7] * cabinMult * depDateFactor) / 10000) * 10000 * guests,
            badge: i === 0 ? (isEn ? 'Best Balance' : 'Cân bằng nhất') : (i === 1 ? (isEn ? 'Best Value' : 'Giá tốt') : ''),
            reason: hasChecked
                ? (isEn ? 'Includes 23kg checked bag · direct Google Flights & Trip.com links.' : 'Đã gồm 23kg hành lý ký gửi · liên kết trực tiếp Google Flights & Trip.com.')
                : (isEn ? '7kg carry-on included · direct Google Flights & Trip.com links.' : 'Gồm 7kg xách tay · liên kết trực tiếp Google Flights & Trip.com.'),
            bookingUrl: buildGoogleFlightsDeepLink(origSeed.iata, destSeed.iata, req.departDate, req.returnDate, s[0]),
            selected: i === 0
        };
    });

    const returnFlights: FlightOption[] = outSpecs.map((s, i) => {
        const hasChecked = !/vietjet|spring|airasia|pacific/i.test(s[0]);
        return {
            id: `fl-ret-${i + 1}`,
            leg: 'return',
            airline: s[0],
            airlineCode: s[1],
            flightNumber: `${s[1]} ${Number(s[2].split(' ')[1] || 200) + 1}`,
            aircraft: s[3],
            originAirport: `${dest} (${destSeed.iata})`,
            destinationAirport: `${orig} (${origSeed.iata})`,
            route: `${dest} (${destSeed.iata}) → ${orig} (${origSeed.iata})`,
            departureTime: ['14:25', '17:50', '20:15', '09:30', '12:10', '16:40', '22:15', '08:05', '11:40', '15:20', '18:55', '21:10'][i % 12],
            arrivalTime: ['18:10', '21:45', '00:05', '13:20', '16:05', '20:30', '02:10', '11:55', '15:30', '19:10', '22:45', '01:05'][i % 12],
            duration: s[6],
            stops: s[8],
            cabin,
            estimatedPriceVnd: Math.round((s[7] * 0.94 * cabinMult * retDateFactor) / 10000) * 10000 * guests,
            badge: i === 0 ? (isEn ? 'Best Balance' : 'Cân bằng nhất') : '',
            reason: hasChecked
                ? (isEn ? 'Return leg · 23kg checked bag included.' : 'Chuyến chiều về · đã gồm 23kg hành lý ký gửi.')
                : (isEn ? 'Return leg · 7kg carry-on included.' : 'Chuyến chiều về · gồm 7kg xách tay.'),
            bookingUrl: buildGoogleFlightsDeepLink(destSeed.iata, origSeed.iata, req.returnDate || req.departDate, '', s[0]),
            selected: i === 0
        };
    });

    const coastalIatas = new Set(['DAD', 'PQC', 'CXR', 'UIH', 'HKT', 'DPS', 'PUS', 'SYD']);
    const isCoastal = coastalIatas.has(destSeed.iata);

    const hotelSpecs: Array<[string, string, 'hotel' | 'resort' | 'apartment', string, number, string, number, number, string]> = [
        [`${dest} Central Signature Hotel`, '4★', 'hotel', '9.4 / 10', 1950000, 'assets/hotels/hotel-city-design.webp', 0.004, 0.003, `18 Central Avenue, ${dest}`],
        [`${dest} Grand Riverside Hotel`, '5★', 'hotel', '9.5 / 10', 2950000, 'assets/hotels/hotel-river-tower.webp', -0.006, 0.008, `88 Riverside Blvd, ${dest}`],
        [`${dest} Boutique Old Quarter`, '3★', 'hotel', '9.2 / 10', 1280000, 'assets/hotels/hotel-boutique-oldtown.webp', 0.009, -0.005, `42 Heritage Street, ${dest}`],
        [`${dest} Panorama Resort & Spa`, '5★', 'resort', '9.6 / 10', 3650000, 'assets/hotels/hotel-beach-infinity.webp', -0.011, 0.012, `105 Panorama Road, ${dest}`],
        [`${dest} Skyline Serviced Apartment`, '4★', 'apartment', '9.3 / 10', 1680000, 'assets/hotels/hotel-family-suite.webp', 0.007, 0.009, `62 Skyline Tower, ${dest}`],
        [`${dest} Metropolo Heritage Hotel`, '4★', 'hotel', '9.4 / 10', 2180000, 'assets/hotels/hotel-lobby-lounge.webp', 0.002, -0.008, `120 East Boulevard, ${dest}`],
        [`${dest} Garden Residence Suites`, '4★', 'apartment', '9.1 / 10', 1540000, 'assets/hotels/hotel-luxury-bath.webp', -0.008, -0.006, `75 Park Lane, ${dest}`],
        [`${dest} Urban Comfort Inn`, '3★', 'hotel', '8.9 / 10', 1120000, 'assets/hotels/hotel-breakfast-buffet.webp', 0.012, 0.004, `29 Metro Road, ${dest}`],
        [`${dest} Horizon Executive Hotel`, '5★', 'hotel', '9.6 / 10', 3280000, 'assets/hotels/hotel-rooftop-bar.webp', -0.004, 0.014, `210 Financial Street, ${dest}`],
        [`${dest} Oasis Villa & Retreat`, '4★', 'resort', '9.3 / 10', 2490000, 'assets/hotels/hotel-resort-villa.webp', 0.014, -0.011, `55 Bayview Road, ${dest}`]
    ];

    const reqStar = String(req.hotelStars || 'all').replace(/★/g, '').trim();
    const reqProp = String(req.hotelPropertyType || 'all').toLowerCase();
    const filteredHotels = hotelSpecs.filter(h => {
        if (reqStar && reqStar !== 'all' && reqStar !== 'any' && h[1].replace(/★/g, '') !== reqStar) return false;
        if (reqProp && reqProp !== 'all' && reqProp !== 'any') {
            if (reqProp === 'hotels' || reqProp === 'hotel') {
                if (h[2] !== 'hotel' && h[2] !== 'resort') return false;
            } else if (reqProp === 'homes' || reqProp === 'apartment') {
                if (h[2] !== 'apartment') return false;
            } else if (h[2] !== reqProp) {
                return false;
            }
        }
        return true;
    });
    const activeHotelSpecs = filteredHotels.length > 0 ? filteredHotels : hotelSpecs;

    const hotels: HotelOption[] = activeHotelSpecs.map((h, i) => {
        const nightly = Math.round((h[4] * depDateFactor) / 10000) * 10000;
        return {
            id: `ht-gh-${i + 1}`,
            name: h[0],
            stars: h[1],
            area: isEn ? `${dest} Center` : `Trung tâm ${dest}`,
            address: h[8],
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
            estimatedNightlyVnd: nightly,
            totalEstimatedVnd: nightly * nights * rooms,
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
        };
    });

    const places: TripPlace[] = [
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
            highlight: isEn ? `Return flight ${returnFlights[0].airline} (${returnFlights[0].departureTime} → ${returnFlights[0].arrivalTime}).` : `Chuyến bay về ${returnFlights[0].airline} (${returnFlights[0].departureTime} → ${returnFlights[0].arrivalTime}).`,
            openHours: '24/7',
            transportHint: isEn ? 'Airport Express / Taxi' : 'Tàu sân bay / Taxi',
            durationMin: 60,
            recommendedPeriod: 'afternoon',
            selected: true,
            day: days,
            days: [days]
        },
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
            recommendedPeriod: 'morning',
            selected: true,
            day: 1,
            days: [1]
        },
        { id: 'pl-gh-2', name: isEn ? `${dest} Old Quarter & Promenade` : `Phố cổ & Đại lộ trung tâm ${dest}`, category: 'play', address: dest, area: dest, lat: Number((destSeed.lat + 0.008).toFixed(5)), lng: Number((destSeed.lng + 0.006).toFixed(5)), priceVnd: 0, priceNote: isEn ? 'Free' : 'Miễn phí', highlight: isEn ? 'Iconic architecture and evening stroll.' : 'Kiến trúc biểu tượng và dạo phố buổi tối.', openHours: '07:00–22:00', transportHint: isEn ? 'Walk / Metro' : 'Đi bộ / Metro', durationMin: 90, recommendedPeriod: 'morning', selected: false, day: 1, days: [] },
        { id: 'pl-gh-3', name: isEn ? `${dest} Local Signature Kitchen` : `Quán đặc sản bản địa ${dest}`, category: 'food', address: dest, area: dest, lat: Number((destSeed.lat - 0.005).toFixed(5)), lng: Number((destSeed.lng + 0.004).toFixed(5)), priceVnd: 250000, priceNote: '250.000đ', highlight: isEn ? 'Authentic regional specialties.' : 'Đặc sản địa phương được đánh giá cao.', openHours: '10:00–21:30', transportHint: isEn ? 'Walk / Taxi' : 'Đi bộ / Taxi', durationMin: 60, recommendedPeriod: 'lunch', selected: false, day: 1, days: [] },
        { id: 'pl-gh-4', name: isEn ? `${dest} Cultural Museum & Park` : `Bảo tàng & Công viên văn hóa ${dest}`, category: 'play', address: dest, area: dest, lat: Number((destSeed.lat + 0.012).toFixed(5)), lng: Number((destSeed.lng - 0.009).toFixed(5)), priceVnd: 150000, priceNote: '150.000đ', highlight: isEn ? 'History, art, and scenic photo spots.' : 'Không gian văn hóa, lịch sử và điểm check-in nổi bật.', openHours: '08:30–17:30', transportHint: 'Metro / Taxi', durationMin: 120, recommendedPeriod: 'morning', selected: false, day: Math.min(2, days), days: [] },
        { id: 'pl-gh-5', name: isEn ? `${dest} Night Food Street` : `Phố ẩm thực đêm ${dest}`, category: 'food', address: dest, area: dest, lat: Number((destSeed.lat - 0.009).toFixed(5)), lng: Number((destSeed.lng - 0.004).toFixed(5)), priceVnd: 300000, priceNote: '300.000đ', highlight: isEn ? 'Vibrant street food and local desserts.' : 'Ẩm thực đường phố sôi động buổi tối.', openHours: '17:00–23:30', transportHint: isEn ? 'Walk / Taxi' : 'Đi bộ / Taxi', durationMin: 90, recommendedPeriod: 'evening', selected: false, day: Math.min(2, days), days: [] }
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
        weather: generateSimulatedTripWeather(orig, dest, req.departDate, req.returnDate, destSeed.lat, origSeed.lat, lang),
        notebookSummary: ''
    };

    const { routes, updatedPlaces } = optimizeTripRoutes(places, days, {});
    return {
        ...draftPlan,
        places: updatedPlaces,
        itinerary: buildItineraryFromRoutes(draftPlan, routes, lang)
    };
}
