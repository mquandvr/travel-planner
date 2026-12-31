export interface NearbySideCityOption {
    cityCode: string;
    nameVi: string;
    nameEn: string;
    nativeName?: string;
    railStationVi: string;
    railStationEn: string;
    railDurationMin: number;
    transitMode: 'hsr' | 'train';
    recommendedNights: number;
    estimatedOneWayVnd: number;
    securityBufferMin: number;
    luggageLimitKg?: number;
    luggageSumCm?: number;
    countryCode: string;
}

export interface GatewayRailHub {
    hubCode: string;
    stationVi: string;
    stationEn: string;
    countryCode: string;
    sideCities: NearbySideCityOption[];
}

const REGIONAL_SIDE_CITY_HUB_LIST: GatewayRailHub[] = [
    {
        hubCode: 'PVG',
        stationVi: 'Ga Thượng Hải Hồng Kiều (上海虹桥站)',
        stationEn: 'Shanghai Hongqiao Station',
        countryCode: 'CN',
        sideCities: [
            {
                cityCode: 'SZV', nameVi: 'Tô Châu', nameEn: 'Suzhou', nativeName: '苏州',
                railStationVi: 'Ga Tô Châu (苏州站)', railStationEn: 'Suzhou Station',
                railDurationMin: 26, transitMode: 'hsr', recommendedNights: 1,
                estimatedOneWayVnd: 190000, securityBufferMin: 60, luggageLimitKg: 20, luggageSumCm: 130, countryCode: 'CN'
            },
            {
                cityCode: 'HGH', nameVi: 'Hàng Châu', nameEn: 'Hangzhou', nativeName: '杭州',
                railStationVi: 'Ga Hàng Châu Đông (杭州东站)', railStationEn: 'Hangzhou East Station',
                railDurationMin: 63, transitMode: 'hsr', recommendedNights: 2,
                estimatedOneWayVnd: 455000, securityBufferMin: 60, luggageLimitKg: 20, luggageSumCm: 130, countryCode: 'CN'
            },
            {
                cityCode: 'NKG', nameVi: 'Nam Kinh', nameEn: 'Nanjing', nativeName: '南京',
                railStationVi: 'Ga Nam Kinh Nam (南京南站)', railStationEn: 'Nanjing South Station',
                railDurationMin: 75, transitMode: 'hsr', recommendedNights: 1,
                estimatedOneWayVnd: 560000, securityBufferMin: 60, luggageLimitKg: 20, luggageSumCm: 130, countryCode: 'CN'
            },
            {
                cityCode: 'WUX', nameVi: 'Vô Tích', nameEn: 'Wuxi', nativeName: '无锡',
                railStationVi: 'Ga Vô Tích (无锡站)', railStationEn: 'Wuxi Station',
                railDurationMin: 45, transitMode: 'hsr', recommendedNights: 1,
                estimatedOneWayVnd: 260000, securityBufferMin: 60, luggageLimitKg: 20, luggageSumCm: 130, countryCode: 'CN'
            }
        ]
    },
    {
        hubCode: 'PEK',
        stationVi: 'Ga Bắc Kinh Nam (北京南站)',
        stationEn: 'Beijing South Station',
        countryCode: 'CN',
        sideCities: [
            {
                cityCode: 'TSN', nameVi: 'Thiên Tân', nameEn: 'Tianjin', nativeName: '天津',
                railStationVi: 'Ga Thiên Tân (天津站)', railStationEn: 'Tianjin Station',
                railDurationMin: 33, transitMode: 'hsr', recommendedNights: 1,
                estimatedOneWayVnd: 220000, securityBufferMin: 60, luggageLimitKg: 20, luggageSumCm: 130, countryCode: 'CN'
            }
        ]
    },
    {
        hubCode: 'CAN',
        stationVi: 'Ga Quảng Châu Nam (广州南站)',
        stationEn: 'Guangzhou South Station',
        countryCode: 'CN',
        sideCities: [
            {
                cityCode: 'SZX', nameVi: 'Thâm Quyến', nameEn: 'Shenzhen', nativeName: '深圳',
                railStationVi: 'Ga Thâm Quyến Bắc (深圳北站)', railStationEn: 'Shenzhen North Station',
                railDurationMin: 30, transitMode: 'hsr', recommendedNights: 1,
                estimatedOneWayVnd: 295000, securityBufferMin: 60, luggageLimitKg: 20, luggageSumCm: 130, countryCode: 'CN'
            },
            {
                cityCode: 'HKG', nameVi: 'Hồng Kông', nameEn: 'Hong Kong', nativeName: '香港',
                railStationVi: 'Ga Tây Cửu Long (西九龙站)', railStationEn: 'Hong Kong West Kowloon',
                railDurationMin: 48, transitMode: 'hsr', recommendedNights: 2,
                estimatedOneWayVnd: 840000, securityBufferMin: 60, luggageLimitKg: 20, luggageSumCm: 130, countryCode: 'CN'
            }
        ]
    },
    {
        hubCode: 'TFU',
        stationVi: 'Ga Thành Đô Đông (成都东站)',
        stationEn: 'Chengdu East Station',
        countryCode: 'CN',
        sideCities: [
            {
                cityCode: 'CKG', nameVi: 'Trùng Khánh', nameEn: 'Chongqing', nativeName: '重庆',
                railStationVi: 'Ga Trùng Khánh Bắc (重庆北站)', railStationEn: 'Chongqing North Station',
                railDurationMin: 78, transitMode: 'hsr', recommendedNights: 2,
                estimatedOneWayVnd: 580000, securityBufferMin: 60, luggageLimitKg: 20, luggageSumCm: 130, countryCode: 'CN'
            },
            {
                cityCode: 'XIY', nameVi: 'Tây An', nameEn: "Xi'an", nativeName: '西安',
                railStationVi: 'Ga Tây An Bắc (西安北站)', railStationEn: "Xi'an North Station",
                railDurationMin: 215, transitMode: 'hsr', recommendedNights: 2,
                estimatedOneWayVnd: 1020000, securityBufferMin: 60, luggageLimitKg: 20, luggageSumCm: 130, countryCode: 'CN'
            }
        ]
    },
    {
        hubCode: 'NRT',
        stationVi: 'Ga Tokyo (Shinkansen)',
        stationEn: 'Tokyo Station (Shinkansen)',
        countryCode: 'JP',
        sideCities: [
            {
                cityCode: 'HKJ', nameVi: 'Hakone', nameEn: 'Hakone', nativeName: '箱根',
                railStationVi: 'Ga Odawara (Hakone)', railStationEn: 'Odawara Station (Hakone)',
                railDurationMin: 35, transitMode: 'hsr', recommendedNights: 1,
                estimatedOneWayVnd: 620000, securityBufferMin: 20, countryCode: 'JP'
            },
            {
                cityCode: 'UKY', nameVi: 'Kyoto', nameEn: 'Kyoto', nativeName: '京都',
                railStationVi: 'Ga Kyoto (Shinkansen)', railStationEn: 'Kyoto Station',
                railDurationMin: 135, transitMode: 'hsr', recommendedNights: 2,
                estimatedOneWayVnd: 2350000, securityBufferMin: 20, countryCode: 'JP'
            },
            {
                cityCode: 'KIX', nameVi: 'Osaka', nameEn: 'Osaka', nativeName: '大阪',
                railStationVi: 'Ga Shin-Osaka', railStationEn: 'Shin-Osaka Station',
                railDurationMin: 150, transitMode: 'hsr', recommendedNights: 2,
                estimatedOneWayVnd: 2450000, securityBufferMin: 20, countryCode: 'JP'
            }
        ]
    },
    {
        hubCode: 'KIX',
        stationVi: 'Ga Shin-Osaka',
        stationEn: 'Shin-Osaka Station',
        countryCode: 'JP',
        sideCities: [
            {
                cityCode: 'UKY', nameVi: 'Kyoto', nameEn: 'Kyoto', nativeName: '京都',
                railStationVi: 'Ga Kyoto', railStationEn: 'Kyoto Station',
                railDurationMin: 15, transitMode: 'hsr', recommendedNights: 2,
                estimatedOneWayVnd: 250000, securityBufferMin: 15, countryCode: 'JP'
            },
            {
                cityCode: 'HIJ', nameVi: 'Hiroshima', nameEn: 'Hiroshima', nativeName: '広島',
                railStationVi: 'Ga Hiroshima', railStationEn: 'Hiroshima Station',
                railDurationMin: 85, transitMode: 'hsr', recommendedNights: 1,
                estimatedOneWayVnd: 1850000, securityBufferMin: 20, countryCode: 'JP'
            }
        ]
    },
    {
        hubCode: 'ICN',
        stationVi: 'Ga Seoul (KTX)',
        stationEn: 'Seoul Station (KTX)',
        countryCode: 'KR',
        sideCities: [
            {
                cityCode: 'PUS', nameVi: 'Busan', nameEn: 'Busan', nativeName: '부산',
                railStationVi: 'Ga Busan (KTX)', railStationEn: 'Busan Station (KTX)',
                railDurationMin: 155, transitMode: 'hsr', recommendedNights: 2,
                estimatedOneWayVnd: 1120000, securityBufferMin: 20, countryCode: 'KR'
            },
            {
                cityCode: 'KAG', nameVi: 'Gangneung', nameEn: 'Gangneung', nativeName: '강릉',
                railStationVi: 'Ga Gangneung (KTX)', railStationEn: 'Gangneung Station (KTX)',
                railDurationMin: 115, transitMode: 'hsr', recommendedNights: 1,
                estimatedOneWayVnd: 530000, securityBufferMin: 20, countryCode: 'KR'
            },
            {
                cityCode: 'GJU', nameVi: 'Gyeongju', nameEn: 'Gyeongju', nativeName: '경주',
                railStationVi: 'Ga Singyeongju (KTX)', railStationEn: 'Singyeongju Station (KTX)',
                railDurationMin: 125, transitMode: 'hsr', recommendedNights: 1,
                estimatedOneWayVnd: 920000, securityBufferMin: 20, countryCode: 'KR'
            }
        ]
    },
    {
        hubCode: 'TPE',
        stationVi: 'Ga Đài Bắc (THSR)',
        stationEn: 'Taipei Main Station (THSR)',
        countryCode: 'TW',
        sideCities: [
            {
                cityCode: 'RMQ', nameVi: 'Đài Trung', nameEn: 'Taichung', nativeName: '台中',
                railStationVi: 'Ga Đài Trung (THSR)', railStationEn: 'Taichung THSR',
                railDurationMin: 50, transitMode: 'hsr', recommendedNights: 1,
                estimatedOneWayVnd: 560000, securityBufferMin: 20, countryCode: 'TW'
            },
            {
                cityCode: 'KHH', nameVi: 'Cao Hùng', nameEn: 'Kaohsiung', nativeName: '高雄',
                railStationVi: 'Ga Tả Doanh Cao Hùng (THSR)', railStationEn: 'Zuoying Kaohsiung THSR',
                railDurationMin: 96, transitMode: 'hsr', recommendedNights: 2,
                estimatedOneWayVnd: 1180000, securityBufferMin: 20, countryCode: 'TW'
            }
        ]
    },
    {
        hubCode: 'BKK',
        stationVi: 'Ga Krung Thep Aphiwat',
        stationEn: 'Krung Thep Aphiwat Terminal',
        countryCode: 'TH',
        sideCities: [
            {
                cityCode: 'AYU', nameVi: 'Ayutthaya', nameEn: 'Ayutthaya', nativeName: 'อยุธยา',
                railStationVi: 'Ga Ayutthaya', railStationEn: 'Ayutthaya Station',
                railDurationMin: 60, transitMode: 'train', recommendedNights: 1,
                estimatedOneWayVnd: 120000, securityBufferMin: 25, countryCode: 'TH'
            },
            {
                cityCode: 'CNX', nameVi: 'Chiang Mai', nameEn: 'Chiang Mai', nativeName: 'เชียงใหม่',
                railStationVi: 'Ga Chiang Mai', railStationEn: 'Chiang Mai Station',
                railDurationMin: 660, transitMode: 'train', recommendedNights: 2,
                estimatedOneWayVnd: 750000, securityBufferMin: 30, countryCode: 'TH'
            }
        ]
    },
    {
        hubCode: 'CDG',
        stationVi: 'Ga Paris Gare de Lyon (TGV)',
        stationEn: 'Paris Gare de Lyon (TGV)',
        countryCode: 'FR',
        sideCities: [
            {
                cityCode: 'LYS', nameVi: 'Lyon', nameEn: 'Lyon',
                railStationVi: 'Ga Lyon Part-Dieu (TGV)', railStationEn: 'Lyon Part-Dieu (TGV)',
                railDurationMin: 118, transitMode: 'hsr', recommendedNights: 2,
                estimatedOneWayVnd: 1550000, securityBufferMin: 30, countryCode: 'FR'
            },
            {
                cityCode: 'BRU', nameVi: 'Brussels', nameEn: 'Brussels',
                railStationVi: 'Ga Brussels-Midi (Eurostar)', railStationEn: 'Brussels-Midi (Eurostar)',
                railDurationMin: 82, transitMode: 'hsr', recommendedNights: 1,
                estimatedOneWayVnd: 1450000, securityBufferMin: 30, countryCode: 'BE'
            },
            {
                cityCode: 'AMS', nameVi: 'Amsterdam', nameEn: 'Amsterdam',
                railStationVi: 'Ga Amsterdam Centraal', railStationEn: 'Amsterdam Centraal',
                railDurationMin: 205, transitMode: 'hsr', recommendedNights: 2,
                estimatedOneWayVnd: 2150000, securityBufferMin: 30, countryCode: 'NL'
            }
        ]
    },
    {
        hubCode: 'DAD',
        stationVi: 'Ga Đà Nẵng',
        stationEn: 'Da Nang Railway Station',
        countryCode: 'VN',
        sideCities: [
            {
                cityCode: 'HUI', nameVi: 'Huế', nameEn: 'Hue',
                railStationVi: 'Ga Huế', railStationEn: 'Hue Railway Station',
                railDurationMin: 150, transitMode: 'train', recommendedNights: 1,
                estimatedOneWayVnd: 180000, securityBufferMin: 30, countryCode: 'VN'
            }
        ]
    },
    {
        hubCode: 'HAN',
        stationVi: 'Ga Hà Nội',
        stationEn: 'Hanoi Railway Station',
        countryCode: 'VN',
        sideCities: [
            {
                cityCode: 'NBH', nameVi: 'Ninh Bình', nameEn: 'Ninh Binh',
                railStationVi: 'Ga Ninh Bình', railStationEn: 'Ninh Binh Station',
                railDurationMin: 130, transitMode: 'train', recommendedNights: 1,
                estimatedOneWayVnd: 160000, securityBufferMin: 30, countryCode: 'VN'
            },
            {
                cityCode: 'HPH', nameVi: 'Hải Phòng', nameEn: 'Hai Phong',
                railStationVi: 'Ga Hải Phòng', railStationEn: 'Hai Phong Station',
                railDurationMin: 150, transitMode: 'train', recommendedNights: 1,
                estimatedOneWayVnd: 125000, securityBufferMin: 30, countryCode: 'VN'
            },
            {
                cityCode: 'LCA', nameVi: 'Sa Pa', nameEn: 'Sa Pa',
                railStationVi: 'Ga Lào Cai (Sa Pa)', railStationEn: 'Lao Cai Station (Sa Pa)',
                railDurationMin: 480, transitMode: 'train', recommendedNights: 2,
                estimatedOneWayVnd: 650000, securityBufferMin: 30, countryCode: 'VN'
            }
        ]
    }
];

export const REGIONAL_SIDE_CITY_HUBS: Record<string, GatewayRailHub> = Object.fromEntries(
    REGIONAL_SIDE_CITY_HUB_LIST.map(hub => [hub.hubCode, hub])
);
