export abstract class CoreElement extends HTMLElement {
    private _mounted = false;

    connectedCallback(): void {
        if (this._mounted) return;
        this._mounted = true;
        this.innerHTML = this.template();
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
