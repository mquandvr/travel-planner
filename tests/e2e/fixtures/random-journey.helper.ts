import { expect, type Page } from '@playwright/test';
import { buildDomesticCityCatalog } from '../../../src/features/trip-form/domain/city-domestic.data';
import { buildIntlCityCatalog } from '../../../src/features/trip-form/domain/city-intl.data';
import { STORAGE_KEY } from './trip-fixtures';

export type RouteGroup = 'domestic-airport' | 'road-rail' | 'regional-asia' | 'global';

export interface SampleCity {
    name: string;
    enName: string;
    countryVi: string;
    lat: number;
    lng: number;
    hasAirport: boolean;
}

export interface SampledJourney {
    seed: number;
    routeGroup: RouteGroup;
    origin: SampleCity;
    destination: SampleCity;
    days: number;
    adults: number;
    departOffsetDays: number;
    departIso: string;
    returnIso: string;
    weatherWindow: 'forecast-near' | 'seasonal-far';
}

export interface PersistedTripAudit {
    id: string;
    request: {
        origin: string;
        destination: string;
        days: number;
        adults: number;
        children?: number;
        hotelRooms?: number;
    };
    flights?: Array<{ selected?: boolean; estimatedPriceVnd?: number }>;
    returnFlights?: Array<{ selected?: boolean; estimatedPriceVnd?: number }>;
    trains?: Array<{ selected?: boolean; estimatedPriceVnd?: number }>;
    returnTrains?: Array<{ selected?: boolean; estimatedPriceVnd?: number }>;
    hotels?: Array<{
        selected?: boolean;
        name?: string;
        address?: string;
        estimatedNightlyVnd?: number;
        totalEstimatedVnd?: number;
        lat?: number;
        lng?: number;
    }>;
    places?: Array<{
        selected?: boolean;
        category?: string;
        name?: string;
        address?: string;
        priceVnd?: number;
        days?: number[];
        lat?: number;
        lng?: number;
    }>;
    budget?: { totalVnd?: number; perPersonVnd?: number; items?: Array<{ label: string; amountVnd: number }> };
    weather?: { destination?: { city?: string; days?: unknown[]; avgMinC?: number; avgMaxC?: number } };
}

const DOMESTIC_CATALOG = buildDomesticCityCatalog();
const INTL_CATALOG = buildIntlCityCatalog();

function toSampleCity(entry: { vi: string; en: string; countryVi: string; lat: number; lng: number; hasAirport: boolean }): SampleCity {
    return { name: entry.vi, enName: entry.en, countryVi: entry.countryVi, lat: entry.lat, lng: entry.lng, hasAirport: entry.hasAirport };
}

function createSeededRng(seed: number): () => number {
    let state = (seed >>> 0) || 1;
    return () => {
        state = (state + 0x6D2B79F5) | 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function addDaysIso(baseDate: Date, offsetDays: number): string {
    const dt = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + offsetDays);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export function toDdMmYyyy(iso: string): string {
    const [y, m, d] = iso.split('-');
    return `${d}/${m}/${y}`;
}

export function sampleJourney(seed: number): SampledJourney {
    const rand = createSeededRng(seed);
    const groups: RouteGroup[] = ['domestic-airport', 'road-rail', 'regional-asia', 'global'];
    const routeGroup = groups[Math.floor(rand() * groups.length)];
    const domesticAirports = DOMESTIC_CATALOG.filter(c => c.hasAirport).map(toSampleCity);
    const originPool = domesticAirports.slice(0, 3);
    const origin = originPool[Math.floor(rand() * originPool.length)];
    const destPool = routeGroup === 'domestic-airport'
        ? domesticAirports.filter(c => c.name !== origin.name)
        : (routeGroup === 'road-rail'
            ? DOMESTIC_CATALOG.filter(c => !c.hasAirport).map(toSampleCity)
            : (routeGroup === 'regional-asia'
                ? INTL_CATALOG.filter(c => c.region === 'east-asia' || c.region === 'southeast-asia').map(toSampleCity)
                : INTL_CATALOG.filter(c => c.region === 'global').map(toSampleCity)));
    const destination = destPool[Math.floor(rand() * destPool.length)];
    const days = 3 + Math.floor(rand() * 5);
    const adults = 1 + Math.floor(rand() * 4);
    const isNear = rand() < 0.5;
    const departOffsetDays = isNear ? 3 + Math.floor(rand() * 10) : 22 + Math.floor(rand() * 30);
    const today = new Date();
    return {
        seed,
        routeGroup,
        origin,
        destination,
        days,
        adults,
        departOffsetDays,
        departIso: addDaysIso(today, departOffsetDays),
        returnIso: addDaysIso(today, departOffsetDays + days - 1),
        weatherWindow: isNear ? 'forecast-near' : 'seasonal-far'
    };
}

export function resolveDefaultJourneySeeds(baseSeed: number): Array<{ label: string; seed: number }> {
    const start = Math.max(1, Math.floor(Math.abs(baseSeed)) || 1001);
    let roadRailSeed = 0;
    let intlSeed = 0;
    for (let offset = 0; offset < 500 && (!roadRailSeed || !intlSeed); offset++) {
        const candidate = start + offset;
        const j = sampleJourney(candidate);
        if (j.origin.name === j.destination.name) continue;
        if (!roadRailSeed && j.routeGroup === 'road-rail' && !j.destination.hasAirport) {
            roadRailSeed = candidate;
        } else if (!intlSeed && (j.routeGroup === 'regional-asia' || j.routeGroup === 'global')) {
            intlSeed = candidate;
        }
    }
    return [
        { label: `road-rail seed=${roadRailSeed || 1002}`, seed: roadRailSeed || 1002 },
        { label: `intl seed=${intlSeed || 1007}`, seed: intlSeed || 1007 }
    ];
}

export function buildMockHotelsResponse(journey: SampledJourney) {
    const dest = journey.destination;
    return {
        ok: true,
        hotels: [
            {
                id: `ht-rand-${journey.seed}-1`,
                name: `${dest.enName} Grand Hotel`,
                area: `Central ${dest.name}`,
                address: `120 Central Avenue, ${dest.name}, ${dest.countryVi}`,
                stars: '4★',
                propertyType: 'Hotel',
                rating: '9.1',
                ratingLabel: 'Xuất sắc',
                estimatedNightlyVnd: 1_800_000,
                totalEstimatedVnd: 1_800_000 * Math.max(1, journey.days - 1),
                roomType: 'Deluxe King Room',
                freeCancellation: true,
                breakfastIncluded: true,
                imageUrl: 'http://127.0.0.1:3730/assets/logo.svg',
                images: ['http://127.0.0.1:3730/assets/logo.svg'],
                amenities: ['Wi-Fi miễn phí', 'Bữa sáng'],
                lat: dest.lat + 0.012,
                lng: dest.lng - 0.009,
                selected: false
            }
        ]
    };
}

export function buildMockWeatherResponse(journey: SampledJourney) {
    const baseMin = Math.abs(journey.destination.lat) > 30 ? 8 : 22;
    const baseMax = baseMin + 8;
    const days = Array.from({ length: journey.days }, (_, idx) => ({
        date: addDaysIso(new Date(`${journey.departIso}T00:00:00`), idx),
        minC: baseMin + (idx % 2),
        maxC: baseMax + (idx % 2),
        rainProb: 15,
        icon: '⛅',
        condition: 'Nắng nhẹ',
        hourly: []
    }));
    return {
        mode: journey.weatherWindow === 'forecast-near' ? 'forecast' : 'seasonal',
        destination: {
            city: journey.destination.name,
            avgMinC: baseMin,
            avgMaxC: baseMax,
            currentTempC: baseMin + 5,
            currentIcon: '⛅',
            currentCondition: 'Dễ chịu',
            days
        }
    };
}

export function hasJammedPascalCase(text: string): boolean {
    const allow = /^(iPhone|MacBook|YouTube|WiFi|Alipay|WeChat|Airbnb|TripAdvisor|InterContinental)$/i;
    return text.split(/\s+/).some(tok => /[a-z][A-Z][a-z]+[A-Z][a-z]+/.test(tok) && !allow.test(tok));
}

export function isWithinDestinationBounds(lat: number, lng: number, dest: SampleCity): boolean {
    if (Math.abs(lat) + Math.abs(lng) <= 0.01) return false;
    return Math.abs(lat - dest.lat) <= 1.5 && Math.abs(lng - dest.lng) <= 1.5;
}

export function computeExpectedBudgetVnd(trip: PersistedTripAudit): number {
    const guests = Math.max(1, (trip.request.adults || 1) + (trip.request.children || 0));
    const nights = Math.max(1, (trip.request.days || 1) - 1);
    const rooms = Math.max(1, trip.request.hotelRooms || 1);
    const pickedOut = (trip.flights || []).find(f => f.selected) || (trip.trains || []).find(t => t.selected);
    const pickedRet = (trip.returnFlights || []).find(f => f.selected) || (trip.returnTrains || []).find(t => t.selected);
    const transportTotal = Math.max(0, Number(pickedOut?.estimatedPriceVnd || 0)) + Math.max(0, Number(pickedRet?.estimatedPriceVnd || 0));
    const hotelTotal = (trip.hotels || [])
        .filter(h => h.selected)
        .reduce((sum, h) => sum + Math.max(0, Number(h.totalEstimatedVnd || (Number(h.estimatedNightlyVnd || 0) * nights * rooms) || 0)), 0);
    const placeTotal = (trip.places || [])
        .filter(p => p.selected && (p.category === 'food' || p.category === 'play'))
        .reduce((sum, p) => sum + Math.max(0, Number(p.priceVnd || 0)) * guests * Math.max(1, p.days?.length || 1), 0);
    const localTransport = (trip.budget?.items || [])
        .filter(it => /di chuyển|local transport/i.test(it.label))
        .reduce((sum, it) => sum + Math.max(0, Number(it.amountVnd || 0)), 0);
    return transportTotal + hotelTotal + placeTotal + localTransport;
}

export async function assertCleanViewport(page: Page, label: string): Promise<void> {
    const info = await page.evaluate(() => {
        const counts = new Map<string, number>();
        document.querySelectorAll<HTMLElement>('[id]').forEach(el => {
            if (el.id) counts.set(el.id, (counts.get(el.id) || 0) + 1);
        });
        const duplicateIds = Array.from(counts.entries()).filter(([, c]) => c > 1).map(([id, c]) => `${id}(x${c})`);
        const rawSvgInInputs = Array.from(document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea'))
            .filter(el => /data:image\/svg\+xml/i.test(el.value))
            .map(el => el.id || el.name || el.tagName);
        return { scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth, duplicateIds, rawSvgInInputs };
    });
    expect(info.scrollW, `${label}: horizontal overflow ${info.scrollW} > ${info.clientW}`).toBeLessThanOrEqual(info.clientW + 1);
    expect(info.duplicateIds, `${label}: duplicate IDs ${info.duplicateIds.join(', ')}`).toEqual([]);
    expect(info.rawSvgInInputs, `${label}: raw SVG leaked into inputs ${info.rawSvgInInputs.join(', ')}`).toEqual([]);
}

export async function cleanupTripById(page: Page, tripId: string): Promise<void> {
    await page.evaluate(async ({ key, id }) => {
        const list = JSON.parse(localStorage.getItem(key) || '[]') as Array<{ id: string }>;
        localStorage.setItem(key, JSON.stringify(list.filter(t => t.id !== id)));
        if (typeof indexedDB !== 'undefined') {
            await new Promise<void>(resolve => {
                const req = indexedDB.open('travel-planner-db', 1);
                req.onsuccess = () => {
                    const db = req.result;
                    try {
                        const tx = db.transaction('trips', 'readwrite');
                        tx.objectStore('trips').delete(id);
                        tx.oncomplete = () => { db.close(); resolve(); };
                        tx.onerror = () => { db.close(); resolve(); };
                    } catch { db.close(); resolve(); }
                };
                req.onerror = () => resolve();
            });
        }
    }, { key: STORAGE_KEY, id: tripId });
}
