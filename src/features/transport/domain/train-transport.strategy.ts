import { t } from '../../../core';
import type { FlightOption, LangCode, TrainSeatClass, TrainServiceType } from '../../../core';
import { checkRailRouteConnectivity, type RailCorridorId } from './rail-network.data';
import { renderTrainCard } from './train-transport.renderer';
import type {
    TransportFilterConfig,
    TransportLeg,
    TransportSearchCriteria,
    TransportSearchResult,
    TransportSelection,
    TransportStrategy
} from './transport-registry';

interface RawTrainSpec {
    code: string;
    operatorVi: string;
    operatorEn: string;
    trainType: TrainServiceType;
    depTime: string;
    returnDepTime: string;
    durationFactor: number;
    basePricePerKmVnd: number;
    seatClass: TrainSeatClass;
    maxSpeedKmh: number;
    amenitiesVi: string[];
    amenitiesEn: string[];
    noteVi: string;
    noteEn: string;
    bookingUrl: string;
}

const VN_CORRIDOR_SPECS: RawTrainSpec[] = [
    {
        code: 'SE1', operatorVi: 'Đường sắt Việt Nam (VNR)', operatorEn: 'Vietnam Railways (VNR)',
        trainType: 'regular', depTime: '20:55', returnDepTime: '19:30', durationFactor: 1.0, basePricePerKmVnd: 1250,
        seatClass: 'berth_4_vip', maxSpeedKmh: 90,
        amenitiesVi: ['Giường nằm khoang 4', 'Điều hòa', 'Ổ cắm điện', 'Toa căn-tin'],
        amenitiesEn: ['4-berth VIP sleeper', 'AC', 'Power outlet', 'Dining car'],
        noteVi: 'Tàu Thống Nhất Bắc – Nam chất lượng cao, dừng ít ga, phù hợp ngủ đêm.',
        noteEn: 'Flagship North–South Reunification Express, overnight sleeper.',
        bookingUrl: 'https://dsvn.vn/'
    },
    {
        code: 'SE3', operatorVi: 'Đường sắt Việt Nam (VNR)', operatorEn: 'Vietnam Railways (VNR)',
        trainType: 'regular', depTime: '19:25', returnDepTime: '21:15', durationFactor: 0.96, basePricePerKmVnd: 1180,
        seatClass: 'berth_4_vip', maxSpeedKmh: 90,
        amenitiesVi: ['Giường nằm khoang 4', 'Điều hòa', 'Nước nóng', 'Toa ăn'],
        amenitiesEn: ['4-berth sleeper', 'AC', 'Hot water', 'Dining car'],
        noteVi: 'Tàu nhanh Thống Nhất SE3/SE4 với lịch trình ổn định nhất tuyến Bắc – Nam.',
        noteEn: 'Fastest conventional Reunification Express service.',
        bookingUrl: 'https://dsvn.vn/'
    },
    {
        code: 'SE5', operatorVi: 'Đường sắt Việt Nam (VNR)', operatorEn: 'Vietnam Railways (VNR)',
        trainType: 'regular', depTime: '08:50', returnDepTime: '09:10', durationFactor: 1.04, basePricePerKmVnd: 920,
        seatClass: 'soft_seat', maxSpeedKmh: 85,
        amenitiesVi: ['Ghế ngồi mềm điều hòa', 'Ngắm cảnh ban ngày', 'Toa ăn'],
        amenitiesEn: ['Soft AC seat', 'Daytime scenic view', 'Dining car'],
        noteVi: 'Khởi hành buổi sáng, ngắm cảnh đèo Hải Vân & duyên hải miền Trung.',
        noteEn: 'Morning departure, ideal for coastal & Hai Van Pass scenery.',
        bookingUrl: 'https://dsvn.vn/'
    },
    {
        code: 'SE7', operatorVi: 'Đường sắt Việt Nam (VNR)', operatorEn: 'Vietnam Railways (VNR)',
        trainType: 'regular', depTime: '06:00', returnDepTime: '07:20', durationFactor: 1.06, basePricePerKmVnd: 1020,
        seatClass: 'berth_6', maxSpeedKmh: 85,
        amenitiesVi: ['Giường nằm khoang 6', 'Điều hòa', 'Giá tiết kiệm'],
        amenitiesEn: ['6-berth sleeper', 'AC', 'Budget friendly'],
        noteVi: 'Tàu Thống Nhất khoang 6 nằm tiết kiệm, khởi hành sáng sớm.',
        noteEn: 'Value 6-berth sleeper departing early morning.',
        bookingUrl: 'https://dsvn.vn/'
    },
    {
        code: 'SE19', operatorVi: 'Đường sắt Việt Nam (VNR)', operatorEn: 'Vietnam Railways (VNR)',
        trainType: 'regular', depTime: '19:45', returnDepTime: '18:05', durationFactor: 0.98, basePricePerKmVnd: 1320,
        seatClass: 'berth_4_vip', maxSpeedKmh: 90,
        amenitiesVi: ['Toa chất lượng cao', 'Wi-Fi', 'Khăn lạnh & nước suối', 'Nhà vệ sinh chân không'],
        amenitiesEn: ['Upgraded cabin', 'Wi-Fi', 'Complimentary water', 'Modern restroom'],
        noteVi: 'Tàu chất lượng cao SE19/SE20 nội thất mới, êm ái.',
        noteEn: 'Upgraded SE19/SE20 rolling stock with refreshed cabins.',
        bookingUrl: 'https://dsvn.vn/'
    },
    {
        code: 'SJourney', operatorVi: 'VNR · Tàu Du Lịch Cao Cấp', operatorEn: 'VNR · Luxury Scenic Train',
        trainType: 'regular', depTime: '13:30', returnDepTime: '14:10', durationFactor: 1.08, basePricePerKmVnd: 1850,
        seatClass: 'business_hsr', maxSpeedKmh: 85,
        amenitiesVi: ['Khoang 2 giường VIP', 'Toa nhà hàng ẩm thực', 'Cửa sổ toàn cảnh'],
        amenitiesEn: ['2-berth luxury cabin', 'Fine dining car', 'Panoramic windows'],
        noteVi: 'Tàu du lịch di sản / Hoa Phượng Đỏ khoang riêng sang trọng.',
        noteEn: 'Heritage luxury rail experience with private 2-berth cabins.',
        bookingUrl: 'https://dsvn.vn/'
    },
    {
        code: 'HSR-01', operatorVi: 'Cao tốc Bắc – Nam (Liên vùng)', operatorEn: 'North–South HSR Express',
        trainType: 'high-speed', depTime: '07:30', returnDepTime: '08:15', durationFactor: 0.24, basePricePerKmVnd: 2200,
        seatClass: 'soft_seat', maxSpeedKmh: 350,
        amenitiesVi: ['Tốc độ 350 km/h', 'Wi-Fi 5G', 'Ổ cắm từng ghế', 'Giảm xóc khí nén'],
        amenitiesEn: ['350 km/h HSR', '5G Wi-Fi', 'At-seat power', 'Air suspension'],
        noteVi: 'Tuyến tàu cao tốc tốc độ 350 km/h rút ngắn 75% thời gian xuyên tỉnh.',
        noteEn: '350 km/h high-speed corridor cutting inter-provincial travel time by 75%.',
        bookingUrl: 'https://dsvn.vn/'
    },
    {
        code: 'HSR-05', operatorVi: 'Cao tốc Bắc – Nam (Liên vùng)', operatorEn: 'North–South HSR Express',
        trainType: 'high-speed', depTime: '14:00', returnDepTime: '15:30', durationFactor: 0.23, basePricePerKmVnd: 3100,
        seatClass: 'business_hsr', maxSpeedKmh: 350,
        amenitiesVi: ['Hạng Thương gia ngả phẳng', 'Phòng chờ VIP', 'Suất ăn nóng', 'Wi-Fi 5G'],
        amenitiesEn: ['Lie-flat Business', 'VIP lounge', 'Hot meal', '5G Wi-Fi'],
        noteVi: 'Khoang thương gia tàu cao tốc buổi chiều, tối ưu công tác & gia đình.',
        noteEn: 'Afternoon high-speed business class for fast, quiet travel.',
        bookingUrl: 'https://dsvn.vn/'
    }
];

function getCorridorSpecs(corridor: RailCorridorId): RawTrainSpec[] {
    if (corridor === 'cn-hsr') {
        return [
            { code: 'G12', operatorVi: 'Đường sắt Cao tốc Trung Quốc (CRH)', operatorEn: 'China Railway High-Speed (CRH)', trainType: 'high-speed', depTime: '08:00', returnDepTime: '09:00', durationFactor: 0.25, basePricePerKmVnd: 1950, seatClass: 'soft_seat', maxSpeedKmh: 350, amenitiesVi: ['350 km/h Fuxing', 'Wi-Fi', 'Ổ cắm USB-C', 'Toa ăn'], amenitiesEn: ['350 km/h Fuxing', 'Wi-Fi', 'USB-C power', 'Dining car'], noteVi: 'Tàu cao tốc Fuxing G-series kết nối thẳng trung tâm.', noteEn: 'Fuxing G-series direct city-center high-speed rail.', bookingUrl: 'https://www.trip.com/trains/' },
            { code: 'G24', operatorVi: 'Đường sắt Cao tốc Trung Quốc (CRH)', operatorEn: 'China Railway High-Speed (CRH)', trainType: 'high-speed', depTime: '14:20', returnDepTime: '15:10', durationFactor: 0.25, basePricePerKmVnd: 2950, seatClass: 'business_hsr', maxSpeedKmh: 350, amenitiesVi: ['Hạng Thương gia 1-1', 'Phòng chờ VIP', 'Suất ăn miễn phí'], amenitiesEn: ['1-1 Business Class', 'VIP lounge', 'Complimentary meal'], noteVi: 'Hạng thương gia cao tốc G-series ngả 180°.', noteEn: 'G-series 180° lie-flat business class.', bookingUrl: 'https://www.trip.com/trains/' },
            { code: 'D312', operatorVi: 'China Railway (D-Series)', operatorEn: 'China Railway (D-Series)', trainType: 'regular', depTime: '20:15', returnDepTime: '21:05', durationFactor: 0.48, basePricePerKmVnd: 1200, seatClass: 'berth_4_vip', maxSpeedKmh: 200, amenitiesVi: ['Giường nằm khoang 4', 'Điều hòa', 'Ổ cắm điện'], amenitiesEn: ['4-berth sleeper', 'AC', 'Power outlet'], noteVi: 'Tàu D-series chạy đêm êm ái, tiết kiệm 1 đêm khách sạn.', noteEn: 'Overnight D-series sleeper saving one hotel night.', bookingUrl: 'https://www.trip.com/trains/' }
        ];
    }
    if (corridor === 'jp-shinkansen') {
        return [
            { code: 'Nozomi 24', operatorVi: 'JR Central · Shinkansen', operatorEn: 'JR Central · Shinkansen', trainType: 'high-speed', depTime: '08:12', returnDepTime: '09:15', durationFactor: 0.26, basePricePerKmVnd: 4600, seatClass: 'soft_seat', maxSpeedKmh: 320, amenitiesVi: ['Shinkansen N700S', 'Wi-Fi miễn phí', 'Ổ cắm từng ghế'], amenitiesEn: ['N700S Shinkansen', 'Free Wi-Fi', 'At-seat power'], noteVi: 'Tàu Shinkansen Nozomi nhanh nhất tuyến Tokyo – Osaka.', noteEn: 'Fastest Nozomi Shinkansen between Tokyo and Osaka.', bookingUrl: 'https://smart-ex.jp/' },
            { code: 'Nozomi 42', operatorVi: 'JR Central · Shinkansen', operatorEn: 'JR Central · Shinkansen', trainType: 'high-speed', depTime: '14:30', returnDepTime: '15:40', durationFactor: 0.26, basePricePerKmVnd: 6200, seatClass: 'business_hsr', maxSpeedKmh: 320, amenitiesVi: ['Toa Green Car', 'Ghế rộng ngả sâu', 'Khăn nóng'], amenitiesEn: ['Green Car', 'Extra legroom', 'Oshibori towel'], noteVi: 'Toa Green Car cao cấp, yên tĩnh và rộng rãi.', noteEn: 'Premium Green Car with quiet cabin and generous legroom.', bookingUrl: 'https://smart-ex.jp/' },
            { code: 'Hikari 508', operatorVi: 'JR · Shinkansen', operatorEn: 'JR · Shinkansen', trainType: 'regular', depTime: '10:03', returnDepTime: '11:33', durationFactor: 0.34, basePricePerKmVnd: 3900, seatClass: 'soft_seat', maxSpeedKmh: 285, amenitiesVi: ['Hỗ trợ JR Pass', 'Wi-Fi', 'Ngắm núi Phú Sĩ'], amenitiesEn: ['JR Pass valid', 'Wi-Fi', 'Mt. Fuji view'], noteVi: 'Áp dụng JR Pass, dừng thêm các ga du lịch nổi bật.', noteEn: 'Valid with JR Pass, scenic stops along the Tokaido line.', bookingUrl: 'https://www.trip.com/trains/' }
        ];
    }
    if (corridor === 'kr-ktx') {
        return [
            { code: 'KTX 105', operatorVi: 'Korail · KTX-Sancheon', operatorEn: 'Korail · KTX-Sancheon', trainType: 'high-speed', depTime: '08:30', returnDepTime: '09:40', durationFactor: 0.28, basePricePerKmVnd: 2700, seatClass: 'soft_seat', maxSpeedKmh: 305, amenitiesVi: ['305 km/h KTX', 'Wi-Fi miễn phí', 'Ổ cắm USB'], amenitiesEn: ['305 km/h KTX', 'Free Wi-Fi', 'USB outlets'], noteVi: 'Tàu cao tốc KTX kết nối Seoul – Busan chỉ ~2g 30p.', noteEn: 'KTX high-speed service connecting Seoul and Busan in ~2.5h.', bookingUrl: 'https://www.letskorail.com/' },
            { code: 'KTX 119', operatorVi: 'Korail · KTX First', operatorEn: 'Korail · KTX First Class', trainType: 'high-speed', depTime: '15:10', returnDepTime: '16:20', durationFactor: 0.28, basePricePerKmVnd: 3750, seatClass: 'business_hsr', maxSpeedKmh: 305, amenitiesVi: ['Khoang First Class', 'Nước suối & snack', 'Ghế rộng'], amenitiesEn: ['First Class', 'Water & snack', 'Wide seats'], noteVi: 'Hạng nhất KTX với không gian rộng và yên tĩnh.', noteEn: 'KTX First Class with spacious 2+1 seating.', bookingUrl: 'https://www.letskorail.com/' },
            { code: 'ITX-Saemaeul', operatorVi: 'Korail · ITX', operatorEn: 'Korail · ITX', trainType: 'regular', depTime: '18:45', returnDepTime: '19:15', durationFactor: 0.56, basePricePerKmVnd: 1800, seatClass: 'soft_seat', maxSpeedKmh: 150, amenitiesVi: ['Ghế ngồi mềm rộng', 'Giá tiết kiệm'], amenitiesEn: ['Spacious soft seats', 'Value fare'], noteVi: 'Tàu liên tỉnh ITX tiết kiệm chi phí.', noteEn: 'Comfortable inter-city ITX train at budget-friendly fare.', bookingUrl: 'https://www.letskorail.com/' }
        ];
    }
    return VN_CORRIDOR_SPECS;
}

function addMinutesToHhMm(hhmm: string, durationMins: number): string {
    const [h, m] = hhmm.split(':').map(Number);
    const total = (h * 60 + m + durationMins) % (24 * 60);
    return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

function formatDurationHoursMins(totalMins: number, lang: LangCode): string {
    const h = Math.floor(totalMins / 60);
    const m = totalMins % 60;
    if (lang === 'en') return m > 0 ? `${h}h ${m}m` : `${h}h`;
    return m > 0 ? `${h}g ${m}p` : `${h}g`;
}

export function searchTrains(criteria: TransportSearchCriteria): TransportSearchResult<FlightOption> {
    const lang = criteria.lang || 'vi';
    const isEn = lang === 'en';
    const conn = checkRailRouteConnectivity(criteria.origin, criteria.destination, lang);
    if (!conn.hasDirectRail || !conn.corridor || !conn.originStation || !conn.destStation) {
        return { outbound: [], returnLeg: [] };
    }
    const guests = Math.max(1, (criteria.adults || 2) + (criteria.children || 0));
    const specs = getCorridorSpecs(conn.corridor).filter(spec => conn.hasHighSpeed || spec.trainType === 'regular');
    const distKm = Math.max(110, conn.distanceKm);

    const mapLeg = (leg: TransportLeg): FlightOption[] => specs.map((s, idx) => {
        const isRet = leg === 'return';
        const depSt = isRet ? conn.destStation! : conn.originStation!;
        const arrSt = isRet ? conn.originStation! : conn.destStation!;
        const depName = isEn ? depSt.stationEn : depSt.stationVi;
        const arrName = isEn ? arrSt.stationEn : arrSt.stationVi;
        const depTime = isRet ? s.returnDepTime : s.depTime;
        const baseRegularMins = Math.max(135, Math.round((distKm / 56) * 60));
        const durMins = Math.max(65, Math.round((baseRegularMins * s.durationFactor) / 5) * 5);
        const arrTime = addMinutesToHhMm(depTime, durMins);
        const unitFare = Math.max(140000, Math.round((distKm * s.basePricePerKmVnd) / 10000) * 10000);
        const totalFare = unitFare * guests;
        const code = isRet && /^SE(\d+)$/.test(s.code)
            ? `SE${Number(s.code.slice(2)) + 1}`
            : s.code;
        return {
            id: `tr-${isRet ? 'ret' : 'out'}-${idx + 1}`,
            mode: 'train',
            leg,
            airline: isEn ? s.operatorEn : s.operatorVi,
            airlineCode: code,
            flightNumber: code,
            trainType: s.trainType,
            trainCode: code,
            departureStation: depName,
            arrivalStation: arrName,
            departureStationLat: depSt.lat,
            departureStationLng: depSt.lng,
            stationLat: arrSt.lat,
            stationLng: arrSt.lng,
            originAirport: depName,
            destinationAirport: arrName,
            route: `${depName} → ${arrName}`,
            departureTime: depTime,
            arrivalTime: arrTime,
            duration: formatDurationHoursMins(durMins, lang),
            stops: isEn ? 'Direct rail' : 'Chạy thẳng',
            cabin: s.seatClass,
            seatClass: s.seatClass,
            maxSpeedKmh: s.maxSpeedKmh,
            amenities: isEn ? s.amenitiesEn : s.amenitiesVi,
            estimatedPriceVnd: totalFare,
            badge: s.trainType === 'high-speed'
                ? (isEn ? 'High-Speed' : 'Cao tốc')
                : (idx === 0 ? (isEn ? 'Popular' : 'Phổ biến') : ''),
            reason: isEn ? s.noteEn : s.noteVi,
            bookingUrl: s.bookingUrl,
            lat: arrSt.lat,
            lng: arrSt.lng,
            selected: false
        };
    });

    return { outbound: mapLeg('outbound'), returnLeg: mapLeg('return') };
}

function getTrainFiltersConfig(items: FlightOption[]): TransportFilterConfig {
    const hsrCount = items.filter(tr => tr.trainType === 'high-speed').length;
    const regCount = items.length - hsrCount;
    return {
        sortOptions: [
            { key: 'best', labelKey: 'flight.sortBest', hintKey: 'flight.sortBestHint' },
            { key: 'cheapest', labelKey: 'flight.sortCheapest' }
        ],
        fields: [
            {
                key: 'trainType',
                labelKey: 'train.typeAria',
                kind: 'chips',
                options: [
                    { value: 'all', label: t('train.filterAll'), count: items.length },
                    { value: 'high-speed', label: t('train.filterHighSpeed'), count: hsrCount },
                    { value: 'regular', label: t('train.filterRegular'), count: regCount }
                ]
            }
        ]
    };
}

function formatTrainSummary(selection: TransportSelection<FlightOption>, lang: LangCode): string {
    const parts: string[] = [];
    if (selection.outbound) parts.push(`${selection.outbound.trainCode || selection.outbound.airline} (${selection.outbound.departureTime})`);
    if (selection.returnLeg) parts.push(`${selection.returnLeg.trainCode || selection.returnLeg.airline} (${selection.returnLeg.departureTime})`);
    if (parts.length === 0) return lang === 'en' ? 'No train selected' : 'Chưa chọn tàu hỏa';
    return `🚆 ${parts.join(' · ')}`;
}

export const trainTransportStrategy: TransportStrategy<FlightOption> = {
    id: 'train',
    icon: '🚆',
    labelKey: 'transport.train',
    available: true,
    getFiltersConfig: getTrainFiltersConfig,
    search: searchTrains,
    renderCard: renderTrainCard,
    formatSummary: formatTrainSummary
};
