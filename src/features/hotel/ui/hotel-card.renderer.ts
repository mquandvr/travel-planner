import {
    buildGoogleMapsHotelUrl,
    buildHotelStayContext,
    formatHotelStars,
    formatVnd,
    getDisplayAddress,
    getDisplayPlaceName,
    getImageQualityMode,
    getItemImageState,
    getTopicPlaceholderDataUri,
    renderTripPlaceActions,
    renderTripSkeletonPlayer,
    renderVerifiedBadge,
    resolveCardImageLifecycle
} from '../../../common';
import { currentLang, escapeHtml, getActiveUiPlatform, isOfflineOrDataSaverMode, t, type TripPlan, type UiPlatform } from '../../../core';
import type { HotelGroup } from './hotel-filters.helper';
import {
    buildHotelPlaceInput,
    buildLiveHotelLinks,
    getHotelImages,
    renderGroupedAmenities,
    renderReviews
} from './hotel-card-details.renderer';

export { buildLiveHotelLinks, getHotelImages, renderGroupedAmenities, renderReviews } from './hotel-card-details.renderer';

export interface HotelCardContext {
    activePhotoByHotel: Record<string, number>;
    focusedHotelId: string | null;
    shouldShowHotelMap: boolean;
    priceMode: 'group' | 'perPerson';
    nights: number;
    rooms: number;
    scaleHotelPrice: (vnd: number) => number;
    platform?: UiPlatform;
}

export function renderHotelGroupCard(group: HotelGroup, plan: TripPlan, ctx: HotelCardContext): string {
    const { activePhotoByHotel, focusedHotelId, shouldShowHotelMap, priceMode, nights, rooms, scaleHotelPrice } = ctx;
    const platform = ctx.platform ?? getActiveUiPlatform();
    const isTabletMinimal = platform === 'tablet';
    const h = group.lead;
    const amenities = (h.amenities && h.amenities.length > 0 ? h.amenities : h.highlights) || [];
    const photos = getHotelImages(h);
    const localFallbacks = photos.length === 0
        ? [...new Set([h.imageUrl, ...(h.images || [])].map(u => String(u || '').trim()).filter(u => /^\.?\/?assets\/hotels\//.test(u)))]
        : [];
    const displayPhotos = photos.length > 0 ? photos : localFallbacks;
    const activeIdx = Math.min(Math.max(0, activePhotoByHotel[h.id] || 0), Math.max(0, displayPhotos.length - 1));
    const activePhoto = displayPhotos[activeIdx] || '';
    const imgLifecycle = resolveCardImageLifecycle({
        coverUrl: activePhoto,
        resolutionState: getItemImageState(`hotel:${h.id}`),
        isOfflineOrTextOnly: isOfflineOrDataSaverMode() || getImageQualityMode() === 'text_only'
    });
    const isFocused = focusedHotelId === h.id || group.siblings.some(s => s.id === focusedHotelId);
    const ota = buildLiveHotelLinks(h, plan);
    const tripUrl = ota.trip;
    const googleUrl = ota.googleHotels;
    const lang = currentLang();
    const hotelStay = buildHotelStayContext(plan.request);
    const leadPlace = buildHotelPlaceInput(h, plan.request.destination, hotelStay);
    const displayName = getDisplayPlaceName(leadPlace, lang);
    const fullAddr = getDisplayAddress(leadPlace, lang);
    const dist = h.distanceNote && h.distanceNote !== h.address && h.distanceNote !== h.area ? h.distanceNote : '';
    const totalStayVnd = h.estimatedNightlyVnd > 0 ? h.estimatedNightlyVnd * nights * rooms : h.totalEstimatedVnd;
    const starsLabel = formatHotelStars(h.stars);
    const hasMultiPhotos = displayPhotos.length > 1;
    const photoBadgeText = `${displayPhotos.length} ${t('hotel.photoCount')}`;

    const siblingsHtml = group.siblings.length > 0 ? `
        <details class="tp-hotel-sublist"${group.siblings.some(s => s.selected || s.id === focusedHotelId) ? ' open' : ''}>
            <summary><span>+${group.siblings.length} ${escapeHtml(t('hotel.groupMore'))}${group.areaLabel ? ` · ${escapeHtml(group.areaLabel)}` : ''}</span></summary>
            <ul class="tp-hotel-subitems">
                ${group.siblings.map(sub => {
                    const subPlace = buildHotelPlaceInput(sub, plan.request.destination, hotelStay);
                    const subName = getDisplayPlaceName(subPlace, lang);
                    const subAddr = getDisplayAddress(subPlace, lang);
                    const subStars = formatHotelStars(sub.stars);
                    return `
                    <li class="tp-hotel-subitem${sub.selected ? ' is-selected' : ''}${focusedHotelId === sub.id ? ' is-map-focused' : ''}" data-hotel-card-id="${escapeHtml(sub.id)}">
                        <div class="tp-hotel-sub-info">
                            <strong>${escapeHtml(subName)}</strong>
                            <span class="tp-muted">${[subStars, sub.rating && sub.rating !== '—' ? sub.rating : '', subAddr].filter(Boolean).map(escapeHtml).join(' · ')}</span>
                        </div>
                        <div class="tp-hotel-sub-act">
                            <span class="tp-mono tp-price">${sub.estimatedNightlyVnd > 0 ? escapeHtml(formatVnd(scaleHotelPrice(sub.estimatedNightlyVnd))) : escapeHtml(t('hotel.checkLivePrice'))}</span>
                            ${renderTripPlaceActions({
                                place: subPlace, variant: 'compact',
                                locateAction: shouldShowHotelMap ? { attrName: 'data-focus-hotel-map', value: sub.id } : undefined,
                                selectAction: { attrName: 'data-select-hotel-id', value: sub.id, label: sub.selected ? t('hotel.btnSelected') : t('hotel.groupPick'), isSelected: Boolean(sub.selected) }
                            })}
                        </div>
                    </li>`;
                }).join('')}
            </ul>
        </details>
    ` : '';

    if (shouldShowHotelMap) {
        const compactMediaHtml = activePhoto
            ? `<div class="tp-hotel-compact-media tp-img-skeleton" data-img-state="loading">
                ${renderTripSkeletonPlayer({ aspect: '104/88', variant: 'media-thumb', isHidden: false })}
                <img class="tp-hotel-compact-thumb" src="${escapeHtml(activePhoto)}" alt="${escapeHtml(displayName)}" width="104" height="88" loading="lazy" decoding="async" data-topic="hotel" data-place-name="${escapeHtml(h.name || displayName)}">
                ${hasMultiPhotos ? `<span class="tp-thumb-photo-badge tp-mono">${escapeHtml(photoBadgeText)}</span>` : ''}
            </div>`
            : (imgLifecycle !== 'exhausted'
                ? `<div class="tp-hotel-compact-media tp-img-skeleton" data-img-state="${imgLifecycle}" aria-busy="true">${renderTripSkeletonPlayer({ aspect: '104/88', variant: 'media-thumb', isHidden: false })}</div>`
                : `<div class="tp-hotel-compact-media is-fallback" data-img-state="exhausted"><img class="tp-hotel-compact-thumb is-fallback is-loaded is-instant" src="${escapeHtml(getTopicPlaceholderDataUri('hotel'))}" alt="${escapeHtml(displayName)}" width="104" height="88" data-no-progressive-img="1" data-topic-placeholder="hotel"></div>`);
        return `
        <trip-item-card kind="hotel" data-item-id="${escapeHtml(h.id)}" selected="${h.selected ? 'true' : 'false'}" focused="${isFocused ? 'true' : 'false'}">
        <article class="tp-hotel-card is-compact-list${h.selected ? ' is-selected' : ''}${isFocused ? ' is-map-focused' : ''}" data-hotel-card-id="${escapeHtml(h.id)}">
            <div class="tp-hotel-compact-row">
                ${compactMediaHtml}
                <div class="tp-hotel-compact-main">
                    <div class="tp-hotel-compact-head">
                        <h3 class="tp-hotel-name-h">
                            ${escapeHtml(displayName)}
                            ${starsLabel ? `<span class="tp-hotel-stars">${escapeHtml(starsLabel)}</span>` : ''}
                            ${renderVerifiedBadge(h.verifiedSource, t('nb.verifiedBadge'))}
                        </h3>
                        ${h.rating && h.rating !== '—' ? `<span class="tp-hotel-score-pill tp-mono">${escapeHtml(h.rating)}</span>` : ''}
                    </div>
                    ${fullAddr || dist ? `
                    <div class="tp-hotel-compact-loc">
                        <span class="tp-hotel-loc" title="${escapeHtml(fullAddr || dist)}">📍 ${escapeHtml(fullAddr || dist)}</span>
                        ${dist && fullAddr ? `<span class="tp-hotel-dist">${escapeHtml(dist)}</span>` : ''}
                    </div>` : ''}
                </div>
            </div>
            <div class="tp-hotel-compact-foot">
                <div class="tp-hotel-compact-price">
                    <strong class="tp-price tp-mono">${h.estimatedNightlyVnd > 0 ? `${escapeHtml(formatVnd(scaleHotelPrice(h.estimatedNightlyVnd)))}<small> ${escapeHtml(t(priceMode === 'perPerson' ? 'price.perNightPax' : 'res.perNight'))}</small>` : escapeHtml(t('hotel.checkLivePrice'))}</strong>
                    ${totalStayVnd > 0 ? `<span class="tp-muted tp-mono">${escapeHtml(t('res.totalStay'))}: ${escapeHtml(formatVnd(scaleHotelPrice(totalStayVnd)))}</span>` : ''}
                </div>
                <div class="tp-hotel-compact-actions">
                    ${renderTripPlaceActions({
                        place: leadPlace,
                        variant: 'card',
                        locateAction: { attrName: 'data-focus-hotel-map', value: h.id },
                        selectAction: {
                            attrName: 'data-select-hotel-id',
                            value: h.id,
                            label: h.selected ? t('hotel.btnSelected') : t('hotel.btnSelect'),
                            isSelected: Boolean(h.selected)
                        }
                    })}
                </div>
            </div>
            ${siblingsHtml}
        </article>
        </trip-item-card>`;
    }

    return `
    <trip-item-card kind="hotel" data-item-id="${escapeHtml(h.id)}" selected="${h.selected ? 'true' : 'false'}" focused="${isFocused ? 'true' : 'false'}">
    <article class="tp-hotel-card${h.selected ? ' is-selected' : ''}${isFocused ? ' is-map-focused' : ''}" data-hotel-card-id="${escapeHtml(h.id)}">
        <div class="tp-hotel-media-col">
            ${activePhoto ? `
                <div class="tp-card-media-wrap" data-card-photos="${escapeHtml(JSON.stringify(displayPhotos))}" data-card-photo-idx="${activeIdx}">
                    <button type="button" class="tp-hotel-media tp-img-skeleton" data-open-gallery-id="${escapeHtml(h.id)}" data-gallery-idx="${activeIdx}"
                        aria-label="${escapeHtml(t('hotel.viewGallery'))}: ${escapeHtml(displayName)} (${displayPhotos.length} ${escapeHtml(t('hotel.photoCount'))})">
                        ${renderTripSkeletonPlayer({ aspect: '16/10', variant: 'image', isHidden: false })}
                        <img src="${escapeHtml(activePhoto)}" alt="${escapeHtml(displayName)} — ${escapeHtml(h.area)}" width="320" height="210" loading="lazy" decoding="async" data-card-photo-img="1">
                        ${h.badge ? `<span class="tp-hotel-badge" aria-hidden="true">${escapeHtml(h.badge)}</span>` : ''}
                    </button>
                    ${hasMultiPhotos ? `
                        <button type="button" class="tp-card-photo-nav is-prev" data-card-photo-prev="hotel:${escapeHtml(h.id)}" aria-label="${escapeHtml(t('hotel.prevPhoto'))}">‹</button>
                        <button type="button" class="tp-card-photo-nav is-next" data-card-photo-next="hotel:${escapeHtml(h.id)}" aria-label="${escapeHtml(t('hotel.nextPhoto'))}">›</button>
                        <span class="tp-thumb-photo-badge tp-mono" data-card-photo-badge="1" aria-hidden="true">${activeIdx + 1}/${displayPhotos.length}</span>
                    ` : ''}
                </div>` : (imgLifecycle !== 'exhausted' ? `
                <div class="tp-hotel-media tp-img-skeleton" data-img-state="${imgLifecycle}" aria-busy="true">
                    ${renderTripSkeletonPlayer({ aspect: '16/10', variant: 'stage', isHidden: false })}
                </div>` : `
                <div class="tp-hotel-media-empty" data-img-state="exhausted">
                    <img class="tp-hotel-empty-svg" src="${escapeHtml(getTopicPlaceholderDataUri('hotel'))}" alt="${escapeHtml(displayName)}" width="320" height="180" data-no-progressive-img="1" data-topic-placeholder="hotel">
                    <div class="tp-hotel-empty-overlay">
                        <span class="tp-hotel-empty-text">${escapeHtml(t('media.noRealPhoto'))}</span>
                        <div class="tp-hotel-empty-links">
                            <a class="tp-empty-ext-link" href="${escapeHtml(buildGoogleMapsHotelUrl(leadPlace, hotelStay))}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('place.openGoogleMaps'))}</a>
                            <a class="tp-empty-ext-link" href="${escapeHtml(tripUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('place.openTripCom'))}</a>
                        </div>
                    </div>
                </div>`)}
            ${amenities.length > 0 ? renderGroupedAmenities(amenities) : ''}
        </div>
        <div class="tp-hotel-body">
            <div class="tp-hotel-title-row">
                <div>
                    <h3 class="tp-hotel-name-h">${escapeHtml(displayName)}${starsLabel ? ` <span class="tp-hotel-stars">${escapeHtml(starsLabel)}</span>` : ''} ${renderVerifiedBadge(h.verifiedSource, t('nb.verifiedBadge'))}</h3>
                    ${fullAddr ? `<div class="tp-hotel-addr-row"><p class="tp-hotel-loc" title="${escapeHtml(fullAddr)}">📍 ${escapeHtml(fullAddr)}</p><div class="tp-hotel-compact-actions">${renderTripPlaceActions({ place: leadPlace, hotelStay, variant: 'compact', locateAction: { attrName: 'data-focus-hotel-map', value: h.id } })}</div></div>` : ''}
                    ${dist ? `<p class="tp-hotel-dist">${escapeHtml(dist)}</p>` : ''}
                </div>
                ${h.rating && h.rating !== '—' ? `<div class="tp-hotel-score-box"><span class="tp-hotel-score-pill tp-mono">${escapeHtml(h.rating)}</span></div>` : ''}
            </div>
            <p class="tp-option-reason" title="${escapeHtml(h.reason)}">${escapeHtml(h.reason)}</p>
            ${renderReviews(h, true)}
        </div>
        <div class="tp-hotel-aside${isTabletMinimal ? ' is-tablet-minimal' : ''}">
            <div class="tp-hotel-price-box">
                <div class="tp-price tp-mono">${h.estimatedNightlyVnd > 0 ? `${escapeHtml(formatVnd(scaleHotelPrice(h.estimatedNightlyVnd)))} <small>${escapeHtml(t(priceMode === 'perPerson' ? 'price.perNightPax' : 'res.perNight'))}</small>` : escapeHtml(t('hotel.checkLivePrice'))}</div>
                ${!isTabletMinimal && totalStayVnd > 0 ? `<div class="tp-muted tp-hotel-total-note">${escapeHtml(t('res.totalStay'))}: <strong class="tp-mono">${escapeHtml(formatVnd(scaleHotelPrice(totalStayVnd)))}</strong></div>` : ''}
            </div>
            <div class="tp-hotel-cta-stack">
                <button type="button" class="btn${h.selected ? ' btn-accent' : ''}" data-select-hotel-id="${escapeHtml(h.id)}">${escapeHtml(h.selected ? t('hotel.btnSelected') : t('hotel.btnSelect'))}</button>
                ${isTabletMinimal ? '' : `<div class="tp-hotel-ota-links">
                    <a class="btn btn-sm tp-btn-gmaps" href="${escapeHtml(googleUrl)}" target="_blank" rel="noopener noreferrer">Google ↗</a>
                    <a class="btn btn-sm" href="${escapeHtml(tripUrl)}" target="_blank" rel="noopener noreferrer">Trip.com ↗</a>
                </div>`}
            </div>
        </div>
        ${siblingsHtml}
    </article>
    </trip-item-card>`;
}
