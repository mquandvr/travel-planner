import { CoreElement, currentLang, defineElement, escapeHtml, formatDateDdMmYyyy, t } from '../../../core';
import type { TripPlan } from '../../../core';
import { formatVnd } from '../../itinerary/domain/itinerary-export';
import { filterSavedTrips, loadDeletedTombstones } from '../infrastructure/history.store';
import { parseImportedTrips, serializeTripsExport } from '../domain/data-transfer';
import { showToast } from '../../notifications/toast.element';
import {
    isCloudDbConfigured,
    loadCloudDbConfig,
    pullTripsFromCloud,
    pushTripsToCloud,
    saveCloudDbConfig
} from '../../../services/cloud-db.service';

export class HistoryPageElement extends CoreElement {
    private _trips: TripPlan[] = [];
    private _query = '';
    private _confirmDeleteId: string | null = null;

    public setTrips(trips: TripPlan[]): void {
        this._trips = trips;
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
        const focusedSearch = this.querySelector('#tp-hist-search') === document.activeElement;
        const cloudOpen = Boolean(this.querySelector<HTMLDetailsElement>('.tp-cloud-card')?.open);
        this.innerHTML = this.buildMarkup(cloudOpen);
        this.bindEvents();
        if (focusedSearch) {
            const input = this.querySelector<HTMLInputElement>('#tp-hist-search');
            if (input) {
                input.focus();
                input.setSelectionRange(input.value.length, input.value.length);
            }
        }
    }

    private formatSavedTime(iso: string): string {
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return iso;
        const locale = currentLang() === 'vi' ? 'vi-VN' : 'en-US';
        return d.toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });
    }

    private buildMarkup(cloudOpen = false): string {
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

            ${(() => {
                const cfg = loadCloudDbConfig();
                const ready = isCloudDbConfigured(cfg);
                return `
            <details class="tp-cloud-card"${cloudOpen ? ' open' : ''}>
                <summary class="tp-cloud-summary">
                    <strong>${escapeHtml(t('cloud.title'))}</strong>
                    <span class="tp-cloud-status${ready ? ' is-ready' : ''}">${escapeHtml(t(ready ? 'cloud.statusReady' : 'cloud.statusOff'))}</span>
                </summary>
                <div class="tp-cloud-body">
                    <p class="tp-muted">${escapeHtml(t('cloud.desc'))}</p>
                    <div class="tp-cloud-fields">
                        <label class="tp-cloud-field">
                            <span>${escapeHtml(t('cloud.urlLabel'))}</span>
                            <input type="url" id="tp-cloud-url" value="${escapeHtml(cfg.usingDefault ? '' : cfg.databaseUrl)}" placeholder="${escapeHtml(cfg.databaseUrl)}">
                        </label>
                    </div>
                    <div class="tp-cloud-actions">
                        <button type="button" class="btn btn-sm btn-accent" id="btn-cloud-save">${escapeHtml(t('cloud.btnSaveCfg'))}</button>
                        <button type="button" class="btn btn-sm" id="btn-cloud-push"${ready ? '' : ' disabled'}>${escapeHtml(t('cloud.btnPush'))}</button>
                        <button type="button" class="btn btn-sm" id="btn-cloud-pull"${ready ? '' : ' disabled'}>${escapeHtml(t('cloud.btnPull'))}</button>
                    </div>
                </div>
            </details>`;
            })()}

            ${filtered.length === 0 ? `
                <div class="tp-empty-card">
                    <h3>${escapeHtml(t('hist.emptyTitle'))}</h3>
                    <p class="tp-muted">${escapeHtml(t('hist.emptyDesc'))}</p>
                    <button type="button" class="btn btn-accent" id="btn-hist-empty-new">${escapeHtml(t('hist.btnNew'))}</button>
                    <div class="tp-demo-section">
                        <p class="tp-demo-heading">${escapeHtml(t('hist.demoHeading'))}</p>
                        <div class="tp-demo-grid">
                            <article class="tp-demo-card">
                                <img class="tp-hist-cover" src="assets/hotels/hotel-city-design.webp" alt="${escapeHtml(t('hist.demoOpen'))}" width="320" height="128" loading="lazy" decoding="async">
                                <div class="tp-demo-card-body">
                                    <strong>${escapeHtml(t('nav.home') === 'My Trips' ? 'Ho Chi Minh City → Shanghai' : 'TP. Hồ Chí Minh → Thượng Hải')}</strong>
                                    <span class="tp-muted tp-mono">5 ${escapeHtml(t('res.metaDays'))} · 2 ${escapeHtml(t('res.metaGuests'))}</span>
                                    <button type="button" class="btn btn-sm btn-accent" data-demo-dest="shanghai">${escapeHtml(t('hist.demoOpen'))}</button>
                                </div>
                            </article>
                            <article class="tp-demo-card">
                                <img class="tp-hist-cover" src="assets/hotels/hotel-beach-infinity.webp" alt="${escapeHtml(t('hist.demoOpen'))}" width="320" height="128" loading="lazy" decoding="async">
                                <div class="tp-demo-card-body">
                                    <strong>${escapeHtml(t('nav.home') === 'My Trips' ? 'Ho Chi Minh City → Da Nang' : 'TP. Hồ Chí Minh → Đà Nẵng')}</strong>
                                    <span class="tp-muted tp-mono">4 ${escapeHtml(t('res.metaDays'))} · 2 ${escapeHtml(t('res.metaGuests'))}</span>
                                    <button type="button" class="btn btn-sm btn-accent" data-demo-dest="danang">${escapeHtml(t('hist.demoOpen'))}</button>
                                </div>
                            </article>
                        </div>
                    </div>
                </div>
            ` : `
                <div class="tp-hist-grid">
                    ${filtered.map(trip => {
                        const guests = trip.request.adults + trip.request.children;
                        const isConfirming = this._confirmDeleteId === trip.id;
                        const candidateCover = String(trip.hotels?.[0]?.imageUrl || '').trim();
                        const rawCover = /^(https?:\/\/|\.?\/?assets\/)/i.test(candidateCover)
                            ? candidateCover
                            : 'assets/hotels/hotel-city-design.webp';
                        const coverSrc = rawCover
                            .replace(/^(assets\/hotels\/)hotel-balcony-sea\.(?:jpg|webp)$/i, '$1hotel-family-suite.webp')
                            .replace(/^(assets\/hotels\/[a-z0-9-]+)\.jpg$/i, '$1.webp');
                        return `
                        <article class="tp-hist-card">
                            <img class="tp-hist-cover" src="${escapeHtml(coverSrc)}" alt="${escapeHtml(trip.request.destination)}" width="320" height="132" loading="lazy" decoding="async">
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

        const goNew = () => this.dispatchEvent(new CustomEvent('tp:new-trip', { bubbles: true }));
        this.querySelector('#btn-hist-new')?.addEventListener('click', goNew);
        this.querySelector('#btn-hist-empty-new')?.addEventListener('click', goNew);

        this.querySelector('#btn-hist-export-json')?.addEventListener('click', () => {
            if (this._trips.length === 0) return;
            const json = serializeTripsExport(this._trips);
            const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `travel-planner-backup-${new Date().toISOString().slice(0, 10)}.json`;
            a.click();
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
            try {
                const text = await file.text();
                const parsed = parseImportedTrips(text);
                if (!parsed.ok) {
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
            const savedCfg = saveCloudDbConfig({ databaseUrl, disabled: false });
            this.renderView();
            if (isCloudDbConfigured(savedCfg)) {
                const pulled = await pullTripsFromCloud(savedCfg);
                if (pulled) {
                    this.dispatchEvent(new CustomEvent('tp:cloud-pulled', { bubbles: true, detail: pulled }));
                }
                const ok = await pushTripsToCloud(this._trips, loadDeletedTombstones(), savedCfg);
                showToast(t(ok ? 'cloud.pushOk' : 'cloud.err'), ok ? 'success' : 'error');
            } else {
                showToast(t('cloud.savedCfg'), 'success');
            }
        });

        this.querySelector('#btn-cloud-push')?.addEventListener('click', async () => {
            const ok = await pushTripsToCloud(this._trips, loadDeletedTombstones());
            showToast(t(ok ? 'cloud.pushOk' : 'cloud.err'), ok ? 'success' : 'error');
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
