import { morphElementFromHtml } from '../../../../common';
import { BaseElement, defineElement } from '../../../../core';

export class SelectionSummaryStripElement extends BaseElement {
    static readonly observedAttributes = [
        'aria-label',
        'flight-text', 'flight-ready',
        'hotel-text', 'hotel-ready',
        'food-text', 'food-ready',
        'play-text', 'play-ready'
    ];

    protected override onMount(): void {
        this.ensureStructure();
        this.syncDisplay();
    }

    attributeChangedCallback(): void {
        if (this.isMounted) this.syncDisplay();
    }

    private ensureStructure(): void {
        if (this.querySelector('.tp-step5-summary')) return;
        morphElementFromHtml(this, `
        <div class="tp-step5-summary">
            <div class="tp-step5-chips">
                <button type="button" class="tp-step5-chip" data-next-tab="flights" data-bind="chip-flight"></button>
                <button type="button" class="tp-step5-chip" data-next-tab="hotels" data-bind="chip-hotel"></button>
                <button type="button" class="tp-step5-chip tp-tabular" data-next-tab="food" data-bind="chip-food"></button>
                <button type="button" class="tp-step5-chip tp-tabular" data-next-tab="play" data-bind="chip-play"></button>
            </div>
        </div>`);
    }

    public syncDisplay(): void {
        this.ensureStructure();
        const ariaLabel = this.getAttribute('aria-label') || '';
        const summaryEl = this.querySelector<HTMLElement>('.tp-step5-summary');
        if (summaryEl && ariaLabel) {
            this.toggleAttr(summaryEl, 'aria-label', true, ariaLabel);
        }

        const syncChip = (key: 'flight' | 'hotel' | 'food' | 'play') => {
            const btn = this.querySelector<HTMLButtonElement>(`[data-bind="chip-${key}"]`);
            if (!btn) return;
            const text = this.getAttribute(`${key}-text`) || '';
            const isReady = this.getAttribute(`${key}-ready`) === 'true';
            this.patchText(btn, text);
            btn.classList.toggle('is-ready', isReady);
        };
        syncChip('flight');
        syncChip('hotel');
        syncChip('food');
        syncChip('play');
    }
}

export function registerSelectionSummaryStrip(): void {
    defineElement('selection-summary-strip', SelectionSummaryStripElement);
}
