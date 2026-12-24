import { morphElementFromHtml } from '../../../../common';
import { BaseElement, defineElement } from '../../../../core';

const BOOK_ICON_SVG = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>';

export class SelectionSummaryStripElement extends BaseElement {
    static readonly observedAttributes = [
        'aria-label',
        'flight-text', 'flight-ready',
        'hotel-text', 'hotel-ready',
        'food-text', 'food-ready',
        'play-text', 'play-ready',
        'nb-label', 'nb-aria'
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
            <button type="button" class="btn btn-sm tp-nb-trigger-btn" data-open-notebook="all">
                ${BOOK_ICON_SVG}
                <span data-bind="nb-label"></span>
            </button>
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

        const nbBtn = this.querySelector<HTMLButtonElement>('[data-open-notebook="all"]');
        const nbLabel = this.getAttribute('nb-label') || '';
        const nbAria = this.getAttribute('nb-aria') || nbLabel;
        if (nbBtn && nbAria) {
            this.toggleAttr(nbBtn, 'aria-label', true, nbAria);
            this.toggleAttr(nbBtn, 'title', true, nbAria);
        }
        const nbLabelEl = this.querySelector<HTMLElement>('[data-bind="nb-label"]');
        if (nbLabelEl && nbLabel) this.patchText(nbLabelEl, nbLabel);
    }
}

export function registerSelectionSummaryStrip(): void {
    defineElement('selection-summary-strip', SelectionSummaryStripElement);
}
