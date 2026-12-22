import { formatVnd } from '../../../common';
import { escapeHtml, sanitizeAddressText, t } from '../../../core';
import type { HotelOption, TripPlan } from '../../../core';
import { buildCopyAddressText, buildGoogleMapsUrl, renderCopyAddressButton } from '../../map';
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

export function renderReviews(h: HotelOption, openByDefault = false): string {
    const list = Array.isArray(h.reviews) ? h.reviews.filter(r => r && String(r.comment || '').trim()) : [];
    const breakdownHtml = renderBreakdown(h);
    if (!breakdownHtml && list.length === 0) return '';
    return `
    <details class="tp-hotel-reviews"${openByDefault ? ' open' : ''}>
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
    const query = [h.name, dest].filter(Boolean).join(' ');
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
    const siblingsHtml = group.siblings.length > 0 ? `
        <details class="tp-hotel-sublist"${group.siblings.some(s => s.selected || s.id === focusedHotelId) ? ' open' : ''}>
            <summary>
                <span>+${group.siblings.length} ${escapeHtml(t('hotel.groupMore'))}${group.areaLabel ? ` · ${escapeHtml(group.areaLabel)}` : ''}</span>
            </summary>
            <ul class="tp-hotel-subitems">
                ${group.siblings.map(sub => {
                    const subAddr = sanitizeAddressText(sub.address || sub.area, plan.request.destination);
                    return `
                    <li class="tp-hotel-subitem${sub.selected ? ' is-selected' : ''}${focusedHotelId === sub.id ? ' is-map-focused' : ''}" data-hotel-card-id="${escapeHtml(sub.id)}">
                        <div class="tp-hotel-sub-info">
                            <strong>${escapeHtml(sub.name)}</strong>
                            <span class="tp-muted">${[sub.stars, sub.rating && sub.rating !== '—' ? sub.rating : '', subAddr].filter(Boolean).map(escapeHtml).join(' · ')}</span>
                        </div>
                        <div class="tp-hotel-sub-act">
                            ${renderCopyAddressButton(buildCopyAddressText(sub.name, subAddr))}
                            <span class="tp-mono tp-price">${sub.estimatedNightlyVnd > 0 ? escapeHtml(formatVnd(scaleHotelPrice(sub.estimatedNightlyVnd))) : escapeHtml(t('hotel.checkLivePrice'))}</span>
                            ${shouldShowHotelMap && Number.isFinite(sub.lat) ? `<button type="button" class="btn btn-sm tp-btn-map-jump" data-focus-hotel-map="${escapeHtml(sub.id)}">Map</button>` : ''}
                            <button type="button" class="btn btn-sm${sub.selected ? ' btn-accent' : ''}" data-select-hotel-id="${escapeHtml(sub.id)}">
                                ${escapeHtml(sub.selected ? t('hotel.btnSelected') : t('hotel.groupPick'))}
                            </button>
                        </div>
                    </li>`;
                }).join('')}
            </ul>
        </details>
    ` : '';
    return `
    <article class="tp-hotel-card${h.selected ? ' is-selected' : ''}${isFocused ? ' is-map-focused' : ''}" data-hotel-card-id="${escapeHtml(h.id)}">
        <div class="tp-hotel-media-col">
            ${activePhoto ? `
                <button type="button" class="tp-hotel-media"
                    data-open-gallery-id="${escapeHtml(h.id)}"
                    data-gallery-idx="${activeIdx}"
                    aria-label="${escapeHtml(t('hotel.viewGallery'))}: ${escapeHtml(h.name)} (${displayPhotos.length} ${escapeHtml(t('hotel.photoCount'))})">
                    <img src="${escapeHtml(activePhoto)}" alt="${escapeHtml(h.name)} — ${escapeHtml(h.area)}" width="320" height="210" loading="lazy" decoding="async">
                    ${h.badge ? `<span class="tp-hotel-badge" aria-hidden="true">${escapeHtml(h.badge)}</span>` : ''}
                    ${displayPhotos.length > 1 ? `<span class="tp-hotel-photo-count tp-mono" aria-hidden="true">${activeIdx + 1}/${displayPhotos.length} ${escapeHtml(t('hotel.photoCount'))}</span>` : ''}
                </button>
            ` : `
                <div class="tp-hotel-media-empty">
                    ${h.badge ? `<span class="tp-hotel-badge" aria-hidden="true">${escapeHtml(h.badge)}</span>` : ''}
                    <span class="tp-hotel-empty-icon" aria-hidden="true">🏨</span>
                    <span class="tp-hotel-empty-text">${escapeHtml(t('hotel.noRealPhotos'))}</span>
                    <div class="tp-hotel-empty-links">
                        <a class="tp-empty-ext-link" href="${escapeHtml(buildGoogleMapsUrl(h.name, h.address || h.area, h.lat, h.lng))}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('place.openGoogleMaps'))}</a>
                        <a class="tp-empty-ext-link" href="${escapeHtml(ota?.trip || h.tripComUrl || h.bookingUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('place.openTripCom'))}</a>
                    </div>
                </div>
            `}
            ${displayPhotos.length > 1 ? `
                <div class="tp-hotel-thumbs" role="group" aria-label="${escapeHtml(t('hotel.viewGallery'))}">
                    ${displayPhotos.slice(0, 5).map((src, idx) => `
                        <button type="button"
                            class="tp-hotel-thumb${idx === activeIdx ? ' is-active' : ''}"
                            data-thumb-hotel="${escapeHtml(h.id)}"
                            data-thumb-idx="${idx}"
                            aria-label="${escapeHtml(h.name)} #${idx + 1}"
                            aria-pressed="${idx === activeIdx ? 'true' : 'false'}">
                            <img src="${escapeHtml(src)}" alt="" width="76" height="52" loading="lazy" decoding="async">
                        </button>
                    `).join('')}
                </div>
            ` : ''}
            ${!shouldShowHotelMap && amenities.length > 0 ? renderGroupedAmenities(amenities) : ''}
        </div>

        <div class="tp-hotel-body">
            <div class="tp-hotel-title-row">
                <div>
                    <h3 class="tp-hotel-name-h">
                        ${escapeHtml(h.name)}
                        ${h.stars ? `<span class="tp-hotel-stars">${escapeHtml(h.stars)}</span>` : ''}
                        ${h.propertyType && !/^hotel$/i.test(h.propertyType.trim()) ? `<span class="tp-hotel-type-pill">${escapeHtml(h.propertyType)}</span>` : ''}
                    </h3>
                    ${(() => {
                        const fullAddr = sanitizeAddressText(h.address || h.area, plan.request.destination);
                        const dist = h.distanceNote && h.distanceNote !== h.address && h.distanceNote !== h.area ? h.distanceNote : '';
                        return `
                        ${fullAddr ? `<div class="tp-hotel-addr-row"><p class="tp-hotel-loc" title="${escapeHtml(fullAddr)}">📍 ${escapeHtml(fullAddr)}</p>${renderCopyAddressButton(buildCopyAddressText(h.name, fullAddr))}</div>` : ''}
                        ${dist ? `<p class="tp-hotel-dist">${escapeHtml(dist)}</p>` : ''}`;
                    })()}
                </div>
                ${h.rating && h.rating !== '—' ? `
                <div class="tp-hotel-score-box">
                    <span class="tp-hotel-score-pill tp-mono">${escapeHtml(h.rating)}</span>
                    ${h.ratingLabel ? `<span class="tp-hotel-score-label">${escapeHtml(h.ratingLabel)}</span>` : ''}
                </div>` : ''}
            </div>

            ${h.roomType ? `<p class="tp-hotel-room-line"><strong>${escapeHtml(h.roomType)}</strong>${h.checkInTime && h.checkOutTime ? ` · <span class="tp-muted tp-mono">${escapeHtml(h.checkInTime)}–${escapeHtml(h.checkOutTime)}</span>` : ''}</p>` : ''}

            <p class="tp-option-reason" title="${escapeHtml(h.reason)}">${escapeHtml(h.reason)}</p>

            ${renderReviews(h, !shouldShowHotelMap)}
        </div>

        <div class="tp-hotel-aside">
            <div class="tp-hotel-policies">
                ${h.freeCancellation ? `<span class="tp-policy-ok">✓ ${escapeHtml(t('hotel.quickCancel'))}</span>` : ''}
                ${h.breakfastIncluded ? `<span class="tp-policy-ok">✓ ${escapeHtml(t('hotel.quickBreakfast'))}</span>` : ''}
                ${typeof h.hasBidet === 'boolean'
                    ? `<span class="${h.hasBidet ? 'tp-policy-ok' : 'tp-policy-warn'}" title="${escapeHtml(h.bidetNote || '')}">${h.hasBidet ? '✓' : '✕'} ${escapeHtml(t(h.hasBidet ? 'hotel.bidetYes' : 'hotel.bidetNo'))}</span>`
                    : ''}
                ${shouldShowHotelMap && amenities.length > 0 ? `
                    <p class="tp-hotel-aside-list tp-hotel-aside-amenities" title="${escapeHtml(amenities.join(' · '))}">${escapeHtml(amenities.slice(0, 4).join(' · '))}${amenities.length > 4 ? ` (+${amenities.length - 4})` : ''}</p>
                ` : ''}
            </div>
            <div class="tp-hotel-price-box">
                <div class="tp-price tp-mono">${h.estimatedNightlyVnd > 0 ? `${escapeHtml(formatVnd(scaleHotelPrice(h.estimatedNightlyVnd)))} <small>${escapeHtml(t(priceMode === 'perPerson' ? 'price.perNightPax' : 'res.perNight'))}</small>` : escapeHtml(t('hotel.checkLivePrice'))}</div>
                ${(() => {
                    const totalStayVnd = h.estimatedNightlyVnd > 0 ? h.estimatedNightlyVnd * nights * rooms : h.totalEstimatedVnd;
                    return totalStayVnd > 0 ? `<div class="tp-muted">${escapeHtml(t('res.totalStay'))}${priceMode === 'perPerson' ? ` ${escapeHtml(t('price.perPax'))}` : ''}: <strong class="tp-mono">${escapeHtml(formatVnd(scaleHotelPrice(totalStayVnd)))}</strong></div>` : '';
                })()}
            </div>
            <div class="tp-hotel-cta-stack">
                <button type="button" class="btn${h.selected ? ' btn-accent' : ''}" data-select-hotel-id="${escapeHtml(h.id)}">
                    ${escapeHtml(h.selected ? t('hotel.btnSelected') : t('hotel.btnSelect'))}
                </button>
                ${shouldShowHotelMap && Number.isFinite(h.lat) ? `
                    <button type="button" class="btn btn-sm tp-btn-map-jump" data-focus-hotel-map="${escapeHtml(h.id)}">
                        ${escapeHtml(t('hotel.btnPinMap'))}
                    </button>
                ` : ''}
                <div class="tp-hotel-ota-links">
                    <a class="btn btn-sm tp-btn-gmaps" href="${escapeHtml(ota?.googleHotels || h.bookingUrl)}" target="_blank" rel="noopener noreferrer">Google ↗</a>
                    <a class="btn btn-sm" href="${escapeHtml(ota?.trip || h.tripComUrl || h.bookingUrl)}" target="_blank" rel="noopener noreferrer">Trip.com ↗</a>
                    ${ota?.booking ? `<a class="btn btn-sm" href="${escapeHtml(ota.booking)}" target="_blank" rel="noopener noreferrer">Booking ↗</a>` : ''}
                    ${ota?.agoda ? `<a class="btn btn-sm" href="${escapeHtml(ota.agoda)}" target="_blank" rel="noopener noreferrer">Agoda ↗</a>` : ''}
                </div>
            </div>
        </div>
        ${siblingsHtml}
    </article>`;
}
