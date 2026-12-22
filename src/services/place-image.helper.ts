import type { PlaceCategory, TripPlace } from '../core';
import { isOfflineOrDataSaverMode } from '../core';
import {
    clearPlaceImageCache,
    readPlaceImageCache,
    stableHash,
    writePlaceImageCache,
    type PlaceImageSource
} from './place-image-cache.helper';
import {
    fetchMapillaryStreetPhoto,
    fetchWikidataP18Image,
    fetchWikimediaCommonsByTitle,
    fetchWikipediaPageImage,
    geosearchWikimediaCommons,
    isAcceptableRealPhotoUrl,
    normalizeAscii,
    searchWikimediaCommons,
    type FetchLike
} from './place-image-providers.helper';

export type { PlaceImageSource };
export { clearPlaceImageCache, isAcceptableRealPhotoUrl, stableHash };

export const TARGET_GALLERY_PHOTOS = 4;

export interface PlaceImageQuery {
    name: string;
    destination?: string;
    category?: PlaceCategory | 'restaurant' | 'cafe' | 'street_food';
    lat?: number;
    lng?: number;
    highlight?: string;
    signatureItems?: string[];
    osmTags?: Record<string, string>;
}

export interface PlaceImageResolution {
    url: string;
    urls: string[];
    source: PlaceImageSource;
    isCached: boolean;
}

export interface PlaceImageResolveOptions {
    fetchFn?: FetchLike;
    signal?: AbortSignal;
    nowFn?: () => number;
    mapillaryToken?: string;
    targetCount?: number;
}

const FOOD_KEYWORD_RULES: ReadonlyArray<readonly [RegExp, string]> = [
    [/b[aá]nh\s*tr[aá]ng\s*cu[oố]n/i, 'Goi cuon Vietnamese spring rolls'],
    [/(^|[\s,./-])ph[oở]($|[\s,./-])/i, 'Pho Vietnamese noodle soup'],
    [/b[aá]nh\s*m[iì]|banh\s*mi/i, 'Banh mi Vietnamese sandwich'],
    [/c[aà]\s*ph[eê]|coffee|cafe|espresso|latte|matcha/i, 'Vietnamese coffee cafe'],
    [/b[uú]n\s*ch[aả]/i, 'Bun cha Hanoi dish'],
    [/b[uú]n\s*b[oò]/i, 'Bun bo Hue noodle soup'],
    [/b[uú]n\s*[đd][aậ]u/i, 'Bun dau mam tom Vietnamese'],
    [/m[iì]\s*qu[aả]ng/i, 'Mi Quang Vietnamese noodle'],
    [/cao\s*l[aầ]u/i, 'Cao lau Hoi An'],
    [/c[oơ]m\s*t[aấ]m/i, 'Com tam Vietnamese broken rice'],
    [/c[oơ]m\s*g[aà]/i, 'Vietnamese chicken rice com ga'],
    [/b[aá]nh\s*x[eè]o/i, 'Banh xeo Vietnamese pancake'],
    [/b[aá]nh\s*b[eè]o|b[aá]nh\s*n[aậ]m|b[aá]nh\s*l[oọ]c|b[aá]nh\s*c[aă]n/i, 'Banh beo Vietnamese dish'],
    [/g[oỏ]i\s*cu[oố]n|nem\s*r[aá]n|ch[aả]\s*gi[oò]|spring\s*roll/i, 'Vietnamese spring rolls'],
    [/l[aẩ]u|hotpot|shabu/i, 'Hot pot Asian food'],
    [/h[aả]i\s*s[aả]n|seafood|t[oô]m|cua|[oố]c|h[aà]u|c[aá]\s*n[uướ]/i, 'Vietnamese grilled seafood'],
    [/dim\s*sum|h[aá]\s*c[aả]o|x[ií]u\s*m[aạ]i|dumpling|xiaolongbao/i, 'Dim sum dumplings'],
    [/sushi|sashimi|omakase/i, 'Japanese sushi platter'],
    [/ramen|udon|soba/i, 'Japanese ramen bowl'],
    [/pizza|pasta|italian/i, 'Wood fired pizza'],
    [/bbq|n[uướ]ng|steak|grill|yakitori|b[oò]\s*n[eé]/i, 'Grilled barbecue meat'],
    [/tr[aà]\s*s[uữ]a|boba|bubble\s*tea|tr[aà]\s*tr[aá]i/i, 'Bubble milk tea'],
    [/ch[eè]|kem|gelato|dessert|b[aá]nh\s*ng[oọ]t|bakery|patisserie/i, 'Vietnamese sweet dessert'],
    [/b[aá]nh\s*cu[oố]n/i, 'Banh cuon Vietnamese'],
    [/h[uủ]\s*ti[eế]u/i, 'Hu tieu noodle soup'],
    [/b[uú]n\s*ri[eê]u/i, 'Bun rieu crab noodle'],
    [/chay|vegetarian|vegan/i, 'Vietnamese vegetarian food'],
    [/bar|pub|cocktail|beer|bia/i, 'Cocktail bar drinks'],
    [/burger|fried\s*chicken|fast_food/i, 'Gourmet burger meal'],
    [/c[oơ]m|rice|x[oô]i|ch[aá]o/i, 'Vietnamese rice dish'],
    [/b[uú]n|m[iì]|noodle/i, 'Vietnamese noodle soup']
];

const FOOD_RELEVANCE = ['food', 'dish', 'meal', 'pho', 'banh', 'bun', 'com', 'mi', 'lau', 'seafood', 'cafe', 'coffee', 'restaurant', 'noodle', 'soup', 'grill', 'bbq', 'dim', 'sum', 'sushi', 'ramen', 'pizza', 'tea', 'dessert', 'cuisine', 'spring', 'roll', 'pancake', 'hotpot', 'quang', 'cao', 'shrimp', 'crab', 'fish', 'chicken', 'pork', 'beef', 'rice', 'eat'];
const HOTEL_RELEVANCE = ['hotel', 'resort', 'villa', 'suite', 'room', 'lobby', 'pool', 'inn', 'hostel', 'lodge', 'motel', 'beach', 'tower', 'novotel', 'hilton', 'pullman', 'furama', 'marriott', 'sheraton', 'hyatt', 'intercontinental', 'metropole', 'rex', 'sala', 'wink'];
const PLAY_RELEVANCE = ['beach', 'bridge', 'pagoda', 'temple', 'museum', 'mountain', 'cave', 'park', 'market', 'tower', 'palace', 'cathedral', 'lake', 'bay', 'island', 'harbor', 'peninsula', 'hills', 'panorama', 'view', 'skyline', 'river', 'old', 'town', 'citadel', 'waterfall', 'garden', 'square', 'dragon', 'golden', 'marble', 'linh', 'ung', 'chua', 'cau', 'bien', 'nui', 'dong', 'thap', 'ba_na', 'bana', 'my_khe', 'son_tra'];
const AIRPORT_RELEVANCE = ['airport', 'terminal', 'runway', 'aviation', 'aircraft', 'san_bay', 'dad', 'sgn', 'han'];
const STOP_WORDS = new Set(['quan', 'nha', 'hang', 'khach', 'san', 'hotel', 'resort', 'danang', 'nang', 'hanoi', 'vietnam', 'viet', 'nam', 'pho', 'duong', 'cho', 'bai', 'bien', 'cau', 'chua', 'ban', 'dao', 'danh', 'thang', 'sun', 'world', 'the', 'and', 'for', 'with']);

export function extractFoodSearchKeyword(input: PlaceImageQuery): string {
    const bag = [input.name, input.highlight || '', ...(input.signatureItems || []), input.osmTags?.cuisine || '', input.osmTags?.amenity || ''].join(' ');
    for (const [re, query] of FOOD_KEYWORD_RULES) {
        if (re.test(bag)) return query;
    }
    return (input.category === 'cafe' || /\bcafe\b/i.test(input.osmTags?.amenity || ''))
        ? 'Vietnamese coffee cafe'
        : 'Vietnamese street food dish';
}

function cleanPrimaryName(raw: string): string {
    const base = String(raw || '')
        .replace(/\([^)]*\)/g, ' ')
        .split(/[&/·–—]/)[0]
        .replace(/^\s*(danh thắng|bán đảo|bãi biển|sun world|quán|nhà hàng)\s+/i, '')
        .replace(/\s+/g, ' ')
        .trim();
    return base.length >= 3 ? base : String(raw || '').trim();
}

function extractDistinctiveTokens(text: string): string[] {
    return normalizeAscii(text)
        .split(/[^a-z0-9]+/)
        .filter(w => w.length >= 3 && !STOP_WORDS.has(w));
}

function buildRelevanceTokens(input: PlaceImageQuery, isFood: boolean): string[] {
    const nameTokens = extractDistinctiveTokens(cleanPrimaryName(input.name));
    if (isFood) {
        const dishTokens = extractDistinctiveTokens(extractFoodSearchKeyword(input));
        return [...new Set([...FOOD_RELEVANCE, ...dishTokens])];
    }
    if (input.category === 'hotel') return [...new Set([...nameTokens, ...HOTEL_RELEVANCE])];
    if (input.category === 'airport') return [...new Set([...nameTokens, ...AIRPORT_RELEVANCE])];
    return [...new Set([...nameTokens, ...PLAY_RELEVANCE])];
}

function resolveMapillaryToken(explicit?: string): string {
    if (explicit && explicit.trim()) return explicit.trim();
    if (typeof __TP_MAPILLARY_TOKEN__ !== 'undefined' && __TP_MAPILLARY_TOKEN__) return String(__TP_MAPILLARY_TOKEN__).trim();
    if (typeof localStorage !== 'undefined') {
        try { return String(localStorage.getItem('tp_mapillary_token') || '').trim(); } catch { return ''; }
    }
    return '';
}

const inFlightPlaceImages = new Map<string, Promise<PlaceImageResolution | null>>();

export async function resolvePlaceRealImage(input: PlaceImageQuery, opts: PlaceImageResolveOptions = {}): Promise<PlaceImageResolution | null> {
    const now = (opts.nowFn || (() => Date.now()))();
    const targetCount = Math.max(1, Math.min(8, opts.targetCount ?? TARGET_GALLERY_PHOTOS));
    const tags = input.osmTags || {};
    const coordKey = Number.isFinite(input.lat) && Number.isFinite(input.lng) ? `${Number(input.lat).toFixed(4)},${Number(input.lng).toFixed(4)}` : '';
    const cacheKey = [input.category || 'play', input.name.trim().toLowerCase(), (input.destination || '').trim().toLowerCase(), coordKey, tags.image || '', tags.wikimedia_commons || '', tags.wikipedia || '', tags.wikidata || ''].join('|');
    const cached = await readPlaceImageCache(cacheKey, now);
    if (cached) {
        const cachedUrls = (Array.isArray(cached.urls) && cached.urls.length > 0 ? cached.urls : [cached.url]).filter(u => isAcceptableRealPhotoUrl(u));
        if (cachedUrls.length > 0) return { url: cachedUrls[0], urls: cachedUrls, source: cached.source, isCached: true };
    }
    const shouldUseInFlight = !opts.fetchFn && !opts.signal;
    if (shouldUseInFlight) {
        const pending = inFlightPlaceImages.get(cacheKey);
        if (pending) return pending;
    }
    const work = runPlaceImageResolution({ input, opts, cacheKey, now, targetCount, tags });
    if (!shouldUseInFlight) return work;
    inFlightPlaceImages.set(cacheKey, work);
    try { return await work; } finally { inFlightPlaceImages.delete(cacheKey); }
}

interface PlaceImageResolutionContext {
    input: PlaceImageQuery;
    opts: PlaceImageResolveOptions;
    cacheKey: string;
    now: number;
    targetCount: number;
    tags: Record<string, string>;
}

async function runPlaceImageResolution({ input, opts, cacheKey, now, targetCount, tags }: PlaceImageResolutionContext): Promise<PlaceImageResolution | null> {

    const collected: string[] = [];
    const seen = new Set<string>();
    let primarySource: PlaceImageSource | null = null;
    const addUrls = (list: string[], src: PlaceImageSource) => {
        for (const u of list) {
            if (!isAcceptableRealPhotoUrl(u) || seen.has(u)) continue;
            seen.add(u);
            collected.push(u);
            if (!primarySource) primarySource = src;
            if (collected.length >= targetCount) break;
        }
    };
    const needMore = () => collected.length < targetCount;

    const rawDirectImg = String(tags.image || '').trim();
    if (isAcceptableRealPhotoUrl(rawDirectImg)) addUrls([rawDirectImg], 'osm-tag');

    if (isOfflineOrDataSaverMode()) {
        if (collected.length > 0 && primarySource) {
            writePlaceImageCache(cacheKey, { ts: now, url: collected[0], urls: collected, source: primarySource });
            return { url: collected[0], urls: collected, source: primarySource, isCached: false };
        }
        return null;
    }

    const doFetch = opts.fetchFn || ((u: string, init?: RequestInit) => fetch(u, init));
    const isFood = input.category === 'food' || input.category === 'restaurant' || input.category === 'cafe' || input.category === 'street_food';
    const primaryName = cleanPrimaryName(input.name);
    const searchQuery = [primaryName, input.destination].filter(Boolean).join(' ').trim();
    const relevanceTokens = buildRelevanceTokens(input, isFood);
    const hasCoords = typeof input.lat === 'number' && typeof input.lng === 'number'
        && Number.isFinite(input.lat) && Number.isFinite(input.lng)
        && (Math.abs(input.lat) > 0.001 || Math.abs(input.lng) > 0.001);

    try {
        // Tier 1: Direct OSM tags
        if (needMore() && rawDirectImg && /^File:/i.test(rawDirectImg)) addUrls(await fetchWikimediaCommonsByTitle(rawDirectImg, doFetch, opts.signal), 'osm-tag');
        const commonsTag = String(tags.wikimedia_commons || '').trim();
        if (needMore() && commonsTag) {
            const urls = commonsTag.startsWith('Category:')
                ? await searchWikimediaCommons(`incategory:"${commonsTag.slice(9).trim()}"`, doFetch, opts.signal, targetCount)
                : await fetchWikimediaCommonsByTitle(commonsTag, doFetch, opts.signal);
            addUrls(urls, 'osm-tag');
        }
        const wikiTag = String(tags.wikipedia || '').trim();
        if (needMore() && wikiTag) {
            const sep = wikiTag.indexOf(':');
            const wikiLang = sep > 0 && wikiTag.slice(0, sep).toLowerCase() === 'vi' ? 'vi' : 'en';
            addUrls(await fetchWikipediaPageImage({ lang: wikiLang, titleOrQuery: sep > 0 ? wikiTag.slice(sep + 1).trim() : wikiTag, isExactTitle: true, doFetch, signal: opts.signal }), 'osm-tag');
        }
        const wikidataTag = String(tags.wikidata || '').trim();
        if (needMore() && wikidataTag) addUrls(await fetchWikidataP18Image(wikidataTag, doFetch, opts.signal), 'osm-tag');

        // Tier 2: Wikimedia Commons Geosearch (strictly filtered by category/name relevance)
        if (needMore() && hasCoords) {
            addUrls(await geosearchWikimediaCommons(input.lat!, input.lng!, doFetch, opts.signal, targetCount, relevanceTokens), 'wikimedia-geosearch');
        }

        // Tier 3: Food dish keyword FIRST for restaurants/cafes; Name + City for landmarks/hotels
        if (needMore() && isFood) {
            const dishQuery = extractFoodSearchKeyword(input);
            addUrls(await searchWikimediaCommons(dishQuery, doFetch, opts.signal, targetCount, FOOD_RELEVANCE), 'food-keyword');
        }
        if (needMore() && searchQuery) {
            addUrls(await searchWikimediaCommons(searchQuery, doFetch, opts.signal, targetCount, relevanceTokens), 'wikimedia-commons');
        }
        if (needMore() && searchQuery && !isFood) {
            addUrls(await fetchWikipediaPageImage({ lang: 'en', titleOrQuery: searchQuery, isExactTitle: false, doFetch, signal: opts.signal, maxCount: targetCount, relevanceTokens }), 'wikipedia-en');
        }
        if (needMore() && searchQuery && !isFood) {
            addUrls(await fetchWikipediaPageImage({ lang: 'vi', titleOrQuery: searchQuery, isExactTitle: false, doFetch, signal: opts.signal, maxCount: targetCount, relevanceTokens }), 'wikipedia-vi');
        }

        // Tier 4: Optional Mapillary street-level photos within 50m
        if (needMore() && hasCoords) {
            const token = resolveMapillaryToken(opts.mapillaryToken);
            if (token) addUrls(await fetchMapillaryStreetPhoto(input.lat!, input.lng!, token, doFetch, opts.signal, targetCount), 'mapillary');
        }

        // Category-safe top-up so every place gets 3-4+ relevant photos without off-topic results
        if (needMore()) {
            const topUpQuery = isFood
                ? 'Vietnamese cuisine food dish'
                : input.category === 'hotel'
                    ? `${input.destination || ''} luxury hotel pool lobby`.trim()
                    : input.category === 'airport'
                        ? `${input.destination || ''} international airport terminal`.trim()
                        : `${input.destination || ''} scenic landmark beach bridge`.trim();
            const topUpTokens = isFood ? FOOD_RELEVANCE : (input.category === 'hotel' ? HOTEL_RELEVANCE : (input.category === 'airport' ? AIRPORT_RELEVANCE : PLAY_RELEVANCE));
            addUrls(await searchWikimediaCommons(topUpQuery, doFetch, opts.signal, targetCount, topUpTokens), isFood ? 'food-keyword' : 'wikimedia-commons');
        }
    } catch {
        // Return whatever real photos were already collected.
    }

    if (collected.length > 0 && primarySource) {
        writePlaceImageCache(cacheKey, { ts: now, url: collected[0], urls: collected, source: primarySource });
        return { url: collected[0], urls: collected, source: primarySource, isCached: false };
    }
    return null;
}

export async function enrichPlacesWithRealImages(
    places: TripPlace[],
    destination: string,
    osmTagsByPlaceId: Record<string, Record<string, string>> = {},
    opts: PlaceImageResolveOptions = {},
    maxCount = 16
): Promise<TripPlace[]> {
    const out = places.map(p => ({ ...p }));
    const targets = out.filter(p => !Array.isArray(p.images) || p.images.filter(u => /^https?:\/\//i.test(String(u || ''))).length < 3).slice(0, Math.max(0, maxCount));
    if (targets.length === 0) return out;
    const queue = [...targets];
    const worker = async () => {
        while (queue.length > 0 && !opts.signal?.aborted) {
            const place = queue.shift();
            if (!place) break;
            const resolved = await resolvePlaceRealImage({
                name: place.name, destination, category: place.category, lat: place.lat, lng: place.lng,
                highlight: place.highlight, signatureItems: place.signatureItems, osmTags: osmTagsByPlaceId[place.id]
            }, opts);
            if (resolved?.urls.length) {
                const merged = [...new Set([...(place.images || []).filter(u => /^https?:\/\//i.test(u)), ...resolved.urls])];
                place.imageUrl = merged[0];
                place.images = merged;
            }
        }
    };
    await Promise.all(Array.from({ length: Math.min(4, targets.length) }, () => worker()));
    return out;
}
