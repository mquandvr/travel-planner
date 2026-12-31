import { findCityEntry } from '../../trip-form';

interface LandmarkCoordRule {
    re: RegExp;
    lat: number;
    lng: number;
    city: string;
}

const KNOWN_LANDMARK_COORDS: readonly LandmarkCoordRule[] = [
    { re: /phố đông|pho dong|\bpvg\b|pudong/i, lat: 31.1443, lng: 121.8083, city: 'Thượng Hải' },
    { re: /hồng kiều|hong kieu|hongqiao/i, lat: 31.1942, lng: 121.3204, city: 'Thượng Hải' },
    { re: /tĩnh an|tinh an|jing'?an/i, lat: 31.2232, lng: 121.4457, city: 'Thượng Hải' },
    { re: /ngô giang|ngo giang|wujiang/i, lat: 31.2301, lng: 121.4614, city: 'Thượng Hải' },
    { re: /chuyết chính viên|chuyet chinh vien|humble administrator/i, lat: 31.3243, lng: 120.6295, city: 'Tô Châu' },
    { re: /bình giang|binh giang|pingjiang/i, lat: 31.3168, lng: 120.6352, city: 'Tô Châu' },
    { re: /sư tử lâm|su tu lam|lion grove/i, lat: 31.3216, lng: 120.6305, city: 'Tô Châu' },
    { re: /songhelou|tùng hạc|松鹤楼/i, lat: 31.3125, lng: 120.6231, city: 'Tô Châu' },
    { re: /deyuelou|đắc nguyệt|得月楼/i, lat: 31.3128, lng: 120.6237, city: 'Tô Châu' },
    { re: /tongdexing|đồng đắc hưng|同得兴/i, lat: 31.3005, lng: 120.6285, city: 'Tô Châu' },
    { re: /yu xing ji|裕兴记/i, lat: 31.3241, lng: 120.6269, city: 'Tô Châu' },
    { re: /ga tô châu|suzhou station|苏州站/i, lat: 31.3304, lng: 120.6104, city: 'Tô Châu' },
    { re: /hàng châu đông|hang chau dong|hangzhou east|杭州东/i, lat: 30.2912, lng: 120.2128, city: 'Hàng Châu' },
    { re: /longxiangqiao|hồ tân|ho ban|湖滨/i, lat: 30.2564, lng: 120.1636, city: 'Hàng Châu' },
    { re: /lôi phong|loi phong|leifeng/i, lat: 30.2314, lng: 120.1486, city: 'Hàng Châu' },
    { re: /hà phường|ha phuong|hefang/i, lat: 30.2412, lng: 120.1691, city: 'Hàng Châu' },
    { re: /kuiyuan|quỹ nguyên|奎元馆/i, lat: 30.2504, lng: 120.1712, city: 'Hàng Châu' },
    { re: /linh ẩn|linh an|lingyin|phi lai phong/i, lat: 30.2408, lng: 120.1014, city: 'Hàng Châu' },
    { re: /tam đàn ấn nguyệt|tam dan an nguyet|tây hồ|tay ho|west lake|tô đê|cô sơn/i, lat: 30.2428, lng: 120.1445, city: 'Hàng Châu' },
    { re: /zhiwei|tri vị quan|知味观/i, lat: 30.2554, lng: 120.1627, city: 'Hàng Châu' },
    { re: /wai po jia|grandma'?s home|外婆家/i, lat: 30.2618, lng: 120.1516, city: 'Hàng Châu' },
    { re: /wanhe zhizhen|dapuqiao|xujiahui/i, lat: 31.2088, lng: 121.4694, city: 'Thượng Hải' },
    { re: /điền tử phường|dien tu phuong|tianzifang/i, lat: 31.2096, lng: 121.4682, city: 'Thượng Hải' },
    { re: /disneytown|迪士尼小镇/i, lat: 31.1422, lng: 121.6626, city: 'Thượng Hải' },
    { re: /disneyland|illuminate|迪士尼/i, lat: 31.1440, lng: 121.6570, city: 'Thượng Hải' },
    { re: /jia jia tang bao|佳家汤包/i, lat: 31.2356, lng: 121.4718, city: 'Thượng Hải' },
    { re: /phật ngọc|phat ngoc|jade buddha/i, lat: 31.2414, lng: 121.4451, city: 'Thượng Hải' },
    { re: /anfu|wukang|tô giới pháp|to gioi phap/i, lat: 31.2124, lng: 121.4377, city: 'Thượng Hải' },
    { re: /dự viên|du vien|yu garden|lễ hội đèn lồng/i, lat: 31.2272, lng: 121.4921, city: 'Thượng Hải' },
    { re: /lao zheng xing|老正兴/i, lat: 31.2328, lng: 121.4809, city: 'Thượng Hải' },
    { re: /bến thượng hải|ben thuong hai|the bund/i, lat: 31.2400, lng: 121.4903, city: 'Thượng Hải' },
    { re: /da hu chun|lai lai|大壶春|莱莱/i, lat: 31.2359, lng: 121.4785, city: 'Thượng Hải' },
    { re: /tân thiên địa|tan thien dia|xintiandi/i, lat: 31.2196, lng: 121.4748, city: 'Thượng Hải' },
    { re: /lark caf|plusone/i, lat: 31.2226, lng: 121.4465, city: 'Thượng Hải' }
];

const CITY_SPLIT_RE = /\s*(?:→|->|–|—|-|\/|,)\s*/;

export function resolveSpreadsheetPlaceCoords(
    name: string,
    cityHint: string,
    seedIdx: number,
    fallbackCity: string
): { lat: number; lng: number; city: string } {
    const hay = `${name} ${cityHint}`;
    for (const rule of KNOWN_LANDMARK_COORDS) {
        if (rule.re.test(hay)) {
            return { lat: rule.lat, lng: rule.lng, city: rule.city };
        }
    }
    const candidates = [
        ...String(cityHint || '').split(CITY_SPLIT_RE).reverse(),
        ...String(fallbackCity || '').split(CITY_SPLIT_RE).reverse()
    ].map(s => s.trim()).filter(Boolean);

    for (const c of candidates) {
        const hit = findCityEntry(c);
        if (hit) {
            const angle = (seedIdx * 1.4) % (Math.PI * 2);
            const r = 0.004 + (seedIdx % 4) * 0.002;
            return {
                lat: Math.round((hit.lat + Math.sin(angle) * r) * 10000) / 10000,
                lng: Math.round((hit.lng + Math.cos(angle) * r) * 10000) / 10000,
                city: c
            };
        }
    }
    return { lat: 16.0544, lng: 108.2222, city: fallbackCity || 'Đà Nẵng' };
}
