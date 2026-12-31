import { claimCanonicalMediaKeys, filterCrossCardDuplicateUrls, preloadImageUrlsBatch, setItemImageState } from '../../../../common';
import type { TripPlan } from '../../../../core';
import { isOfflineOrDataSaverMode } from '../../../../core';
import { normalizeEntityNameKey } from '../../domain/place-media.helper';
import type { ItineraryViewElement, TabKey } from '../itinerary-view.element';
import {
    applyResolvedPlacePhotos,
    buildUsedImagePoolsFromPlan,
    countRealPhotos
} from './place-image-sync.helper';

const settledKeysByPlan = new Map<string, Set<string>>();
const pendingIdsByView = new WeakMap<ItineraryViewElement, Set<string>>();
const flushTimersByView = new WeakMap<ItineraryViewElement, ReturnType<typeof setTimeout>>();
const inFlightBatchByView = new WeakMap<ItineraryViewElement, boolean>();
const abortByView = new WeakMap<ItineraryViewElement, AbortController>();

const SCROLL_ROOT_MARGIN = '400px 0px';
const SCROLL_DEBOUNCE_MS = 80;
const SCROLL_CONCURRENCY = 3;

function getSettledSet(planId: string): Set<string> {
    let set = settledKeysByPlan.get(planId);
    if (!set) {
        set = new Set<string>();
        settledKeysByPlan.set(planId, set);
    }
    return set;
}

export function resetSettledImagesForPlan(planId?: string): void {
    if (planId) settledKeysByPlan.delete(planId);
    else settledKeysByPlan.clear();
}

export function disconnectPlaceImageScrollObserver(view: ItineraryViewElement): void {
    view._imageScrollObserver?.disconnect();
    view._imageScrollObserver = null;
    const ctrl = abortByView.get(view);
    if (ctrl) {
        ctrl.abort();
        abortByView.delete(view);
    }
    const timer = flushTimersByView.get(view);
    if (timer !== undefined) {
        clearTimeout(timer);
        flushTimersByView.delete(view);
    }
}

interface ScrollTask {
    key: string;
    kind: 'hotel' | 'place';
    id: string;
    name: string;
    englishName?: string;
    address?: string;
    osmTags?: Record<string, string>;
    category: 'hotel' | 'food' | 'play' | 'airport' | 'station';
    lat?: number;
    lng?: number;
    highlight?: string;
    signatureItems?: string[];
}

function collectTaskForId(plan: TripPlan, tab: TabKey, rawId: string, settled: Set<string>): ScrollTask | null {
    const isHotel = tab === 'hotels';
    const key = `${isHotel ? 'hotel' : 'place'}:${rawId}`;
    if (settled.has(key)) return null;
    if (isHotel) {
        const h = (plan.hotels || []).find(item => item.id === rawId);
        if (!h || countRealPhotos(h) >= 4) {
            settled.add(key);
            return null;
        }
        return {
            key, kind: 'hotel', id: h.id, name: h.name, englishName: h.bilingual?.name?.en,
            address: h.addressEn || h.address, category: 'hotel', lat: h.lat, lng: h.lng
        };
    }
    const p = (plan.places || []).find(item => item.id === rawId);
    if (!p) {
        const h = (plan.hotels || []).find(item => item.id === rawId);
        if (!h || countRealPhotos(h) >= 4) {
            settled.add(key);
            return null;
        }
        return {
            key: `hotel:${h.id}`, kind: 'hotel', id: h.id, name: h.name, englishName: h.bilingual?.name?.en,
            address: h.addressEn || h.address, category: 'hotel', lat: h.lat, lng: h.lng
        };
    }
    if (countRealPhotos(p) >= 4) {
        settled.add(key);
        return null;
    }
    return {
        key, kind: 'place', id: p.id, name: p.name, englishName: p.bilingual?.name?.en,
        address: p.addressEn || p.address,
        osmTags: (p as typeof p & { osmTags?: Record<string, string> }).osmTags,
        category: p.category, lat: p.lat, lng: p.lng, highlight: p.highlight, signatureItems: p.signatureItems
    };
}

async function processPendingScrollQueue(view: ItineraryViewElement, tab: TabKey): Promise<void> {
    if (inFlightBatchByView.get(view) || !view._plan || isOfflineOrDataSaverMode()) return;
    const pendingSet = pendingIdsByView.get(view);
    if (!pendingSet || pendingSet.size === 0) return;

    const batchIds = [...pendingSet];
    pendingSet.clear();
    const startPlanId = view._plan.id;
    const dest = view._plan.request.destination || '';
    const settled = getSettledSet(startPlanId);
    const tasks: ScrollTask[] = [];
    for (const id of batchIds) {
        const task = collectTaskForId(view._plan, tab, id, settled);
        if (task) tasks.push(task);
    }
    if (tasks.length === 0) return;

    inFlightBatchByView.set(view, true);
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    if (ctrl) abortByView.set(view, ctrl);
    const signal = ctrl?.signal;
    try {
        const [{ batchPreResolveWikipediaImages, resolvePlaceRealImage }, { resolveHotelImageFromWikimedia }] = await Promise.all([
            import('../../../../services/place-image.helper'),
            import('../../../hotel/infrastructure/hotel-wikimedia-image.helper')
        ]);
        await batchPreResolveWikipediaImages(
            tasks.map(t => ({
                name: t.name, englishName: t.englishName, address: t.address,
                osmTags: t.osmTags, destination: dest, category: t.category,
                lat: t.lat, lng: t.lng, highlight: t.highlight, signatureItems: t.signatureItems
            })),
            dest,
            { signal }
        ).catch(() => undefined);

        const placePhotosById = new Map<string, string[]>();
        const hotelPhotosById = new Map<string, string[]>();
        const usedPools = buildUsedImagePoolsFromPlan(view._plan);
        const getPool = (cat: string): Set<string> => {
            let pool = usedPools.get(cat);
            if (!pool) { pool = new Set<string>(); usedPools.set(cat, pool); }
            return pool;
        };
        let hasExhausted = false;
        const queue = [...tasks];
        const worker = async () => {
            while (queue.length > 0 && view._plan?.id === startPlanId) {
                if (signal?.aborted) break;
                const task = queue.shift()!;
                const pool = getPool(task.kind === 'hotel' ? 'hotel' : task.category);
                setItemImageState(task.key, 'loading');
                const res = await (task.kind === 'hotel'
                    ? resolveHotelImageFromWikimedia(
                        { name: task.name, englishName: task.englishName, address: task.address, destination: dest, lat: task.lat, lng: task.lng },
                        { targetCount: 5, signal, usedCanonicalKeys: pool }
                    )
                    : resolvePlaceRealImage(
                        {
                            name: task.name, englishName: task.englishName, address: task.address,
                            osmTags: task.osmTags, destination: dest, category: task.category,
                            lat: task.lat, lng: task.lng, highlight: task.highlight, signatureItems: task.signatureItems
                        },
                        { targetCount: 5, signal, usedCanonicalKeys: pool }
                    )).catch(() => null);
                if (signal?.aborted) return;
                settled.add(task.key);
                const uniqueUrls = res?.urls.length ? filterCrossCardDuplicateUrls(res.urls, pool) : [];
                if (uniqueUrls.length) {
                    claimCanonicalMediaKeys(uniqueUrls, pool);
                    setItemImageState(task.key, 'loaded');
                    if (task.kind === 'hotel') hotelPhotosById.set(task.id, uniqueUrls);
                    else placePhotosById.set(task.id, uniqueUrls);
                } else {
                    setItemImageState(task.key, 'exhausted');
                    hasExhausted = true;
                }
            }
        };
        await Promise.all(Array.from({ length: Math.min(SCROLL_CONCURRENCY, queue.length) }, () => worker()));
        if (!signal?.aborted && !view._mobileMapSheetSurface && view._plan?.id === startPlanId && (placePhotosById.size > 0 || hotelPhotosById.size > 0 || hasExhausted)) {
            const preloadUrls = [...placePhotosById.values(), ...hotelPhotosById.values()].flatMap(u => u.slice(0, 1));
            if (preloadUrls.length > 0) void preloadImageUrlsBatch(preloadUrls, { concurrency: 6 });
            const updated = applyResolvedPlacePhotos(
                view._plan,
                placePhotosById,
                hotelPhotosById,
                new Map<string, string[]>()
            );
            if (hotelPhotosById.size > 0) view._hotelCache.syncFromPlanHotels(updated.hotels);
            const resolvedNames = new Set(tasks.map(t => normalizeEntityNameKey(t.name)));
            if (resolvedNames.size > 0) {
                view.persistPlan(updated);
                view.renderView(undefined, false, 'active');
            }
        }
    } catch {
        // Non-blocking background scroll queue.
    } finally {
        if (abortByView.get(view) === ctrl) abortByView.delete(view);
        inFlightBatchByView.set(view, false);
        if (!signal?.aborted && (pendingIdsByView.get(view)?.size || 0) > 0 && view._plan?.id === startPlanId) {
            void processPendingScrollQueue(view, tab);
        }
    }
}

export function attachPlaceImageScrollObserver(
    view: ItineraryViewElement,
    paneEl: HTMLElement | null,
    tab: TabKey
): void {
    disconnectPlaceImageScrollObserver(view);
    if (!paneEl || !view._plan || isOfflineOrDataSaverMode()) return;
    if (tab !== 'hotels' && tab !== 'food' && tab !== 'play' && tab !== 'map' && tab !== 'days') return;
    if (typeof IntersectionObserver === 'undefined') return;

    const selector = tab === 'hotels'
        ? '[data-hotel-card-id]'
        : (tab === 'days' ? '[data-tl-place-id]' : '[data-place-row-id]');
    const nodes = paneEl.querySelectorAll<HTMLElement>(selector);
    if (nodes.length === 0) return;

    const scrollRoot = paneEl.querySelector<HTMLElement>('.tp-split-list-col, .tp-hotels-list-col, .tp-days-list');
    const isScrollBox = Boolean(scrollRoot && scrollRoot.scrollHeight > scrollRoot.clientHeight + 8);

    const observer = new IntersectionObserver(entries => {
        let pending = pendingIdsByView.get(view);
        if (!pending) {
            pending = new Set<string>();
            pendingIdsByView.set(view, pending);
        }
        let hasAdded = false;
        for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            const el = entry.target as HTMLElement;
            const id = el.dataset.hotelCardId || el.dataset.placeRowId || el.dataset.tlPlaceId || '';
            if (!id) continue;
            pending.add(id);
            observer.unobserve(el);
            hasAdded = true;
        }
        if (hasAdded && !flushTimersByView.has(view)) {
            const timer = setTimeout(() => {
                flushTimersByView.delete(view);
                void processPendingScrollQueue(view, tab);
            }, SCROLL_DEBOUNCE_MS);
            flushTimersByView.set(view, timer);
        }
    }, {
        root: isScrollBox ? scrollRoot : null,
        rootMargin: SCROLL_ROOT_MARGIN
    });

    nodes.forEach(node => observer.observe(node));
    view._imageScrollObserver = observer;
}
