import {
    TILE_SIZE,
    bindMapLinkClusters,
    buildCopyAddressText,
    buildCopyAddressToastMessage,
    copyButtonWithFeedback,
    getDisplayAddress,
    getDisplayPlaceName,
    normalizeMediaTopic,
    renderCloseButton,
    renderCopyAddressButton as renderCommonCopyAddressButton,
    renderTripMediaGallery,
    renderTripPlaceActions,
    renderVerifiedBadge,
    latLngToWorld,
    type MapLinksInput
} from '../../../common';
import { currentLang, escapeHtml, isOfflineOrDataSaverMode, t } from '../../../core';
import type { OptimizedDayRoute, PlaceCategory, TripPlace } from '../../../core';
import { checkOpeningStatus, formatLocalClockNote, formatMapLocalClock, getDestinationTimeZone } from '../../itinerary/domain/timezone-hours.helper';
import { enrichPlaceMeta, getPlaceCategoryIcon, getPlaceImages } from '../../itinerary/domain/place-media.helper';

export { TILE_SIZE, buildCopyAddressText, latLngToWorld };
export const DAY_COLORS = ['#0f766e', '#2563eb', '#be123c', '#b45309', '#6d28d9', '#0e7490', '#a21caf'];

export interface TripMapData {
    tripId?: string;
    places: TripPlace[];
    routes: OptimizedDayRoute[];
    activeDay: number;
    focusedPlaceId?: string | null;
    destinationKey?: string;
    destinationCity?: string;
    destLat?: number;
    destLng?: number;
    pinMode?: 'order' | 'price';
    priceMultiplier?: number;
    areaSearchCategory?: 'food' | 'play';
    scheduleMetaById?: Record<string, { timeLabel?: string; costLabel?: string }>;
    hotelCoords?: { lat: number; lng: number } | null;
}

export function formatMapPricePill(priceVnd: number, lang: 'vi' | 'en'): string {
    if (!Number.isFinite(priceVnd) || priceVnd <= 0) {
        return lang === 'en' ? 'Free' : 'Miễn phí';
    }
    if (priceVnd >= 1_000_000) {
        const m = priceVnd / 1_000_000;
        return `${m >= 10 ? Math.round(m) : m.toFixed(1).replace(/\.0$/, '')}tr`;
    }
    return `${Math.max(1, Math.round(priceVnd / 1000))}k`;
}


export function categoryIconSvg(category: PlaceCategory): string {
    if (category === 'airport') {
        return `<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"/></svg>`;
    }
    if (category === 'station') {
        return `<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M12 2c-4 0-8 .5-8 4v9.5A3.5 3.5 0 0 0 7.5 19L6 20.5v.5h2.23l2-2H14l2 2h2v-.5L16.5 19a3.5 3.5 0 0 0 3.5-3.5V6c0-3.5-3.58-4-8-4zM7.5 17A1.5 1.5 0 1 1 9 15.5 1.5 1.5 0 0 1 7.5 17zm3.5-6H6V6h5zm2 0V6h5v5zm3.5 6a1.5 1.5 0 1 1 1.5-1.5 1.5 1.5 0 0 1-1.5 1.5z"/></svg>`;
    }
    if (category === 'hotel') {
        return `<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M7 13c1.66 0 3-1.34 3-3S8.66 7 7 7s-3 1.34-3 3 1.34 3 3 3zm12-6h-8v7H3V5H1v15h2v-3h18v3h2v-9c0-2.21-1.79-4-4-4z"/></svg>`;
    }
    if (category === 'food') {
        return `<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M11 9H9V2H7v7H5V2H3v7c0 2.12 1.66 3.84 3.75 3.97V22h2.5v-9.03C11.34 12.84 13 11.12 13 9V2h-2v7zm5-3v8h2.5v8H21V2c-2.76 0-5 2.24-5 4z"/></svg>`;
    }
    return `<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z"/></svg>`;
}

export function isLowBandwidthOrOffline(): boolean {
    if (typeof __TP_STATIC_MODE__ !== 'undefined' && __TP_STATIC_MODE__) return true;
    return isOfflineOrDataSaverMode();
}

export function renderCopyAddressButton(copyText: string): string {
    return renderCommonCopyAddressButton({
        copyText,
        label: t('res.copyBtn'),
        tip: t('res.copyAddrTip')
    });
}

export function renderDirectionsGroup(
    opts: MapLinksInput & { variant?: 'card' | 'popup' | 'inline-link'; copyText?: string }
): string {
    return renderTripPlaceActions({
        place: opts,
        variant: opts.variant === 'popup' ? 'popup' : (opts.variant === 'inline-link' ? 'inline' : 'card')
    });
}

export function copyAddressWithFeedback(btn: HTMLButtonElement): void {
    const text = btn.dataset.copyAddr || '';
    if (!text) return;
    copyButtonWithFeedback(btn, {
        text,
        copiedLabel: t('res.copiedShort'),
        defaultLabel: t('res.copyBtn'),
        successMsg: buildCopyAddressToastMessage(text, currentLang()),
        resetMs: 1500
    });
}

export function closeOpenDirectionMenus(root: ParentNode, keepTarget?: EventTarget | null): void {
    const targetElement = keepTarget instanceof Element ? keepTarget : null;
    root.querySelectorAll<HTMLDetailsElement>('details.tp-dir-more[open]').forEach(d => {
        if (!targetElement || !d.contains(targetElement)) d.removeAttribute('open');
    });
}

export function bindDirectionsClusters(root: ParentNode, shouldSkipMapPopup = false): void {
    bindMapLinkClusters(root, copyAddressWithFeedback, shouldSkipMapPopup);
}

export function renderTripMapPopup(focused: TripPlace, destCity: string, isOffline: boolean, popupPhotoIdx: number): string {
    const lang = currentLang();
    const destTz = getDestinationTimeZone(destCity);
    const meta = enrichPlaceMeta(focused, lang);
    const allImages = getPlaceImages(focused);
    const popupImages = isOffline ? allImages.filter(u => u.startsWith('blob:')) : allImages;
    const hasPhoto = popupImages.length > 0;
    const safeIdx = hasPhoto ? (((popupPhotoIdx % popupImages.length) + popupImages.length) % popupImages.length) : 0;
    const mediaTopic = normalizeMediaTopic(focused.category);
    const status = checkOpeningStatus(focused.openHours, destTz, undefined, lang);
    const statusCls = status.code === 'open' || status.code === 'open_24h'
        ? 'is-open'
        : status.code === 'closing_soon'
            ? 'is-closing'
            : status.code === 'closed'
                ? 'is-closed'
                : 'is-unknown';
    const clockNote = destCity ? formatMapLocalClock(destCity, lang) : '';
    const clockTitle = destCity ? formatLocalClockNote(destCity, lang) : '';
    const catIcon = hasPhoto ? '' : getPlaceCategoryIcon(focused.category);
    const popupPlace = {
        name: focused.name,
        address: focused.address,
        addressEn: focused.addressEn,
        addressVi: focused.addressVi,
        addressLocal: focused.addressLocal,
        area: focused.area,
        destination: destCity,
        lat: focused.lat,
        lng: focused.lng,
        googlePlaceId: focused.googlePlaceId,
        bilingual: focused.bilingual
    };
    const displayName = getDisplayPlaceName(popupPlace, lang);
    const displayAddr = getDisplayAddress(popupPlace, lang);
    return `
    <aside class="tp-map-popup" role="dialog" aria-label="${escapeHtml(displayName)}">
        ${renderTripMediaGallery({
            topic: mediaTopic,
            images: popupImages,
            alt: displayName,
            activeIndex: safeIdx,
            aspect: '16/9',
            variant: 'popup',
            maxThumbs: 5,
            noPhotoLabel: t('media.noRealPhoto'),
            loadingLabel: t('media.loadingPhoto'),
            topicLabel: t(`media.topic.${mediaTopic}`),
            prevLabel: t('map.prevPhoto'),
            nextLabel: t('map.nextPhoto'),
            thumbsAriaLabel: displayName,
            prevButtonId: 'btn-popup-img-prev',
            nextButtonId: 'btn-popup-img-next'
        })}
        <div class="tp-map-popup-body">
            <div class="tp-map-popup-head">
                <span class="tp-cat-pill is-${focused.category}">${catIcon ? `${catIcon} ` : ''}${escapeHtml(t(`map.cat.${focused.category}`))}</span>
                ${renderVerifiedBadge(focused.verifiedSource, t('nb.verifiedBadge'))}
                <span class="tp-open-badge ${statusCls}">${escapeHtml(status.label)}</span>
                ${renderCloseButton({ id: 'btn-map-close-popup', ariaLabel: t('btn.close'), className: 'tp-map-popup-close', isCompact: true })}
            </div>
            <h4>${escapeHtml(displayName)}</h4>
            ${meta.hasRating ? `
                <div class="tp-popup-rating tp-mono">
                    <strong>${escapeHtml(meta.ratingText)}</strong>
                    <span class="tp-popup-stars" aria-hidden="true">${escapeHtml(meta.starsHtml)}</span>
                    ${meta.reviewCountText ? `<span class="tp-muted">(${escapeHtml(meta.reviewCountText)})</span>` : ''}
                </div>
            ` : ''}
            ${focused.openHours ? `<p class="tp-popup-hours tp-mono">🕐 ${escapeHtml(focused.openHours)}</p>` : ''}
            ${clockNote ? `<p class="tp-popup-tz-note tp-mono" title="${escapeHtml(clockTitle)}">${escapeHtml(clockNote)}</p>` : ''}
            <div class="tp-map-popup-addr-row">
                <p class="tp-map-popup-addr" title="${escapeHtml(displayAddr)}">📍 ${escapeHtml(displayAddr)}</p>
            </div>
            <p class="tp-map-popup-hl">${escapeHtml(focused.highlight)}</p>
            <div class="tp-popup-tags">
                ${meta.amenityTags.map(tag => `<span class="tp-popup-tag">${escapeHtml(tag)}</span>`).join('')}
            </div>
            ${Array.isArray(focused.signatureItems) && focused.signatureItems.length > 0 ? `
                <div class="tp-sig-row">
                    <span class="tp-sig-label">${escapeHtml(t('place.signatureLabel'))}:</span>
                    ${focused.signatureItems.slice(0, 3).map(sig => `<span class="tp-sig-chip">${escapeHtml(sig)}</span>`).join('')}
                </div>
            ` : ''}
            ${meta.reviews.length > 0 ? `
                <div class="tp-popup-reviews">
                    ${meta.reviews.slice(0, 2).map(rv => `<blockquote class="tp-popup-quote">“${escapeHtml(rv.text)}” <cite>— ${escapeHtml(rv.author)}</cite></blockquote>`).join('')}
                </div>
            ` : `
                <div class="tp-popup-reviews-empty">
                    <span class="tp-muted">${escapeHtml(t('place.noRealReviews'))}</span>
                    <div class="tp-popup-review-links">
                        <a class="tp-empty-ext-link" href="${escapeHtml(meta.googleMapsUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('place.openGoogleMaps'))}</a>
                        <a class="tp-empty-ext-link" href="${escapeHtml(meta.tripComUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('place.openTripCom'))}</a>
                        ${focused.category === 'play' ? `<a class="tp-empty-ext-link" href="${escapeHtml(meta.klookUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('place.openKlook'))}</a>` : ''}
                    </div>
                </div>
            `}
            <div class="tp-map-popup-meta">
                <span class="tp-mono">${escapeHtml(focused.priceNote)}</span>
                <div class="tp-map-popup-actions">
                    ${renderTripPlaceActions({
                        place: popupPlace,
                        variant: 'popup',
                        extraButtonsHtml: focused.sourceLink && /^https?:\/\/.+/i.test(focused.sourceLink.trim())
                            ? [`<a class="tp-source-link-btn" href="${escapeHtml(focused.sourceLink.trim())}" target="_blank" rel="noopener noreferrer">↗ ${escapeHtml(t('tl.sourceLinkBtn'))}</a>`]
                            : []
                    })}
                </div>
            </div>
        </div>
    </aside>`;
}
