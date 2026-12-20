export const VN_TZ = 'Asia/Ho_Chi_Minh';

const CITY_TZ_ENTRIES: ReadonlyArray<[RegExp, string]> = [
    // Vietnam
    [/\b(tp\.?\s*hcm|ho chi minh|sai gon|saigon|hcm|ha noi|hanoi|da nang|danang|nha trang|phu quoc|da lat|dalat|hue|hoi an|quy nhon|can tho|hai phong|vung tau|sa pa|sapa|ha long|halong|phan thiet|mui ne|con dao|ninh binh|buon ma thuot|pleiku|vinh|thanh hoa|viet\s*nam|vietnam)\b/, 'Asia/Ho_Chi_Minh'],
    // China
    [/\b(thuong hai|shanghai|bac kinh|beijing|quang chau|guangzhou|tham quyen|shenzhen|hang chau|hangzhou|thanh do|chengdu|tay an|xian|xi'an|trung khanh|chongqing|to chau|suzhou|nam kinh|nanjing|vu han|wuhan|thanh dao|qingdao|ha mon|xiamen|con minh|kunming|trung quoc|china)\b/, 'Asia/Shanghai'],
    [/\b(hong kong|hongkong|macau|macao)\b/, 'Asia/Hong_Kong'],
    [/\b(taipei|dai bac|kaohsiung|cao hung|taichung|dai trung|tainan|taiwan|dai loan)\b/, 'Asia/Taipei'],
    // Japan
    [/\b(tokyo|osaka|kyoto|sapporo|fukuoka|nagoya|okinawa|yokohama|hiroshima|nara|kobe|sendai|japan|nhat ban)\b/, 'Asia/Tokyo'],
    // Korea
    [/\b(seoul|busan|jeju|incheon|daegu|gyeongju|korea|han quoc)\b/, 'Asia/Seoul'],
    // SE Asia
    [/\b(bangkok|chiang mai|phuket|pattaya|krabi|koh samui|ayutthaya|thailand|thai lan)\b/, 'Asia/Bangkok'],
    [/\b(singapore|sing)\b/, 'Asia/Singapore'],
    [/\b(kuala lumpur|penang|langkawi|malacca|melaka|johor|kota kinabalu|malaysia)\b/, 'Asia/Kuala_Lumpur'],
    [/\b(bali|ubud|seminyak|canggu|lombok|makassar)\b/, 'Asia/Makassar'],
    [/\b(jakarta|yogyakarta|bandung|surabaya|indonesia)\b/, 'Asia/Jakarta'],
    [/\b(manila|cebu|boracay|palawan|davao|philippines)\b/, 'Asia/Manila'],
    [/\b(phnom penh|siem reap|sihanoukville|cambodia|campuchia)\b/, 'Asia/Phnom_Penh'],
    [/\b(vientiane|luang prabang|laos|lao)\b/, 'Asia/Vientiane'],
    // South Asia & Middle East
    [/\b(dubai|abu dhabi|sharjah|uae)\b/, 'Asia/Dubai'],
    [/\b(doha|qatar)\b/, 'Asia/Qatar'],
    [/\b(mumbai|delhi|new delhi|bangalore|bengaluru|jaipur|kolkata|india|an do)\b/, 'Asia/Kolkata'],
    // Europe
    [/\b(london|manchester|edinburgh|uk|united kingdom|anh)\b/, 'Europe/London'],
    [/\b(paris|nice|lyon|marseille|france|phap)\b/, 'Europe/Paris'],
    [/\b(rome|roma|milan|milano|venice|florence|naples|italy|y)\b/, 'Europe/Rome'],
    [/\b(madrid|barcelona|seville|valencia|spain|tay ban nha)\b/, 'Europe/Madrid'],
    [/\b(berlin|munich|frankfurt|hamburg|germany|duc)\b/, 'Europe/Berlin'],
    [/\b(amsterdam|rotterdam|netherlands|ha lan)\b/, 'Europe/Amsterdam'],
    [/\b(zurich|geneva|bern|switzerland|thuy si)\b/, 'Europe/Zurich'],
    [/\b(prague|praha|czech)\b/, 'Europe/Prague'],
    [/\b(vienna|wien|salzburg|austria)\b/, 'Europe/Vienna'],
    [/\b(lisbon|porto|portugal)\b/, 'Europe/Lisbon'],
    [/\b(athens|santorini|mykonos|greece|hy lap)\b/, 'Europe/Athens'],
    // Oceania & Americas
    [/\b(sydney|melbourne|brisbane|gold coast|australia|uc)\b/, 'Australia/Sydney'],
    [/\b(auckland|queenstown|wellington|new zealand)\b/, 'Pacific/Auckland'],
    [/\b(new york|nyc|miami|boston|washington|orlando)\b/, 'America/New_York'],
    [/\b(los angeles|san francisco|las vegas|seattle|san diego)\b/, 'America/Los_Angeles'],
    [/\b(chicago|dallas|houston)\b/, 'America/Chicago'],
    [/\b(toronto|montreal|ottawa)\b/, 'America/Toronto'],
    [/\b(vancouver)\b/, 'America/Vancouver']
];

export function stripDiacritics(input: string): string {
    return String(input || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'D')
        .toLowerCase()
        .trim();
}

export function getDestinationTimeZone(cityName: string): string {
    const clean = stripDiacritics(cityName);
    if (!clean) return VN_TZ;
    for (const [pattern, tz] of CITY_TZ_ENTRIES) {
        if (pattern.test(clean)) return tz;
    }
    return VN_TZ;
}
