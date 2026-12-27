import type { Page } from '@playwright/test';

// Valid 1x1 transparent PNG bytes for deterministic offline map tile precaching
const TINY_PNG = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64'
);

export const STORAGE_KEY = 'tp_saved_trips_v1';
export const LONG_W = 'W'.repeat(80);
export const LONG_MULTILANG = `Đường Nguyễn Huệ ${'W'.repeat(55)} 上海市黄浦区南京东路123号`;

export function createShanghaiTrip(overrides: {
    id?: string;
    stress?: boolean;
} = {}) {
    const isStress = Boolean(overrides.stress);
    const id = overrides.id ?? (isStress ? 'e2e-stress-wwww-trip' : 'e2e-shanghai-trip');
    const hotelName = isStress ? `GrandHotel_${LONG_W}` : 'The Peninsula Shanghai';
    const hotelAddr = isStress
        ? LONG_MULTILANG
        : '32 The Bund, Zhongshan East 1st Road, Huangpu District, Shanghai, China';
    const bundName = isStress ? `BundSpot_${LONG_W}` : 'The Bund (Bến Thượng Hải)';
    const bundAddr = isStress
        ? LONG_MULTILANG
        : 'Zhongshan East 1st Road, Huangpu District, Shanghai, China';
    const foodName = isStress ? `NanxiangFood_${LONG_W}` : 'Nanxiang Steamed Bun Restaurant';
    const foodAddr = isStress
        ? LONG_MULTILANG
        : '85 Yuyuan Old Street, Huangpu District, Shanghai, China';
    const dest = isStress ? `ThượngHải_${LONG_W.slice(0, 48)}` : 'Thượng Hải';
    const origin = isStress ? `TPHCM_${LONG_W.slice(0, 48)}` : 'TP. Hồ Chí Minh';

    return {
        id,
        mode: 'demo',
        createdAt: '2026-12-20T08:00:00.000Z',
        updatedAt: '2026-12-21T08:00:00.000Z',
        request: {
            origin,
            destination: dest,
            departDate: '2027-01-03',
            returnDate: '2027-01-06',
            days: 4,
            adults: 2,
            children: 0,
            flightCabin: 'Economy',
            flightTime: 'any',
            directOnly: true,
            flightNotes: isStress ? LONG_MULTILANG : '',
            hotelStars: 'all',
            hotelRooms: 1,
            hotelArea: isStress ? LONG_MULTILANG : 'Huangpu / The Bund',
            hotelAmenities: isStress ? LONG_MULTILANG : '',
            hotelBudget: 'all',
            tripStyle: 'balanced',
            extraNotes: isStress ? LONG_MULTILANG : '',
            lang: 'vi'
        },
        headline: isStress ? `TripHeadline_${LONG_W}` : 'Hành trình 4 ngày khám phá Thượng Hải',
        summary: isStress ? LONG_MULTILANG : 'Lịch trình cân bằng giữa Bến Thượng Hải, Dự Viên và ẩm thực địa phương.',
        flights: [
            {
                id: 'fl-out-1',
                airline: isStress ? `Airline_${LONG_W.slice(0, 45)}` : 'China Eastern Airlines',
                flightNumber: 'MU282',
                route: `${origin} → ${dest} (PVG)`,
                departureTime: '02:00',
                arrivalTime: '07:15',
                duration: '3h 15m',
                stops: 'Bay thẳng',
                cabin: 'Economy',
                estimatedPriceVnd: 9500000,
                badge: 'Cân bằng nhất',
                reason: isStress ? LONG_MULTILANG : 'Bay thẳng PVG, gồm 23kg hành lý ký gửi.',
                bookingUrl: 'https://www.google.com/travel/flights',
                selected: true
            },
            {
                id: 'fl-out-2',
                airline: 'Spring Airlines',
                flightNumber: '9C8994',
                route: `${origin} → ${dest} (PVG)`,
                departureTime: '23:05',
                arrivalTime: '04:05',
                duration: '4h 00m',
                stops: '1 điểm dừng',
                cabin: 'Economy',
                estimatedPriceVnd: 5800000,
                badge: 'Tiết kiệm nhất',
                reason: 'Giá tốt, hành lý mua riêng.',
                bookingUrl: 'https://www.google.com/travel/flights',
                selected: false
            }
        ],
        returnFlights: [
            {
                id: 'fl-ret-1',
                airline: 'Vietnam Airlines',
                flightNumber: 'VN523',
                route: `${dest} (PVG) → ${origin}`,
                departureTime: '15:10',
                arrivalTime: '18:30',
                duration: '3h 20m',
                stops: 'Bay thẳng',
                cabin: 'Economy',
                estimatedPriceVnd: 9200000,
                badge: 'Đầy đủ dịch vụ',
                reason: 'Giờ bay đẹp, gồm suất ăn.',
                bookingUrl: 'https://www.google.com/travel/flights',
                selected: true
            }
        ],
        hotels: [
            {
                id: 'ht-sh-1',
                name: hotelName,
                area: isStress ? LONG_MULTILANG : 'Huangpu',
                address: hotelAddr,
                stars: '5★',
                propertyType: 'Hotel',
                rating: '9.4',
                ratingLabel: 'Xuất sắc',
                estimatedNightlyVnd: 3200000,
                totalEstimatedVnd: 9600000,
                roomType: isStress ? `Room_${LONG_W}` : 'Deluxe River View King',
                checkInTime: '15:00',
                checkOutTime: '12:00',
                freeCancellation: true,
                breakfastIncluded: true,
                hasBidet: true,
                imageUrl: 'http://127.0.0.1:3730/assets/logo.svg',
                images: ['http://127.0.0.1:3730/assets/logo.svg', 'http://127.0.0.1:3730/assets/logo.svg'],
                amenities: ['Wi-Fi miễn phí', 'Hồ bơi', 'Bữa sáng'],
                highlights: ['Gần Bến Thượng Hải'],
                badge: 'Đề xuất',
                reason: isStress ? LONG_MULTILANG : 'Ngay sát Bến Thượng Hải, tiện di chuyển metro.',
                bookingUrl: 'https://www.trip.com/hotels',
                lat: 31.2435,
                lng: 121.4882,
                selected: true
            }
        ],
        places: [
            {
                id: 'pl-ht-ht-sh-1',
                name: hotelName,
                category: 'hotel',
                area: isStress ? LONG_MULTILANG : 'Huangpu',
                address: hotelAddr,
                lat: 31.2435,
                lng: 121.4882,
                day: 1,
                days: [1],
                selected: true,
                openHours: '24/7',
                priceVnd: 3200000,
                priceNote: '3.200.000 ₫/đêm',
                highlight: isStress ? LONG_MULTILANG : 'Nhận phòng tại khu trung tâm Bến Thượng Hải.',
                imageUrl: 'http://127.0.0.1:3730/assets/logo.svg',
                images: ['http://127.0.0.1:3730/assets/logo.svg'],
                durationMin: 30
            },
            {
                id: 'pl-sh-bund',
                name: bundName,
                category: 'play',
                area: isStress ? LONG_MULTILANG : 'Huangpu',
                address: bundAddr,
                lat: 31.2397,
                lng: 121.4908,
                day: 1,
                days: [1, 2],
                selected: true,
                openHours: '00:00–23:59',
                priceVnd: 0,
                priceNote: 'Miễn phí',
                highlight: isStress ? LONG_MULTILANG : 'Ngắm toàn cảnh Phố Đông và đường chân trời Thượng Hải.',
                signatureItems: isStress ? [LONG_W, 'Walkway'] : ['Tòa nhà cổ', 'Đèn đêm Phố Đông'],
                imageUrl: 'http://127.0.0.1:3730/assets/logo.svg',
                images: ['http://127.0.0.1:3730/assets/logo.svg', 'http://127.0.0.1:3730/assets/logo.svg'],
                durationMin: 90
            },
            {
                id: 'pl-sh-food',
                name: foodName,
                category: 'food',
                area: isStress ? LONG_MULTILANG : 'Yuyuan',
                address: foodAddr,
                lat: 31.2272,
                lng: 121.4922,
                day: 2,
                days: [2],
                selected: true,
                openHours: '08:00–23:00',
                priceVnd: 250000,
                priceNote: '250.000 ₫/người',
                highlight: isStress ? LONG_MULTILANG : 'Tiểu long bao nổi tiếng gần Dự Viên.',
                signatureItems: isStress ? [LONG_W] : ['Tiểu long bao cua (Crab Roe Xiaolongbao)', 'Steamed Soup Bun'],
                imageUrl: 'http://127.0.0.1:3730/assets/logo.svg',
                images: ['http://127.0.0.1:3730/assets/logo.svg'],
                durationMin: 60
            },
            {
                id: 'pl-sh-yu',
                name: 'Yu Garden (Dự Viên)',
                category: 'play',
                area: 'Huangpu',
                address: '218 Anren Street, Huangpu District, Shanghai, China',
                lat: 31.227,
                lng: 121.492,
                day: 3,
                days: [3],
                selected: true,
                openHours: '09:00–16:30',
                priceVnd: 140000,
                priceNote: '140.000 ₫',
                highlight: 'Khu vườn cổ điển thời Minh ngay trung tâm.',
                imageUrl: 'http://127.0.0.1:3730/assets/logo.svg',
                images: ['http://127.0.0.1:3730/assets/logo.svg'],
                durationMin: 75
            }
        ],
        itinerary: [
            {
                day: 1,
                date: '2027-01-03',
                title: isStress ? `Day1_${LONG_W}` : 'Đến Thượng Hải & Bến Thượng Hải',
                blocks: [
                    {
                        time: '15:00',
                        place: hotelName,
                        placeId: 'pl-ht-ht-sh-1',
                        category: 'hotel',
                        address: hotelAddr,
                        lat: 31.2435,
                        lng: 121.4882,
                        dishOrActivity: isStress ? LONG_MULTILANG : 'Check-in nghỉ ngơi',
                        detail: isStress ? LONG_MULTILANG : 'Check-in nhận phòng',
                        estimatedCostVnd: 0,
                        imageUrl: 'http://127.0.0.1:3730/assets/logo.svg'
                    },
                    {
                        time: '18:00',
                        place: bundName,
                        placeId: 'pl-sh-bund',
                        category: 'play',
                        address: bundAddr,
                        lat: 31.2397,
                        lng: 121.4908,
                        dishOrActivity: isStress ? LONG_MULTILANG : 'Dạo bộ ngắm hoàng hôn',
                        detail: isStress ? LONG_MULTILANG : 'Chụp ảnh đường chân trời Lục Gia Chủy',
                        estimatedCostVnd: 0,
                        imageUrl: 'http://127.0.0.1:3730/assets/logo.svg'
                    }
                ]
            },
            {
                day: 2,
                date: '2027-01-04',
                title: 'Ẩm thực Dự Viên & Phố cổ',
                blocks: [
                    {
                        time: '11:30',
                        place: foodName,
                        placeId: 'pl-sh-food',
                        category: 'food',
                        address: foodAddr,
                        lat: 31.2272,
                        lng: 121.4922,
                        dishOrActivity: isStress ? LONG_MULTILANG : 'Thưởng thức tiểu long bao',
                        detail: 'Món đặc sản Thượng Hải',
                        estimatedCostVnd: 500000,
                        imageUrl: 'http://127.0.0.1:3730/assets/logo.svg'
                    }
                ]
            },
            {
                day: 3,
                date: '2027-01-05',
                title: 'Khám phá Dự Viên',
                blocks: [
                    {
                        time: '09:30',
                        place: 'Yu Garden (Dự Viên)',
                        placeId: 'pl-sh-yu',
                        category: 'play',
                        address: '218 Anren Street, Huangpu District, Shanghai, China',
                        lat: 31.227,
                        lng: 121.492,
                        dishOrActivity: 'Tham quan vườn cổ',
                        detail: 'Kiến trúc nhà Minh',
                        estimatedCostVnd: 280000,
                        imageUrl: 'http://127.0.0.1:3730/assets/logo.svg'
                    }
                ]
            },
            {
                day: 4,
                date: '2027-01-06',
                title: 'Mua sắm & về nước',
                blocks: []
            }
        ],
        budget: {
            currency: 'VND',
            totalVnd: 29080000,
            perPersonVnd: 14540000,
            items: [
                { label: isStress ? `Budget_${LONG_W}` : 'Vé máy bay khứ hồi', amountVnd: 18700000 },
                { label: isStress ? LONG_MULTILANG : 'Khách sạn 3 đêm', amountVnd: 9600000 },
                { label: 'Ăn uống & tham quan', amountVnd: 780000 }
            ]
        },
        checklist: [
            { id: 'ck-1', text: isStress ? `Checklist_${LONG_W}` : 'Hộ chiếu còn hạn trên 6 tháng', done: false },
            { id: 'ck-2', text: 'Tải eSIM và Alipay', done: true }
        ],
        weather: {
            mode: 'seasonal',
            origin: { city: 'TP. Hồ Chí Minh', avgMinC: 23, avgMaxC: 32, currentTempC: 30, currentIcon: '☀️', currentCondition: 'Nắng nhẹ', days: [] },
            destination: {
                city: 'Thượng Hải',
                avgMinC: 2,
                avgMaxC: 9,
                currentTempC: 7,
                currentIcon: '⛅',
                currentCondition: 'Se lạnh',
                days: [
                    { date: '2027-01-03', minC: 2, maxC: 9, rainProb: 15, icon: '⛅', condition: 'Ít mây', hourly: [] },
                    { date: '2027-01-04', minC: 3, maxC: 10, rainProb: 10, icon: '☀️', condition: 'Nắng lạnh', hourly: [] },
                    { date: '2027-01-05', minC: 1, maxC: 8, rainProb: 30, icon: '🌧️', condition: 'Mưa phùn', hourly: [] },
                    { date: '2027-01-06', minC: 2, maxC: 8, rainProb: 20, icon: '⛅', condition: 'Nhiều mây', hourly: [] }
                ]
            }
        },
        sources: [
            { title: 'OpenStreetMap Shanghai', url: 'https://www.openstreetmap.org/', source: 'openstreetmap.org' }
        ],
        guide: {
            isInternational: true,
            weatherSummary: 'Se lạnh 2–10°C, nên mang áo khoác ấm.',
            clothingTips: ['Áo giữ nhiệt và áo khoác dạ'],
            localTips: ['Cài Amap và Alipay trước khi bay'],
            emergencyContacts: [{ label: 'Cấp cứu', phone: '120', note: 'Toàn Trung Quốc' }]
        }
    };
}

const CORS_HEADERS = { 'access-control-allow-origin': '*' };

export async function mockExternalNetwork(page: Page): Promise<void> {
    await page.route('https://tile.openstreetmap.org/**', async route => {
        await route.fulfill({ status: 200, headers: CORS_HEADERS, contentType: 'image/png', body: TINY_PNG });
    });
    await page.route('https://*.tile.openstreetmap.org/**', async route => {
        await route.fulfill({ status: 200, headers: CORS_HEADERS, contentType: 'image/png', body: TINY_PNG });
    });
    await page.route('https://*.basemaps.cartocdn.com/**', async route => {
        await route.fulfill({ status: 200, headers: CORS_HEADERS, contentType: 'image/png', body: TINY_PNG });
    });
    await page.route('https://mt*.google.com/**', async route => {
        await route.fulfill({ status: 200, headers: CORS_HEADERS, contentType: 'image/png', body: TINY_PNG });
    });
    await page.route('https://upload.wikimedia.org/**', async route => {
        await route.fulfill({ status: 200, headers: CORS_HEADERS, contentType: 'image/png', body: TINY_PNG });
    });
    await page.route('https://thumb.wikimedia.org/**', async route => {
        await route.fulfill({ status: 200, headers: CORS_HEADERS, contentType: 'image/png', body: TINY_PNG });
    });
    await page.route('https://commons.wikimedia.org/**', async route => {
        await route.fulfill({ status: 200, headers: CORS_HEADERS, contentType: 'application/json', body: '{}' });
    });
    await page.route('https://*.wikipedia.org/**', async route => {
        await route.fulfill({ status: 200, headers: CORS_HEADERS, contentType: 'application/json', body: '{}' });
    });
    await page.route('https://www.wikidata.org/**', async route => {
        await route.fulfill({ status: 200, headers: CORS_HEADERS, contentType: 'application/json', body: '{}' });
    });
    await page.route('https://nominatim.openstreetmap.org/**', async route => {
        await route.fulfill({ status: 200, headers: CORS_HEADERS, contentType: 'application/json', body: '[]' });
    });
    await page.route('https://photon.komoot.io/**', async route => {
        await route.fulfill({ status: 200, headers: CORS_HEADERS, contentType: 'application/json', body: '{"features":[]}' });
    });
    await page.route('https://overpass-api.de/**', async route => {
        await route.fulfill({ status: 200, headers: CORS_HEADERS, contentType: 'application/json', body: '{"elements":[]}' });
    });
    await page.route('https://api.open-meteo.com/**', async route => {
        await route.fulfill({ status: 200, headers: CORS_HEADERS, contentType: 'application/json', body: '{}' });
    });
    await page.route('https://du-hi-cloud-proxy.mquandvr.workers.dev/**', async route => {
        await route.fulfill({ status: 200, headers: CORS_HEADERS, contentType: 'application/json', body: '{}' });
    });
    await page.route('https://*.firebaseio.com/**', async route => {
        await route.fulfill({ status: 200, headers: CORS_HEADERS, contentType: 'application/json', body: '{}' });
    });
    await page.context().route('**/api/weather**', async route => {
        await route.fulfill({ status: 200, headers: CORS_HEADERS, contentType: 'application/json', body: '{}' });
    });
    await page.context().route('**/api/map-tile/**', async route => {
        await route.fulfill({ status: 200, headers: CORS_HEADERS, contentType: 'image/png', body: TINY_PNG });
    });
}

export async function seedTrips(page: Page, trips: unknown[]): Promise<void> {
    await page.evaluate(async ({ key, data }) => {
        localStorage.setItem(key, JSON.stringify(data));
        localStorage.setItem('du_hi_guide_dismissed', '1');
        if (typeof indexedDB !== 'undefined') {
            await new Promise<void>(resolve => {
                const req = indexedDB.open('travel-planner-db', 1);
                req.onupgradeneeded = () => {
                    if (!req.result.objectStoreNames.contains('trips')) {
                        req.result.createObjectStore('trips', { keyPath: 'id' });
                    }
                };
                req.onsuccess = () => {
                    const db = req.result;
                    try {
                        const tx = db.transaction('trips', 'readwrite');
                        const store = tx.objectStore('trips');
                        store.clear();
                        for (const t of data as Array<{ id: string }>) store.put(t);
                        tx.oncomplete = () => { db.close(); resolve(); };
                        tx.onerror = () => { db.close(); resolve(); };
                    } catch {
                        db.close();
                        resolve();
                    }
                };
                req.onerror = () => resolve();
            });
        }
    }, { key: STORAGE_KEY, data: trips });
}

export async function cleanupStressTrips(page: Page): Promise<number> {
    return page.evaluate(async (key) => {
        const raw = localStorage.getItem(key);
        const list = raw ? (JSON.parse(raw) as Array<{ id: string; headline?: string }>) : [];
        const kept = list.filter(t => !String(t.id || '').includes('stress') && !String(t.headline || '').includes('WWWWW'));
        localStorage.setItem(key, JSON.stringify(kept));
        if (typeof indexedDB !== 'undefined') {
            await new Promise<void>(resolve => {
                const req = indexedDB.open('travel-planner-db', 1);
                req.onsuccess = () => {
                    const db = req.result;
                    try {
                        const tx = db.transaction('trips', 'readwrite');
                        tx.objectStore('trips').delete('e2e-stress-wwww-trip');
                        tx.oncomplete = () => { db.close(); resolve(); };
                        tx.onerror = () => { db.close(); resolve(); };
                    } catch {
                        db.close();
                        resolve();
                    }
                };
                req.onerror = () => resolve();
            });
        }
        const check = JSON.parse(localStorage.getItem(key) || '[]') as Array<{ id: string }>;
        return check.filter(t => String(t.id || '').includes('stress')).length;
    }, STORAGE_KEY);
}
