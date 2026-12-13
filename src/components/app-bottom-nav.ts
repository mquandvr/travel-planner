import { escapeHtml, t } from '../core';
import { hapticTap } from '../services/ux.service';

const navSheet = new CSSStyleSheet();
navSheet.replaceSync(`
:host {
    display: none;
}
@media (max-width: 920px) {
    :host {
        display: block;
        position: fixed;
        left: 0;
        right: 0;
        bottom: 0;
        z-index: 1200;
    }
}
.bar {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0.45rem;
    padding: 0.45rem 0.75rem calc(0.55rem + env(safe-area-inset-bottom, 0px));
    border-top: 1px solid var(--surface-200, #e5e1d8);
    background: var(--glass-bg, rgba(252, 251, 248, 0.92));
    backdrop-filter: blur(16px);
    -webkit-backdrop-filter: blur(16px);
    box-shadow: 0 -4px 18px rgba(0, 0, 0, 0.08);
}
.nav-btn {
    min-height: 2.85rem;
    padding: 0.25rem 0.5rem;
    border: none;
    border-radius: var(--radius-md, 0.75rem);
    background: transparent;
    color: var(--surface-700, #45433e);
    font-family: var(--font-sans, system-ui, sans-serif);
    font-size: 0.82rem;
    font-weight: 700;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.35rem;
    cursor: pointer;
    transition: background-color 120ms ease, color 120ms ease;
}
.nav-btn.is-active {
    background: var(--brand-soft, #e6f3f1);
    color: var(--brand-700, #0a4640);
}
.nav-btn:focus-visible {
    outline: 2px solid transparent;
    outline-offset: 2px;
    box-shadow: var(--focus-ring);
}
.badge {
    font-size: 0.7rem;
    padding: 0.08rem 0.42rem;
    border-radius: 9999px;
    background: var(--brand-600, #0f5f58);
    color: var(--on-brand, #ffffff);
}
`);

export class AppBottomNav extends HTMLElement {
    private _internals: ElementInternals | null = null;
    private _active: 'planner' | 'history' = 'planner';
    private _count = 0;

    constructor() {
        super();
        const shadow = this.attachShadow({ mode: 'open' });
        shadow.adoptedStyleSheets = [navSheet];
        if (typeof this.attachInternals === 'function') {
            this._internals = this.attachInternals();
            this._internals.role = 'navigation';
            this._internals.ariaLabel = t('nav.mainAria');
        }
    }

    public setState(active: 'planner' | 'history', count: number): void {
        this._active = active;
        this._count = count;
        this.render();
    }

    public refreshLanguage(): void {
        if (this._internals) this._internals.ariaLabel = t('nav.mainAria');
        this.render();
    }

    public connectedCallback(): void {
        this.render();
    }

    private render(): void {
        if (!this.shadowRoot) return;
        this.shadowRoot.innerHTML = `
            <div class="bar">
                <button type="button" class="nav-btn${this._active === 'planner' ? ' is-active' : ''}" data-act="planner" aria-current="${this._active === 'planner' ? 'page' : 'false'}">
                    <span>${escapeHtml(t('nav.planner'))}</span>
                </button>
                <button type="button" class="nav-btn${this._active === 'history' ? ' is-active' : ''}" data-act="history" aria-current="${this._active === 'history' ? 'page' : 'false'}">
                    <span>${escapeHtml(t('nav.history'))}</span>
                    <span class="badge">${this._count}</span>
                </button>
                <button type="button" class="nav-btn" data-act="tools">
                    <span>${escapeHtml(t('ux.toolsBtn'))}</span>
                </button>
            </div>
        `;
        this.shadowRoot.querySelectorAll<HTMLButtonElement>('.nav-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                hapticTap(10);
                this.dispatchEvent(new CustomEvent('app:nav', {
                    bubbles: true,
                    composed: true,
                    detail: { action: btn.dataset.act }
                }));
            });
        });
    }
}

export function registerBottomNav(): void {
    if (!customElements.get('app-bottom-nav')) {
        customElements.define('app-bottom-nav', AppBottomNav);
    }
}
