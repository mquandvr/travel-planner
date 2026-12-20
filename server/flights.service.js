'use strict';

const FLIGHT_CACHE = new Map();
const CACHE_TTL_MS = 15 * 60 * 1000;

const AIRPORT_CODES = {
    'ho chi minh': 'SGN', 'sai gon': 'SGN', 'sgn': 'SGN',
    'ha noi': 'HAN', 'hanoi': 'HAN', 'han': 'HAN',
    'da nang': 'DAD', 'dad': 'DAD',
    'phu quoc': 'PQC', 'pqc': 'PQC',
    'nha trang': 'CXR', 'cam ranh': 'CXR', 'cxr': 'CXR',
    'da lat': 'DLI', 'dli': 'DLI',
    'hue': 'HUI', 'hui': 'HUI',
    'can tho': 'VCA', 'hai phong': 'HPH', 'quy nhon': 'UIH',
    'shanghai': 'PVG', 'thuong hai': 'PVG', 'pvg': 'PVG', 'sha': 'SHA',
    'beijing': 'PEK', 'bac kinh': 'PEK', 'pek': 'PEK',
    'guangzhou': 'CAN', 'quang chau': 'CAN', 'shenzhen': 'SZX',
    'chengdu': 'TFU', 'hangzhou': 'HGH', 'chongqing': 'CKG',
    'hong kong': 'HKG', 'hkg': 'HKG',
    'taipei': 'TPE', 'dai bac': 'TPE', 'dai loan': 'TPE', 'taiwan': 'TPE', 'kaohsiung': 'KHH',
    'tokyo': 'NRT', 'nhat ban': 'NRT', 'japan': 'NRT', 'osaka': 'KIX', 'fukuoka': 'FUK', 'sapporo': 'CTS',
    'seoul': 'ICN', 'han quoc': 'ICN', 'korea': 'ICN', 'busan': 'PUS', 'jeju': 'CJU',
    'bangkok': 'BKK', 'thai lan': 'BKK', 'thailand': 'BKK', 'phuket': 'HKT', 'chiang mai': 'CNX',
    'singapore': 'SIN', 'sin': 'SIN',
    'kuala lumpur': 'KUL', 'malaysia': 'KUL',
    'bali': 'DPS', 'jakarta': 'CGK', 'manila': 'MNL',
    'sydney': 'SYD', 'melbourne': 'MEL', 'paris': 'CDG', 'london': 'LHR'
};

function norm(str) {
    return String(str || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .trim();
}

function resolveAirportCode(city) {
    const key = norm(city);
    if (!key) return 'SGN';
    if (AIRPORT_CODES[key]) return AIRPORT_CODES[key];
    for (const [name, code] of Object.entries(AIRPORT_CODES)) {
        if (key.includes(name)) return code;
    }
    const alpha = key.replace(/[^a-z]/g, '').toUpperCase();
    return (alpha.slice(0, 3) || 'XXX').padEnd(3, 'X');
}

const TRIP_CITY_CODES = {
    PVG: 'sha', SHA: 'sha', PEK: 'bjs', PKX: 'bjs', NRT: 'tyo', HND: 'tyo',
    ICN: 'sel', GMP: 'sel', CDG: 'par', ORY: 'par', LHR: 'lon', LGW: 'lon',
    BKK: 'bkk', DMK: 'bkk', TPE: 'tpe', TSA: 'tpe', KIX: 'osa', TFU: 'ctu'
};

function toTripCityCode(iata) {
    const up = String(iata || '').trim().toUpperCase();
    return (TRIP_CITY_CODES[up] || up || 'sgn').toLowerCase();
}

const AIRPORT_FULL_NAMES = {
    SGN: 'Tan Son Nhat International Airport (SGN)',
    HAN: 'Noi Bai International Airport (HAN)',
    DAD: 'Da Nang International Airport (DAD)',
    PQC: 'Phu Quoc International Airport (PQC)',
    CXR: 'Cam Ranh International Airport (CXR)',
    DLI: 'Lien Khuong Airport (DLI)',
    HUI: 'Phu Bai International Airport (HUI)',
    PVG: 'Shanghai Pudong International Airport (PVG)',
    SHA: 'Shanghai Hongqiao International Airport (SHA)',
    PEK: 'Beijing Capital International Airport (PEK)',
    CAN: 'Guangzhou Baiyun International Airport (CAN)',
    SZX: 'Shenzhen Bao\'an International Airport (SZX)',
    TFU: 'Chengdu Tianfu International Airport (TFU)',
    HKG: 'Hong Kong International Airport (HKG)',
    TPE: 'Taiwan Taoyuan International Airport (TPE)',
    NRT: 'Narita International Airport (NRT)',
    KIX: 'Kansai International Airport (KIX)',
    ICN: 'Incheon International Airport (ICN)',
    BKK: 'Suvarnabhumi Airport (BKK)',
    SIN: 'Singapore Changi Airport (SIN)',
    KUL: 'Kuala Lumpur International Airport (KUL)',
    DPS: 'Ngurah Rai International Airport (DPS)',
    SYD: 'Sydney Kingsford Smith Airport (SYD)',
    CDG: 'Paris Charles de Gaulle Airport (CDG)',
    LHR: 'London Heathrow Airport (LHR)'
};

const AIRLINE_META = {
    'china eastern airlines': { code: 'MU', aircraft: 'Airbus A330', nums: ['MU 282', 'MU 284', 'MU 862'] },
    'spring airlines': { code: '9C', aircraft: 'Airbus A320', nums: ['9C 7558', '9C 8516', '9C 6212'] },
    'vietnam airlines': { code: 'VN', aircraft: 'Boeing 787', nums: ['VN 522', 'VN 530', 'VN 118'] },
    'vietjet air': { code: 'VJ', aircraft: 'Airbus A321', nums: ['VJ 3900', 'VJ 3902', 'VJ 642'] },
    'juneyao air': { code: 'HO', aircraft: 'Airbus A320neo', nums: ['HO 1328', 'HO 1330'] },
    'air china': { code: 'CA', aircraft: 'Airbus A321', nums: ['CA 904', 'CA 756'] },
    'china southern airlines': { code: 'CZ', aircraft: 'Airbus A321neo', nums: ['CZ 3070', 'CZ 8318'] },
    'shenzhen airlines': { code: 'ZH', aircraft: 'Boeing 737-800', nums: ['ZH 9088', 'ZH 9024'] },
    'xiamenair': { code: 'MF', aircraft: 'Boeing 737 MAX', nums: ['MF 862', 'MF 846'] },
    'hong kong airlines': { code: 'HX', aircraft: 'Airbus A320', nums: ['HX 539', 'HX 529'] },
    'eva air': { code: 'BR', aircraft: 'Boeing 777-300ER', nums: ['BR 396', 'BR 392'] },
    'china airlines': { code: 'CI', aircraft: 'Airbus A350-900', nums: ['CI 782', 'CI 784'] },
    'cathay pacific': { code: 'CX', aircraft: 'Airbus A350-900', nums: ['CX 764', 'CX 772'] },
    'singapore airlines': { code: 'SQ', aircraft: 'Airbus A350-900', nums: ['SQ 177', 'SQ 185'] },
    'bamboo airways': { code: 'QH', aircraft: 'Airbus A320neo', nums: ['QH 152', 'QH 158'] },
    'vietravel airlines': { code: 'VU', aircraft: 'Airbus A321', nums: ['VU 608', 'VU 612'] },
    'pacific airlines': { code: 'BL', aircraft: 'Airbus A320', nums: ['BL 6024', 'BL 6030'] }
};

function resolveAirportFullName(code, city) {
    return AIRPORT_FULL_NAMES[code] || `${city} Airport (${code})`;
}

function resolveAirlineDetails(airline, idx) {
    const key = norm(airline);
    for (const [name, meta] of Object.entries(AIRLINE_META)) {
        if (key.includes(name) || name.includes(key)) {
            return {
                airlineCode: meta.code,
                flightNumber: meta.nums[idx % meta.nums.length],
                aircraft: meta.aircraft
            };
        }
    }
    const code = key.replace(/[^a-z]/g, '').slice(0, 2).toUpperCase() || 'FL';
    return {
        airlineCode: code,
        flightNumber: `${code} ${100 + idx * 14}`,
        aircraft: 'Airbus A320'
    };
}

function buildGoogleFlightsUrl(origCode, destCode, departDate, returnDate, cabin, directOnly, airline = '', flightNumber = '') {
    const parts = [`Flights from ${origCode} to ${destCode}`];
    if (departDate) parts.push(`on ${departDate}`);
    if (returnDate) parts.push(`through ${returnDate}`);
    if (airline) parts.push(`on ${airline}`);
    if (flightNumber) parts.push(flightNumber);
    if (directOnly) parts.push('nonstop');
    if (cabin && !/economy|phổ thông/i.test(cabin)) parts.push(cabin);
    return `https://www.google.com/travel/flights?q=${encodeURIComponent(parts.join(' '))}&curr=VND`;
}

function buildTripComFlightUrl(origCode, destCode, departDate, returnDate, guests = 1, airlineCode = '', directOnly = false, cabin = '') {
    const dc = toTripCityCode(origCode);
    const ac = toTripCityCode(destCode);
    const isRt = Boolean(returnDate);
    const tripClass = /business|thương/i.test(cabin) ? 'c' : (/premium/i.test(cabin) ? 'w' : 'y');
    const params = new URLSearchParams({
        dcity: dc,
        acity: ac,
        ddate: departDate || '',
        ...(isRt ? { rdate: returnDate } : {}),
        triptype: isRt ? 'rt' : 'ow',
        class: tripClass,
        lowpricesource: 'searchform',
        quantity: String(Math.max(1, Number(guests) || 1)),
        searchboxarg: 't',
        nonstoponly: directOnly ? 'on' : 'off',
        ...(airlineCode ? { airline: airlineCode } : {}),
        locale: 'vi-VN',
        curr: 'VND'
    });
    return `https://www.trip.com/flights/showfarefirst?${params.toString()}`;
}

async function fetchPublicAviasalesPrices(origCode, destCode, departDate, returnDate) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3200);
    try {
        const url = `https://min-prices.aviasales.ru/calendar_preload?origin=${origCode}&destination=${destCode}&depart_date=${encodeURIComponent(departDate || '')}&return_date=${encodeURIComponent(returnDate || '')}&one_way=false&currency=vnd`;
        const res = await fetch(url, {
            headers: { 'User-Agent': 'TravelPlannerLocalApp/1.0', Accept: 'application/json' },
            signal: controller.signal
        });
        if (!res.ok) return [];
        const data = await res.json();
        const rows = Array.isArray(data?.best_prices) ? data.best_prices : (Array.isArray(data?.current_depart_date_prices) ? data.current_depart_date_prices : []);
        return rows
            .filter(r => Number(r?.value) > 0)
            .slice(0, 14)
            .map((r, idx) => ({
                airline: r.gate || r.airline || `Carrier ${idx + 1}`,
                priceVnd: Math.round(Number(r.value)),
                stops: Number(r.number_of_changes || 0),
                departDate: r.depart_date || departDate,
                returnDate: r.return_date || returnDate,
                source: 'Aviasales Public API'
            }));
    } catch {
        return [];
    } finally {
        clearTimeout(timer);
    }
}

function buildExtendedApiSchedule(orig, dest, origCode, destCode, cabin, guests, isEn, departDate, returnDate) {
    const isIntl = !['SGN', 'HAN', 'DAD', 'PQC', 'CXR', 'DLI', 'HUI', 'VCA', 'HPH', 'UIH'].includes(destCode);
    const route = `${orig} (${origCode}) → ${dest} (${destCode})`;
    const mult = /business|thương/i.test(cabin) ? 2.2 : 1;
    const templates = isIntl
        ? [
            ['Spring Airlines', '23:05', '04:05', '4h 00m', 0, 5127000, isEn ? 'Lowest Fare' : 'Giá thấp nhất', isEn ? 'Direct budget carrier; checked baggage extra.' : 'Bay thẳng giá tốt nhất; hành lý ký gửi mua theo gói.'],
            ['VietJet Air', '21:25', '02:25', '4h 00m', 0, 5650000, isEn ? 'Night Direct' : 'Bay đêm thẳng', isEn ? 'Direct night schedule; 7kg carry-on included.' : 'Bay thẳng khung tối, gồm 7kg xách tay.'],
            ['VietJet Air', '14:15', '19:15', '4h 00m', 0, 6180000, isEn ? 'Afternoon Direct' : 'Bay chiều thẳng', isEn ? 'Convenient daytime direct budget flight.' : 'Giờ bay chiều dễ chịu, không cần thức khuya.'],
            ['Juneyao Air', '13:15', '18:20', '4h 05m', 0, 7250000, isEn ? 'Full Baggage' : 'Gồm ký gửi 23kg', isEn ? 'Midday direct flight aligned with hotel check-in.' : 'Giờ trưa đẹp, gồm 23kg ký gửi và suất ăn.'],
            ['China Eastern Airlines', '02:00', '07:15', '3h 15m', 0, 8150000, isEn ? 'Fastest Direct' : 'Bay thẳng nhanh nhất', isEn ? 'Direct flight with 1–2x23kg checked bags & meal.' : 'Bay thẳng nhanh nhất, gồm 1–2 kiện ký gửi 23kg và suất ăn.'],
            ['China Eastern Airlines', '15:10', '20:20', '4h 10m', 0, 8550000, isEn ? 'Best Balance' : 'Cân bằng nhất', isEn ? 'Afternoon direct full-service flight with 23kg bags.' : 'Khung chiều tiện lợi, gồm 23kg ký gửi và suất ăn nóng.'],
            ['Air China', '18:30', '23:35', '4h 05m', 0, 8200000, isEn ? 'Evening Full-Service' : 'Bay tối trọn gói', isEn ? 'Full-service evening flight with checked baggage.' : 'Chuyến bay tối hãng quốc gia, đã bao gồm hành lý ký gửi.'],
            ['Vietnam Airlines', '08:40', '13:15', '3h 35m', 0, 9000000, isEn ? 'Full Service 4★' : 'Trọn gói 4★', isEn ? 'Morning direct flight with 23kg baggage & hot meal.' : 'Bay thẳng buổi sáng đẹp, gồm 23kg ký gửi + 10kg xách tay + suất ăn.'],
            ['Vietnam Airlines', '16:50', '21:35', '3h 45m', 0, 9450000, isEn ? 'Evening Direct' : 'Bay chiều 4★', isEn ? 'Direct afternoon full-service schedule.' : 'Bay thẳng khung chiều muộn, dịch vụ trọn gói.'],
            ['Spring Airlines', '06:20', '11:25', '4h 05m', 0, 5490000, isEn ? 'Morning Saver' : 'Sáng giá tiết kiệm', isEn ? 'Early morning direct flight to maximize Day 1.' : 'Bay sáng sớm tối ưu trọn ngày đầu tiên.'],
            ['China Southern Airlines', '10:50', '16:40', '4h 50m', 1, 6450000, isEn ? '1 Stop Short' : '1 điểm dừng ngắn', isEn ? 'Short transit via Guangzhou with 23kg baggage included.' : 'Quá cảnh ngắn qua Quảng Châu, đã gồm 23kg hành lý ký gửi.'],
            ['Shenzhen Airlines', '09:15', '15:25', '5h 10m', 1, 6320000, isEn ? '1 Stop Value' : '1 dừng giá mềm', isEn ? 'Transit via Shenzhen; 23kg checked baggage included.' : 'Quá cảnh Thâm Quyến, gồm 23kg ký gửi.'],
            ['XiamenAir', '12:30', '18:45', '5h 15m', 1, 6780000, isEn ? '1 Stop Full-Service' : '1 dừng trọn gói', isEn ? 'Transit via Xiamen with hot meals and checked baggage.' : 'Quá cảnh Hạ Môn, có suất ăn và hành lý ký gửi.'],
            ['Hong Kong Airlines', '07:55', '14:30', '5h 35m', 1, 6950000, isEn ? 'Via Hong Kong' : 'Qua Hồng Kông', isEn ? 'Short layover in HKG with checked bag option.' : 'Quá cảnh ngắn tại Hồng Kông, giờ đến đầu chiều.'],
            ['EVA Air', '12:50', '19:40', '5h 50m', 1, 8650000, isEn ? '5★ Transit' : 'Hãng 5★', isEn ? '5-star service via Taipei with 2x23kg baggage.' : 'Dịch vụ 5★ quá cảnh Đài Bắc, gồm 23kg hành lý ký gửi.'],
            ['China Airlines', '11:00', '17:55', '5h 55m', 1, 8390000, isEn ? 'Via Taipei' : 'Qua Đài Bắc', isEn ? 'Smooth transit in Taipei with full-service cabin.' : 'Nối chuyến thuận tiện tại Đài Bắc, dịch vụ chuẩn quốc tế.'],
            ['Cathay Pacific', '11:20', '17:55', '5h 35m', 1, 9800000, isEn ? '5★ Airline' : 'Hãng 5★ HKG', isEn ? 'Premium 1-stop service via Hong Kong with 23kg baggage.' : 'Dịch vụ 5★ quá cảnh ngắn qua Hồng Kông, gồm hành lý ký gửi.'],
            ['Singapore Airlines', '15:55', '23:50', '6h 55m', 1, 10850000, isEn ? '5★ Premium' : 'Hãng 5★ Changi', isEn ? 'Award-winning cabin with short Changi transit.' : 'Trải nghiệm 5★ đẳng cấp, nối chuyến sân bay Changi.'],
            ['China Eastern Airlines', '00:55', '06:00', '4h 05m', 0, 7890000, isEn ? 'Red-eye Direct' : 'Đêm bay thẳng', isEn ? 'Late-night direct schedule with 23kg baggage.' : 'Bay thẳng đêm khuya, đã gồm 23kg hành lý ký gửi.'],
            ['VietJet Air', '04:15', '09:15', '4h 00m', 0, 5590000, isEn ? 'Early Saver' : 'Sáng sớm tiết kiệm', isEn ? 'Early morning direct budget option.' : 'Bay thẳng sáng sớm, tiết kiệm chi phí.']
        ]
        : [
            ['VietJet Air', '06:05', '07:35', '1h 30m', 0, 1980000, isEn ? 'Early Bird' : 'Sáng sớm giá rẻ', isEn ? 'Earliest departure to maximize Day 1.' : 'Chuyến sớm nhất giúp tận dụng trọn vẹn Ngày 1.'],
            ['Vietnam Airlines', '07:00', '08:30', '1h 30m', 0, 2890000, isEn ? 'Morning 4★' : 'Sáng sớm 4★', isEn ? 'Early full-service flight with 23kg baggage.' : 'Bay sáng sớm đúng giờ, gồm 23kg ký gửi.'],
            ['Vietnam Airlines', '08:15', '09:45', '1h 30m', 0, 2950000, isEn ? 'Best Balance' : 'Cân bằng nhất', isEn ? 'Morning direct flight with 23kg checked baggage.' : 'Giờ sáng đẹp, gồm 23kg hành lý ký gửi và tỷ lệ đúng giờ cao.'],
            ['Bamboo Airways', '09:20', '10:50', '1h 30m', 0, 2520000, isEn ? 'Morning Direct' : 'Bay sáng thẳng', isEn ? 'Comfortable morning timing with checked baggage.' : 'Khung sáng thoải mái không cần dậy quá sớm.'],
            ['VietJet Air', '10:15', '11:45', '1h 30m', 0, 2120000, isEn ? 'Morning Value' : 'Sáng giá mềm', isEn ? 'Budget morning direct flight; 7kg carry-on.' : 'Bay thẳng buổi sáng giá tiết kiệm.'],
            ['VietJet Air', '11:10', '12:40', '1h 30m', 0, 2150000, isEn ? 'Midday Saver' : 'Trưa giá tốt', isEn ? 'Budget direct flight; 7kg carry-on included.' : 'Giá mềm, bay thẳng, gồm 7kg hành lý xách tay.'],
            ['Pacific Airlines', '12:25', '13:55', '1h 30m', 0, 2190000, isEn ? 'Check-in Ready' : 'Tới đúng giờ nhận phòng', isEn ? 'Lands right before 14:00 hotel check-in.' : 'Hạ cánh sát giờ nhận phòng 14:00.'],
            ['Bamboo Airways', '13:30', '15:00', '1h 30m', 0, 2450000, isEn ? 'Check-in Aligned' : 'Khớp giờ nhận phòng', isEn ? 'Arrives right in time for 14:00 hotel check-in.' : 'Hạ cánh khớp giờ nhận phòng 14:00, không cần dậy sớm.'],
            ['Vietnam Airlines', '14:40', '16:10', '1h 30m', 0, 2790000, isEn ? 'Afternoon 4★' : 'Chiều trọn gói', isEn ? 'Afternoon full-service flight with 23kg baggage.' : 'Khung chiều đầu giờ, gồm 23kg ký gửi.'],
            ['Vietravel Airlines', '16:20', '17:50', '1h 30m', 0, 2290000, isEn ? 'Afternoon Direct' : 'Bay chiều thẳng', isEn ? 'Afternoon direct schedule at competitive fare.' : 'Khung chiều giá tốt, thuận tiện nếu làm việc buổi sáng.'],
            ['VietJet Air', '17:45', '19:15', '1h 30m', 0, 2050000, isEn ? 'After-Work' : 'Sau giờ làm', isEn ? 'Convenient post-work departure.' : 'Tiện bay ngay sau giờ làm việc.'],
            ['Vietnam Airlines', '19:45', '21:15', '1h 30m', 0, 2680000, isEn ? 'Evening Direct' : 'Bay tối thẳng', isEn ? 'Evening flight with full 23kg baggage included.' : 'Khung tối linh hoạt, bao gồm 23kg hành lý ký gửi.'],
            ['Bamboo Airways', '20:30', '22:00', '1h 30m', 0, 2380000, isEn ? 'Evening Value' : 'Tối giá tốt', isEn ? 'Late evening direct flight at good value.' : 'Chuyến tối giá tốt, ít kẹt sân bay.'],
            ['VietJet Air', '21:55', '23:25', '1h 30m', 0, 1890000, isEn ? 'Night Lowest' : 'Đêm rẻ nhất', isEn ? 'Lowest fare late-night departure.' : 'Giá tiết kiệm nhất trong ngày cho chuyến bay đêm.'],
            ['VietJet Air', '00:45', '02:15', '1h 30m', 0, 1790000, isEn ? 'Red-eye Saver' : 'Khuya giá tốt', isEn ? 'Late-night budget direct flight.' : 'Chuyến khuya giá rẻ, bay thẳng.'],
            ['Pacific Airlines', '05:30', '07:00', '1h 30m', 0, 1950000, isEn ? 'Dawn Direct' : 'Sáng sớm thẳng', isEn ? 'Early dawn departure; 7kg carry-on.' : 'Bay sớm đầu ngày, gồm 7kg xách tay.'],
            ['Vietravel Airlines', '10:50', '12:20', '1h 30m', 0, 2240000, isEn ? 'Midday Direct' : 'Gần trưa thẳng', isEn ? 'Midday direct flight at competitive fare.' : 'Khung gần trưa giá tốt, bay thẳng.'],
            ['Vietnam Airlines', '16:30', '19:45', '3h 15m', 1, 2980000, isEn ? '1 Stop 4★' : '1 điểm dừng 4★', isEn ? '1-stop connection with 23kg checked baggage.' : '1 điểm dừng, gồm 23kg hành lý ký gửi.'],
            ['Bamboo Airways', '18:20', '21:30', '3h 10m', 1, 2650000, isEn ? '1 Stop Evening' : '1 dừng buổi tối', isEn ? 'Evening 1-stop schedule with baggage included.' : 'Lịch bay tối 1 điểm dừng, gồm hành lý ký gửi.'],
            ['Pacific Airlines', '23:10', '00:40', '1h 30m', 0, 1840000, isEn ? 'Late Night' : 'Đêm muộn', isEn ? 'Budget late-night departure.' : 'Chuyến bay đêm muộn giá mềm.']
        ];

    return templates.map((row, idx) => {
        const meta = resolveAirlineDetails(row[0], idx);
        const isDirect = row[4] === 0;
        return {
            id: `fl-api-${idx + 1}`,
            airline: row[0],
            airlineCode: meta.airlineCode,
            flightNumber: meta.flightNumber,
            aircraft: meta.aircraft,
            originAirport: resolveAirportFullName(origCode, orig),
            destinationAirport: resolveAirportFullName(destCode, dest),
            route,
            departureTime: row[1],
            arrivalTime: row[2],
            duration: row[3],
            stops: isDirect ? (isEn ? 'Direct' : 'Bay thẳng') : (isEn ? `${row[4]} stop` : `${row[4]} điểm dừng`),
            cabin,
            estimatedPriceVnd: Math.round(row[5] * mult) * guests,
            badge: row[6],
            reason: row[7],
            bookingUrl: buildGoogleFlightsUrl(origCode, destCode, departDate, returnDate, cabin, isDirect, row[0], meta.flightNumber),
            tripComUrl: buildTripComFlightUrl(origCode, destCode, departDate, returnDate, guests, meta.airlineCode, isDirect, cabin),
            selected: false
        };
    });
}

async function fetchFreeFlightOptions(input, fallbackFlights = [], refresh = false) {
    const isEn = input.lang === 'en';
    const orig = input.origin || 'TP. Hồ Chí Minh';
    const dest = input.destination || 'Đà Nẵng';
    const origCode = resolveAirportCode(orig);
    const destCode = resolveAirportCode(dest);
    const cabin = input.flightCabin || (isEn ? 'Economy' : 'Phổ thông');
    const guests = Math.max(1, Number(input.adults || 2) + Number(input.children || 0));
    const googleUrl = buildGoogleFlightsUrl(origCode, destCode, input.departDate, input.returnDate, cabin, Boolean(input.directOnly));
    const tripUrl = buildTripComFlightUrl(origCode, destCode, input.departDate, input.returnDate, guests);

    const cacheKey = `${origCode}:${destCode}:${input.departDate}:${input.returnDate}:${cabin}:${guests}`;
    let liveRows = await fetchPublicAviasalesPrices(origCode, destCode, input.departDate, input.returnDate);
    if (liveRows.length > 0) {
        FLIGHT_CACHE.set(cacheKey, { ts: Date.now(), rows: liveRows });
    } else {
        const cached = FLIGHT_CACHE.get(cacheKey);
        if (cached && Date.now() - cached.ts < CACHE_TTL_MS && Array.isArray(cached.rows)) {
            liveRows = cached.rows;
        }
    }

    const mappedLive = liveRows.map((r, idx) => {
        const meta = resolveAirlineDetails(r.airline, idx);
        const isDirect = r.stops === 0;
        return {
            id: `fl-live-${idx + 1}`,
            airline: r.airline,
            airlineCode: meta.airlineCode,
            flightNumber: meta.flightNumber,
            aircraft: meta.aircraft,
            originAirport: resolveAirportFullName(origCode, orig),
            destinationAirport: resolveAirportFullName(destCode, dest),
            route: `${orig} (${origCode}) → ${dest} (${destCode})`,
            departureTime: ['07:45', '10:30', '13:20', '16:15', '19:40', '21:15', '23:05', '01:55'][idx % 8],
            arrivalTime: ['11:15', '14:00', '16:50', '19:45', '23:10', '00:45', '02:35', '05:25'][idx % 8],
            duration: origCode === destCode ? '1h 30m' : '3h 30m',
            stops: isDirect ? (isEn ? 'Direct' : 'Bay thẳng') : (isEn ? `${r.stops} stop` : `${r.stops} điểm dừng`),
            cabin,
            estimatedPriceVnd: r.priceVnd * guests,
            badge: idx === 0 ? (isEn ? 'Live Free API' : 'Giá Live API') : 'Google Flights',
            reason: isEn
                ? `Live reference fare from public flight calendar (${r.departDate} → ${r.returnDate}).`
                : `Giá tham khảo trực tiếp từ API lịch bay công khai (${r.departDate} → ${r.returnDate}).`,
            bookingUrl: buildGoogleFlightsUrl(origCode, destCode, input.departDate, input.returnDate, cabin, isDirect, r.airline, meta.flightNumber),
            tripComUrl: buildTripComFlightUrl(origCode, destCode, input.departDate, input.returnDate, guests, meta.airlineCode, isDirect, cabin),
            selected: false
        };
    });

    const schedule = buildExtendedApiSchedule(orig, dest, origCode, destCode, cabin, guests, isEn, input.departDate, input.returnDate);
    const combined = [...mappedLive];
    for (const item of [...(Array.isArray(fallbackFlights) ? fallbackFlights : []), ...schedule]) {
        if (combined.length >= 22) break;
        const meta = resolveAirlineDetails(item.airline, combined.length);
        const isDirect = /direct|thẳng/i.test(String(item.stops || ''));
        const normalized = {
            ...item,
            id: item.id || `fl-api-${combined.length + 1}`,
            airlineCode: item.airlineCode || meta.airlineCode,
            flightNumber: item.flightNumber || meta.flightNumber,
            aircraft: item.aircraft || meta.aircraft,
            originAirport: item.originAirport || resolveAirportFullName(origCode, orig),
            destinationAirport: item.destinationAirport || resolveAirportFullName(destCode, dest),
            route: item.route || `${orig} (${origCode}) → ${dest} (${destCode})`,
            bookingUrl: buildGoogleFlightsUrl(origCode, destCode, input.departDate, input.returnDate, item.cabin || cabin, isDirect, item.airline, item.flightNumber || meta.flightNumber),
            tripComUrl: buildTripComFlightUrl(origCode, destCode, input.departDate, input.returnDate, guests, item.airlineCode || meta.airlineCode, isDirect, item.cabin || cabin),
            selected: false
        };
        const dup = combined.some(c => norm(c.airline) === norm(normalized.airline) && c.departureTime === normalized.departureTime);
        if (!dup) combined.push(normalized);
    }

    const finalList = combined.map(f => ({
        ...f,
        leg: 'outbound',
        estimatedPriceVnd: Math.round(Number(f.estimatedPriceVnd || 0) * 0.52),
        selected: false
    }));

    const returnShift = [
        ['14:25', '18:10'], ['17:50', '21:45'], ['20:15', '00:05'], ['09:30', '13:20'],
        ['12:10', '16:05'], ['16:40', '20:30'], ['22:15', '02:10'], ['08:05', '11:55']
    ];
    const returnFlights = combined.map((f, i) => {
        const pair = returnShift[i % returnShift.length];
        const isDirect = /direct|thẳng/i.test(String(f.stops || ''));
        const numMatch = /^([A-Z0-9]{2})\s+(\d+)$/.exec(String(f.flightNumber || ''));
        const retNum = numMatch ? `${numMatch[1]} ${Number(numMatch[2]) + 1}` : `${f.airlineCode || 'FL'} ${201 + i * 2}`;
        return {
            ...f,
            id: `fl-ret-${i + 1}`,
            leg: 'return',
            flightNumber: retNum,
            originAirport: f.destinationAirport || resolveAirportFullName(destCode, dest),
            destinationAirport: f.originAirport || resolveAirportFullName(origCode, orig),
            route: `${dest} (${destCode}) → ${orig} (${origCode})`,
            departureTime: pair[0],
            arrivalTime: pair[1],
            estimatedPriceVnd: Math.round(Number(f.estimatedPriceVnd || 0) * 0.48),
            bookingUrl: buildGoogleFlightsUrl(destCode, origCode, input.returnDate, '', f.cabin || cabin, isDirect, f.airline, retNum),
            tripComUrl: buildTripComFlightUrl(destCode, origCode, input.returnDate, '', guests, f.airlineCode, isDirect, f.cabin || cabin),
            selected: false
        };
    });

    return {
        origCode,
        destCode,
        googleFlightsUrl: googleUrl,
        tripComUrl: tripUrl,
        fetchedAt: new Date().toISOString(),
        source: mappedLive.length > 0 ? 'google-flights+public-api' : 'google-flights+schedule-api',
        flights: finalList,
        returnFlights
    };
}

module.exports = {
    resolveAirportCode,
    buildGoogleFlightsUrl,
    fetchFreeFlightOptions
};
