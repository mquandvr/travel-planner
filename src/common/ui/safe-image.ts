import { escapeHtml } from '../../core';
import { sanitizeCspSafeImageUrl } from './image-url-optimizer.helper';

export interface SafeImageOptions {
    src?: string;
    alt: string;
    className: string;
    fallbackSrc?: string;
    emptyHtml?: string;
    width?: number;
    height?: number;
    loading?: 'lazy' | 'eager';
    fetchPriority?: 'high' | 'low' | 'auto';
    topic?: string;
    placeName?: string;
}

export function renderSafeImage(opts: SafeImageOptions): string {
    const src = sanitizeCspSafeImageUrl(opts.src || '');
    if (!src) {
        return opts.emptyHtml ?? '';
    }
    const widthAttr = opts.width ? ` width="${opts.width}"` : '';
    const heightAttr = opts.height ? ` height="${opts.height}"` : '';
    const safeFallback = opts.fallbackSrc ? sanitizeCspSafeImageUrl(opts.fallbackSrc) : '';
    const fbAttr = safeFallback ? ` data-fallback-src="${escapeHtml(safeFallback)}"` : '';
    const topicAttr = opts.topic ? ` data-topic="${escapeHtml(opts.topic)}"` : '';
    const nameAttr = opts.placeName ? ` data-place-name="${escapeHtml(opts.placeName)}"` : '';
    const priorityAttr = opts.fetchPriority ? ` fetchpriority="${opts.fetchPriority}"` : '';
    const loading = opts.loading ?? 'lazy';
    return `<img class="${escapeHtml(opts.className)}" src="${escapeHtml(src)}" alt="${escapeHtml(opts.alt)}"${widthAttr}${heightAttr} loading="${loading}"${priorityAttr} decoding="async" data-safe-img="1"${fbAttr}${topicAttr}${nameAttr}>`;
}

export function bindSafeImages(root: ParentNode): void {
    root.querySelectorAll<HTMLImageElement>('img[data-safe-img], img.tp-place-thumb').forEach(img => {
        if (img.dataset.safeImgBound === '1') return;
        img.dataset.safeImgBound = '1';
        img.addEventListener('error', () => {
            const fb = img.dataset.fallbackSrc;
            if (fb && img.dataset.fbApplied !== '1') {
                img.dataset.fbApplied = '1';
                img.src = fb;
                return;
            }
            if (img.dataset.progImgBound !== '1') {
                img.hidden = true;
            }
        });
    });
}
