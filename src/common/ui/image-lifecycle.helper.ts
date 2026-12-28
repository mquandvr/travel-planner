import { isOfflineOrDataSaverMode } from '../../core';
import {
    FAILED_IMAGE_URLS,
    PRELOADED_IMAGE_URLS,
    TIMED_OUT_IMAGE_URLS,
    getImageLoadTimeoutMs,
    getImageQualityMode
} from './image-progressive-state.helper';
import { isExternalHttpImageUrl, optimizeWebImageUrl } from './image-url-optimizer.helper';

export type ImageResolutionState = 'pending' | 'loading' | 'loaded' | 'exhausted';

export const CDN_PRELOAD_CONCURRENCY = 6;

const itemImageStateRegistry = new Map<string, ImageResolutionState>();

export function getItemImageState(key: string): ImageResolutionState {
    return itemImageStateRegistry.get(String(key || '').trim()) ?? 'pending';
}

export function setItemImageState(key: string, state: ImageResolutionState): void {
    const clean = String(key || '').trim();
    if (!clean) return;
    itemImageStateRegistry.set(clean, state);
}

export function resetItemImageStates(): void {
    itemImageStateRegistry.clear();
}

export interface ResolveCardImageLifecycleInput {
    coverUrl?: string;
    resolutionState?: ImageResolutionState;
    isOfflineOrTextOnly?: boolean;
}

export function resolveCardImageLifecycle(opts: ResolveCardImageLifecycleInput): ImageResolutionState {
    const url = String(opts.coverUrl || '').trim();
    if (url && !FAILED_IMAGE_URLS.has(url) && !TIMED_OUT_IMAGE_URLS.has(url)) {
        return opts.resolutionState === 'loaded' ? 'loaded' : 'loading';
    }
    if (opts.isOfflineOrTextOnly || opts.resolutionState === 'exhausted') {
        return 'exhausted';
    }
    if (opts.resolutionState === 'loading') {
        return 'loading';
    }
    return 'pending';
}

export interface PreloadImageOptions {
    concurrency?: number;
    timeoutMs?: number;
    createImage?: () => HTMLImageElement;
    onBatchSettled?: (loadedUrls: string[]) => void;
}

export function preloadSingleImageUrl(
    rawUrl: string,
    opts: Pick<PreloadImageOptions, 'timeoutMs' | 'createImage'> = {}
): Promise<string | null> {
    const clean = String(rawUrl || '').trim();
    if (!isExternalHttpImageUrl(clean)) return Promise.resolve(null);
    if (FAILED_IMAGE_URLS.has(clean) || TIMED_OUT_IMAGE_URLS.has(clean)) return Promise.resolve(null);
    const factory = opts.createImage ?? (typeof Image !== 'undefined' ? () => new Image() : null);
    if (!factory) return Promise.resolve(null);

    const optimized = optimizeWebImageUrl(clean, { quality: getImageQualityMode(), slot: 'list' });
    const timeoutMs = Math.max(200, opts.timeoutMs ?? getImageLoadTimeoutMs());
    PRELOADED_IMAGE_URLS.add(clean);

    return new Promise<string | null>(resolve => {
        let isSettled = false;
        const finish = (value: string | null) => {
            if (isSettled) return;
            isSettled = true;
            clearTimeout(timer);
            resolve(value);
        };
        const timer = setTimeout(() => {
            finish(null);
        }, timeoutMs);
        try {
            const loader = factory();
            loader.decoding = 'async';
            loader.onload = () => finish(optimized);
            loader.onerror = () => finish(null);
            loader.src = optimized;
        } catch {
            finish(null);
        }
    });
}

export async function preloadImageUrlsBatch(
    urls: string[],
    opts: PreloadImageOptions = {}
): Promise<Array<string | null>> {
    if (isOfflineOrDataSaverMode() || getImageQualityMode() === 'text_only') return [];
    const hasFactory = Boolean(opts.createImage) || typeof Image !== 'undefined';
    if (!hasFactory) return [];

    const unique: string[] = [];
    const seen = new Set<string>();
    for (const raw of urls) {
        const clean = String(raw || '').trim();
        if (!isExternalHttpImageUrl(clean) || seen.has(clean)) continue;
        if (PRELOADED_IMAGE_URLS.has(clean) || FAILED_IMAGE_URLS.has(clean) || TIMED_OUT_IMAGE_URLS.has(clean)) continue;
        seen.add(clean);
        unique.push(clean);
    }
    if (unique.length === 0) return [];

    const chunkSize = Math.max(1, Math.min(8, opts.concurrency ?? CDN_PRELOAD_CONCURRENCY));
    const results: Array<string | null> = [];
    for (let i = 0; i < unique.length; i += chunkSize) {
        const chunk = unique.slice(i, i + chunkSize);
        const settled = await Promise.allSettled(
            chunk.map(u => preloadSingleImageUrl(u, opts))
        );
        const batchLoaded: string[] = [];
        for (const item of settled) {
            if (item.status === 'fulfilled' && item.value) {
                results.push(item.value);
                batchLoaded.push(item.value);
            } else {
                results.push(null);
            }
        }
        if (batchLoaded.length > 0 && opts.onBatchSettled) {
            opts.onBatchSettled(batchLoaded);
        }
    }
    return results;
}
