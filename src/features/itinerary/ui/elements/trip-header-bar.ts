import { morphElementFromHtml } from '../../../../common';
import { BaseElement, defineElement } from '../../../../core';
import type { LiveClockElement } from './live-clock';

const BOOK_ICON_SVG = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>';

export class TripHeaderBarElement extends BaseElement {
    static readonly observedAttributes = [
        'origin', 'destination', 'dates', 'days', 'days-label',
        'guests', 'guests-label', 'price-mode', 'editing',
        'back-label', 'group-label', 'per-person-label', 'price-mode-aria',
        'nb-scope', 'nb-label', 'nb-aria'
    ];

    protected override onMount(): void {
        this.ensureStructure();
        this.syncDisplay();
    }

    attributeChangedCallback(): void {
        if (this.isMounted) this.syncDisplay();
    }

    private ensureStructure(): void {
        if (this.querySelector('.tp-trip-sticky-bar')) return;
        morphElementFromHtml(this, `
        <div class="tp-trip-sticky-bar">
            <div class="tp-trip-summary-row">
                <div class="tp-trip-summary-lead">
                    <button type="button" class="tp-back-icon-btn" id="btn-back-home">
                        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5"/><path d="M12 19l-7-7 7-7"/></svg>
                    </button>
                    <div class="tp-trip-summary-text">
                        <h2 id="tp-res-headline"></h2>
                        <p class="tp-trip-summary-meta tp-mono">
                            <span data-bind="trip-dates"></span>
                            <span aria-hidden="true">·</span>
                            <span data-bind="trip-days"></span>
                            <span aria-hidden="true">·</span>
                            <span data-bind="trip-guests"></span>
                        </p>
                    </div>
                </div>
                <div class="tp-trip-summary-right">
                    <button type="button" class="btn btn-sm tp-nb-trigger-btn tp-header-nb-btn" id="btn-header-notebook" data-open-notebook="all">
                        ${BOOK_ICON_SVG}
                        <span data-bind="nb-label"></span>
                    </button>
                    <div class="tp-price-mode-toggle is-display-bar" role="group" data-bind="price-mode-group">
                        <button type="button" class="tp-price-mode-btn" data-price-mode="group"></button>
                        <button type="button" class="tp-price-mode-btn" data-price-mode="perPerson"></button>
                    </div>
                    <live-clock class="tp-trip-local-clock tp-mono" variant="header"></live-clock>
                </div>
            </div>
        </div>`);
    }

    public syncDisplay(): void {
        this.ensureStructure();
        const origin = this.getAttribute('origin') || '';
        const destination = this.getAttribute('destination') || '';
        const dates = this.getAttribute('dates') || '';
        const days = this.getAttribute('days') || '';
        const daysLabel = this.getAttribute('days-label') || '';
        const guests = this.getAttribute('guests') || '';
        const guestsLabel = this.getAttribute('guests-label') || '';
        const priceMode = this.getAttribute('price-mode') || 'group';
        const isEditing = this.getAttribute('editing') === 'true';
        const backLabel = this.getAttribute('back-label') || '';
        const groupLabel = this.getAttribute('group-label') || '';
        const perPersonLabel = this.getAttribute('per-person-label') || '';
        const priceModeAria = this.getAttribute('price-mode-aria') || '';
        const nbScope = this.getAttribute('nb-scope') || 'all';
        const nbLabel = this.getAttribute('nb-label') || '';
        const nbAria = this.getAttribute('nb-aria') || nbLabel;

        const barEl = this.querySelector<HTMLElement>('.tp-trip-sticky-bar');
        barEl?.classList.toggle('is-editing', isEditing);

        const nbBtn = this.querySelector<HTMLButtonElement>('.tp-header-nb-btn');
        if (nbBtn) {
            this.toggleAttr(nbBtn, 'data-open-notebook', true, nbScope);
            if (nbAria) {
                this.toggleAttr(nbBtn, 'aria-label', true, nbAria);
                this.toggleAttr(nbBtn, 'title', true, nbAria);
            }
            const nbLabelEl = nbBtn.querySelector<HTMLElement>('[data-bind="nb-label"]');
            if (nbLabelEl && nbLabel) this.patchText(nbLabelEl, nbLabel);
        }

        const backBtn = this.querySelector<HTMLButtonElement>('.tp-back-icon-btn');
        if (backBtn && backLabel) {
            this.toggleAttr(backBtn, 'aria-label', true, backLabel);
            this.toggleAttr(backBtn, 'title', true, backLabel);
        }

        const headlineEl = this.querySelector<HTMLElement>('.tp-trip-summary-text > h2');
        if (headlineEl && (origin || destination)) {
            this.patchText(headlineEl, `${origin} → ${destination}`);
        }
        const datesEl = this.querySelector<HTMLElement>('[data-bind="trip-dates"]');
        if (datesEl) this.patchText(datesEl, dates);
        const daysEl = this.querySelector<HTMLElement>('[data-bind="trip-days"]');
        if (daysEl) this.patchText(daysEl, `${days} ${daysLabel}`.trim());
        const guestsEl = this.querySelector<HTMLElement>('[data-bind="trip-guests"]');
        if (guestsEl) this.patchText(guestsEl, `${guests} ${guestsLabel}`.trim());

        const groupWrap = this.querySelector<HTMLElement>('[data-bind="price-mode-group"]');
        if (groupWrap && priceModeAria) {
            this.toggleAttr(groupWrap, 'aria-label', true, priceModeAria);
        }
        const groupBtn = this.querySelector<HTMLButtonElement>('[data-price-mode="group"]');
        if (groupBtn) {
            groupBtn.classList.toggle('is-active', priceMode === 'group');
            this.toggleAttr(groupBtn, 'aria-pressed', true, priceMode === 'group' ? 'true' : 'false');
            if (groupLabel) this.patchText(groupBtn, groupLabel);
        }
        const perPersonBtn = this.querySelector<HTMLButtonElement>('[data-price-mode="perPerson"]');
        if (perPersonBtn) {
            perPersonBtn.classList.toggle('is-active', priceMode === 'perPerson');
            this.toggleAttr(perPersonBtn, 'aria-pressed', true, priceMode === 'perPerson' ? 'true' : 'false');
            if (perPersonLabel) this.patchText(perPersonBtn, perPersonLabel);
        }

        const clockEl = this.querySelector<LiveClockElement>('live-clock.tp-trip-local-clock');
        if (clockEl && destination) {
            if (clockEl.getAttribute('destination') !== destination) {
                clockEl.setAttribute('destination', destination);
            }
            clockEl.setAttribute('data-local-clock-dest', destination);
            if (typeof clockEl.syncClock === 'function') clockEl.syncClock();
        }
    }
}

export function registerTripHeaderBar(): void {
    defineElement('trip-header-bar', TripHeaderBarElement);
}
