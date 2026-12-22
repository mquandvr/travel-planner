const PLACE_FALLBACK_SVG = [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 100" fill="none">',
    '<rect width="160" height="100" rx="8" fill="#e2e8f0"/>',
    '<path d="M80 28c-9.94 0-18 8.06-18 18 0 13.5 18 30 18 30s18-16.5 18-30c0-9.94-8.06-18-18-18zm0 24.5a6.5 6.5 0 1 1 0-13 6.5 6.5 0 0 1 0 13z" fill="#64748b"/>',
    '</svg>'
].join('');

const HOTEL_FALLBACK_SVG = [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 100" fill="none">',
    '<rect width="160" height="100" rx="8" fill="#e2e8f0"/>',
    '<path d="M52 58a7 7 0 1 0 0-14 7 7 0 0 0 0 14zm56-16H68v20H40V32h-6v42h6v-8h72v8h6V48a10 10 0 0 0-10-10z" fill="#64748b"/>',
    '</svg>'
].join('');

const PLACE_FALLBACK_DATA_URI = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(PLACE_FALLBACK_SVG)}`;
const HOTEL_FALLBACK_DATA_URI = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(HOTEL_FALLBACK_SVG)}`;

export const DEFAULT_IMAGE_LOAD_TIMEOUT_MS = 6000;

const MEDIA_CONTAINER_SELECTOR = [
    '.tp-map-popup-cover',
    '.tp-hotel-media',
    '.tp-popup-thumb',
    '.tp-gallery-stage',
    '.tp-gallery-thumb',
    '.tp-trip-cover',
    '.tp-history-cover'
].join(', ');

const IMAGE_TIMEOUT_MAP = new WeakMap<HTMLImageElement, ReturnType<typeof setTimeout>>();
const LOADING_STARTED_AT = new Map<string, number>();
const TIMED_OUT_IMAGE_URLS = new Set<string>();

let isLoaderInitialized = false;
let currentTimeoutMs = DEFAULT_IMAGE_LOAD_TIMEOUT_MS;

export function resetProgressiveImageCache(): void {
    LOADING_STARTED_AT.clear();
    TIMED_OUT_IMAGE_URLS.clear();
}

export function setImageLoadTimeoutMs(timeoutMs: number): void {
    currentTimeoutMs = Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : DEFAULT_IMAGE_LOAD_TIMEOUT_MS;
    resetProgressiveImageCache();
}

export function getImageLoadTimeoutMs(): number {
    return currentTimeoutMs;
}

export function getFallbackImageDataUri(kind: 'hotel' | 'place' = 'place'): string {
    return kind === 'hotel' ? HOTEL_FALLBACK_DATA_URI : PLACE_FALLBACK_DATA_URI;
}

function clearImageTimeout(imageElement: HTMLImageElement): void {
    const existingTimer = IMAGE_TIMEOUT_MAP.get(imageElement);
    if (existingTimer !== undefined) {
        clearTimeout(existingTimer);
        IMAGE_TIMEOUT_MAP.delete(imageElement);
    }
}

function resolveFallbackKind(imageElement: HTMLImageElement): 'hotel' | 'place' {
    if (imageElement.closest('.tp-hotel-card, .tp-hmap-popup, .tp-hotel-media, #tp-hotel-gallery-dialog')) {
        return 'hotel';
    }
    const cls = `${imageElement.className} ${imageElement.alt}`.toLowerCase();
    return /hotel|khách sạn|resort|homestay/.test(cls) ? 'hotel' : 'place';
}

function shouldSkipImage(imageElement: HTMLImageElement): boolean {
    if (
        imageElement.classList.contains('tp-map-tile')
        || imageElement.classList.contains('leaflet-tile')
        || imageElement.dataset.noProgressiveImg === '1'
    ) {
        return true;
    }
    const attrW = Number(imageElement.getAttribute('width') || 0);
    const attrH = Number(imageElement.getAttribute('height') || 0);
    if ((attrW > 0 && attrW < 32) || (attrH > 0 && attrH < 32)) {
        return true;
    }
    return false;
}

function findMediaHost(imageElement: HTMLImageElement): HTMLElement | null {
    const parent = imageElement.parentElement;
    if (!parent) return null;
    if (parent.matches(MEDIA_CONTAINER_SELECTOR)) return parent;
    if (parent.childElementCount === 1 && (parent.textContent || '').trim() === '') {
        return parent;
    }
    return null;
}

function applyImageLoadingAttributes(imageElement: HTMLImageElement): void {
    if (!imageElement.hasAttribute('decoding')) {
        imageElement.decoding = 'async';
    }
    if (!imageElement.hasAttribute('loading') && imageElement.getAttribute('fetchpriority') !== 'high') {
        const rect = imageElement.getBoundingClientRect();
        const isBelowFold = (rect.width === 0 && rect.height === 0) || rect.top > window.innerHeight;
        if (isBelowFold) {
            imageElement.loading = 'lazy';
        }
    }
}

function markImageLoaded(imageElement: HTMLImageElement): void {
    clearImageTimeout(imageElement);
    if (!imageElement.classList.contains('is-fallback')) {
        const rawSrc = (imageElement.getAttribute('src') || '').trim();
        if (rawSrc) {
            LOADING_STARTED_AT.delete(rawSrc);
            TIMED_OUT_IMAGE_URLS.delete(rawSrc);
        }
    }
    imageElement.classList.add('is-loaded');
    imageElement.classList.remove('is-loading');
    const host = findMediaHost(imageElement);
    if (host) host.classList.remove('tp-img-skeleton');
}

function handleImageError(imageElement: HTMLImageElement): void {
    clearImageTimeout(imageElement);
    const isTimedOut = imageElement.dataset.progTimedOut === '1';
    const customFallback = imageElement.dataset.fallbackSrc;
    if (!isTimedOut && customFallback && imageElement.dataset.fbApplied !== '1') {
        imageElement.dataset.fbApplied = '1';
        imageElement.src = customFallback;
        return;
    }
    if (imageElement.dataset.progFallbackApplied === '1') {
        markImageLoaded(imageElement);
        return;
    }
    imageElement.dataset.progFallbackApplied = '1';
    imageElement.hidden = false;
    imageElement.classList.add('is-fallback');
    imageElement.src = getFallbackImageDataUri(resolveFallbackKind(imageElement));
    markImageLoaded(imageElement);
}

function markImageLoading(imageElement: HTMLImageElement): void {
    clearImageTimeout(imageElement);
    const rawSrc = (imageElement.getAttribute('src') || '').trim();
    if (rawSrc && TIMED_OUT_IMAGE_URLS.has(rawSrc)) {
        imageElement.dataset.progTimedOut = '1';
        imageElement.classList.remove('is-loading');
        handleImageError(imageElement);
        return;
    }
    const now = Date.now();
    let startedAt = now;
    if (rawSrc) {
        const existingStart = LOADING_STARTED_AT.get(rawSrc);
        if (existingStart !== undefined) {
            startedAt = existingStart;
        } else {
            LOADING_STARTED_AT.set(rawSrc, now);
        }
    }
    const remainingMs = Math.max(0, currentTimeoutMs - (now - startedAt));
    if (remainingMs === 0) {
        if (rawSrc) {
            TIMED_OUT_IMAGE_URLS.add(rawSrc);
            LOADING_STARTED_AT.delete(rawSrc);
        }
        imageElement.dataset.progTimedOut = '1';
        imageElement.classList.remove('is-loading');
        handleImageError(imageElement);
        return;
    }
    imageElement.classList.remove('is-loaded', 'is-fallback');
    imageElement.classList.add('is-loading');
    const host = findMediaHost(imageElement);
    if (host) {
        imageElement.classList.remove('is-standalone');
        host.classList.add('tp-img-skeleton');
    } else {
        imageElement.classList.add('is-standalone');
    }
    const timer = setTimeout(() => {
        IMAGE_TIMEOUT_MAP.delete(imageElement);
        if (imageElement.classList.contains('is-loaded') || imageElement.dataset.progFallbackApplied === '1') {
            return;
        }
        if (rawSrc) {
            TIMED_OUT_IMAGE_URLS.add(rawSrc);
            LOADING_STARTED_AT.delete(rawSrc);
        }
        imageElement.dataset.progTimedOut = '1';
        imageElement.classList.remove('is-loading');
        handleImageError(imageElement);
    }, remainingMs);
    IMAGE_TIMEOUT_MAP.set(imageElement, timer);
}

export function enhanceImageElement(imageElement: HTMLImageElement): void {
    if (shouldSkipImage(imageElement)) return;
    applyImageLoadingAttributes(imageElement);
    imageElement.classList.add('tp-prog-img');

    if (imageElement.dataset.progImgBound !== '1') {
        imageElement.dataset.progImgBound = '1';
        imageElement.addEventListener('load', () => {
            if (imageElement.naturalWidth > 0) {
                markImageLoaded(imageElement);
            }
        });
        imageElement.addEventListener('error', () => {
            handleImageError(imageElement);
        });
    }

    const rawSrc = (imageElement.getAttribute('src') || '').trim();
    if (!rawSrc) return;
    if (imageElement.complete) {
        if (imageElement.naturalWidth > 0) {
            markImageLoaded(imageElement);
        } else {
            handleImageError(imageElement);
        }
    } else {
        markImageLoading(imageElement);
    }
}

function enhanceSubtreeImages(node: Node): void {
    if (node instanceof HTMLImageElement) {
        enhanceImageElement(node);
        return;
    }
    if (node instanceof Element) {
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
                const nextSrc = (targetImage.getAttribute('src') || '').trim();
                if (nextSrc && nextSrc !== PLACE_FALLBACK_DATA_URI && nextSrc !== HOTEL_FALLBACK_DATA_URI) {
                    clearImageTimeout(targetImage);
                    delete targetImage.dataset.progFallbackApplied;
                    delete targetImage.dataset.progTimedOut;
                    enhanceImageElement(targetImage);
                }
            }
        }
    });
    observer.observe(document.documentElement, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['src']
    });
}
