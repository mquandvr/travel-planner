import {
    TILE_SIZE,
    bindMapLinkClusters,
    buildCopyAddressText,
    copyButtonWithFeedback,
    renderCopyAddressButton as renderCommonCopyAddressButton,
    renderMapLinkCluster,
    renderVerifiedBadge,
    latLngToWorld,
    type MapLinksInput
} from '../../../common';
import { currentLang, escapeHtml, isOfflineOrDataSaverMode, sanitizeAddressText, t } from '../../../core';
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
    return renderMapLinkCluster({
        ...opts,
        labels: {
            openMap: t('place.openMapMenu'),
            directionsLabel: t('tl.directions'),
            amap: t('place.openAmap'),
            amapShort: t('place.openAmapShort'),
            googleMaps: t('place.openGoogleMaps'),
            appleMaps: t('place.openAppleMaps'),
            moreMaps: t('place.moreMaps'),
            copyBtn: t('res.copyBtn'),
            copyTip: t('res.copyAddrTip')
        }
    });
}

export function copyAddressWithFeedback(btn: HTMLButtonElement): void {
    const text = btn.dataset.copyAddr || '';
    if (!text) return;
    copyButtonWithFeedback(btn, {
        text,
        copiedLabel: t('res.copiedShort'),
        defaultLabel: t('res.copyBtn'),
        successMsg: t('res.copiedAddr'),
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
    const activePhotoUrl = hasPhoto ? popupImages[safeIdx] : '';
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
    const catIcon = getPlaceCategoryIcon(focused.category);
    const displayAddr = sanitizeAddressText(focused.address || focused.area, destCity);
    return `
    <aside class="tp-map-popup" role="dialog" aria-label="${escapeHtml(focused.name)}">
        ${hasPhoto ? `
            <div class="tp-map-popup-cover">
                <img class="tp-map-popup-img" src="${escapeHtml(activePhotoUrl)}" alt="${escapeHtml(focused.name)}" loading="lazy" decoding="async">
                ${popupImages.length > 1 ? `
                    <button type="button" class="tp-popup-nav is-prev" id="btn-popup-img-prev" aria-label="${escapeHtml(t('map.prevPhoto'))}">‹</button>
                    <button type="button" class="tp-popup-nav is-next" id="btn-popup-img-next" aria-label="${escapeHtml(t('map.nextPhoto'))}">›</button>
                    <span class="tp-popup-img-count tp-mono" id="tp-popup-img-count">${safeIdx + 1}/${popupImages.length}</span>
                ` : ''}
            </div>
            ${popupImages.length > 1 ? `
                <div class="tp-popup-thumbs" role="group" aria-label="${escapeHtml(focused.name)}">
                    ${popupImages.slice(0, 6).map((src, idx) => `
                        <button type="button" class="tp-popup-thumb${idx === safeIdx ? ' is-active' : ''}" data-popup-thumb-idx="${idx}" aria-label="${escapeHtml(focused.name)} #${idx + 1}" aria-pressed="${idx === safeIdx ? 'true' : 'false'}">
                            <img src="${escapeHtml(src)}" alt="" width="56" height="40" loading="lazy" decoding="async">
                        </button>
                    `).join('')}
                </div>
            ` : ''}
        ` : `
            <div class="tp-map-popup-cover is-empty">
                <span class="tp-popup-empty-icon" aria-hidden="true">${catIcon}</span>
                <span class="tp-popup-empty-text">${escapeHtml(t('place.noRealPhoto'))}</span>
                <div class="tp-popup-empty-links">
                    <a class="tp-empty-ext-link" href="${escapeHtml(meta.googleMapsUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('place.openGoogleMaps'))}</a>
                    <a class="tp-empty-ext-link" href="${escapeHtml(meta.tripComUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('place.openTripCom'))}</a>
                </div>
            </div>
        `}
        <div class="tp-map-popup-body">
            <div class="tp-map-popup-head">
                <span class="tp-cat-pill is-${focused.category}">${escapeHtml(t(`map.cat.${focused.category}`))}</span>
                ${renderVerifiedBadge(focused.verifiedSource, t('nb.verifiedBadge'))}
                <span class="tp-open-badge ${statusCls}">${escapeHtml(status.label)}</span>
                <button type="button" class="tp-map-popup-close" id="btn-map-close-popup" aria-label="${escapeHtml(t('btn.close'))}">×</button>
            </div>
            <h4>${escapeHtml(focused.name)}</h4>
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
                ${renderDirectionsGroup({ name: focused.name, address: displayAddr, lat: focused.lat, lng: focused.lng, destination: destCity, copyText: buildCopyAddressText(focused.name, displayAddr), variant: 'popup' })}
            </div>
        </div>
    </aside>`;
}
