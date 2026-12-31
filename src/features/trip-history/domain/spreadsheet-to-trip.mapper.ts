import type {
    HotelOption,
    ItineraryBlock,
    ItineraryDay,
    LangCode,
    PlaceCategory,
    TripPlace,
    TripPlan
} from '../../../core';
import { parseCsvRows, splitCsvIntoSections, type SpreadsheetSectionKey } from './csv-reader';
import {
    parseBudgetSheetRows,
    parseChecklistSheetRows,
    parseDiningSheetRows,
    parsePackingSheetRows,
    parseVndAmountFromText
} from './spreadsheet-budget.helper';
import { resolveSpreadsheetPlaceCoords } from './spreadsheet-coords.helper';
import type { ParsedSpreadsheetSheet } from './xlsx-reader';

export interface SpreadsheetImportPreview {
    trip: TripPlan;
    dayCount: number;
    blockCount: number;
    diningCount: number;
    checklistCount: number;
    packingCount: number;
    bookedTotalVnd: number;
    estimatedTotalVnd: number;
}

export interface SpreadsheetImportResult {
    isOk: boolean;
    preview?: SpreadsheetImportPreview;
    errorKey?: string;
}

function classifySheetName(name: string): SpreadsheetSectionKey | null {
    const n = String(name || '').trim().toLowerCase();
    if (/lịch trình|lich trinh|itinerary|day-by-day|1_lich/.test(n)) return 'itinerary';
    if (/quán ăn|quan an|ẩm thực|dining|2_quan/.test(n)) return 'dining';
    if (/chi phí|chi phi|ngân sách|budget|3_chi/.test(n)) return 'budget';
    if (/checklist|lưu ý|luu y|4_check/.test(n)) return 'checklist';
    if (/hành lý|hanh ly|trang phục|trang phuc|packing|5_hanh/.test(n)) return 'packing';
    return null;
}

function detectCategoryFromRow(title: string, transit: string): PlaceCategory {
    const t = title.toLowerCase();
    const tr = transit.toLowerCase();
    if (/máy bay|bay\s|sân bay|nhập cảnh|pvg|flight|airport/.test(t) || /máy bay|flight/.test(tr)) return 'airport';
    if (/ga\s|tàu cao tốc|tàu\s|metro line|di chuyển thẳng|hsr/.test(t) && !/ăn|chùa|viên|tháp|disney|phố/.test(t)) return 'station';
    if (/check-?in|check-?out|trả phòng|về ks|khách sạn|hotel/.test(t)) return 'hotel';
    if (/ăn sáng|ăn trưa|ăn tối|brunch|cà phê|coffee|mì\s|tiểu long bao|bánh bao|disneytown|quán|nhà hàng|dining|food/.test(t)) return 'food';
    return 'play';
}

function parseDateAndLunar(cell: string, defaultYear: number): { isoDate: string; lunarLabel: string } {
    const lines = String(cell || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    const first = lines[0] || '';
    const lunarLabel = lines.slice(1).join(' · ');
    const isoMatch = /(\d{4})-(\d{1,2})-(\d{1,2})/.exec(first);
    if (isoMatch) return { isoDate: `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`, lunarLabel };
    const dmyMatch = /(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?/.exec(first);
    if (dmyMatch) {
        const y = dmyMatch[3] ? Number(dmyMatch[3]) : defaultYear;
        return { isoDate: `${y}-${dmyMatch[2].padStart(2, '0')}-${dmyMatch[1].padStart(2, '0')}`, lunarLabel };
    }
    return { isoDate: '', lunarLabel };
}

function parseTimeRange(cell: string): { time: string; startTime: string; endTime?: string; durationMin: number } {
    const m = /(\d{1,2}:\d{2})(?:\s*[-–—~]\s*(\d{1,2}:\d{2}))?/.exec(String(cell || ''));
    if (!m) return { time: '09:00', startTime: '09:00', durationMin: 60 };
    const start = m[1].padStart(5, '0');
    const end = m[2] ? m[2].padStart(5, '0') : undefined;
    let durationMin = 60;
    if (end) {
        const [sh, sm] = start.split(':').map(Number);
        const [eh, em] = end.split(':').map(Number);
        const diff = (eh * 60 + em) - (sh * 60 + sm);
        if (diff > 0) durationMin = diff;
    }
    return { time: start, startTime: start, endTime: end, durationMin };
}

function periodFromTime(hhmm: string, lang: LangCode): string {
    const h = Number(hhmm.split(':')[0]);
    if (h < 11) return lang === 'en' ? 'Morning' : 'Sáng';
    if (h < 14) return lang === 'en' ? 'Lunch' : 'Trưa';
    if (h < 18) return lang === 'en' ? 'Afternoon' : 'Chiều';
    return lang === 'en' ? 'Evening' : 'Tối';
}

export function stripSpreadsheetCodeFence(rawText: string): string {
    const trimmed = String(rawText || '').trim();
    const fence = /```(?:csv|tsv|text|markdown)?\s*([\s\S]*?)```/i.exec(trimmed);
    return fence?.[1] ? fence[1].trim() : trimmed;
}

export function parseCsvTextToTripPreview(rawText: string, lang: LangCode = 'vi', fileName?: string): SpreadsheetImportResult {
    const rows = parseCsvRows(stripSpreadsheetCodeFence(rawText));
    if (rows.length < 2) return { isOk: false, errorKey: 'io.errParseSpreadsheet' };
    const sections = splitCsvIntoSections(rows);
    return parseSpreadsheetToTripPreview(sections.map(s => ({ name: s.name, rows: s.rows })), lang, fileName);
}

export function parseSpreadsheetToTripPreview(
    sheets: ParsedSpreadsheetSheet[],
    lang: LangCode = 'vi',
    fileName?: string
): SpreadsheetImportResult {
    if (!Array.isArray(sheets) || sheets.length === 0) return { isOk: false, errorKey: 'io.errParseSpreadsheet' };
    const byKey: Partial<Record<SpreadsheetSectionKey, string[][]>> = {};
    for (const sheet of sheets) {
        const key = classifySheetName(sheet.name);
        if (key && !byKey[key]) byKey[key] = sheet.rows;
    }
    if (!byKey.itinerary && sheets.length === 1) {
        for (const sec of splitCsvIntoSections(sheets[0].rows)) {
            if (!byKey[sec.sectionKey]) byKey[sec.sectionKey] = sec.rows;
        }
    }
    const itinRows = byKey.itinerary || sheets[0].rows;
    const headerBanner = itinRows.slice(0, 3).map(r => r.join(' ')).join(' ');
    const yearMatch = /\b(202\d|203\d)\b/.exec(`${headerBanner} ${fileName || ''}`);
    const defaultYear = yearMatch ? Number(yearMatch[1]) : new Date().getFullYear();
    const guestMatch = /(\d+)\s*(?:người lớn|người|khách|adults?|pax)/i.exec(headerBanner);
    const adults = guestMatch ? Math.max(1, Math.min(12, Number(guestMatch[1]))) : 2;
    const rawTitleRow = itinRows.find(r => r.filter(Boolean).length === 1 && r[0].length > 8 && !r[0].startsWith('#'));
    const customHeadline = rawTitleRow ? rawTitleRow[0].trim() : '';

    const dayMap = new Map<string, { date: string; lunarLabel: string; cities: Set<string>; blocks: ItineraryBlock[] }>();
    let lastDateKey = '';
    let blockSeed = 0;
    const places: TripPlace[] = [];
    const seenPlaceKeys = new Set<string>();

    for (const row of itinRows) {
        const col0 = String(row[0] || '').trim();
        const col1 = String(row[1] || '').trim();
        const col2 = String(row[2] || '').trim();
        const col3 = String(row[3] || '').trim();
        if (!col3 || col0.startsWith('#') || /^ngày\s*\/|^date\s*\/|^hoạt động|^activity/i.test(col0) || /^hoạt động|^activity/i.test(col3)) continue;
        if (!/\d{1,2}:\d{2}/.test(col2) && !/\d{1,2}\/\d{1,2}|\d{4}-\d{2}-\d{2}/.test(col0)) continue;

        const { isoDate, lunarLabel } = parseDateAndLunar(col0, defaultYear);
        const dayKey = isoDate || lastDateKey || `${defaultYear}-01-01`;
        lastDateKey = dayKey;
        if (!dayMap.has(dayKey)) dayMap.set(dayKey, { date: dayKey, lunarLabel, cities: new Set<string>(), blocks: [] });
        const bucket = dayMap.get(dayKey)!;
        if (lunarLabel && !bucket.lunarLabel) bucket.lunarLabel = lunarLabel;
        if (col1) bucket.cities.add(col1);

        const timing = parseTimeRange(col2);
        const transit = String(row[4] || '').trim();
        const openHours = String(row[5] || '').trim();
        const costNote = String(row[6] || '').trim();
        const tip = String(row[7] || '').trim();
        const category = detectCategoryFromRow(col3, transit);
        const unitCostVnd = parseVndAmountFromText(costNote);
        const coords = resolveSpreadsheetPlaceCoords(col3, col1, ++blockSeed, col1 || 'Thượng Hải');
        const placeId = `imp-pl-${blockSeed}`;

        bucket.blocks.push({
            period: periodFromTime(timing.time, lang),
            time: timing.time,
            startTime: timing.startTime,
            ...(timing.endTime ? { endTime: timing.endTime } : {}),
            durationMin: timing.durationMin,
            place: col3,
            city: coords.city,
            category,
            ...(category === 'food' || category === 'play' ? { placeId } : {}),
            area: col1 || coords.city,
            address: `${col3}, ${coords.city}`,
            openHours: openHours || undefined,
            estimatedCostVnd: unitCostVnd,
            costNote: costNote || undefined,
            transport: transit || '',
            lat: coords.lat,
            lng: coords.lng,
            detail: tip || transit || col3,
            tip: tip || ''
        });

        if (category === 'food' || category === 'play') {
            const pKey = `${category}:${col3.toLowerCase()}`;
            if (!seenPlaceKeys.has(pKey)) {
                seenPlaceKeys.add(pKey);
                const dayNum = Array.from(dayMap.keys()).indexOf(dayKey) + 1;
                places.push({
                    id: placeId, name: col3, city: coords.city, category,
                    address: `${col3}, ${coords.city}`, area: col1 || coords.city,
                    lat: coords.lat, lng: coords.lng, priceVnd: unitCostVnd,
                    priceNote: costNote || (lang === 'en' ? 'Free' : 'Miễn phí'),
                    highlight: tip || col3, openHours: openHours || undefined, crowdTips: tip || undefined,
                    transportHint: transit || '', durationMin: timing.durationMin,
                    recommendedPeriod: timing.time < '11:30' ? 'morning' : (timing.time < '14:00' ? 'lunch' : (timing.time < '18:00' ? 'afternoon' : 'evening')),
                    selected: true, day: dayNum, days: [dayNum]
                });
            }
        }
    }

    if (dayMap.size === 0) return { isOk: false, errorKey: 'io.errParseSpreadsheet' };

    const diningPlaces = parseDiningSheetRows(byKey.dining || [], blockSeed + 10);
    places.push(...diningPlaces);
    const budgetParsed = parseBudgetSheetRows(byKey.budget || []);
    const checklist = parseChecklistSheetRows(byKey.checklist || []);
    const packingList = parsePackingSheetRows(byKey.packing || []);

    const itinerary: ItineraryDay[] = [];
    const allCityList: string[] = [];
    let dayIdx = 0;
    for (const entry of dayMap.values()) {
        dayIdx++;
        const cityLabel = Array.from(entry.cities).filter(Boolean).pop() || '';
        for (const c of entry.cities) {
            for (const p of c.split(/\s*(?:→|->)\s*/)) {
                const trimmed = p.trim();
                if (trimmed && !allCityList.includes(trimmed)) allCityList.push(trimmed);
            }
        }
        const dayTotalVnd = entry.blocks.reduce((s, b) => s + Math.max(0, Number(b.estimatedCostVnd || 0)) * adults, 0);
        itinerary.push({
            day: dayIdx, date: entry.date,
            title: `${lang === 'en' ? 'Day' : 'Ngày'} ${dayIdx} · ${entry.date.slice(8, 10)}/${entry.date.slice(5, 7)}${cityLabel ? ` (${cityLabel})` : ''}`,
            ...(cityLabel ? { city: cityLabel } : {}),
            ...(entry.lunarLabel ? { lunarLabel: entry.lunarLabel } : {}),
            totalDistanceKm: 0, estimatedDayCostVnd: dayTotalVnd, blocks: entry.blocks
        });
    }

    const departDate = itinerary[0].date;
    const returnDate = itinerary[itinerary.length - 1].date;
    const destination = allCityList[0] || 'Thượng Hải';
    const sideCities = allCityList.slice(1).filter(c => !/tp\.?\s*hcm|hồ chí minh|ho chi minh/i.test(c));
    const origin = lang === 'en' ? 'Ho Chi Minh City' : 'TP. Hồ Chí Minh';

    const hotels: HotelOption[] = [];
    if (budgetParsed.unbookedHotelTotalVnd > 0) {
        const nightsEst = Math.max(1, itinerary.length - 1);
        const hCoords = resolveSpreadsheetPlaceCoords(budgetParsed.unbookedHotelNote, sideCities[0] || destination, 99, destination);
        hotels.push({
            id: 'imp-ht-unbooked', name: budgetParsed.unbookedHotelNote,
            city: hCoords.city, stars: '4★', area: hCoords.city, address: hCoords.city, distanceNote: '',
            rating: '8.8', ratingLabel: 'Good', roomType: 'Standard', checkInTime: '14:00', checkOutTime: '12:00',
            freeCancellation: true, breakfastIncluded: false, hasPool: false, nearBeach: false, hasBidet: true,
            estimatedNightlyVnd: Math.round(budgetParsed.unbookedHotelTotalVnd / nightsEst),
            totalEstimatedVnd: budgetParsed.unbookedHotelTotalVnd, stayNights: nightsEst,
            highlights: [], badge: lang === 'en' ? 'Estimated' : 'Dự kiến', reason: budgetParsed.unbookedHotelNote,
            bookingUrl: '', lat: hCoords.lat, lng: hCoords.lng, selected: true
        });
    }

    const bookedTotalVnd = budgetParsed.bookedCosts.reduce((s, b) => {
        const rate = b.currency === 'VND' ? 1 : budgetParsed.exchangeRates.rates[b.currency];
        return s + Math.round(b.amount * rate);
    }, 0);
    const estBlocksTotal = itinerary.reduce((s, d) => s + Number(d.estimatedDayCostVnd), 0) + budgetParsed.unbookedHotelTotalVnd;
    const grandTotal = bookedTotalVnd + estBlocksTotal;
    const nowIso = new Date().toISOString();
    const idSlug = `${destination}-${departDate}`.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 36);

    const trip: TripPlan = {
        id: `trip-imp-${idSlug}-${Date.now().toString(36)}`,
        mode: 'manual',
        createdAt: nowIso,
        updatedAt: nowIso,
        request: {
            origin, destination, ...(sideCities.length > 0 ? { sideCities } : {}),
            departDate, returnDate, days: itinerary.length, adults, children: 0,
            flightCabin: 'economy', flightTime: 'any', directOnly: false, flightNotes: '',
            hotelStars: '4', hotelRooms: 1, hotelArea: '', hotelAmenities: '', hotelBudget: 'mid',
            tripStyle: 'balanced', extraNotes: '', lang
        },
        headline: customHeadline || `${destination}${sideCities.length ? ` – ${sideCities.join(' – ')}` : ''} (${departDate.slice(8, 10)}/${departDate.slice(5, 7)} – ${returnDate.slice(8, 10)}/${returnDate.slice(5, 7)})`,
        summary: `${origin} → ${destination}${sideCities.length ? ` (${sideCities.join(', ')})` : ''} · ${itinerary.length} ${lang === 'en' ? 'days' : 'ngày'}, ${adults} ${lang === 'en' ? 'guests' : 'khách'}`,
        flights: [], hotels, places, itinerary,
        exchangeRates: budgetParsed.exchangeRates, bookedCosts: budgetParsed.bookedCosts,
        budget: { currency: 'VND', totalVnd: grandTotal, perPersonVnd: Math.round(grandTotal / adults), items: [] },
        checklist, packingList, sources: [], notebookSummary: ''
    };

    const blockCount = itinerary.reduce((s, d) => s + d.blocks.length, 0);
    return {
        isOk: true,
        preview: {
            trip, dayCount: itinerary.length, blockCount,
            diningCount: diningPlaces.length, checklistCount: checklist.length,
            packingCount: packingList.length, bookedTotalVnd, estimatedTotalVnd: estBlocksTotal
        }
    };
}
