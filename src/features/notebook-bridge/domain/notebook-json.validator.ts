import { formatPlaceTitle, type FoodSubCategory, type PlaySubCategory, type TripCitation } from '../../../core';
import {
    MAX_IMPORT_FLIGHTS, MAX_IMPORT_HOTELS, MAX_IMPORT_JSON_CHARS, MAX_IMPORT_PLACES, hasBinaryContent
} from './notebook-import-guards.helper';
import {
    SAFE_URL_RE, asObject, cleanText, makeFallbackId, parseCoords, parseImages,
    sanitizeItineraryDaysWithWarnings, sanitizeSafeUrl, toBilingualList, toBilingualText, toPositiveNumber
} from './notebook-json-coerce.helper';
import { sanitizeTransportRecord } from './notebook-transport.sanitizer';
import type {
    NotebookFlightRecord, NotebookHotelRecord, NotebookParsedBundle,
    NotebookPlaceRecord, NotebookRecommendedPeriod, NotebookScope, NotebookValidationReport
} from './notebook-schema.types';

const FOOD_SUBS = new Set<FoodSubCategory>(['specialty', 'restaurant', 'cafe']);
const PLAY_SUBS = new Set<PlaySubCategory>(['sightseeing', 'entertainment', 'culture']);
const PERIODS = new Set<NotebookRecommendedPeriod>(['morning', 'lunch', 'afternoon', 'dinner', 'evening']);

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

function sanitizeHotel(rawVal: unknown, idx: number): NotebookHotelRecord | null {
    const raw = asObject(rawVal);
    if (!raw) return null;
    const rawName = toBilingualText(raw.name);
    const name = { vi: formatPlaceTitle(rawName.vi), en: formatPlaceTitle(rawName.en) };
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
    const raw = asObject(rawVal);
    if (!raw) return null;
    const rawName = toBilingualText(raw.name);
    const name = { vi: formatPlaceTitle(rawName.vi), en: formatPlaceTitle(rawName.en) };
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
    const amenitiesParsed = raw.amenities || raw.highlights ? toBilingualList(raw.amenities ?? raw.highlights) : undefined;
    const amenities = amenitiesParsed && (amenitiesParsed.vi?.length || amenitiesParsed.en?.length) ? amenitiesParsed : undefined;
    const signature = sigMain.vi || sigMain.en ? sigMain : undefined;
    const rawPeriod = cleanText(raw.recommendedPeriod).toLowerCase();
    const recommendedPeriod: NotebookRecommendedPeriod = PERIODS.has(rawPeriod as NotebookRecommendedPeriod)
        ? (rawPeriod as NotebookRecommendedPeriod)
        : (category === 'food' ? 'lunch' : 'morning');
    const rawRating = Number(raw.rating);
    return {
        id: cleanText(raw.id) || makeFallbackId(category === 'food' ? 'nb-food' : 'nb-act', name.en || name.vi || '', idx),
        category, subCategory, name, area: toBilingualText(raw.area), address: toBilingualText(raw.address),
        description: toBilingualText(raw.description ?? raw.highlight),
        amenities, signature,
        signatureItems: sigItems, transportHint: toBilingualText(raw.transportHint),
        priceVnd: toPositiveNumber(raw.priceVnd, 0),
        openingHours: cleanText(raw.openingHours ?? raw.openHours) || (category === 'food' ? '07:00-22:00' : '08:00-18:00'),
        durationMin: Math.max(15, toPositiveNumber(raw.durationMin, category === 'food' ? 60 : 90)),
        recommendedPeriod, ...parseCoords(raw), ...parseImages(raw),
        rating: Number.isFinite(rawRating) && rawRating > 0 ? Math.min(5, rawRating) : undefined,
        sourceLink: sanitizeSafeUrl(raw.sourceLink),
        verifiedSource: cleanText(raw.verifiedSource) || undefined
    };
}

function collectSources(rawSources: unknown): TripCitation[] {
    if (!Array.isArray(rawSources)) return [];
    const out: TripCitation[] = [];
    for (const s of rawSources) {
        const obj = asObject(s);
        if (!obj) continue;
        const title = cleanText(obj.title);
        const urlRaw = cleanText(obj.url);
        if (!title) continue;
        out.push({ title, url: SAFE_URL_RE.test(urlRaw) ? urlRaw : '#', source: cleanText(obj.source) || 'NotebookLM' });
    }
    return out;
}

export function validateAndSanitizeNotebookJson(rawInput: string, activeScope: NotebookScope = 'all'): NotebookValidationReport {
    const emptyCounts = { flights: 0, returnFlights: 0, trains: 0, returnTrains: 0, hotels: 0, foods: 0, activities: 0, itineraryDays: 0, itineraryStops: 0, totalValid: 0, skippedCount: 0 };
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

    const bundle: NotebookParsedBundle = { flights: [], returnFlights: [], trains: [], returnTrains: [], hotels: [], foods: [], activities: [], itineraryDays: [], sources: [] };
    let skippedCount = 0;
    let cappedFlights = 0;
    let cappedHotels = 0;
    let cappedPlaces = 0;
    let itineraryStopCount = 0;
    const warnings: string[] = [];
    const pushTransport = (rec: NotebookFlightRecord | null, idx: number, label: string) => {
        if (!rec) { skippedCount++; warnings.push(`Skipped invalid ${label} #${idx + 1}.`); return; }
        const totalTransport = bundle.flights.length + bundle.returnFlights.length + bundle.trains.length + bundle.returnTrains.length;
        if (totalTransport >= MAX_IMPORT_FLIGHTS) { skippedCount++; cappedFlights++; return; }
        if (rec.mode === 'train') {
            (rec.leg === 'return' ? bundle.returnTrains : bundle.trains).push(rec);
        } else {
            (rec.leg === 'return' ? bundle.returnFlights : bundle.flights).push(rec);
        }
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
        if (activeScope === 'flights') parsed.forEach((v, i) => pushTransport(sanitizeTransportRecord(v, i, 'outbound', 'flight'), i, 'transport'));
        else if (activeScope === 'hotels') parsed.forEach((v, i) => pushHotel(sanitizeHotel(v, i), i));
        else if (activeScope === 'foods') parsed.forEach((v, i) => pushPlace(sanitizePlace(v, i, 'food'), bundle.foods, i, 'food'));
        else if (activeScope === 'activities') parsed.forEach((v, i) => pushPlace(sanitizePlace(v, i, 'play'), bundle.activities, i, 'activity'));
        else parsed.forEach((v, i) => {
            const p = sanitizePlace(v, i, 'play');
            pushPlace(p, p?.category === 'food' ? bundle.foods : bundle.activities, i, 'place');
        });
    } else {
        const root = asObject(parsed);
        if (!root) return { isValid: false, hasStrippedFence, errors: ['JSON root must be an object or array.'], warnings: [], counts: emptyCounts, bundle: null };
        if (Array.isArray(root.flights)) root.flights.forEach((v, i) => pushTransport(sanitizeTransportRecord(v, i, 'outbound', 'flight'), i, 'flight'));
        if (Array.isArray(root.returnFlights)) root.returnFlights.forEach((v, i) => pushTransport(sanitizeTransportRecord(v, i, 'return', 'flight'), i, 'return flight'));
        if (Array.isArray(root.trains)) root.trains.forEach((v, i) => pushTransport(sanitizeTransportRecord(v, i, 'outbound', 'train'), i, 'train'));
        if (Array.isArray(root.returnTrains)) root.returnTrains.forEach((v, i) => pushTransport(sanitizeTransportRecord(v, i, 'return', 'train'), i, 'return train'));
        if (Array.isArray(root.transports)) root.transports.forEach((v, i) => pushTransport(sanitizeTransportRecord(v, i, 'outbound', 'flight'), i, 'transport'));
        if (Array.isArray(root.hotels)) root.hotels.forEach((v, i) => pushHotel(sanitizeHotel(v, i), i));
        const rawFoods = root.foods ?? root.food ?? root.dining;
        if (Array.isArray(rawFoods)) rawFoods.forEach((v, i) => pushPlace(sanitizePlace(v, i, 'food'), bundle.foods, i, 'food'));
        const rawActs = root.activities ?? root.attractions;
        if (Array.isArray(rawActs)) rawActs.forEach((v, i) => pushPlace(sanitizePlace(v, i, 'play'), bundle.activities, i, 'activity'));
        if (Array.isArray(root.places)) root.places.forEach((v, i) => {
            const p = sanitizePlace(v, i, 'play');
            pushPlace(p, p?.category === 'food' ? bundle.foods : bundle.activities, i, 'place');
        });
        const itinResult = sanitizeItineraryDaysWithWarnings(root.itineraryDays);
        bundle.itineraryDays = itinResult.days;
        itineraryStopCount = itinResult.stopCount;
        if (itinResult.warnings.length > 0) warnings.push(...itinResult.warnings);
        bundle.sources = collectSources(root.sources);
    }

    if (cappedFlights > 0) warnings.push(`Transport limit reached (max ${MAX_IMPORT_FLIGHTS}): skipped ${cappedFlights} extra record(s).`);
    if (cappedHotels > 0) warnings.push(`Hotel limit reached (max ${MAX_IMPORT_HOTELS}): skipped ${cappedHotels} extra record(s).`);
    if (cappedPlaces > 0) warnings.push(`Place limit reached (max ${MAX_IMPORT_PLACES}): skipped ${cappedPlaces} extra record(s).`);
    const totalValid = bundle.flights.length + bundle.returnFlights.length + bundle.trains.length + bundle.returnTrains.length + bundle.hotels.length + bundle.foods.length + bundle.activities.length;
    const missingCoords = [...bundle.hotels, ...bundle.foods, ...bundle.activities].filter(item => !item.hasValidCoords).length;
    if (missingCoords > 0) warnings.push(`${missingCoords} item(s) missing valid coordinates (will auto-locate on import).`);
    const counts = {
        flights: bundle.flights.length,
        returnFlights: bundle.returnFlights.length,
        trains: bundle.trains.length,
        returnTrains: bundle.returnTrains.length,
        hotels: bundle.hotels.length,
        foods: bundle.foods.length,
        activities: bundle.activities.length,
        itineraryDays: bundle.itineraryDays?.length || 0,
        itineraryStops: itineraryStopCount,
        totalValid,
        skippedCount
    };
    const isValid = totalValid > 0 || itineraryStopCount > 0;
    return { isValid, hasStrippedFence, errors: isValid ? [] : ['No valid flights, trains, hotels, foods, activities, or itineraryDays found in JSON.'], warnings, counts, bundle: isValid ? bundle : null };
}
