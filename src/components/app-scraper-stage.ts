import { escapeHtml, t } from '../core';
import { registerLoadingStage } from './app-loading-stage';

export type ScrapeChannelState = 'pending' | 'running' | 'done' | 'error';

/* eslint-disable @typescript-eslint/naming-convention */
export interface ScrapeStageReport {
    flights?: { ok: boolean; count: number; ms: number; error?: string };
    hotels?: { ok: boolean; count: number; imageCount: number; ms: number; error?: string };
    food?: { ok: boolean; count: number; ms: number; error?: string };
    attractions?: { ok: boolean; count: number; ms: number; error?: string };
    images?: { ok: boolean; count: number; ms: number };
}
/* eslint-enable @typescript-eslint/naming-convention */

export type ScrapeChannelKey = 'flights' | 'hotels' | 'food' | 'attractions' | 'images';

export interface ScraperStageState {
    routeLabel: string;
    progress: number;
    channels: Record<ScrapeChannelKey, ScrapeChannelState>;
    report?: ScrapeStageReport | null;
    mode?: 'full' | 'compact';
    title?: string;
    subtitle?: string;
    visibleChannels?: ScrapeChannelKey[];
    cancelEventName?: string;
}

const SCRAPER_SHEET = new CSSStyleSheet();
SCRAPER_SHEET.replaceSync(`
:host {
    display: block;
}
.card {
    background: var(--card-bg, #ffffff);
    border: 1px solid var(--surface-200, #e5e7eb);
    border-radius: var(--radius-lg, 1rem);
    padding: clamp(1rem, 3vw, 1.75rem);
    box-shadow: var(--shadow-card, 0 8px 24px rgba(0, 0, 0, 0.06));
    display: flex;
    flex-direction: column;
    gap: 1rem;
}
.head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 0.75rem;
    flex-wrap: wrap;
}
.eyebrow {
    display: inline-block;
    font-size: 0.75rem;
    font-weight: 700;
    color: var(--brand-600, #0f5f58);
    margin-bottom: 0.2rem;
}
h2 {
    margin: 0;
    font-size: clamp(1.1rem, 2.2vw, 1.35rem);
    color: var(--surface-900, #181816);
}
.route {
    margin: 0.25rem 0 0;
    font-size: 0.85rem;
    color: var(--surface-600, #57534e);
}
.grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(11.5rem, 1fr));
    gap: 0.625rem;
}
.item {
    display: flex;
    align-items: center;
    gap: 0.625rem;
    padding: 0.7rem 0.85rem;
    border-radius: var(--radius-sm, 0.5rem);
    border: 1px solid var(--surface-200, #e5e7eb);
    background: var(--surface-100, #f4f1ea);
    color: var(--surface-900, #181816);
    font-size: 0.84rem;
}
.item.is-running {
    border-color: var(--brand-500, #147a71);
    background: var(--brand-soft, #e6f3f1);
}
.item.is-done {
    border-color: var(--brand-600, #0f5f58);
}
.item.is-error {
    border-color: var(--danger, #c62828);
}
.dot {
    width: 0.625rem;
    height: 0.625rem;
    border-radius: 999px;
    background: var(--surface-300, #d1d5db);
    flex-shrink: 0;
}
.item.is-running .dot {
    background: var(--brand-600, #0f5f58);
    animation: pulse 1.1s ease-in-out infinite;
}
.item.is-done .dot {
    background: var(--brand-600, #0f5f58);
}
.item.is-error .dot {
    background: var(--danger, #c62828);
}
.meta {
    display: flex;
    flex-direction: column;
    min-width: 0;
}
.meta strong {
    font-size: 0.84rem;
    line-height: 1.3;
}
.meta small {
    font-size: 0.74rem;
    color: var(--surface-600, #57534e);
}
.foot {
    display: flex;
    justify-content: flex-end;
}
.btn-cancel {
    min-height: 2.25rem;
    padding: 0.35rem 0.9rem;
    border-radius: var(--radius-sm, 0.5rem);
    border: 1px solid var(--surface-300, #d1d5db);
    background: var(--card-bg, #ffffff);
    color: var(--surface-900, #181816);
    font-family: inherit;
    font-size: 0.82rem;
    font-weight: 600;
    cursor: pointer;
}
.btn-cancel:focus-visible {
    outline: 2px solid transparent;
    outline-offset: 2px;
    box-shadow: var(--focus-ring);
}
@keyframes pulse {
    0%, 100% { transform: scale(1); opacity: 1; }
    50% { transform: scale(1.35); opacity: 0.45; }
}
@media (prefers-reduced-motion: reduce) {
    .item.is-running .dot { animation: none; }
}
.card.is-compact {
    padding: 0.75rem 1rem;
    gap: 0.65rem;
    border-radius: var(--radius-md, 0.75rem);
}
.card.is-compact .head {
    align-items: center;
}
.card.is-compact h2 {
    font-size: 0.96rem;
}
.card.is-compact .grid {
    grid-template-columns: repeat(auto-fit, minmax(9.5rem, 1fr));
    gap: 0.5rem;
}
.card.is-compact .item {
    padding: 0.5rem 0.7rem;
    font-size: 0.78rem;
}
`);

export class AppScraperStage extends HTMLElement {
    private _state: ScraperStageState = {
        routeLabel: '',
        progress: 15,
        channels: {
            flights: 'running',
            hotels: 'running',
            food: 'running',
            attractions: 'running',
            images: 'pending'
        },
        report: null
    };

    constructor() {
        super();
        const shadow = this.attachShadow({ mode: 'open' });
        shadow.adoptedStyleSheets = [SCRAPER_SHEET];
    }

    public setProgress(next: ScraperStageState): void {
        this._state = next;
        this.render();
    }

    public refreshLanguage(): void {
        this.render();
    }

    public connectedCallback(): void {
        const modeAttr = this.getAttribute('mode');
        const titleAttr = this.getAttribute('title');
        const subAttr = this.getAttribute('subtitle');
        const routeAttr = this.getAttribute('route-label');
        const chAttr = this.getAttribute('channels');
        const cancelAttr = this.getAttribute('cancel-event');
        if (modeAttr || titleAttr || subAttr || routeAttr || chAttr || cancelAttr) {
            const parsedChannels = chAttr !== null
                ? chAttr.split(',').map(s => s.trim()).filter(Boolean) as ScrapeChannelKey[]
                : undefined;
            this._state = {
                ...this._state,
                mode: modeAttr === 'compact' ? 'compact' : 'full',
                title: titleAttr || this._state.title,
                subtitle: subAttr || this._state.subtitle,
                routeLabel: routeAttr || this._state.routeLabel,
                visibleChannels: parsedChannels ?? this._state.visibleChannels,
                cancelEventName: cancelAttr || this._state.cancelEventName,
                progress: modeAttr === 'compact' ? 42 : this._state.progress
            };
        }
        this.render();
    }

    private render(): void {
        if (!this.shadowRoot) return;
        const {
            routeLabel, progress, channels, report,
            mode = 'full', title, subtitle, visibleChannels, cancelEventName
        } = this._state;
        const isCompact = mode === 'compact';
        const allRows: Array<{ key: ScrapeChannelKey; label: string; count?: number }> = [
            { key: 'flights', label: t('scrape.chFlights'), count: report?.flights?.count },
            { key: 'hotels', label: t('scrape.chHotels'), count: report?.hotels?.count },
            { key: 'food', label: t('scrape.chFood'), count: report?.food?.count },
            { key: 'attractions', label: t('scrape.chAttractions'), count: report?.attractions?.count },
            { key: 'images', label: t('scrape.chImages'), count: report?.images?.count }
        ];
        const rows = Array.isArray(visibleChannels)
            ? allRows.filter(r => visibleChannels.includes(r.key))
            : allRows;
        const headingText = title || t('scrape.heading');
        const subText = subtitle || t('scrape.loadingSub');

        this.shadowRoot.innerHTML = `
            <section class="card${isCompact ? ' is-compact' : ''}" aria-live="polite" aria-busy="${progress < 100 ? 'true' : 'false'}">
                <header class="head">
                    <div>
                        ${isCompact ? '' : `<span class="eyebrow">${escapeHtml(t('scrape.eyebrow'))}</span>`}
                        <h2>${escapeHtml(headingText)}</h2>
                        ${routeLabel ? `<p class="route">${escapeHtml(routeLabel)}</p>` : ''}
                    </div>
                    ${isCompact ? `<button type="button" class="btn-cancel" id="btn-scrape-cancel">${escapeHtml(t('scrape.cancel'))}</button>` : ''}
                </header>
                <app-loading-stage id="el-scrape-loader"${isCompact ? ' compact' : ''}></app-loading-stage>
                ${rows.length > 0 ? `
                <div class="grid">
                    ${rows.map(r => {
                        const st = channels[r.key];
                        const statusLabel = st === 'done'
                            ? (typeof r.count === 'number' ? `${r.count} ${t('scrape.itemsDone')}` : t('scrape.stateDone'))
                            : st === 'error'
                                ? t('scrape.stateError')
                                : st === 'running'
                                    ? t('scrape.stateRunning')
                                    : t('scrape.statePending');
                        return `
                        <div class="item is-${st}">
                            <span class="dot" aria-hidden="true"></span>
                            <div class="meta">
                                <strong>${escapeHtml(r.label)}</strong>
                                <small>${escapeHtml(statusLabel)}</small>
                            </div>
                        </div>`;
                    }).join('')}
                </div>` : ''}
                ${isCompact ? '' : `
                <footer class="foot">
                    <button type="button" class="btn-cancel" id="btn-scrape-cancel">${escapeHtml(t('scrape.cancel'))}</button>
                </footer>`}
            </section>
        `;

        const loader = this.shadowRoot.getElementById('el-scrape-loader') as (HTMLElement & { setProgress?: (p: number, msg?: string, heading?: string) => void }) | null;
        loader?.setProgress?.(progress, subText, title);

        this.shadowRoot.getElementById('btn-scrape-cancel')?.addEventListener('click', () => {
            this.dispatchEvent(new CustomEvent(cancelEventName || 'tp:cancel-pipeline', { bubbles: true, composed: true }));
        });
    }
}

export function registerScraperStage(): void {
    registerLoadingStage();
    if (!customElements.get('app-scraper-stage')) {
        customElements.define('app-scraper-stage', AppScraperStage);
    }
}
