import { BaseElement, defineElement } from '../../../../core';

export class FilterBarElement extends BaseElement {
    static readonly observedAttributes = ['active-value'];

    protected override onMount(): void {
        this.syncFadeMask();
        const strip = this.getScrollStrip();
        this.listen(strip, 'scroll', () => this.syncFadeMask(), { passive: true });
    }

    attributeChangedCallback(name: string): void {
        if (name === 'active-value' && this.isMounted) {
            this.syncActiveState();
        }
    }

    private getScrollStrip(): HTMLElement | null {
        return this.querySelector<HTMLElement>('.tp-cat-filters, .tp-hours-filters, .tp-tabs, .tp-day-pills') || this;
    }

    public syncFadeMask(): void {
        const strip = this.getScrollStrip();
        if (!strip) return;
        strip.classList.toggle('has-scroll-left', strip.scrollLeft > 4);
        strip.classList.toggle('has-scroll-right', strip.scrollLeft + strip.clientWidth < strip.scrollWidth - 4);
    }

    public syncActiveState(): void {
        const activeVal = this.getAttribute('active-value');
        if (!activeVal) return;
        this.querySelectorAll<HTMLButtonElement>('button[data-tab], button[data-place-cat], button[data-step-subcat], button[data-day-filter], button[data-map-day]')
            .forEach(btn => {
                const val = btn.dataset.tab || btn.dataset.placeCat || btn.dataset.stepSubcat || btn.dataset.dayFilter || btn.dataset.mapDay;
                const isActive = val === activeVal;
                btn.classList.toggle('is-active', isActive);
                if (btn.getAttribute('role') === 'tab') {
                    this.toggleAttr(btn, 'aria-selected', true, isActive ? 'true' : 'false');
                }
            });
    }
}

export function registerFilterBar(): void {
    defineElement('filter-bar', FilterBarElement);
}
