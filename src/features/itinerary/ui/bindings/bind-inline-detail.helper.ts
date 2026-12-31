import {
    bindSafeImages,
    morphElementFromHtml,
    renderInPlaceListDetailMarkup,
    type SplitSurfaceId,
    type TripMediaGalleryElement
} from '../../../../common';
import { currentLang, getActiveUiPlatform } from '../../../../core';
import { findCachedPlaceImageUrlSync } from '../../../../services/place-image-cache.helper';
import { bindDirectionsClusters } from '../../../map';
import { buildPlaceDetailViewModel, type DetailDrawerTarget } from '../../domain/place-detail.helper';
import type { ItineraryViewElement, TabKey } from '../itinerary-view.element';

export function isDesktopOrTabletSplitViewport(): boolean {
    const platform = getActiveUiPlatform();
    if (platform === 'mobile') return false;
    const explicitAttr = typeof document !== 'undefined' ? document.documentElement?.dataset?.platform : undefined;
    if (explicitAttr === 'desktop' || explicitAttr === 'tablet') return true;
    if (typeof window !== 'undefined' && typeof window.innerWidth === 'number' && window.innerWidth > 0 && window.innerWidth < 768) {
        return false;
    }
    return true;
}

export function syncMobileHeaderHeightVar(): number {
    if (typeof document === 'undefined') return 54;
    const header = typeof document.querySelector === 'function' ? document.querySelector<HTMLElement>('.tp-header') : null;
    const measured = header?.getBoundingClientRect?.().height ?? 0;
    const heightPx = measured >= 32 && measured <= 140 ? Math.round(measured) : 54;
    document.documentElement?.style?.setProperty?.('--tp-mobile-header-h', `${heightPx}px`);
    return heightPx;
}

function findSplitListContainer(
    view: ItineraryViewElement,
    surface: SplitSurfaceId,
    anchorEl?: HTMLElement | null
): HTMLElement | null {
    const pane = anchorEl?.closest<HTMLElement>('.tp-keep-alive-pane')
        ?? view.querySelector<HTMLElement>(`.tp-keep-alive-pane[data-keep-alive-tab="${surface}"]`)
        ?? view;
    if (surface === 'days') return pane.querySelector<HTMLElement>('.tp-tl-scroll-col');
    if (surface === 'hotels') return pane.querySelector<HTMLElement>('.tp-hotels-list-col.tp-split-list-col');
    return pane.querySelector<HTMLElement>('.tp-split-list-col');
}

function syncInlineBentoLayout(bento: Element | null, grid: Element | null, validCount?: number): void {
    if (!bento || !grid) return;
    const remaining = grid.querySelectorAll('.tp-drawer-bento-tile').length;
    if (remaining === 0 || (typeof validCount === 'number' && validCount <= 1)) {
        grid.remove();
        bento.className = 'tp-drawer-bento is-single is-count-1';
        return;
    }
    const total = Math.min(5, remaining + 1);
    bento.className = `tp-drawer-bento is-count-${total}`;
    grid.className = `tp-drawer-bento-grid is-tiles-${remaining}`;
}

function bindInlineDetailHostEvents(
    view: ItineraryViewElement,
    host: HTMLElement,
    surface: SplitSurfaceId
): void {
    view._inlineDetailAbort?.abort();
    view._inlineDetailAbort = new AbortController();
    const signal = view._inlineDetailAbort.signal;

    const handleClose = () => closeInPlaceListDetail(view, surface);

    host.querySelector<HTMLButtonElement>('#btn-inline-detail-close')?.addEventListener('click', ev => {
        ev.stopPropagation();
        handleClose();
    }, { signal });

    document.addEventListener('keydown', ev => {
        if (ev.key === 'Escape' && view._inlineDetailTarget) {
            ev.preventDefault();
            handleClose();
        }
    }, { signal });

    host.querySelectorAll<HTMLImageElement>('.tp-drawer-bento-tile img').forEach(img => {
        img.addEventListener('error', () => {
            const tile = img.closest<HTMLElement>('.tp-drawer-bento-tile');
            const bento = img.closest('.tp-drawer-bento');
            const grid = img.closest('.tp-drawer-bento-grid');
            const failedIdx = Number(tile?.dataset?.drawerBentoIdx ?? -1);
            tile?.remove();
            syncInlineBentoLayout(bento, grid);
            if (failedIdx >= 0) {
                host.querySelector<TripMediaGalleryElement>('trip-media-gallery')?.markSlideFailed?.(failedIdx);
            }
        }, { signal });
    });

    host.addEventListener('tp:gallery-index', ev => {
        const activeIdx = Number((ev as CustomEvent<number>).detail ?? 0);
        host.querySelectorAll<HTMLButtonElement>('[data-drawer-bento-idx]').forEach(tile => {
            const isActive = Number(tile.dataset.drawerBentoIdx || -1) === activeIdx;
            tile.classList.toggle('is-active', isActive);
            tile.setAttribute('aria-pressed', isActive ? 'true' : 'false');
        });
    }, { signal });

    host.addEventListener('tp:gallery-slide-failed', ev => {
        const detail = (ev as CustomEvent<{ failedIdx?: number; activeIdx?: number; validCount?: number }>).detail;
        const bento = host.querySelector('.tp-drawer-bento');
        const grid = host.querySelector('.tp-drawer-bento-grid');
        if (!bento || !grid) return;
        const failedIdx = Number(detail?.failedIdx ?? -1);
        const activeIdx = Number(detail?.activeIdx ?? -1);
        if (failedIdx > 0) grid.querySelector(`[data-drawer-bento-idx="${failedIdx}"]`)?.remove();
        if (failedIdx === 0 && activeIdx > 0) grid.querySelector(`[data-drawer-bento-idx="${activeIdx}"]`)?.remove();
        syncInlineBentoLayout(bento, grid, detail?.validCount);
    }, { signal });

    host.addEventListener('click', ev => {
        const target = ev.target as HTMLElement | null;
        if (!target) return;
        const bentoTile = target.closest<HTMLButtonElement>('[data-drawer-bento-idx]');
        if (bentoTile) {
            ev.stopPropagation();
            const idx = Number(bentoTile.dataset.drawerBentoIdx || 0);
            host.querySelector<TripMediaGalleryElement>('trip-media-gallery')?.selectSlide?.(idx);
            host.querySelectorAll<HTMLButtonElement>('[data-drawer-bento-idx]').forEach(tile => {
                const isActive = Number(tile.dataset.drawerBentoIdx || -1) === idx;
                tile.classList.toggle('is-active', isActive);
                tile.setAttribute('aria-pressed', isActive ? 'true' : 'false');
            });
            return;
        }
        const mapBtn = target.closest<HTMLButtonElement>('[data-drawer-view-map]');
        if (mapBtn) {
            ev.stopPropagation();
            const locateId = mapBtn.dataset.drawerViewMap || '';
            const btnSurface = (mapBtn.dataset.drawerSurface || surface) as SplitSurfaceId;
            if (locateId) {
                host.dispatchEvent(new CustomEvent('tp:drawer-view-map', {
                    bubbles: true,
                    detail: { locateId, surface: btnSurface }
                }));
            }
        }
    }, { signal });

    bindSafeImages(host);
    bindDirectionsClusters(host, true);
}

export function openInPlaceListDetail(
    view: ItineraryViewElement,
    target: DetailDrawerTarget,
    anchorEl?: HTMLElement | null
): boolean {
    if (!view._plan || !target) return false;
    const listCol = findSplitListContainer(view, target.surface, anchorEl);
    if (!listCol) return false;
    const listWrap = listCol.querySelector<HTMLElement>('.tp-list-items-wrap');
    const detailHost = listCol.querySelector<HTMLElement>('.tp-inline-detail-host');
    if (!listWrap || !detailHost) return false;

    const model = buildPlaceDetailViewModel(
        target,
        view._plan,
        view._routes,
        view._priceMode,
        currentLang(),
        (name, dest) => findCachedPlaceImageUrlSync(name, dest)
    );
    if (!model) return false;

    const isAlreadyOpen = view._inlineDetailTarget?.surface === target.surface && !detailHost.hidden;
    if (!isAlreadyOpen) {
        view._savedListScrollTop[target.surface] = listCol.scrollTop;
    }
    view._inlineDetailTarget = target;
    listWrap.hidden = true;
    detailHost.hidden = false;
    listCol.classList.add('is-inline-detail-open');
    morphElementFromHtml(detailHost, renderInPlaceListDetailMarkup(model));
    listCol.scrollTop = 0;
    bindInlineDetailHostEvents(view, detailHost, target.surface);
    detailHost.querySelector<HTMLElement>('#btn-inline-detail-close')?.focus({ preventScroll: true });
    return true;
}

export function closeInPlaceListDetail(
    view: ItineraryViewElement,
    surface?: SplitSurfaceId
): void {
    const activeSurface = surface ?? view._inlineDetailTarget?.surface;
    view._inlineDetailTarget = null;
    view._inlineDetailAbort?.abort();
    view._inlineDetailAbort = null;
    if (!activeSurface) return;
    const listCol = findSplitListContainer(view, activeSurface);
    if (!listCol) return;
    const listWrap = listCol.querySelector<HTMLElement>('.tp-list-items-wrap');
    const detailHost = listCol.querySelector<HTMLElement>('.tp-inline-detail-host');
    if (detailHost) {
        morphElementFromHtml(detailHost, '');
        detailHost.hidden = true;
    }
    if (listWrap) listWrap.hidden = false;
    listCol.classList.remove('is-inline-detail-open');
    const restoredScroll = view._savedListScrollTop[activeSurface] ?? 0;
    listCol.scrollTop = restoredScroll;
}

export function syncInPlaceListDetailOnPaneMount(
    view: ItineraryViewElement,
    effectiveTab: TabKey,
    pane: HTMLElement
): void {
    const target = view._inlineDetailTarget;
    if (!target || target.surface !== effectiveTab) return;
    if (!isDesktopOrTabletSplitViewport()) {
        view._inlineDetailTarget = null;
        return;
    }
    const listCol = findSplitListContainer(view, target.surface, pane);
    if (!listCol) return;
    const listWrap = listCol.querySelector<HTMLElement>('.tp-list-items-wrap');
    const detailHost = listCol.querySelector<HTMLElement>('.tp-inline-detail-host');
    if (!listWrap || !detailHost || !view._plan) return;
    const model = buildPlaceDetailViewModel(
        target,
        view._plan,
        view._routes,
        view._priceMode,
        currentLang(),
        (name, dest) => findCachedPlaceImageUrlSync(name, dest)
    );
    if (!model) {
        view._inlineDetailTarget = null;
        return;
    }
    listWrap.hidden = true;
    detailHost.hidden = false;
    listCol.classList.add('is-inline-detail-open');
    morphElementFromHtml(detailHost, renderInPlaceListDetailMarkup(model));
    bindInlineDetailHostEvents(view, detailHost, target.surface);
}
