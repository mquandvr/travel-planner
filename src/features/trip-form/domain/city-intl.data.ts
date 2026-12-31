import type { CityEntry, CityRegion } from './city-catalog';

const INTL_REGIONS: readonly CityRegion[] = ['east-asia', 'southeast-asia', 'global'];

const INTL_COUNTRIES: readonly (readonly [string, string])[] = [
    ['Trung Quốc', 'China'],           // 0
    ['Hồng Kông', 'Hong Kong'],        // 1
    ['Đài Loan', 'Taiwan'],            // 2
    ['Hàn Quốc', 'South Korea'],       // 3
    ['Nhật Bản', 'Japan'],             // 4
    ['Thái Lan', 'Thailand'],          // 5
    ['Singapore', 'Singapore'],        // 6
    ['Malaysia', 'Malaysia'],          // 7
    ['Indonesia', 'Indonesia'],        // 8
    ['Philippines', 'Philippines'],    // 9
    ['Campuchia', 'Cambodia'],         // 10
    ['Lào', 'Laos'],                   // 11
    ['Úc', 'Australia'],               // 12
    ['Pháp', 'France'],                // 13
    ['Đức', 'Germany'],                // 14
    ['Anh', 'United Kingdom'],         // 15
    ['Mỹ', 'USA'],                     // 16
    ['UAE', 'UAE'],                    // 17
    ['Qatar', 'Qatar'],                // 18
    ['Thổ Nhĩ Kỳ', 'Turkey'],          // 19
    ['Bỉ', 'Belgium'],                 // 20
    ['Hà Lan', 'Netherlands']          // 21
];

/**
 * Compact international tuple:
 * [regionIdx, iataSpec, vi, en, countryIdx, airportVi, airportEn, lat, lng, aliasesPipe, hasAirport?, nearestAirportIata?]
 */
type IntlCityTuple = readonly [
    0 | 1 | 2,
    string,
    string,
    string,
    number,
    string,
    string,
    number,
    number,
    string,
    boolean?,
    string?
];

const INTL_CITY_TUPLES: readonly IntlCityTuple[] = [
    // East Asia (top hubs + major HSR-connected cities)
    [0, 'NRT/HND', 'Tokyo', 'Tokyo', 4, 'Narita · Haneda', 'Narita · Haneda', 35.6762, 139.6503, 'tokyo|nhat ban|japan|narita|haneda'],
    [0, 'ICN/GMP', 'Seoul', 'Seoul', 3, 'Incheon · Gimpo', 'Incheon · Gimpo', 37.5665, 126.978, 'seoul|han quoc|korea|incheon|gimpo'],
    [0, 'TPE', 'Đài Bắc', 'Taipei', 2, 'Sân bay Đào Viên', 'Taoyuan Airport', 25.033, 121.5654, 'dai bac|dai loan|taipei|taiwan|dao vien|taoyuan|tsa'],
    [0, 'PVG/SHA', 'Thượng Hải', 'Shanghai', 0, 'Phố Đông · Hồng Kiều', 'Pudong · Hongqiao', 31.2304, 121.4737, 'thuong hai|shanghai|pho dong|pudong|hong kieu|hongqiao'],
    [0, 'HKG', 'Hồng Kông', 'Hong Kong', 1, 'Sân bay Xích Lạp Giác', 'Hong Kong Intl', 22.3193, 114.1694, 'hong kong|hongkong|xich lap giac|chek lap kok|trung quoc'],
    [0, 'KIX', 'Osaka', 'Osaka', 4, 'Sân bay Kansai', 'Kansai Airport', 34.6937, 135.5023, 'osaka|kansai|itm'],
    [0, 'PEK/PKX', 'Bắc Kinh', 'Beijing', 0, 'Thủ Đô · Đại Hưng', 'Capital · Daxing', 39.9042, 116.4074, 'bac kinh|beijing|thu do|dai hung|daxing'],
    [0, 'CAN', 'Quảng Châu', 'Guangzhou', 0, 'Sân bay Bạch Vân', 'Baiyun Airport', 23.1291, 113.2644, 'quang chau|guangzhou|bach van|baiyun'],
    [0, 'PUS', 'Busan', 'Busan', 3, 'Sân bay Gimhae', 'Gimhae Airport', 35.1796, 129.0756, 'busan|gimhae'],
    [0, 'CJU', 'Jeju', 'Jeju', 3, 'Sân bay Jeju', 'Jeju Intl', 33.4996, 126.5312, 'jeju|dao jeju'],
    [0, 'SZX', 'Thâm Quyến', 'Shenzhen', 0, 'Sân bay Bảo An', "Bao'an Airport", 22.5431, 114.0579, 'tham quyen|shenzhen|bao an|baoan'],
    [0, 'TFU/CTU', 'Thành Đô', 'Chengdu', 0, 'Sân bay Thiên Phủ', 'Tianfu Airport', 30.5728, 104.0668, 'thanh do|chengdu|thien phu|tianfu'],
    [0, 'CKG', 'Trùng Khánh', 'Chongqing', 0, 'Sân bay Giang Bắc', 'Jiangbei Airport', 29.563, 106.5516, 'trung khanh|chongqing|giang bac|jiangbei'],
    [0, 'HGH', 'Hàng Châu', 'Hangzhou', 0, 'Sân bay Tiêu Sơn', 'Xiaoshan Airport', 30.2741, 120.1551, 'hang chau|hangzhou|tieu son|xiaoshan|tay ho|west lake'],
    [0, 'SZV', 'Tô Châu', 'Suzhou', 0, 'Ga Tô Châu (HSR 26p từ Thượng Hải)', 'Suzhou Station (26m HSR from Shanghai)', 31.2989, 120.5853, 'to chau|suzhou|gusu|binh giang|pingjiang', false, 'PVG'],
    [0, 'NKG', 'Nam Kinh', 'Nanjing', 0, 'Sân bay Lộc Khẩu · Ga Nam Kinh Nam', 'Lukou Airport · Nanjing South HSR', 32.0603, 118.7969, 'nam kinh|nanjing|lukou'],
    [0, 'WUX', 'Vô Tích', 'Wuxi', 0, 'Sân bay Thạc Phóng · Ga Vô Tích', 'Sunan Shuofang · Wuxi HSR', 31.4912, 120.3119, 'vo tich|wuxi|thai ho'],
    [0, 'XIY', 'Tây An', "Xi'an", 0, 'Sân bay Hàm Dương · Ga Tây An Bắc', 'Xianyang Airport · Xi\'an North HSR', 34.3416, 108.9398, 'tay an|xian|xi an|binh ma dung'],
    [0, 'TSN', 'Thiên Tân', 'Tianjin', 0, 'Sân bay Tân Hải · Ga Thiên Tân', 'Binhai Airport · Tianjin HSR', 39.3434, 117.3616, 'thien tan|tianjin'],
    [0, 'UKY', 'Kyoto', 'Kyoto', 4, 'Ga Kyoto (Shinkansen từ Tokyo/Osaka)', 'Kyoto Station (Shinkansen hub)', 35.0116, 135.7681, 'kyoto|co do|arashiyama|fushimi inari', false, 'KIX'],
    [0, 'HKJ', 'Hakone', 'Hakone', 4, 'Ga Odawara (Shinkansen từ Tokyo)', 'Odawara Station (Shinkansen from Tokyo)', 35.2324, 139.1069, 'hakone|odawara|phu si|fuji', false, 'NRT'],
    [0, 'HIJ', 'Hiroshima', 'Hiroshima', 4, 'Sân bay Hiroshima · Ga Shinkansen', 'Hiroshima Airport · Shinkansen', 34.3853, 132.4553, 'hiroshima|miyajima'],
    [0, 'CTS', 'Sapporo', 'Sapporo', 4, 'Sân bay New Chitose', 'New Chitose Airport', 43.0618, 141.3545, 'sapporo|hokkaido|chitose'],
    [0, 'GJU', 'Gyeongju', 'Gyeongju', 3, 'Ga Singyeongju (KTX)', 'Singyeongju KTX Station', 35.8562, 129.2247, 'gyeongju|co do han quoc', false, 'PUS'],
    [0, 'KAG', 'Gangneung', 'Gangneung', 3, 'Ga Gangneung (KTX từ Seoul)', 'Gangneung KTX Station', 37.7519, 128.8761, 'gangneung|gangwon', false, 'ICN'],
    [0, 'KHH', 'Cao Hùng', 'Kaohsiung', 2, 'Sân bay Tiểu Cảng · Ga Tả Doanh THSR', 'Kaohsiung Intl · Zuoying THSR', 22.6273, 120.3014, 'cao hung|kaohsiung|tieu cang'],
    [0, 'RMQ', 'Đài Trung', 'Taichung', 2, 'Sân bay Đài Trung · Ga THSR', 'Taichung Intl · THSR', 24.1477, 120.6736, 'dai trung|taichung'],
    [0, 'FUK', 'Fukuoka', 'Fukuoka', 4, 'Sân bay Fukuoka · Ga Hakata', 'Fukuoka Airport · Hakata Shinkansen', 33.5902, 130.4017, 'fukuoka|kyushu|hakata'],
    [0, 'NGO', 'Nagoya', 'Nagoya', 4, 'Chubu Centrair · Ga Nagoya', 'Chubu Centrair · Nagoya Shinkansen', 35.1815, 136.9066, 'nagoya|chubu|centrair'],

    // Southeast Asia (14)
    [1, 'BKK/DMK', 'Bangkok', 'Bangkok', 5, 'Suvarnabhumi · Don Mueang', 'Suvarnabhumi · Don Mueang', 13.7563, 100.5018, 'bangkok|thai lan|thailand|suvarnabhumi|don mueang'],
    [1, 'AYU', 'Ayutthaya', 'Ayutthaya', 5, 'Ga Ayutthaya (1g tàu từ Bangkok)', 'Ayutthaya Station (1h train from Bangkok)', 14.3532, 100.5689, 'ayutthaya|co do thai lan', false, 'BKK'],
    [1, 'CNX', 'Chiang Mai', 'Chiang Mai', 5, 'Sân bay Chiang Mai', 'Chiang Mai Intl', 18.7883, 98.9853, 'chiang mai'],
    [1, 'HKT', 'Phuket', 'Phuket', 5, 'Sân bay Phuket', 'Phuket Intl', 7.8804, 98.3923, 'phuket'],
    [1, 'SIN', 'Singapore', 'Singapore', 6, 'Sân bay Changi', 'Changi Airport', 1.3521, 103.8198, 'singapore|changi'],
    [1, 'KUL', 'Kuala Lumpur', 'Kuala Lumpur', 7, 'Sân bay KLIA', 'KLIA Airport', 3.139, 101.6869, 'kuala lumpur|kl|klia'],
    [1, 'PEN', 'Penang', 'Penang', 7, 'Sân bay Penang', 'Penang Intl', 5.4141, 100.3288, 'penang|bayan lepas'],
    [1, 'CGK', 'Jakarta', 'Jakarta', 8, 'Soekarno-Hatta', 'Soekarno-Hatta', -6.2088, 106.8456, 'jakarta|soekarno hatta'],
    [1, 'DPS', 'Bali', 'Bali', 8, 'Sân bay Ngurah Rai', 'Ngurah Rai Intl', -8.4095, 115.1889, 'bali|denpasar|ngurah rai'],
    [1, 'MNL', 'Manila', 'Manila', 9, 'Ninoy Aquino', 'Ninoy Aquino Intl', 14.5995, 120.9842, 'manila|ninoy aquino'],
    [1, 'PNH', 'Phnom Penh', 'Phnom Penh', 10, 'Sân bay Phnom Penh', 'Phnom Penh Intl', 11.5564, 104.9282, 'phnom penh|campuchia'],
    [1, 'SAI', 'Siem Reap', 'Siem Reap', 10, 'Siem Reap Angkor', 'Siem Reap Angkor', 13.3633, 103.8564, 'siem reap|angkor|rep'],
    [1, 'VTE', 'Viêng Chăn', 'Vientiane', 11, 'Sân bay Wattay', 'Wattay Intl', 17.9757, 102.6331, 'vieng chan|vientiane|wattay'],
    [1, 'LPQ', 'Luang Prabang', 'Luang Prabang', 11, 'Sân bay Luang Prabang', 'Luang Prabang Intl', 19.8833, 102.1347, 'luang prabang'],

    // Europe, Australia, Middle East & North America (14)
    [2, 'SYD', 'Sydney', 'Sydney', 12, 'Kingsford Smith', 'Kingsford Smith', -33.8688, 151.2093, 'sydney|uc|australia|kingsford smith'],
    [2, 'MEL', 'Melbourne', 'Melbourne', 12, 'Tullamarine', 'Tullamarine Airport', -37.8136, 144.9631, 'melbourne|tullamarine'],
    [2, 'CDG', 'Paris', 'Paris', 13, 'Charles de Gaulle', 'Charles de Gaulle', 48.8566, 2.3522, 'paris|phap|france|charles de gaulle|ory'],
    [2, 'LYS', 'Lyon', 'Lyon', 13, 'Saint-Exupéry · Ga Lyon Part-Dieu TGV', 'Saint-Exupéry · Lyon Part-Dieu TGV', 45.764, 4.8357, 'lyon|phap|france|tgv'],
    [2, 'BRU', 'Brussels', 'Brussels', 20, 'Sân bay Brussels · Ga Midi Eurostar', 'Brussels Airport · Midi Eurostar', 50.8503, 4.3517, 'brussels|bi|belgium|bruxelles'],
    [2, 'AMS', 'Amsterdam', 'Amsterdam', 21, 'Schiphol · Amsterdam Centraal', 'Schiphol · Amsterdam Centraal', 52.3676, 4.9041, 'amsterdam|ha lan|netherlands|schiphol'],
    [2, 'FRA', 'Frankfurt', 'Frankfurt', 14, 'Sân bay Frankfurt', 'Frankfurt Airport', 50.1109, 8.6821, 'frankfurt|duc|germany'],
    [2, 'LHR', 'London', 'London', 15, 'Sân bay Heathrow', 'Heathrow Airport', 51.5072, -0.1276, 'london|anh|uk|heathrow|lgw'],
    [2, 'LAX', 'Los Angeles', 'Los Angeles', 16, 'Los Angeles Intl', 'Los Angeles Intl', 34.0522, -118.2437, 'los angeles|la|my|usa|hoa ky|united states'],
    [2, 'SFO', 'San Francisco', 'San Francisco', 16, 'San Francisco Intl', 'San Francisco Intl', 37.7749, -122.4194, 'san francisco|sf|my|usa|hoa ky'],
    [2, 'JFK', 'New York', 'New York', 16, 'John F. Kennedy', 'John F. Kennedy', 40.7128, -74.006, 'new york|nyc|kennedy|my|usa|hoa ky|ewr'],
    [2, 'DXB', 'Dubai', 'Dubai', 17, 'Sân bay Dubai', 'Dubai Intl', 25.2048, 55.2708, 'dubai|uae|trung dong'],
    [2, 'DOH', 'Doha', 'Doha', 18, 'Sân bay Hamad', 'Hamad Intl', 25.2854, 51.531, 'doha|qatar|hamad|trung dong'],
    [2, 'IST', 'Istanbul', 'Istanbul', 19, 'Sân bay Istanbul', 'Istanbul Airport', 41.0082, 28.9784, 'istanbul|tho nhi ky|turkey|turkiye']
];

export function buildIntlCityCatalog(): CityEntry[] {
    return INTL_CITY_TUPLES.map(row => {
        const codes = row[1].split('/');
        const country = INTL_COUNTRIES[row[4]];
        const hasAirport = row[10] !== false;
        return {
            iata: codes[0],
            altIatas: codes.slice(1),
            vi: row[2],
            en: row[3],
            countryVi: country[0],
            countryEn: country[1],
            airportVi: row[5],
            airportEn: row[6],
            group: 'intl',
            region: INTL_REGIONS[row[0]],
            lat: row[7],
            lng: row[8],
            aliases: row[9].split('|'),
            hasAirport,
            ...(row[11] ? { nearestAirportIata: row[11] } : {})
        };
    });
}
