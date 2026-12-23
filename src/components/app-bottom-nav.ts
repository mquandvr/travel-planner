import { escapeHtml, t } from '../core';
import { hapticTap } from '../services/ux.service';

const NAV_SHEET = new CSSStyleSheet();
NAV_SHEET.replaceSync(`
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
        z-index: 1400;
    }
}
.bar {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    align-items: stretch;
    gap: 0.15rem;
    padding: 0.2rem 0.35rem calc(0.25rem + env(safe-area-inset-bottom, 0px));
    border-top: 1px solid var(--surface-200, #e2ddd3);
    background: var(--card-bg, #ffffff);
    box-shadow: 0 -2px 12px rgba(15, 23, 42, 0.08);
    isolation: isolate;
}
:host-context(body[data-color-scheme="dark"]) .bar {
    background: #131820;
    border-top-color: #212936;
    box-shadow: 0 -2px 18px rgba(0, 0, 0, 0.45);
}
.nav-btn {
    position: relative;
    min-height: 2.8rem;
    padding: 0.2rem 0.2rem;
    border: none;
    border-radius: var(--radius-sm, 0.5rem);
    background: transparent;
    color: var(--surface-600, #4b5563);
    font-family: var(--font-sans, system-ui, sans-serif);
    font-size: 0.65rem;
    font-weight: 600;
    line-height: 1.15;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 0.14rem;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
    transition: color 120ms ease, background-color 120ms ease, transform 120ms cubic-bezier(0.22, 1, 0.36, 1);
}
:host-context(body[data-color-scheme="dark"]) .nav-btn {
    color: #9aa7b8;
}
.nav-btn.is-active {
    color: var(--brand-600, #0f5f58);
    font-weight: 700;
}
:host-context(body[data-color-scheme="dark"]) .nav-btn.is-active {
    color: #60a5fa;
}
.nav-btn.is-active::before {
    content: '';
    position: absolute;
    top: -0.2rem;
    left: 24%;
    right: 24%;
    height: 2.5px;
    border-radius: 0 0 4px 4px;
    background: var(--brand-600, #0f5f58);
}
:host-context(body[data-color-scheme="dark"]) .nav-btn.is-active::before {
    background: #60a5fa;
}
.nav-btn:active {
    background: var(--surface-100, #f3f1ec);
    transform: scale(0.97);
}
@media (prefers-reduced-motion: reduce) {
    .nav-btn { transition: none !important; }
    .nav-btn:active { transform: none !important; }
}
:host-context(body[data-color-scheme="dark"]) .nav-btn:active {
    background: #1c2430;
}
.nav-btn:focus-visible {
    outline: 2px solid transparent;
    outline-offset: 2px;
    box-shadow: var(--focus-ring);
}
.icon-wrap {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 1.25rem;
    height: 1.25rem;
}
.icon-wrap svg {
    width: 18px;
    height: 18px;
    display: block;
}
.badge {
    position: absolute;
    top: -4px;
    right: -10px;
    min-width: 1rem;
    height: 1rem;
    padding: 0 0.28rem;
    border-radius: 9999px;
    background: var(--brand-600, #0f5f58);
    color: var(--on-brand, #ffffff);
    font-size: 0.65rem;
    font-weight: 700;
    line-height: 1rem;
    text-align: center;
    box-sizing: border-box;
}
:host-context(body[data-color-scheme="dark"]) .badge {
    background: #2563eb;
    color: #ffffff;
}
`);

export class AppBottomNav extends HTMLElement {
    private _internals: ElementInternals | null = null;
    private _active: 'home' | 'planner' | 'timeline' = 'home';
    private _count = 0;

    constructor() {
        super();
        const shadow = this.attachShadow({ mode: 'open' });
        shadow.adoptedStyleSheets = [NAV_SHEET];
        if (typeof this.attachInternals === 'function') {
            this._internals = this.attachInternals();
            this._internals.role = 'navigation';
            this._internals.ariaLabel = t('nav.mainAria');
        }
    }

    public setState(active: 'home' | 'planner' | 'timeline', count: number): void {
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
        const badgeHtml = this._count > 0 ? `<span class="badge">${this._count}</span>` : '';
        this.shadowRoot.innerHTML = `
            <div class="bar">
                <button type="button" class="nav-btn${this._active === 'home' ? ' is-active' : ''}" data-act="home" aria-current="${this._active === 'home' ? 'page' : 'false'}">
                    <span class="icon-wrap" aria-hidden="true">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6.5h-5V21H4a1 1 0 0 1-1-1z"/></svg>
                        ${badgeHtml}
                    </span>
                    <span>${escapeHtml(t('nav.homeShort'))}</span>
                </button>
                <button type="button" class="nav-btn${this._active === 'planner' ? ' is-active' : ''}" data-act="planner" aria-current="${this._active === 'planner' ? 'page' : 'false'}">
                    <span class="icon-wrap" aria-hidden="true">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2V6z"/><path d="M9 4v14M15 6v14"/></svg>
                    </span>
                    <span>${escapeHtml(t('nav.planner'))}</span>
                </button>
                <button type="button" class="nav-btn${this._active === 'timeline' ? ' is-active' : ''}" data-act="timeline" aria-current="${this._active === 'timeline' ? 'page' : 'false'}">
                    <span class="icon-wrap" aria-hidden="true">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M8 14h4M8 18h8"/></svg>
                    </span>
                    <span>${escapeHtml(t('nav.timelineShort'))}</span>
                </button>
                <button type="button" class="nav-btn" data-act="tools">
                    <span class="icon-wrap" aria-hidden="true">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
                    </span>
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
