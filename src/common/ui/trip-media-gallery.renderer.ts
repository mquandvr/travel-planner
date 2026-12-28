import { escapeHtml } from '../../core';
import { getTopicPlaceholderDataUri, isFallbackDataUri, normalizeMediaTopic } from './image-fallback.helper';
import { getImageQualityMode } from './image-progressive-loader';
import { isExternalHttpImageUrl, optimizeWebImageUrl } from './image-url-optimizer.helper';
import { extractCanonicalMediaFilenameKey, isContradictingImageUrlForPlace, type PlaceImageEntityProfile } from './place-image-relevance.helper';
import { renderTripSkeletonPlayer } from './trip-skeleton-player';

export type MediaGalleryState = 'loading' | 'loaded' | 'fallback';

export interface TripMediaGalleryOptions {
    topic: string;
    images: string[];
    alt: string;
    activeIndex?: number;
    aspect?: '16/9' | '16/10';
    variant?: 'popup' | 'dialog' | 'card';
    noPhotoLabel: string;
    loadingLabel?: string;
    topicLabel?: string;
    prevLabel: string;
    nextLabel: string;
    thumbsAriaLabel?: string;
    maxThumbs?: number;
    thumbLabels?: string[];
    openGalleryHotelId?: string;
    photoCountLabel?: string;
    prevButtonId?: string;
    nextButtonId?: string;
    hideThumbs?: boolean;
}

export function sanitizeGalleryImages(images: string[], maxCount: number, placeProfile?: PlaceImageEntityProfile): string[] {
    const out: string[] = [];
    const seen = new Set<string>();
    for (const raw of images) {
        const clean = String(raw || '').trim();
        const key = extractCanonicalMediaFilenameKey(clean) || clean;
        if (!clean || isFallbackDataUri(clean) || seen.has(key)) continue;
        if (placeProfile && isContradictingImageUrlForPlace(clean, placeProfile)) continue;
        seen.add(key);
        out.push(clean);
        if (out.length >= maxCount) break;
    }
    return out;
}

export function resolveGalleryImageUrl(rawUrl: string, variant: 'popup' | 'dialog' | 'card'): string {
    if (!isExternalHttpImageUrl(rawUrl)) return rawUrl;
    const quality = getImageQualityMode();
    return optimizeWebImageUrl(rawUrl, {
        quality,
        slot: variant === 'dialog' ? 'gallery' : 'detail',
        preferAvif: quality === 'saver'
    });
}

export function renderTripMediaGallery(opts: TripMediaGalleryOptions): string {
    const topic = normalizeMediaTopic(opts.topic);
    const aspect = opts.aspect === '16/10' ? '16/10' : '16/9';
    const variant = opts.variant ?? 'popup';
    const maxThumbs = Math.max(1, opts.maxThumbs ?? 4);
    const urls = sanitizeGalleryImages(
        opts.images || [],
        maxThumbs,
        opts.alt ? { name: opts.alt, category: topic === 'food' ? 'food' : (topic === 'hotel' ? 'hotel' : 'play') } : undefined
    );
    const initialState: MediaGalleryState = urls.length === 0 || getImageQualityMode() === 'text_only' ? 'fallback' : 'loading';
    const safeIdx = urls.length > 0 ? (((opts.activeIndex ?? 0) % urls.length) + urls.length) % urls.length : 0;
    const mainSrc = initialState === 'fallback'
        ? getTopicPlaceholderDataUri(topic)
        : resolveGalleryImageUrl(urls[safeIdx], variant);
    const hasMulti = urls.length > 1 && initialState !== 'fallback';
    const shouldHideThumbs = Boolean(opts.hideThumbs);
    const stageH = aspect === '16/10' ? 300 : 270;
    const prevIdAttr = opts.prevButtonId ? ` id="${escapeHtml(opts.prevButtonId)}"` : '';
    const nextIdAttr = opts.nextButtonId ? ` id="${escapeHtml(opts.nextButtonId)}"` : '';
    const thumbsHtml = (!shouldHideThumbs && urls.length > 1) ? urls.map((url, idx) => {
        const optUrl = initialState === 'fallback' ? '' : resolveGalleryImageUrl(url, variant);
        const thumbLbl = opts.thumbLabels?.[idx] || '';
        const thumbCls = `tp-popup-thumb tp-mg-thumb${variant === 'dialog' ? ' tp-hotel-thumb tp-gallery-thumb' : ''}${initialState === 'loading' ? ' tp-img-skeleton' : ''}${idx === safeIdx ? ' is-active' : ''}`;
        const thumbDataAttr = variant === 'dialog' ? ` data-dialog-thumb-idx="${idx}"` : ` data-popup-thumb-idx="${idx}"`;
        return `<button type="button" class="${thumbCls}" data-mg-thumb-idx="${idx}"${thumbDataAttr} data-thumb-state="${initialState}" aria-label="${escapeHtml(thumbLbl || `${opts.alt} #${idx + 1}`)}" aria-pressed="${idx === safeIdx ? 'true' : 'false'}">${renderTripSkeletonPlayer({ aspect: '7/5', variant: 'thumb', isHidden: initialState !== 'loading' })}<img src="${escapeHtml(optUrl)}" alt="" width="84" height="60" decoding="async" data-no-progressive-img="1" data-mg-thumb-img="${idx}">${thumbLbl ? `<span class="tp-gallery-thumb-lbl">${escapeHtml(thumbLbl)}</span>` : ''}</button>`;
    }).join('') : '';

    return `
    <trip-media-gallery class="tp-mg is-${escapeHtml(variant)}"
        topic="${escapeHtml(topic)}"
        aspect="${escapeHtml(aspect)}"
        variant="${escapeHtml(variant)}"
        state="${initialState}"
        active-index="${safeIdx}"
        max-thumbs="${maxThumbs}"
        images-json="${escapeHtml(JSON.stringify(urls))}"
        no-photo-label="${escapeHtml(opts.noPhotoLabel)}"
        ${shouldHideThumbs ? 'data-hide-thumbs="1"' : ''}
        ${opts.loadingLabel ? `loading-label="${escapeHtml(opts.loadingLabel)}"` : ''}
        aria-busy="${initialState === 'loading' ? 'true' : 'false'}">
        <div class="tp-mg-stage ${variant === 'dialog' ? 'tp-gallery-stage' : 'tp-map-popup-cover'}${initialState === 'loading' ? ' tp-img-skeleton' : ''}${initialState === 'fallback' ? ' is-fallback' : ''}" data-mg-stage="1" aria-busy="${initialState === 'loading' ? 'true' : 'false'}">
            ${renderTripSkeletonPlayer({ aspect, variant: 'stage', label: opts.loadingLabel, isHidden: initialState !== 'loading' })}
            <img class="tp-mg-main-img tp-prog-img${variant === 'dialog' ? '' : ' tp-map-popup-img'}${initialState === 'fallback' ? ' is-fallback is-loaded is-instant' : ' is-loading'}"
                data-mg-main="1" data-no-progressive-img="1" data-topic="${escapeHtml(topic)}"
                ${initialState === 'fallback' ? `data-topic-placeholder="${escapeHtml(topic)}"` : ''}
                src="${escapeHtml(mainSrc)}" alt="${escapeHtml(opts.alt)}" width="480" height="${stageH}" decoding="async">
            <div class="tp-mg-fallback-caption" data-mg-fallback-caption="1"${initialState === 'fallback' ? '' : ' hidden'}>
                ${opts.topicLabel ? `<span class="tp-mg-topic-pill">${escapeHtml(opts.topicLabel)}</span>` : ''}
                <span class="tp-mg-fallback-text">${escapeHtml(opts.noPhotoLabel)}</span>
            </div>
            <button type="button" class="${variant === 'dialog' ? 'tp-gallery-nav' : 'tp-popup-nav'} tp-mg-nav is-prev"${prevIdAttr} data-mg-prev="1" aria-label="${escapeHtml(opts.prevLabel)}"${hasMulti ? '' : ' hidden'}>‹</button>
            <button type="button" class="${variant === 'dialog' ? 'tp-gallery-nav' : 'tp-popup-nav'} tp-mg-nav is-next"${nextIdAttr} data-mg-next="1" aria-label="${escapeHtml(opts.nextLabel)}"${hasMulti ? '' : ' hidden'}>›</button>
            ${opts.openGalleryHotelId ? `<button type="button" class="tp-popup-img-count tp-mg-count tp-mono" data-mg-count="1" data-open-gallery-id="${escapeHtml(opts.openGalleryHotelId)}" data-gallery-idx="${safeIdx}"${hasMulti ? '' : ' hidden'}>${urls.length} ${escapeHtml(opts.photoCountLabel || '')}</button>` : `<span class="tp-popup-img-count tp-mg-count tp-mono" data-mg-count="1"${hasMulti ? '' : ' hidden'}>${safeIdx + 1}/${urls.length}</span>`}
        </div>
        ${shouldHideThumbs ? '' : `<div class="${variant === 'dialog' ? 'tp-gallery-strip' : 'tp-popup-thumbs'} tp-mg-thumbs" data-mg-thumbs="1" role="group" aria-label="${escapeHtml(opts.thumbsAriaLabel || opts.alt)}"${hasMulti ? '' : ' hidden'}>${thumbsHtml}</div>`}
    </trip-media-gallery>`;
}
