import { BaseElement, defineElement } from '../../core';

export type TripItemCardKind = 'flight' | 'train' | 'hotel' | 'food' | 'play' | 'place';

export class TripItemCardElement extends BaseElement {
    static readonly observedAttributes = ['kind', 'selected', 'focused', 'expanded'];

    protected override onMount(): void {
        this.syncCardState();
    }

    attributeChangedCallback(): void {
        if (this.isMounted) this.syncCardState();
    }

    public syncCardState(): void {
        const isSelected = this.getAttribute('selected') === 'true';
        const isFocused = this.getAttribute('focused') === 'true';
        const isExpanded = this.getAttribute('expanded') === 'true';
        const surfaceEl = this.querySelector<HTMLElement>('.tp-hotel-card, .tp-place-row-content, .tp-gf-row-main')
            || this.closest<HTMLElement>('.tp-place-row, .tp-gf-row');
        if (surfaceEl && surfaceEl !== this) {
            if (surfaceEl.classList.contains('tp-hotel-card') || surfaceEl.classList.contains('tp-place-row') || surfaceEl.classList.contains('tp-gf-row')) {
                surfaceEl.classList.toggle('is-selected', isSelected);
                surfaceEl.classList.toggle('is-focused', isFocused);
                surfaceEl.classList.toggle('is-expanded', isExpanded);
            }
        }
        const pickBtn = this.querySelector<HTMLButtonElement>('[data-place-pick]');
        if (pickBtn) {
            pickBtn.classList.toggle('btn-accent', isSelected);
            pickBtn.classList.toggle('is-picked', isSelected);
            pickBtn.classList.toggle('is-selected', isSelected);
            this.toggleAttr(pickBtn, 'aria-pressed', true, isSelected ? 'true' : 'false');
        }
    }
}

export function registerTripItemCard(): void {
    defineElement('trip-item-card', TripItemCardElement);
}
