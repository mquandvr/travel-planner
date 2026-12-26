import { escapeHtml, t } from '../core';

const bannerSheet = new CSSStyleSheet();
bannerSheet.replaceSync(`
:host {
    display: block;
}
.banner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 0.5rem 0.75rem;
    margin-bottom: 0.875rem;
    padding: 0.55rem 0.875rem;
    border-radius: var(--radius-sm, 0.5rem);
    border: 1px solid var(--accent-warm, #b4532a);
    background: var(--accent-warm-soft, #f8ebe4);
    color: var(--surface-900, #181816);
    font-size: 0.84rem;
    font-weight: 600;
}
.banner[hidden] {
    display: none;
}
.banner.is-update {
    border-color: var(--brand-600, #0f5f58);
    background: var(--brand-soft, #e6f3f1);
}
.btn-upd {
    min-height: 2rem;
    padding: 0.25rem 0.75rem;
    border-radius: var(--radius-sm, 0.5rem);
    border: 1px solid var(--brand-600, #0f5f58);
    background: var(--brand-600, #0f5f58);
    color: var(--on-brand, #ffffff);
    font-family: inherit;
    font-size: 0.78rem;
    font-weight: 700;
    cursor: pointer;
}
.btn-upd:focus-visible {
    outline: 2px solid transparent;
    outline-offset: 2px;
    box-shadow: var(--focus-ring);
}
`);

export class AppOfflineBanner extends HTMLElement {
    private _internals: ElementInternals | null = null;
    private _isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
    private _waitingWorker: ServiceWorker | null = null;

    constructor() {
        super();
        const shadow = this.attachShadow({ mode: 'open' });
        shadow.adoptedStyleSheets = [bannerSheet];
        if (typeof this.attachInternals === 'function') {
            this._internals = this.attachInternals();
            this._internals.role = 'status';
            this._internals.ariaLive = 'polite';
        }
    }

    public setOffline(isOffline: boolean): void {
        this._isOffline = isOffline;
        this.render();
    }

    public setWaitingWorker(worker: ServiceWorker | null): void {
        this._waitingWorker = worker;
        this.render();
    }

    public refreshLanguage(): void {
        this.render();
    }

    public connectedCallback(): void {
        this.render();
    }

    private render(): void {
        if (!this.shadowRoot) return;
        const shouldShowUpdate = Boolean(this._waitingWorker);
        const shouldShowOffline = this._isOffline;
        if (!shouldShowUpdate && !shouldShowOffline) {
            this.shadowRoot.innerHTML = '<div class="banner" hidden></div>';
            return;
        }
        const cls = shouldShowUpdate ? 'banner is-update' : 'banner';
        const msg = shouldShowUpdate ? t('ux.swUpdateBanner') : t('ux.offlineBanner');
        this.shadowRoot.innerHTML = `
            <div class="${cls}">
                <span>${escapeHtml(msg)}</span>
                ${shouldShowUpdate ? `<button type="button" class="btn-upd" id="btn-sw-upd">${escapeHtml(t('ux.swUpdateBtn'))}</button>` : ''}
            </div>
        `;
        this.shadowRoot.getElementById('btn-sw-upd')?.addEventListener('click', () => {
            if (this._waitingWorker) {
                // oxlint-disable-next-line unicorn/require-post-message-target-origin -- ServiceWorker.postMessage does not accept targetOrigin
                this._waitingWorker.postMessage({ type: 'SKIP_WAITING' });
            }
            this.dispatchEvent(new CustomEvent('app:sw-update', { bubbles: true, composed: true }));
        });
    }
}

export function registerOfflineBanner(): void {
    if (!customElements.get('app-offline-banner')) {
        customElements.define('app-offline-banner', AppOfflineBanner);
    }
}
