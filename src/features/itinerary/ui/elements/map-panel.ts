import { BaseElement, defineElement } from '../../../../core';

export class MapPanelElement extends BaseElement {
    static readonly observedAttributes = ['visible'];

    protected override onMount(): void {
        this.dataset.mapPanelMounted = '1';
    }

    attributeChangedCallback(name: string, _oldVal: string | null, newVal: string | null): void {
        if (name !== 'visible') return;
        const isVisible = newVal !== 'false';
        this.classList.toggle('is-map-hidden', !isVisible);
        if (isVisible) {
            requestAnimationFrame(() => this.invalidateChildMaps());
        }
    }

    public invalidateChildMaps(): void {
        this.querySelectorAll<HTMLElement & { invalidateSize?: () => void }>('tp-trip-map, tp-hotel-map')
            .forEach(mapEl => mapEl.invalidateSize?.());
    }
}

export function registerMapPanel(): void {
    defineElement('map-panel', MapPanelElement);
}
