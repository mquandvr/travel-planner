import { BaseElement, defineElement } from '../../core';
import { openModalDialogWithScrollLock, releaseModalScrollLock } from './modal-scroll-lock.helper';
import { type TripMediaGalleryElement } from './trip-media-gallery';

export {
    renderPlaceDetailDrawerMarkup,
    type DrawerNearbyItem,
    type DrawerPrimaryCta,
    type DrawerReviewItem,
    type PlaceDetailDrawerLabels,
    type PlaceDetailDrawerModel
} from './trip-place-detail-drawer.renderer';

export class TripPlaceDetailDrawerElement extends BaseElement {
    private _releaseScrollLock: (() => void) | null = null;

    protected override onMount(): void {
        const dialogEl = this.getDialog();
        if (dialogEl) {
            this._releaseScrollLock = openModalDialogWithScrollLock(dialogEl, {
                scrollContainerSelector: '.tp-drawer-scroll-body'
            });
            this.listen(dialogEl, 'cancel', ev => {
                ev.preventDefault();
                this.closeDrawer();
            });
            this.listen(dialogEl, 'click', ev => {
                if (ev.target === dialogEl) this.closeDrawer();
            });
        }

        if (typeof this.querySelectorAll === 'function') {
            this.querySelectorAll<HTMLImageElement>('.tp-drawer-bento-tile img').forEach(img => {
                this.listen(img, 'error', () => {
                    const tile = img.closest<HTMLElement>('.tp-drawer-bento-tile');
                    const bento = img.closest('.tp-drawer-bento');
                    const grid = img.closest('.tp-drawer-bento-grid');
                    const failedIdx = Number(tile?.dataset?.drawerBentoIdx ?? -1);
                    tile?.remove();
                    this.syncBentoLayout(bento, grid);
                    if (failedIdx >= 0) {
                        this.querySelector<TripMediaGalleryElement>('trip-media-gallery')?.markSlideFailed?.(failedIdx);
                    }
                });
            });
        }

        this.listen(this, 'tp:gallery-index', ev => {
            const activeIdx = Number((ev as CustomEvent<number>).detail ?? 0);
            this.syncActiveBentoTile(activeIdx);
        });

        this.listen(this, 'tp:gallery-slide-failed', ev => {
            const detail = (ev as CustomEvent<{ failedIdx?: number; activeIdx?: number; validCount?: number }>).detail;
            const bento = this.querySelector('.tp-drawer-bento');
            const grid = this.querySelector('.tp-drawer-bento-grid');
            if (!bento || !grid) return;
            const failedIdx = Number(detail?.failedIdx ?? -1);
            const activeIdx = Number(detail?.activeIdx ?? -1);
            if (failedIdx > 0) grid.querySelector(`[data-drawer-bento-idx="${failedIdx}"]`)?.remove();
            if (failedIdx === 0 && activeIdx > 0) grid.querySelector(`[data-drawer-bento-idx="${activeIdx}"]`)?.remove();
            this.syncBentoLayout(bento, grid, detail?.validCount);
        });

        this.listen(this, 'click', ev => {
            const target = ev.target as HTMLElement | null;
            if (!target) return;

            if (target.closest('#btn-detail-drawer-close')) {
                ev.stopPropagation();
                this.closeDrawer();
                return;
            }

            const bentoTile = target.closest<HTMLButtonElement>('[data-drawer-bento-idx]');
            if (bentoTile) {
                ev.stopPropagation();
                const idx = Number(bentoTile.dataset.drawerBentoIdx || 0);
                const gallery = this.querySelector<TripMediaGalleryElement>('trip-media-gallery');
                gallery?.selectSlide?.(idx);
                this.syncActiveBentoTile(idx);
                return;
            }

            const mapBtn = target.closest<HTMLButtonElement>('[data-drawer-view-map]');
            if (mapBtn) {
                ev.stopPropagation();
                const locateId = mapBtn.dataset.drawerViewMap || '';
                const surface = mapBtn.dataset.drawerSurface || this.dataset.drawerSurface || '';
                this.closeDrawer(false);
                this.dispatchEvent(new CustomEvent('tp:drawer-view-map', {
                    bubbles: true,
                    detail: { locateId, surface }
                }));
            }
        });
    }

    protected override onUnmount(): void {
        const dialogEl = this.getDialog();
        if (this._releaseScrollLock) {
            this._releaseScrollLock();
            this._releaseScrollLock = null;
        } else if (dialogEl) {
            releaseModalScrollLock(dialogEl);
        }
    }

    public getDialog(): HTMLDialogElement | null {
        return this.querySelector<HTMLDialogElement>('dialog.tp-detail-drawer-dialog');
    }

    private syncBentoLayout(bento: Element | null, grid: Element | null, validCount?: number): void {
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

    private syncActiveBentoTile(activeIdx: number): void {
        if (typeof this.querySelectorAll !== 'function') return;
        this.querySelectorAll<HTMLButtonElement>('[data-drawer-bento-idx]').forEach(tile => {
            const isActive = Number(tile.dataset.drawerBentoIdx || -1) === activeIdx;
            tile.classList.toggle('is-active', isActive);
            tile.setAttribute('aria-pressed', isActive ? 'true' : 'false');
        });
    }

    public closeDrawer(shouldEmitClose = true): void {
        const dialogEl = this.getDialog();
        if (dialogEl?.open) dialogEl.close();
        if (this._releaseScrollLock) {
            this._releaseScrollLock();
            this._releaseScrollLock = null;
        }
        if (shouldEmitClose) {
            this.dispatchEvent(new CustomEvent('tp:drawer-close', { bubbles: true }));
        }
    }
}

export function registerTripPlaceDetailDrawer(): void {
    defineElement('trip-place-detail-drawer', TripPlaceDetailDrawerElement);
}
