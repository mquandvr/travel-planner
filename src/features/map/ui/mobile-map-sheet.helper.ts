import {
    buildCopyAddressToastMessage,
    buildCopyLocalAddressToastMessage,
    buildPlaceMapLinks,
    copyButtonWithFeedback,
    getCopyableEnglishAddress,
    getCopyableLocalAddress,
    getDisplayAddress,
    getDisplayPlaceName,
    latLngToWorld,
    renderCloseButton,
    TILE_SIZE,
    worldToLatLng
} from '../../../common';
import { currentLang, escapeHtml, getActiveUiPlatform, hasNonLatinScript, t, type LangCode, type TripPlace } from '../../../core';
import { haversineKm } from '../../../services/place-reconcile.service';
import { estimateNearbyTravelHint, formatNearbyDistance } from '../../itinerary/domain/nearby-places.helper';
import { enrichPlaceMeta, getPlaceImages } from '../../itinerary/domain/place-media.helper';
import type { TripMapData } from './trip-map.renderer';

const CLOCK_SVG = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>';
const PIN_SVG = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>';
const DIR_SVG = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="3 11 22 2 13 21 11 13 3 11"/></svg>';
const COPY_SVG = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';

export function isMobileMapSheetViewport(): boolean {
    if (getActiveUiPlatform() === 'mobile') return true;
    const explicitPlatform = typeof document !== 'undefined' ? document.documentElement?.dataset?.platform : undefined;
    if (explicitPlatform === 'desktop' || explicitPlatform === 'tablet') return false;
    return typeof window !== 'undefined' && typeof window.innerWidth === 'number' && window.innerWidth > 0 && window.innerWidth <= 767;
}

export function computeUpperHalfCenter(
    lat: number,
    lng: number,
    zoom: number,
    stageHeight: number
): { lat: number; lng: number } {
    const z = Math.round(zoom);
    const scale = TILE_SIZE * Math.pow(2, z);
    const world = latLngToWorld(lat, lng, z);
    const offsetPx = Math.round(Math.max(60, stageHeight) * 0.16);
    const shifted = worldToLatLng(world.x, Math.max(0, Math.min(scale, world.y + offsetPx)), z);
    return {
        lat: Math.max(-85, Math.min(85, shifted.lat)),
        lng: ((((shifted.lng + 180) % 360) + 360) % 360) - 180
    };
}

export function computeMarkerDistanceNote(
    focused: TripPlace,
    data: TripMapData,
    lang: LangCode
): string {
    if (!Number.isFinite(focused.lat) || !Number.isFinite(focused.lng)) return '';
    const activeRoute = data.activeDay > 0
        ? data.routes.find(r => r.day === data.activeDay)
        : data.routes.find(r => r.stops.some(s => s.id === focused.id));
    if (activeRoute) {
        const idx = activeRoute.stops.findIndex(s => s.id === focused.id);
        if (idx > 0) {
            const prev = activeRoute.stops[idx - 1];
            if (prev && Number.isFinite(prev.lat) && Number.isFinite(prev.lng)) {
                const km = haversineKm(prev.lat, prev.lng, focused.lat, focused.lng);
                if (km > 0.02) {
                    const dist = formatNearbyDistance(km, lang);
                    const hint = estimateNearbyTravelHint(km, lang);
                    return `${t('map.fromPrevStop')} ${dist} · ${t('map.approxPrefix')} ${hint}`;
                }
            }
        }
    }
    const hotelPt = data.hotelCoords
        || data.places.find(p => p.category === 'hotel' && p.id !== focused.id && Number.isFinite(p.lat) && Number.isFinite(p.lng));
    if (hotelPt && focused.category !== 'hotel') {
        const km = haversineKm(hotelPt.lat, hotelPt.lng, focused.lat, focused.lng);
        if (km > 0.02) {
            const dist = formatNearbyDistance(km, lang);
            const hint = estimateNearbyTravelHint(km, lang);
            return `${t('map.fromHotel')} ${dist} · ${t('map.approxPrefix')} ${hint}`;
        }
    }
    return '';
}

export function renderMobileMarkerBottomSheet(
    focused: TripPlace,
    destCity: string,
    isOffline: boolean,
    data: TripMapData
): string {
    const lang = currentLang();
    const meta = enrichPlaceMeta(focused, lang);
    const allImages = getPlaceImages(focused);
    const photos = (isOffline ? allImages.filter(u => u.startsWith('blob:')) : allImages).slice(0, 6);
    const placeInput = {
        name: focused.name,
        localName: focused.localName,
        address: focused.address,
        addressEn: focused.addressEn,
        addressVi: focused.addressVi,
        addressLocal: focused.addressLocal,
        area: focused.area,
        destination: focused.city || destCity,
        lat: focused.lat,
        lng: focused.lng,
        googlePlaceId: focused.googlePlaceId,
        bilingual: focused.bilingual
    };
    const displayName = getDisplayPlaceName(placeInput, lang);
    const displayAddr = getDisplayAddress(placeInput, lang);
    const schedMeta = data.scheduleMetaById?.[focused.id];
    const timeBadge = schedMeta?.timeLabel || '';
    const costBadge = schedMeta?.costLabel || focused.priceNote || '';
    const hoursOrNote = focused.openHours || focused.highlight || '';
    const distanceNote = computeMarkerDistanceNote(focused, data, lang);
    const links = buildPlaceMapLinks(placeInput);
    const primaryDirUrl = links.primary === 'amap' ? links.amapUrl : links.googleMapsUrl;
    const localCopyText = getCopyableLocalAddress(placeInput);
    const enCopyText = getCopyableEnglishAddress(placeInput);
    const shouldUseLocalBtn = Boolean(localCopyText && (links.primary === 'amap' || hasNonLatinScript(localCopyText)));
    const copyLabel = shouldUseLocalBtn ? t('res.copyLocalShort') : t('res.copyBtn');
    const copyBtnHtml = shouldUseLocalBtn
        ? `<button type="button" class="btn btn-sm tp-mob-sheet-copy-btn" data-copy-local-addr="${escapeHtml(localCopyText)}" aria-label="${escapeHtml(t('res.copyLocalTip'))}">${COPY_SVG}<span>${escapeHtml(copyLabel)}</span></button>`
        : (enCopyText ? `<button type="button" class="btn btn-sm tp-mob-sheet-copy-btn" data-copy-addr="${escapeHtml(enCopyText)}" aria-label="${escapeHtml(t('res.copyAddrTip'))}">${COPY_SVG}<span>${escapeHtml(copyLabel)}</span></button>` : '');

    return `
    <aside class="tp-map-popup tp-map-mobile-sheet" role="dialog" aria-label="${escapeHtml(displayName)}">
        <div class="tp-mob-sheet-handle" aria-hidden="true"><span></span></div>
        <header class="tp-mob-sheet-head">
            <button type="button" class="tp-mob-sheet-title-btn" data-mob-sheet-open-detail="${escapeHtml(focused.id)}">
                <span class="tp-mob-sheet-title">${escapeHtml(displayName)}</span>
                <span class="tp-mob-sheet-chev" aria-hidden="true">›</span>
            </button>
            ${renderCloseButton({ id: 'btn-map-close-popup', ariaLabel: t('btn.close'), className: 'tp-mob-sheet-close-btn' })}
        </header>
        <div class="tp-mob-sheet-meta">
            ${timeBadge ? `<span class="tp-mob-sheet-pill is-time tp-mono">${escapeHtml(timeBadge)}</span>` : ''}
            ${meta.hasRating ? `<span class="tp-mob-sheet-pill is-rating tp-mono">★ ${escapeHtml(meta.ratingText)}</span>` : ''}
            ${costBadge ? `<span class="tp-mob-sheet-pill is-cost tp-mono">${escapeHtml(costBadge)}</span>` : ''}
        </div>
        ${photos.length > 0 ? `
        <div class="tp-mob-sheet-photos" role="region" aria-label="${escapeHtml(displayName)}">
            ${photos.map((url, idx) => `<img class="tp-mob-sheet-photo" src="${escapeHtml(url)}" alt="${escapeHtml(displayName)} #${idx + 1}" width="112" height="80" loading="eager" decoding="async">`).join('')}
        </div>` : ''}
        <div class="tp-mob-sheet-info">
            ${hoursOrNote ? `<p class="tp-mob-sheet-line">${CLOCK_SVG}<span>${escapeHtml(hoursOrNote)}</span></p>` : ''}
            ${displayAddr || distanceNote ? `<p class="tp-mob-sheet-line">${PIN_SVG}<span>${escapeHtml([displayAddr, distanceNote].filter(Boolean).join(' · '))}</span></p>` : ''}
        </div>
        <div class="tp-mob-sheet-actions">
            ${copyBtnHtml}
            <a class="btn btn-accent tp-mob-sheet-dir-btn" href="${escapeHtml(primaryDirUrl)}" target="_blank" rel="noopener noreferrer">${DIR_SVG}<span>${escapeHtml(t('map.directionsBtn'))}</span></a>
        </div>
    </aside>`;
}

export function bindMobileMapSheetEvents(root: HTMLElement, signal: AbortSignal): void {
    const sheet = root.querySelector<HTMLElement>('.tp-map-mobile-sheet');
    if (!sheet) return;
    sheet.querySelectorAll<HTMLImageElement>('.tp-mob-sheet-photo').forEach(img => {
        img.addEventListener('error', () => {
            const strip = img.closest<HTMLElement>('.tp-mob-sheet-photos');
            img.remove();
            if (strip && strip.querySelectorAll('.tp-mob-sheet-photo').length === 0) {
                strip.hidden = true;
            }
        }, { signal });
    });
    sheet.querySelectorAll<HTMLButtonElement>('[data-copy-local-addr]').forEach(btn => {
        btn.addEventListener('click', e => {
            e.stopPropagation();
            const text = (btn.dataset.copyLocalAddr || '').trim();
            if (!text) return;
            copyButtonWithFeedback(btn, {
                text,
                copiedLabel: t('res.copiedShort'),
                defaultLabel: t('res.copyLocalShort'),
                successMsg: buildCopyLocalAddressToastMessage(text, currentLang()),
                resetMs: 1500
            });
        }, { signal });
    });
    sheet.querySelectorAll<HTMLButtonElement>('[data-copy-addr]').forEach(btn => {
        btn.addEventListener('click', e => {
            e.stopPropagation();
            const text = (btn.dataset.copyAddr || '').trim();
            if (!text) return;
            copyButtonWithFeedback(btn, {
                text,
                copiedLabel: t('res.copiedShort'),
                defaultLabel: t('res.copyBtn'),
                successMsg: buildCopyAddressToastMessage(text, currentLang()),
                resetMs: 1500
            });
        }, { signal });
    });
    sheet.querySelector<HTMLButtonElement>('[data-mob-sheet-open-detail]')?.addEventListener('click', e => {
        e.stopPropagation();
        const placeId = (e.currentTarget as HTMLButtonElement).dataset.mobSheetOpenDetail || '';
        if (!placeId) return;
        root.dispatchEvent(new CustomEvent('tp:mob-sheet-open-detail', { bubbles: true, detail: placeId }));
    }, { signal });
}
