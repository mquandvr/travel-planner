import { escapeHtml, t } from '../core';
import type { IntentState } from '../services/ux.service';

const intentCss = new CSSStyleSheet();
intentCss.replaceSync(`
:host {
    display: block;
    container-type: inline-size;
}
.card {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 0.6rem 1rem;
    margin-bottom: 1rem;
    padding: 0.75rem 1rem;
    border-radius: var(--radius-md, 0.75rem);
    border: 1px solid var(--brand-500, #198276);
    background: var(--brand-soft, #e6f3f1);
    color: var(--surface-900, #181816);
}
.card[hidden] {
    display: none;
}
.copy {
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
    min-width: 0;
}
.eyebrow {
    font-size: 0.72rem;
    font-weight: 700;
    color: var(--brand-700, #0a4640);
}
.route {
    font-size: 0.94rem;
    font-weight: 700;
}
.actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.45rem;
}
.btn {
    min-height: 2.25rem;
    padding: 0 0.85rem;
    border-radius: var(--radius-sm, 0.5rem);
    border: 1px solid var(--brand-600, #0f5f58);
    background: var(--brand-600, #0f5f58);
    color: var(--on-brand, #ffffff);
    font-family: inherit;
    font-size: 0.8rem;
    font-weight: 700;
    cursor: pointer;
}
.btn-ghost {
    background: var(--card-bg, #fcfbf8);
    color: var(--brand-700, #0a4640);
}
.btn:focus-visible {
    outline: 2px solid transparent;
    outline-offset: 2px;
    box-shadow: var(--focus-ring);
}
@container (max-width: 520px) {
    .actions {
        width: 100%;
    }
    .btn {
        flex: 1;
    }
}
`);

export class AppIntentPanel extends HTMLElement {
    private _intent: IntentState | null = null;

    constructor() {
        super();
        const shadow = this.attachShadow({ mode: 'open' });
        shadow.adoptedStyleSheets = [intentCss];
    }

    public setIntent(intent: IntentState | null): void {
        this._intent = intent;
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
        const it = this._intent;
        if (!it || !it.lastTripId || !it.lastRoute) {
            this.shadowRoot.innerHTML = '<div class="card" hidden></div>';
            return;
        }
        const templateElement = document.createElement('template');
        templateElement.innerHTML = `
            <div class="card" part="card">
                <div class="copy">
                    <span class="eyebrow">${escapeHtml(t('ux.intentEyebrow'))}</span>
                    <span class="route">${escapeHtml(it.lastRoute)}</span>
                </div>
                <div class="actions">
                    <button type="button" class="btn" id="btn-resume">${escapeHtml(t('ux.intentResume'))}</button>
                    <button type="button" class="btn btn-ghost" id="btn-map">${escapeHtml(t('ux.intentOfflineMap'))}</button>
                </div>
            </div>
        `;
        this.shadowRoot.replaceChildren(templateElement.content.cloneNode(true));
        this.shadowRoot.getElementById('btn-resume')?.addEventListener('click', () => {
            this.dispatchEvent(new CustomEvent('app:intent-resume', {
                bubbles: true,
                composed: true,
                detail: { tripId: it.lastTripId, tab: 'stay' }
            }));
        });
        this.shadowRoot.getElementById('btn-map')?.addEventListener('click', () => {
            this.dispatchEvent(new CustomEvent('app:intent-resume', {
                bubbles: true,
                composed: true,
                detail: { tripId: it.lastTripId, tab: 'map' }
            }));
        });
    }
}

export function registerIntentPanel(): void {
    if (!customElements.get('app-intent-panel')) {
        customElements.define('app-intent-panel', AppIntentPanel);
    }
}
