import { isOfflineOrDataSaverMode } from '../../core';
import type { ImageQualityPreset } from '../../core/ui/ui-preferences.store';
import {
    DETAIL_SLOT_SELECTOR, MEDIA_CONTAINER_SELECTOR,
    getFallbackImageDataUri, isAboveTheFoldLcpImage, isFallbackDataUri,
    resolveFallbackKind, shouldSkipProgressiveImage
} from './image-fallback.helper';
import { isContradictingImageUrlForPlace } from './place-image-relevance.helper';
import {
    buildLqipImageUrl, isExternalHttpImageUrl, optimizeWebImageUrl, type ImageDisplaySlot
} from './image-url-optimizer.helper';
import { setHostSkeletonVisible } from './trip-skeleton-player';

export { getFallbackImageDataUri };
export const DEFAULT_IMAGE_LOAD_TIMEOUT_MS = 5000;

const IMAGE_TIMEOUT_MAP = new WeakMap<HTMLImageElement, ReturnType<typeof setTimeout>>();
const LOADING_STARTED_AT = new Map<string, number>();
const TIMED_OUT_IMAGE_URLS = new Set<string>();
const FAILED_IMAGE_URLS = new Set<string>();

let isLoaderInitialized = false;
let currentTimeoutMs = DEFAULT_IMAGE_LOAD_TIMEOUT_MS;
let currentQualityPreset: ImageQualityPreset = 'balanced';

export function resetProgressiveImageCache(): void { LOADING_STARTED_AT.clear(); TIMED_OUT_IMAGE_URLS.clear(); FAILED_IMAGE_URLS.clear(); }
export function isFailedImageUrl(rawUrl: string): boolean { return FAILED_IMAGE_URLS.has(String(rawUrl || '').trim()); }
export function markFailedImageUrl(rawUrl: string): void { const u = String(rawUrl || '').trim(); if (u && !isFallbackDataUri(u)) FAILED_IMAGE_URLS.add(u); }
export function isTimedOutImageUrl(rawUrl: string): boolean { return TIMED_OUT_IMAGE_URLS.has(String(rawUrl || '').trim()); }
export function markTimedOutImageUrl(rawUrl: string): void { const u = String(rawUrl || '').trim(); if (u && !isFallbackDataUri(u)) { TIMED_OUT_IMAGE_URLS.add(u); LOADING_STARTED_AT.delete(u); } }
export function setImageLoadTimeoutMs(timeoutMs: number): void { currentTimeoutMs = Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : DEFAULT_IMAGE_LOAD_TIMEOUT_MS; resetProgressiveImageCache(); }
export function getImageLoadTimeoutMs(): number { return currentTimeoutMs; }
export function setImageQualityMode(quality: ImageQualityPreset): void { currentQualityPreset = quality; resetProgressiveImageCache(); }
export function getImageQualityMode(): ImageQualityPreset { return currentQualityPreset; }

function resolveDisplaySlot(imageElement: HTMLImageElement): ImageDisplaySlot {
    if (imageElement.closest?.('.tp-gallery-stage, #tp-hotel-gallery-dialog')) return 'gallery';
    return imageElement.closest?.(DETAIL_SLOT_SELECTOR) ? 'detail' : 'list';
}

function clearImageTimeout(imageElement: HTMLImageElement): void {
    const existingTimer = IMAGE_TIMEOUT_MAP.get(imageElement);
    if (existingTimer !== undefined) { clearTimeout(existingTimer); IMAGE_TIMEOUT_MAP.delete(imageElement); }
}

function findMediaHost(imageElement: HTMLImageElement): HTMLElement | null {
    const parent = imageElement.parentElement;
    if (!parent) return null;
    if (parent.matches?.(MEDIA_CONTAINER_SELECTOR) || parent.classList?.contains('tp-img-skeleton')) return parent;
    return parent.childElementCount === 1 && (parent.textContent || '').trim() === '' ? parent : null;
}

function clearLqipState(imageElement: HTMLImageElement, host?: HTMLElement | null): void {
    imageElement.classList.remove('has-lqip');
    imageElement.setAttribute?.('aria-busy', 'false');
    imageElement.style?.removeProperty?.('--tp-lqip-url');
    const resolvedHost = host === undefined ? findMediaHost(imageElement) : host;
    if (!resolvedHost) return;
    resolvedHost.classList.remove('has-lqip', 'tp-img-skeleton');
    resolvedHost.setAttribute?.('aria-busy', 'false');
    resolvedHost.style?.removeProperty?.('--tp-lqip-url');
    setHostSkeletonVisible(resolvedHost, false);
}

function applyLqipBackdrop(imageElement: HTMLImageElement, host: HTMLElement | null, origSrc: string): void {
    const lqipUrl = buildLqipImageUrl(origSrc, 56);
    if (!lqipUrl || FAILED_IMAGE_URLS.has(lqipUrl) || lqipUrl === origSrc) return;
    const safeCssVal = `url("${lqipUrl.replace(/"/g, '%22')}")`;
    const target = host || imageElement;
    target.style?.setProperty?.('--tp-lqip-url', safeCssVal);
    target.classList.add('has-lqip');
}

function applyImageLoadingAttributes(imageElement: HTMLImageElement): boolean {
    const isLcp = isAboveTheFoldLcpImage(imageElement);
    if (isLcp) {
        imageElement.classList.add('is-lcp-priority');
        if (imageElement.getAttribute('loading') === 'lazy') imageElement.removeAttribute?.('loading');
        if (!imageElement.hasAttribute('decoding')) imageElement.decoding = 'sync';
        return true;
    }
    imageElement.classList.remove('is-lcp-priority');
    if (!imageElement.hasAttribute('decoding')) imageElement.decoding = 'async';
    if (!imageElement.hasAttribute('loading')) imageElement.loading = 'lazy';
    return false;
}
function markImageLoaded(imageElement: HTMLImageElement, isInstant = false): void {
    clearImageTimeout(imageElement);
    if (!imageElement.classList.contains('is-fallback')) {
        const rawSrc = (imageElement.getAttribute('src') || '').trim();
        if (rawSrc) { LOADING_STARTED_AT.delete(rawSrc); TIMED_OUT_IMAGE_URLS.delete(rawSrc); }
    }
    imageElement.classList.add('is-loaded');
    if (isInstant) imageElement.classList.add('is-instant'); else imageElement.classList.remove('is-instant');
    imageElement.classList.remove('is-loading');
    clearLqipState(imageElement);
}

function applyImmediateFallback(imageElement: HTMLImageElement, flag: 'timedOut' | 'failed' | 'textOnly'): void {
    clearImageTimeout(imageElement);
    if (flag === 'timedOut') imageElement.dataset.progTimedOut = '1';
    if (flag === 'failed') imageElement.dataset.progFailed = '1';
    if (flag === 'textOnly') imageElement.dataset.progTextOnly = '1';
    imageElement.dataset.progFallbackApplied = '1';
    imageElement.hidden = false;
    imageElement.classList.remove('is-loading');
    imageElement.classList.add('is-fallback');
    const fallbackUri = getFallbackImageDataUri(resolveFallbackKind(imageElement));
    if (imageElement.getAttribute('src') !== fallbackUri) imageElement.src = fallbackUri;
    markImageLoaded(imageElement, true);
}

function handleImageError(imageElement: HTMLImageElement): void {
    clearImageTimeout(imageElement);
    const isTimedOut = imageElement.dataset.progTimedOut === '1';
    const rawSrc = (imageElement.getAttribute('src') || '').trim();
    const origSrc = (imageElement.dataset.origSrc || '').trim();
    if (!isTimedOut) {
        if (rawSrc && !isFallbackDataUri(rawSrc)) FAILED_IMAGE_URLS.add(rawSrc);
        if (origSrc && !isFallbackDataUri(origSrc)) FAILED_IMAGE_URLS.add(origSrc);
    }
    const customFallback = imageElement.dataset.fallbackSrc;
    if (!isTimedOut && customFallback && !FAILED_IMAGE_URLS.has(customFallback) && imageElement.dataset.fbApplied !== '1') {
        imageElement.dataset.fbApplied = '1';
        imageElement.src = customFallback;
        return;
    }
    if (imageElement.dataset.progFallbackApplied === '1') {
        markImageLoaded(imageElement, true);
        return;
    }
    applyImmediateFallback(imageElement, isTimedOut ? 'timedOut' : 'failed');
}

function markImageLoading(imageElement: HTMLImageElement, isLcp: boolean): void {
    clearImageTimeout(imageElement);
    const rawSrc = (imageElement.getAttribute('src') || '').trim();
    const origSrc = (imageElement.dataset.origSrc || rawSrc).trim();
    if (rawSrc && FAILED_IMAGE_URLS.has(rawSrc)) { applyImmediateFallback(imageElement, 'failed'); return; }
    if (origSrc && FAILED_IMAGE_URLS.has(origSrc)) { applyImmediateFallback(imageElement, 'failed'); return; }
    if (rawSrc && TIMED_OUT_IMAGE_URLS.has(rawSrc)) { applyImmediateFallback(imageElement, 'timedOut'); return; }

    const now = Date.now();
    let startedAt = now;
    if (rawSrc) {
        const existingStart = LOADING_STARTED_AT.get(rawSrc);
        if (existingStart !== undefined) startedAt = existingStart;
        else LOADING_STARTED_AT.set(rawSrc, now);
    }
    const remainingMs = Math.max(0, currentTimeoutMs - (now - startedAt));
    if (remainingMs === 0) {
        if (rawSrc) { TIMED_OUT_IMAGE_URLS.add(rawSrc); LOADING_STARTED_AT.delete(rawSrc); }
        applyImmediateFallback(imageElement, 'timedOut');
        return;
    }

    imageElement.classList.remove('is-loaded', 'is-fallback', 'is-instant');
    imageElement.classList.add('is-loading');
    imageElement.setAttribute?.('aria-busy', 'true');
    const host = findMediaHost(imageElement);
    if (host) {
        imageElement.classList.remove('is-standalone');
        host.classList.add('tp-img-skeleton');
        host.setAttribute?.('aria-busy', 'true');
        setHostSkeletonVisible(host, true);
    } else {
        imageElement.classList.add('is-standalone');
    }
    if (!isLcp && isExternalHttpImageUrl(origSrc) && !isOfflineOrDataSaverMode()) {
        applyLqipBackdrop(imageElement, host, origSrc);
    }

    const timer = setTimeout(() => {
        IMAGE_TIMEOUT_MAP.delete(imageElement);
        if (imageElement.classList.contains('is-loaded') || imageElement.dataset.progFallbackApplied === '1') return;
        if (rawSrc) { TIMED_OUT_IMAGE_URLS.add(rawSrc); LOADING_STARTED_AT.delete(rawSrc); }
        applyImmediateFallback(imageElement, 'timedOut');
    }, remainingMs);
    IMAGE_TIMEOUT_MAP.set(imageElement, timer);
}

export function enhanceImageElement(imageElement: HTMLImageElement): void {
    if (shouldSkipProgressiveImage(imageElement)) return;
    const isLcp = applyImageLoadingAttributes(imageElement);
    imageElement.classList.add('tp-prog-img');

    if (imageElement.dataset.progImgBound !== '1') {
        imageElement.dataset.progImgBound = '1';
        imageElement.addEventListener('load', () => {
            if (imageElement.naturalWidth > 0) markImageLoaded(imageElement, false);
        });
        imageElement.addEventListener('error', () => handleImageError(imageElement));
    }

    const rawSrc = (imageElement.getAttribute('src') || '').trim();
    if (!rawSrc) {
        if (!imageElement.hasAttribute('data-tile-src') && !imageElement.hasAttribute('data-src')) {
            applyImmediateFallback(imageElement, 'failed');
        }
        return;
    }
    if (!isFallbackDataUri(rawSrc) && isExternalHttpImageUrl(rawSrc) && !imageElement.dataset.origSrc) {
        imageElement.dataset.origSrc = rawSrc;
    }

    const origSrc = (imageElement.dataset.origSrc || rawSrc).trim();
    if (isExternalHttpImageUrl(origSrc)) {
        if (currentQualityPreset === 'text_only') {
            applyImmediateFallback(imageElement, 'textOnly');
            return;
        }
        delete imageElement.dataset.progTextOnly;
        if (FAILED_IMAGE_URLS.has(origSrc) || FAILED_IMAGE_URLS.has(rawSrc)) { applyImmediateFallback(imageElement, 'failed'); return; }
        const placeName = (imageElement.dataset.placeName || imageElement.getAttribute('alt') || '').trim();
        if (placeName && isContradictingImageUrlForPlace(origSrc, { name: placeName, category: resolveFallbackKind(imageElement) === 'food' ? 'food' : 'play' })) { applyImmediateFallback(imageElement, 'failed'); return; }
        const optimized = optimizeWebImageUrl(origSrc, {
            quality: currentQualityPreset,
            slot: resolveDisplaySlot(imageElement),
            preferAvif: currentQualityPreset === 'saver'
        });
        if (optimized && rawSrc !== optimized) {
            delete imageElement.dataset.progFallbackApplied;
            delete imageElement.dataset.progTimedOut;
            delete imageElement.dataset.progFailed;
            imageElement.src = optimized;
            markImageLoading(imageElement, isLcp);
            return;
        }
    }

    if (imageElement.complete) {
        if (imageElement.naturalWidth > 0) markImageLoaded(imageElement, true); else handleImageError(imageElement);
        return;
    }
    markImageLoading(imageElement, isLcp);
}

export function reapplyImagePreferences(root: ParentNode = typeof document !== 'undefined' ? document : (null as unknown as ParentNode)): void {
    if (!root) return;
    root.querySelectorAll<HTMLImageElement>('img[data-orig-src]').forEach(img => {
        if (shouldSkipProgressiveImage(img)) return;
        clearImageTimeout(img);
        delete img.dataset.progFallbackApplied;
        delete img.dataset.progTimedOut;
        delete img.dataset.progFailed;
        enhanceImageElement(img);
    });
    root.querySelectorAll<HTMLElement & { reloadFromPreferences?: () => void }>('trip-media-gallery').forEach(el => {
        el.reloadFromPreferences?.();
    });
}

function enhanceSubtreeImages(node: Node): void {
    if (node instanceof HTMLImageElement) {
        if (!shouldSkipProgressiveImage(node)) enhanceImageElement(node);
        return;
    }
    if (node instanceof Element && !node.matches?.('.leaflet-tile-pane, .maplibregl-canvas-container')) {
        node.querySelectorAll<HTMLImageElement>('img').forEach(enhanceImageElement);
    }
}

export function initProgressiveImageLoader(): void {
    if (isLoaderInitialized || typeof document === 'undefined') return;
    isLoaderInitialized = true;

    document.querySelectorAll<HTMLImageElement>('img').forEach(enhanceImageElement);
    if (typeof MutationObserver === 'undefined') return;

    const observer = new MutationObserver(mutations => {
        for (const mutation of mutations) {
            if (mutation.type === 'childList') {
                mutation.addedNodes.forEach(enhanceSubtreeImages);
            } else if (mutation.type === 'attributes' && mutation.target instanceof HTMLImageElement) {
                const targetImage = mutation.target;
                if (shouldSkipProgressiveImage(targetImage)) continue;
                const nextSrc = (targetImage.getAttribute('src') || '').trim();
                if (!nextSrc || isFallbackDataUri(nextSrc)) continue;
                const prevOrig = targetImage.dataset.origSrc;
                if (isExternalHttpImageUrl(nextSrc) && prevOrig && nextSrc !== optimizeWebImageUrl(prevOrig, { quality: currentQualityPreset, slot: resolveDisplaySlot(targetImage), preferAvif: currentQualityPreset === 'saver' })) {
                    targetImage.dataset.origSrc = nextSrc;
                }
                clearImageTimeout(targetImage);
                delete targetImage.dataset.progFallbackApplied;
                delete targetImage.dataset.progTimedOut;
                delete targetImage.dataset.progFailed;
                enhanceImageElement(targetImage);
            }
        }
    });
    observer.observe(document.documentElement, {
        childList: true, subtree: true, attributes: true, attributeFilter: ['src']
    });
}
