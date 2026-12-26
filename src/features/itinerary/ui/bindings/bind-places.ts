import { copyToClipboard } from '../../../../common';
import { currentLang, t } from '../../../../core';
import type { TripPlan } from '../../../../core';
import { exportPlanToMarkdown } from '../../domain/itinerary-export';
import { buildGoogleSheetsTsv, buildGoogleSheetXlsx } from '../../domain/itinerary-export';
import { serializeSingleTripExport } from '../../../trip-history';
import { getPlaceDays } from '../../domain/route-optimizer';
import { syncHotelSelectionFromPlaces } from '../../domain/hotel-place-sync.helper';
import { type PlaceFilter, type PlaceHoursFilter } from '../renderers/itinerary-map-tab.renderer';
import { TripMapElement } from '../../../map';
import { showToast } from '../../../notifications';
import { enrichMissingPlanImages, enrichSinglePlaceImage } from '../controllers/place-image-sync.controller';
import type { ItineraryViewElement, TripToolAction } from '../itinerary-view.element';

export class BindPlacesMethods {
    bindPlacesMap(this: ItineraryViewElement): void {
        const root = this.getBindRoot();
        root.querySelectorAll<HTMLButtonElement>('[data-place-cat]').forEach(btn => {
            btn.addEventListener('click', () => {
                const cat = btn.dataset.placeCat as PlaceFilter;
                if (cat) {
                    this._activeCategory = cat;
                    this.renderView(`[data-place-cat="${cat}"]`, false, 'active');
                    void enrichMissingPlanImages(this, cat === 'selected' ? 'all' : cat);
                }
            }, { signal: this.getBindSignal() });
        });

        root.querySelectorAll<HTMLButtonElement>('[data-place-hours]').forEach(btn => {
            btn.addEventListener('click', () => {
                const next = (btn.dataset.placeHours || 'all') as PlaceHoursFilter;
                this._placeHoursFilter = next;
                this.renderView(`[data-place-hours="${next}"]`, false, ['food', 'play', 'map']);
            }, { signal: this.getBindSignal() });
        });

        root.querySelectorAll<HTMLInputElement>('[data-place-toggle]').forEach(input => {
            input.addEventListener('change', () => {
                if (!this._plan) return;
                const id = input.dataset.placeToggle;
                const places = this.getPlaces();
                const target = places.find(p => p.id === id);
                if (!target) return;
                const maxDays = Math.max(1, this._plan.request.days || 1);
                const curDays = getPlaceDays(target, maxDays);
                let nextDays: number[];
                if (this._mapDay > 0) {
                    nextDays = input.checked
                        ? [...new Set([...curDays, this._mapDay])].sort((a, b) => a - b)
                        : curDays.filter(d => d !== this._mapDay);
                } else {
                    nextDays = input.checked ? [Math.min(maxDays, Math.max(1, target.day || 1))] : [];
                }
                const isNextSelected = nextDays.length > 0;
                const nextPlaces = places.map(p => (p.id === id
                    ? { ...p, selected: isNextSelected, day: nextDays[0] || p.day || 1, days: nextDays }
                    : p));
                const stayNights = Math.max(1, (this._plan.request.days || 2) - 1);
                const stayRooms = Math.max(1, this._plan.request.hotelRooms || 1);
                const nextHotels = syncHotelSelectionFromPlaces(this._plan.hotels, target, isNextSelected, stayNights, stayRooms);
                if (nextHotels !== this._plan.hotels) this._hotelCache.syncFromPlanHotels(nextHotels);
                if (!isNextSelected && this._focusedPlaceId === target.id) this._focusedPlaceId = null;
                this.syncPlacesAndItinerary(nextPlaces, undefined, nextHotels);
                this.renderView(`[data-place-toggle="${id}"]`);
                if (isNextSelected && id) void this.enrichPlaceAddress(id);
            }, { signal: this.getBindSignal() });
        });

        root.querySelectorAll<HTMLElement>('.tp-place-row-controls').forEach(rowControls => {
            rowControls.addEventListener('click', e => {
                e.stopPropagation();
            }, { signal: this.getBindSignal() });
        });

        root.querySelectorAll<HTMLButtonElement>('[data-place-day-chip]').forEach(btn => {
            btn.addEventListener('click', e => {
                e.stopPropagation();
                if (!this._plan) return;
                const id = btn.dataset.placeDayChip;
                const dayNum = Math.max(1, Number(btn.dataset.dayNum || 1));
                const places = this.getPlaces();
                const target = places.find(p => p.id === id);
                if (!target) return;
                const maxDays = Math.max(1, this._plan.request.days || 1);
                const curDays = getPlaceDays(target, maxDays);
                const nextDays = curDays.includes(dayNum)
                    ? curDays.filter(d => d !== dayNum)
                    : [...curDays, dayNum].sort((a, b) => a - b);
                const isNextSelected = nextDays.length > 0;
                const nextPlaces = places.map(p => (p.id === id
                    ? { ...p, selected: isNextSelected, day: nextDays[0] || p.day || 1, days: nextDays }
                    : p));
                const stayNights = Math.max(1, (this._plan.request.days || 2) - 1);
                const stayRooms = Math.max(1, this._plan.request.hotelRooms || 1);
                const nextHotels = syncHotelSelectionFromPlaces(this._plan.hotels, target, isNextSelected, stayNights, stayRooms);
                if (nextHotels !== this._plan.hotels) this._hotelCache.syncFromPlanHotels(nextHotels);
                this.syncPlacesAndItinerary(nextPlaces, undefined, nextHotels);
                this.renderView(`[data-place-day-chip="${id}"][data-day-num="${dayNum}"]`);
                if (isNextSelected && id) void this.enrichPlaceAddress(id);
            }, { signal: this.getBindSignal() });
        });

        root.querySelectorAll<HTMLButtonElement>('[data-place-focus]').forEach(btn => {
            btn.addEventListener('click', () => {
                const id = btn.dataset.placeFocus;
                if (!id) return;
                this._focusedPlaceId = id;
                if (typeof window !== 'undefined' && window.innerWidth <= 900 && !this._isMobileMapMode) {
                    this._isMobileMapMode = true;
                    this.renderView(undefined, false, 'none');
                    requestAnimationFrame(() => { this.syncMapElement(); this.querySelector<TripMapElement>('#el-trip-map')?.focusPlace(id); });
                } else {
                    root.querySelectorAll<HTMLElement>('.tp-place-row').forEach(row => {
                        row.classList.toggle('is-focused', row.querySelector<HTMLElement>('[data-place-focus]')?.dataset.placeFocus === id);
                    });
                    root.querySelector<TripMapElement>('tp-trip-map')?.focusPlace(id);
                }
                void this.enrichPlaceAddress(id);
                void enrichSinglePlaceImage(this, id);
            }, { signal: this.getBindSignal() });
        });

        root.querySelector<TripMapElement>('tp-trip-map')?.addEventListener('tp:place-focus', e => {
            const placeId = (e as CustomEvent<string | null>).detail || null;
            this._focusedPlaceId = placeId;
            root.querySelectorAll<HTMLElement>('.tp-place-row').forEach(row => {
                const rowBtn = row.querySelector<HTMLElement>('[data-place-focus]');
                row.classList.toggle('is-focused', Boolean(placeId) && rowBtn?.dataset.placeFocus === placeId);
            });
            if (placeId) {
                void this.enrichPlaceAddress(placeId);
                void enrichSinglePlaceImage(this, placeId);
            }
        }, { signal: this.getBindSignal() });

        root.querySelector('#btn-map-optimize')?.addEventListener('click', () => {
            if (!this._plan) return;
            this._focusedPlaceId = null;
            this._tripMapView = null;
            this.syncPlacesAndItinerary(this.getPlaces());
            this.renderView('#btn-map-optimize');
            showToast(t('toast.routeOptimized'), 'success');
        }, { signal: this.getBindSignal() });

        root.querySelector('#btn-map-apply')?.addEventListener('click', () => {
            if (!this._plan) return;
            this.syncPlacesAndItinerary(this.getPlaces());
            this._isMobileMapMode = false;
            this.dispatchEvent(new CustomEvent('tp:open-timeline-view', {
                bubbles: true,
                detail: { activeDay: this._mapDay }
            }));
            this.renderView();
            showToast(t('toast.routeApplied'), 'success');
        }, { signal: this.getBindSignal() });
    }

    bindBudgetCheckboxes(this: ItineraryViewElement): void {
        const root = this.getBindRoot();
        root.querySelectorAll<HTMLInputElement>('[data-check-id]').forEach(input => {
            input.addEventListener('change', () => {
                if (!this._plan) return;
                const id = input.dataset.checkId;
                const updated: TripPlan = {
                    ...this._plan,
                    updatedAt: new Date().toISOString(),
                    checklist: this._plan.checklist.map(item =>
                        item.id === id ? { ...item, done: input.checked } : item
                    )
                };
                this.persistPlan(updated, ['budget']);
                this.renderView(`[data-check-id="${id}"]`, false, ['budget']);
            }, { signal: this.getBindSignal() });
        });
    }

    saveCurrentPlan(this: ItineraryViewElement): void {
        if (!this._plan) return;
        this.querySelectorAll<HTMLDetailsElement>('.tp-more-menu[open]').forEach(d => { d.open = false; });
        const prev = this._plan;
        const planToSave = this.mergeInlineInputsIntoPlan(prev);
        this._plan = planToSave;
        const hasDisplayChanged = planToSave.budget.totalVnd !== prev.budget.totalVnd || planToSave.request.days !== prev.request.days || planToSave.request.adults !== prev.request.adults || planToSave.request.children !== prev.request.children || planToSave.request.departDate !== prev.request.departDate || planToSave.request.returnDate !== prev.request.returnDate || planToSave.request.origin !== prev.request.origin || planToSave.request.destination !== prev.request.destination;
        if (hasDisplayChanged) this.renderView();
        this.dispatchEvent(new CustomEvent('tp:save-plan', { bubbles: true, detail: planToSave }));
    }

    public async runTripToolAction(this: ItineraryViewElement, action: TripToolAction): Promise<void> {
        if (!this._plan) return;
        if (action === 'trip-edit') {
            this._isEditingTripBar = !this._isEditingTripBar;
            this.renderView();
            this.invalidateVisibleMaps();
            if (this._isEditingTripBar) {
                requestAnimationFrame(() => {
                    this.querySelector<HTMLElement>('.tp-hero-card')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                });
            }
            return;
        }
        if (action === 'trip-save') {
            this.saveCurrentPlan();
            return;
        }
        if (action === 'trip-copy-md') {
            await copyToClipboard(exportPlanToMarkdown(this._plan), {
                successMsg: t('toast.copiedMd'),
                errorMsg: t('toast.copyFailed')
            });
            return;
        }
        if (action === 'trip-visa-pdf') {
            try {
                const picked = this._plan.hotels.filter(h => h.selected);
                for (const h of picked.slice(0, 2)) await this.enrichHotelAddress(h.id);
                if (!this._plan) return;
                const { openVisaPdfPreview } = await import('../visa-export.lazy');
                openVisaPdfPreview(this._plan);
            } catch {
                showToast(t('visa.toastExportFailed'), 'error');
            }
            return;
        }
        if (action === 'trip-visa-docx') {
            try {
                const picked = this._plan.hotels.filter(h => h.selected);
                for (const h of picked.slice(0, 2)) await this.enrichHotelAddress(h.id);
                if (!this._plan) return;
                const { downloadVisaDocx } = await import('../visa-export.lazy');
                downloadVisaDocx(this._plan);
            } catch {
                showToast(t('visa.toastExportFailed'), 'error');
            }
            return;
        }
        if (action === 'trip-offline-pkg') {
            showToast(t('io.offlinePackSaving'), 'info');
            try {
                const { downloadTripOfflinePackage } = await import('../../../../services/offline-package.service');
                const summary = await downloadTripOfflinePackage(this._plan);
                showToast(
                    `${t('io.offlinePackSaved')} (${summary.imageCount} img, ${summary.tileCount} tiles, ${summary.routeStopCount} stops)`,
                    'success'
                );
            } catch {
                showToast(t('io.offlinePackFailed'), 'error');
            }
            return;
        }
        if (action === 'trip-gsheet') {
            const bytes = buildGoogleSheetXlsx(this._plan, currentLang());
            const blob = new Blob([bytes.buffer as ArrayBuffer], {
                type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
            });
            const url = URL.createObjectURL(blob);
            const downloadAnchorElement = document.createElement('a');
            downloadAnchorElement.href = url;
            downloadAnchorElement.download = `du-hi-${this._plan.request.departDate || 'sheet'}.xlsx`;
            downloadAnchorElement.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            const tsv = buildGoogleSheetsTsv(this._plan, currentLang());
            void copyToClipboard(tsv);
            window.open('https://sheets.new', '_blank', 'noopener,noreferrer');
            showToast(t('toast.openedGSheets'), 'success');
            return;
        }
        if (action === 'trip-export-json') {
            const json = serializeSingleTripExport(this._plan);
            const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const downloadAnchorElement = document.createElement('a');
            downloadAnchorElement.href = url;
            downloadAnchorElement.download = `trip-${this._plan.request.departDate || 'plan'}.json`;
            downloadAnchorElement.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            showToast(t('toast.exportedJson'), 'success');
            return;
        }
        if (action === 'trip-print') {
            window.print();
        }
    }

    bindExport(this: ItineraryViewElement): void {
        this.querySelectorAll<HTMLButtonElement>('[data-res-action="md"]').forEach(btn => {
            btn.addEventListener('click', () => { void this.runTripToolAction('trip-copy-md'); }, { signal: this.getBindSignal() });
        });
        this.querySelector('#btn-res-visa-pdf')?.addEventListener('click', () => { void this.runTripToolAction('trip-visa-pdf'); }, { signal: this.getBindSignal() });
        this.querySelector('#btn-res-visa-docx')?.addEventListener('click', () => { void this.runTripToolAction('trip-visa-docx'); }, { signal: this.getBindSignal() });
        this.querySelector('#btn-res-offline-pkg')?.addEventListener('click', () => { void this.runTripToolAction('trip-offline-pkg'); }, { signal: this.getBindSignal() });
        this.querySelector('#btn-res-gsheet')?.addEventListener('click', () => { void this.runTripToolAction('trip-gsheet'); }, { signal: this.getBindSignal() });
        this.querySelectorAll<HTMLButtonElement>('[data-res-action="json"]').forEach(btn => {
            btn.addEventListener('click', () => { void this.runTripToolAction('trip-export-json'); }, { signal: this.getBindSignal() });
        });
        this.querySelectorAll<HTMLButtonElement>('[data-res-action="print"]').forEach(btn => {
            btn.addEventListener('click', () => { void this.runTripToolAction('trip-print'); }, { signal: this.getBindSignal() });
        });
    }
}
