import {
    BUS_FLEET_PHOTO_RE, CATEGORY_CONTEXT_TOKENS, ENTITY_STOP_WORDS, FOOD_NATIVE_DISH_QUERIES,
    FOOD_STREET_PATTERN_RE, FOOD_STREET_SPECIFIC_DISH_QUERIES, GENERIC_PANORAMIO_NOISE_RE,
    KNOWN_SUB_ENTITY_ALIASES, NON_COMPOUND_PHRASE_RE, PLAY_GEOSEARCH_NOISE_CJK_RE,
    PLAY_GEOSEARCH_NOISE_RE, SINGLE_RESTAURANT_SKYLINE_NOISE_CJK,
    SINGLE_RESTAURANT_SKYLINE_NOISE_TERMS, STREET_ONLY_NOISE_RE
} from './place-image-relevance.data';
import {
    extractCanonicalMediaFilenameKey, extractEnglishQueryName, extractNativeScriptName,
    normalizeImageText, normalizeQueryString, type PlaceImageEntityProfile
} from './place-image-query.helper';

export interface PlaceImageSubEntity {
    name: string;
    nativeName?: string;
    commonsCategory?: string;
}

export interface FoodStreetInfo {
    englishStreet: string;
    nativeStreet?: string;
    commonsCategory?: string;
}

const COMPOUND_SPLIT_RE = /\s+(?:&|\+|\/|and|và)\s+|\s*&\s*/i;
const NATIVE_SPLIT_RE = /[、&＆和与/／+]+/;
const FOOD_STREET_SUFFIX_RE = /\b(?:food\s*street|night\s*market|snack\s*street|culinary\s*street)\b/gi;
const FOOD_STREET_CJK_SUFFIX_RE = /(?:美食街|小吃街|夜市)/g;

function normalizeAliasKey(raw: string): string {
    return normalizeImageText(raw).replace(/[^a-z0-9]+/g, ' ').trim();
}

function hasMeaningfulTokens(part: string): boolean {
    const words = normalizeAliasKey(part).split(' ').filter(w => w.length >= 2 && !ENTITY_STOP_WORDS.has(w));
    return words.length >= 1;
}

export function splitCompoundPlaceEntities(
    place: Pick<PlaceImageEntityProfile, 'name' | 'englishName' | 'nativeName' | 'destination' | 'lat' | 'lng' | 'osmTags' | 'category'>
): PlaceImageSubEntity[] {
    if (place.category === 'hotel') return [];
    const baseName = extractEnglishQueryName(place)
        || normalizeQueryString(place.name || '').replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
    if (!baseName || NON_COMPOUND_PHRASE_RE.test(baseName)) return [];
    const rawParts = baseName.split(COMPOUND_SPLIT_RE).map(p => p.trim()).filter(Boolean);
    if (rawParts.length < 2) return [];

    const nativeRaw = extractNativeScriptName(place);
    const nativeParts = nativeRaw ? nativeRaw.split(NATIVE_SPLIT_RE).map(p => p.trim()).filter(Boolean) : [];
    const out: PlaceImageSubEntity[] = [];
    const seen = new Set<string>();
    for (let i = 0; i < rawParts.length && out.length < 3; i++) {
        const name = rawParts[i];
        const key = normalizeAliasKey(name);
        if (name.length < 3 || seen.has(key) || !hasMeaningfulTokens(name)) continue;
        seen.add(key);
        const alias = KNOWN_SUB_ENTITY_ALIASES[key];
        const nativeName = (nativeParts.length === rawParts.length ? nativeParts[i] : '') || alias?.nativeName;
        out.push({
            name,
            ...(nativeName ? { nativeName } : {}),
            ...(alias?.commonsCategory ? { commonsCategory: alias.commonsCategory } : {})
        });
    }
    return out.length >= 2 ? out : [];
}

export function interleaveRoundRobinUrls(
    buckets: string[][],
    maxCount: number,
    usedCanonicalKeys?: Set<string>
): string[] {
    const out: string[] = [];
    const seen = new Set<string>();
    const cursors = buckets.map(() => 0);
    let hasProgressed = true;
    while (out.length < maxCount && hasProgressed) {
        hasProgressed = false;
        for (let i = 0; i < buckets.length && out.length < maxCount; i++) {
            const list = buckets[i];
            while (cursors[i] < list.length) {
                const candidate = String(list[cursors[i]++] || '').trim();
                const canon = extractCanonicalMediaFilenameKey(candidate);
                if (!canon || seen.has(canon) || usedCanonicalKeys?.has(canon)) continue;
                seen.add(canon);
                out.push(candidate);
                hasProgressed = true;
                break;
            }
        }
    }
    return out;
}

export function isFoodStreetEntity(
    place: Pick<PlaceImageEntityProfile, 'name' | 'englishName' | 'highlight' | 'category'>
): boolean {
    const cat = place.category;
    const isFood = cat === 'food' || cat === 'restaurant' || cat === 'cafe' || cat === 'street_food';
    if (!isFood) return false;
    const probe = `${place.name || ''} ${place.englishName || ''} ${place.highlight || ''}`;
    return FOOD_STREET_PATTERN_RE.test(probe);
}

export function extractFoodStreetRootName(
    place: Pick<PlaceImageEntityProfile, 'name' | 'englishName' | 'nativeName' | 'address' | 'osmTags'>
): FoodStreetInfo | null {
    const rawEn = normalizeQueryString(place.englishName || place.name || '')
        .replace(/\([^)]*\)/g, ' ')
        .replace(FOOD_STREET_SUFFIX_RE, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    const rawNative = extractNativeScriptName(place).replace(FOOD_STREET_CJK_SUFFIX_RE, '').trim();
    const alias = KNOWN_SUB_ENTITY_ALIASES[normalizeAliasKey(rawEn)];
    const englishStreet = rawEn.length >= 3 ? rawEn : '';
    const nativeStreet = rawNative || alias?.nativeName || '';
    if (!englishStreet && !nativeStreet) return null;
    return {
        englishStreet,
        ...(nativeStreet ? { nativeStreet } : {}),
        ...(alias?.commonsCategory ? { commonsCategory: alias.commonsCategory } : {})
    };
}

export function extractDistinctFoodDishQueries(place: PlaceImageEntityProfile): string[] {
    const queries: string[] = [];
    const seen = new Set<string>();
    const push = (q: string) => {
        const clean = normalizeQueryString(q);
        const key = clean.toLowerCase();
        if (!clean || seen.has(key)) return;
        seen.add(key);
        queries.push(clean);
    };
    const sources = [...(place.signatureItems || []), place.name, place.highlight || ''].filter(Boolean);
    for (const src of sources) {
        for (const [re, query] of FOOD_STREET_SPECIFIC_DISH_QUERIES) {
            if (re.test(src)) push(query);
        }
    }
    const bag = sources.join(' ');
    for (const [re, nativeQuery] of FOOD_NATIVE_DISH_QUERIES) {
        if (re.test(bag)) push(nativeQuery);
    }
    return queries;
}

export function hasSingleRestaurantSkylineNoise(
    haystackRaw: string,
    haystackWordSet: Set<string>,
    haystackSpaced: string,
    place: Pick<PlaceImageEntityProfile, 'name' | 'englishName' | 'highlight' | 'category'>
): boolean {
    const cat = place.category;
    const isFood = cat === 'food' || cat === 'restaurant' || cat === 'cafe' || cat === 'street_food';
    if (!isFood || isFoodStreetEntity(place)) return false;
    const placeRaw = `${place.name || ''} ${place.englishName || ''}`.normalize('NFC');
    const placeWords = normalizeImageText(placeRaw).split(/[^a-z0-9]+/).filter(Boolean);
    const placeWordSet = new Set(placeWords);
    const placeSpaced = ` ${placeWords.join(' ')} `;
    for (const term of SINGLE_RESTAURANT_SKYLINE_NOISE_TERMS) {
        const isInHaystack = term.includes(' ') ? haystackSpaced.includes(` ${term} `) : haystackWordSet.has(term);
        if (!isInHaystack) continue;
        const isInPlace = term.includes(' ') ? placeSpaced.includes(` ${term} `) : placeWordSet.has(term);
        if (!isInPlace) return true;
    }
    for (const cjkTerm of SINGLE_RESTAURANT_SKYLINE_NOISE_CJK) {
        if (haystackRaw.includes(cjkTerm) && !placeRaw.includes(cjkTerm)) return true;
    }
    return false;
}

export function filterCrossCardDuplicateUrls(
    urls: string[],
    usedCanonicalKeys?: Set<string>,
    maxCount?: number
): string[] {
    const out: string[] = [];
    const seen = new Set<string>();
    for (const raw of urls) {
        const clean = String(raw || '').trim();
        if (!clean) continue;
        const canon = extractCanonicalMediaFilenameKey(clean) || clean.toLowerCase();
        if (seen.has(canon) || usedCanonicalKeys?.has(canon)) continue;
        seen.add(canon);
        out.push(clean);
        if (typeof maxCount === 'number' && out.length >= maxCount) break;
    }
    return out;
}

export function claimCanonicalMediaKeys(urls: string[], usedCanonicalKeys?: Set<string>): void {
    if (!usedCanonicalKeys) return;
    for (const raw of urls) {
        const clean = String(raw || '').trim();
        if (!clean) continue;
        const canon = extractCanonicalMediaFilenameKey(clean);
        if (canon) usedCanonicalKeys.add(canon);
    }
}

export function isGenericPanoramioNoise(haystackRaw: string): boolean {
    return GENERIC_PANORAMIO_NOISE_RE.test(normalizeImageText(haystackRaw));
}

export function hasPlayGeosearchNoise(
    haystackRaw: string,
    haystackSpaced: string,
    place: Pick<PlaceImageEntityProfile, 'name' | 'englishName'>
): boolean {
    if (BUS_FLEET_PHOTO_RE.test(haystackSpaced)) return true;
    const placeRaw = `${place.name || ''} ${place.englishName || ''}`.normalize('NFC');
    const cjkHit = haystackRaw.match(PLAY_GEOSEARCH_NOISE_CJK_RE);
    if (cjkHit && !placeRaw.includes(cjkHit[0])) return true;
    const hit = haystackSpaced.match(PLAY_GEOSEARCH_NOISE_RE);
    if (!hit) return false;
    const term = hit[2].replace(/[^a-z0-9]+/g, ' ').trim();
    const placeSpaced = ` ${normalizeImageText(placeRaw).replace(/[^a-z0-9]+/g, ' ').trim()} `;
    return !placeSpaced.includes(` ${term} `);
}

export function hasFoodStreetOnlyNoise(
    haystackSpaced: string,
    haystackWordSet: Set<string>,
    opts: { isFood: boolean; isFoodStreet: boolean; hasDishProfile: boolean; dishMatches: number; isGeoOrFree: boolean }
): boolean {
    if (!opts.isFood || opts.isFoodStreet || !opts.hasDishProfile || opts.dishMatches > 0 || !opts.isGeoOrFree) return false;
    if (!STREET_ONLY_NOISE_RE.test(haystackSpaced)) return false;
    return !CATEGORY_CONTEXT_TOKENS.food.some(ctx => haystackWordSet.has(ctx));
}

export function collectUsedCanonicalKeys(
    items: Array<{ id?: string; imageUrl?: string; images?: string[] }>,
    excludeId?: string
): Set<string> {
    const used = new Set<string>();
    for (const item of items) {
        if (excludeId && item.id === excludeId) continue;
        for (const raw of [item.imageUrl, ...(item.images || [])]) {
            const clean = String(raw || '').trim();
            if (!/^(https?:\/\/|blob:)/i.test(clean)) continue;
            const canon = extractCanonicalMediaFilenameKey(clean);
            if (canon) used.add(canon);
        }
    }
    return used;
}
