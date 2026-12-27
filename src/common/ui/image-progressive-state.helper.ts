import type { ImageQualityPreset } from '../../core/ui/ui-preferences.store';
import {
    DETAIL_SLOT_SELECTOR, MEDIA_CONTAINER_SELECTOR,
    isAboveTheFoldLcpImage, isFallbackDataUri
} from './image-fallback.helper';
import { buildLqipImageUrl, type ImageDisplaySlot } from './image-url-optimizer.helper';
import { setHostSkeletonVisible } from './trip-skeleton-player';

export const DEFAULT_IMAGE_LOAD_TIMEOUT_MS = 5000;

export const IMAGE_TIMEOUT_MAP = new WeakMap<HTMLImageElement, ReturnType<typeof setTimeout>>();
export const LOADING_STARTED_AT = new Map<string, number>();
export const TIMED_OUT_IMAGE_URLS = new Set<string>();
export const FAILED_IMAGE_URLS = new Set<string>();
export const PRELOADED_IMAGE_URLS = new Set<string>();

let currentTimeoutMs = DEFAULT_IMAGE_LOAD_TIMEOUT_MS;
let currentQualityPreset: ImageQualityPreset = 'balanced';

export function resetProgressiveImageCache(): void {
    LOADING_STARTED_AT.clear();
    TIMED_OUT_IMAGE_URLS.clear();
    FAILED_IMAGE_URLS.clear();
    PRELOADED_IMAGE_URLS.clear();
}

export function isFailedImageUrl(rawUrl: string): boolean {
    return FAILED_IMAGE_URLS.has(String(rawUrl || '').trim());
}

export function markFailedImageUrl(rawUrl: string): void {
    const u = String(rawUrl || '').trim();
    if (u && !isFallbackDataUri(u)) FAILED_IMAGE_URLS.add(u);
}

export function isTimedOutImageUrl(rawUrl: string): boolean {
    return TIMED_OUT_IMAGE_URLS.has(String(rawUrl || '').trim());
}

export function markTimedOutImageUrl(rawUrl: string): void {
    const u = String(rawUrl || '').trim();
    if (u && !isFallbackDataUri(u)) {
        TIMED_OUT_IMAGE_URLS.add(u);
        LOADING_STARTED_AT.delete(u);
    }
}

export function setImageLoadTimeoutMs(timeoutMs: number): void {
    currentTimeoutMs = Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : DEFAULT_IMAGE_LOAD_TIMEOUT_MS;
    resetProgressiveImageCache();
}

export function getImageLoadTimeoutMs(): number {
    return currentTimeoutMs;
}

export function setImageQualityMode(quality: ImageQualityPreset): void {
    currentQualityPreset = quality;
    resetProgressiveImageCache();
}

export function getImageQualityMode(): ImageQualityPreset {
    return currentQualityPreset;
}

export function resolveDisplaySlot(imageElement: HTMLImageElement): ImageDisplaySlot {
    if (imageElement.closest?.('.tp-gallery-stage, #tp-hotel-gallery-dialog')) return 'gallery';
    return imageElement.closest?.(DETAIL_SLOT_SELECTOR) ? 'detail' : 'list';
}

export function clearImageTimeout(imageElement: HTMLImageElement): void {
    const existingTimer = IMAGE_TIMEOUT_MAP.get(imageElement);
    if (existingTimer !== undefined) {
        clearTimeout(existingTimer);
        IMAGE_TIMEOUT_MAP.delete(imageElement);
    }
}

export function findMediaHost(imageElement: HTMLImageElement): HTMLElement | null {
    const parent = imageElement.parentElement;
    if (!parent) return null;
    if (parent.matches?.(MEDIA_CONTAINER_SELECTOR) || parent.classList?.contains('tp-img-skeleton')) return parent;
    return parent.childElementCount === 1 && (parent.textContent || '').trim() === '' ? parent : null;
}

export function clearLqipState(imageElement: HTMLImageElement, host?: HTMLElement | null): void {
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

export function applyLqipBackdrop(imageElement: HTMLImageElement, host: HTMLElement | null, origSrc: string): void {
    const lqipUrl = buildLqipImageUrl(origSrc, 56);
    if (!lqipUrl || FAILED_IMAGE_URLS.has(lqipUrl) || lqipUrl === origSrc) return;
    const safeCssVal = `url("${lqipUrl.replace(/"/g, '%22')}")`;
    const target = host || imageElement;
    target.style?.setProperty?.('--tp-lqip-url', safeCssVal);
    target.classList.add('has-lqip');
}

export function applyImageLoadingAttributes(imageElement: HTMLImageElement): boolean {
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
