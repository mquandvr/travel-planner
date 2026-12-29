import {
    BAD_MEDIA_CONTENT_RE, BAD_MEDIA_EXT_RE, BAD_PHOTO_NAME_RE, CATEGORY_CONTEXT_TOKENS,
    CJK_OFF_CATEGORY_RE, DISH_MATCH_PROFILES, ENTITY_STOP_WORDS, INATURALIST_SPECIMEN_RE,
    LANDMARK_ALIASES, OFF_CATEGORY_GEOSEARCH_RE, type DishMatchProfile
} from './place-image-relevance.data';
import {
    extractCanonicalMediaFilenameKey, extractEnglishQueryName, extractNativeEntityTokens,
    extractNativeScriptName, hasValidCoords, hasVietnameseDiacritics, hasWrongCityContradiction,
    haversineDistanceMeters, isForeignDestination, MAX_GEO_FENCE_METERS,
    MAX_GEOSEARCH_STREET_METERS, MAX_WIKI_ARTICLE_GEO_METERS, NON_PLACE_WIKIDATA_DESC_RE,
    normalizeEnglishDestination, normalizeImageText, type PlaceImageEntityProfile
} from './place-image-query.helper';

export type { DishMatchProfile, PlaceImageEntityProfile };
export {
    extractCanonicalMediaFilenameKey, extractEnglishQueryName, extractNativeEntityTokens,
    extractNativeScriptName, hasValidCoords, hasVietnameseDiacritics, hasWrongCityContradiction,
    haversineDistanceMeters, isForeignDestination, MAX_GEO_FENCE_METERS,
    MAX_GEOSEARCH_STREET_METERS, MAX_WIKI_ARTICLE_GEO_METERS, NON_PLACE_WIKIDATA_DESC_RE,
    normalizeEnglishDestination, normalizeImageText
};

export interface WikimediaFileMeta {
    url: string;
    title?: string;
    categories?: string[];
    caption?: string;
    lat?: number;
    lng?: number;
    width?: number;
    height?: number;
    distMeters?: number;
    isGeosearch?: boolean;
}

export interface ImageRelevanceScore {
    score: number;
    isAccepted: boolean;
    matchedKeywords: string[];
    contradictingKeywords: string[];
}

export const MIN_IMAGE_RELEVANCE_SCORE = 2;
export const MIN_PHOTO_WIDTH = 200;
export const MIN_PHOTO_HEIGHT = 140;
export const MIN_PHOTO_ASPECT = 0.45;
export const MAX_PHOTO_ASPECT = 3.2;

export function isAcceptableRealPhotoUrl(url: string, title = '', meta?: Pick<WikimediaFileMeta, 'categories' | 'caption' | 'width' | 'height'>): boolean {
    const clean = String(url || '').trim();
    if (!/^https?:\/\/.+/i.test(clean)) return false;
    if (BAD_MEDIA_EXT_RE.test(clean) || BAD_MEDIA_EXT_RE.test(title)) return false;
    if (meta && typeof meta.width === 'number' && typeof meta.height === 'number' && meta.width > 0 && meta.height > 0) {
        const ratio = meta.width / meta.height;
        if (meta.width < MIN_PHOTO_WIDTH || meta.height < MIN_PHOTO_HEIGHT || ratio > MAX_PHOTO_ASPECT || ratio < MIN_PHOTO_ASPECT) {
            return false;
        }
    }
    let decoded = clean;
    try { decoded = decodeURIComponent(clean); } catch { /* keep raw */ }
    const filePart = decoded.split('/').pop() || '';
    const normFile = normalizeImageText(filePart);
    const normTitle = normalizeImageText(title);
    const normExtra = meta ? normalizeImageText([...(meta.categories || []), meta.caption || ''].join(' ')) : '';
    if (BAD_PHOTO_NAME_RE.test(normFile) || BAD_PHOTO_NAME_RE.test(normTitle)) return false;
    if (BAD_MEDIA_CONTENT_RE.test(normFile) || BAD_MEDIA_CONTENT_RE.test(normTitle) || (normExtra && BAD_MEDIA_CONTENT_RE.test(normExtra))) return false;
    if (CJK_OFF_CATEGORY_RE.test(decoded) || CJK_OFF_CATEGORY_RE.test(title) || (meta && CJK_OFF_CATEGORY_RE.test([...(meta.categories || []), meta.caption || ''].join(' ')))) return false;
    if (INATURALIST_SPECIMEN_RE.test(filePart) || INATURALIST_SPECIMEN_RE.test(title)) return false;
    return true;
}

function hasTokenMatch(token: string, wordSet: Set<string>, spaced: string): boolean {
    const clean = normalizeImageText(token).replace(/[^a-z0-9]+/g, ' ').trim();
    return clean.includes(' ') ? spaced.includes(` ${clean} `) : wordSet.has(clean);
}

function isFoodCategory(category?: PlaceImageEntityProfile['category']): boolean {
    return category === 'food' || category === 'restaurant' || category === 'cafe' || category === 'street_food';
}

export function findMatchingDishProfile(place: PlaceImageEntityProfile): DishMatchProfile | null {
    const bag = [place.name, place.highlight || '', ...(place.signatureItems || []), place.osmTags?.cuisine || '', place.osmTags?.amenity || ''].join(' ');
    for (const profile of DISH_MATCH_PROFILES) {
        if (profile.pattern.test(bag)) return profile;
    }
    return null;
}

export function extractFoodSearchKeyword(place: PlaceImageEntityProfile): string {
    const matched = findMatchingDishProfile(place);
    if (matched) return matched.searchQuery;
    if (place.category === 'cafe' || /\bcafe\b/i.test(place.osmTags?.amenity || '')) return 'Specialty coffee cafe cup';
    return '';
}

export function extractEntityTokens(place: PlaceImageEntityProfile): string[] {
    const tokens = new Set<string>();
    const rawName = String(place.name || '');
    const english = extractEnglishQueryName(place);
    const isForeign = isForeignDestination(place);
    const latinSource = isForeign ? english : `${rawName.replace(/\([^)]*\)/g, ' ')} ${rawName} ${english}`;
    for (const word of normalizeImageText(latinSource).split(/[^a-z0-9]+/)) {
        if (word.length >= 3 && !ENTITY_STOP_WORDS.has(word)) tokens.add(word);
    }
    for (const [re, aliases] of LANDMARK_ALIASES) {
        if (re.test(rawName)) {
            for (const alias of aliases) tokens.add(alias);
        }
    }
    return [...tokens];
}

function buildHaystack(fileMeta: WikimediaFileMeta): { raw: string; wordSet: Set<string>; spaced: string } {
    let decodedUrl = fileMeta.url;
    try { decodedUrl = decodeURIComponent(decodedUrl); } catch { /* keep raw */ }
    const fileName = (decodedUrl.split('/').pop() || '').replace(/^\d+px-/, '');
    const raw = [fileMeta.title || '', fileName, ...(fileMeta.categories || []), fileMeta.caption || ''].join(' ');
    const words = normalizeImageText(raw).split(/[^a-z0-9]+/).filter(Boolean);
    return { raw, wordSet: new Set(words), spaced: ` ${words.join(' ')} ` };
}

function collectContradictions(dishProfile: DishMatchProfile | null, place: PlaceImageEntityProfile, haystack: { wordSet: Set<string>; spaced: string }): string[] {
    if (!dishProfile) return [];
    const placeNorm = normalizeImageText([place.name, place.highlight || '', ...(place.signatureItems || [])].join(' '));
    const placeWords = new Set(placeNorm.split(/[^a-z0-9]+/).filter(Boolean));
    const placeSpaced = ` ${[...placeWords].join(' ')} `;
    const out: string[] = [];
    for (const forbidden of dishProfile.forbiddenTokens) {
        if (hasTokenMatch(forbidden, haystack.wordSet, haystack.spaced) && !hasTokenMatch(forbidden, placeWords, placeSpaced)) {
            out.push(forbidden);
        }
    }
    return out;
}

export function scoreImageRelevance(fileMeta: WikimediaFileMeta, place: PlaceImageEntityProfile): ImageRelevanceScore {
    if (!isAcceptableRealPhotoUrl(fileMeta.url, fileMeta.title || '', fileMeta)) {
        return { score: 0, isAccepted: false, matchedKeywords: [], contradictingKeywords: ['blocked-media'] };
    }
    let geoDist: number | undefined = typeof fileMeta.distMeters === 'number' && Number.isFinite(fileMeta.distMeters) ? fileMeta.distMeters : undefined;
    if (hasValidCoords(place.lat, place.lng) && hasValidCoords(fileMeta.lat, fileMeta.lng)) {
        geoDist = haversineDistanceMeters(place.lat!, place.lng!, fileMeta.lat!, fileMeta.lng!);
    }
    const maxDist = fileMeta.isGeosearch ? MAX_GEOSEARCH_STREET_METERS : MAX_GEO_FENCE_METERS;
    if (typeof geoDist === 'number' && geoDist > maxDist) {
        return { score: 0, isAccepted: false, matchedKeywords: [], contradictingKeywords: ['geo-fence'] };
    }

    const haystack = buildHaystack(fileMeta);
    const isFood = isFoodCategory(place.category);
    const dishProfile = isFood ? findMatchingDishProfile(place) : null;
    const contradictingKeywords = collectContradictions(dishProfile, place, haystack);
    if (contradictingKeywords.length > 0) {
        return { score: 0, isAccepted: false, matchedKeywords: [], contradictingKeywords };
    }
    if (hasWrongCityContradiction(haystack.spaced, place)) {
        return { score: 0, isAccepted: false, matchedKeywords: [], contradictingKeywords: ['wrong-city'] };
    }

    const matchedKeywords: string[] = [];
    let score = 0;
    let specificMatches = 0;

    for (const nTok of extractNativeEntityTokens(place)) {
        if (haystack.raw.includes(nTok)) { matchedKeywords.push(nTok); score += 4; specificMatches++; }
    }
    for (const token of extractEntityTokens(place)) {
        if (hasTokenMatch(token, haystack.wordSet, haystack.spaced)) {
            if (!matchedKeywords.includes(token)) matchedKeywords.push(token);
            score += token.includes(' ') ? 4 : 3;
            specificMatches++;
        }
    }
    if (dishProfile) {
        for (const reqToken of dishProfile.requiredTokens) {
            if (hasTokenMatch(reqToken, haystack.wordSet, haystack.spaced)) {
                if (!matchedKeywords.includes(reqToken)) matchedKeywords.push(reqToken);
                score += reqToken.includes(' ') ? 3 : 2;
                specificMatches++;
            }
        }
    }
    if (specificMatches > 0) {
        const ctxKey = isFood ? 'food' : (place.category === 'hotel' ? 'hotel' : (place.category === 'airport' ? 'airport' : 'play'));
        if (CATEGORY_CONTEXT_TOKENS[ctxKey].some(ctx => hasTokenMatch(ctx, haystack.wordSet, haystack.spaced))) score += 1;
        const destWords = normalizeImageText(place.destination || '').split(/[^a-z0-9]+/).filter(w => w.length >= 3);
        if (destWords.some(w => haystack.wordSet.has(w))) score += 1;
        return { score, isAccepted: score >= MIN_IMAGE_RELEVANCE_SCORE, matchedKeywords, contradictingKeywords };
    }

    const tightLimit = place.category === 'play' ? 250 : 120;
    const isTightVerifiedGeo = Boolean(fileMeta.isGeosearch) && !isFood
        && typeof geoDist === 'number' && geoDist <= tightLimit
        && !OFF_CATEGORY_GEOSEARCH_RE.test(normalizeImageText(haystack.raw));
    if (isTightVerifiedGeo) {
        const addrTokens = normalizeImageText(place.address || '').split(/[^a-z0-9]+/).filter(w => w.length >= 4 && !ENTITY_STOP_WORDS.has(w));
        const addrBonus = addrTokens.some(t => haystack.wordSet.has(t)) ? 1 : 0;
        return { score: 1.5 + addrBonus, isAccepted: true, matchedKeywords: addrBonus ? ['geo-address'] : ['geo-tight'], contradictingKeywords };
    }

    return { score: 0, isAccepted: false, matchedKeywords: [], contradictingKeywords };
}

export function isContradictingImageUrlForPlace(url: string, place: PlaceImageEntityProfile): boolean {
    const clean = String(url || '').trim();
    if (!clean || !/^https?:\/\//i.test(clean)) return false;
    if (!isAcceptableRealPhotoUrl(clean)) return true;
    if (!isFoodCategory(place.category)) return false;
    return collectContradictions(findMatchingDishProfile(place), place, buildHaystack({ url: clean })).length > 0;
}
