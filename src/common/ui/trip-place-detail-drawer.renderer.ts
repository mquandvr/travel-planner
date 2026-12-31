import { escapeHtml, type LangCode } from '../../core';
import { formatHotelStars } from '../formatters/datetime.helper';
import type { HotelStayContext } from '../formatters/deep-links.helper';
import { getDisplayAddress, getDisplayPlaceName, type PlaceAddressInput } from '../place-address-service';
import { renderVerifiedBadge } from './action-cluster';
import { renderAdaptiveDialogCloseButton } from './trip-fullscreen-view';
import { renderPlaceDetailBodyHtml } from './trip-place-detail-body.renderer';

export interface DrawerNearbyItem {
    id: string;
    name: string;
    category: string;
    categoryLabel: string;
    distanceLabel: string;
    travelHint: string;
}

export interface DrawerReviewItem {
    author: string;
    meta?: string;
    score?: string;
    comment: string;
}

export interface DrawerPrimaryCta {
    attrName: string;
    value: string;
    label: string;
    isSelected?: boolean;
}

export interface PlaceDetailDrawerLabels {
    closeAria: string;
    backLabel: string;
    viewOnMapLabel: string;
    shareCopyLabel: string;
    nearbyTitle: string;
    nearbyEmpty: string;
    reviewsTitle: string;
    amenitiesTitle: string;
    priceCaption: string;
    noPhotoLabel: string;
    loadingPhotoLabel: string;
    topicLabel: string;
    prevPhotoLabel: string;
    nextPhotoLabel: string;
    openGoogleMapsLabel: string;
    openTripLabel?: string;
}

export interface PlaceDetailDrawerModel {
    id: string;
    kind: 'hotel' | 'place' | 'timeline-block';
    surface: 'hotels' | 'food' | 'play' | 'map' | 'days';
    category: string;
    categoryLabel: string;
    lang: LangCode;
    place: PlaceAddressInput;
    hotelStay?: HotelStayContext;
    stars?: string;
    verifiedSource?: string;
    ratingScore?: string;
    ratingScale?: '10' | '5';
    reviewCountText?: string;
    openStatusLabel?: string;
    openStatusClass?: string;
    openHours?: string;
    lastEntry?: string;
    bookingRule?: string;
    crowdTips?: string;
    images: string[];
    description?: string;
    amenities: string[];
    transportHint?: string;
    signatureItems: string[];
    reviews: DrawerReviewItem[];
    nearbyPlaces: DrawerNearbyItem[];
    pricePrimary?: string;
    priceSecondary?: string;
    priceInclusionBadge?: string;
    primaryCta?: DrawerPrimaryCta;
    externalLinks?: Array<{ label: string; href: string }>;
    canLocateOnMap: boolean;
    locateId: string;
    labels: PlaceDetailDrawerLabels;
}

export function renderPlaceDetailDrawerMarkup(model: PlaceDetailDrawerModel | null): string {
    if (!model) return '';
    const displayName = getDisplayPlaceName(model.place, model.lang);
    const displayAddr = getDisplayAddress(model.place, model.lang);

    return `
    <trip-place-detail-drawer data-drawer-id="${escapeHtml(model.id)}" data-drawer-surface="${escapeHtml(model.surface)}">
    <dialog class="tp-detail-drawer-dialog" id="tp-place-detail-drawer" aria-labelledby="tp-drawer-title">
        <div class="tp-drawer-shell">
            <header class="tp-drawer-topbar">
                <div class="tp-drawer-topbar-main">
                    <span class="tp-cat-pill is-${escapeHtml(model.category)}">${escapeHtml(model.categoryLabel)}</span>
                    ${formatHotelStars(model.stars) ? `<span class="tp-hotel-stars">${escapeHtml(formatHotelStars(model.stars))}</span>` : ''}
                    ${renderVerifiedBadge(model.verifiedSource, 'Verified')}
                    <h3 class="tp-drawer-top-title" id="tp-drawer-title">${escapeHtml(displayName)}</h3>
                </div>
                ${renderAdaptiveDialogCloseButton({
                    id: 'btn-detail-drawer-close',
                    closeAriaLabel: model.labels.closeAria,
                    backLabel: model.labels.backLabel,
                    className: 'tp-drawer-close-btn'
                })}
            </header>

            <div class="tp-drawer-scroll-body" id="tp-drawer-scroll-body">
                ${renderPlaceDetailBodyHtml(model, displayName, displayAddr)}
            </div>
        </div>
    </dialog>
    </trip-place-detail-drawer>`;
}
