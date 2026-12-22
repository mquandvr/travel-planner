export interface MapLinksInput {
    name: string;
    address?: string;
    lat?: number;
    lng?: number;
    destination?: string;
}

export interface MapLinks {
    primary: 'amap' | 'google';
    googleMapsUrl: string;
    amapUrl: string;
    appleMapsUrl: string;
    geoUri: string;
}

const CHINA_RE = /\b(trung quoc|china|thuong hai|shanghai|bac kinh|beijing|quang chau|guangzhou|tham quyen|shenzhen|thanh do|chengdu|trung khanh|chongqing|hang chau|hangzhou|tay an|xi'?an|to chau|suzhou|nam kinh|nanjing|vu han|wuhan|ha mon|xiamen|con minh|kunming|que lam|guilin|le giang|lijiang|truong gia gioi|zhangjiajie|thien tan|tianjin|thanh dao|qingdao|hai nam|hainan|tam a|sanya)\b/i;

const hasCoords = (lat?: number, lng?: number): boolean =>
    typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0);

const norm = (s: string): string =>
    s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');

export function isChinaDestination(destination?: string, address?: string): boolean {
    const h = norm(`${destination || ''} ${address || ''}`);
    return Boolean(h.trim()) && CHINA_RE.test(h);
}

export function buildGoogleMapsUrl(name: string, address?: string, lat?: number, lng?: number): string {
    const n = String(name || '').trim();
    const a = String(address || '').trim();
    const q = n && a ? `${n}, ${a}` : hasCoords(lat, lng) ? `${lat},${lng}` : n || a || 'Travel';
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

export function buildAmapUrl(name: string, address?: string, lat?: number, lng?: number): string {
    const n = String(name || '').trim();
    const a = String(address || '').trim();
    if (hasCoords(lat, lng)) {
        return `https://uri.amap.com/marker?position=${lng},${lat}&name=${encodeURIComponent(n || a || 'Destination')}&callnative=1`;
    }
    return `https://ditu.amap.com/search?query=${encodeURIComponent([n, a].filter(Boolean).join(' ') || 'China')}`;
}

export function buildAppleMapsUrl(name: string, address?: string, lat?: number, lng?: number): string {
    const q = [String(name || '').trim(), String(address || '').trim()].filter(Boolean).join(', ') || 'Travel';
    return `https://maps.apple.com/?q=${encodeURIComponent(q)}${hasCoords(lat, lng) ? `&ll=${lat},${lng}` : ''}`;
}

export function buildGeoUri(name: string, lat?: number, lng?: number): string {
    const label = encodeURIComponent(String(name || 'Destination').trim());
    if (hasCoords(lat, lng)) {
        return `geo:${lat},${lng}?q=${lat},${lng}(${label})`;
    }
    return `geo:0,0?q=${label}`;
}

export function buildMapLinks(i: MapLinksInput): MapLinks {
    return {
        primary: isChinaDestination(i.destination, i.address) ? 'amap' : 'google',
        googleMapsUrl: buildGoogleMapsUrl(i.name, i.address, i.lat, i.lng),
        amapUrl: buildAmapUrl(i.name, i.address, i.lat, i.lng),
        appleMapsUrl: buildAppleMapsUrl(i.name, i.address, i.lat, i.lng),
        geoUri: buildGeoUri(i.name || i.address || i.destination || 'Destination', i.lat, i.lng)
    };
}

export const buildMultiMapLinks = buildMapLinks;
