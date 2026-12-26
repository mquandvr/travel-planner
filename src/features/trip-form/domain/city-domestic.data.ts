import type { CityEntry } from './city-catalog';

/**
 * Compact domestic tuple:
 * [iataOrNearestHub, vi, en, airportVi, airportEn, lat, lng, aliasesPipe, hasAirportFlag]
 */
type DomesticCityTuple = readonly [
    string,
    string,
    string,
    string,
    string,
    number,
    number,
    string,
    0 | 1
];

const DOMESTIC_CITY_TUPLES: readonly DomesticCityTuple[] = [
    // 22 operational civil airports in Vietnam
    ['SGN', 'TP. Hồ Chí Minh', 'Ho Chi Minh City', 'Sân bay Tân Sơn Nhất', 'Tan Son Nhat Airport', 10.7769, 106.7009, 'sai gon|hcm|tphcm|saigon|tan son nhat', 1],
    ['HAN', 'Hà Nội', 'Hanoi', 'Sân bay Nội Bài', 'Noi Bai Airport', 21.0285, 105.8542, 'ha noi|hanoi|noi bai', 1],
    ['DAD', 'Đà Nẵng', 'Da Nang', 'Sân bay Đà Nẵng', 'Da Nang Airport', 16.0544, 108.2222, 'da nang|danang', 1],
    ['PQC', 'Phú Quốc', 'Phu Quoc', 'Sân bay Phú Quốc', 'Phu Quoc Airport', 10.227, 103.9672, 'phu quoc|dao ngoc', 1],
    ['CXR', 'Nha Trang', 'Nha Trang', 'Sân bay Cam Ranh', 'Cam Ranh Airport', 12.2388, 109.1967, 'nha trang|cam ranh|khanh hoa', 1],
    ['DLI', 'Đà Lạt', 'Da Lat', 'Sân bay Liên Khương', 'Lien Khuong Airport', 11.9404, 108.4583, 'da lat|dalat|lien khuong|lam dong', 1],
    ['HPH', 'Hải Phòng', 'Hai Phong', 'Sân bay Cát Bi', 'Cat Bi Airport', 20.8449, 106.6881, 'hai phong|cat bi', 1],
    ['VCA', 'Cần Thơ', 'Can Tho', 'Sân bay Cần Thơ', 'Can Tho Airport', 10.0452, 105.7469, 'can tho|tra noc|mien tay', 1],
    ['HUI', 'Huế', 'Hue', 'Sân bay Phú Bài', 'Phu Bai Airport', 16.4637, 107.5909, 'hue|phu bai|thua thien hue', 1],
    ['VII', 'Vinh', 'Vinh', 'Sân bay Vinh', 'Vinh Airport', 18.6796, 105.6813, 'vinh|nghe an', 1],
    ['VDO', 'Vân Đồn (Hạ Long)', 'Van Don (Ha Long)', 'Sân bay Vân Đồn', 'Van Don Airport', 21.1178, 107.4142, 'van don|ha long|halong|quang ninh|vinh ha long', 1],
    ['VCS', 'Côn Đảo', 'Con Dao', 'Sân bay Côn Đảo', 'Con Dao Airport', 8.7318, 106.629, 'con dao|condao|co ong', 1],
    ['BMV', 'Buôn Ma Thuột', 'Buon Ma Thuot', 'Sân bay Buôn Ma Thuột', 'Buon Ma Thuot Airport', 12.6683, 108.1203, 'buon ma thuot|bmt|dak lak|tay nguyen', 1],
    ['TBB', 'Tuy Hòa', 'Tuy Hoa', 'Sân bay Tuy Hòa', 'Tuy Hoa Airport', 13.0496, 109.3337, 'tuy hoa|phu yen|dong tac', 1],
    ['UIH', 'Quy Nhơn', 'Quy Nhon', 'Sân bay Phù Cát', 'Phu Cat Airport', 13.782, 109.2197, 'quy nhon|phu cat|binh dinh', 1],
    ['PXU', 'Pleiku', 'Pleiku', 'Sân bay Pleiku', 'Pleiku Airport', 14.0045, 108.0172, 'pleiku|gia lai', 1],
    ['VCL', 'Chu Lai (Quảng Nam)', 'Chu Lai (Quang Nam)', 'Sân bay Chu Lai', 'Chu Lai Airport', 15.4061, 108.7056, 'chu lai|quang nam|tam ky|quang ngai', 1],
    ['VDH', 'Đồng Hới (Quảng Bình)', 'Dong Hoi (Quang Binh)', 'Sân bay Đồng Hới', 'Dong Hoi Airport', 17.515, 106.5906, 'dong hoi|quang binh|phong nha', 1],
    ['DIN', 'Điện Biên Phủ', 'Dien Bien Phu', 'Sân bay Điện Biên', 'Dien Bien Airport', 21.3975, 103.0078, 'dien bien|dien bien phu|tay bac', 1],
    ['CAH', 'Cà Mau', 'Ca Mau', 'Sân bay Cà Mau', 'Ca Mau Airport', 9.1756, 105.1794, 'ca mau|camau|dat mui', 1],
    ['VKG', 'Rạch Giá', 'Rach Gia', 'Sân bay Rạch Giá', 'Rach Gia Airport', 9.9597, 105.1338, 'rach gia|kien giang', 1],
    ['THD', 'Thanh Hóa', 'Thanh Hoa', 'Sân bay Thọ Xuân', 'Tho Xuan Airport', 19.9017, 105.4678, 'thanh hoa|tho xuan|sao vang|sam son', 1],

    // 7 popular rail / road destinations without a direct commercial airport
    ['HAN', 'Sa Pa', 'Sa Pa', '', '', 22.3364, 103.8438, 'sapa|sa pa|lao cai|fansipan', 0],
    ['HAN', 'Ninh Bình', 'Ninh Binh', '', '', 20.2506, 105.9745, 'ninh binh|trang an|tam coc|bai dinh', 0],
    ['SGN', 'Mũi Né (Phan Thiết)', 'Mui Ne (Phan Thiet)', '', '', 10.9332, 108.2872, 'mui ne|phan thiet|binh thuan', 0],
    ['SGN', 'Vũng Tàu', 'Vung Tau', '', '', 10.346, 107.0843, 'vung tau|vungtau|ba ria|ho tram', 0],
    ['DAD', 'Hội An', 'Hoi An', '', '', 15.8801, 108.338, 'hoi an|hoian|quang nam', 0],
    ['HAN', 'Hà Giang', 'Ha Giang', '', '', 22.8233, 104.9836, 'ha giang|hagiang|dong van|meo vac', 0],
    ['HAN', 'Mộc Châu', 'Moc Chau', '', '', 20.8489, 104.6401, 'moc chau|mocchau|son la', 0]
];

export function buildDomesticCityCatalog(): CityEntry[] {
    return DOMESTIC_CITY_TUPLES.map(row => {
        const hasAirport = row[8] === 1;
        return {
            iata: row[0],
            altIatas: [],
            vi: row[1],
            en: row[2],
            countryVi: 'Việt Nam',
            countryEn: 'Vietnam',
            airportVi: row[3],
            airportEn: row[4],
            group: 'domestic',
            region: 'domestic',
            lat: row[5],
            lng: row[6],
            aliases: row[7].split('|'),
            hasAirport,
            ...(hasAirport ? {} : { nearestAirportIata: row[0] })
        };
    });
}
