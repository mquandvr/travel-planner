import { currentLang, hasStreetAddress } from '../../../../core';
import type { TripPlan } from '../../../../core';
import { reverseGeocodeCoordinate } from '../../infrastructure/osm-reverse-geocode.service';
import { reconcileAndUpsertPlaces } from '../../../../services/place-reconcile.service';
import type { ItineraryViewElement } from '../itinerary-view.element';

export async function enrichPlaceAddressForView(
    view: ItineraryViewElement,
    placeId: string
): Promise<void> {
    if (!view._plan || !placeId) return;
    const startPlanId = view._plan.id;
    const dest = view._plan.request.destination || '';
    const target = view.getPlaces().find(p => p.id === placeId);
    if (!target || !Number.isFinite(target.lat) || !Number.isFinite(target.lng)) return;
    if (hasStreetAddress(target.address, dest)) return;

    const resolved = await reverseGeocodeCoordinate(target.lat, target.lng, {
        destination: dest,
        lang: currentLang()
    });
    if (!resolved || !resolved.address || !view._plan || view._plan.id !== startPlanId) return;
    if (resolved.address === target.address) return;

    const nextArea = resolved.area || target.area || dest;
    const nextPlaces = view.getPlaces().map(p => (
        p.id === placeId ? { ...p, address: resolved.address, area: nextArea } : p
    ));
    const normName = target.name.trim().toLowerCase();
    const nextHotels = target.category === 'hotel'
        ? view._plan.hotels.map(h => (
            (`pl-ht-${h.id}` === placeId || h.name.trim().toLowerCase() === normName)
                ? { ...h, address: resolved.address, area: nextArea }
                : h
        ))
        : view._plan.hotels;
    if (nextHotels !== view._plan.hotels) view._hotelCache.syncFromPlanHotels(nextHotels);

    const nextItinerary = view._plan.itinerary.map(day => ({
        ...day,
        blocks: day.blocks.map(b => (
            b.placeId === placeId ? { ...b, address: resolved.address } : b
        ))
    }));
    const updated: TripPlan = {
        ...view._plan,
        updatedAt: new Date().toISOString(),
        places: nextPlaces,
        hotels: nextHotels,
        itinerary: nextItinerary
    };
    view.persistPlan(updated);
    view.recomputeRoutes();
    view.renderView();

    if (target.category === 'hotel' || target.category === 'food' || target.category === 'play') {
        const col = target.category === 'hotel' ? 'hotels' : (target.category === 'food' ? 'dining' : 'attractions');
        void reconcileAndUpsertPlaces(col, dest, [{
            id: target.id,
            name: target.name,
            area: nextArea,
            address: resolved.address,
            lat: target.lat,
            lng: target.lng
        }]).catch(() => undefined);
    }
}

export async function enrichHotelAddressForView(
    view: ItineraryViewElement,
    hotelId: string
): Promise<void> {
    if (!view._plan || !hotelId) return;
    const startPlanId = view._plan.id;
    const dest = view._plan.request.destination || '';
    const target = view._plan.hotels.find(h => h.id === hotelId)
        || view._hotelCache.getAllCached().find(h => h.id === hotelId);
    if (!target || !Number.isFinite(target.lat) || !Number.isFinite(target.lng)) return;
    if (hasStreetAddress(target.address, dest)) return;

    const resolved = await reverseGeocodeCoordinate(target.lat!, target.lng!, {
        destination: dest,
        lang: currentLang()
    });
    if (!resolved || !resolved.address || !view._plan || view._plan.id !== startPlanId) return;
    if (resolved.address === target.address) return;

    const nextArea = resolved.area || target.area || dest;
    const nextHotels = view._plan.hotels.map(h => (
        h.id === hotelId ? { ...h, address: resolved.address, area: nextArea } : h
    ));
    view._hotelCache.syncFromPlanHotels(nextHotels);
    const normName = target.name.trim().toLowerCase();
    const nextPlaces = view.getPlaces().map(p => (
        p.category === 'hotel' && (p.id === `pl-ht-${hotelId}` || p.name.trim().toLowerCase() === normName)
            ? { ...p, address: resolved.address, area: nextArea }
            : p
    ));
    const nextItinerary = view._plan.itinerary.map(day => ({
        ...day,
        blocks: day.blocks.map(b => (
            (b.placeId === `pl-ht-${hotelId}` || b.place.trim().toLowerCase() === normName)
                ? { ...b, address: resolved.address }
                : b
        ))
    }));
    view.persistPlan({
        ...view._plan,
        updatedAt: new Date().toISOString(),
        hotels: nextHotels,
        places: nextPlaces,
        itinerary: nextItinerary
    });
    view.recomputeRoutes();
    view.renderView();

    void reconcileAndUpsertPlaces('hotels', dest, [{
        id: target.id,
        name: target.name,
        area: nextArea,
        address: resolved.address,
        lat: target.lat!,
        lng: target.lng!
    }]).catch(() => undefined);
}
