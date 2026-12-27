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
