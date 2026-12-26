import type { PlaceCategory } from '../../core';
import {
    CATEGORY_CONTEXT_TOKENS, DISH_MATCH_PROFILES, ENTITY_STOP_WORDS, LANDMARK_ALIASES, type DishMatchProfile
} from './place-image-relevance.data';

export type { DishMatchProfile };

export interface WikimediaFileMeta {
    url: string;
    title?: string;
    categories?: string[];
    caption?: string;
}

export interface PlaceImageEntityProfile {
    name: string;
    destination?: string;
    category?: PlaceCategory | 'restaurant' | 'cafe' | 'street_food';
    highlight?: string;
    signatureItems?: string[];
    osmTags?: Record<string, string>;
}

export interface ImageRelevanceScore {
    score: number;
    isAccepted: boolean;
    matchedKeywords: string[];
    contradictingKeywords: string[];
}

const BAD_EXT_RE = /\.(svg|pdf|tif|tiff|ogg|ogv|webm|djvu|xcf|mid|midi|wav|mp3)(\?.*)?$/i;
const BAD_PHOTO_NAME_RE = /(^|[\s/_.-])(map|locator|diagram|logo|flag|coat[_ ]of[_ ]arms|icon|blank|blueprint|chart|schematic|route[_ ]map|symbol|emblem|seal|banner|wordmark|sign|signboard|signpost|road[_ ]sign|traffic[_ ]sign|street[_ ]sign|plaque|wayfinding|bus[_ ]stop|metro[_ ]sign|no[_ ]entry|warning[_ ]sign|prohibition)([\s/_.-]|$)/i;
const BAD_PERSONAL_OR_IRRELEVANT_RE = /(^|[\s/_.-])(portrait|selfie|person|people|man|woman|men|women|boy|girl|child|children|baby|family|wedding|bride|groom|face|headshot|avatar|profile|student|teacher|singer|actor|actress|politician|president|minister|mayor|speaker|author|artist|smiling|posing|group[_ ]photo|team[_ ]photo|crowd|audience|attendee|participant|visitor|opening|ceremony|conference|seminar|workshop|meeting|speech|interview|award|graduation|protest|rally|parade|propaganda|communist|poster|billboard|ubnd|uy[_ ]ban|committee|headquarters|police|army|military|soldier|grave|cemetery|funeral|hospital|clinic|classroom|exam|election|newspaper|magazine|book[_ ]cover|screenshot|ticket|receipt|stamp|coin|banknote|passport|license|specimen|herbarium|insect|larva|moth|beetle|spider|snail|shell|fossil|skeleton|microscope|x-ray|maker[_ ]innovation|innovation[_ ]space|nha[_ ]may|loc[_ ]dau|refinery|factory|industrial|notice|parking[_ ]sign|traffic[_ ]light)([\s/_.-]|$)/i;
const INATURALIST_SPECIMEN_RE = /_\d{7,}\.(jpe?g|png)$/i;

export const MIN_IMAGE_RELEVANCE_SCORE = 2;

export function normalizeImageText(text: string): string {
    return String(text || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[đĐ]/g, 'd')
        .toLowerCase();
}

export function isAcceptableRealPhotoUrl(url: string, title = ''): boolean {
    const clean = String(url || '').trim();
    if (!/^https?:\/\/.+/i.test(clean)) return false;
    if (BAD_EXT_RE.test(clean) || BAD_EXT_RE.test(title)) return false;
    let decoded = clean;
    try { decoded = decodeURIComponent(clean); } catch { /* keep raw */ }
    const filePart = decoded.split('/').pop() || '';
    const normFile = normalizeImageText(filePart);
    const normTitle = normalizeImageText(title);
    if (BAD_PHOTO_NAME_RE.test(normFile) || BAD_PHOTO_NAME_RE.test(normTitle)) return false;
    if (BAD_PERSONAL_OR_IRRELEVANT_RE.test(normFile) || BAD_PERSONAL_OR_IRRELEVANT_RE.test(normTitle)) return false;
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
    const bag = [
        place.name,
        place.highlight || '',
        ...(place.signatureItems || []),
        place.osmTags?.cuisine || '',
        place.osmTags?.amenity || ''
    ].join(' ');
    for (const profile of DISH_MATCH_PROFILES) {
        if (profile.pattern.test(bag)) return profile;
    }
    return null;
}

export function extractFoodSearchKeyword(place: PlaceImageEntityProfile): string {
    const matched = findMatchingDishProfile(place);
    if (matched) return matched.searchQuery;
    if (place.category === 'cafe' || /\bcafe\b/i.test(place.osmTags?.amenity || '')) {
        return 'Specialty coffee cafe cup';
    }
    return '';
}

export function extractEntityTokens(place: PlaceImageEntityProfile): string[] {
    const tokens = new Set<string>();
    const rawName = String(place.name || '');
    const stripped = rawName.replace(/\([^)]*\)/g, ' ');
    for (const word of normalizeImageText(`${stripped} ${rawName}`).split(/[^a-z0-9]+/)) {
        if (word.length >= 3 && !ENTITY_STOP_WORDS.has(word)) tokens.add(word);
    }
    for (const [re, aliases] of LANDMARK_ALIASES) {
        if (re.test(rawName)) {
            for (const alias of aliases) tokens.add(alias);
        }
    }
    return [...tokens];
}

function buildHaystack(fileMeta: WikimediaFileMeta): { wordSet: Set<string>; spaced: string } {
    let decodedUrl = fileMeta.url;
    try { decodedUrl = decodeURIComponent(decodedUrl); } catch { /* keep raw */ }
    const fileName = (decodedUrl.split('/').pop() || '').replace(/^\d+px-/, '');
    const joined = normalizeImageText([
        fileMeta.title || '',
        fileName,
        ...(fileMeta.categories || []),
        fileMeta.caption || ''
    ].join(' '));
    const words = joined.split(/[^a-z0-9]+/).filter(Boolean);
    return { wordSet: new Set(words), spaced: ` ${words.join(' ')} ` };
}

function collectContradictions(
    dishProfile: DishMatchProfile | null,
    place: PlaceImageEntityProfile,
    haystack: { wordSet: Set<string>; spaced: string }
): string[] {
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
    if (!isAcceptableRealPhotoUrl(fileMeta.url, fileMeta.title || '')) {
        return { score: 0, isAccepted: false, matchedKeywords: [], contradictingKeywords: ['blocked-media'] };
    }
    const haystack = buildHaystack(fileMeta);
    const isFood = isFoodCategory(place.category);
    const dishProfile = isFood ? findMatchingDishProfile(place) : null;
    const contradictingKeywords = collectContradictions(dishProfile, place, haystack);
    if (contradictingKeywords.length > 0) {
        return { score: 0, isAccepted: false, matchedKeywords: [], contradictingKeywords };
    }

    const matchedKeywords: string[] = [];
    let score = 0;
    let specificMatches = 0;

    for (const token of extractEntityTokens(place)) {
        if (hasTokenMatch(token, haystack.wordSet, haystack.spaced)) {
            matchedKeywords.push(token);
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
        if (CATEGORY_CONTEXT_TOKENS[ctxKey].some(ctx => hasTokenMatch(ctx, haystack.wordSet, haystack.spaced))) {
            score += 1;
        }
        const destWords = normalizeImageText(place.destination || '').split(/[^a-z0-9]+/).filter(w => w.length >= 3);
        if (destWords.some(w => haystack.wordSet.has(w))) score += 1;
    }

    return {
        score,
        isAccepted: specificMatches > 0 && score >= MIN_IMAGE_RELEVANCE_SCORE,
        matchedKeywords,
        contradictingKeywords
    };
}

export function isContradictingImageUrlForPlace(url: string, place: PlaceImageEntityProfile): boolean {
    const clean = String(url || '').trim();
    if (!clean || !/^https?:\/\//i.test(clean)) return false;
    if (!isAcceptableRealPhotoUrl(clean)) return true;
    if (!isFoodCategory(place.category)) return false;
    const dishProfile = findMatchingDishProfile(place);
    return collectContradictions(dishProfile, place, buildHaystack({ url: clean })).length > 0;
}
