import { BaseElement, defineElement } from '../../core';

export class TripFilterBarElement extends BaseElement {
    static readonly observedAttributes = ['active-value'];

    protected override onMount(): void {
        const strip = this.getScrollStrip();
        this.listen(strip, 'scroll', () => this.syncFadeMask(), { passive: true });
        this.listen(window, 'resize', () => this.syncFadeMask(), { passive: true });
        requestAnimationFrame(() => this.syncFadeMask());
    }

    attributeChangedCallback(name: string): void {
        if (name === 'active-value' && this.isMounted) {
            this.syncActiveState();
        }
    }

    private getScrollStrip(): HTMLElement {
        return this.querySelector<HTMLElement>('.tp-cat-filters, .tp-hours-filters, .tp-day-pills') || this;
    }

    public syncFadeMask(): void {
        const strip = this.getScrollStrip();
        if (!strip) return;
        strip.classList.toggle('has-scroll-left', strip.scrollLeft > 4);
        strip.classList.toggle('has-scroll-right', strip.scrollLeft + strip.clientWidth < strip.scrollWidth - 4);
    }

    public patchChipCount(key: string, count: number): void {
        const chip = this.querySelector<HTMLElement>(`[data-chip-key="${key}"] .tp-cat-count`);
        if (chip) this.patchText(chip, String(count));
    }

    public syncActiveState(): void {
        const activeVal = this.getAttribute('active-value');
        if (!activeVal) return;
        let activeBtn: HTMLButtonElement | null = null;
        this.querySelectorAll<HTMLButtonElement>('button[data-place-cat], button[data-step-subcat], button[data-flight-stops], button[data-train-type], button[data-day-filter], button[data-map-day]')
            .forEach(btn => {
                const val = btn.dataset.placeCat || btn.dataset.stepSubcat || btn.dataset.flightStops || btn.dataset.trainType || btn.dataset.dayFilter || btn.dataset.mapDay;
                const isActive = val === activeVal;
                btn.classList.toggle('is-active', isActive);
                if (btn.hasAttribute('aria-pressed')) {
                    this.toggleAttr(btn, 'aria-pressed', true, isActive ? 'true' : 'false');
                }
                if (isActive) activeBtn = btn;
            });
        if (activeBtn) {
            const strip = this.getScrollStrip();
            if (strip.scrollWidth > strip.clientWidth + 4) {
                (activeBtn as HTMLButtonElement).scrollIntoView({ inline: 'nearest', block: 'nearest' });
            }
        }
    }
}

export function registerTripFilterBar(): void {
    defineElement('trip-filter-bar', TripFilterBarElement);
}
