import { CoreElement, defineElement, escapeHtml, t } from '../../../core';
import { prefersReducedMotion } from '../../../services/ux.service';
import type { NotebookHydrationProgress, NotebookProgressDefaultMode } from '../domain/notebook-schema.types';

export interface ImportProgressSessionOptions {
    totalCount: number;
    destinationLabel: string;
    defaultMode: NotebookProgressDefaultMode;
    onCancel: () => void;
}

const EMPTY_GROUPS = {
    flights: { done: 0, total: 0 },
    hotels: { done: 0, total: 0 },
    foods: { done: 0, total: 0 },
    activities: { done: 0, total: 0 }
};

export class ImportProgressElement extends CoreElement {
    private _isVisible = false;
    private _isMinimized = false;
    private _isDone = false;
    private _isCancelled = false;
    private _isPartial = false;
    private _destinationLabel = '';
    private _statusText = '';
    private _progress: NotebookHydrationProgress = {
        stage: 'validating',
        percent: 0,
        processedCount: 0,
        totalCount: 0,
        message: '',
        groups: EMPTY_GROUPS
    };
    private _onCancel: (() => void) | null = null;
    private _autoMinimizeTimer: number | null = null;
    private _dismissTimer: number | null = null;

    private clearTimers(): void {
        if (this._autoMinimizeTimer !== null) {
            window.clearTimeout(this._autoMinimizeTimer);
            this._autoMinimizeTimer = null;
        }
        if (this._dismissTimer !== null) {
            window.clearTimeout(this._dismissTimer);
            this._dismissTimer = null;
        }
    }

    public isSessionActive(): boolean {
        return this._isVisible && !this._isDone && !this._isCancelled;
    }

    public startSession(opts: ImportProgressSessionOptions): void {
        this.clearTimers();
        this._isVisible = true;
        this._isMinimized = false;
        this._isDone = false;
        this._isCancelled = false;
        this._isPartial = false;
        this._destinationLabel = opts.destinationLabel;
        this._statusText = t('nb.hydratingTitle');
        this._onCancel = opts.onCancel;
        this._progress = {
            stage: 'hydrating',
            percent: 5,
            processedCount: 0,
            totalCount: Math.max(0, opts.totalCount),
            message: t('nb.hydratingTitle'),
            groups: {
                flights: { done: 0, total: 0 },
                hotels: { done: 0, total: 0 },
                foods: { done: 0, total: 0 },
                activities: { done: 0, total: 0 }
            }
        };
        this.renderView();
        if (opts.defaultMode === 'auto_minimize') {
            this._autoMinimizeTimer = window.setTimeout(() => {
                this._autoMinimizeTimer = null;
                if (this._isVisible && !this._isDone && !this._isCancelled) {
                    this.toggleMinimized(true);
                }
            }, 1500);
        }
    }

    public updateProgress(progress: NotebookHydrationProgress): void {
        if (!this._isVisible) return;
        this._progress = progress;
        if (progress.stage === 'cancelled') this._isCancelled = true;
        this.renderView();
    }

    public completeSession(summaryText: string, isPartial = false): void {
        this.clearTimers();
        this._isDone = true;
        this._isCancelled = false;
        this._isPartial = isPartial;
        this._statusText = summaryText;
        this._progress = {
            ...this._progress,
            stage: 'done',
            percent: 100,
            processedCount: this._progress.totalCount
        };
        this.renderView();
        this._dismissTimer = window.setTimeout(() => this.dismiss(), 4500);
    }

    public cancelSession(message: string): void {
        this.clearTimers();
        this._isDone = false;
        this._isCancelled = true;
        this._statusText = message;
        this._progress = { ...this._progress, stage: 'cancelled' };
        this.renderView();
        this._dismissTimer = window.setTimeout(() => this.dismiss(), 2600);
    }

    public toggleMinimized(isForceMinimized?: boolean): void {
        if (this._autoMinimizeTimer !== null) {
            window.clearTimeout(this._autoMinimizeTimer);
            this._autoMinimizeTimer = null;
        }
        this._isMinimized = typeof isForceMinimized === 'boolean' ? isForceMinimized : !this._isMinimized;
        this.renderView();
    }

    public dismiss(): void {
        this.clearTimers();
        const rootElement = this.querySelector<HTMLElement>('.tp-imp-prog');
        if (rootElement && !prefersReducedMotion()) {
            rootElement.classList.add('is-closing');
            window.setTimeout(() => {
                this._isVisible = false;
                this._onCancel = null;
                this.innerHTML = '';
            }, 180);
            return;
        }
        this._isVisible = false;
        this._onCancel = null;
        this.innerHTML = '';
    }

    protected template(): string {
        return '';
    }

    protected override onMount(): void {
        this.renderView();
    }

    private renderView(): void {
        if (!this._isVisible) {
            this.innerHTML = '';
            return;
        }
        const pct = Math.max(0, Math.min(100, Math.round(this._progress.percent)));
        const countStr = `${this._progress.processedCount}/${this._progress.totalCount}`;
        const stateCls = this._isDone
            ? (this._isPartial ? 'is-warn' : 'is-done')
            : (this._isCancelled ? 'is-cancelled' : 'is-active');
        const g = this._progress.groups;

        if (this._isMinimized) {
            this.innerHTML = `
            <div class="tp-imp-prog is-minimized ${stateCls}" role="status" aria-live="polite" aria-label="${escapeHtml(t('nb.progStatusAria'))}">
                <button type="button" class="tp-imp-pill-btn" id="btn-imp-expand" aria-expanded="false" aria-label="${escapeHtml(t('nb.progExpand'))}">
                    <span class="tp-imp-dot" aria-hidden="true"></span>
                    <span class="tp-imp-pill-text tp-mono">${escapeHtml(countStr)} · ${pct}%</span>
                    <span class="tp-imp-pill-action">${escapeHtml(t('nb.progExpand'))}</span>
                </button>
            </div>`;
            this.querySelector('#btn-imp-expand')?.addEventListener('click', () => this.toggleMinimized(false));
            return;
        }

        const headline = this._isDone
            ? t('nb.progDone')
            : (this._isCancelled ? t('nb.progCancelled') : `${t('nb.progLoaded')} ${countStr}`);
        const phaseMsg = !this._isDone && !this._isCancelled && this._progress.message
            ? this._progress.message
            : '';
        const scaleVal = (pct / 100).toFixed(3);
        const groupChips = [
            { label: t('nb.unitFlights'), val: `${g.flights.done}/${g.flights.total}` },
            { label: t('nb.unitHotels'), val: `${g.hotels.done}/${g.hotels.total}` },
            { label: t('nb.unitFoods'), val: `${g.foods.done}/${g.foods.total}` },
            { label: t('nb.unitActivities'), val: `${g.activities.done}/${g.activities.total}` }
        ].filter(item => !item.val.endsWith('/0'));

        this.innerHTML = `
        <section class="tp-imp-prog is-expanded ${stateCls}" role="status" aria-live="polite" aria-label="${escapeHtml(t('nb.progStatusAria'))}">
            <header class="tp-imp-head">
                <div class="tp-imp-title-wrap">
                    <span class="tp-imp-dot" aria-hidden="true"></span>
                    <strong class="tp-imp-title">${escapeHtml(headline)}</strong>
                    ${this._destinationLabel ? `<span class="tp-imp-dest">${escapeHtml(this._destinationLabel)}</span>` : ''}
                </div>
                <span class="tp-imp-pct tp-mono">${pct}%</span>
            </header>
            <div class="tp-imp-track" aria-hidden="true">
                <div class="tp-imp-bar" style="transform: scaleX(${scaleVal})"></div>
            </div>
            ${phaseMsg ? `<p class="tp-imp-summary">${escapeHtml(phaseMsg)}</p>` : ''}
            ${groupChips.length > 0 ? `<div class="tp-imp-groups">${groupChips.map(c => `<span class="tp-imp-gchip"><span class="tp-mono">${escapeHtml(c.val)}</span> ${escapeHtml(c.label)}</span>`).join('')}</div>` : ''}
            ${(this._isDone || this._isCancelled) && this._statusText ? `<p class="tp-imp-summary">${escapeHtml(this._statusText)}</p>` : ''}
            <footer class="tp-imp-actions">
                <button type="button" class="btn btn-sm" id="btn-imp-minimize" aria-expanded="true">${escapeHtml(t('nb.progMinimize'))}</button>
                ${this._isDone || this._isCancelled
                    ? `<button type="button" class="btn btn-sm btn-accent" id="btn-imp-dismiss">${escapeHtml(t('btn.close'))}</button>`
                    : `<button type="button" class="btn btn-sm tp-imp-cancel-btn" id="btn-imp-cancel">${escapeHtml(t('nb.progCancel'))}</button>`}
            </footer>
        </section>`;

        this.querySelector('#btn-imp-minimize')?.addEventListener('click', () => this.toggleMinimized(true));
        this.querySelector('#btn-imp-dismiss')?.addEventListener('click', () => this.dismiss());
        this.querySelector('#btn-imp-cancel')?.addEventListener('click', () => {
            this._onCancel?.();
            this.cancelSession(t('nb.progCancelled'));
        });
    }
}

export function ensureImportProgressElement(): ImportProgressElement {
    defineElement('tp-import-progress', ImportProgressElement);
    let el = document.getElementById('el-import-progress') as ImportProgressElement | null;
    if (!el) {
        el = document.createElement('tp-import-progress') as ImportProgressElement;
        el.id = 'el-import-progress';
        document.body.appendChild(el);
    }
    return el;
}
