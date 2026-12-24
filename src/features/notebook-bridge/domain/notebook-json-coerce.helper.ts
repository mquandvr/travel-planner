import type { BilingualMap, FoodSubCategory, PlaySubCategory } from '../../../core';
import type {
    NotebookItineraryBlockRecord,
    NotebookItineraryDayRecord,
    NotebookItineraryStopRecord,
    NotebookRecommendedPeriod
} from './notebook-schema.types';

export const SAFE_URL_RE = /^https?:\/\/[^\s"'<>]+$/i;
export const CLOCK_HHMM_RE = /^([01]?\d|2[0-3]):([0-5]\d)$/;
export type RawObject = Record<string, unknown>;

const VALID_FOOD_SUBS = new Set<FoodSubCategory>(['specialty', 'restaurant', 'cafe']);
const VALID_PLAY_SUBS = new Set<PlaySubCategory>(['sightseeing', 'entertainment', 'culture']);
const VALID_PERIODS = new Set<NotebookRecommendedPeriod>(['morning', 'lunch', 'afternoon', 'dinner', 'evening']);
const VALID_STOP_CATS = new Set(['airport', 'station', 'hotel', 'food', 'play']);

export function normalizeClockTime(val: unknown): string | undefined {
    const raw = cleanText(val);
    const match = CLOCK_HHMM_RE.exec(raw);
    if (!match) return undefined;
    return `${match[1].padStart(2, '0')}:${match[2]}`;
}

function addMinutesToClock(startTime: string, durationMin: number): string {
    const match = CLOCK_HHMM_RE.exec(startTime);
    if (!match) return startTime;
    const total = (Number(match[1]) * 60 + Number(match[2]) + Math.max(0, Math.round(durationMin))) % (24 * 60);
    const hh = String(Math.floor(total / 60)).padStart(2, '0');
    const mm = String(total % 60).padStart(2, '0');
    return `${hh}:${mm}`;
}

export function sanitizeSafeUrl(val: unknown): string | undefined {
    const raw = cleanText(val);
    return raw && SAFE_URL_RE.test(raw) ? raw : undefined;
}

export function asObject(val: unknown): RawObject | null {
    return val && typeof val === 'object' && !Array.isArray(val) ? (val as RawObject) : null;
}

export function cleanText(val: unknown): string {
    return typeof val === 'string' ? val.trim() : (typeof val === 'number' && Number.isFinite(val) ? String(val) : '');
}

export function toBilingualText(val: unknown, fallback = ''): BilingualMap<string> {
    const obj = asObject(val);
    if (obj) {
        const vi = cleanText(obj.vi) || cleanText(obj.en) || fallback;
        const en = cleanText(obj.en) || cleanText(obj.vi) || fallback;
        return { vi, en };
    }
    const text = cleanText(val) || fallback;
    return { vi: text, en: text };
}

export function toBilingualList(val: unknown): BilingualMap<string[]> {
    const toStrings = (arr: unknown): string[] => Array.isArray(arr) ? arr.map(cleanText).filter(Boolean) : [];
    const obj = asObject(val);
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

export function toPositiveNumber(val: unknown, fallback = 0): number {
    if (typeof val === 'number' && Number.isFinite(val)) return Math.max(0, Math.round(val));
    if (typeof val === 'string') {
        const digits = val.replace(/[^\d.-]/g, '');
        const parsed = Number(digits);
        if (Number.isFinite(parsed)) return Math.max(0, Math.round(parsed));
    }
    return fallback;
}

export function parseOptionalCoord(val: unknown, min: number, max: number): number | undefined {
    if (val === undefined || val === null || val === '') return undefined;
    const n = Number(val);
    return Number.isFinite(n) && n >= min && n <= max ? n : undefined;
}

export function parseCoords(raw: RawObject): { lat?: number; lng?: number; hasValidCoords: boolean } {
    const lat = raw.lat !== undefined && raw.lat !== '' ? Number(raw.lat) : NaN;
    const rawLng = raw.lng !== undefined ? raw.lng : raw.lon;
    const lng = rawLng !== undefined && rawLng !== '' ? Number(rawLng) : NaN;
    const isValid = Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180 && (Math.abs(lat) > 0.001 || Math.abs(lng) > 0.001);
    return isValid ? { lat, lng, hasValidCoords: true } : { hasValidCoords: false };
}

const PLACEHOLDER_IMAGE_RE = /\/thumb\/example\//i;

export function parseImages(raw: RawObject): { imageUrl?: string; images?: string[]; imageUrls?: string[]; hasValidImage: boolean } {
    const list: string[] = [];
    const seen = new Set<string>();
    const pushUrl = (candidate: unknown) => {
        const clean = cleanText(candidate);
        if (clean && SAFE_URL_RE.test(clean) && !PLACEHOLDER_IMAGE_RE.test(clean) && !seen.has(clean)) { seen.add(clean); list.push(clean); }
    };
    if (Array.isArray(raw.imageUrls)) raw.imageUrls.forEach(pushUrl);
    else if (typeof raw.imageUrls === 'string') pushUrl(raw.imageUrls);
    if (Array.isArray(raw.images)) raw.images.forEach(pushUrl);
    pushUrl(raw.imageUrl);
    return list.length > 0 ? { imageUrl: list[0], images: list, imageUrls: list, hasValidImage: true } : { imageUrls: [], hasValidImage: false };
}

export function makeFallbackId(prefix: string, seed: string, idx: number): string {
    const slug = seed.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 28) || 'item';
    return `${prefix}-${slug}-${idx + 1}`;
}

function normalizeStopCategory(rawCat: string): 'airport' | 'station' | 'hotel' | 'food' | 'play' {
    const low = rawCat.toLowerCase();
    if (low === 'dining' || low === 'restaurant' || low === 'cafe' || low === 'food') return 'food';
    if (low === 'activity' || low === 'attraction' || low === 'play') return 'play';
    if (VALID_STOP_CATS.has(low)) return low as 'airport' | 'station' | 'hotel' | 'food' | 'play';
    return 'play';
}

function stopToMirrorBlock(stop: NotebookItineraryStopRecord): NotebookItineraryBlockRecord {
    return {
        period: stop.period,
        time: stop.startTime,
        startTime: stop.startTime,
        endTime: stop.endTime,
        placeId: stop.refItemId || stop.id,
        place: stop.name,
        category: stop.category,
        durationMin: stop.durationMin,
        bufferMin: stop.bufferMin,
        transportHint: stop.transportHint,
        travelNote: stop.travelNote,
        estimatedCostVnd: stop.priceVnd,
        detail: stop.description,
        sourceLink: stop.sourceLink,
        imageUrl: stop.imageUrl,
        imageUrls: stop.imageUrls,
        verifiedSource: stop.verifiedSource,
        dataOrigin: stop.dataOrigin
    };
}

export interface SanitizedItineraryResult {
    days: NotebookItineraryDayRecord[];
    warnings: string[];
    stopCount: number;
}

export function sanitizeItineraryDaysWithWarnings(rawDays: unknown): SanitizedItineraryResult {
    if (!Array.isArray(rawDays)) return { days: [], warnings: [], stopCount: 0 };
    const warnings: string[] = [];
    const out: NotebookItineraryDayRecord[] = [];
    let stopCount = 0;

    for (let i = 0; i < rawDays.length; i++) {
        const dayObj = asObject(rawDays[i]);
        if (!dayObj) continue;
        const dayNum = Math.max(1, toPositiveNumber(dayObj.dayNumber ?? dayObj.day, i + 1));
        const dayTitle = toBilingualText(dayObj.dayTitle ?? dayObj.title, `Day ${dayNum}`);
        const dateStr = cleanText(dayObj.date) || undefined;
        const stopsRaw = Array.isArray(dayObj.stops) ? dayObj.stops : null;
        const blocksRaw = Array.isArray(dayObj.blocks) ? dayObj.blocks : null;

        const stops: NotebookItineraryStopRecord[] = [];
        const blocks: NotebookItineraryBlockRecord[] = [];

        if (stopsRaw) {
            for (let j = 0; j < stopsRaw.length; j++) {
                const s = asObject(stopsRaw[j]);
                if (!s) continue;
                const name = toBilingualText(s.name ?? s.place);
                if (!name.vi && !name.en) continue;
                const category = normalizeStopCategory(cleanText(s.category));
                const rawSub = cleanText(s.subCategory).toLowerCase();
                const subCategory = category === 'food'
                    ? (VALID_FOOD_SUBS.has(rawSub as FoodSubCategory) ? (rawSub as FoodSubCategory) : undefined)
                    : (category === 'play' && VALID_PLAY_SUBS.has(rawSub as PlaySubCategory) ? (rawSub as PlaySubCategory) : undefined);
                const rawPeriod = cleanText(s.period).toLowerCase();
                const period: NotebookRecommendedPeriod = VALID_PERIODS.has(rawPeriod as NotebookRecommendedPeriod)
                    ? (rawPeriod as NotebookRecommendedPeriod)
                    : (category === 'food' ? 'lunch' : 'morning');
                const durationMin = Math.max(15, toPositiveNumber(s.durationMin, category === 'food' ? 60 : 90));
                const bufferMin = Math.max(0, toPositiveNumber(s.bufferMin, 15));
                const parsedStart = normalizeClockTime(s.startTime ?? s.time);
                const startTime = parsedStart || '08:00';
                if (!parsedStart && (s.startTime !== undefined || s.time !== undefined)) {
                    warnings.push(`Day ${dayNum} stop #${j + 1}: invalid startTime, defaulted to 08:00.`);
                }
                const parsedEnd = normalizeClockTime(s.endTime);
                const endTime = parsedEnd || addMinutesToClock(startTime, durationMin);
                if (!parsedEnd && s.endTime !== undefined && cleanText(s.endTime) !== '') {
                    warnings.push(`Day ${dayNum} stop #${j + 1}: invalid endTime, computed from durationMin.`);
                }
                const rawSourceLink = cleanText(s.sourceLink);
                const sourceLink = sanitizeSafeUrl(rawSourceLink);
                if (rawSourceLink && !sourceLink) {
                    warnings.push(`Day ${dayNum} stop #${j + 1}: dropped invalid sourceLink.`);
                }
                const sigItems = toBilingualList(s.signatureItems ?? s.tags);
                const sigMain = toBilingualText(s.signature);
                if (sigMain.vi && !sigItems.vi?.includes(sigMain.vi)) sigItems.vi = [sigMain.vi, ...(sigItems.vi || [])];
                if (sigMain.en && !sigItems.en?.includes(sigMain.en)) sigItems.en = [sigMain.en, ...(sigItems.en || [])];
                const amenitiesParsed = s.amenities ? toBilingualList(s.amenities) : undefined;
                const amenities = amenitiesParsed && (amenitiesParsed.vi?.length || amenitiesParsed.en?.length) ? amenitiesParsed : undefined;
                const rawRating = Number(s.rating);
                const stop: NotebookItineraryStopRecord = {
                    id: cleanText(s.id) || makeFallbackId(`nb-stop-d${dayNum}`, name.en || name.vi || '', j),
                    refItemId: cleanText(s.refItemId ?? s.placeId) || undefined,
                    category, subCategory, period, startTime, endTime, durationMin, bufferMin,
                    dataOrigin: cleanText(s.dataOrigin) || undefined,
                    name, area: toBilingualText(s.area), address: toBilingualText(s.address),
                    description: toBilingualText(s.description ?? s.detail),
                    signature: sigMain.vi || sigMain.en ? sigMain : undefined,
                    signatureItems: sigItems, amenities,
                    transportHint: toBilingualText(s.transportHint),
                    travelNote: s.travelNote ? toBilingualText(s.travelNote) : undefined,
                    rating: Number.isFinite(rawRating) && rawRating > 0 ? Math.min(5, rawRating) : undefined,
                    priceVnd: toPositiveNumber(s.priceVnd ?? s.estimatedCostVnd, 0),
                    openingHours: cleanText(s.openingHours ?? s.openHours),
                    ...parseCoords(s), ...parseImages(s),
                    sourceLink, verifiedSource: cleanText(s.verifiedSource) || undefined
                };
                stops.push(stop);
                blocks.push(stopToMirrorBlock(stop));
                stopCount++;
            }
        } else if (blocksRaw) {
            for (const blk of blocksRaw) {
                const b = asObject(blk);
                if (!b) continue;
                const place = toBilingualText(b.place ?? b.name);
                if (!place.vi && !place.en) continue;
                const rawCat = cleanText(b.category).toLowerCase();
                const startTime = normalizeClockTime(b.startTime ?? b.time) || '08:00';
                const endTime = normalizeClockTime(b.endTime);
                const media = parseImages(b);
                const sourceLink = sanitizeSafeUrl(b.sourceLink);
                blocks.push({
                    period: cleanText(b.period) || 'morning',
                    time: startTime,
                    startTime,
                    endTime,
                    placeId: cleanText(b.placeId) || undefined,
                    place,
                    category: VALID_STOP_CATS.has(rawCat) ? (rawCat as NotebookItineraryBlockRecord['category']) : undefined,
                    durationMin: b.durationMin !== undefined ? Math.max(15, toPositiveNumber(b.durationMin, 60)) : undefined,
                    bufferMin: b.bufferMin !== undefined ? Math.max(0, toPositiveNumber(b.bufferMin, 15)) : undefined,
                    transportHint: b.transportHint ? toBilingualText(b.transportHint) : undefined,
                    travelNote: b.travelNote ? toBilingualText(b.travelNote) : undefined,
                    estimatedCostVnd: b.estimatedCostVnd !== undefined ? toPositiveNumber(b.estimatedCostVnd, 0) : undefined,
                    detail: b.detail ? toBilingualText(b.detail) : undefined,
                    sourceLink,
                    imageUrl: media.imageUrl,
                    imageUrls: media.imageUrls,
                    verifiedSource: cleanText(b.verifiedSource) || undefined,
                    dataOrigin: cleanText(b.dataOrigin) || undefined
                });
                stopCount++;
            }
        }

        out.push({ day: dayNum, dayNumber: dayNum, date: dateStr, title: dayTitle, dayTitle, blocks, stops });
    }
    return { days: out, warnings, stopCount };
}

export function sanitizeItineraryDays(rawDays: unknown): NotebookItineraryDayRecord[] {
    return sanitizeItineraryDaysWithWarnings(rawDays).days;
}
