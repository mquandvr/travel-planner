import { BaseElement } from './base-element';
import { defineElement } from './custom-element';

export class AppShellElement extends BaseElement {
    static readonly observedAttributes = ['data-active-route'];

    attributeChangedCallback(name: string, _oldVal: string | null, newVal: string | null): void {
        if (name !== 'data-active-route') return;
        const route = newVal || 'home';
        this.toggleAttr(this, 'data-route-ready', true, route);
    }

    protected override onMount(): void {
        this.dataset.shellMounted = '1';
    }
}

export function registerAppShell(): void {
    defineElement('app-shell', AppShellElement);
}
