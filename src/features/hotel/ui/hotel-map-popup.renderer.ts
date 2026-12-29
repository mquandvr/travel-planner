import {
    formatHotelStars, formatVnd, getDisplayAddress, getDisplayPlaceName,
    renderCloseButton, renderTripMediaGallery, renderTripPlaceActions, renderVerifiedBadge,
    type HotelStayContext
} from '../../../common';
import { escapeHtml, t } from '../../../core';
import type { HotelOption, LangCode } from '../../../core';
import { getHotelImages } from './hotel-card.renderer';
import { formatShortPrice, latLngToWorld } from './hotel-map.base';

export interface HotelMapPinsRenderCtx {
    hotels: HotelOption[];
    focusedId: string | null;
    priceDivisor: number;
    zoom: number;
    centerWorld: { x: number; y: number };
    halfW: number;
    halfH: number;
    lang: LangCode;
}

export function renderHotelMapPins(ctx: HotelMapPinsRenderCtx): string {
    const fallbackLabel = ctx.lang === 'en' ? 'Price ↗' : 'Giá ↗';
    return ctx.hotels.map(h => {
        const w = latLngToWorld(h.lat!, h.lng!, ctx.zoom);
        const x = Math.round(w.x - ctx.centerWorld.x + ctx.halfW);
        const y = Math.round(w.y - ctx.centerWorld.y + ctx.halfH);
        const isSelected = Boolean(h.selected);
        const isFocused = ctx.focusedId === h.id;
        const cls = ['tp-hmap-pin', isSelected ? 'is-selected' : '', isFocused ? 'is-focused' : ''].filter(Boolean).join(' ');
        const shownVnd = h.estimatedNightlyVnd > 0 ? Math.round(h.estimatedNightlyVnd / ctx.priceDivisor) : 0;
        const label = shownVnd > 0 ? formatShortPrice(shownVnd) : fallbackLabel;
        const hotelTitle = getDisplayPlaceName({ name: h.name, bilingual: h.bilingual }, ctx.lang);
        return `
            <div class="${cls}" style="left:${x}px;top:${y}px;">
                <button type="button" class="tp-hmap-pin-btn" data-hmap-pin="${escapeHtml(h.id)}"
                    title="${escapeHtml(hotelTitle)}"
                    aria-label="${escapeHtml(hotelTitle)} — ${escapeHtml(label)}">
                    <span class="tp-mono">${escapeHtml(label)}</span>
                </button>
            </div>`;
    }).join('');
}

export function renderHotelMapPopup(
    focusedHotel: HotelOption,
    opts: { isOfflineMode: boolean; destinationCity: string; priceDivisor: number; lang: LangCode; hotelStay?: HotelStayContext }
): string {
    const rawImgs = getHotelImages(focusedHotel);
    const imgs = opts.isOfflineMode ? rawImgs.filter(u => u.startsWith('blob:')) : rawImgs;
    const hotelPlace = {
        name: focusedHotel.name,
        address: focusedHotel.address,
        addressEn: focusedHotel.addressEn,
        addressVi: focusedHotel.addressVi,
        addressLocal: focusedHotel.addressLocal,
        area: focusedHotel.area,
        destination: opts.destinationCity || undefined,
        lat: focusedHotel.lat,
        lng: focusedHotel.lng,
        googlePlaceId: focusedHotel.googlePlaceId,
        hotelStay: opts.hotelStay,
        bilingual: focusedHotel.bilingual
    };
    const displayName = getDisplayPlaceName(hotelPlace, opts.lang);
    const addr = getDisplayAddress(hotelPlace, opts.lang);
    const amenities = (focusedHotel.amenities && focusedHotel.amenities.length > 0 ? focusedHotel.amenities : focusedHotel.highlights) || [];
    const shownVnd = focusedHotel.estimatedNightlyVnd > 0 ? Math.round(focusedHotel.estimatedNightlyVnd / opts.priceDivisor) : 0;
    const stay = opts.hotelStay;
    const query = [displayName, opts.destinationCity].filter(Boolean).join(' ');
    const liveUrl = stay?.checkInDate && stay?.checkOutDate
        ? `https://www.google.com/travel/hotels?q=${encodeURIComponent(query)}&checkin=${encodeURIComponent(stay.checkInDate)}&checkout=${encodeURIComponent(stay.checkOutDate)}&adults=${Math.max(1, Number(stay.guests || 2))}&curr=VND`
        : (focusedHotel.otaLinks?.googleHotels || focusedHotel.bookingUrl || '');
    return `
    <aside class="tp-map-popup tp-hmap-popup" role="dialog" aria-label="${escapeHtml(displayName)}">
        ${renderTripMediaGallery({
            topic: 'hotel',
            images: imgs,
            alt: displayName,
            aspect: '16/9',
            variant: 'popup',
            maxThumbs: 5,
            noPhotoLabel: t('media.noRealPhoto'),
            loadingLabel: t('media.loadingPhoto'),
            topicLabel: t('media.topic.hotel'),
            prevLabel: t('hotel.prevPhoto'),
            nextLabel: t('hotel.nextPhoto'),
            thumbsAriaLabel: displayName,
            openGalleryHotelId: imgs.length > 1 ? focusedHotel.id : undefined,
            photoCountLabel: t('hotel.photoCount')
        })}
        <div class="tp-map-popup-body">
            <div class="tp-map-popup-head">
                <span class="tp-cat-pill is-hotel">${escapeHtml(t('map.cat.hotel'))}</span>
                ${renderVerifiedBadge(focusedHotel.verifiedSource, t('nb.verifiedBadge'))}
                <span class="tp-hotel-stars">${escapeHtml(formatHotelStars(focusedHotel.stars) || '★')}</span>
                ${focusedHotel.rating && focusedHotel.rating !== '—' ? `<span class="tp-hotel-score-pill tp-mono">${escapeHtml(focusedHotel.rating)}</span>` : ''}
                ${renderCloseButton({ id: 'btn-hmap-close-popup', ariaLabel: t('btn.close'), className: 'tp-map-popup-close', isCompact: true })}
            </div>
            <h4>${escapeHtml(displayName)}</h4>
            ${addr ? `<div class="tp-map-popup-addr-row"><p class="tp-map-popup-addr" title="${escapeHtml(addr)}">📍 ${escapeHtml(addr)}</p></div>` : ''}
            ${focusedHotel.reason ? `<p class="tp-map-popup-hl">${escapeHtml(focusedHotel.reason)}</p>` : ''}
            ${amenities.length > 0 ? `<div class="tp-popup-tags">${amenities.slice(0, 5).map(a => `<span class="tp-popup-tag">${escapeHtml(a)}</span>`).join('')}</div>` : ''}
            <div class="tp-map-popup-meta">
                <span class="tp-mono">${shownVnd > 0 ? escapeHtml(formatVnd(shownVnd)) : escapeHtml(t('hotel.checkLivePrice'))}</span>
                ${/^https?:\/\//i.test(liveUrl) ? `<a class="tp-hmap-live-link" href="${escapeHtml(liveUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('hotel.viewLivePrice'))}</a>` : ''}
                ${renderTripPlaceActions({
                    place: hotelPlace,
                    variant: 'popup',
                    selectAction: {
                        attrName: 'data-select-hotel-id',
                        value: focusedHotel.id,
                        label: focusedHotel.selected ? t('hotel.btnSelected') : t('hotel.btnSelect'),
                        isSelected: Boolean(focusedHotel.selected)
                    }
                })}
            </div>
        </div>
    </aside>`;
}
