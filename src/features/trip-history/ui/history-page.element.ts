import { getDestinationCoverDataUri } from '../../../common';
import { CoreElement, currentLang, defineElement, escapeHtml, formatDateDdMmYyyy, formatVnd, t } from '../../../core';
import type { TripPlan } from '../../../core';
import { filterSavedTrips, loadDeletedTombstones } from '../infrastructure/history.store';
import { MAX_HISTORY_IMPORT_BYTES, parseImportedTrips, serializeTripsExport } from '../domain/data-transfer';
import { showToast } from '../../notifications';
import {
    isCloudDbConfigured,
    pullTripsFromCloud,
    pushTripsToCloud,
    saveCloudDbConfig
} from '../../../services/cloud-db.service';
import { renderCloudCard, renderEmptyHistory } from './history-page.markup.helper';

export class HistoryPageElement extends CoreElement {
    private _trips: TripPlan[] = [];
    private _tripsSignature = '';
    private _query = '';
    private _confirmDeleteId: string | null = null;

    public setTrips(trips: TripPlan[]): void {
        const nextSig = trips.map(trip => `${trip.id}:${trip.updatedAt || trip.createdAt}:${trip.budget.totalVnd}:${trip.headline}`).join('|');
        const hasRendered = this.childElementCount > 0;
        this._trips = trips;
        if (hasRendered && nextSig === this._tripsSignature) return;
        this._tripsSignature = nextSig;
        this._confirmDeleteId = null;
        this.renderView();
    }

    public refreshLanguage(): void {
        this.renderView();
    }

    protected template(): string {
        return this.buildMarkup();
    }

    protected onMount(): void {
        this.bindEvents();
    }

    private renderView(): void {
        const isSearchFocused = this.querySelector('#tp-hist-search') === document.activeElement;
        const isCloudPanelOpen = Boolean(this.querySelector<HTMLDetailsElement>('.tp-cloud-card')?.open);
        this.innerHTML = this.buildMarkup(isCloudPanelOpen);
        this.bindEvents();
        if (isSearchFocused) {
            const inputInput = this.querySelector<HTMLInputElement>('#tp-hist-search');
            if (inputInput) {
                inputInput.focus();
                inputInput.setSelectionRange(inputInput.value.length, inputInput.value.length);
            }
        }
    }

    private formatSavedTime(iso: string): string {
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return iso;
        const locale = currentLang() === 'vi' ? 'vi-VN' : 'en-US';
        return d.toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });
    }

    private buildMarkup(isCloudOpen = false): string {
        const filtered = filterSavedTrips(this._trips, this._query);

        return `
        <section class="tp-hist-shell" aria-labelledby="tp-hist-heading">
            <header class="tp-hist-head">
                <div>
                    <span class="tp-eyebrow">${escapeHtml(t('hist.eyebrow'))}</span>
                    <h2 id="tp-hist-heading">${escapeHtml(t('hist.heading'))}</h2>
                    <p class="tp-lead">${escapeHtml(t('hist.lead'))}</p>
                </div>
                <button type="button" class="btn btn-accent" id="btn-hist-new">${escapeHtml(t('hist.btnNew'))}</button>
            </header>

            <div class="tp-hist-toolbar">
                <input type="search" id="tp-hist-search" class="tp-hist-search"
                    value="${escapeHtml(this._query)}"
                    placeholder="${escapeHtml(t('hist.searchPh'))}"
                    aria-label="${escapeHtml(t('hist.searchPh'))}">
                <div class="tp-hist-io">
                    <button type="button" class="btn" id="btn-hist-export-json"${this._trips.length === 0 ? ' disabled' : ''}>${escapeHtml(t('io.btnExportJson'))}</button>
                    <button type="button" class="btn" id="btn-hist-import-json">${escapeHtml(t('io.btnImportJson'))}</button>
                    <input type="file" id="tp-hist-import-file" accept=".json,application/json" hidden>
                </div>
            </div>

            ${renderCloudCard(isCloudOpen)}

            ${filtered.length === 0 ? renderEmptyHistory() : `
                <div class="tp-hist-grid">
                    ${filtered.map((trip, idx) => {
                        const guests = trip.request.adults + trip.request.children;
                        const isConfirming = this._confirmDeleteId === trip.id;
                        const candidateCover = String(trip.hotels?.[0]?.imageUrl || '').trim();
                        const isExternalRealCover = /^https:\/\//i.test(candidateCover)
                            && !/wikimedia\.org|wikipedia\.org/i.test(candidateCover)
                            && !/^(?:https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?\/)?assets\/hotels\//i.test(candidateCover);
                        const coverSrc = isExternalRealCover
                            ? candidateCover
                            : getDestinationCoverDataUri(idx % 2 === 0 ? 'shanghai' : 'danang');
                        const isInlineSvgCover = coverSrc.startsWith('data:image/svg+xml');
                        const imgLoadAttr = idx === 0
                            ? `loading="eager" fetchpriority="high" decoding="sync"${isInlineSvgCover ? ' data-no-progressive-img="1"' : ''}`
                            : (isInlineSvgCover ? 'loading="lazy" decoding="async" data-no-progressive-img="1"' : 'loading="lazy" decoding="async"');
                        const corsAttr = /^https:\/\//i.test(coverSrc) ? ' crossorigin="anonymous" referrerpolicy="no-referrer"' : '';
                        return `
                        <article class="tp-hist-card">
                            <img class="tp-hist-cover" src="${escapeHtml(coverSrc)}" alt="${escapeHtml(trip.request.destination)}" width="320" height="132" ${imgLoadAttr}${corsAttr}>
                            <div class="tp-hist-card-top">
                                <span class="tp-muted tp-mono">${escapeHtml(formatDateDdMmYyyy(trip.request.departDate))} → ${escapeHtml(formatDateDdMmYyyy(trip.request.returnDate))}</span>
                                ${trip.mode === 'manual' ? `<span class="tp-mode-chip is-manual">${escapeHtml(t('mode.manual'))}</span>` : ''}
                            </div>
                            <h3>${escapeHtml(trip.request.origin)} → ${escapeHtml(trip.request.destination)}</h3>
                            <p class="tp-hist-headline">${escapeHtml(trip.headline)}</p>
                            <div class="tp-hist-meta">
                                <span>${trip.request.days} ${escapeHtml(t('res.metaDays'))} · ${guests} ${escapeHtml(t('res.metaGuests'))}</span>
                                <strong class="tp-mono tp-price-accent">${escapeHtml(formatVnd(trip.budget.totalVnd))}</strong>
                            </div>
                            <div class="tp-hist-saved">${escapeHtml(t('hist.savedAt'))}: ${escapeHtml(this.formatSavedTime(trip.updatedAt || trip.createdAt))}</div>

                            <div class="tp-hist-actions">
                                ${isConfirming ? `
                                    <span class="tp-confirm-label">${escapeHtml(t('hist.confirmDelete'))}</span>
                                    <button type="button" class="btn btn-danger btn-sm" data-confirm-yes="${escapeHtml(trip.id)}">${escapeHtml(t('hist.confirmYes'))}</button>
                                    <button type="button" class="btn btn-sm" data-confirm-no="${escapeHtml(trip.id)}">${escapeHtml(t('hist.confirmCancel'))}</button>
                                ` : `
                                    <button type="button" class="btn btn-accent btn-sm" data-timeline-id="${escapeHtml(trip.id)}">${escapeHtml(t('hist.btnViewTimeline'))}</button>
                                    <button type="button" class="btn btn-sm" data-open-id="${escapeHtml(trip.id)}">${escapeHtml(t('hist.btnOpen'))}</button>
                                    <button type="button" class="btn btn-sm" data-ask-delete-id="${escapeHtml(trip.id)}">${escapeHtml(t('hist.btnDelete'))}</button>
                                `}
                            </div>
                        </article>`;
                    }).join('')}
                </div>
            `}
        </section>`;
    }

    private bindEvents(): void {
        this.querySelector<HTMLInputElement>('#tp-hist-search')?.addEventListener('input', e => {
            this._query = (e.target as HTMLInputElement).value;
            this.renderView();
        });

        const handleCreateNewTrip = () => this.dispatchEvent(new CustomEvent('tp:new-trip', { bubbles: true }));
        this.querySelector('#btn-hist-new')?.addEventListener('click', handleCreateNewTrip);

        this.querySelector('#btn-hist-export-json')?.addEventListener('click', () => {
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
        });

        const fileInput = this.querySelector<HTMLInputElement>('#tp-hist-import-file');
        this.querySelector('#btn-hist-import-json')?.addEventListener('click', () => {
            fileInput?.click();
        });
        fileInput?.addEventListener('change', async () => {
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
        });

        this.querySelector('#btn-cloud-save')?.addEventListener('click', async () => {
            const databaseUrl = this.querySelector<HTMLInputElement>('#tp-cloud-url')?.value.trim() || '';
            const savedCfg = saveCloudDbConfig({ databaseUrl, isDisabled: false });
            this.renderView();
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
        });

        this.querySelector('#btn-cloud-push')?.addEventListener('click', async () => {
            const isOk = await pushTripsToCloud(this._trips, loadDeletedTombstones());
            showToast(t(isOk ? 'cloud.pushOk' : 'cloud.err'), isOk ? 'success' : 'error');
        });

        this.querySelector('#btn-cloud-pull')?.addEventListener('click', async () => {
            const pulled = await pullTripsFromCloud();
            if (!pulled) {
                showToast(t('cloud.err'), 'error');
                return;
            }
            this.dispatchEvent(new CustomEvent('tp:cloud-pulled', { bubbles: true, detail: pulled }));
            showToast(t('cloud.pullOk'), 'success');
        });

        this.querySelectorAll<HTMLButtonElement>('[data-open-id]').forEach(btn => {
            btn.addEventListener('click', () => {
                const trip = this._trips.find(item => item.id === btn.dataset.openId);
                if (trip) this.dispatchEvent(new CustomEvent('tp:open-saved-trip', { bubbles: true, detail: trip }));
            });
        });

        this.querySelectorAll<HTMLButtonElement>('[data-timeline-id]').forEach(btn => {
            btn.addEventListener('click', () => {
                const trip = this._trips.find(item => item.id === btn.dataset.timelineId);
                if (trip) this.dispatchEvent(new CustomEvent('tp:open-saved-timeline', { bubbles: true, detail: trip }));
            });
        });

        this.querySelectorAll<HTMLButtonElement>('[data-demo-dest]').forEach(btn => {
            btn.addEventListener('click', () => {
                const destKey = btn.dataset.demoDest || 'shanghai';
                this.dispatchEvent(new CustomEvent('tp:open-demo-trip', { bubbles: true, detail: destKey }));
            });
        });

        this.querySelectorAll<HTMLButtonElement>('[data-reuse-id]').forEach(btn => {
            btn.addEventListener('click', () => {
                const trip = this._trips.find(item => item.id === btn.dataset.reuseId);
                if (trip) this.dispatchEvent(new CustomEvent('tp:reuse-saved-trip', { bubbles: true, detail: trip.request }));
            });
        });

        this.querySelectorAll<HTMLButtonElement>('[data-ask-delete-id]').forEach(btn => {
            btn.addEventListener('click', () => {
                this._confirmDeleteId = btn.dataset.askDeleteId || null;
                this.renderView();
            });
        });

        this.querySelectorAll<HTMLButtonElement>('[data-confirm-no]').forEach(btn => {
            btn.addEventListener('click', () => {
                this._confirmDeleteId = null;
                this.renderView();
            });
        });

        this.querySelectorAll<HTMLButtonElement>('[data-confirm-yes]').forEach(btn => {
            btn.addEventListener('click', () => {
                const id = btn.dataset.confirmYes;
                if (id) this.dispatchEvent(new CustomEvent('tp:delete-saved-trip', { bubbles: true, detail: id }));
            });
        });
    }
}

export function registerHistoryPageElement(): void {
    defineElement('tp-history-page', HistoryPageElement);
}
