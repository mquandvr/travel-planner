import {
    ALLOWED_PHOTO_MIME_RE, BAD_MEDIA_CONTENT_RE, BAD_MEDIA_EXT_RE, BAD_PHOTO_NAME_RE,
    CATEGORY_CONTEXT_TOKENS, CJK_OFF_CATEGORY_RE, COMMONS_CIRRUS_EXCLUSION_FILTER,
    DISH_MATCH_PROFILES, ENTITY_STOP_WORDS, HOTEL_GEOSEARCH_RELEVANCE_CJK_RE,
    HOTEL_GEOSEARCH_RELEVANCE_RE, HOTEL_GEOSEARCH_STREET_NOISE_CJK_RE,
    HOTEL_GEOSEARCH_STREET_NOISE_RE, HOTEL_LOCATION_TOKENS, INATURALIST_SPECIMEN_RE,
    LANDMARK_ALIASES, MAX_HOTEL_CLOSE_GEOSEARCH_METERS, OFF_CATEGORY_GEOSEARCH_RE,
    type DishMatchProfile
} from './place-image-relevance.data';
import {
    extractCanonicalMediaFilenameKey, extractEnglishQueryName, extractNativeEntityTokens,
    extractNativeScriptName, getDestinationMatchKeywords, hasDestinationMention,
    hasForbiddenHotelRetailOrMallNoise, hasValidCoords, hasVietnameseDiacritics,
    hasWrongCityContradiction, hasWrongCountryOrForeignLanguageContradiction,
    haversineDistanceMeters, isForeignDestination, isStandaloneAmbiguousQuery,
    isTruncatedLatinPrefixWithNative, MAX_GEO_FENCE_METERS, MAX_GEOSEARCH_STREET_METERS,
    MAX_WIKI_ARTICLE_GEO_METERS, NON_PLACE_WIKIDATA_DESC_RE, normalizeEnglishDestination,
    normalizeImageText, normalizeQueryString, type PlaceImageEntityProfile
} from './place-image-query.helper';

import {
    claimCanonicalMediaKeys, collectUsedCanonicalKeys, extractDistinctFoodDishQueries,
    extractFoodStreetRootName, filterCrossCardDuplicateUrls, hasFoodStreetOnlyNoise,
    hasPlayGeosearchNoise, hasSingleRestaurantSkylineNoise, interleaveRoundRobinUrls,
    isFoodStreetEntity, isGenericPanoramioNoise, splitCompoundPlaceEntities,
    type FoodStreetInfo, type PlaceImageSubEntity
} from './place-image-entity.helper';

export type { DishMatchProfile, FoodStreetInfo, PlaceImageEntityProfile, PlaceImageSubEntity };
export {
    claimCanonicalMediaKeys, collectUsedCanonicalKeys, COMMONS_CIRRUS_EXCLUSION_FILTER,
    extractCanonicalMediaFilenameKey, extractDistinctFoodDishQueries, extractEnglishQueryName,
    extractFoodStreetRootName, extractNativeEntityTokens, extractNativeScriptName,
    filterCrossCardDuplicateUrls, getDestinationMatchKeywords, hasDestinationMention,
    hasForbiddenHotelRetailOrMallNoise, hasSingleRestaurantSkylineNoise, hasValidCoords,
    hasVietnameseDiacritics, hasWrongCityContradiction,
    hasWrongCountryOrForeignLanguageContradiction, haversineDistanceMeters,
    interleaveRoundRobinUrls, isFoodStreetEntity, isForeignDestination, isStandaloneAmbiguousQuery,
    isTruncatedLatinPrefixWithNative, MAX_GEO_FENCE_METERS, MAX_GEOSEARCH_STREET_METERS,
    MAX_HOTEL_CLOSE_GEOSEARCH_METERS, MAX_WIKI_ARTICLE_GEO_METERS, NON_PLACE_WIKIDATA_DESC_RE,
    normalizeEnglishDestination, normalizeImageText, normalizeQueryString, splitCompoundPlaceEntities
};

export interface WikimediaFileMeta {
    url: string;
    title?: string;
    categories?: string[];
    caption?: string;
    mime?: string;
    lat?: number;
    lng?: number;
    width?: number;
    height?: number;
    distMeters?: number;
    isGeosearch?: boolean;
    isFreeSearch?: boolean;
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

export function isAcceptableRealPhotoUrl(url: string, title = '', meta?: Pick<WikimediaFileMeta, 'categories' | 'caption' | 'mime' | 'width' | 'height'>): boolean {
    const clean = String(url || '').trim();
    if (!/^https?:\/\/.+/i.test(clean)) return false;
    if (BAD_MEDIA_EXT_RE.test(clean) || BAD_MEDIA_EXT_RE.test(title)) return false;
    if (meta?.mime && !ALLOWED_PHOTO_MIME_RE.test(meta.mime.trim())) return false;
    if (meta && typeof meta.width === 'number' && typeof meta.height === 'number' && meta.width > 0 && meta.height > 0) {
        const ratio = meta.width / meta.height;
        if (meta.width < MIN_PHOTO_WIDTH || meta.height < MIN_PHOTO_HEIGHT || ratio > MAX_PHOTO_ASPECT || ratio < MIN_PHOTO_ASPECT) {
            return false;
        }
    }
    let decoded = clean;
    try { decoded = decodeURIComponent(clean); } catch { /* keep raw */ }
    const filePart = decoded.split('?')[0].split('#')[0].split('/').pop() || '';
    const normFile = normalizeImageText(filePart);
    const normTitle = normalizeImageText(title);
    const extraRaw = meta ? [...(meta.categories || []), meta.caption || ''].join(' ') : '';
    const normExtra = extraRaw ? normalizeImageText(extraRaw) : '';
    if (BAD_PHOTO_NAME_RE.test(normFile) || BAD_PHOTO_NAME_RE.test(normTitle)) return false;
    if (BAD_MEDIA_CONTENT_RE.test(normFile) || BAD_MEDIA_CONTENT_RE.test(normTitle) || (normExtra && BAD_MEDIA_CONTENT_RE.test(normExtra))) return false;
    if (CJK_OFF_CATEGORY_RE.test(decoded) || CJK_OFF_CATEGORY_RE.test(title) || (extraRaw && CJK_OFF_CATEGORY_RE.test(extraRaw))) return false;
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
    const rawName = normalizeQueryString(place.name || '');
    const english = extractEnglishQueryName(place);
    const isForeign = isForeignDestination(place);
    const isHotel = place.category === 'hotel';
    const latinSource = isForeign ? english : `${rawName.replace(/\([^)]*\)/g, ' ')} ${rawName} ${english}`;
    for (const word of normalizeImageText(latinSource).split(/[^a-z0-9]+/)) {
        if (word.length >= 3 && !ENTITY_STOP_WORDS.has(word) && (!isHotel || !HOTEL_LOCATION_TOKENS.has(word))) tokens.add(word);
    }
    if (!isHotel) {
        for (const [re, aliases] of LANDMARK_ALIASES) {
            if (re.test(rawName)) {
                for (const alias of aliases) tokens.add(alias);
            }
        }
    }
    return [...tokens];
}

export function matchesEntityAndDestination(rawText: string, place: PlaceImageEntityProfile): boolean {
    const raw = String(rawText || '').normalize('NFC').trim();
    if (!raw || !place.destination || !hasDestinationMention(raw, place.destination)) return false;
    const words = normalizeImageText(raw).split(/[^a-z0-9]+/).filter(Boolean);
    const wordSet = new Set(words);
    const spaced = ` ${words.join(' ')} `;
    if (hasWrongCityContradiction(spaced, place) || hasWrongCountryOrForeignLanguageContradiction(raw, spaced, place)) return false;
    if (extractNativeEntityTokens(place).some(tok => raw.includes(tok))) return true;
    return extractEntityTokens(place).some(tok => hasTokenMatch(tok, wordSet, spaced));
}

function buildHaystack(fileMeta: WikimediaFileMeta): { raw: string; wordSet: Set<string>; spaced: string } {
    let decodedUrl = fileMeta.url;
    try { decodedUrl = decodeURIComponent(decodedUrl); } catch { /* keep raw */ }
    const fileName = (decodedUrl.split('/').pop() || '').replace(/^\d+px-/, '');
    const raw = [fileMeta.title || '', fileName, ...(fileMeta.categories || []), fileMeta.caption || ''].join(' ').normalize('NFC');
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

function evaluateHotelGeosearch(haystack: { raw: string; wordSet: Set<string>; spaced: string }, geoDist: number): boolean {
    if (geoDist > 250 || OFF_CATEGORY_GEOSEARCH_RE.test(normalizeImageText(haystack.raw)) || isGenericPanoramioNoise(haystack.raw)) return false;
    const isStreetNoise = HOTEL_GEOSEARCH_STREET_NOISE_RE.test(haystack.spaced) || HOTEL_GEOSEARCH_STREET_NOISE_CJK_RE.test(haystack.raw);
    if (isStreetNoise) return false;
    if (geoDist <= MAX_HOTEL_CLOSE_GEOSEARCH_METERS) return true;
    return HOTEL_GEOSEARCH_RELEVANCE_RE.test(haystack.spaced) || HOTEL_GEOSEARCH_RELEVANCE_CJK_RE.test(haystack.raw);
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
    if (hasWrongCountryOrForeignLanguageContradiction(haystack.raw, haystack.spaced, place)) {
        return { score: 0, isAccepted: false, matchedKeywords: [], contradictingKeywords: ['wrong-country'] };
    }

    const matchedKeywords: string[] = [];
    let score = 0;
    let specificMatches = 0;
    let entityTokenMatches = 0;
    let dishMatches = 0;

    for (const nTok of extractNativeEntityTokens(place)) {
        if (haystack.raw.includes(nTok)) { matchedKeywords.push(nTok); score += 4; specificMatches++; entityTokenMatches++; }
    }
    for (const token of extractEntityTokens(place)) {
        if (hasTokenMatch(token, haystack.wordSet, haystack.spaced)) {
            if (!matchedKeywords.includes(token)) matchedKeywords.push(token);
            score += token.includes(' ') ? 4 : 3;
            specificMatches++;
            entityTokenMatches += token.includes(' ') ? 2 : 1;
        }
    }
    if (hasForbiddenHotelRetailOrMallNoise(haystack.raw, haystack.wordSet, haystack.spaced, place, entityTokenMatches > 0)) {
        return { score: 0, isAccepted: false, matchedKeywords: [], contradictingKeywords: ['hotel-retail-noise'] };
    }
    if (hasSingleRestaurantSkylineNoise(haystack.raw, haystack.wordSet, haystack.spaced, place)) {
        return { score: 0, isAccepted: false, matchedKeywords: [], contradictingKeywords: ['food-skyline-noise'] };
    }
    if (dishProfile) {
        for (const reqToken of dishProfile.requiredTokens) {
            const isMatched = /[^\x20-\x7e]/.test(reqToken)
                ? haystack.raw.includes(reqToken)
                : hasTokenMatch(reqToken, haystack.wordSet, haystack.spaced);
            if (isMatched) {
                if (!matchedKeywords.includes(reqToken)) matchedKeywords.push(reqToken);
                score += reqToken.includes(' ') ? 3 : 2;
                specificMatches++;
                dishMatches++;
            }
        }
    }
    const isFoodStreet = isFood && isFoodStreetEntity(place);
    if (specificMatches > 0) {
        if (hasFoodStreetOnlyNoise(haystack.spaced, haystack.wordSet, { isFood, isFoodStreet, hasDishProfile: Boolean(dishProfile), dishMatches, isGeoOrFree: Boolean(fileMeta.isGeosearch || fileMeta.isFreeSearch) })) {
            return { score: 0, isAccepted: false, matchedKeywords: [], contradictingKeywords: ['food-street-only-noise'] };
        }
        const hasGps = hasValidCoords(fileMeta.lat, fileMeta.lng) || typeof geoDist === 'number';
        if (fileMeta.isFreeSearch && !hasGps && place.destination && !(isFood && dishMatches > 0)) {
            const hasDest = hasDestinationMention(haystack.raw, place.destination);
            if (!hasDest || entityTokenMatches === 0) {
                return { score: 0, isAccepted: false, matchedKeywords: [], contradictingKeywords: ['unverified-no-gps'] };
            }
        }
        const ctxKey = isFood ? 'food' : (place.category === 'hotel' ? 'hotel' : (place.category === 'airport' ? 'airport' : 'play'));
        if (CATEGORY_CONTEXT_TOKENS[ctxKey].some(ctx => hasTokenMatch(ctx, haystack.wordSet, haystack.spaced))) score += 1;
        if (hasDestinationMention(haystack.raw, place.destination || '')) score += 1;
        return { score, isAccepted: score >= MIN_IMAGE_RELEVANCE_SCORE, matchedKeywords, contradictingKeywords };
    }

    if (Boolean(fileMeta.isGeosearch) && (!isFood || isFoodStreet) && typeof geoDist === 'number') {
        const isAllowedGeo = place.category === 'hotel'
            ? evaluateHotelGeosearch(haystack, geoDist)
            : (geoDist <= (place.category === 'play' || isFoodStreet ? 250 : 120)
                && !OFF_CATEGORY_GEOSEARCH_RE.test(normalizeImageText(haystack.raw))
                && (place.category !== 'play' || !hasPlayGeosearchNoise(haystack.raw, haystack.spaced, place)));
        if (isAllowedGeo) {
            const addrTokens = normalizeImageText(place.address || '').split(/[^a-z0-9]+/).filter(w => w.length >= 4 && !ENTITY_STOP_WORDS.has(w));
            const addrBonus = addrTokens.some(t => haystack.wordSet.has(t)) ? 1 : 0;
            return { score: 1.5 + addrBonus, isAccepted: true, matchedKeywords: addrBonus ? ['geo-address'] : ['geo-tight'], contradictingKeywords };
        }
        if (place.category === 'hotel') {
            return { score: 0, isAccepted: false, matchedKeywords: [], contradictingKeywords: ['hotel-geosearch-irrelevant'] };
        }
    }

    return { score: 0, isAccepted: false, matchedKeywords: [], contradictingKeywords };
}

export function isContradictingImageUrlForPlace(url: string, place: PlaceImageEntityProfile): boolean {
    const clean = String(url || '').trim();
    if (!clean || !/^https?:\/\//i.test(clean)) return false;
    if (!isAcceptableRealPhotoUrl(clean)) return true;
    const haystack = buildHaystack({ url: clean });
    if (hasWrongCityContradiction(haystack.spaced, place) || hasWrongCountryOrForeignLanguageContradiction(haystack.raw, haystack.spaced, place)) {
        return true;
    }
    if (place.category === 'hotel') {
        const hasBrand = extractNativeEntityTokens(place).some(t => haystack.raw.includes(t))
            || extractEntityTokens(place).some(t => hasTokenMatch(t, haystack.wordSet, haystack.spaced));
        if (hasForbiddenHotelRetailOrMallNoise(haystack.raw, haystack.wordSet, haystack.spaced, place, hasBrand)) return true;
    }
    if (!isFoodCategory(place.category)) return false;
    if (hasSingleRestaurantSkylineNoise(haystack.raw, haystack.wordSet, haystack.spaced, place)) return true;
    return collectContradictions(findMatchingDishProfile(place), place, haystack).length > 0;
}
