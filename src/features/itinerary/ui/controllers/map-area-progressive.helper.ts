import { enhanceImageElement, extractCanonicalMediaFilenameKey, preloadImageUrlsBatch, setItemImageState } from '../../../../common';
import type { HotelOption, PlaceCategory, TripPlace } from '../../../../core';
import type { ItineraryViewElement } from '../itinerary-view.element';

function nextFrame(): Promise<void> {
    if (typeof requestAnimationFrame === 'function') {
        return new Promise(resolve => { requestAnimationFrame(() => resolve()); });
    }
    return Promise.resolve();
}

export interface ProgressiveAppendOptions<T> {
    items: T[];
    chunkSize?: number;
    isCurrent: () => boolean;
    onChunk: (chunk: T[], appendedCount: number) => void;
}

export async function appendItemsProgressively<T>({
    items,
    chunkSize = 4,
    isCurrent,
    onChunk
}: ProgressiveAppendOptions<T>): Promise<number> {
    const safeChunk = Math.max(1, Math.min(8, chunkSize));
    let appended = 0;
    for (let i = 0; i < items.length; i += safeChunk) {
        if (!isCurrent()) break;
        const slice = items.slice(i, i + safeChunk);
        appended += slice.length;
        onChunk(slice, appended);
        if (i + safeChunk < items.length) {
            await nextFrame();
        }
    }
    return appended;
}

export function patchCardImageInDom(
    root: ParentNode,
    kind: 'hotel' | 'place',
    id: string,
    imageUrl: string
): boolean {
    if (!imageUrl || !/^https?:\/\//i.test(imageUrl)) return false;
    const selector = kind === 'hotel'
        ? `[data-hotel-card-id="${id}"]`
        : `[data-place-row-id="${id}"]`;
    const card = root.querySelector<HTMLElement>(selector);
    if (!card) return false;
    let img = card.querySelector<HTMLImageElement>('img.tp-mg-img, .tp-hotel-media img, .tp-hotel-compact-media img, .tp-place-thumb img, img');
    if (!img) {
        const frame = card.querySelector<HTMLElement>('.tp-place-thumb-frame, .tp-hotel-media, .tp-hotel-compact-media');
        if (!frame || typeof document === 'undefined') return false;
        img = document.createElement('img');
        img.className = kind === 'hotel' ? 'tp-hotel-compact-thumb tp-prog-img' : 'tp-place-thumb tp-prog-img';
        img.decoding = 'async';
        img.loading = 'lazy';
        frame.setAttribute?.('data-img-state', 'loading');
        frame.appendChild(img);
    }
    delete img.dataset.progFallbackApplied;
    delete img.dataset.progFailed;
    delete img.dataset.progTimedOut;
    img.dataset.origSrc = imageUrl;
    img.src = imageUrl;
    img.classList.remove('is-fallback');
    enhanceImageElement(img);
    return true;
}

export function sortViewportFirst<T extends { id: string }>(
    root: ParentNode,
    kind: 'hotel' | 'place',
    items: T[]
): T[] {
    if (typeof window === 'undefined' || items.length <= 1) return [...items];
    const vpH = window.innerHeight || 900;
    const inView: T[] = [];
    const offView: T[] = [];
    for (const item of items) {
        const sel = kind === 'hotel' ? `[data-hotel-card-id="${item.id}"]` : `[data-place-row-id="${item.id}"]`;
        const el = root.querySelector<HTMLElement>(sel);
        if (!el || typeof el.getBoundingClientRect !== 'function') {
            offView.push(item);
            continue;
        }
        const rect = el.getBoundingClientRect();
        if (rect.bottom >= -120 && rect.top <= vpH + 240) inView.push(item);
        else offView.push(item);
    }
    return [...inView, ...offView];
}

export interface SequentialEnrichOptions {
    view: ItineraryViewElement;
    startPlanId: string;
    seq: number;
    kind: 'hotel' | 'place';
    items: Array<HotelOption | TripPlace>;
    destination: string;
    osmTagsById: Record<string, Record<string, string>>;
    signal?: AbortSignal;
}

export async function enrichAreaItemsSequentially(opts: SequentialEnrichOptions): Promise<void> {
    const { view, startPlanId, seq, kind, items, destination, osmTagsById, signal } = opts;
    if (items.length === 0 || signal?.aborted) return;

    const ordered = sortViewportFirst(view, kind, items);
    const asPlaces: TripPlace[] = ordered.map(item => {
        if (kind === 'hotel') {
            const h = item as HotelOption;
            return {
                id: h.id,
                name: h.name,
                category: 'hotel' as PlaceCategory,
                address: h.address || '',
                area: h.area,
                lat: h.lat ?? 0,
                lng: h.lng ?? 0,
                priceVnd: h.estimatedNightlyVnd || 0,
                priceNote: '',
                highlight: h.reason || '',
                transportHint: '',
                durationMin: 30,
                recommendedPeriod: 'afternoon',
                imageUrl: h.imageUrl,
                images: h.images || [],
                selected: Boolean(h.selected),
                day: 1
            };
        }
        return item as TripPlace;
    });

    const { enrichPlacesWithRealImages } = await import('../../../../services/place-image.helper');
    let hasExhausted = false;
    await enrichPlacesWithRealImages(
        asPlaces,
        destination,
        osmTagsById,
        {
            signal,
            targetCount: 5,
            concurrency: 3,
            onItemExhausted: exhaustedPlace => {
                if (signal?.aborted || seq !== view._areaSearchSeq || !view._plan || view._plan.id !== startPlanId) return;
                setItemImageState(kind === 'hotel' ? `hotel:${exhaustedPlace.id}` : `place:${exhaustedPlace.id}`, 'exhausted');
                hasExhausted = true;
            },
            onItemResolved: (resolvedPlace, resolution) => {
                if (signal?.aborted || seq !== view._areaSearchSeq || !view._plan || view._plan.id !== startPlanId) return;
                const urls = resolution.urls;
                if (!urls.length) return;
                setItemImageState(kind === 'hotel' ? `hotel:${resolvedPlace.id}` : `place:${resolvedPlace.id}`, 'loaded');
                void preloadImageUrlsBatch(urls.slice(0, 1), { concurrency: 6 });
                const dedupeMerged = (existing: string[] | undefined, added: string[]) => {
                    const out: string[] = [];
                    const seen = new Set<string>();
                    for (const u of [...(existing || []).filter(x => /^https?:\/\//i.test(x)), ...added]) {
                        const key = extractCanonicalMediaFilenameKey(u) || u;
                        if (seen.has(key)) continue;
                        seen.add(key);
                        out.push(u);
                    }
                    return out;
                };
                if (kind === 'hotel') {
                    const nextHotels = (view._plan.hotels || []).map(h => {
                        if (h.id !== resolvedPlace.id) return h;
                        const merged = dedupeMerged(h.images, urls);
                        return { ...h, imageUrl: merged[0], images: merged };
                    });
                    const updated = { ...view._plan, hotels: nextHotels };
                    view._hotelCache.syncFromPlanHotels(updated.hotels);
                    view.persistPlan(updated);
                } else {
                    const nextPlaces = (view._plan.places || []).map(p => {
                        if (p.id !== resolvedPlace.id) return p;
                        const merged = dedupeMerged(p.images, urls);
                        return { ...p, imageUrl: merged[0], images: merged };
                    });
                    view.persistPlan({ ...view._plan, places: nextPlaces });
                }
                patchCardImageInDom(view, kind, resolvedPlace.id, urls[0]);
            }
        },
        asPlaces.length
    );
    if (hasExhausted && !signal?.aborted && seq === view._areaSearchSeq && view._plan?.id === startPlanId) {
        view.renderView(undefined, false, 'active');
    }
}
