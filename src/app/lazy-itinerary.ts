import { importWithChunkRecovery, resolveStayNights } from '../common';
import type { LangCode, TripPlan, TripRequest } from '../core';
import { isTestEnvironment } from '../services/firebase-env';

let _cssPromise: Promise<void> | null = null;
let _entryPromise: Promise<typeof import('../features/itinerary/lazy-entry')> | null = null;

function isProdBuild(): boolean {
    return typeof __TP_PROD_BUILD__ !== 'undefined' && Boolean(__TP_PROD_BUILD__);
}

function getCacheQuery(): string {
    if (typeof document === 'undefined') return '';
    const mainLink = document.querySelector<HTMLLinkElement>('link[href*="index.min.css"]');
    const href = mainLink?.getAttribute('href') || '';
    const idx = href.indexOf('?');
    return idx >= 0 ? href.slice(idx) : '';
}

export function ensureItineraryStyles(): Promise<void> {
    if (typeof document === 'undefined') return Promise.resolve();
    if (_cssPromise) return _cssPromise;
    const existingElement = document.getElementById('tp-itinerary-stylesheet');
    if (existingElement) {
        _cssPromise = Promise.resolve();
        return _cssPromise;
    }
    _cssPromise = new Promise<void>(resolve => {
        const linkElement = document.createElement('link');
        linkElement.id = 'tp-itinerary-stylesheet';
        linkElement.rel = 'stylesheet';
        linkElement.href = isProdBuild()
            ? `./itinerary.min.css${getCacheQuery()}`
            : './features/itinerary/ui/itinerary.bundle.css';
        linkElement.onload = () => resolve();
        linkElement.onerror = () => resolve();
        document.head.appendChild(linkElement);
    });
    return _cssPromise;
}

function loadEntry(): Promise<typeof import('../features/itinerary/lazy-entry')> {
    if (!_entryPromise) {
        _entryPromise = importWithChunkRecovery(
            'lazy-entry',
            () => import('../features/itinerary/lazy-entry')
        ).catch(err => {
            _entryPromise = null;
            throw err;
        });
    }
    return _entryPromise;
}

export async function ensureItineraryReady(): Promise<void> {
    const [, mod] = await Promise.all([ensureItineraryStyles(), loadEntry()]);
    mod.registerItineraryFeatures();
    if (typeof customElements !== 'undefined') {
        await customElements.whenDefined('tp-itinerary-view');
    }
}

export async function createServerlessPlanLazy(req: TripRequest, lang: LangCode): Promise<TripPlan> {
    const [, mod] = await Promise.all([ensureItineraryStyles(), loadEntry()]);
    mod.registerItineraryFeatures();
    const basePlan = mod.createServerlessTripPlan(req, lang);
    return enrichPlanWithOsmLazy(basePlan, lang);
}

export async function enrichPlanWithOsmLazy(plan: TripPlan, lang: LangCode): Promise<TripPlan> {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return plan;
    try {
        const [
            { fetchDestinationPlacesOverpass },
            { enrichHotelsWithWikimediaImages },
            { enrichPlacesWithRealImages }
        ] = await Promise.all([
            importWithChunkRecovery('osm-destination.service', () => import('../features/itinerary/infrastructure/osm-destination.service')),
            importWithChunkRecovery('hotel-wikimedia-image.helper', () => import('../features/hotel/infrastructure/hotel-wikimedia-image.helper')),
            importWithChunkRecovery('place-image.helper', () => import('../services/place-image.helper'))
        ]);
        const dest = plan.request.destination;
        const days = Math.max(1, plan.request.days || 4);
        const nights = resolveStayNights(plan.request);
        const rooms = Math.max(1, plan.request.hotelRooms || 1);
        const firstHotel = plan.hotels[0];
        const fallbackCenter = firstHotel && Number.isFinite(firstHotel.lat) && Number.isFinite(firstHotel.lng)
            ? { lat: firstHotel.lat!, lng: firstHotel.lng! }
            : undefined;
        const osmRes = await fetchDestinationPlacesOverpass(dest, {
            days,
            nights,
            rooms,
            lang,
            fallbackPlaces: plan.places,
            fallbackHotels: plan.hotels,
            fallbackCenter
        });
        const airportPlaces = (plan.places || []).filter(p => p.category === 'airport');
        const rawPlaces = osmRes.isOk && osmRes.places.length > 0
            ? [...airportPlaces, ...osmRes.places]
            : (plan.places || []);
        const rawHotels = osmRes.isOk && osmRes.hotels.length > 0 ? osmRes.hotels : plan.hotels;
        const [enrichedHotels, enrichedPlaces] = await Promise.all([
            enrichHotelsWithWikimediaImages(rawHotels, dest, osmRes.osmTagsByHotelId, { targetCount: 1, concurrency: 2 }, 10),
            enrichPlacesWithRealImages(rawPlaces, dest, osmRes.osmTagsByPlaceId, { targetCount: 1, concurrency: 2 }, 10)
        ]);
        return {
            ...plan,
            places: enrichedPlaces,
            hotels: enrichedHotels
        };
    } catch {
        return plan;
    }
}

export async function syncDynamicBilingualLazy(plan: TripPlan): Promise<void> {
    const { syncDynamicBilingualCatalog } = await importWithChunkRecovery(
        'bilingual-catalog.service',
        () => import('../services/bilingual-catalog.service')
    );
    const cat = await syncDynamicBilingualCatalog(plan);
    if (isTestEnvironment()) {
        const { assertDynamicBilingualCatalog } = await importWithChunkRecovery(
            'bilingual-assert',
            () => import('../services/bilingual-assert')
        );
        await assertDynamicBilingualCatalog(plan.request.destination, cat);
    }
}

export function attachBilingualAssertIfTest(): void {
    if (!isTestEnvironment()) return;
    void importWithChunkRecovery('bilingual-assert', () => import('../services/bilingual-assert'))
        .then(m => m.attachDynamicBilingualAssertGlobal())
        .catch(() => undefined);
}
