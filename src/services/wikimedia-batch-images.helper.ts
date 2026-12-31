import {
    extractCanonicalMediaFilenameKey, extractEnglishQueryName, extractNativeScriptName,
    hasValidCoords, haversineDistanceMeters, isAcceptableRealPhotoUrl, isForeignDestination,
    isStandaloneAmbiguousQuery, matchesEntityAndDestination, MAX_GEO_FENCE_METERS,
    normalizeQueryString, resolvePreferredWikiThumbWidth, scoreImageRelevance,
    type PlaceImageEntityProfile
} from '../common';
import { FAIL_FAST_TIMEOUT_MS, isOfflineOrDataSaverMode } from '../core';
import { loadUiPreferences } from '../core/ui/ui-preferences.store';
import {
    buildPlaceImageCacheKey, findCachedPlaceImageUrlSync, writePlaceImageCache
} from './place-image-cache.helper';
import { fetchWikimediaThrottled, type LimiterFetchLike } from './wikimedia-rate-limiter.helper';

export function cleanPrimaryName(raw: string): string {
    const normalized = normalizeQueryString(raw);
    const base = normalized
        .replace(/\([^)]*\)/g, ' ')
        .replace(/\b[1-5]\s*(?:★|⭐|\*)|\b[1-5]\s*(?:sao|stars?)\b/gi, ' ')
        .replace(/\s+\b(?:near|gần|khu vực|district|quận)\b.*$/i, ' ')
        .split(/[&/·–—]/)[0]
        .replace(/^\s*(danh thắng|bán đảo|bãi biển|sun world|quán|nhà hàng|khách sạn|hotel)\s+/i, '')
        .replace(/\s+/g, ' ')
        .trim();
    return base.length >= 3 ? base : normalized;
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
    const raw = normalizeQueryString(name);
    if (/[\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uAC00-\uD7AF]/.test(raw) && raw.length >= 2) {
        const cleanCjk = raw.replace(/\s+/g, '');
        return cleanCjk === '上海' || cleanCjk === '上海市' || cleanCjk === '中国' || cleanCjk === '北京' || cleanCjk === '東京' || cleanCjk === '서울';
    }
    const normName = normalizeQueryText(cleanPrimaryName(raw));
    if (normName.length < 3) return true;
    const normDest = normalizeQueryText(destination);
    if (!normDest) return false;
    return normName === normDest || (normDest.includes(normName) && normName.length <= normDest.length);
}

interface BatchWikiPage {
    title?: string;
    thumbnail?: { source?: string; width?: number; height?: number };
    coordinates?: Array<{ lat?: number; lon?: number }>;
    categories?: Array<{ title?: string }>;
    pageprops?: Record<string, string>;
}

export async function fetchWikipediaPageImagesBatch(
    titles: string[],
    lang: 'en' | 'zh' | 'vi',
    doFetch: LimiterFetchLike,
    signal?: AbortSignal,
    profilesByTitle?: Map<string, PlaceImageEntityProfile>
): Promise<Map<string, string[]>> {
    const result = new Map<string, string[]>();
    const thumbWidth = resolvePreferredWikiThumbWidth(loadUiPreferences().imageQuality);
    if (thumbWidth <= 0 || titles.length === 0) return result;
    const uniqueTitles = [...new Set(titles.map(t => normalizeQueryString(t)).filter(t => t.length >= 2))];
    const chunkSize = 30;
    for (let i = 0; i < uniqueTitles.length; i += chunkSize) {
        if (signal?.aborted) break;
        const chunk = uniqueTitles.slice(i, i + chunkSize);
        const params = new URLSearchParams({
            action: 'query', format: 'json', formatversion: '2', origin: '*', redirects: '1',
            prop: 'pageimages|coordinates|categories|pageprops', piprop: 'thumbnail',
            pithumbsize: String(thumbWidth), ppprop: 'wikibase-shortdesc', cllimit: '10',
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
                pages?: Record<string, BatchWikiPage> | BatchWikiPage[];
            };
        };
        const normMap = new Map<string, string>();
        for (const n of data.query?.normalized || []) { if (n.from && n.to) normMap.set(n.from, n.to); }
        const redirMap = new Map<string, string>();
        for (const r of data.query?.redirects || []) { if (r.from && r.to) redirMap.set(r.from, r.to); }
        const pageByTitle = new Map<string, BatchWikiPage & { title: string }>();
        for (const p of Object.values(data.query?.pages || {})) {
            if (p?.title) pageByTitle.set(p.title, { ...p, title: p.title });
        }
        for (const orig of chunk) {
            const normalized = normMap.get(orig) || orig;
            const resolvedTitle = redirMap.get(normalized) || normalized;
            const page = pageByTitle.get(resolvedTitle);
            if (!page) continue;
            const src = page.thumbnail?.source || '';
            if (!src) continue;
            const profile = profilesByTitle?.get(orig);
            const coord = page.coordinates?.[0];
            const hasPageCoords = hasValidCoords(coord?.lat, coord?.lon);
            const cats = (page.categories || []).map(c => String(c.title || '').replace(/^Category:/i, '').trim()).filter(Boolean);
            const shortDesc = String(page.pageprops?.['wikibase-shortdesc'] || '').trim();
            if (profile && hasValidCoords(profile.lat, profile.lng)) {
                if (hasPageCoords) {
                    if (haversineDistanceMeters(profile.lat!, profile.lng!, coord!.lat!, coord!.lon!) > MAX_GEO_FENCE_METERS) continue;
                } else {
                    const entityText = [page.title, shortDesc, ...cats].filter(Boolean).join(' ');
                    if (!matchesEntityAndDestination(entityText, profile)) continue;
                }
            }
            const meta = {
                url: src, title: page.title, categories: cats, caption: shortDesc,
                lat: coord?.lat, lng: coord?.lon, width: page.thumbnail?.width, height: page.thumbnail?.height,
                isFreeSearch: !hasPageCoords
            };
            if (profile) {
                if (!scoreImageRelevance(meta, profile).isAccepted) continue;
            } else if (!isAcceptableRealPhotoUrl(src, meta.title, meta)) {
                continue;
            }
            if (extractCanonicalMediaFilenameKey(src)) result.set(orig, [src]);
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
    const enTitles = new Map<string, Array<{ cacheKey: string }>>();
    const zhTitles = new Map<string, Array<{ cacheKey: string }>>();
    const profilesByTitle = new Map<string, PlaceImageEntityProfile>();

    for (const item of items) {
        const dest = normalizeQueryString(item.destination || destination);
        const profile = { ...item, destination: dest };
        const cacheKey = buildPlaceImageCacheKey(profile);
        if (opts.negativeCache?.has(cacheKey) && !opts.fetchFn) continue;
        if (findCachedPlaceImageUrlSync(item.name, dest, now)) continue;
        const nativeName = extractNativeScriptName(profile);
        if (nativeName && !isGenericDestinationQuery(nativeName, dest)) {
            const list = zhTitles.get(nativeName) || [];
            list.push({ cacheKey });
            zhTitles.set(nativeName, list);
            if (!profilesByTitle.has(nativeName)) profilesByTitle.set(nativeName, profile);
        }
        const engName = extractEnglishQueryName(profile);
        const primary = engName || (isForeignDestination(profile) ? '' : cleanPrimaryName(item.name));
        if (primary && !isGenericDestinationQuery(primary, dest) && !isStandaloneAmbiguousQuery(primary, dest)) {
            const list = enTitles.get(primary) || [];
            list.push({ cacheKey });
            enTitles.set(primary, list);
            if (!profilesByTitle.has(primary)) profilesByTitle.set(primary, profile);
        }
    }
    if (enTitles.size === 0 && zhTitles.size === 0) return resolved;
    const [enBatch, zhBatch] = await Promise.all([
        enTitles.size > 0 ? fetchWikipediaPageImagesBatch([...enTitles.keys()], 'en', doFetch, opts.signal, profilesByTitle) : Promise.resolve(new Map<string, string[]>()),
        zhTitles.size > 0 ? fetchWikipediaPageImagesBatch([...zhTitles.keys()], 'zh', doFetch, opts.signal, profilesByTitle) : Promise.resolve(new Map<string, string[]>())
    ]);
    const commitBatch = (batch: Map<string, string[]>, map: Map<string, Array<{ cacheKey: string }>>, source: 'wikipedia-en' | 'wikipedia-zh') => {
        for (const [title, urls] of batch.entries()) {
            if (!urls.length) continue;
            for (const { cacheKey } of map.get(title) || []) {
                if (resolved.has(cacheKey)) continue;
                writePlaceImageCache(cacheKey, { ts: now, url: urls[0], urls, source, isPartial: true });
                resolved.set(cacheKey, urls);
            }
        }
    };
    commitBatch(zhBatch, zhTitles, 'wikipedia-zh');
    commitBatch(enBatch, enTitles, 'wikipedia-en');
    return resolved;
}
