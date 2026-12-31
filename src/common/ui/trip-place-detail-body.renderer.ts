import { escapeHtml } from '../../core';
import { formatHotelStars } from '../formatters/datetime.helper';
import { getDisplayAddress, getDisplayPlaceName } from '../place-address-service';
import { renderCloseButton, renderVerifiedBadge } from './action-cluster';
import { normalizeMediaTopic } from './image-fallback.helper';
import { isFailedImageUrl, isTimedOutImageUrl } from './image-progressive-loader';
import { renderTripMediaGallery, resolveGalleryImageUrl, sanitizeGalleryImages } from './trip-media-gallery.renderer';
import { renderTripPlaceActions } from './trip-place-actions';
import { deduplicateCanonicalDrawerImages, renderDrawerOperationalMetaHtml } from './trip-place-detail-meta.helper';
import { renderTripSkeletonPlayer } from './trip-skeleton-player';
import type { PlaceDetailDrawerModel } from './trip-place-detail-drawer.renderer';

const PIN_SVG = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>';

export function renderBentoGalleryHtml(model: PlaceDetailDrawerModel, displayName: string): string {
    const topic = normalizeMediaTopic(model.category);
    const placeProfile = {
        name: displayName,
        category: (topic === 'food' ? 'food' : (topic === 'hotel' ? 'hotel' : 'play')) as 'food' | 'hotel' | 'play'
    };
    const allImages = deduplicateCanonicalDrawerImages(sanitizeGalleryImages(model.images || [], 20, placeProfile))
        .filter(u => !isFailedImageUrl(u) && !isTimedOutImageUrl(u));
    const shownImages = allImages.slice(0, 5);
    const count = shownImages.length;
    const extraCount = Math.max(0, allImages.length - 5);
    const mainGallery = renderTripMediaGallery({
        topic,
        images: allImages,
        alt: displayName,
        activeIndex: 0,
        aspect: '16/10',
        variant: 'dialog',
        maxThumbs: Math.max(1, allImages.length),
        hideThumbs: true,
        noPhotoLabel: model.labels.noPhotoLabel,
        loadingLabel: model.labels.loadingPhotoLabel,
        topicLabel: model.labels.topicLabel,
        prevLabel: model.labels.prevPhotoLabel,
        nextLabel: model.labels.nextPhotoLabel,
        thumbsAriaLabel: displayName
    });
    if (count <= 1) {
        return `<div class="tp-drawer-bento is-single is-count-1">${mainGallery}</div>`;
    }
    const sideImages = shownImages.slice(1);
    const moreLabel = model.lang === 'en' ? 'photos' : 'ảnh';
    return `
    <div class="tp-drawer-bento is-count-${count}">
        <div class="tp-drawer-bento-hero">${mainGallery}</div>
        <div class="tp-drawer-bento-grid is-tiles-${sideImages.length}">
            ${sideImages.map((url, idx) => {
                const isWideTop = count === 4 && idx === 0;
                const isLastMore = extraCount > 0 && idx === sideImages.length - 1;
                return `
                <button type="button" class="tp-drawer-bento-tile tp-img-skeleton${isWideTop ? ' is-span-wide' : ''}" data-drawer-bento-idx="${idx + 1}" aria-label="${escapeHtml(displayName)} #${idx + 2}">
                    ${renderTripSkeletonPlayer({ aspect: '16/10', variant: 'media-thumb', isHidden: false })}
                    <img src="${escapeHtml(resolveGalleryImageUrl(url, 'card'))}" alt="${escapeHtml(displayName)}" width="320" height="200" loading="lazy" decoding="async">
                    ${isLastMore ? `<span class="tp-drawer-bento-more tp-mono">+${extraCount} ${escapeHtml(moreLabel)}</span>` : ''}
                </button>`;
            }).join('')}
        </div>
    </div>`;
}

export function renderPlaceDetailBodyHtml(model: PlaceDetailDrawerModel, displayName: string, displayAddr: string): string {
    const hasRating = Boolean(model.ratingScore);
    const scoreSuffix = model.ratingScale === '10' ? '/10' : '/5';
    const amenityChips = [
        ...model.amenities.slice(0, 8),
        ...model.signatureItems.slice(0, 5)
    ].filter(Boolean);

    return `
        <div class="tp-drawer-head-block">
            <div class="tp-drawer-head-info">
                <h2 class="tp-drawer-heading">${escapeHtml(displayName)}</h2>
                ${displayAddr ? `<p class="tp-drawer-addr">${PIN_SVG}<span>${escapeHtml(displayAddr)}</span></p>` : ''}
                <div class="tp-drawer-meta-badges">
                    ${model.openStatusLabel ? `<span class="tp-open-badge ${escapeHtml(model.openStatusClass || 'is-unknown')}">${escapeHtml(model.openStatusLabel)}</span>` : ''}
                    ${model.openHours ? `<span class="tp-drawer-hours tp-mono">🕐 ${escapeHtml(model.openHours)}</span>` : ''}
                    ${model.transportHint ? `<span class="tp-drawer-hint-pill">${escapeHtml(model.transportHint)}</span>` : ''}
                </div>
            </div>
            <div class="tp-drawer-head-actions">
                ${model.canLocateOnMap ? `
                    <button type="button" class="btn btn-sm tp-drawer-map-btn" data-drawer-view-map="${escapeHtml(model.locateId)}" data-drawer-surface="${escapeHtml(model.surface)}">
                        ${PIN_SVG}<span>${escapeHtml(model.labels.viewOnMapLabel)}</span>
                    </button>` : ''}
                ${renderTripPlaceActions({
                    place: model.place,
                    hotelStay: model.hotelStay,
                    variant: 'card'
                })}
            </div>
        </div>

        ${renderBentoGalleryHtml(model, displayName)}

        ${renderDrawerOperationalMetaHtml({
            place: model.place,
            lang: model.lang,
            lastEntry: model.lastEntry,
            bookingRule: model.bookingRule,
            crowdTips: model.crowdTips
        })}

        ${amenityChips.length > 0 ? `
        <section class="tp-drawer-amenities" aria-label="${escapeHtml(model.labels.amenitiesTitle)}">
            ${amenityChips.map(chip => `<span class="tp-drawer-chip">${escapeHtml(chip)}</span>`).join('')}
        </section>` : ''}

        <div class="tp-drawer-columns">
            <div class="tp-drawer-main-col">
                ${hasRating ? `
                <section class="tp-drawer-rating-card">
                    <span class="tp-drawer-score-badge tp-mono">${escapeHtml(model.ratingScore!)}<small>${scoreSuffix}</small></span>
                    <div class="tp-drawer-rating-meta">
                        ${model.reviewCountText ? `<span class="tp-muted">${escapeHtml(model.reviewCountText)}</span>` : ''}
                        ${model.description ? `<p class="tp-drawer-desc">${escapeHtml(model.description)}</p>` : ''}
                    </div>
                </section>` : (model.description ? `<p class="tp-drawer-desc">${escapeHtml(model.description)}</p>` : '')}

                ${model.reviews.length > 0 ? `
                <section class="tp-drawer-section" aria-label="${escapeHtml(model.labels.reviewsTitle)}">
                    <h4 class="tp-drawer-sec-title">${escapeHtml(model.labels.reviewsTitle)}</h4>
                    <div class="tp-drawer-reviews">
                        ${model.reviews.slice(0, 3).map(rv => `
                            <blockquote class="tp-drawer-review-item">
                                <div class="tp-drawer-review-head">
                                    <strong>${escapeHtml(rv.author)}</strong>
                                    ${rv.meta ? `<span class="tp-muted">${escapeHtml(rv.meta)}</span>` : ''}
                                    ${rv.score ? `<span class="tp-mono tp-review-score">${escapeHtml(rv.score)}</span>` : ''}
                                </div>
                                <p>${escapeHtml(rv.comment)}</p>
                            </blockquote>
                        `).join('')}
                    </div>
                </section>` : ''}

                <section class="tp-drawer-section" aria-label="${escapeHtml(model.labels.nearbyTitle)}">
                    <h4 class="tp-drawer-sec-title">${escapeHtml(model.labels.nearbyTitle)}</h4>
                    ${model.nearbyPlaces.length === 0
                        ? `<p class="tp-muted tp-drawer-empty">${escapeHtml(model.labels.nearbyEmpty)}</p>`
                        : `<ul class="tp-drawer-nearby-list">
                            ${model.nearbyPlaces.map(np => `
                                <li class="tp-drawer-nearby-item">
                                    <div class="tp-drawer-nearby-info">
                                        <strong>${escapeHtml(np.name)}</strong>
                                        <span class="tp-cat-pill is-${escapeHtml(np.category)}">${escapeHtml(np.categoryLabel)}</span>
                                    </div>
                                    <div class="tp-drawer-nearby-dist tp-mono">
                                        <strong>${escapeHtml(np.distanceLabel)}</strong>
                                        <span class="tp-muted">${escapeHtml(np.travelHint)}</span>
                                    </div>
                                </li>
                            `).join('')}
                        </ul>`}
                </section>
            </div>

            <aside class="tp-drawer-sticky-aside">
                <div class="tp-drawer-action-card">
                    <span class="tp-drawer-price-cap">${escapeHtml(model.labels.priceCaption)}</span>
                    ${model.priceInclusionBadge
                        ? `<div class="tp-drawer-inclusion-badge">${escapeHtml(model.priceInclusionBadge)}</div>`
                        : (model.pricePrimary ? `<strong class="tp-drawer-price-val tp-mono">${escapeHtml(model.pricePrimary)}</strong>` : '')}
                    ${model.priceSecondary ? `<span class="tp-muted tp-mono tp-drawer-price-sub">${escapeHtml(model.priceSecondary)}</span>` : ''}
                    ${model.primaryCta ? `
                        <button type="button" class="btn btn-accent tp-drawer-cta-btn${model.primaryCta.isSelected ? ' is-selected' : ''}"
                            ${model.primaryCta.attrName}="${escapeHtml(model.primaryCta.value)}"
                            data-drawer-primary-cta="1"
                            aria-pressed="${model.primaryCta.isSelected ? 'true' : 'false'}">
                            ${escapeHtml(model.primaryCta.label)}
                        </button>` : ''}
                    ${model.externalLinks && model.externalLinks.length > 0 ? `
                        <div class="tp-drawer-ext-links">
                            ${model.externalLinks.map(lnk => `<a class="btn btn-sm" href="${escapeHtml(lnk.href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(lnk.label)} ↗</a>`).join('')}
                        </div>` : ''}
                </div>
            </aside>
        </div>`;
}

export function renderInPlaceListDetailMarkup(model: PlaceDetailDrawerModel | null): string {
    if (!model) return '';
    const displayName = getDisplayPlaceName(model.place, model.lang);
    const displayAddr = getDisplayAddress(model.place, model.lang);
    return `
    <article class="tp-inline-detail-panel" data-inline-detail-id="${escapeHtml(model.id)}" data-inline-detail-surface="${escapeHtml(model.surface)}" role="region" aria-labelledby="tp-inline-detail-title">
        <header class="tp-drawer-topbar tp-inline-detail-topbar">
            <div class="tp-drawer-topbar-main">
                <span class="tp-cat-pill is-${escapeHtml(model.category)}">${escapeHtml(model.categoryLabel)}</span>
                ${formatHotelStars(model.stars) ? `<span class="tp-hotel-stars">${escapeHtml(formatHotelStars(model.stars))}</span>` : ''}
                ${renderVerifiedBadge(model.verifiedSource, 'Verified')}
                <h3 class="tp-drawer-top-title" id="tp-inline-detail-title">${escapeHtml(displayName)}</h3>
            </div>
            ${renderCloseButton({
                id: 'btn-inline-detail-close',
                ariaLabel: model.labels.closeAria,
                className: 'tp-drawer-close-btn tp-inline-detail-close-btn',
                dataAttrs: { 'data-inline-detail-close': '1' }
            })}
        </header>
        <div class="tp-drawer-scroll-body tp-inline-detail-body">
            ${renderPlaceDetailBodyHtml(model, displayName, displayAddr)}
        </div>
    </article>`;
}
