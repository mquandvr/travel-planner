import { renderCloseButton } from '../../../common';
import { currentLang, escapeHtml, onLanguageChange, t } from '../../../core';
import type { LangCode } from '../../../core';
import { showToast } from '../../notifications/toast.element';
import { buildLocalizedTileUrl, formatTileCacheBytes } from '../domain/map-tile-bounds.helper';
import type { CachedZoomRange, LatLngPoint } from '../domain/map-tile-bounds.helper';
import { enumerateSmartTripTiles } from '../domain/map-smart-tiles.helper';

export interface OfflineMapUiState {
    cachedRange: CachedZoomRange | null;
    isCacheChecked: boolean;
    isDownloading: boolean;
    percent: number;
    completed: number;
    total: number;
    savedBytes: number;
}

export function createInitialOfflineUiState(): OfflineMapUiState {
    return { cachedRange: null, isCacheChecked: false, isDownloading: false, percent: 0, completed: 0, total: 0, savedBytes: 0 };
}

export function attachMapOfflineListeners(handleOfflineEvent: () => void): () => void {
    const detachLang = onLanguageChange(() => handleOfflineEvent());
    if (typeof window === 'undefined') return detachLang;
    const events = ['online', 'offline', 'tp:network-mode-change', 'tp:map-tiles-updated'] as const;
    events.forEach(ev => window.addEventListener(ev, handleOfflineEvent));
    return () => {
        detachLang();
        events.forEach(ev => window.removeEventListener(ev, handleOfflineEvent));
    };
}

export async function inspectAreaCacheState(points: LatLngPoint[], state: OfflineMapUiState, lang: LangCode = currentLang()): Promise<boolean> {
    if (points.length === 0) {
        const hasChanged = !state.isCacheChecked || state.cachedRange !== null;
        state.cachedRange = null;
        state.isCacheChecked = true;
        return hasChanged;
    }
    try {
        const cache = await import('../infrastructure/map-tile-cache.service');
        const range = await cache.inspectCachedArea(points, undefined, lang);
        const prev = state.cachedRange;
        const hasChanged = !state.isCacheChecked || prev?.minZoom !== range?.minZoom || prev?.maxZoom !== range?.maxZoom || prev?.count !== range?.count;
        state.cachedRange = range;
        state.isCacheChecked = true;
        return hasChanged;
    } catch {
        const hasChanged = !state.isCacheChecked;
        state.isCacheChecked = true;
        return hasChanged;
    }
}

export function isBrowserOnline(): boolean { return typeof navigator === 'undefined' ? true : navigator.onLine !== false; }
export function estimateTileCountForPoints(points: LatLngPoint[]): number { return enumerateSmartTripTiles(points).length; }

const DOWNLOAD_ICON_SVG = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`;
const MAP_OFFLINE_ICON_SVG = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"/><line x1="8" y1="2" x2="8" y2="18"/><line x1="16" y1="6" x2="16" y2="22"/></svg>`;

function renderDownloadProgressPill(state: OfflineMapUiState): string {
    const pct = Math.max(0, Math.min(100, Math.round(state.percent)));
    const sizeText = formatTileCacheBytes(state.savedBytes);
    const countText = state.total > 0 ? `${state.completed}/${state.total}` : '';
    return `
        <div class="tp-map-dl-pill" role="status" aria-live="polite">
            <div class="tp-map-dl-meta">
                <div class="tp-map-dl-row">
                    <span>${escapeHtml(t('map.offlineDownloading'))}</span>
                    <span class="tp-mono">${pct}% · ${escapeHtml(sizeText)}${countText ? ` (${escapeHtml(countText)})` : ''}</span>
                </div>
                <div class="tp-map-dl-track" aria-hidden="true">
                    <div class="tp-map-dl-fill" style="width:${pct}%"></div>
                </div>
            </div>
            ${renderCloseButton({ id: 'btn-map-offline-cancel', ariaLabel: t('map.offlineCancelAria'), className: 'tp-map-dl-cancel', isCompact: true, dataAttrs: { 'data-canonical-id': 'btn-map-offline-cancel' } })}
        </div>`;
}

export function renderOfflineMapToolbar(
    state: OfflineMapUiState,
    isOfflineMode: boolean,
    isBrowserCurrentlyOnline: boolean,
    estimatedTiles = 0
): string {
    if (state.isDownloading) {
        return `<div class="tp-map-offline-bar">${renderDownloadProgressPill(state)}</div>`;
    }

    if (state.cachedRange) {
        const { minZoom, maxZoom, totalBytes } = state.cachedRange;
        const zoomSpan = minZoom === maxZoom ? `z${minZoom}` : `z${minZoom}–${maxZoom}`;
        const sizeText = formatTileCacheBytes(totalBytes);
        const badgeText = isOfflineMode
            ? `${t('map.offlineActiveBadge')} · ${zoomSpan} (${sizeText})`
            : `${t('map.offlineSavedLabel')} · ${zoomSpan} (${sizeText})`;
        return `
            <div class="tp-map-offline-bar">
                <span class="tp-map-offline-badge" title="${escapeHtml(t('map.offlineZoomClampedTip'))}">
                    <span class="tp-map-offline-dot" aria-hidden="true"></span>
                    <span>${escapeHtml(badgeText)}</span>
                </span>
                ${isBrowserCurrentlyOnline ? `
                    <button type="button" class="tp-map-offline-btn" id="btn-map-offline-dl" data-canonical-id="btn-map-offline-dl" title="${escapeHtml(t('map.offlineUpdateTip'))}">
                        ${DOWNLOAD_ICON_SVG}
                        <span>${escapeHtml(t('map.offlineRefreshBtn'))}</span>
                    </button>` : ''}
                <button type="button" class="tp-map-offline-btn is-danger" id="btn-map-offline-clear" data-canonical-id="btn-map-offline-clear" aria-label="${escapeHtml(t('map.offlineClearBtn'))}">
                    <span>${escapeHtml(t('map.offlineClearBtn'))}</span>
                </button>
            </div>`;
    }

    if (isOfflineMode || !isBrowserCurrentlyOnline) return '';
    const estSuffix = estimatedTiles > 0 ? ` (~${estimatedTiles} ${t('map.offlineTilesUnit')})` : '';
    return `
        <div class="tp-map-offline-bar">
            <button type="button" class="tp-map-offline-btn" id="btn-map-offline-dl" data-canonical-id="btn-map-offline-dl" title="${escapeHtml(t('map.offlineDownloadBtn'))}">
                ${DOWNLOAD_ICON_SVG}
                <span>${escapeHtml(`${t('map.offlineDownloadBtn')}${estSuffix}`)}</span>
            </button>
        </div>`;
}

export function renderOfflineReminderBar(state: OfflineMapUiState, isBrowserCurrentlyOnline: boolean): string {
    return `
        <div class="tp-map-offline-reminder" role="status" aria-live="polite">
            <span>${escapeHtml(t('map.offlineEmptyTitle'))}</span>
            ${state.isDownloading
                ? renderDownloadProgressPill(state)
                : isBrowserCurrentlyOnline
                    ? `<button type="button" class="btn btn-accent btn-sm" id="btn-map-offline-dl" data-canonical-id="btn-map-offline-dl">${DOWNLOAD_ICON_SVG}<span>${escapeHtml(t('map.offlineDownloadBtn'))}</span></button>`
                    : `<span class="tp-map-offline-hint">${escapeHtml(t('map.offlineNeedNetHint'))}</span>`}
        </div>`;
}

export function renderOfflineEmptyState(state: OfflineMapUiState, isBrowserCurrentlyOnline: boolean): string {
    return `
        <div class="tp-map-offline-empty" role="status" aria-live="polite">
            <span class="tp-map-offline-empty-icon">${MAP_OFFLINE_ICON_SVG}</span>
            <h4>${escapeHtml(t('map.offlineEmptyTitle'))}</h4>
            <p>${escapeHtml(t('map.offlineEmptySub'))}</p>
            ${state.isDownloading
                ? renderDownloadProgressPill(state)
                : isBrowserCurrentlyOnline
                    ? `<button type="button" class="btn btn-accent btn-sm" id="btn-map-offline-dl" data-canonical-id="btn-map-offline-dl">${DOWNLOAD_ICON_SVG}<span>${escapeHtml(t('map.offlineDownloadBtn'))}</span></button>`
                    : `<span class="tp-map-offline-hint">${escapeHtml(t('map.offlineNeedNetHint'))}</span>`}
        </div>`;
}

export function buildTileLayerMarkup(
    centerWorld: { x: number; y: number }, zoom: number, width: number, height: number, isOfflineMode: boolean, tileSize = 256, lang: LangCode = currentLang()
): string {
    const z = Math.round(zoom);
    const maxTile = Math.pow(2, z);
    const halfW = width / 2;
    const halfH = height / 2;
    const minTx = Math.floor((centerWorld.x - halfW) / tileSize);
    const maxTx = Math.floor((centerWorld.x + halfW) / tileSize);
    const minTy = Math.floor((centerWorld.y - halfH) / tileSize);
    const maxTy = Math.floor((centerWorld.y + halfH) / tileSize);
    const isProdBuild = typeof __TP_PROD_BUILD__ !== 'undefined' && Boolean(__TP_PROD_BUILD__);
    const shouldUseLocalProxy = !isProdBuild && typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1)$/i.test(location.hostname);
    const tiles: string[] = [];

    for (let tx = minTx; tx <= maxTx; tx++) {
        for (let ty = minTy; ty <= maxTy; ty++) {
            if (ty < 0 || ty >= maxTile) continue;
            const wx = ((tx % maxTile) + maxTile) % maxTile;
            const style = `left:${Math.round(tx * tileSize - centerWorld.x + halfW)}px;top:${Math.round(ty * tileSize - centerWorld.y + halfH)}px;width:${tileSize}px;height:${tileSize}px;`;
            const liveUrl = buildLocalizedTileUrl(z, wx, ty, lang, shouldUseLocalProxy, false);
            const fallbackUrl = buildLocalizedTileUrl(z, wx, ty, lang, false, true);
            const srcAttr = isOfflineMode ? '' : ` data-tile-src="${liveUrl}" data-tile-fallback="${fallbackUrl}"`;
            tiles.push(`<img class="tp-map-tile" data-tile-key="${lang}/${z}/${wx}/${ty}" data-tile-lang="${lang}" data-tile-z="${z}" data-tile-x="${wx}" data-tile-y="${ty}"${srcAttr} alt="" hidden style="${style}">`);
        }
    }
    return tiles.join('');
}

export async function hydrateMapTileImages(
    root: ParentNode, isOfflineMode: boolean, isCurrent: () => boolean, lang: LangCode = currentLang()
): Promise<void> {
    const imgs = Array.from(root.querySelectorAll<HTMLImageElement>('.tp-map-tile[data-tile-z]'));
    if (imgs.length === 0) return;

    const cache = await import('../infrastructure/map-tile-cache.service');
    if (!isCurrent()) return;

    const applyOverzoom = async (img: HTMLImageElement, z: number, x: number, y: number): Promise<boolean> => {
        const overzoom = await cache.getOverzoomTile(z, x, y, undefined, lang);
        if (!isCurrent() || !overzoom) return false;
        if (img.src !== overzoom.url) img.src = overzoom.url;
        img.hidden = false;
        img.dataset.tileCached = '1';
        img.dataset.tileOverzoom = '1';
        img.dataset.tileLoadedLang = lang;
        img.dataset.tileParentZ = String(overzoom.parentZ);
        return true;
    };

    await Promise.all(imgs.map(async img => {
        const z = Number(img.dataset.tileZ);
        const x = Number(img.dataset.tileX);
        const y = Number(img.dataset.tileY);
        if (!Number.isFinite(z) || !Number.isFinite(x) || !Number.isFinite(y)) return;

        if (!img.hidden && img.getAttribute('src') && img.dataset.tileLoadedLang === lang && img.complete && img.naturalWidth > 0) return;

        const cachedUrl = await cache.getCachedTileObjectUrl(z, x, y, lang);
        if (!isCurrent()) return;
        if (cachedUrl) {
            if (img.src !== cachedUrl) img.src = cachedUrl;
            img.hidden = false;
            img.dataset.tileCached = '1';
            img.dataset.tileLoadedLang = lang;
            return;
        }

        const liveUrl = img.dataset.tileSrc;
        if (isOfflineMode || !isBrowserOnline() || !liveUrl) {
            if (!(await applyOverzoom(img, z, x, y))) img.hidden = true;
            return;
        }

        img.hidden = false;
        img.dataset.tileLoadedLang = lang;
        img.addEventListener('load', () => { if (isCurrent()) void cache.runtimeCacheTile(z, x, y, lang); }, { once: true });
        img.addEventListener('error', () => {
            if (!isCurrent() || img.dataset.tileOverzoom === '1') { img.hidden = true; return; }
            const fb = img.dataset.tileFallback;
            if (fb && img.dataset.tileFallbackTried !== '1' && img.src !== fb) {
                img.dataset.tileFallbackTried = '1';
                img.src = fb;
                return;
            }
            void applyOverzoom(img, z, x, y).then(isOk => { if (!isOk && isCurrent()) img.hidden = true; });
        }, { once: true });
        img.src = liveUrl;
    }));
}

export async function startAreaPrecache(
    points: LatLngPoint[], state: OfflineMapUiState, abortCtrl: AbortController,
    onProgressRender: () => void, onComplete: () => void, tripId?: string, imageUrls?: string[], lang: LangCode = currentLang()
): Promise<void> {
    if (points.length === 0) { showToast(t('map.offlineNoPointsToast'), 'warn'); return; }
    state.isDownloading = true;
    state.percent = state.completed = state.total = state.savedBytes = 0;
    onProgressRender();

    const cache = await import('../infrastructure/map-tile-cache.service');
    const result = await cache.precacheAreaTiles(points, {
        tripId, lang, signal: abortCtrl.signal,
        onProgress: p => {
            state.percent = p.percent; state.completed = p.completed; state.total = p.total; state.savedBytes = p.savedBytes;
            onProgressRender();
        }
    });
    let imgSavedBytes = 0;
    if (!result.isCancelled && Array.isArray(imageUrls) && imageUrls.length > 0) {
        try {
            const { precachePlaceImageBlobs } = await import('../../../services/place-image-cache.helper');
            const imgRes = await precachePlaceImageBlobs(imageUrls, { signal: abortCtrl.signal });
            imgSavedBytes = imgRes.savedBytes;
        } catch { /* ignore image precache failure */ }
    }

    state.isDownloading = false;
    state.isCacheChecked = true;
    if (result.range) state.cachedRange = result.range;
    const totalSaved = result.savedBytes + imgSavedBytes;
    if (result.isCancelled) showToast(t('map.offlineCancelledToast'), 'info');
    else if (totalSaved > 0) showToast(`${t('map.offlineDoneToast')} (${formatTileCacheBytes(totalSaved)})`, 'success');
    onComplete();
}

export async function clearAreaPrecache(
    points: LatLngPoint[], state: OfflineMapUiState, onComplete: () => void, tripId?: string, lang: LangCode = currentLang()
): Promise<void> {
    const cache = await import('../infrastructure/map-tile-cache.service');
    await cache.deleteCachedArea(points, tripId, undefined, lang);
    state.cachedRange = null;
    state.isCacheChecked = true;
    showToast(t('map.offlineClearedToast'), 'info');
    onComplete();
}
