import { stripDiacritics } from '../../../core';
import type { ItineraryBlock } from '../../../core';

export const CITY_EN_MAP: Record<string, string> = {
    'tp. ho chi minh': 'Ho Chi Minh City', 'tp ho chi minh': 'Ho Chi Minh City',
    'ho chi minh': 'Ho Chi Minh City', 'sai gon': 'Ho Chi Minh City',
    'ha noi': 'Hanoi', 'da nang': 'Da Nang', 'phu quoc': 'Phu Quoc', 'nha trang': 'Nha Trang',
    'da lat': 'Da Lat', 'hoi an': 'Hoi An', 'hue': 'Hue', 'ha long': 'Ha Long',
    'thuong hai': 'Shanghai', 'bac kinh': 'Beijing', 'quang chau': 'Guangzhou',
    'tham quyen': 'Shenzhen', 'thanh do': 'Chengdu', 'trung khanh': 'Chongqing',
    'hang chau': 'Hangzhou', 'to chau': 'Suzhou', 'tay an': "Xi'an", 'dai bac': 'Taipei',
    'hong kong': 'Hong Kong', 'seoul': 'Seoul', 'tokyo': 'Tokyo', 'osaka': 'Osaka',
    'kyoto': 'Kyoto', 'bangkok': 'Bangkok', 'singapore': 'Singapore', 'kuala lumpur': 'Kuala Lumpur'
};

const VI_DIACRITIC_RE = /[àáảãạăắằẳẵặâấầẩẫậèéẻẽẹêếềểễệìíỉĩịòóỏõọôốồổỗộơớờởỡợùúủũụưứừửữựỳýỷỹỵđ]/i;

const VI_CITY_PATTERNS: Array<[RegExp, string]> = [
    [/TP\.?\s*Hồ\s*Chí\s*Minh/gi, 'Ho Chi Minh City'],
    [/Hồ\s*Chí\s*Minh/gi, 'Ho Chi Minh City'],
    [/Sài\s*Gòn/gi, 'Ho Chi Minh City'],
    [/Hà\s*Nội/gi, 'Hanoi'],
    [/Đà\s*Nẵng/gi, 'Da Nang'],
    [/Phú\s*Quốc/gi, 'Phu Quoc'],
    [/Đà\s*Lạt/gi, 'Da Lat'],
    [/Hội\s*An/gi, 'Hoi An'],
    [/Hạ\s*Long/gi, 'Ha Long'],
    [/Thượng\s*Hải/gi, 'Shanghai'],
    [/Bắc\s*Kinh/gi, 'Beijing'],
    [/Quảng\s*Châu/gi, 'Guangzhou'],
    [/Thâm\s*Quyến/gi, 'Shenzhen'],
    [/Thành\s*Đô/gi, 'Chengdu'],
    [/Trùng\s*Khánh/gi, 'Chongqing'],
    [/Hàng\s*Châu/gi, 'Hangzhou'],
    [/Tô\s*Châu/gi, 'Suzhou'],
    [/Tây\s*An/gi, "Xi'an"],
    [/Đài\s*Bắc/gi, 'Taipei']
];

const VI_PHRASE_PATTERNS: Array<[RegExp, string]> = [
    [/Phổ\s*thông\s*đặc\s*biệt/gi, 'Premium Economy'],
    [/Phổ\s*thông/gi, 'Economy'],
    [/Thương\s*gia/gi, 'Business'],
    [/Hạng\s*nhất/gi, 'First Class'],
    [/Bay\s*thẳng/gi, 'Non-stop'],
    [/(\d+)\s*điểm\s*dừng/gi, '$1 stop(s)'],
    [/Quá\s*cảnh/gi, 'Layover'],
    [/Khứ\s*hồi/gi, 'Round-trip'],
    [/Một\s*chiều/gi, 'One-way'],
    [/Phòng\s+/gi, ''],
    [/giường\s*đôi\s*lớn/gi, 'King Bed'],
    [/giường\s*đôi/gi, 'Double Bed'],
    [/giường\s*đơn/gi, 'Twin Bed'],
    [/hướng\s*biển/gi, 'Sea View'],
    [/hướng\s*thành\s*phố/gi, 'City View'],
    [/gồm\s*ăn\s*sáng/gi, 'Breakfast Included'],
    [/tiêu\s*chuẩn/gi, 'Standard'],
    [/Sân\s*bay\s*quốc\s*tế/gi, 'International Airport'],
    [/Sân\s*bay/gi, 'Airport'],
    [/Khách\s*sạn/gi, 'Hotel'],
    [/Quảng\s*trường/gi, 'Square'],
    [/Chợ\s*đêm/gi, 'Night Market'],
    [/Bảo\s*tàng/gi, 'Museum'],
    [/Công\s*viên/gi, 'Park'],
    [/Phố\s*cổ/gi, 'Old Town'],
    [/Trung\s*tâm/gi, 'Central'],
    [/Gần\s+/gi, 'Near '],
    [/Quận\s+/gi, 'District '],
    [/Phường\s+/gi, 'Ward '],
    [/Đường\s+/gi, 'St. ']
];

export function hasVietnameseText(input: string): boolean {
    const s = String(input || '');
    return VI_DIACRITIC_RE.test(s);
}

export function replaceVietnameseCities(input: string): string {
    let out = String(input || '');
    for (const [re, en] of VI_CITY_PATTERNS) {
        out = out.replace(re, en);
    }
    return out;
}

export function translateCommonTermsToEn(input: string): string {
    let out = replaceVietnameseCities(input);
    for (const [re, en] of VI_PHRASE_PATTERNS) {
        out = out.replace(re, en);
    }
    return out.replace(/\s+/g, ' ').trim();
}

export function formatStarsEn(stars: string): string {
    const raw = String(stars || '').trim();
    if (!raw) return '';
    const m = /^(\d+(?:\.\d+)?)\s*(?:★|sao|stars?)?$/i.exec(raw);
    return m ? `${m[1]}-Star` : translateCommonTermsToEn(raw);
}

export function formatFlightCabinStopsEn(cabin: string, stops: string): string {
    const c = translateCommonTermsToEn(cabin || '');
    const st = translateCommonTermsToEn(stops || '');
    return [c, st].filter(Boolean).join(' · ') || 'Economy';
}

export function formatHotelRoomNotesEn(roomType?: string, stars?: string, checkInTime?: string): string {
    const room = translateCommonTermsToEn(roomType || '');
    const starLabel = formatStarsEn(stars || '');
    const checkIn = checkInTime ? `Check-in ${checkInTime}` : '';
    const parts = [room, starLabel, checkIn].filter(Boolean);
    return parts.join(' · ') || 'Standard Room';
}

export function formatAddressEn(rawAddr: string): string {
    const translated = translateCommonTermsToEn(rawAddr);
    if (!hasVietnameseText(translated)) return translated;
    // Preserve CJK / non-Latin scripts while removing Vietnamese diacritics for consular readability
    return translated
        .split(/(\s+)/)
        .map(tok => (hasVietnameseText(tok) ? stripDiacritics(tok).replace(/^[a-z]/, ch => ch.toUpperCase()) : tok))
        .join('')
        .replace(/\s+/g, ' ')
        .trim();
}

export function formatBlockActivityEn(blk: ItineraryBlock, isFirstDay: boolean, isLastDay: boolean): string {
    const rawPlace = translateCommonTermsToEn(blk.place || '');
    const place = hasVietnameseText(rawPlace) ? formatAddressEn(rawPlace) : rawPlace;

    const rawDetail = String(blk.dishOrActivity || blk.detail || '').trim();
    let detail = '';
    if (rawDetail && rawDetail.toLowerCase() !== (blk.place || '').trim().toLowerCase()) {
        const translatedDetail = translateCommonTermsToEn(rawDetail);
        if (!hasVietnameseText(translatedDetail)) {
            detail = translatedDetail;
        } else if (blk.category === 'hotel') {
            detail = isFirstDay
                ? 'Hotel check-in & rest'
                : isLastDay
                    ? 'Hotel check-out & departure'
                    : 'Hotel stay & daily departure base';
        } else if (blk.category === 'airport') {
            detail = isFirstDay ? 'Airport arrival & immigration' : isLastDay ? 'Airport check-in & return flight' : 'Airport transfer';
        } else if (blk.category === 'food') {
            detail = 'Local dining & culinary stop';
        } else if (blk.category === 'play') {
            detail = 'Sightseeing & cultural visit';
        }
    }

    const addr = blk.address ? formatAddressEn(blk.address) : '';
    const parts = [`${blk.time || ''} · ${place}`.trim()];
    if (detail) parts.push(`— ${detail}`);
    if (addr) parts.push(`(${addr})`);
    return parts.join(' ').replace(/\s+/g, ' ').trim();
}
