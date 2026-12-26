import type { AppPage } from '../core';
import { escapeHtml, t } from '../core';
import { hapticTap } from '../services/ux.service';

const NAV_SHEET = new CSSStyleSheet();
NAV_SHEET.replaceSync(`
:host {
    display: none;
    box-sizing: border-box;
    width: 100%;
    max-width: 100vw;
    overflow: hidden;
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
    width: 100%;
    max-width: 100%;
    box-sizing: border-box;
    overflow: hidden;
    padding: 0.2rem max(0.35rem, env(safe-area-inset-right, 0px)) calc(0.25rem + env(safe-area-inset-bottom, 0px)) max(0.35rem, env(safe-area-inset-left, 0px));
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
    min-width: 0;
    max-width: 100%;
    width: 100%;
    box-sizing: border-box;
    overflow: hidden;
    min-height: 2.8rem;
    padding: 0.2rem 0.15rem;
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
.nav-label {
    display: block;
    max-width: 100%;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    text-align: center;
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
    flex-shrink: 0;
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
    font-variant-numeric: tabular-nums;
}
.badge[hidden] {
    display: none;
}
:host-context(body[data-color-scheme="dark"]) .badge {
    background: #2563eb;
    color: #ffffff;
}
`);

export class AppBottomNav extends HTMLElement {
    private _internals: ElementInternals | null = null;
    private _active: AppPage = 'home';
    private _count = 0;
    private _isStructureReady = false;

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

    public setState(active: AppPage, count: number): void {
        this._active = active;
        this._count = count;
        this.syncDisplay();
    }

    public refreshLanguage(): void {
        if (this._internals) this._internals.ariaLabel = t('nav.mainAria');
        this.syncDisplay();
    }

    public connectedCallback(): void {
        this.syncDisplay();
    }

    private ensureStructure(): void {
        if (!this.shadowRoot || this._isStructureReady) return;
        this._isStructureReady = true;
        this.shadowRoot.innerHTML = `
            <div class="bar">
                <button type="button" class="nav-btn" data-act="home" aria-current="false">
                    <span class="icon-wrap" aria-hidden="true">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6.5h-5V21H4a1 1 0 0 1-1-1z"/></svg>
                        <span class="badge" data-bind="home-badge" hidden></span>
                    </span>
                    <span class="nav-label" data-bind="lbl-home">${escapeHtml(t('nav.homeShort'))}</span>
                </button>
                <button type="button" class="nav-btn" data-act="planner" aria-current="false">
                    <span class="icon-wrap" aria-hidden="true">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2V6z"/><path d="M9 4v14M15 6v14"/></svg>
                    </span>
                    <span class="nav-label" data-bind="lbl-planner">${escapeHtml(t('nav.planner'))}</span>
                </button>
                <button type="button" class="nav-btn" data-act="timeline" aria-current="false">
                    <span class="icon-wrap" aria-hidden="true">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M8 14h4M8 18h8"/></svg>
                    </span>
                    <span class="nav-label" data-bind="lbl-timeline">${escapeHtml(t('nav.timelineShort'))}</span>
                </button>
                <button type="button" class="nav-btn" data-act="tools">
                    <span class="icon-wrap" aria-hidden="true">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
                    </span>
                    <span class="nav-label" data-bind="lbl-tools">${escapeHtml(t('ux.toolsBtn'))}</span>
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

    private syncDisplay(): void {
        if (!this.shadowRoot) return;
        this.ensureStructure();
        const setLabel = (key: string, value: string) => {
            const el = this.shadowRoot?.querySelector<HTMLElement>(`[data-bind="${key}"]`);
            if (el && el.textContent !== value) el.textContent = value;
        };
        setLabel('lbl-home', t('nav.homeShort'));
        setLabel('lbl-planner', t('nav.planner'));
        setLabel('lbl-timeline', t('nav.timelineShort'));
        setLabel('lbl-tools', t('ux.toolsBtn'));

        const badge = this.shadowRoot.querySelector<HTMLElement>('[data-bind="home-badge"]');
        if (badge) {
            badge.hidden = this._count <= 0;
            const nextTxt = String(this._count);
            if (badge.textContent !== nextTxt) badge.textContent = nextTxt;
        }
        (['home', 'planner', 'timeline', 'tools'] as const).forEach(act => {
            const btn = this.shadowRoot?.querySelector<HTMLButtonElement>(`[data-act="${act}"]`);
            if (!btn) return;
            const isAct = this._active === act;
            btn.classList.toggle('is-active', isAct);
            btn.setAttribute('aria-current', isAct ? 'page' : 'false');
        });
    }
}

export function registerBottomNav(): void {
    if (!customElements.get('app-bottom-nav')) {
        customElements.define('app-bottom-nav', AppBottomNav);
    }
}
