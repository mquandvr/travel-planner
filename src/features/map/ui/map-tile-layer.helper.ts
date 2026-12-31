import { morphElementFromHtml } from '../../../common';
import { currentLang } from '../../../core';
import type { LangCode } from '../../../core';
import { buildLocalizedTileUrl } from '../domain/map-tile-bounds.helper';

export const TILE_KEEP_BUFFER = 2;

export function isBrowserOnline(): boolean {
    return typeof navigator === 'undefined' ? true : navigator.onLine !== false;
}

export function buildTileLayerMarkup(
    centerWorld: { x: number; y: number },
    zoom: number,
    width: number,
    height: number,
    isOfflineMode: boolean,
    tileSize = 256,
    lang: LangCode = currentLang(),
    keepBuffer = TILE_KEEP_BUFFER
): string {
    const z = Math.round(zoom);
    const maxTile = Math.pow(2, z);
    const halfW = width / 2;
    const halfH = height / 2;
    const pad = Math.max(0, Math.min(4, Math.floor(keepBuffer)));
    const minTx = Math.floor((centerWorld.x - halfW) / tileSize) - pad;
    const maxTx = Math.floor((centerWorld.x + halfW) / tileSize) + pad;
    const minTy = Math.floor((centerWorld.y - halfH) / tileSize) - pad;
    const maxTy = Math.floor((centerWorld.y + halfH) / tileSize) + pad;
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
            tiles.push(`<img class="tp-map-tile" data-tile-key="${lang}/${z}/${wx}/${ty}" data-tile-lang="${lang}" data-tile-z="${z}" data-tile-x="${wx}" data-tile-y="${ty}"${srcAttr} alt="" draggable="false" decoding="async" hidden style="${style}">`);
        }
    }
    return tiles.join('');
}

export async function hydrateMapTileImages(
    root: ParentNode,
    isOfflineMode: boolean,
    isCurrent: () => boolean,
    lang: LangCode = currentLang()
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

        const syncUrl = cache.getCachedTileObjectUrlSync(z, x, y, lang);
        if (syncUrl) {
            if (img.src !== syncUrl) img.src = syncUrl;
            img.hidden = false;
            img.dataset.tileCached = '1';
            img.dataset.tileLoadedLang = lang;
            return;
        }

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

export function updateOfflineToolbarInPlace(
    root: ParentNode,
    toolbarHtml: string,
    onCancel?: () => void
): boolean {
    const bar = root.querySelector<HTMLElement>('.tp-map-offline-bar');
    if (!bar || !toolbarHtml) return false;
    const tpl = typeof document !== 'undefined' ? document.createElement('template') : null;
    if (!tpl) return false;
    tpl.innerHTML = toolbarHtml.trim();
    const nextBar = tpl.content.firstElementChild as HTMLElement | null;
    if (!nextBar || !nextBar.classList.contains('tp-map-offline-bar')) return false;
    morphElementFromHtml(bar, nextBar.innerHTML);
    if (onCancel) {
        const cancelBtn = bar.querySelector<HTMLButtonElement>('[data-canonical-id="btn-map-offline-cancel"], #btn-map-offline-cancel');
        if (cancelBtn && cancelBtn.dataset.cancelBound !== '1') {
            cancelBtn.dataset.cancelBound = '1';
            cancelBtn.addEventListener('click', e => {
                e.stopPropagation();
                onCancel();
            });
        }
    }
    return true;
}
