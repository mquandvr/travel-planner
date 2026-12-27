import type { HotelStayContext, PlaceAddressInput } from '../../../common';
import { escapeHtml, formatPlaceTitle, t } from '../../../core';
import type { HotelOption, TripPlan } from '../../../core';
import { buildHotelGalleryUrls } from '../domain/hotel-gallery.helper';

interface AmenityGroup {
    labelKey: string;
    items: string[];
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

export function buildHotelPlaceInput(
    item: HotelOption,
    destination: string,
    hotelStay?: HotelStayContext
): PlaceAddressInput {
    return {
        name: item.name,
        address: item.address,
        addressEn: item.addressEn,
        addressVi: item.addressVi,
        addressLocal: item.addressLocal,
        area: item.area,
        destination,
        lat: item.lat,
        lng: item.lng,
        googlePlaceId: item.googlePlaceId,
        hotelStay,
        bilingual: item.bilingual
    };
}
