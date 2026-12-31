import { morphElementFromHtml } from '../../../../common';
import { BaseElement, defineElement } from '../../../../core';
import type { LiveClockElement } from './live-clock';

export class TripHeaderBarElement extends BaseElement {
    static readonly observedAttributes = [
        'origin', 'destination', 'route-label', 'dates', 'days', 'days-label',
        'guests', 'guests-label', 'price-mode', 'editing',
        'back-label', 'group-label', 'per-person-label', 'price-mode-aria'
    ];

    private _lastWeatherHtml = '';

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
                        <div class="tp-trip-summary-head-line">
                            <h2 id="tp-res-headline"></h2>
                        </div>
                        <p class="tp-trip-summary-meta tp-mono">
                            <span data-bind="trip-dates"></span>
                            <span aria-hidden="true">·</span>
                            <span data-bind="trip-days"></span>
                            <span aria-hidden="true">·</span>
                            <span data-bind="trip-guests"></span>
                            <span class="tp-meta-clock-sep" aria-hidden="true">·</span>
                            <live-clock class="tp-trip-local-clock tp-mono" variant="header"></live-clock>
                            <span class="tp-meta-wx-sep" data-bind="header-wx-sep" aria-hidden="true" hidden>·</span>
                            <span class="tp-header-wx-slot" data-bind="header-wx" hidden></span>
                        </p>
                    </div>
                </div>
                <div class="tp-trip-summary-right">
                    <div class="tp-price-mode-toggle is-display-bar" role="group" data-bind="price-mode-group">
                        <button type="button" class="tp-price-mode-btn" data-price-mode="group"></button>
                        <button type="button" class="tp-price-mode-btn" data-price-mode="perPerson"></button>
                    </div>
                </div>
            </div>
        </div>`);
    }

    public syncWeatherHtml(html: string): void {
        this.ensureStructure();
        const slotEl = this.querySelector<HTMLElement>('[data-bind="header-wx"]');
        const sepEl = this.querySelector<HTMLElement>('[data-bind="header-wx-sep"]');
        if (!slotEl) return;
        const hasContent = Boolean(html.trim());
        slotEl.hidden = !hasContent;
        if (sepEl) sepEl.hidden = !hasContent;
        if (!hasContent) return;
        if (this._lastWeatherHtml !== html) {
            this._lastWeatherHtml = html;
            morphElementFromHtml(slotEl, html);
            const hiddenPage = this.closest<HTMLElement>('page-itinerary[hidden], page-planner[hidden]');
            if (hiddenPage) {
                const suffix = hiddenPage.tagName.toLowerCase() === 'page-itinerary' ? 'timeline' : 'planner';
                slotEl.querySelectorAll<HTMLElement>('[id]').forEach(el => {
                    if (!el.id || el.id.endsWith(`--bg-${suffix}`)) return;
                    el.dataset.pageCanonId = el.id;
                    el.id = `${el.id}--bg-${suffix}`;
                });
            }
        }
    }

    public syncDisplay(): void {
        this.ensureStructure();
        const origin = this.getAttribute('origin') || '';
        const destination = this.getAttribute('destination') || '';
        const routeLabel = this.getAttribute('route-label') || '';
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

        const barEl = this.querySelector<HTMLElement>('.tp-trip-sticky-bar');
        barEl?.classList.toggle('is-editing', isEditing);

        const backBtn = this.querySelector<HTMLButtonElement>('.tp-back-icon-btn');
        if (backBtn && backLabel) {
            this.toggleAttr(backBtn, 'aria-label', true, backLabel);
            this.toggleAttr(backBtn, 'title', true, backLabel);
        }

        const headlineEl = this.querySelector<HTMLElement>('.tp-trip-summary-text h2');
        if (headlineEl && (routeLabel || origin || destination)) {
            this.patchText(headlineEl, routeLabel || `${origin} → ${destination}`);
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
