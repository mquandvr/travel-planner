import { formatVnd, getTopicPlaceholderDataUri, renderVerifiedBadge } from '../../../common';
import { currentLang, escapeHtml, formatHotelFallbackAddress, formatPlaceTitle, t } from '../../../core';
import type { HotelOption, TripPlan } from '../../../core';
import { buildCopyAddressText, buildGoogleMapsUrl, renderCopyAddressButton, renderDirectionsGroup } from '../../map';
import { buildHotelGalleryUrls } from '../domain/hotel-gallery.helper';
import type { HotelGroup } from './hotel-filters.helper';

interface AmenityGroup {
    labelKey: string;
    items: string[];
}

export interface HotelCardContext {
    activePhotoByHotel: Record<string, number>;
    focusedHotelId: string | null;
    shouldShowHotelMap: boolean;
    priceMode: 'group' | 'perPerson';
    nights: number;
    rooms: number;
    scaleHotelPrice: (vnd: number) => number;
}

function renderBreakdown(h: HotelOption): string {
    const bd = h.ratingsBreakdown;
    if (!bd) return '';
    const metrics: Array<{ label: string; value: number }> = [
        { label: t('hotel.scoreLocation'), value: bd.location },
        { label: t('hotel.scoreClean'), value: bd.cleanliness },
        { label: t('hotel.scoreService'), value: bd.service },
        { label: t('hotel.scoreFacilities'), value: bd.facilities }
    ];
    return `
    <div class="tp-hotel-bars">
        ${metrics.map(m => `
            <div class="tp-hotel-bar-item">
                <div class="tp-hotel-bar-top">
                    <span>${escapeHtml(m.label)}</span>
                    <strong class="tp-mono">${m.value.toFixed(1)}</strong>
                </div>
                <div class="tp-hotel-bar-track" aria-hidden="true">
                    <span class="tp-hotel-bar-fill" style="width:${Math.min(100, Math.round(m.value * 10))}%"></span>
                </div>
            </div>
        `).join('')}
    </div>`;
}

function groupRoomAmenities(amenities: string[]): AmenityGroup[] {
    const bath: string[] = [];
    const room: string[] = [];
    const services: string[] = [];
    const seen = new Set<string>();
    const bathRe = /bàn chải|đồ vệ sinh|máy sấy|bồn tắm|vòi xịt|khăn|tắm|bath|shower|hair\s*dryer|toiletries|bidet|towel/i;
    const minibarRe = /mini\s*bar/i;
    const serviceRe = /lễ tân|hồ bơi|gym|đỗ xe|đậu xe|xe đạp|giặt|bữa sáng|đưa đón|hành lý|robot|trà chiều|nhà hàng|pool|parking|front desk|reception|laundry|breakfast|shuttle|airport\s*(?:transfer|limousine|pickup)|luggage|fitness|\brooftop\s+bar\b|\blounge\s+bar\b/i;
    for (const raw of amenities) {
        const item = String(raw || '').trim();
        if (!item) continue;
        const norm = item.toLowerCase();
        if (seen.has(norm)) continue;
        seen.add(norm);
        if (bathRe.test(item)) bath.push(item);
        else if (!minibarRe.test(item) && serviceRe.test(item)) services.push(item);
        else room.push(item);
    }
    const groups: AmenityGroup[] = [];
    if (room.length > 0) groups.push({ labelKey: 'hotel.amenGroupRoom', items: room });
    if (bath.length > 0) groups.push({ labelKey: 'hotel.amenGroupBath', items: bath });
    if (services.length > 0) groups.push({ labelKey: 'hotel.amenGroupService', items: services });
    return groups;
}

export function renderGroupedAmenities(amenities: string[]): string {
    const groups = groupRoomAmenities(amenities);
    if (groups.length === 0) return '';
    return `
    <div class="tp-hotel-media-amenities">
        ${groups.map(g => `
            <div class="tp-amen-group">
                <span class="tp-amen-group-title">${escapeHtml(t(g.labelKey))}</span>
                <ul class="tp-hotel-media-amenity-list">
                    ${g.items.map(item => `<li>${escapeHtml(item)}</li>`).join('')}
                </ul>
            </div>
        `).join('')}
    </div>`;
}

export function renderReviews(h: HotelOption, isOpenByDefault = false): string {
    const list = Array.isArray(h.reviews) ? h.reviews.filter(r => r && String(r.comment || '').trim()) : [];
    const breakdownHtml = renderBreakdown(h);
    if (!breakdownHtml && list.length === 0) return '';
    return `
    <details class="tp-hotel-reviews"${isOpenByDefault ? ' open' : ''}>
        <summary>
            <span>${escapeHtml(t('hotel.detailsToggle'))}${list.length > 0 ? ` (${list.length})` : ''}</span>
            ${h.reviewCountLabel ? `<span class="tp-muted">${escapeHtml(h.reviewCountLabel)}</span>` : ''}
        </summary>
        ${breakdownHtml}
        ${list.length > 0 ? `
        <div class="tp-hotel-review-list">
            ${list.map(r => `
                <blockquote class="tp-hotel-review">
                    <div class="tp-hotel-review-head">
                        <strong>${escapeHtml(r.author)}</strong>
                        <span class="tp-muted">${escapeHtml(r.travelerType)} · ${escapeHtml(r.date)}</span>
                        <span class="tp-review-score tp-mono">${escapeHtml(r.score)}/10</span>
                    </div>
                    <p>${escapeHtml(r.comment)}</p>
                </blockquote>
            `).join('')}
        </div>` : ''}
    </details>`;
}

export function buildLiveHotelLinks(h: HotelOption, plan: TripPlan) {
    const dest = String(plan.request.destination || h.area || '').trim();
    const query = [formatPlaceTitle(h.name), dest].filter(Boolean).join(' ');
    const ci = plan.request.departDate || '';
    const co = plan.request.returnDate || '';
    const adults = Math.max(1, Number(plan.request.adults || 2));
    const rooms = Math.max(1, Number(plan.request.hotelRooms || Math.ceil(adults / 2)));
    return {
        googleHotels: `https://www.google.com/travel/hotels?q=${encodeURIComponent(query)}&checkin=${encodeURIComponent(ci)}&checkout=${encodeURIComponent(co)}&adults=${adults}&curr=VND`,
        trip: `https://www.trip.com/hotels/list?keyword=${encodeURIComponent(query)}&checkin=${encodeURIComponent(ci)}&checkout=${encodeURIComponent(co)}&adult=${adults}&room=${rooms}&curr=VND`,
        booking: `https://www.booking.com/searchresults.html?ss=${encodeURIComponent(query)}&checkin=${encodeURIComponent(ci)}&checkout=${encodeURIComponent(co)}&group_adults=${adults}&no_rooms=${rooms}&selected_currency=VND`,
        agoda: `https://www.agoda.com/search?textToSearch=${encodeURIComponent(query)}&checkIn=${encodeURIComponent(ci)}&checkOut=${encodeURIComponent(co)}&adults=${adults}&rooms=${rooms}&currencyCode=VND`
    };
}

export function getHotelImages(h: HotelOption): string[] {
    return buildHotelGalleryUrls(h);
}

export function renderHotelGroupCard(group: HotelGroup, plan: TripPlan, ctx: HotelCardContext): string {
    const { activePhotoByHotel, focusedHotelId, shouldShowHotelMap, priceMode, nights, rooms, scaleHotelPrice } = ctx;
    const h = group.lead;
    const amenities = (h.amenities && h.amenities.length > 0 ? h.amenities : h.highlights) || [];
    const photos = getHotelImages(h);
    const localFallbacks = photos.length === 0
        ? [...new Set([h.imageUrl, ...(h.images || [])].map(u => String(u || '').trim()).filter(u => /^\.?\/?assets\/hotels\//.test(u)))]
        : [];
    const displayPhotos = photos.length > 0 ? photos : localFallbacks;
    const activeIdx = Math.min(Math.max(0, activePhotoByHotel[h.id] || 0), Math.max(0, displayPhotos.length - 1));
    const activePhoto = displayPhotos[activeIdx] || '';
    const isFocused = focusedHotelId === h.id || group.siblings.some(s => s.id === focusedHotelId);
    const ota = buildLiveHotelLinks(h, plan);
    const safeExternalHref = (raw?: string): string => (raw && /^https?:\/\/.+/i.test(raw.trim()) ? raw.trim() : '');
    const tripUrl = ota?.trip || safeExternalHref(h.tripComUrl) || safeExternalHref(h.bookingUrl) || '#';
    const googleUrl = ota?.googleHotels || safeExternalHref(h.bookingUrl) || '#';
    const displayName = formatPlaceTitle(h.name);
    const lang = currentLang();
    const fullAddr = formatHotelFallbackAddress({
        address: h.address,
        area: h.area,
        destination: plan.request.destination,
        lat: h.lat,
        lng: h.lng,
        lang
    });
    const dist = h.distanceNote && h.distanceNote !== h.address && h.distanceNote !== h.area ? h.distanceNote : '';
    const totalStayVnd = h.estimatedNightlyVnd > 0 ? h.estimatedNightlyVnd * nights * rooms : h.totalEstimatedVnd;

    const siblingsHtml = group.siblings.length > 0 ? `
        <details class="tp-hotel-sublist"${group.siblings.some(s => s.selected || s.id === focusedHotelId) ? ' open' : ''}>
            <summary>
                <span>+${group.siblings.length} ${escapeHtml(t('hotel.groupMore'))}${group.areaLabel ? ` · ${escapeHtml(group.areaLabel)}` : ''}</span>
            </summary>
            <ul class="tp-hotel-subitems">
                ${group.siblings.map(sub => {
                    const subName = formatPlaceTitle(sub.name);
                    const subAddr = formatHotelFallbackAddress({
                        address: sub.address,
                        area: sub.area,
                        destination: plan.request.destination,
                        lat: sub.lat,
                        lng: sub.lng,
                        lang
                    });
                    return `
                    <li class="tp-hotel-subitem${sub.selected ? ' is-selected' : ''}${focusedHotelId === sub.id ? ' is-map-focused' : ''}" data-hotel-card-id="${escapeHtml(sub.id)}">
                        <div class="tp-hotel-sub-info">
                            <strong>${escapeHtml(subName)}</strong>
                            <span class="tp-muted">${[sub.stars, sub.rating && sub.rating !== '—' ? sub.rating : '', subAddr].filter(Boolean).map(escapeHtml).join(' · ')}</span>
                        </div>
                        <div class="tp-hotel-sub-act">
                            ${renderCopyAddressButton(buildCopyAddressText(subName, subAddr))}
                            <span class="tp-mono tp-price">${sub.estimatedNightlyVnd > 0 ? escapeHtml(formatVnd(scaleHotelPrice(sub.estimatedNightlyVnd))) : escapeHtml(t('hotel.checkLivePrice'))}</span>
                            <button type="button" class="btn btn-sm${sub.selected ? ' btn-accent' : ''}" data-select-hotel-id="${escapeHtml(sub.id)}">
                                ${escapeHtml(sub.selected ? t('hotel.btnSelected') : t('hotel.groupPick'))}
                            </button>
                        </div>
                    </li>`;
                }).join('')}
            </ul>
        </details>
    ` : '';

    if (shouldShowHotelMap) {
        return `
        <trip-item-card kind="hotel" data-item-id="${escapeHtml(h.id)}" selected="${h.selected ? 'true' : 'false'}" focused="${isFocused ? 'true' : 'false'}">
        <article class="tp-hotel-card is-compact-list${h.selected ? ' is-selected' : ''}${isFocused ? ' is-map-focused' : ''}" data-hotel-card-id="${escapeHtml(h.id)}">
            <div class="tp-hotel-compact-head">
                <h3 class="tp-hotel-name-h">
                    ${escapeHtml(displayName)}
                    ${h.stars ? `<span class="tp-hotel-stars">${escapeHtml(h.stars)}</span>` : ''}
                    ${renderVerifiedBadge(h.verifiedSource, t('nb.verifiedBadge'))}
                </h3>
                ${h.rating && h.rating !== '—' ? `<span class="tp-hotel-score-pill tp-mono">${escapeHtml(h.rating)}</span>` : ''}
            </div>
            ${fullAddr || dist ? `
            <div class="tp-hotel-compact-loc">
                <span class="tp-hotel-loc" title="${escapeHtml(fullAddr || dist)}">📍 ${escapeHtml(fullAddr || dist)}</span>
                ${dist && fullAddr ? `<span class="tp-hotel-dist">${escapeHtml(dist)}</span>` : ''}
            </div>` : ''}
            <div class="tp-hotel-compact-foot">
                <div class="tp-hotel-compact-price">
                    <strong class="tp-price tp-mono">${h.estimatedNightlyVnd > 0 ? `${escapeHtml(formatVnd(scaleHotelPrice(h.estimatedNightlyVnd)))}<small> ${escapeHtml(t(priceMode === 'perPerson' ? 'price.perNightPax' : 'res.perNight'))}</small>` : escapeHtml(t('hotel.checkLivePrice'))}</strong>
                    ${totalStayVnd > 0 ? `<span class="tp-muted tp-mono">${escapeHtml(t('res.totalStay'))}: ${escapeHtml(formatVnd(scaleHotelPrice(totalStayVnd)))}</span>` : ''}
                </div>
                <div class="tp-hotel-compact-actions">
                    ${renderDirectionsGroup({ name: displayName, address: fullAddr, lat: h.lat, lng: h.lng, destination: plan.request.destination, copyText: buildCopyAddressText(displayName, fullAddr), variant: 'card' })}
                    <button type="button" class="btn btn-sm${h.selected ? ' btn-accent' : ''}" data-select-hotel-id="${escapeHtml(h.id)}">
                        ${escapeHtml(h.selected ? t('hotel.btnSelected') : t('hotel.btnSelect'))}
                    </button>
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
                <button type="button" class="tp-hotel-media" data-open-gallery-id="${escapeHtml(h.id)}" data-gallery-idx="${activeIdx}"
                    aria-label="${escapeHtml(t('hotel.viewGallery'))}: ${escapeHtml(displayName)} (${displayPhotos.length} ${escapeHtml(t('hotel.photoCount'))})">
                    <img src="${escapeHtml(activePhoto)}" alt="${escapeHtml(displayName)} — ${escapeHtml(h.area)}" width="320" height="210" loading="lazy" decoding="async">
                    ${h.badge ? `<span class="tp-hotel-badge" aria-hidden="true">${escapeHtml(h.badge)}</span>` : ''}
                </button>` : `
                <div class="tp-hotel-media-empty">
                    <img class="tp-hotel-empty-svg" src="${escapeHtml(getTopicPlaceholderDataUri('hotel'))}" alt="${escapeHtml(displayName)}" width="320" height="180" data-no-progressive-img="1" data-topic-placeholder="hotel">
                    <div class="tp-hotel-empty-overlay">
                        <span class="tp-hotel-empty-text">${escapeHtml(t('media.noRealPhoto'))}</span>
                        <div class="tp-hotel-empty-links">
                            <a class="tp-empty-ext-link" href="${escapeHtml(buildGoogleMapsUrl(displayName, fullAddr, h.lat, h.lng))}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('place.openGoogleMaps'))}</a>
                            <a class="tp-empty-ext-link" href="${escapeHtml(tripUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('place.openTripCom'))}</a>
                        </div>
                    </div>
                </div>`}
            ${amenities.length > 0 ? renderGroupedAmenities(amenities) : ''}
        </div>
        <div class="tp-hotel-body">
            <div class="tp-hotel-title-row">
                <div>
                    <h3 class="tp-hotel-name-h">${escapeHtml(displayName)}${h.stars ? ` <span class="tp-hotel-stars">${escapeHtml(h.stars)}</span>` : ''} ${renderVerifiedBadge(h.verifiedSource, t('nb.verifiedBadge'))}</h3>
                    ${fullAddr ? `<div class="tp-hotel-addr-row"><p class="tp-hotel-loc" title="${escapeHtml(fullAddr)}">📍 ${escapeHtml(fullAddr)}</p>${renderCopyAddressButton(buildCopyAddressText(displayName, fullAddr))}</div>` : ''}
                    ${dist ? `<p class="tp-hotel-dist">${escapeHtml(dist)}</p>` : ''}
                </div>
                ${h.rating && h.rating !== '—' ? `<div class="tp-hotel-score-box"><span class="tp-hotel-score-pill tp-mono">${escapeHtml(h.rating)}</span></div>` : ''}
            </div>
            <p class="tp-option-reason" title="${escapeHtml(h.reason)}">${escapeHtml(h.reason)}</p>
            ${renderReviews(h, true)}
        </div>
        <div class="tp-hotel-aside">
            <div class="tp-hotel-price-box">
                <div class="tp-price tp-mono">${h.estimatedNightlyVnd > 0 ? `${escapeHtml(formatVnd(scaleHotelPrice(h.estimatedNightlyVnd)))} <small>${escapeHtml(t(priceMode === 'perPerson' ? 'price.perNightPax' : 'res.perNight'))}</small>` : escapeHtml(t('hotel.checkLivePrice'))}</div>
                ${totalStayVnd > 0 ? `<div class="tp-muted">${escapeHtml(t('res.totalStay'))}: <strong class="tp-mono">${escapeHtml(formatVnd(scaleHotelPrice(totalStayVnd)))}</strong></div>` : ''}
            </div>
            <div class="tp-hotel-cta-stack">
                <button type="button" class="btn${h.selected ? ' btn-accent' : ''}" data-select-hotel-id="${escapeHtml(h.id)}">${escapeHtml(h.selected ? t('hotel.btnSelected') : t('hotel.btnSelect'))}</button>
                <div class="tp-hotel-ota-links">
                    <a class="btn btn-sm tp-btn-gmaps" href="${escapeHtml(googleUrl)}" target="_blank" rel="noopener noreferrer">Google ↗</a>
                    <a class="btn btn-sm" href="${escapeHtml(tripUrl)}" target="_blank" rel="noopener noreferrer">Trip.com ↗</a>
                </div>
            </div>
        </div>
        ${siblingsHtml}
    </article>
    </trip-item-card>`;
}
