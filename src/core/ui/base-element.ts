export type ElementCleanupFn = () => void;

const BaseHtmlElement: typeof HTMLElement = typeof HTMLElement !== 'undefined'
    ? HTMLElement
    : (function ssrBaseElement() {} as unknown as typeof HTMLElement);

export abstract class BaseElement extends BaseHtmlElement {
    protected isMounted = false;
    private readonly _cleanups: ElementCleanupFn[] = [];
    private _abortController: AbortController | null = null;
    private readonly _timerIds: number[] = [];
    private readonly _intervalIds: number[] = [];

    connectedCallback(): void {
        if (!this.isMounted) {
            this.isMounted = true;
            if (!this._abortController) {
                this._abortController = new AbortController();
            }
            const tpl = this.template();
            if (tpl && this.dataset.ssrHydrate !== '1' && !this.firstChild) {
                this.innerHTML = tpl;
            }
            this.onMount();
        } else {
            if (!this._abortController) {
                this._abortController = new AbortController();
            }
            this.onReconnect();
        }
    }

    disconnectedCallback(): void {
        this._abortController?.abort();
        this._abortController = null;
        while (this._timerIds.length > 0) {
            const id = this._timerIds.pop();
            if (id !== undefined) window.clearTimeout(id);
        }
        while (this._intervalIds.length > 0) {
            const id = this._intervalIds.pop();
            if (id !== undefined) window.clearInterval(id);
        }
        while (this._cleanups.length > 0) {
            const fn = this._cleanups.pop();
            fn?.();
        }
        this.onUnmount();
    }

    protected get signal(): AbortSignal {
        if (!this._abortController) {
            this._abortController = new AbortController();
        }
        return this._abortController.signal;
    }

    protected registerCleanup(fn: ElementCleanupFn): void {
        this._cleanups.push(fn);
    }

    protected setIntervalSafe(handler: () => void, ms: number): number {
        const id = window.setInterval(handler, ms);
        this._intervalIds.push(id);
        return id;
    }

    protected setTimeoutSafe(handler: () => void, ms: number): number {
        const id = window.setTimeout(handler, ms);
        this._timerIds.push(id);
        return id;
    }

    protected listen<K extends keyof HTMLElementEventMap>(
        target: EventTarget | null | undefined,
        type: K | string,
        handler: EventListenerOrEventListenerObject,
        options?: AddEventListenerOptions
    ): void {
        target?.addEventListener(type, handler, { ...options, signal: this.signal });
    }

    protected subscribeSlice(
        source: EventTarget,
        eventName: string,
        handler: (detail: unknown) => void
    ): void {
        const listener = (ev: Event) => handler((ev as CustomEvent).detail);
        source.addEventListener(eventName, listener, { signal: this.signal });
    }

    protected patchText(target: string | Element | null | undefined, value: string): void {
        const el = typeof target === 'string' ? this.querySelector(target) : target;
        if (el && el.textContent !== value) {
            el.textContent = value;
        }
    }

    protected toggleAttr(
        target: string | Element | null | undefined,
        attr: string,
        isActive: boolean,
        value = ''
    ): void {
        const el = typeof target === 'string' ? this.querySelector(target) : target;
        if (!el) return;
        if (isActive) {
            if (el.getAttribute(attr) !== value) el.setAttribute(attr, value);
        } else if (el.hasAttribute(attr)) {
            el.removeAttribute(attr);
        }
    }

    protected reconcileKeyedList<T>(
        container: Element | null | undefined,
        items: readonly T[],
        getKey: (item: T) => string,
        renderItem: (item: T) => string,
        updateItem?: (el: Element, item: T) => void
    ): void {
        if (!container) return;
        const existingMap = new Map<string, Element>();
        for (const child of Array.from(container.children)) {
            const key = child.getAttribute('data-item-id');
            if (key) existingMap.set(key, child);
        }

        let cursor: Element | null = container.firstElementChild;
        for (const item of items) {
            const key = getKey(item);
            let node = existingMap.get(key);
            if (node) {
                existingMap.delete(key);
                updateItem?.(node, item);
            } else {
                const tpl = document.createElement('template');
                tpl.innerHTML = renderItem(item).trim();
                const created = tpl.content.firstElementChild;
                if (!created) continue;
                created.setAttribute('data-item-id', key);
                node = created;
            }
            if (node !== cursor) {
                container.insertBefore(node, cursor);
            } else {
                cursor = cursor.nextElementSibling;
            }
        }

        for (const stale of existingMap.values()) {
            stale.remove();
        }
    }

    protected template(): string { return ''; }
    protected onMount(): void {}
    protected onReconnect(): void {}
    protected onUnmount(): void {}
}
