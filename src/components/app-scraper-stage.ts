import { escapeHtml, t } from '../core';
import { registerLoadingStage } from './app-loading-stage';
import { SCRAPER_SHEET } from './app-scraper-stage.styles';

export type ScrapeChannelState = 'pending' | 'running' | 'done' | 'error';

export interface ScrapeStageReport {
    flights?: { ok: boolean; count: number; ms: number; error?: string };
    hotels?: { ok: boolean; count: number; imageCount: number; ms: number; error?: string };
    food?: { ok: boolean; count: number; ms: number; error?: string };
    attractions?: { ok: boolean; count: number; ms: number; error?: string };
    images?: { ok: boolean; count: number; ms: number };
}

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
