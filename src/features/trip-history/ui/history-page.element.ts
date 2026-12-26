import { morphElementFromHtml } from '../../../common';
import { BaseElement, defineElement, escapeHtml, t } from '../../../core';
import type { TripPlan } from '../../../core';
import { filterSavedTrips, loadDeletedTombstones } from '../infrastructure/history.store';
import { MAX_HISTORY_IMPORT_BYTES, parseImportedTrips, serializeTripsExport } from '../domain/data-transfer';
import { isRawDataUriQuery, sanitizeTripSearchQuery } from '../domain/search-query.helper';
import { showToast } from '../../notifications';
import { isCloudDbConfigured, pullTripsFromCloud, pushTripsToCloud, saveCloudDbConfig } from '../../../services/cloud-db.service';
import { logPerfPatch } from '../../../services/test-telemetry.service';
import { renderCloudCard, renderEmptyHistory, renderTripHistoryCard } from './history-page.markup.helper';

export class HistoryPageElement extends BaseElement {
    private _trips: TripPlan[] = [];
    private _tripsSignature = '';
    private _query = '';
    private _confirmDeleteId: string | null = null;
    private _isShellBound = false;

    public setTrips(trips: TripPlan[]): void {
        const nextSig = trips.map(trip => `${trip.id}:${trip.updatedAt || trip.createdAt}:${trip.budget.totalVnd}:${trip.headline}`).join('|');
        const hasRendered = Boolean(this.querySelector('#tp-hist-list-host'));
        this._trips = trips;
        if (hasRendered && nextSig === this._tripsSignature) return;
        this._tripsSignature = nextSig;
        this._confirmDeleteId = null;
        this.renderView();
    }

    public refreshLanguage(): void {
        this.syncShellLabels();
        this.renderCloudPanel();
        this.renderTripsList();
    }

    protected template(): string {
        return this.buildShellMarkup();
    }

    protected onMount(): void {
        if (!this.querySelector('#tp-hist-list-host')) {
            this.innerHTML = this.buildShellMarkup();
        }
        this.bindShellEventsOnce();
        this.syncSearchInputSanitized();
        this.renderView();
    }

    private buildShellMarkup(): string {
        const safeQuery = sanitizeTripSearchQuery(this._query);
        return `
        <section class="tp-hist-shell" aria-labelledby="tp-hist-heading">
            <header class="tp-hist-head">
                <div>
                    <span class="tp-eyebrow" data-bind="hist-eyebrow">${escapeHtml(t('hist.eyebrow'))}</span>
                    <h2 id="tp-hist-heading" data-bind="hist-heading">${escapeHtml(t('hist.heading'))}</h2>
                    <p class="tp-lead" data-bind="hist-lead">${escapeHtml(t('hist.lead'))}</p>
                </div>
                <button type="button" class="btn btn-accent" id="btn-hist-new">${escapeHtml(t('hist.btnNew'))}</button>
            </header>

            <div class="tp-hist-toolbar">
                <input type="search" id="tp-hist-search" name="tp-trip-search" class="tp-hist-search"
                    value="${escapeHtml(safeQuery)}"
                    placeholder="${escapeHtml(t('hist.searchPh'))}"
                    aria-label="${escapeHtml(t('hist.searchPh'))}"
                    autocomplete="off" autocapitalize="off" spellcheck="false">
                <div class="tp-hist-io">
                    <button type="button" class="btn" id="btn-hist-export-json"${this._trips.length === 0 ? ' disabled' : ''}>${escapeHtml(t('io.btnExportJson'))}</button>
                    <button type="button" class="btn" id="btn-hist-import-json">${escapeHtml(t('io.btnImportJson'))}</button>
                    <input type="file" id="tp-hist-import-file" accept=".json,application/json" hidden>
                </div>
            </div>

            <div id="tp-hist-cloud-host"></div>
            <div id="tp-hist-list-host"></div>
        </section>`;
    }

    private syncShellLabels(): void {
        if (!this.querySelector('#tp-hist-list-host')) return;
        this.patchText('[data-bind="hist-eyebrow"]', t('hist.eyebrow'));
        this.patchText('[data-bind="hist-heading"]', t('hist.heading'));
        this.patchText('[data-bind="hist-lead"]', t('hist.lead'));
        this.patchText('#btn-hist-new', t('hist.btnNew'));
        this.patchText('#btn-hist-export-json', t('io.btnExportJson'));
        this.patchText('#btn-hist-import-json', t('io.btnImportJson'));
        const searchInput = this.querySelector<HTMLInputElement>('#tp-hist-search');
        if (searchInput) {
            const ph = t('hist.searchPh');
            searchInput.placeholder = ph;
            searchInput.setAttribute('aria-label', ph);
        }
        const exportBtn = this.querySelector<HTMLButtonElement>('#btn-hist-export-json');
        if (exportBtn) exportBtn.disabled = this._trips.length === 0;
    }

    private syncSearchInputSanitized(): void {
        const searchInput = this.querySelector<HTMLInputElement>('#tp-hist-search');
        if (!searchInput) return;
        const clean = sanitizeTripSearchQuery(searchInput.value);
        if (searchInput.value !== clean) {
            searchInput.value = clean;
        }
        this._query = sanitizeTripSearchQuery(this._query);
        if (searchInput.value !== this._query && document.activeElement !== searchInput) {
            searchInput.value = this._query;
        }
    }

    private renderCloudPanel(): void {
        const cloudHost = this.querySelector<HTMLElement>('#tp-hist-cloud-host');
        if (!cloudHost) return;
        const isCloudOpen = Boolean(cloudHost.querySelector<HTMLDetailsElement>('.tp-cloud-card')?.open);
        morphElementFromHtml(cloudHost, renderCloudCard(isCloudOpen));
    }

    private renderTripsList(): void {
        const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
        const listHost = this.querySelector<HTMLElement>('#tp-hist-list-host');
        if (!listHost) return;
        const safeQuery = sanitizeTripSearchQuery(this._query);
        this._query = safeQuery;
        const filtered = filterSavedTrips(this._trips, safeQuery);
        if (filtered.length === 0) {
            morphElementFromHtml(listHost, renderEmptyHistory());
        } else {
            let gridEl = listHost.querySelector<HTMLElement>('.tp-hist-grid');
            if (!gridEl) {
                listHost.innerHTML = '<div class="tp-hist-grid"></div>';
                gridEl = listHost.querySelector<HTMLElement>('.tp-hist-grid');
            }
            if (gridEl) {
                const indexById = new Map(filtered.map((trip, i) => [trip.id, i]));
                this.reconcileKeyedList(
                    gridEl,
                    filtered,
                    trip => trip.id,
                    trip => renderTripHistoryCard(trip, indexById.get(trip.id) ?? 0, this._confirmDeleteId === trip.id),
                    (el, trip) => {
                        const idx = indexById.get(trip.id) ?? 0;
                        const nextHtml = renderTripHistoryCard(trip, idx, this._confirmDeleteId === trip.id);
                        const tpl = document.createElement('template');
                        tpl.innerHTML = nextHtml.trim();
                        const nextEl = tpl.content.firstElementChild;
                        if (nextEl) morphElementFromHtml(el as HTMLElement, nextEl.innerHTML);
                    }
                );
            }
        }
        const elapsed = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt;
        logPerfPatch('page-trips:list', elapsed, { count: filtered.length });
    }

    private renderView(): void {
        if (!this.querySelector('#tp-hist-list-host')) {
            this.innerHTML = this.buildShellMarkup();
            this._isShellBound = false;
            this.bindShellEventsOnce();
        }
        this.syncShellLabels();
        this.syncSearchInputSanitized();
        this.renderCloudPanel();
        this.renderTripsList();
    }

    private bindShellEventsOnce(): void {
        if (this._isShellBound) return;
        this._isShellBound = true;

        const searchInput = this.querySelector<HTMLInputElement>('#tp-hist-search');
        this.listen(searchInput, 'input', e => {
            const inputEl = e.target as HTMLInputElement;
            const clean = sanitizeTripSearchQuery(inputEl.value);
            if (inputEl.value !== clean) inputEl.value = clean;
            this._query = clean;
            this.renderTripsList();
        });
        this.listen(searchInput, 'drop', e => {
            const de = e as DragEvent;
            const dropped = de.dataTransfer?.getData('text/plain') || de.dataTransfer?.getData('text/uri-list') || '';
            if (isRawDataUriQuery(dropped)) de.preventDefault();
        });
        this.listen(searchInput, 'paste', e => {
            const ce = e as ClipboardEvent;
            if (isRawDataUriQuery(ce.clipboardData?.getData('text/plain') || '')) ce.preventDefault();
        });

        this.listen(this, 'click', async e => {
            const target = (e.target as HTMLElement | null)?.closest<HTMLElement>('button');
            if (!target) return;

            if (target.id === 'btn-hist-new') { this.dispatchEvent(new CustomEvent('tp:new-trip', { bubbles: true })); return; }
            if (target.id === 'btn-hist-export-json') { this.exportAllTripsJson(); return; }
            if (target.id === 'btn-hist-import-json') { this.querySelector<HTMLInputElement>('#tp-hist-import-file')?.click(); return; }
            if (target.id === 'btn-cloud-save') { await this.handleCloudSave(); return; }
            if (target.id === 'btn-cloud-push') {
                const isOk = await pushTripsToCloud(this._trips, loadDeletedTombstones());
                showToast(t(isOk ? 'cloud.pushOk' : 'cloud.err'), isOk ? 'success' : 'error');
                return;
            }
            if (target.id === 'btn-cloud-pull') {
                const pulled = await pullTripsFromCloud();
                if (!pulled) { showToast(t('cloud.err'), 'error'); return; }
                this.dispatchEvent(new CustomEvent('tp:cloud-pulled', { bubbles: true, detail: pulled }));
                showToast(t('cloud.pullOk'), 'success');
                return;
            }
            if (target.dataset.openId) {
                const trip = this._trips.find(item => item.id === target.dataset.openId);
                if (trip) this.dispatchEvent(new CustomEvent('tp:open-saved-trip', { bubbles: true, detail: trip }));
                return;
            }
            if (target.dataset.timelineId) {
                const trip = this._trips.find(item => item.id === target.dataset.timelineId);
                if (trip) this.dispatchEvent(new CustomEvent('tp:open-saved-timeline', { bubbles: true, detail: trip }));
                return;
            }
            if (target.dataset.demoDest) { this.dispatchEvent(new CustomEvent('tp:open-demo-trip', { bubbles: true, detail: target.dataset.demoDest })); return; }
            if (target.dataset.reuseId) {
                const trip = this._trips.find(item => item.id === target.dataset.reuseId);
                if (trip) this.dispatchEvent(new CustomEvent('tp:reuse-saved-trip', { bubbles: true, detail: trip.request }));
                return;
            }
            if (target.dataset.askDeleteId) { this._confirmDeleteId = target.dataset.askDeleteId; this.renderTripsList(); return; }
            if (target.dataset.confirmNo) { this._confirmDeleteId = null; this.renderTripsList(); return; }
            if (target.dataset.confirmYes) { this.dispatchEvent(new CustomEvent('tp:delete-saved-trip', { bubbles: true, detail: target.dataset.confirmYes })); }
        });

        const fileInput = this.querySelector<HTMLInputElement>('#tp-hist-import-file');
        this.listen(fileInput, 'change', async () => {
            if (!fileInput) return;
            await this.handleImportFile(fileInput);
        });
    }

    private exportAllTripsJson(): void {
        if (this._trips.length === 0) return;
        const json = serializeTripsExport(this._trips);
        const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const downloadAnchorElement = document.createElement('a');
        downloadAnchorElement.href = url;
        downloadAnchorElement.download = `travel-planner-backup-${new Date().toISOString().slice(0, 10)}.json`;
        downloadAnchorElement.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        showToast(t('toast.exportedJson'), 'success');
    }

    private async handleImportFile(fileInput: HTMLInputElement): Promise<void> {
        const file = fileInput.files?.[0];
        if (!file) return;
        const fileType = String(file.type || '').toLowerCase().split(';')[0].trim();
        const isAllowedMime = ['', 'application/json', 'text/json', 'text/plain', 'application/x-json'].includes(fileType);
        if (!/\.json$/i.test(file.name) || !isAllowedMime) {
            showToast(t('io.errInvalidFileType'), 'error');
            fileInput.value = '';
            return;
        }
        if (file.size > MAX_HISTORY_IMPORT_BYTES) {
            showToast(t('io.errFileTooLarge'), 'error');
            fileInput.value = '';
            return;
        }
        try {
            const text = await file.text();
            const parsed = parseImportedTrips(text);
            if (!parsed.isOk) {
                showToast(t(parsed.errorKey || 'io.errInvalidJson'), 'error');
                return;
            }
            this.dispatchEvent(new CustomEvent('tp:import-trips', { bubbles: true, detail: parsed.trips }));
        } catch {
            showToast(t('io.errInvalidJson'), 'error');
        } finally {
            fileInput.value = '';
        }
    }

    private async handleCloudSave(): Promise<void> {
        const databaseUrl = this.querySelector<HTMLInputElement>('#tp-cloud-url')?.value.trim() || '';
        const savedCfg = saveCloudDbConfig({ databaseUrl, isDisabled: false });
        this.renderCloudPanel();
        if (isCloudDbConfigured(savedCfg)) {
            const pulled = await pullTripsFromCloud(savedCfg);
            if (pulled) {
                this.dispatchEvent(new CustomEvent('tp:cloud-pulled', { bubbles: true, detail: pulled }));
            }
            const isOk = await pushTripsToCloud(this._trips, loadDeletedTombstones(), savedCfg);
            showToast(t(isOk ? 'cloud.pushOk' : 'cloud.err'), isOk ? 'success' : 'error');
        } else {
            showToast(t('cloud.savedCfg'), 'success');
        }
    }
}

export function registerHistoryPageElement(): void {
    defineElement('tp-history-page', HistoryPageElement);
}
