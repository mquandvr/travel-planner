export type FallbackImageKind = 'hotel' | 'food' | 'play' | 'flight' | 'place';

const toSvgDataUri = (inner: string): string =>
    `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 100" fill="none"><rect width="160" height="100" rx="8" fill="#e2e8f0"/>${inner}</svg>`)}`;

export const PLACE_FALLBACK_DATA_URI = toSvgDataUri(
    '<path d="M80 26c-9.94 0-18 8.06-18 18 0 13.5 18 30 18 30s18-16.5 18-30c0-9.94-8.06-18-18-18zm0 24.5a6.5 6.5 0 1 1 0-13 6.5 6.5 0 0 1 0 13z" fill="#64748b"/>'
);
export const HOTEL_FALLBACK_DATA_URI = toSvgDataUri(
    '<path d="M52 58a7 7 0 1 0 0-14 7 7 0 0 0 0 14zm56-16H68v20H40V32h-6v42h6v-8h72v8h6V48a10 10 0 0 0-10-10z" fill="#64748b"/>'
);
export const FOOD_FALLBACK_DATA_URI = toSvgDataUri(
    '<path d="M58 26v24c0 5.5 4 10 9.2 10.8V74h5.6V60.8C78 60 82 55.5 82 50V26h-4.5v20h-4V26H69v20h-4V26h-7zm38 0c-6 0-11 7.2-11 16 0 7.1 3.3 13 8 15v17h6V26h-3z" fill="#64748b"/>'
);
export const PLAY_FALLBACK_DATA_URI = toSvgDataUri(
    '<path d="M80 26l6.8 14.8 16.2 1.8-12 11 3.4 16L80 61.6 65.6 69.6l3.4-16-12-11 16.2-1.8L80 26z" fill="#64748b"/>'
);
export const FLIGHT_FALLBACK_DATA_URI = toSvgDataUri(
    '<path d="M108 54v-5.5L88 37V26.5c0-2.5-2-4.5-4.5-4.5S79 24 79 26.5V37L59 48.5V54l20-6v11l-5 3.5V67l9.5-2.8L93 67v-4.5L88 59V48l20 6z" fill="#64748b"/>'
);

const FALLBACK_URIS: Record<FallbackImageKind, string> = {
    hotel: HOTEL_FALLBACK_DATA_URI,
    food: FOOD_FALLBACK_DATA_URI,
    play: PLAY_FALLBACK_DATA_URI,
    flight: FLIGHT_FALLBACK_DATA_URI,
    place: PLACE_FALLBACK_DATA_URI
};

const ALL_FALLBACK_SET = new Set<string>(Object.values(FALLBACK_URIS));

export const MEDIA_CONTAINER_SELECTOR = '.tp-map-popup-cover, .tp-hotel-media, .tp-popup-thumb, .tp-gallery-stage, .tp-gallery-thumb, .tp-trip-cover, .tp-history-cover, .tp-image-frame';
export const DETAIL_SLOT_SELECTOR = '.tp-map-popup-cover, .tp-gallery-stage, .tp-hotel-gallery, #tp-hotel-gallery-dialog';
const MAP_TILE_SKIP_SELECTOR = '.leaflet-tile-pane, .leaflet-map-pane, .maplibregl-canvas-container';
const NON_LCP_LIST_SELECTOR = '.tp-map-popup-cover, .tp-popup-thumb, .tp-gallery-stage, .tp-place-list, #tp-place-list, .tp-vtl-list';

export function getFallbackImageDataUri(kind: FallbackImageKind = 'place'): string {
    return FALLBACK_URIS[kind] || PLACE_FALLBACK_DATA_URI;
}

export function isFallbackDataUri(rawSrc: string): boolean {
    if (!rawSrc) return false;
    return ALL_FALLBACK_SET.has(rawSrc) || rawSrc.startsWith('data:image/svg+xml;charset=utf-8,');
}

export function resolveFallbackKind(imageElement: HTMLImageElement): FallbackImageKind {
    const rawCat = String(imageElement.dataset?.placeCat || imageElement.dataset?.category || '').toLowerCase();
    if (rawCat === 'hotel' || rawCat === 'stay') return 'hotel';
    if (rawCat === 'food' || rawCat === 'dining' || rawCat === 'restaurant' || rawCat === 'cafe') return 'food';
    if (rawCat === 'play' || rawCat === 'attraction' || rawCat === 'activity') return 'play';
    if (rawCat === 'flight' || rawCat === 'transport') return 'flight';

    if (imageElement.closest?.('.tp-hotel-card, .tp-hmap-popup, .tp-hotel-media, #tp-hotel-gallery-dialog')) return 'hotel';
    if (imageElement.closest?.('.tp-flight-card, .tp-flight-row, .tp-flights-list')) return 'flight';
    if (imageElement.closest?.('[data-place-cat="food"], .tp-food-list')) return 'food';
    if (imageElement.closest?.('[data-place-cat="play"], .tp-play-list')) return 'play';

    const hint = `${imageElement.className || ''} ${imageElement.alt || ''}`.toLowerCase();
    if (/flight|chuyến bay|airport|sân bay|airline|máy bay/.test(hint)) return 'flight';
    if (/hotel|khách sạn|resort|homestay|stay/.test(hint)) return 'hotel';
    if (/food|quán|món|nhà hàng|cà phê|cafe|bún|phở|bánh|restaurant|dining|noodle/.test(hint)) return 'food';
    if (/play|vui chơi|tham quan|bảo tàng|công viên|museum|park|temple|bridge|beach/.test(hint)) return 'play';
    return 'place';
}

export function shouldSkipProgressiveImage(imageElement: HTMLImageElement): boolean {
    if (
        imageElement.classList.contains('tp-map-tile')
        || imageElement.classList.contains('leaflet-tile')
        || imageElement.classList.contains('maplibregl-canvas')
        || imageElement.dataset?.noProgressiveImg === '1'
    ) {
        return true;
    }
    if (imageElement.closest?.(MAP_TILE_SKIP_SELECTOR)) return true;
    const attrW = Number(imageElement.getAttribute('width') || 0);
    const attrH = Number(imageElement.getAttribute('height') || 0);
    return (attrW > 0 && attrW < 32) || (attrH > 0 && attrH < 32);
}

export function isAboveTheFoldLcpImage(imageElement: HTMLImageElement): boolean {
    if (imageElement.closest?.(NON_LCP_LIST_SELECTOR)) return false;
    const fetchPriority = (imageElement.getAttribute('fetchpriority') || '').toLowerCase();
    const loadingAttr = (imageElement.getAttribute('loading') || '').toLowerCase();
    if (fetchPriority === 'high' || loadingAttr === 'eager') return true;
    if (typeof window === 'undefined' || typeof imageElement.getBoundingClientRect !== 'function') return false;
    const rect = imageElement.getBoundingClientRect();
    const viewportH = window.innerHeight || 900;
    return rect.height > 0 && rect.top >= 0 && rect.top < viewportH;
}

const COVER_PALETTES = {
    shanghai: { from: '#0f4c5c', to: '#1e7874', accent: '#f5b971' },
    danang: { from: '#125c7a', to: '#2b9a9e', accent: '#f8d49a' },
    default: { from: '#1d4d4f', to: '#357376', accent: '#e7c18d' }
} as const;

export function getDestinationCoverDataUri(variant: 'shanghai' | 'danang' | 'default' = 'default'): string {
    const p = COVER_PALETTES[variant] || COVER_PALETTES.default;
    const svg = [
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 128" fill="none">',
        `<defs><linearGradient id="g" x1="0" y1="0" x2="320" y2="128" gradientUnits="userSpaceOnUse"><stop stop-color="${p.from}"/><stop offset="1" stop-color="${p.to}"/></linearGradient></defs>`,
        '<rect width="320" height="128" fill="url(#g)"/>',
        `<circle cx="264" cy="34" r="18" fill="${p.accent}" fill-opacity="0.28"/>`,
        '<path d="M0 104c40-26 84-26 124 0 42 20 82-18 124-28 28-6 52 2 72 16v36H0v-24Z" fill="#ffffff" fill-opacity="0.14"/>',
        '<path d="M0 112c56-18 112-6 168-20 52-12 104-4 152 16v20H0v-16Z" fill="#ffffff" fill-opacity="0.18"/>',
        '</svg>'
    ].join('');
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
