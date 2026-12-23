import type { BilingualMap, FoodSubCategory, PlaySubCategory, TripCitation } from '../../../core';
import {
    MAX_IMPORT_FLIGHTS, MAX_IMPORT_HOTELS, MAX_IMPORT_JSON_CHARS, MAX_IMPORT_PLACES, hasBinaryContent
} from './notebook-import-guards.helper';
import type {
    NotebookFlightRecord, NotebookHotelRecord, NotebookParsedBundle,
    NotebookPlaceRecord, NotebookScope, NotebookValidationReport
} from './notebook-schema.types';

const SAFE_URL_RE = /^https?:\/\/[^\s"'<>]+$/i;
const FOOD_SUBS = new Set<FoodSubCategory>(['specialty', 'restaurant', 'cafe']);
const PLAY_SUBS = new Set<PlaySubCategory>(['sightseeing', 'entertainment', 'culture']);
const PERIODS = new Set(['morning', 'lunch', 'afternoon', 'evening']);

type RawObject = Record<string, unknown>;

export function extractJsonText(raw: string): { jsonText: string; hasStrippedFence: boolean } {
    const trimmed = String(raw || '').trim();
    if (!trimmed) return { jsonText: '', hasStrippedFence: false };

    const fenceMatch = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
    if (fenceMatch?.[1]) return { jsonText: fenceMatch[1].trim(), hasStrippedFence: true };

    const firstBrace = trimmed.indexOf('{');
    const lastBrace = trimmed.lastIndexOf('}');
    const firstBracket = trimmed.indexOf('[');
    const lastBracket = trimmed.lastIndexOf(']');
    if (firstBrace >= 0 && lastBrace > firstBrace && (firstBracket === -1 || firstBrace < firstBracket)) {
        return { jsonText: trimmed.slice(firstBrace, lastBrace + 1), hasStrippedFence: firstBrace > 0 || lastBrace < trimmed.length - 1 };
    }
    if (firstBracket >= 0 && lastBracket > firstBracket) {
        return { jsonText: trimmed.slice(firstBracket, lastBracket + 1), hasStrippedFence: firstBracket > 0 || lastBracket < trimmed.length - 1 };
    }
    return { jsonText: trimmed, hasStrippedFence: false };
}

function asObj(val: unknown): RawObject | null {
    return val && typeof val === 'object' && !Array.isArray(val) ? (val as RawObject) : null;
}

function cleanText(val: unknown): string {
    return typeof val === 'string' ? val.trim() : (typeof val === 'number' && Number.isFinite(val) ? String(val) : '');
}

function toBilingualText(val: unknown, fallback = ''): BilingualMap<string> {
    const obj = asObj(val);
    if (obj) {
        const vi = cleanText(obj.vi) || cleanText(obj.en) || fallback;
        const en = cleanText(obj.en) || cleanText(obj.vi) || fallback;
        return { vi, en };
    }
    const text = cleanText(val) || fallback;
    return { vi: text, en: text };
}

function toBilingualList(val: unknown): BilingualMap<string[]> {
    const toStrings = (arr: unknown): string[] => Array.isArray(arr) ? arr.map(cleanText).filter(Boolean) : [];
    const obj = asObj(val);
    if (obj) {
        const vi = toStrings(obj.vi);
        const en = toStrings(obj.en);
        return { vi: vi.length ? vi : en, en: en.length ? en : vi };
    }
    if (typeof val === 'string' && val.trim()) {
        const items = val.split(/[,;|]/).map(s => s.trim()).filter(Boolean);
        return { vi: items, en: items };
    }
    const list = toStrings(val);
    return { vi: list, en: list };
}

function toPositiveNumber(val: unknown, fallback = 0): number {
    if (typeof val === 'number' && Number.isFinite(val)) return Math.max(0, Math.round(val));
    if (typeof val === 'string') {
        const digits = val.replace(/[^\d.-]/g, '');
        const parsed = Number(digits);
        if (Number.isFinite(parsed)) return Math.max(0, Math.round(parsed));
    }
    return fallback;
}

function parseCoords(raw: RawObject): { lat?: number; lng?: number; hasValidCoords: boolean } {
    const lat = raw.lat !== undefined && raw.lat !== '' ? Number(raw.lat) : NaN;
    const rawLng = raw.lng !== undefined ? raw.lng : raw.lon;
    const lng = rawLng !== undefined && rawLng !== '' ? Number(rawLng) : NaN;
    const isValid = Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180 && (Math.abs(lat) > 0.001 || Math.abs(lng) > 0.001);
    return isValid ? { lat, lng, hasValidCoords: true } : { hasValidCoords: false };
}

function parseImages(raw: RawObject): { imageUrl?: string; images?: string[]; imageUrls?: string[]; hasValidImage: boolean } {
    const list: string[] = [];
    const seen = new Set<string>();
    const pushUrl = (candidate: unknown) => {
        const clean = cleanText(candidate);
        if (clean && SAFE_URL_RE.test(clean) && !seen.has(clean)) { seen.add(clean); list.push(clean); }
    };
    if (Array.isArray(raw.imageUrls)) raw.imageUrls.forEach(pushUrl);
    else if (typeof raw.imageUrls === 'string') pushUrl(raw.imageUrls);
    if (Array.isArray(raw.images)) raw.images.forEach(pushUrl);
    pushUrl(raw.imageUrl);
    return list.length > 0 ? { imageUrl: list[0], images: list, imageUrls: list, hasValidImage: true } : { imageUrls: [], hasValidImage: false };
}

function makeFallbackId(prefix: string, seed: string, idx: number): string {
    const slug = seed.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 28) || 'item';
    return `${prefix}-${slug}-${idx + 1}`;
}

function sanitizeFlight(rawVal: unknown, idx: number, defaultLeg: 'outbound' | 'return'): NotebookFlightRecord | null {
    const raw = asObj(rawVal);
    if (!raw) return null;
    const airline = cleanText(raw.airline);
    const departureTime = cleanText(raw.departureTime);
    const flightNumber = cleanText(raw.flightNumber);
    if (!airline || (!departureTime && !flightNumber)) return null;
    const leg = raw.leg === 'return' ? 'return' : (raw.leg === 'outbound' ? 'outbound' : defaultLeg);
    const bookingRaw = cleanText(raw.bookingUrl);
    return {
        id: cleanText(raw.id) || makeFallbackId(`nb-fl-${leg === 'return' ? 'ret' : 'out'}`, `${airline}-${flightNumber || departureTime}`, idx),
        leg, airline, flightNumber: flightNumber || undefined, aircraft: cleanText(raw.aircraft) || undefined,
        route: cleanText(raw.route) || '', departureTime: departureTime || '08:00',
        arrivalTime: cleanText(raw.arrivalTime) || '', duration: cleanText(raw.duration) || '',
        stops: toBilingualText(raw.stops, 'Bay thẳng'), cabin: toBilingualText(raw.cabin, 'Economy'),
        estimatedPriceVnd: toPositiveNumber(raw.estimatedPriceVnd ?? raw.priceVnd, 0),
        badge: raw.badge ? toBilingualText(raw.badge) : undefined, reason: raw.reason ? toBilingualText(raw.reason) : undefined,
        bookingUrl: bookingRaw && SAFE_URL_RE.test(bookingRaw) ? bookingRaw : undefined,
        verifiedSource: cleanText(raw.verifiedSource) || undefined
    };
}

function sanitizeHotel(rawVal: unknown, idx: number): NotebookHotelRecord | null {
    const raw = asObj(rawVal);
    if (!raw) return null;
    const name = toBilingualText(raw.name);
    if (!name.vi && !name.en) return null;
    const coords = parseCoords(raw);
    const media = parseImages(raw);
    const rawRating = Number(raw.rating);
    const bookingRaw = cleanText(raw.bookingUrl);
    return {
        id: cleanText(raw.id) || makeFallbackId('nb-ht', name.en || name.vi || '', idx),
        name, area: toBilingualText(raw.area), address: toBilingualText(raw.address),
        description: toBilingualText(raw.description ?? raw.reason),
        amenities: toBilingualList(raw.amenities ?? raw.highlights),
        stars: cleanText(raw.stars) || '4★',
        rating: Number.isFinite(rawRating) && rawRating > 0 ? Math.min(10, rawRating) : 8.5,
        estimatedNightlyVnd: toPositiveNumber(raw.estimatedNightlyVnd ?? raw.priceVnd, 0),
        ...coords, ...media,
        propertyType: cleanText(raw.propertyType) || 'hotel',
        hasFreeCancellation: Boolean(raw.freeCancellation ?? raw.hasFreeCancellation),
        hasBreakfastIncluded: Boolean(raw.breakfastIncluded ?? raw.hasBreakfastIncluded),
        hasPool: Boolean(raw.hasPool),
        isNearBeach: Boolean(raw.nearBeach ?? raw.isNearBeach),
        hasBidet: Boolean(raw.hasBidet),
        bookingUrl: bookingRaw && SAFE_URL_RE.test(bookingRaw) ? bookingRaw : undefined,
        verifiedSource: cleanText(raw.verifiedSource) || undefined
    };
}

function sanitizePlace(rawVal: unknown, idx: number, defaultCategory: 'food' | 'play'): NotebookPlaceRecord | null {
    const raw = asObj(rawVal);
    if (!raw) return null;
    const name = toBilingualText(raw.name);
    if (!name.vi && !name.en) return null;
    const rawCat = cleanText(raw.category).toLowerCase();
    const category: 'food' | 'play' = (rawCat === 'food' || rawCat === 'dining' || rawCat === 'restaurant' || rawCat === 'cafe')
        ? 'food' : (rawCat === 'play' || rawCat === 'attraction' || rawCat === 'activity' ? 'play' : defaultCategory);
    const rawSub = cleanText(raw.subCategory).toLowerCase();
    const subCategory = category === 'food'
        ? (FOOD_SUBS.has(rawSub as FoodSubCategory) ? (rawSub as FoodSubCategory) : undefined)
        : (PLAY_SUBS.has(rawSub as PlaySubCategory) ? (rawSub as PlaySubCategory) : undefined);
    const sigItems = toBilingualList(raw.signatureItems ?? raw.tags);
    const sigMain = toBilingualText(raw.signature);
    if (sigMain.vi && !sigItems.vi?.includes(sigMain.vi)) sigItems.vi = [sigMain.vi, ...(sigItems.vi || [])];
    if (sigMain.en && !sigItems.en?.includes(sigMain.en)) sigItems.en = [sigMain.en, ...(sigItems.en || [])];
    const rawPeriod = cleanText(raw.recommendedPeriod).toLowerCase();
    const recommendedPeriod = (PERIODS.has(rawPeriod) ? rawPeriod : (category === 'food' ? 'lunch' : 'morning')) as NotebookPlaceRecord['recommendedPeriod'];
    const rawRating = Number(raw.rating);
    return {
        id: cleanText(raw.id) || makeFallbackId(category === 'food' ? 'nb-food' : 'nb-act', name.en || name.vi || '', idx),
        category, subCategory, name, area: toBilingualText(raw.area), address: toBilingualText(raw.address),
        description: toBilingualText(raw.description ?? raw.highlight),
        signatureItems: sigItems, transportHint: toBilingualText(raw.transportHint),
        priceVnd: toPositiveNumber(raw.priceVnd, 0),
        openingHours: cleanText(raw.openingHours ?? raw.openHours) || (category === 'food' ? '07:00-22:00' : '08:00-18:00'),
        durationMin: Math.max(15, toPositiveNumber(raw.durationMin, category === 'food' ? 60 : 90)),
        recommendedPeriod, ...parseCoords(raw), ...parseImages(raw),
        rating: Number.isFinite(rawRating) && rawRating > 0 ? Math.min(5, rawRating) : undefined,
        verifiedSource: cleanText(raw.verifiedSource) || undefined
    };
}

function collectSources(rawSources: unknown): TripCitation[] {
    if (!Array.isArray(rawSources)) return [];
    const out: TripCitation[] = [];
    for (const s of rawSources) {
        const obj = asObj(s);
        if (!obj) continue;
        const title = cleanText(obj.title);
        const urlRaw = cleanText(obj.url);
        if (!title) continue;
        out.push({ title, url: SAFE_URL_RE.test(urlRaw) ? urlRaw : '#', source: cleanText(obj.source) || 'NotebookLM' });
    }
    return out;
}

export function validateAndSanitizeNotebookJson(rawInput: string, activeScope: NotebookScope = 'all'): NotebookValidationReport {
    const emptyCounts = { flights: 0, returnFlights: 0, hotels: 0, foods: 0, activities: 0, totalValid: 0, skippedCount: 0 };
    const sourceText = String(rawInput || '');
    if (sourceText.length > MAX_IMPORT_JSON_CHARS) {
        return { isValid: false, hasStrippedFence: false, errors: ['JSON input exceeds the 2,000,000-character safety limit.'], warnings: [], counts: emptyCounts, bundle: null };
    }
    if (hasBinaryContent(sourceText)) {
        return { isValid: false, hasStrippedFence: false, errors: ['Binary or non-UTF8 file content is not allowed.'], warnings: [], counts: emptyCounts, bundle: null };
    }
    const { jsonText, hasStrippedFence } = extractJsonText(sourceText);
    if (!jsonText) return { isValid: false, hasStrippedFence: false, errors: ['Empty JSON input.'], warnings: [], counts: emptyCounts, bundle: null };

    let parsed: unknown;
    try {
        parsed = JSON.parse(jsonText);
    } catch (err) {
        return { isValid: false, hasStrippedFence, errors: [`Invalid JSON syntax: ${err instanceof Error ? err.message : String(err)}`], warnings: [], counts: emptyCounts, bundle: null };
    }

    const bundle: NotebookParsedBundle = { flights: [], returnFlights: [], hotels: [], foods: [], activities: [], sources: [] };
    let skippedCount = 0;
    let cappedFlights = 0;
    let cappedHotels = 0;
    let cappedPlaces = 0;
    const warnings: string[] = [];
    const pushFlight = (rec: NotebookFlightRecord | null, target: NotebookFlightRecord[], idx: number, label: string) => {
        if (!rec) { skippedCount++; warnings.push(`Skipped invalid ${label} #${idx + 1}.`); return; }
        if (bundle.flights.length + bundle.returnFlights.length >= MAX_IMPORT_FLIGHTS) { skippedCount++; cappedFlights++; return; }
        target.push(rec);
    };
    const pushHotel = (rec: NotebookHotelRecord | null, idx: number) => {
        if (!rec) { skippedCount++; warnings.push(`Skipped invalid hotel #${idx + 1}.`); return; }
        if (bundle.hotels.length >= MAX_IMPORT_HOTELS) { skippedCount++; cappedHotels++; return; }
        bundle.hotels.push(rec);
    };
    const pushPlace = (rec: NotebookPlaceRecord | null, target: NotebookPlaceRecord[], idx: number, label: string) => {
        if (!rec) { skippedCount++; warnings.push(`Skipped invalid ${label} #${idx + 1}.`); return; }
        if (bundle.foods.length + bundle.activities.length >= MAX_IMPORT_PLACES) { skippedCount++; cappedPlaces++; return; }
        target.push(rec);
    };

    if (Array.isArray(parsed)) {
        if (activeScope === 'flights') parsed.forEach((v, i) => pushFlight(sanitizeFlight(v, i, 'outbound'), bundle.flights, i, 'flight'));
        else if (activeScope === 'hotels') parsed.forEach((v, i) => pushHotel(sanitizeHotel(v, i), i));
        else if (activeScope === 'foods') parsed.forEach((v, i) => pushPlace(sanitizePlace(v, i, 'food'), bundle.foods, i, 'food'));
        else if (activeScope === 'activities') parsed.forEach((v, i) => pushPlace(sanitizePlace(v, i, 'play'), bundle.activities, i, 'activity'));
        else if (activeScope === 'food_play') parsed.forEach((v, i) => {
            const p = sanitizePlace(v, i, 'play');
            pushPlace(p, p?.category === 'food' ? bundle.foods : bundle.activities, i, 'place');
        });
        else parsed.forEach((v, i) => {
            const p = sanitizePlace(v, i, 'play');
            pushPlace(p, p?.category === 'food' ? bundle.foods : bundle.activities, i, 'place');
        });
    } else {
        const root = asObj(parsed);
        if (!root) return { isValid: false, hasStrippedFence, errors: ['JSON root must be an object or array.'], warnings: [], counts: emptyCounts, bundle: null };
        if (Array.isArray(root.flights)) root.flights.forEach((v, i) => pushFlight(sanitizeFlight(v, i, 'outbound'), bundle.flights, i, 'flight'));
        if (Array.isArray(root.returnFlights)) root.returnFlights.forEach((v, i) => pushFlight(sanitizeFlight(v, i, 'return'), bundle.returnFlights, i, 'return flight'));
        if (Array.isArray(root.hotels)) root.hotels.forEach((v, i) => pushHotel(sanitizeHotel(v, i), i));
        const rawFoods = root.foods ?? root.dining;
        if (Array.isArray(rawFoods)) rawFoods.forEach((v, i) => pushPlace(sanitizePlace(v, i, 'food'), bundle.foods, i, 'food'));
        const rawActs = root.activities ?? root.attractions;
        if (Array.isArray(rawActs)) rawActs.forEach((v, i) => pushPlace(sanitizePlace(v, i, 'play'), bundle.activities, i, 'activity'));
        if (Array.isArray(root.places)) root.places.forEach((v, i) => {
            const p = sanitizePlace(v, i, 'play');
            pushPlace(p, p?.category === 'food' ? bundle.foods : bundle.activities, i, 'place');
        });
        bundle.sources = collectSources(root.sources);
    }

    if (cappedFlights > 0) warnings.push(`Flight limit reached (max ${MAX_IMPORT_FLIGHTS}): skipped ${cappedFlights} extra record(s).`);
    if (cappedHotels > 0) warnings.push(`Hotel limit reached (max ${MAX_IMPORT_HOTELS}): skipped ${cappedHotels} extra record(s).`);
    if (cappedPlaces > 0) warnings.push(`Place limit reached (max ${MAX_IMPORT_PLACES}): skipped ${cappedPlaces} extra record(s).`);
    const totalValid = bundle.flights.length + bundle.returnFlights.length + bundle.hotels.length + bundle.foods.length + bundle.activities.length;
    const missingCoords = [...bundle.hotels, ...bundle.foods, ...bundle.activities].filter(item => !item.hasValidCoords).length;
    if (missingCoords > 0) warnings.push(`${missingCoords} item(s) missing valid coordinates (will auto-locate on import).`);
    const counts = { flights: bundle.flights.length, returnFlights: bundle.returnFlights.length, hotels: bundle.hotels.length, foods: bundle.foods.length, activities: bundle.activities.length, totalValid, skippedCount };
    return { isValid: totalValid > 0, hasStrippedFence, errors: totalValid > 0 ? [] : ['No valid flights, hotels, foods, or activities found in JSON.'], warnings, counts, bundle: totalValid > 0 ? bundle : null };
}
