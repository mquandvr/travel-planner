/* Placeholder icon by Mikolaj Dobrucki (Ikonate) - MIT License - svgrepo.com/svg/347901/placeholder */

export type FallbackImageKind = 'hotel' | 'food' | 'play' | 'flight' | 'place';
export type MediaTopic = 'hotel' | 'food' | 'attraction' | 'transport';

/**
 * Base vector path from Ikonate Placeholder (MIT License - svgrepo.com/svg/347901/placeholder)
 * viewBox 0 0 24 24: framed square with diagonal cross lines.
 */
export const IKONATE_PLACEHOLDER_PATH = 'M3 3h18v18H3V3zm0 0l18 18m0-18L3 21';

export const PLACEHOLDER_SVG_SPRITE = `<svg xmlns="http://www.w3.org/2000/svg" style="display:none" aria-hidden="true"><defs><symbol id="tp-ikonate-placeholder" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M21 21L3 3M21 3L3 21"/></symbol></defs></svg>`;

const toIkonateTopicSvgDataUri = (from: string, to: string, stroke: string, accent: string, emblem: string): string =>
    `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180" fill="none">`
        + `<defs><linearGradient id="bg" x1="0" y1="0" x2="320" y2="180" gradientUnits="userSpaceOnUse">`
        + `<stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs>`
        + `<rect width="320" height="180" fill="url(#bg)"/>`
        + `<g transform="translate(116 46) scale(3.6667)" stroke="${stroke}" stroke-opacity="0.22" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">`
        + `<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M21 21L3 3M21 3L3 21"/></g>`
        + `<circle cx="160" cy="90" r="30" fill="${accent}" fill-opacity="0.16" stroke="${stroke}" stroke-opacity="0.45" stroke-width="1.8"/>`
        + `${emblem}</svg>`
    )}`;

export const HOTEL_FALLBACK_DATA_URI = toIkonateTopicSvgDataUri(
    '#dbeafe',
    '#ccfbf1',
    '#0f766e',
    '#0f766e',
    '<path d="M144 103V78a2 2 0 0 1 2-2h28a2 2 0 0 1 2 2v25M140 103h40M150 83h5v5h-5zm15 0h5v5h-5zm-15 9h5v5h-5zm15 0h5v5h-5zm-8 5h6v6h-6z" stroke="#0f766e" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="#ffffff" fill-opacity="0.78"/>'
);

export const FOOD_FALLBACK_DATA_URI = toIkonateTopicSvgDataUri(
    '#fef3c7',
    '#ffedd5',
    '#c2410c',
    '#ea580c',
    '<path d="M142 91h36c0 10-8 16-18 16s-18-6-18-16Z" fill="#ea580c" fill-opacity="0.24" stroke="#c2410c" stroke-width="2" stroke-linejoin="round"/>'
    + '<path d="M152 75c-2 3 2 5 0 9M160 73c-2 3 2 6 0 10M168 75c-2 3 2 5 0 9M168 89l12-8" stroke="#c2410c" stroke-width="2" stroke-linecap="round"/>'
);

export const PLAY_FALLBACK_DATA_URI = toIkonateTopicSvgDataUri(
    '#e0f2fe',
    '#d1fae5',
    '#0369a1',
    '#0284c7',
    '<path d="M160 72c-8 0-14 6-14 14 0 10 14 23 14 23s14-13 14-23c0-8-6-14-14-14Z" fill="#0284c7" fill-opacity="0.22" stroke="#0369a1" stroke-width="2" stroke-linejoin="round"/>'
    + '<circle cx="160" cy="86" r="4.5" fill="#0369a1"/>'
);

export const FLIGHT_FALLBACK_DATA_URI = toIkonateTopicSvgDataUri(
    '#e2e8f0',
    '#dbeafe',
    '#1d4ed8',
    '#2563eb',
    '<path d="M175 94v-4l-11-6v-9a3 3 0 1 0-6 0v9l-11 6v4l11-3v7l-4 3v3l7-2 7 2v-3l-4-3v-7l11 3Z" fill="#1d4ed8" fill-opacity="0.72"/>'
);

export const PLACE_FALLBACK_DATA_URI = toIkonateTopicSvgDataUri(
    '#e2e8f0',
    '#e0f2fe',
    '#475569',
    '#0284c7',
    '<path d="M160 73c-7.5 0-13.5 6-13.5 13.5 0 9.5 13.5 22 13.5 22s13.5-12.5 13.5-22C173.5 79 167.5 73 160 73Z" fill="#475569" fill-opacity="0.2" stroke="#475569" stroke-width="2"/>'
    + '<circle cx="160" cy="86.5" r="4" fill="#475569"/>'
);

const FALLBACK_URIS: Record<FallbackImageKind, string> = {
    hotel: HOTEL_FALLBACK_DATA_URI,
    food: FOOD_FALLBACK_DATA_URI,
    play: PLAY_FALLBACK_DATA_URI,
    flight: FLIGHT_FALLBACK_DATA_URI,
    place: PLACE_FALLBACK_DATA_URI
};

const TOPIC_URIS: Record<MediaTopic, string> = {
    hotel: HOTEL_FALLBACK_DATA_URI,
    food: FOOD_FALLBACK_DATA_URI,
    attraction: PLAY_FALLBACK_DATA_URI,
    transport: FLIGHT_FALLBACK_DATA_URI
};

const ALL_FALLBACK_SET = new Set<string>(Object.values(FALLBACK_URIS));

export const MEDIA_CONTAINER_SELECTOR = '.tp-map-popup-cover, .tp-mg-stage, .tp-mg-thumb, .tp-hotel-media, .tp-hotel-compact-media, .tp-drawer-bento-tile, .tp-popup-thumb, .tp-place-thumb-frame, .tp-vtl-thumb-frame, .tp-gallery-stage, .tp-gallery-thumb, .tp-trip-cover, .tp-history-cover, .tp-image-frame';
export const DETAIL_SLOT_SELECTOR = '.tp-map-popup-cover, .tp-mg-stage, trip-media-gallery, .tp-gallery-stage, .tp-hotel-gallery, .tp-drawer-bento-tile, #tp-hotel-gallery-dialog';
const MAP_TILE_SKIP_SELECTOR = '.leaflet-tile-pane, .leaflet-map-pane, .maplibregl-canvas-container';
const NON_LCP_LIST_SELECTOR = '.tp-map-popup-cover, .tp-mg-stage, .tp-popup-thumb, .tp-gallery-stage, .tp-place-list, #tp-place-list, .tp-vtl-list';

export function normalizeMediaTopic(raw?: string | null): MediaTopic {
    const val = String(raw || '').trim().toLowerCase();
    if (val === 'hotel' || val === 'stay' || val === 'resort' || val === 'homestay') return 'hotel';
    if (val === 'food' || val === 'dining' || val === 'restaurant' || val === 'cafe') return 'food';
    if (val === 'transport' || val === 'flight' || val === 'train' || val === 'airport' || val === 'station' || val === 'bus') return 'transport';
    return 'attraction';
}

export function getTopicPlaceholderDataUri(topic: MediaTopic = 'attraction'): string {
    return TOPIC_URIS[topic] || PLAY_FALLBACK_DATA_URI;
}

export function getFallbackImageDataUri(kind: FallbackImageKind = 'place'): string {
    return FALLBACK_URIS[kind] || PLACE_FALLBACK_DATA_URI;
}

export function isFallbackDataUri(rawSrc: string): boolean {
    if (!rawSrc) return false;
    return ALL_FALLBACK_SET.has(rawSrc) || rawSrc.startsWith('data:image/svg+xml;charset=utf-8,');
}

export function resolveFallbackKind(imageElement: HTMLImageElement): FallbackImageKind {
    const rawCat = String(imageElement.dataset?.topic || imageElement.dataset?.placeCat || imageElement.dataset?.category || '').toLowerCase();
    if (rawCat === 'hotel' || rawCat === 'stay') return 'hotel';
    if (rawCat === 'food' || rawCat === 'dining' || rawCat === 'restaurant' || rawCat === 'cafe') return 'food';
    if (rawCat === 'play' || rawCat === 'attraction' || rawCat === 'activity') return 'play';
    if (rawCat === 'flight' || rawCat === 'transport' || rawCat === 'train' || rawCat === 'airport' || rawCat === 'station') return 'flight';

    if (imageElement.closest?.('.tp-hotel-card, .tp-hmap-popup, .tp-hotel-media, #tp-hotel-gallery-dialog, trip-place-card[kind="hotel"], trip-media-gallery[topic="hotel"]')) return 'hotel';
    if (imageElement.closest?.('.tp-flight-card, .tp-flight-row, .tp-flights-list')) return 'flight';
    if (imageElement.closest?.('[data-place-cat="food"], .tp-food-list, trip-place-card[kind="food"], trip-media-gallery[topic="food"], [data-keep-alive-tab="food"]')) return 'food';
    if (imageElement.closest?.('[data-place-cat="play"], .tp-play-list, trip-place-card[kind="play"], trip-media-gallery[topic="attraction"], [data-keep-alive-tab="play"]')) return 'play';

    const hint = `${imageElement.className || ''} ${imageElement.alt || ''}`.toLowerCase();
    if (/flight|chuyến bay|airport|sân bay|airline|máy bay|train|ga tàu|station/.test(hint)) return 'flight';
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
    const fetchPriority = (imageElement.getAttribute('fetchpriority') || '').toLowerCase();
    const loadingAttr = (imageElement.getAttribute('loading') || '').toLowerCase();
    if (fetchPriority === 'high') return true;
    if (imageElement.closest?.(NON_LCP_LIST_SELECTOR)) return false;
    if (loadingAttr === 'eager') return true;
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
