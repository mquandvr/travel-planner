import { BaseElement, defineElement } from '../../../../core';

export class PlaceCardElement extends BaseElement {
    static readonly observedAttributes = ['selected', 'focused'];

    protected override onMount(): void {
        this.syncCardState();
    }

    attributeChangedCallback(): void {
        if (this.isMounted) this.syncCardState();
    }

    public syncCardState(): void {
        const isSelected = this.getAttribute('selected') === 'true';
        const isFocused = this.getAttribute('focused') === 'true';
        const rowEl = this.querySelector<HTMLElement>('.tp-place-row') || this;
        rowEl.classList.toggle('is-selected', isSelected);
        rowEl.classList.toggle('is-focused', isFocused);
        const pickBtn = this.querySelector<HTMLButtonElement>('[data-place-pick]');
        if (pickBtn) {
            pickBtn.classList.toggle('is-picked', isSelected);
            this.toggleAttr(pickBtn, 'aria-pressed', true, isSelected ? 'true' : 'false');
        }
    }
}

export function registerPlaceCard(): void {
    defineElement('place-card', PlaceCardElement);
}
