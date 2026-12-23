export abstract class CoreElement extends HTMLElement {
    private _isMounted = false;

    connectedCallback(): void {
        if (this._isMounted) return;
        this._isMounted = true;
        if (this.dataset.ssrHydrate !== '1') {
            this.innerHTML = this.template();
        }
        this.onMount();
    }

    protected abstract template(): string;
    protected onMount(): void {}
}

export function defineElement(tag: string, ctor: CustomElementConstructor): void {
    if (typeof customElements !== 'undefined' && !customElements.get(tag)) {
        customElements.define(tag, ctor);
    }
}
