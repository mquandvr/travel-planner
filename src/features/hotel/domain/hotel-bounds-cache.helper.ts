import { MAX_CANDIDATE_ITEMS, enforceFifoCap } from '../../../common';
import type { HotelOption } from '../../../core';

export interface GeoBounds {
    south: number;
    west: number;
    north: number;
    east: number;
}

export function boundsContains(bounds: GeoBounds, lat?: number, lng?: number): boolean {
    if (typeof lat !== 'number' || typeof lng !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lng)) {
        return false;
    }
    return lat >= bounds.south && lat <= bounds.north && lng >= bounds.west && lng <= bounds.east;
}

export function isBoundsCoveredBySearched(
    bounds: GeoBounds,
    searchedRegions: GeoBounds[],
    pad = 0.002
): boolean {
    return searchedRegions.some(r =>
        r.south - pad <= bounds.south
        && r.north + pad >= bounds.north
        && r.west - pad <= bounds.west
        && r.east + pad >= bounds.east
    );
}

export class HotelBoundsCache {
    private hotelCacheMap = new Map<string, HotelOption>();
    private _destinationKey = '';
    private _searchedRegions: GeoBounds[] = [];
    private _activeSearchBounds: GeoBounds | null = null;

    public resetForDestination(destKey: string, initialHotels: HotelOption[]): void {
        this._destinationKey = destKey;
        this.hotelCacheMap.clear();
        this._searchedRegions = [];
        this._activeSearchBounds = null;
        this.upsertHotels(initialHotels);
    }

    public getDestinationKey(): string {
        return this._destinationKey;
    }

    public upsertHotels(hotels: HotelOption[], searchedBounds?: GeoBounds): void {
        const mergedIncoming: HotelOption[] = [];
        for (const h of hotels) {
            const id = String(h?.id || '').trim();
            if (!id) continue;
            const prev = this.hotelCacheMap.get(id);
            mergedIncoming.push(prev ? { ...prev, ...h, selected: h.selected ?? prev.selected } : h);
        }
        const capped = enforceFifoCap([...this.hotelCacheMap.values()], mergedIncoming, {
            maxItems: MAX_CANDIDATE_ITEMS,
            getId: h => h.id,
            isPinned: h => Boolean(h.selected)
        });
        this.hotelCacheMap.clear();
        for (const h of capped) {
            this.hotelCacheMap.set(h.id, h);
        }
        if (searchedBounds) {
            this._searchedRegions.push({ ...searchedBounds });
        }
    }

    public syncFromPlanHotels(hotels: HotelOption[]): void {
        const mergedIncoming: HotelOption[] = [];
        for (const h of hotels) {
            const id = String(h?.id || '').trim();
            if (!id) continue;
            const prev = this.hotelCacheMap.get(id);
            mergedIncoming.push(prev ? { ...prev, ...h } : h);
        }
        const capped = enforceFifoCap([...this.hotelCacheMap.values()], mergedIncoming, {
            maxItems: MAX_CANDIDATE_ITEMS,
            getId: h => h.id,
            isPinned: h => Boolean(h.selected)
        });
        this.hotelCacheMap.clear();
        for (const h of capped) {
            this.hotelCacheMap.set(h.id, h);
        }
    }

    public setActiveBounds(bounds: GeoBounds | null): void {
        this._activeSearchBounds = bounds ? { ...bounds } : null;
    }

    public getActiveBounds(): GeoBounds | null {
        return this._activeSearchBounds ? { ...this._activeSearchBounds } : null;
    }

    public isRegionCached(bounds: GeoBounds): boolean {
        return isBoundsCoveredBySearched(bounds, this._searchedRegions)
            && this.getHotelsInBounds(bounds).length > 0;
    }

    public getAllCached(): HotelOption[] {
        return [...this.hotelCacheMap.values()];
    }

    public getHotelsInBounds(bounds: GeoBounds): HotelOption[] {
        const out: HotelOption[] = [];
        for (const h of this.hotelCacheMap.values()) {
            if (boundsContains(bounds, h.lat, h.lng)) out.push(h);
        }
        return out;
    }

    public getHotelsInActiveBounds(): HotelOption[] {
        if (!this._activeSearchBounds) return this.getAllCached();
        return this.getHotelsInBounds(this._activeSearchBounds);
    }

    public getSelectedOutsideActiveBounds(): HotelOption[] {
        if (!this._activeSearchBounds) return [];
        const out: HotelOption[] = [];
        for (const h of this.hotelCacheMap.values()) {
            if (h.selected && !boundsContains(this._activeSearchBounds, h.lat, h.lng)) {
                out.push(h);
            }
        }
        return out;
    }
}
