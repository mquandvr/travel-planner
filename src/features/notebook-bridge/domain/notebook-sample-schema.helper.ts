import type { NotebookScope } from './notebook-schema.types';

export function buildSampleJsonSchema(scope: NotebookScope): string {
    const flightSample = {
        id: 'nb-fl-out-1',
        mode: 'flight',
        leg: 'outbound',
        airline: 'Vietnam Airlines',
        flightNumber: 'VN 118',
        route: 'SGN → DAD',
        departureTime: '08:15',
        arrivalTime: '09:45',
        duration: '1h 30m',
        stops: { vi: 'Bay thẳng', en: 'Nonstop' },
        cabin: { vi: 'Phổ thông', en: 'Economy' },
        estimatedPriceVnd: 1550000,
        badge: { vi: 'Giờ đẹp', en: 'Best timing' },
        reason: { vi: 'Bay thẳng sáng sớm, tiết kiệm thời gian.', en: 'Direct morning flight maximizing day 1.' },
        verifiedSource: 'Vietnam Airlines & Google Flights'
    };

    const trainSample = {
        id: 'nb-tr-out-1',
        mode: 'train',
        leg: 'outbound',
        trainCode: 'SE3',
        trainType: 'regular',
        maxSpeedKmh: 90,
        operator: { vi: 'Đường sắt Việt Nam (VNR)', en: 'Vietnam Railways (VNR)' },
        departureStation: {
            stationCode: 'SGN',
            name: { vi: 'Ga Sài Gòn', en: 'Saigon Railway Station' },
            address: { vi: '01 Nguyễn Thông, Quận 3, TP.HCM', en: '01 Nguyen Thong St, District 3, HCMC' },
            stationLat: 10.7826,
            stationLng: 106.6774
        },
        arrivalStation: {
            stationCode: 'DAD',
            name: { vi: 'Ga Đà Nẵng', en: 'Da Nang Railway Station' },
            address: { vi: '791 Hải Phòng, Thanh Khê, Đà Nẵng', en: '791 Hai Phong St, Thanh Khe, Da Nang' },
            stationLat: 16.0715,
            stationLng: 108.2121
        },
        departureTime: '19:25',
        arrivalTime: '11:55',
        duration: '16g 30p',
        durationMin: 990,
        timeSlot: 'night',
        seatClass: 'berth_4_vip',
        seatOptions: [
            { seatClass: 'soft_seat', label: { vi: 'Ghế ngồi mềm điều hòa', en: 'AC Soft Seat' }, estimatedPriceVnd: 680000 },
            { seatClass: 'berth_6', label: { vi: 'Giường nằm khoang 6', en: '6-Berth Sleeper' }, estimatedPriceVnd: 920000 },
            { seatClass: 'berth_4_vip', label: { vi: 'Giường nằm khoang 4 (VIP)', en: '4-Berth VIP Sleeper' }, estimatedPriceVnd: 1120000 },
            { seatClass: 'business_hsr', label: { vi: 'Hạng thương gia (Tàu cao tốc)', en: 'Business Class (HSR)' }, estimatedPriceVnd: 2450000 }
        ],
        stops: { vi: 'Chạy thẳng', en: 'Direct rail' },
        cabin: { vi: 'Giường nằm khoang 4 (VIP)', en: '4-Berth VIP Sleeper' },
        estimatedPriceVnd: 1120000,
        isCombinedLeg: false,
        combinedTransferNote: { vi: '', en: '' },
        badge: { vi: 'Tàu Thống Nhất', en: 'Reunification Express' },
        reason: { vi: 'Tàu đêm giường nằm khoang 4 êm ái, đến trung tâm buổi trưa.', en: 'Smooth overnight 4-berth sleeper arriving downtown at noon.' },
        verifiedSource: 'dsvn.vn & OpenStreetMap'
    };

    const hotelSample = {
        id: 'nb-ht-1',
        subCategory: 'hotel',
        name: { vi: 'Khách sạn Sala Đà Nẵng Beach', en: 'Sala Danang Beach Hotel' },
        area: { vi: 'Mỹ Khê, Sơn Trà', en: 'My Khe Beach, Son Tra' },
        address: { vi: '36-38 Lâm Hoành, Sơn Trà, Đà Nẵng', en: '36-38 Lam Hoanh St, Son Tra, Da Nang' },
        description: { vi: 'Gần biển Mỹ Khê, hồ bơi vô cực tầng thượng.', en: 'Near My Khe Beach with rooftop infinity pool.' },
        amenities: { vi: ['Hồ bơi', 'Bữa sáng', 'Vòi xịt', 'Wi-Fi'], en: ['Pool', 'Breakfast', 'Bidet sprayer', 'Wi-Fi'] },
        transportHint: { vi: 'Cách sân bay 15 phút đi taxi/Grab', en: '15-min taxi/Grab from the airport' },
        stars: '4★',
        rating: 9.0,
        estimatedNightlyVnd: 1850000,
        openingHours: '24/7',
        durationMin: 720,
        recommendedPeriod: 'evening',
        lat: 16.0602,
        lng: 108.2454,
        imageUrl: '',
        imageUrls: [],
        propertyType: 'hotel',
        freeCancellation: true,
        breakfastIncluded: true,
        hasPool: true,
        nearBeach: true,
        hasBidet: true,
        verifiedSource: 'Booking.com & OpenStreetMap Nominatim'
    };

    const foodSample = {
        id: 'nb-food-1',
        category: 'food',
        subCategory: 'specialty',
        name: { vi: 'Mì Quảng Bà Mua', en: 'Mi Quang Ba Mua' },
        area: { vi: 'Hải Châu', en: 'Hai Chau' },
        address: { vi: '19 Trần Bình Trọng, Hải Châu, Đà Nẵng', en: '19 Tran Binh Trong St, Hai Chau, Da Nang' },
        description: { vi: 'Thương hiệu mì Quảng lâu đời đậm vị bản địa.', en: 'Long-standing local brand serving classic Mi Quang.' },
        amenities: { vi: ['Máy lạnh', 'Thanh toán thẻ', 'Giao hàng'], en: ['AC', 'Card accepted', 'Takeaway'] },
        signature: { vi: 'Mì Quảng gà, Mì Quảng ếch', en: 'Chicken Mi Quang, Frog Mi Quang' },
        signatureItems: { vi: ['Mì Quảng gà', 'Mì Quảng ếch', 'Bánh tráng mè'], en: ['Chicken Mi Quang', 'Frog Mi Quang', 'Sesame rice cracker'] },
        transportHint: { vi: 'Đi bộ hoặc Grab 5 phút từ trung tâm', en: 'Walk or 5-min Grab from city center' },
        rating: 4.6,
        priceVnd: 65000,
        openingHours: '06:30-21:30',
        durationMin: 60,
        recommendedPeriod: 'lunch',
        lat: 16.0694,
        lng: 108.2212,
        imageUrl: '',
        imageUrls: [],
        verifiedSource: 'Google Maps & Michelin Guide'
    };

    const activitySample = {
        id: 'nb-act-1',
        category: 'play',
        subCategory: 'culture',
        name: { vi: 'Bảo tàng Điêu khắc Chăm', en: 'Museum of Cham Sculpture' },
        area: { vi: 'Hải Châu', en: 'Hai Chau' },
        address: { vi: '02 Đường 2 Tháng 9, Hải Châu, Đà Nẵng', en: '02 2 Thang 9 St, Hai Chau, Da Nang' },
        description: { vi: 'Bộ sưu tập hiện vật Chăm Pa lớn nhất thế giới.', en: 'World largest collection of Cham sandstone artifacts.' },
        amenities: { vi: ['Audio guide', 'Bãi giữ xe', 'Nhà vệ sinh'], en: ['Audio guide', 'Parking', 'Restrooms'] },
        signatureItems: { vi: ['Hiện vật Trà Kiệu', 'Kiến trúc Pháp cổ'], en: ['Tra Kieu relics', 'French colonial architecture'] },
        transportHint: { vi: 'Ngay chân cầu Rồng, dễ đi bộ', en: 'Right by Dragon Bridge, walkable' },
        rating: 4.7,
        priceVnd: 60000,
        openingHours: '07:00-17:00',
        durationMin: 90,
        recommendedPeriod: 'morning',
        lat: 16.0605,
        lng: 108.2233,
        imageUrl: '',
        imageUrls: [],
        verifiedSource: 'Wikipedia & OpenStreetMap Overpass'
    };

    const itineraryDaySample = {
        dayNumber: 1,
        date: '2027-02-06',
        dayTitle: { vi: 'Ngày 1: Khám phá trung tâm & ẩm thực bản địa', en: 'Day 1: Downtown & Local Culinary Discovery' },
        stops: [
            {
                id: 'nb-stop-d1-1',
                refItemId: 'nb-act-1',
                category: 'play',
                subCategory: 'culture',
                period: 'morning',
                startTime: '09:15',
                endTime: '10:45',
                durationMin: 90,
                bufferMin: 15,
                dataOrigin: 'notebook-auto-planned',
                name: { vi: 'Bảo tàng Điêu khắc Chăm', en: 'Museum of Cham Sculpture' },
                area: { vi: 'Hải Châu', en: 'Hai Chau' },
                address: { vi: '02 Đường 2 Tháng 9, Hải Châu, Đà Nẵng', en: '02 2 Thang 9 St, Hai Chau, Da Nang' },
                description: { vi: 'Bộ sưu tập hiện vật Chăm Pa lớn nhất thế giới.', en: 'World largest collection of Cham sandstone artifacts.' },
                amenities: { vi: ['Audio guide', 'Bãi giữ xe'], en: ['Audio guide', 'Parking'] },
                signatureItems: { vi: ['Hiện vật Trà Kiệu', 'Kiến trúc Pháp cổ'], en: ['Tra Kieu relics', 'French colonial architecture'] },
                transportHint: { vi: 'Ngay chân cầu Rồng, dễ đi bộ', en: 'Right by Dragon Bridge, walkable' },
                travelNote: { vi: 'Di chuyển từ khách sạn mất khoảng 15 phút', en: 'About 15 mins from hotel' },
                rating: 4.7,
                priceVnd: 60000,
                openingHours: '07:00-17:00',
                lat: 16.0605,
                lng: 108.2233,
                sourceLink: 'https://www.openstreetmap.org/',
                imageUrl: '',
                imageUrls: [],
                verifiedSource: 'Wikipedia & OpenStreetMap Overpass'
            },
            {
                id: 'nb-stop-d1-2',
                refItemId: 'nb-food-1',
                category: 'food',
                subCategory: 'specialty',
                period: 'lunch',
                startTime: '11:30',
                endTime: '12:30',
                durationMin: 60,
                bufferMin: 15,
                dataOrigin: 'notebook-auto-planned',
                name: { vi: 'Mì Quảng Bà Mua', en: 'Mi Quang Ba Mua' },
                area: { vi: 'Hải Châu', en: 'Hai Chau' },
                address: { vi: '19 Trần Bình Trọng, Hải Châu, Đà Nẵng', en: '19 Tran Binh Trong St, Hai Chau, Da Nang' },
                description: { vi: 'Thương hiệu mì Quảng lâu đời đậm vị bản địa.', en: 'Long-standing local brand serving classic Mi Quang.' },
                amenities: { vi: ['Máy lạnh', 'Thanh toán thẻ'], en: ['AC', 'Card accepted'] },
                signature: { vi: 'Mì Quảng gà, Mì Quảng ếch', en: 'Chicken Mi Quang, Frog Mi Quang' },
                signatureItems: { vi: ['Mì Quảng gà', 'Mì Quảng ếch'], en: ['Chicken Mi Quang', 'Frog Mi Quang'] },
                transportHint: { vi: 'Grab 5 phút từ bảo tàng', en: '5-min Grab from the museum' },
                travelNote: { vi: 'Cách bảo tàng khoảng 1.4 km (đi Grab 5 phút)', en: 'About 1.4 km from museum (5-min Grab)' },
                rating: 4.6,
                priceVnd: 65000,
                openingHours: '06:30-21:30',
                lat: 16.0694,
                lng: 108.2212,
                sourceLink: 'https://www.openstreetmap.org/',
                imageUrl: '',
                imageUrls: [],
                verifiedSource: 'Google Maps & Michelin Guide'
            }
        ]
    };

    if (scope === 'flights') return JSON.stringify({ flights: [flightSample], trains: [trainSample] }, null, 2);
    if (scope === 'hotels') return JSON.stringify({ hotels: [hotelSample] }, null, 2);
    if (scope === 'foods') return JSON.stringify({ foods: [foodSample] }, null, 2);
    if (scope === 'activities') return JSON.stringify({ activities: [activitySample] }, null, 2);
    if (scope === 'food_play') return JSON.stringify({ foods: [foodSample], activities: [activitySample], itineraryDays: [itineraryDaySample] }, null, 2);
    if (scope === 'auto_itinerary') {
        return JSON.stringify({
            meta: {
                origin: { vi: 'TP. Hồ Chí Minh', en: 'Ho Chi Minh City' },
                destination: { vi: 'Đà Nẵng', en: 'Da Nang' },
                startDate: '2027-02-06',
                endDate: '2027-02-11',
                days: 6,
                adults: 2,
                children: 0,
                timezoneOffset: 7,
                currency: 'VND'
            },
            flights: [],
            trains: [],
            hotels: [],
            foods: [foodSample],
            activities: [activitySample],
            itineraryDays: [itineraryDaySample]
        }, null, 2);
    }
    return JSON.stringify({
        flights: [flightSample],
        trains: [trainSample],
        hotels: [hotelSample],
        foods: [foodSample],
        activities: [activitySample],
        itineraryDays: [itineraryDaySample],
        sources: [{ title: 'OpenStreetMap Nominatim', url: 'https://nominatim.openstreetmap.org/', source: 'OSM' }]
    }, null, 2);
}
