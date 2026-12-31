'use strict';

const { buildDemoPlaces } = require('./demo-places');
const { buildDemoHotels } = require('./demo-hotels');
const { buildDestinationGuide } = require('./demo-guide');
const { isShanghaiDestination, buildShanghaiFlights } = require('./shanghai-data');
const { buildYangtzeInterCityLegs } = require('./yangtze-delta-data');

function haversineRoadKm(lat1, lng1, lat2, lng2) {
    const toRad = deg => (deg * Math.PI) / 180;
    const R = 6371;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return Math.round(2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 1.25 * 10) / 10;
}

function buildTransportText(km, isEn) {
    if (km <= 1.0) {
        const mins = Math.max(4, Math.round(km * 13));
        return isEn ? `Walk · ${km} km (~${mins} min · Free)` : `Đi bộ · ${km} km (~${mins} phút · Miễn phí)`;
    }
    if (km <= 4.5) {
        const mins = Math.max(6, Math.round(km * 3.4));
        const cost = Math.max(15000, Math.round((km * 8000) / 1000) * 1000);
        return isEn
            ? `GrabBike / Scooter · ${km} km (~${mins} min · ~${cost.toLocaleString('vi-VN')} ₫)`
            : `GrabBike / Xe máy · ${km} km (~${mins} phút · ~${cost.toLocaleString('vi-VN')} ₫)`;
    }
    const mins = Math.max(12, Math.round(km * 2.6));
    const cost = Math.max(45000, Math.round((15000 + km * 14500) / 5000) * 5000);
    return isEn
        ? `Taxi / GrabCar · ${km} km (~${mins} min · ~${cost.toLocaleString('vi-VN')} ₫)`
        : `Taxi / GrabCar · ${km} km (~${mins} phút · ~${cost.toLocaleString('vi-VN')} ₫)`;
}

function buildTripComLinks(input) {
    const dest = encodeURIComponent(input.destination || '');
    const orig = encodeURIComponent(input.origin || '');
    const checkin = encodeURIComponent(input.departDate || '');
    const checkout = encodeURIComponent(input.returnDate || '');
    return {
        flightsUrl: `https://www.trip.com/flights/?dcity=${orig}&acity=${dest}&ddate=${checkin}&rdate=${checkout}`,
        hotelsUrl: `https://www.trip.com/hotels/list?keyword=${dest}&checkin=${checkin}&checkout=${checkout}`
    };
}

function formatDateDdMmYyyy(isoDate) {
    const parts = String(isoDate || '').split('-');
    return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : String(isoDate || '');
}

function addDays(isoDate, offset) {
    const parts = String(isoDate || '').split('-').map(Number);
    if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
    const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + offset));
    return d.toISOString().slice(0, 10);
}

function buildDemoResearch(input) {
    const isEn = input.lang === 'en';
    const links = buildTripComLinks(input);
    const dest = input.destination;
    const orig = input.origin;
    return {
        mode: 'demo',
        collectedAt: new Date().toISOString(),
        summary: isEn
            ? `Collected flight routes from ${orig} to ${dest}, top-rated ${input.hotelStars || '4★'} hotels, seasonal dining, and transport tips.`
            : `Đã tổng hợp chặng bay ${orig} → ${dest}, khách sạn ${input.hotelStars || '4★'} được đánh giá cao, ẩm thực bản địa và mẹo di chuyển.`,
        notebookUsed: Boolean(input.notebookNotes && input.notebookNotes.trim()),
        notebookSummary: input.notebookNotes ? input.notebookNotes.trim().slice(0, 420) : '',
        citations: [
            { title: `Trip.com — Flights ${orig} to ${dest}`, url: links.flightsUrl, source: 'Trip.com' },
            { title: `Trip.com — Hotels in ${dest}`, url: links.hotelsUrl, source: 'Trip.com' },
            { title: `Wikivoyage — ${dest} Travel Guide`, url: `https://en.wikivoyage.org/wiki/${encodeURIComponent(/thượng hải|thuong hai/i.test(dest) ? 'Shanghai' : /đà nẵng|da nang/i.test(dest) ? 'Da_Nang' : /hà nội|ha noi/i.test(dest) ? 'Hanoi' : dest)}`, source: 'Wikivoyage' },
            { title: `Google Travel — Explore ${dest}`, url: `https://www.google.com/travel/explore?q=${encodeURIComponent(dest)}`, source: 'Google Travel' }
        ]
    };
}

function buildDemoPlan(input, research) {
    const isEn = input.lang === 'en';
    const links = buildTripComLinks(input);
    const totalGuests = Math.max(1, Number(input.adults || 2) + Number(input.children || 0));
    const days = Math.max(1, Math.min(14, Number(input.days || 3)));
    const dest = input.destination;
    const orig = input.origin;
    const cabin = input.flightCabin || (isEn ? 'Economy' : 'Phổ thông');
    const stars = input.hotelStars || '4★';

    const flightPerGuest = cabin.toLowerCase().includes('business') || cabin.toLowerCase().includes('thương') ? 7800000 : 2950000;
    const hotelPerNight = stars.includes('5') ? 3200000 : stars.includes('3') ? 1150000 : 1950000;
    const dateDiffNights = input.departDate && input.returnDate
        ? Math.round((Date.parse(`${input.returnDate}T00:00:00Z`) - Date.parse(`${input.departDate}T00:00:00Z`)) / 86400000)
        : NaN;
    const nights = Number.isFinite(dateDiffNights) && dateDiffNights >= 1 ? dateDiffNights : Math.max(1, days - 1);
    const rooms = Math.max(1, Math.ceil(totalGuests / 2));

    const flights = isShanghaiDestination(dest)
        ? buildShanghaiFlights(input, links, totalGuests, cabin)
        : [
        {
            id: 'fl-1',
            airline: 'Vietnam Airlines',
            route: `${orig} → ${dest}`,
            departureTime: '08:15',
            arrivalTime: '10:05',
            duration: '1h 50m',
            stops: isEn ? 'Direct' : 'Bay thẳng',
            cabin,
            estimatedPriceVnd: flightPerGuest * totalGuests,
            badge: isEn ? 'Best Balance' : 'Cân bằng nhất',
            reason: isEn
                ? 'Morning departure maximizes Day 1, includes checked baggage and high on-time rate.'
                : 'Giờ bay sáng đẹp giúp tận dụng trọn Ngày 1, gồm hành lý ký gửi và tỷ lệ đúng giờ cao.',
            bookingUrl: links.flightsUrl
        },
        {
            id: 'fl-2',
            airline: 'Bamboo Airways / Vietjet',
            route: `${orig} → ${dest}`,
            departureTime: '13:30',
            arrivalTime: '15:20',
            duration: '1h 50m',
            stops: isEn ? 'Direct' : 'Bay thẳng',
            cabin,
            estimatedPriceVnd: Math.round(flightPerGuest * 0.78 * totalGuests),
            badge: isEn ? 'Best Value' : 'Tiết kiệm nhất',
            reason: isEn
                ? 'Lower fare aligned with standard 14:00 hotel check-in without early-morning rush.'
                : 'Giá tối ưu và khớp giờ nhận phòng khách sạn 14:00, không cần dậy quá sớm.',
            bookingUrl: links.flightsUrl
        }
    ];

    const hotels = buildDemoHotels(input, nights, rooms);

    const places = buildDemoPlaces(input, hotelPerNight);
    const airport = places.find(p => p.category === 'airport');
    const selectedHotel = places.find(p => p.category === 'hotel' && p.selected) || places.find(p => p.category === 'hotel');
    const selectedStops = places.filter(p => p.selected && (p.category === 'food' || p.category === 'play'));

    const middleThemesVi = [
        'Khám phá danh thắng biểu tượng, cà phê & đặc sản trưa',
        'Thiên nhiên thư giãn, chợ đặc sản & trải nghiệm bản địa',
        'Phố cổ, văn hóa địa phương & ẩm thực đặc trưng'
    ];
    const middleThemesEn = [
        'Iconic landmarks, specialty coffee & regional lunch',
        'Nature highlights, local market & evening street food',
        'Heritage quarters, local culture & regional dining'
    ];
    const arrivalTheme = isEn
        ? 'Arrival, hotel check-in, local dining & night walk'
        : 'Hạ cánh, nhận phòng, ẩm thực bản địa & dạo phố tối';
    const departureTheme = isEn
        ? 'Morning coffee, souvenirs & airport departure'
        : 'Cà phê sáng, mua quà đặc sản & di chuyển ra sân bay';
    const slotTimes = ['08:30', '10:30', '12:15', '15:00', '18:00', '20:00'];
    const usedStopIds = new Set();

    const itinerary = Array.from({ length: days }, (_, idx) => {
        const dayNum = idx + 1;
        const midList = isEn ? middleThemesEn : middleThemesVi;
        const theme = idx === 0
            ? arrivalTheme
            : (idx === days - 1 && days > 1 ? departureTheme : midList[(idx - 1) % midList.length]);

        const dayPlaces = selectedStops.filter(p => p.day === dayNum && !usedStopIds.has(p.id));
        for (const p of dayPlaces) usedStopIds.add(p.id);

        const ordered = [];
        if (idx === 0 && airport) ordered.push(airport);
        if (selectedHotel) ordered.push(selectedHotel);
        ordered.push(...dayPlaces);
        if (idx === days - 1 && days > 1 && airport) ordered.push(airport);

        let totalDistanceKm = 0;
        let estimatedDayCostVnd = 0;

        const blocks = ordered.map((pl, sIdx) => {
            const prev = sIdx > 0 ? ordered[sIdx - 1] : null;
            const km = prev ? haversineRoadKm(prev.lat, prev.lng, pl.lat, pl.lng) : 0;
            totalDistanceKm += km;
            const isIncludedMain = pl.category === 'hotel' || pl.category === 'airport' || pl.category === 'station';
            const unitCost = isIncludedMain ? 0 : (pl.priceVnd || 0);
            estimatedDayCostVnd += unitCost;
            const period = sIdx <= 1
                ? (isEn ? 'Morning' : 'Sáng')
                : sIdx === 2
                    ? (isEn ? 'Lunch' : 'Trưa')
                    : sIdx === 3
                        ? (isEn ? 'Afternoon' : 'Chiều')
                        : (isEn ? 'Evening' : 'Tối');
            const isHotelBlock = pl.category === 'hotel';
            const hotelPrefix = idx === 0
                ? (isEn ? 'Check-in · ' : 'Nhận phòng · ')
                : (idx === days - 1 && days > 1
                    ? (isEn ? 'Check-out · ' : 'Trả phòng · ')
                    : (isEn ? 'Depart from ' : 'Khởi hành từ '));
            const placeLabel = isHotelBlock ? `${hotelPrefix}${pl.name}` : pl.name;
            const durationMin = isHotelBlock ? (idx === 0 ? 20 : (idx === days - 1 && days > 1 ? 15 : 0)) : (pl.durationMin || 60);
            const costNote = pl.category === 'hotel'
                ? (isEn ? 'Included in hotel' : 'Đã tính trong tiền phòng')
                : (pl.category === 'airport' || pl.category === 'station'
                    ? (isEn ? 'Included in ticket' : 'Đã tính trong vé chặng')
                    : pl.priceNote);

            return {
                period,
                time: slotTimes[Math.min(sIdx, slotTimes.length - 1)],
                durationMin,
                place: placeLabel,
                category: pl.category,
                placeId: pl.id,
                address: pl.address,
                addressEn: pl.addressEn,
                addressVi: pl.addressVi,
                openHours: pl.openHours,
                signatureItems: pl.signatureItems,
                imageUrl: pl.imageUrl,
                dishOrActivity: pl.highlight,
                estimatedCostVnd: unitCost,
                costNote,
                transport: prev ? buildTransportText(km, isEn) : pl.transportHint,
                distanceKm: km,
                lat: pl.lat,
                lng: pl.lng,
                detail: pl.highlight,
                tip: pl.transportHint
            };
        });

        return {
            day: dayNum,
            date: addDays(input.departDate, idx),
            title: theme,
            totalDistanceKm: Math.round(totalDistanceKm * 10) / 10,
            estimatedDayCostVnd,
            blocks
        };
    });

    const flightBudget = flights[0].estimatedPriceVnd;
    const hotelBudget = hotels[0].totalEstimatedVnd;
    const foodBudget = 650000 * days * totalGuests;
    const activityBudget = 450000 * days * totalGuests;
    const transportBudget = 320000 * days;
    const totalVnd = flightBudget + hotelBudget + foodBudget + activityBudget + transportBudget;

    const destNorm = String(dest || '').toLowerCase();
    const isChina = /(shanghai|thượng hải|thuong hai|beijing|bắc kinh|guangzhou|quảng châu|shenzhen|thâm quyến|chengdu|thành đô|hangzhou|hàng châu|china|trung quốc)/.test(destNorm);
    const depMonth = Number(String(input.departDate || '').split('-')[1] || 0);
    const isColdSeason = [11, 12, 1, 2, 3].includes(depMonth) && /(shanghai|thượng hải|thuong hai|beijing|bắc kinh|seoul|tokyo|osaka|sapporo|hokkaido|taipei|đài bắc|sapa|sa pa|hà nội|hanoi|đà lạt|da lat)/.test(destNorm);
    const baseChecklist = isEn
        ? [
            { id: 'ck-1', text: 'Verify passport / ID validity & flight check-in window', done: false },
            { id: 'ck-2', text: 'Compare live flight & hotel prices on Trip.com links', done: false },
            { id: 'ck-3', text: 'Download offline maps & save hotel address', done: false },
            {
                id: 'ck-4',
                text: isColdSeason
                    ? 'Pack warm winter layers (3–10°C), thermal wear, windproof coat & compact umbrella'
                    : 'Pack weather-appropriate layers & power adapter',
                done: false
            }
        ]
        : [
            { id: 'ck-1', text: 'Kiểm tra CCCD / Hộ chiếu và giờ làm thủ tục bay', done: false },
            { id: 'ck-2', text: 'Đối chiếu giá vé & phòng thực tế qua liên kết Trip.com', done: false },
            { id: 'ck-3', text: 'Lưu bản đồ ngoại tuyến và địa chỉ khách sạn', done: false },
            {
                id: 'ck-4',
                text: isColdSeason
                    ? 'Chuẩn bị quần áo giữ ấm (3–10°C), áo giữ nhiệt, áo khoác chống gió & ô/dù nhỏ'
                    : 'Chuẩn bị trang phục theo thời tiết & sạc dự phòng',
                done: false
            }
        ];
    if (isChina) {
        baseChecklist.push(
            {
                id: 'ck-cn-pay',
                text: isEn
                    ? 'Set up Alipay / WeChat Pay & link international Visa/Mastercard'
                    : 'Cài đặt & liên kết thẻ Visa/Mastercard vào Alipay / WeChat Pay',
                done: false
            },
            {
                id: 'ck-cn-esim',
                text: isEn
                    ? 'Get international eSIM / pre-install VPN (for Google, Maps & messaging in China)'
                    : 'Mua eSIM quốc tế / cài sẵn VPN để dùng Google Maps, Zalo tại Trung Quốc',
                done: false
            }
        );
    }

    const interCityLegs = buildYangtzeInterCityLegs(input, totalGuests, isEn);

    return {
        id: `trip-${Date.now()}`,
        mode: 'demo',
        createdAt: new Date().toISOString(),
        request: input,
        headline: isEn
            ? `${days}-Day ${dest} Getaway from ${orig}`
            : `Hành trình ${days} ngày khám phá ${dest} từ ${orig}`,
        summary: isEn
            ? `Curated for ${totalGuests} traveler(s) (${formatDateDdMmYyyy(input.departDate)} → ${formatDateDdMmYyyy(input.returnDate)}), balancing direct flights, ${stars} comfort, and unhurried daily pacing.`
            : `Tối ưu cho ${totalGuests} khách (${formatDateDdMmYyyy(input.departDate)} → ${formatDateDdMmYyyy(input.returnDate)}), cân bằng chuyến bay thuận tiện, lưu trú ${stars} và nhịp độ tham quan thoáng, không chạy sô.`,
        flights,
        ...(interCityLegs.length > 0 ? { interCityLegs } : {}),
        hotels,
        places,
        itinerary,
        budget: {
            currency: 'VND',
            totalVnd,
            perPersonVnd: Math.round(totalVnd / totalGuests),
            items: [
                { label: isEn ? 'Round-trip Flights' : 'Vé máy bay khứ hồi', amountVnd: flightBudget },
                { label: isEn ? `Hotel (${nights} nights, ${rooms} room)` : `Khách sạn (${nights} đêm, ${rooms} phòng)`, amountVnd: hotelBudget },
                { label: isEn ? 'Dining & Coffee' : 'Ăn uống & Cà phê', amountVnd: foodBudget },
                { label: isEn ? 'Attractions & Tickets' : 'Vé tham quan & Trải nghiệm', amountVnd: activityBudget },
                { label: isEn ? 'Local Transport' : 'Di chuyển nội địa', amountVnd: transportBudget }
            ]
        },
        checklist: baseChecklist,
        sources: research.citations || [],
        notebookSummary: research.notebookSummary || '',
        guide: buildDestinationGuide(input)
    };
}

module.exports = { buildTripComLinks, buildDemoResearch, buildDemoPlan };
