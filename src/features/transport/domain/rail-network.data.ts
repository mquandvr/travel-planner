import type { LangCode } from '../../../core';
import { findCityEntry } from '../../trip-form/domain/city-catalog';

export type RailCorridorId =
    | 'vn-north-south'
    | 'vn-north-east'
    | 'cn-hsr'
    | 'jp-shinkansen'
    | 'kr-ktx'
    | 'th-rail'
    | 'my-sg-rail'
    | 'eu-hsr'
    | 'tw-hsr';

export interface RailStationSeed {
    iata: string;
    stationVi: string;
    stationEn: string;
    lat: number;
    lng: number;
    corridors: RailCorridorId[];
    countryCode: string;
}

export interface RailConnectivityResult {
    hasDirectRail: boolean;
    hasHighSpeed: boolean;
    hasRegular: boolean;
    corridor: RailCorridorId | null;
    originStation: RailStationSeed | null;
    destStation: RailStationSeed | null;
    distanceKm: number;
    fallbackTitle: string;
    fallbackDetail: string;
    fallbackCombinedPlan: string;
}

const RAIL_STATION_LIST: RailStationSeed[] = [
    { iata: 'SGN', stationVi: 'Ga Sài Gòn', stationEn: 'Saigon Railway Station', lat: 10.7826, lng: 106.6774, corridors: ['vn-north-south'], countryCode: 'VN' },
    { iata: 'HAN', stationVi: 'Ga Hà Nội', stationEn: 'Hanoi Railway Station', lat: 21.0243, lng: 105.8412, corridors: ['vn-north-south', 'vn-north-east'], countryCode: 'VN' },
    { iata: 'DAD', stationVi: 'Ga Đà Nẵng', stationEn: 'Da Nang Railway Station', lat: 16.0715, lng: 108.2121, corridors: ['vn-north-south'], countryCode: 'VN' },
    { iata: 'CXR', stationVi: 'Ga Nha Trang', stationEn: 'Nha Trang Railway Station', lat: 12.2484, lng: 109.1856, corridors: ['vn-north-south'], countryCode: 'VN' },
    { iata: 'HUI', stationVi: 'Ga Huế', stationEn: 'Hue Railway Station', lat: 16.4586, lng: 107.5754, corridors: ['vn-north-south'], countryCode: 'VN' },
    { iata: 'UIH', stationVi: 'Ga Diêu Trì (Quy Nhơn)', stationEn: 'Dieu Tri Station (Quy Nhon)', lat: 13.8058, lng: 109.1462, corridors: ['vn-north-south'], countryCode: 'VN' },
    { iata: 'HPH', stationVi: 'Ga Hải Phòng', stationEn: 'Hai Phong Railway Station', lat: 20.8552, lng: 106.6873, corridors: ['vn-north-east', 'vn-north-south'], countryCode: 'VN' },
    { iata: 'NBH', stationVi: 'Ga Ninh Bình', stationEn: 'Ninh Binh Railway Station', lat: 20.2506, lng: 105.9745, corridors: ['vn-north-south'], countryCode: 'VN' },
    { iata: 'LCA', stationVi: 'Ga Lào Cai (Sa Pa)', stationEn: 'Lao Cai Station (Sa Pa)', lat: 22.4956, lng: 103.9815, corridors: ['vn-north-east'], countryCode: 'VN' },
    { iata: 'PVG', stationVi: 'Ga Thượng Hải Hồng Kiều (上海虹桥站)', stationEn: 'Shanghai Hongqiao Station', lat: 31.1941, lng: 121.3204, corridors: ['cn-hsr'], countryCode: 'CN' },
    { iata: 'SZV', stationVi: 'Ga Tô Châu (苏州站)', stationEn: 'Suzhou Railway Station', lat: 31.3301, lng: 120.6105, corridors: ['cn-hsr'], countryCode: 'CN' },
    { iata: 'HGH', stationVi: 'Ga Hàng Châu Đông (杭州东站)', stationEn: 'Hangzhou East Station', lat: 30.2909, lng: 120.2131, corridors: ['cn-hsr'], countryCode: 'CN' },
    { iata: 'NKG', stationVi: 'Ga Nam Kinh Nam (南京南站)', stationEn: 'Nanjing South Station', lat: 31.9692, lng: 118.7978, corridors: ['cn-hsr'], countryCode: 'CN' },
    { iata: 'WUX', stationVi: 'Ga Vô Tích (无锡站)', stationEn: 'Wuxi Railway Station', lat: 31.5888, lng: 120.3052, corridors: ['cn-hsr'], countryCode: 'CN' },
    { iata: 'PEK', stationVi: 'Ga Bắc Kinh Nam (北京南站)', stationEn: 'Beijing South Station', lat: 39.8651, lng: 116.3789, corridors: ['cn-hsr'], countryCode: 'CN' },
    { iata: 'TSN', stationVi: 'Ga Thiên Tân (天津站)', stationEn: 'Tianjin Railway Station', lat: 39.1363, lng: 117.2094, corridors: ['cn-hsr'], countryCode: 'CN' },
    { iata: 'CAN', stationVi: 'Ga Quảng Châu Nam (广州南站)', stationEn: 'Guangzhou South Station', lat: 22.9891, lng: 113.2692, corridors: ['cn-hsr'], countryCode: 'CN' },
    { iata: 'SZX', stationVi: 'Ga Thâm Quyến Bắc (深圳北站)', stationEn: 'Shenzhen North Station', lat: 22.6097, lng: 114.0294, corridors: ['cn-hsr'], countryCode: 'CN' },
    { iata: 'TFU', stationVi: 'Ga Thành Đô Đông (成都东站)', stationEn: 'Chengdu East Station', lat: 30.6307, lng: 104.1417, corridors: ['cn-hsr'], countryCode: 'CN' },
    { iata: 'CKG', stationVi: 'Ga Trùng Khánh Bắc (重庆北站)', stationEn: 'Chongqing North Station', lat: 29.6095, lng: 106.5499, corridors: ['cn-hsr'], countryCode: 'CN' },
    { iata: 'XIY', stationVi: 'Ga Tây An Bắc (西安北站)', stationEn: "Xi'an North Station", lat: 34.3766, lng: 108.9396, corridors: ['cn-hsr'], countryCode: 'CN' },
    { iata: 'HKG', stationVi: 'Ga Tây Cửu Long (Hồng Kông)', stationEn: 'Hong Kong West Kowloon Station', lat: 22.3036, lng: 114.1651, corridors: ['cn-hsr'], countryCode: 'CN' },
    { iata: 'TPE', stationVi: 'Ga Đài Bắc (THSR)', stationEn: 'Taipei Main Station (THSR)', lat: 25.0478, lng: 121.5171, corridors: ['tw-hsr'], countryCode: 'TW' },
    { iata: 'RMQ', stationVi: 'Ga Đài Trung (THSR)', stationEn: 'Taichung THSR Station', lat: 24.1121, lng: 120.6157, corridors: ['tw-hsr'], countryCode: 'TW' },
    { iata: 'KHH', stationVi: 'Ga Tả Doanh Cao Hùng (THSR)', stationEn: 'Zuoying Kaohsiung THSR Station', lat: 22.6876, lng: 120.3075, corridors: ['tw-hsr'], countryCode: 'TW' },
    { iata: 'NRT', stationVi: 'Ga Tokyo (Shinkansen)', stationEn: 'Tokyo Station (Shinkansen)', lat: 35.6812, lng: 139.7671, corridors: ['jp-shinkansen'], countryCode: 'JP' },
    { iata: 'HKJ', stationVi: 'Ga Odawara · Hakone (Shinkansen)', stationEn: 'Odawara Station (Hakone)', lat: 35.2562, lng: 139.1556, corridors: ['jp-shinkansen'], countryCode: 'JP' },
    { iata: 'NGO', stationVi: 'Ga Nagoya (Shinkansen)', stationEn: 'Nagoya Station (Shinkansen)', lat: 35.1709, lng: 136.8815, corridors: ['jp-shinkansen'], countryCode: 'JP' },
    { iata: 'UKY', stationVi: 'Ga Kyoto (Shinkansen)', stationEn: 'Kyoto Station (Shinkansen)', lat: 34.9858, lng: 135.7588, corridors: ['jp-shinkansen'], countryCode: 'JP' },
    { iata: 'KIX', stationVi: 'Ga Shin-Osaka (Shinkansen)', stationEn: 'Shin-Osaka Station', lat: 34.7335, lng: 135.5003, corridors: ['jp-shinkansen'], countryCode: 'JP' },
    { iata: 'HIJ', stationVi: 'Ga Hiroshima (Shinkansen)', stationEn: 'Hiroshima Station (Shinkansen)', lat: 34.3976, lng: 132.4754, corridors: ['jp-shinkansen'], countryCode: 'JP' },
    { iata: 'FUK', stationVi: 'Ga Hakata · Fukuoka (Shinkansen)', stationEn: 'Hakata Station (Shinkansen)', lat: 33.5897, lng: 130.4207, corridors: ['jp-shinkansen'], countryCode: 'JP' },
    { iata: 'ICN', stationVi: 'Ga Seoul (KTX)', stationEn: 'Seoul Station (KTX)', lat: 37.5547, lng: 126.9707, corridors: ['kr-ktx'], countryCode: 'KR' },
    { iata: 'PUS', stationVi: 'Ga Busan (KTX)', stationEn: 'Busan Station (KTX)', lat: 35.1152, lng: 129.0422, corridors: ['kr-ktx'], countryCode: 'KR' },
    { iata: 'GJU', stationVi: 'Ga Singyeongju (KTX)', stationEn: 'Singyeongju Station (KTX)', lat: 35.7983, lng: 129.1394, corridors: ['kr-ktx'], countryCode: 'KR' },
    { iata: 'KAG', stationVi: 'Ga Gangneung (KTX)', stationEn: 'Gangneung Station (KTX)', lat: 37.7642, lng: 128.9016, corridors: ['kr-ktx'], countryCode: 'KR' },
    { iata: 'BKK', stationVi: 'Ga Krung Thep Aphiwat', stationEn: 'Krung Thep Aphiwat Central Terminal', lat: 13.8038, lng: 100.5425, corridors: ['th-rail'], countryCode: 'TH' },
    { iata: 'AYU', stationVi: 'Ga Ayutthaya', stationEn: 'Ayutthaya Railway Station', lat: 14.3574, lng: 100.5833, corridors: ['th-rail'], countryCode: 'TH' },
    { iata: 'CNX', stationVi: 'Ga Chiang Mai', stationEn: 'Chiang Mai Railway Station', lat: 18.7834, lng: 99.0173, corridors: ['th-rail'], countryCode: 'TH' },
    { iata: 'KUL', stationVi: 'Ga KL Sentral', stationEn: 'KL Sentral Station', lat: 3.1342, lng: 101.6861, corridors: ['my-sg-rail'], countryCode: 'MY' },
    { iata: 'SIN', stationVi: 'Ga Woodlands Train Checkpoint', stationEn: 'Woodlands Train Checkpoint', lat: 1.4449, lng: 103.7692, corridors: ['my-sg-rail'], countryCode: 'SG' },
    { iata: 'CDG', stationVi: 'Ga Paris Gare de Lyon (TGV)', stationEn: 'Paris Gare de Lyon (TGV)', lat: 48.8443, lng: 2.3744, corridors: ['eu-hsr'], countryCode: 'FR' },
    { iata: 'LYS', stationVi: 'Ga Lyon Part-Dieu (TGV)', stationEn: 'Lyon Part-Dieu Station (TGV)', lat: 45.7606, lng: 4.8599, corridors: ['eu-hsr'], countryCode: 'FR' },
    { iata: 'BRU', stationVi: 'Ga Brussels-Midi (Eurostar)', stationEn: 'Brussels-Midi Station (Eurostar)', lat: 50.8357, lng: 4.3365, corridors: ['eu-hsr'], countryCode: 'BE' },
    { iata: 'AMS', stationVi: 'Ga Amsterdam Centraal (Eurostar)', stationEn: 'Amsterdam Centraal (Eurostar)', lat: 52.3791, lng: 4.9003, corridors: ['eu-hsr'], countryCode: 'NL' }
];

export const RAIL_STATION_CATALOG: Record<string, RailStationSeed> = Object.fromEntries(
    RAIL_STATION_LIST.map(s => [s.iata, s])
);

interface NoRailAdviceSeed {
    iata: string;
    nearestStationVi: string;
    nearestStationEn: string;
    transferVi: string;
    transferEn: string;
    reasonVi: string;
    reasonEn: string;
}

const NO_DIRECT_RAIL_HINTS_LIST: NoRailAdviceSeed[] = [
    {
        iata: 'PQC',
        nearestStationVi: 'Ga Sài Gòn / Rạch Giá / Hà Tiên',
        nearestStationEn: 'Saigon Station / Rach Gia / Ha Tien Port',
        transferVi: 'Tàu hỏa đến Ga Sài Gòn + xe trung chuyển Rạch Giá/Hà Tiên + phà cao tốc ra đảo Phú Quốc, hoặc chọn bay thẳng.',
        transferEn: 'Take a train to Saigon Station + shuttle to Rach Gia/Ha Tien + high-speed ferry to Phu Quoc Island, or fly direct.',
        reasonVi: 'Phú Quốc là đảo ngoài khơi nên chưa có tuyến đường sắt trực tiếp.',
        reasonEn: 'Phu Quoc is an offshore island without direct rail tracks.'
    },
    {
        iata: 'DLI',
        nearestStationVi: 'Ga Tháp Chàm hoặc Ga Nha Trang',
        nearestStationEn: 'Thap Cham or Nha Trang Station',
        transferVi: 'Đi tàu Thống Nhất đến Ga Tháp Chàm / Nha Trang, sau đó đi xe limousine đèo Ngoạn Mục (~2,5–3 giờ) lên Đà Lạt.',
        transferEn: 'Ride the Reunification Express to Thap Cham / Nha Trang Station, then transfer ~2.5–3h by limousine bus up to Da Lat.',
        reasonVi: 'Đà Lạt nằm trên cao nguyên chưa kết nối đường sắt quốc gia xuyên tỉnh.',
        reasonEn: 'Da Lat sits in the central highlands without inter-provincial rail connection.'
    },
    {
        iata: 'VCA',
        nearestStationVi: 'Ga Sài Gòn',
        nearestStationEn: 'Saigon Railway Station',
        transferVi: 'Đi tàu hỏa đến Ga Sài Gòn, sau đó đi xe khách cao tốc Trung Lương – Mỹ Thuận (~3 giờ) về Cần Thơ.',
        transferEn: 'Arrive at Saigon Railway Station, then take an express coach (~3h) down to Can Tho.',
        reasonVi: 'Tuyến đường sắt TP.HCM – Cần Thơ đang được nghiên cứu đầu tư, chưa khai thác thương mại.',
        reasonEn: 'The HCMC – Can Tho railway is currently under planning and not yet operational.'
    },
    {
        iata: 'DPS',
        nearestStationVi: 'Ga Banyuwangi (Đông Java)',
        nearestStationEn: 'Banyuwangi Station (East Java)',
        transferVi: 'Kết hợp máy bay hoặc tàu hỏa qua đảo Java + phà eo biển Bali.',
        transferEn: 'Combine a flight or Java rail + Bali Strait ferry.',
        reasonVi: 'Bali là điểm đến hải đảo vượt biển, không có đường sắt trực tiếp từ đất liền.',
        reasonEn: 'Bali is an island destination across the sea with no direct rail link.'
    },
    {
        iata: 'HKT',
        nearestStationVi: 'Ga Surat Thani',
        nearestStationEn: 'Surat Thani Railway Station',
        transferVi: 'Đi tàu SRT đến Ga Surat Thani + xe khách/van (~3,5 giờ) tới Phuket, hoặc bay thẳng.',
        transferEn: 'Take SRT train to Surat Thani Station + coach/van (~3.5h) to Phuket, or fly direct.',
        reasonVi: 'Phuket chưa có nhà ga đường sắt trực tiếp trên đảo.',
        reasonEn: 'Phuket does not have a direct railway station on the island.'
    }
];

const NO_DIRECT_RAIL_HINTS: Record<string, NoRailAdviceSeed> = Object.fromEntries(
    NO_DIRECT_RAIL_HINTS_LIST.map(item => [item.iata, item])
);

function calcApproxKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
    const toRad = (d: number) => (d * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return Math.round(2 * 6371 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export function checkRailRouteConnectivity(origin: string, destination: string, lang: LangCode = 'vi'): RailConnectivityResult {
    const isEn = lang === 'en';
    const origCity = findCityEntry(origin);
    const destCity = findCityEntry(destination);
    const origIata = origCity?.iata || '';
    const destIata = destCity?.iata || '';
    const origStation = origIata ? (RAIL_STATION_CATALOG[origIata] || null) : null;
    const destStation = destIata ? (RAIL_STATION_CATALOG[destIata] || null) : null;
    const distanceKm = origCity && destCity
        ? calcApproxKm(origCity.lat, origCity.lng, destCity.lat, destCity.lng)
        : 850;

    if (origStation && destStation && origStation.iata !== destStation.iata) {
        const sharedCorridor = origStation.corridors.find(c => destStation.corridors.includes(c)) || null;
        if (sharedCorridor) {
            const hasHighSpeed = sharedCorridor !== 'th-rail' && sharedCorridor !== 'my-sg-rail';
            return {
                hasDirectRail: true,
                hasHighSpeed,
                hasRegular: true,
                corridor: sharedCorridor,
                originStation: origStation,
                destStation,
                distanceKm,
                fallbackTitle: '',
                fallbackDetail: '',
                fallbackCombinedPlan: ''
            };
        }
    }

    const hintSeed = NO_DIRECT_RAIL_HINTS[destIata] || NO_DIRECT_RAIL_HINTS[origIata];
    if (hintSeed) {
        return {
            hasDirectRail: false,
            hasHighSpeed: false,
            hasRegular: false,
            corridor: null,
            originStation: origStation,
            destStation,
            distanceKm,
            fallbackTitle: isEn
                ? `No direct railway for ${origin} → ${destination}`
                : `Chưa có đường sắt trực tiếp tuyến ${origin} → ${destination}`,
            fallbackDetail: isEn ? hintSeed.reasonEn : hintSeed.reasonVi,
            fallbackCombinedPlan: isEn
                ? `Nearest rail hub: ${hintSeed.nearestStationEn}. ${hintSeed.transferEn}`
                : `Ga đường sắt gần nhất: ${hintSeed.nearestStationVi}. ${hintSeed.transferVi}`
        };
    }

    return {
        hasDirectRail: false,
        hasHighSpeed: false,
        hasRegular: false,
        corridor: null,
        originStation: origStation,
        destStation,
        distanceKm,
        fallbackTitle: isEn
            ? `No direct cross-border / overseas rail on ${origin} → ${destination}`
            : `Tuyến ${origin} → ${destination} không có đường sắt trực tiếp`,
        fallbackDetail: isEn
            ? 'This route crosses seas or unconnected rail networks without direct through-train service.'
            : 'Chặng này vượt biển hoặc khác mạng lưới đường sắt liên vận trực tiếp.',
        fallbackCombinedPlan: isEn
            ? 'Recommended multimodal option: Fly to the destination hub, then use local high-speed rail (Shinkansen / KTX / G-series / TGV) for inter-city legs.'
            : 'Gợi ý kết hợp: Bay đến sân bay cửa ngõ, sau đó kết nối tàu hỏa / tàu cao tốc liên vùng tại điểm đến.'
    };
}
