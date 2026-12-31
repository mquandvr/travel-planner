import {
    extractQuickAreaPills,
    openModalDialogWithScrollLock,
    releaseModalScrollLock,
    renderMobileMapSheetDialog,
    type SplitSurfaceId
} from '../../../../common';
import { currentLang, getActiveUiPlatform, t } from '../../../../core';
import { syncGliders } from '../../../../core/ui/glider.helper';
import type { HotelMapElement } from '../../../hotel';
import type { TripMapElement } from '../../../map';
import type { ItineraryViewElement, TabKey } from '../itinerary-view.element';
import { getTimelineDayAreaPlaces } from '../../domain/timeline-map-route.helper';
import { markTabsDirty } from '../controllers/keep-alive.helper';
import { isDesktopOrTabletSplitViewport, syncMobileHeaderHeightVar } from './bind-inline-detail.helper';

function isMobileViewport(): boolean {
    return getActiveUiPlatform() === 'mobile';
}

export function handlePlatformShellSwap(view: ItineraryViewElement): void {
    if (!view._plan || !view.isConnected) return;
    const activePlatform = getActiveUiPlatform();
    view.captureActiveMapViewports();
    if (activePlatform !== 'mobile' && view._mobileMapSheetSurface) {
        closeMobileMapSheet(view);
    }
    if (activePlatform === 'mobile' && view._isMobileMapMode) {
        view._isMobileMapMode = false;
    }
    markTabsDirty(view, 'all');
    view._mountedTabs?.clear();
    if (typeof view.querySelectorAll === 'function') {
        view.querySelectorAll<HTMLElement>('.tp-keep-alive-pane').forEach(pane => {
            pane.innerHTML = '';
        });
    }
    view._lastRailHash = '';
    view._lastDialogsHash = '';
    view.renderView(undefined, false, 'all');
    requestAnimationFrame(() => {
        view.invalidateVisibleMaps();
        syncGliders(document);
    });
}

function resolveMapElementForSurface(view: ItineraryViewElement, surface: SplitSurfaceId): HTMLElement | null {
    if (surface === 'hotels') return view.querySelector<HTMLElement>('#el-hotel-map');
    if (surface === 'days') return view.querySelector<HTMLElement>('#el-timeline-map');
    return view.querySelector<HTMLElement>('#el-trip-map');
}

function getSurfaceAreaItems(view: ItineraryViewElement, surface: SplitSurfaceId): Array<{ area?: string; lat?: number; lng?: number }> {
    if (!view._plan) return [];
    if (surface === 'hotels') return view._hotelCache.getHotelsInActiveBounds();
    if (surface === 'days') return getTimelineDayAreaPlaces(view._plan, view._activeDay);
    if (surface === 'food' || surface === 'play') return view.getPlaces().filter(p => p.category === surface);
    return view.getPlaces();
}

export function closeMobileMapSheet(view: ItineraryViewElement): void {
    const dlg = typeof view?.querySelector === 'function'
        ? view.querySelector<HTMLDialogElement>('#tp-mobile-map-sheet-dialog')
        : null;
    const stage = typeof dlg?.querySelector === 'function'
        ? dlg.querySelector<HTMLElement>('#tp-mobile-map-sheet-stage')
        : null;
    const movedMap = typeof stage?.querySelector === 'function'
        ? stage.querySelector<HTMLElement>('tp-hotel-map, tp-trip-map')
        : null;
    if (movedMap && view._mobileMapReturnParent?.isConnected) {
        view._mobileMapReturnParent.appendChild(movedMap);
    }
    if (dlg) {
        releaseModalScrollLock(dlg);
        if (dlg.open && typeof dlg.close === 'function') dlg.close();
        if (typeof dlg.remove === 'function') dlg.remove();
    }
    view._mobileMapReturnParent = null;
    view._mobileMapSheetSurface = null;
    view._isMobileMapMode = false;
    if (movedMap && typeof (movedMap as HotelMapElement | TripMapElement).invalidateSize === 'function') {
        requestAnimationFrame(() => (movedMap as HotelMapElement | TripMapElement).invalidateSize());
    }
}

export function openMobileMapSheet(view: ItineraryViewElement, surface: SplitSurfaceId, focusId?: string): void {
    closeMobileMapSheet(view);
    const paneTab: TabKey = surface;
    const pane = view.querySelector<HTMLElement>(`.tp-keep-alive-pane[data-keep-alive-tab="${paneTab}"]`);
    const mapEl = resolveMapElementForSurface(view, surface);
    if (!pane || !mapEl || !mapEl.parentElement) return;

    const areaPills = extractQuickAreaPills(getSurfaceAreaItems(view, surface), view._activeAreaBySurface[surface] || '', currentLang());
    const titleKey = surface === 'hotels' ? 'hotel.mapAria' : (surface === 'days' ? 'res.routeMapTitle' : 'map.stageAria');
    const wrap = document.createElement('div');
    wrap.innerHTML = renderMobileMapSheetDialog({
        isOpen: true,
        surface,
        title: t(titleKey),
        backLabel: t('btn.back'),
        areaPills,
        areaAriaLabel: t('map.areaPillsAria'),
        allAreasLabel: t('map.allAreas')
    }).trim();
    const dlg = wrap.firstElementChild as HTMLDialogElement | null;
    const stage = dlg?.querySelector<HTMLElement>('#tp-mobile-map-sheet-stage');
    if (!dlg || !stage) return;

    view._mobileMapReturnParent = mapEl.parentElement;
    view._mobileMapSheetSurface = surface;
    view._isMobileMapMode = true;
    syncMobileHeaderHeightVar();
    pane.appendChild(dlg);
    stage.appendChild(mapEl);

    const handleClose = () => {
        closeMobileMapSheet(view);
        view.renderView(undefined, false, 'none');
    };
    dlg.addEventListener('cancel', ev => { ev.preventDefault(); handleClose(); });
    dlg.addEventListener('click', ev => {
        if (ev.target === dlg) handleClose();
    });
    dlg.querySelector('#btn-mobile-map-sheet-close')?.addEventListener('click', handleClose);
    openModalDialogWithScrollLock(dlg, { scrollContainerSelector: '.tp-mobile-map-sheet-body' });

    requestAnimationFrame(() => {
        syncMobileHeaderHeightVar();
        view.syncHotelMapElement();
        view.syncMapElement();
        (mapEl as TripMapElement).invalidateSize?.({ pan: false, animate: false, fitBounds: !focusId });
        if (focusId) {
            if (surface === 'hotels') (mapEl as HotelMapElement).focusHotel?.(focusId);
            else (mapEl as TripMapElement).focusPlace?.(focusId);
        }
    });
}

export function enterSplitMapSurface(view: ItineraryViewElement, surface: SplitSurfaceId, focusId?: string): void {
    if (surface === 'days') {
        const isSplit = isDesktopOrTabletSplitViewport();
        if (!isSplit) {
            view._tlMobilePane = 'map';
            syncMobileHeaderHeightVar();
        }
        view._splitMapOpen.days = true;
        if (focusId) view._tlFocusedPlaceId = focusId;
        view.renderView(isSplit ? '[data-exit-split-map="days"]' : '[data-tl-pane="map"]', false, 'active');
        requestAnimationFrame(() => {
            if (!isSplit) syncMobileHeaderHeightVar();
            view.syncMapElement();
            const mapEl = resolveMapElementForSurface(view, 'days') as TripMapElement | null;
            const shouldFit = !focusId && !view._timelineMapView?.isUserControlled;
            mapEl?.invalidateSize({ pan: false, animate: false, fitBounds: shouldFit });
            if (focusId) mapEl?.focusPlace?.(focusId);
        });
        return;
    }
    if (isMobileViewport()) {
        openMobileMapSheet(view, surface, focusId);
        return;
    }
    view._splitMapOpen[surface] = true;
    view._splitListCollapsed[surface] = false;
    if (surface === 'hotels') view._shouldShowHotelMap = true;
    if (focusId) {
        if (surface === 'hotels') view._focusedHotelId = focusId;
        else view._focusedPlaceId = focusId;
    }
    view.renderView(undefined, false, 'active');
    requestAnimationFrame(() => {
        view.syncHotelMapElement();
        view.syncMapElement();
        view.invalidateVisibleMaps();
        if (focusId) {
            const mapEl = resolveMapElementForSurface(view, surface);
            if (surface === 'hotels') (mapEl as HotelMapElement | null)?.focusHotel?.(focusId);
            else (mapEl as TripMapElement | null)?.focusPlace?.(focusId);
        }
    });
}

export function exitSplitMapSurface(view: ItineraryViewElement, surface: SplitSurfaceId): void {
    if (view._mobileMapSheetSurface === surface) {
        closeMobileMapSheet(view);
    }
    if (surface === 'days') {
        const isSplit = isDesktopOrTabletSplitViewport();
        if (!isSplit) view._tlMobilePane = 'schedule';
        view._splitMapOpen.days = false;
        view.renderView(isSplit ? '[data-enter-split-map="days"]' : '[data-tl-pane="schedule"]', false, 'active');
        return;
    }
    view._splitMapOpen[surface] = false;
    view._splitListCollapsed[surface] = false;
    if (view._activeBoundsBySurface) view._activeBoundsBySurface[surface] = null;
    if (surface === 'hotels') {
        view._shouldShowHotelMap = false;
        view._hotelCache.setActiveBounds?.(null);
    }
    view.renderView(undefined, false, 'active');
}

export function toggleSplitListCollapse(view: ItineraryViewElement, surface: SplitSurfaceId): void {
    view._splitListCollapsed[surface] = !view._splitListCollapsed[surface];
    view.renderView(undefined, false, 'active');
    requestAnimationFrame(() => view.invalidateVisibleMaps());
}

export function handleAreaPillSelection(view: ItineraryViewElement, surface: SplitSurfaceId, areaKey: string, lat?: number, lng?: number): void {
    const prev = view._activeAreaBySurface[surface] || '';
    const next = areaKey && prev === areaKey ? '' : areaKey;
    view._activeAreaBySurface[surface] = next;
    if (view._activeBoundsBySurface) view._activeBoundsBySurface[surface] = null;
    if (surface === 'hotels' && next) view._hotelCache.setActiveBounds?.(null);
    if (surface === 'days' && !next) {
        view._timelineMapView = null;
        const tlMap = resolveMapElementForSurface(view, 'days') as TripMapElement | null;
        tlMap?.resetViewportControl?.();
    }
    view.renderView(undefined, false, 'active');
    if (next && typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng)) {
        requestAnimationFrame(() => {
            const mapEl = resolveMapElementForSurface(view, surface);
            if (surface === 'hotels') (mapEl as HotelMapElement | null)?.panToCoords?.(lat, lng, 14);
            else (mapEl as TripMapElement | null)?.panToCoords?.(lat, lng, 14);
        });
    }
}

export function openPlaceDetailDrawer(view: ItineraryViewElement, target: ItineraryViewElement['_detailDrawerTarget']): void {
    if (!view._plan || !target) return;
    view._detailDrawerTarget = target;
    view.renderView('#btn-detail-drawer-close', false, 'none');
}

export function handleCardPhotoCycleClick(view: ItineraryViewElement, navBtn: HTMLButtonElement): void {
    const wrap = navBtn.closest<HTMLElement>('.tp-card-media-wrap');
    const rawPhotos = wrap?.dataset.cardPhotos || '[]';
    try {
        const photos = JSON.parse(rawPhotos) as string[];
        if (!Array.isArray(photos) || photos.length <= 1 || !wrap) return;
        const delta = navBtn.hasAttribute('data-card-photo-next') ? 1 : -1;
        const cur = Number(wrap.dataset.cardPhotoIdx || 0);
        const next = ((cur + delta) % photos.length + photos.length) % photos.length;
        wrap.dataset.cardPhotoIdx = String(next);
        const img = wrap.querySelector<HTMLImageElement>('img[data-card-photo-img], img.tp-place-thumb, img');
        if (img && photos[next]) img.src = photos[next];
        const badge = wrap.querySelector<HTMLElement>('[data-card-photo-badge]');
        if (badge) badge.textContent = `${next + 1}/${photos.length}`;
        const hotelKey = navBtn.dataset.cardPhotoPrev || navBtn.dataset.cardPhotoNext || '';
        if (hotelKey.startsWith('hotel:')) view._activePhotoByHotel[hotelKey.slice(6)] = next;
    } catch { /* ignore invalid JSON */ }
}

export function closePlaceDetailDrawer(view: ItineraryViewElement): void {
    if (!view._detailDrawerTarget) return;
    view._detailDrawerTarget = null;
    const dlg = view.querySelector<HTMLDialogElement>('#tp-place-detail-drawer');
    if (dlg) {
        releaseModalScrollLock(dlg);
        if (dlg.open) dlg.close();
    }
    view.renderView(undefined, false, 'none');
}
