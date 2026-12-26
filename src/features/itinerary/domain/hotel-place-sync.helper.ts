import type { HotelOption, TripPlace } from '../../../core';

function normalizeName(name: string): string {
    return String(name || '').trim().toLowerCase();
}

export function syncHotelSelectionFromPlaces(
    hotels: HotelOption[],
    toggledPlace: TripPlace,
    isNextSelected: boolean,
    nights = 1,
    rooms = 1
): HotelOption[] {
    if (toggledPlace.category !== 'hotel') return hotels;

    const targetNorm = normalizeName(toggledPlace.name);
    const idPrefix = 'pl-ht-';
    const matchedHotelId = toggledPlace.id.startsWith(idPrefix)
        ? toggledPlace.id.slice(idPrefix.length)
        : '';

    let isMatched = false;
    let hasChanged = false;
    const updated = hotels.map(h => {
        const isMatch = (matchedHotelId && h.id === matchedHotelId)
            || (targetNorm.length > 0 && normalizeName(h.name) === targetNorm);
        if (!isMatch) return h;
        isMatched = true;
        if (Boolean(h.selected) === isNextSelected) return h;
        hasChanged = true;
        return { ...h, selected: isNextSelected };
    });

    if (isMatched) return hasChanged ? updated : hotels;
    if (!isNextSelected) return hotels;

    const nightlyVnd = Number.isFinite(toggledPlace.priceVnd) ? Math.max(0, Math.round(toggledPlace.priceVnd)) : 0;
    const stayNights = Math.max(1, Math.round(nights || 1));
    const stayRooms = Math.max(1, Math.round(rooms || 1));
    const added: HotelOption = {
        id: `ht-${toggledPlace.id}`,
        name: toggledPlace.name,
        stars: '—',
        rating: Number.isFinite(toggledPlace.rating) ? `${toggledPlace.rating!.toFixed(1)}/10` : '',
        area: toggledPlace.area || '',
        address: toggledPlace.address || toggledPlace.area || '',
        estimatedNightlyVnd: nightlyVnd,
        totalEstimatedVnd: nightlyVnd * stayNights * stayRooms,
        highlights: [],
        badge: '',
        bookingUrl: '#',
        reason: toggledPlace.highlight || toggledPlace.area || '',
        imageUrl: toggledPlace.imageUrl,
        images: Array.isArray(toggledPlace.images) ? toggledPlace.images : undefined,
        lat: Number.isFinite(toggledPlace.lat) ? toggledPlace.lat : undefined,
        lng: Number.isFinite(toggledPlace.lng) ? toggledPlace.lng : undefined,
        selected: true
    };
    return [...hotels, added];
}
