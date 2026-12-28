import {
    isAcceptableRealPhotoUrl, resolvePreferredWikiThumbWidth, scoreImageRelevance,
    type PlaceImageEntityProfile
} from '../common';
import { FAIL_FAST_TIMEOUT_MS, isOfflineOrDataSaverMode } from '../core';
import { loadUiPreferences } from '../core/ui/ui-preferences.store';
import {
    buildPlaceImageCacheKey, findCachedPlaceImageUrlSync, writePlaceImageCache
} from './place-image-cache.helper';
import { fetchWikimediaThrottled, type LimiterFetchLike } from './wikimedia-rate-limiter.helper';

export function cleanPrimaryName(raw: string): string {
    const base = String(raw || '')
        .replace(/\([^)]*\)/g, ' ')
        .replace(/\b[1-5]\s*(?:★|⭐|\*)|\b[1-5]\s*(?:sao|stars?)\b/gi, ' ')
        .replace(/\s+\b(?:near|gần|khu vực|district|quận)\b.*$/i, ' ')
        .split(/[&/·–—]/)[0]
        .replace(/^\s*(danh thắng|bán đảo|bãi biển|sun world|quán|nhà hàng|khách sạn|hotel)\s+/i, '')
        .replace(/\s+/g, ' ')
        .trim();
    return base.length >= 3 ? base : String(raw || '').replace(/\s+/g, ' ').trim();
}

function normalizeQueryText(raw: string): string {
    return String(raw || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[đĐ]/g, 'd')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
}

export function isGenericDestinationQuery(name: string, destination = ''): boolean {
    const normName = normalizeQueryText(cleanPrimaryName(name));
    if (normName.length < 3) return true;
    const normDest = normalizeQueryText(destination);
    if (!normDest) return false;
    return normName === normDest || (normDest.includes(normName) && normName.length <= normDest.length);
}

export async function fetchWikipediaPageImagesBatch(
    titles: string[],
    lang: 'en' | 'vi',
    doFetch: LimiterFetchLike,
    signal?: AbortSignal,
    profilesByTitle?: Map<string, PlaceImageEntityProfile>
): Promise<Map<string, string[]>> {
    const result = new Map<string, string[]>();
    const thumbWidth = resolvePreferredWikiThumbWidth(loadUiPreferences().imageQuality);
    if (thumbWidth <= 0 || titles.length === 0) return result;
    const uniqueTitles = [...new Set(titles.map(t => String(t || '').trim()).filter(t => t.length >= 3))];
    const chunkSize = 30;
    for (let i = 0; i < uniqueTitles.length; i += chunkSize) {
        if (signal?.aborted) break;
        const chunk = uniqueTitles.slice(i, i + chunkSize);
        const params = new URLSearchParams({
            action: 'query', format: 'json', origin: '*', redirects: '1',
            prop: 'pageimages', piprop: 'thumbnail', pithumbsize: String(thumbWidth),
            titles: chunk.join('|')
        });
        const res = await fetchWikimediaThrottled(
            `https://${lang}.wikipedia.org/w/api.php?${params.toString()}`,
            { signal },
            FAIL_FAST_TIMEOUT_MS,
            doFetch
        );
        if (!res.ok) continue;
        const data = (await res.json()) as {
            query?: {
                normalized?: Array<{ from?: string; to?: string }>;
                redirects?: Array<{ from?: string; to?: string }>;
                pages?: Record<string, { title?: string; thumbnail?: { source?: string } }>;
            };
        };
        const normMap = new Map<string, string>();
        for (const n of data.query?.normalized || []) { if (n.from && n.to) normMap.set(n.from, n.to); }
        const redirMap = new Map<string, string>();
        for (const r of data.query?.redirects || []) { if (r.from && r.to) redirMap.set(r.from, r.to); }
        const pageByTitle = new Map<string, { title?: string; thumbnail?: { source?: string } }>();
        for (const p of Object.values(data.query?.pages || {})) {
            if (p.title) pageByTitle.set(p.title, p);
        }
        for (const orig of chunk) {
            const normalized = normMap.get(orig) || orig;
            const resolvedTitle = redirMap.get(normalized) || normalized;
            const page = pageByTitle.get(resolvedTitle);
            const src = page?.thumbnail?.source || '';
            if (!src) continue;
            const profile = profilesByTitle?.get(orig);
            if (profile) {
                if (!scoreImageRelevance({ url: src, title: page?.title || orig }, profile).isAccepted) continue;
            } else if (!isAcceptableRealPhotoUrl(src, page?.title || orig)) {
                continue;
            }
            result.set(orig, [src]);
        }
    }
    return result;
}

export interface BatchPreResolveItem extends PlaceImageEntityProfile {
    lat?: number;
    lng?: number;
}

export interface BatchPreResolveOptions {
    fetchFn?: LimiterFetchLike;
    signal?: AbortSignal;
    nowFn?: () => number;
    negativeCache?: Set<string>;
}

export async function batchPreResolveWikipediaImages(
    items: BatchPreResolveItem[],
    destination: string,
    opts: BatchPreResolveOptions = {}
): Promise<Map<string, string[]>> {
    const resolved = new Map<string, string[]>();
    if (isOfflineOrDataSaverMode() || items.length === 0) return resolved;
    const now = (opts.nowFn || (() => Date.now()))();
    const doFetch = opts.fetchFn || ((u: string, init?: RequestInit) => fetch(u, init));
    const titleToItems = new Map<string, Array<{ cacheKey: string }>>();
    const profilesByTitle = new Map<string, PlaceImageEntityProfile>();

    for (const item of items) {
        const dest = item.destination || destination;
        const cacheKey = buildPlaceImageCacheKey({ ...item, destination: dest });
        if (opts.negativeCache?.has(cacheKey) && !opts.fetchFn) continue;
        if (findCachedPlaceImageUrlSync(item.name, dest, now)) continue;
        const primary = cleanPrimaryName(item.name);
        if (isGenericDestinationQuery(primary, dest)) continue;
        const list = titleToItems.get(primary) || [];
        list.push({ cacheKey });
        titleToItems.set(primary, list);
        if (!profilesByTitle.has(primary)) profilesByTitle.set(primary, item);
    }
    if (titleToItems.size === 0) return resolved;
    const batchMap = await fetchWikipediaPageImagesBatch([...titleToItems.keys()], 'en', doFetch, opts.signal, profilesByTitle);
    for (const [title, urls] of batchMap.entries()) {
        if (!urls.length) continue;
        for (const { cacheKey } of titleToItems.get(title) || []) {
            writePlaceImageCache(cacheKey, { ts: now, url: urls[0], urls, source: 'wikipedia-en' });
            resolved.set(cacheKey, urls);
        }
    }
    return resolved;
}
