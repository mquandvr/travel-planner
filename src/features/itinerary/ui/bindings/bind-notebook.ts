import { copyToClipboard } from '../../../../common';
import { currentLang, t } from '../../../../core';
import {
    buildBilingualJsonPrompt, buildResearchPrompt, hydrateNotebookImport,
    renderNotebookValidationMarkup, validateAndSanitizeNotebookJson,
    type NotebookImportMode, type NotebookModalTab, type NotebookScope
} from '../../../notebook-bridge';
import { geocodeDestinationWithNominatim } from '../../infrastructure/osm-destination.service';
import { showToast } from '../../../notifications';
import type { ItineraryViewElement } from '../itinerary-view.element';

export class BindNotebookMethods {
    getNotebookPromptContext(this: ItineraryViewElement) {
        const req = this._plan?.request;
        return {
            origin: req?.origin || '',
            destination: req?.destination || '',
            departDate: req?.departDate || '',
            returnDate: req?.returnDate || '',
            days: Math.max(1, req?.days || 1),
            adults: Math.max(1, req?.adults || 1),
            children: Math.max(0, req?.children || 0),
            scope: this._notebookScope,
            lang: currentLang()
        };
    }

    openNotebookModal(this: ItineraryViewElement, scope: NotebookScope = 'all'): void {
        if (!this._plan) return;
        this._notebookScope = scope;
        this._isNotebookOpen = true;
        this._notebookValidation = this._notebookJsonText.trim()
            ? validateAndSanitizeNotebookJson(this._notebookJsonText, scope)
            : null;
        this.renderView('#btn-nb-close');
    }

    closeNotebookModal(this: ItineraryViewElement): void {
        this._notebookHydrateCtrl?.abort();
        this._notebookHydrateCtrl = null;
        this._isNotebookHydrating = false;
        this._isNotebookOpen = false;
        const dialogElement = this.querySelector<HTMLDialogElement>('#tp-notebook-bridge-dialog');
        if (dialogElement?.open) dialogElement.close();
        this.renderView();
    }

    updateNotebookJsonInput(this: ItineraryViewElement, rawText: string, shouldSyncTextarea = false): void {
        this._notebookJsonText = rawText;
        this._notebookValidation = rawText.trim()
            ? validateAndSanitizeNotebookJson(rawText, this._notebookScope)
            : null;
        if (shouldSyncTextarea) {
            const textareaElement = this.querySelector<HTMLTextAreaElement>('#tp-nb-json-input');
            if (textareaElement) textareaElement.value = rawText;
        }
        const validationBoxElement = this.querySelector<HTMLElement>('#tp-nb-validation-box');
        if (validationBoxElement) {
            validationBoxElement.innerHTML = renderNotebookValidationMarkup(this._notebookValidation, this._notebookJsonText);
        }
        const applyButtonElement = this.querySelector<HTMLButtonElement>('#btn-nb-import-apply');
        if (applyButtonElement) {
            applyButtonElement.disabled = !this._notebookValidation?.isValid || this._isNotebookHydrating;
        }
    }

    async applyNotebookImport(this: ItineraryViewElement): Promise<void> {
        if (!this._plan || this._isNotebookHydrating) return;
        const report = validateAndSanitizeNotebookJson(this._notebookJsonText, this._notebookScope);
        this._notebookValidation = report;
        if (!report.isValid || !report.bundle) {
            this.renderView('#tp-nb-json-input');
            return;
        }
        const startPlanId = this._plan.id;
        const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        this._notebookHydrateCtrl = ctrl;
        this._isNotebookHydrating = true;
        this._notebookProgress = { stage: 'hydrating', percent: 20, message: t('nb.hydratingTitle') };
        this.renderView();

        try {
            const fallbackCenter = this.resolveDestinationCoords();
            const result = await hydrateNotebookImport(
                this._plan,
                report.bundle,
                {
                    mode: this._notebookImportMode,
                    lang: currentLang(),
                    signal: ctrl?.signal,
                    onProgress: prog => {
                        this._notebookProgress = prog;
                    }
                },
                {
                    fallbackCenter: { lat: fallbackCenter.lat, lng: fallbackCenter.lng },
                    geocodeFn: async (query, signal) => {
                        const hit = await geocodeDestinationWithNominatim(query, { lang: currentLang(), signal });
                        return hit ? { lat: hit.lat, lng: hit.lng } : null;
                    },
                    resolveHotelImageFn: async (input, signal) => {
                        const { resolveHotelImageFromWikimedia } = await import('../../../hotel/infrastructure/hotel-wikimedia-image.helper');
                        const res = await resolveHotelImageFromWikimedia(input, { signal });
                        return res?.urls || [];
                    }
                }
            );
            if (!this._plan || this._plan.id !== startPlanId || ctrl?.signal.aborted) return;
            this._hotelCache.resetForDestination(this._hotelDestKey || fallbackCenter.key, result.plan.hotels || []);
            this._plan = result.plan;
            this.recomputeRoutes();
            this._plan = this.recalcFlightHotelBudget(this._plan);
            this.persistPlan(this._plan);
            this._isNotebookHydrating = false;
            this._isNotebookOpen = false;
            this._notebookJsonText = '';
            this._notebookValidation = null;
            this._notebookProgress = null;
            this._notebookHydrateCtrl = null;
            const summary = result.summary;
            const countLabel = `${summary.addedFlights + summary.addedReturnFlights} ${t('nb.unitFlights')}, ${summary.addedHotels} ${t('nb.unitHotels')}, ${summary.addedFoods} ${t('nb.unitFoods')}, ${summary.addedActivities} ${t('nb.unitActivities')}`;
            showToast(
                summary.storeFailures.length > 0 ? t('nb.toastImportPartial') : `${t('nb.toastImported')}: ${countLabel}`,
                summary.storeFailures.length > 0 ? 'warn' : 'success'
            );
            this.renderView();
            this.invalidateVisibleMaps();
        } catch {
            if (!ctrl?.signal.aborted) {
                showToast(t('nb.valErrorTitle'), 'error');
            }
        } finally {
            if (this._notebookHydrateCtrl === ctrl) {
                this._notebookHydrateCtrl = null;
                this._isNotebookHydrating = false;
                if (this._plan && this._plan.id === startPlanId && this._isNotebookOpen) {
                    this.renderView();
                }
            }
        }
    }

    bindNotebookBridge(this: ItineraryViewElement): void {
        this.querySelectorAll<HTMLButtonElement>('[data-open-notebook]').forEach(btn => {
            btn.addEventListener('click', e => {
                e.stopPropagation();
                const scope = (btn.dataset.openNotebook || 'all') as NotebookScope;
                this.openNotebookModal(scope);
            });
        });

        this.querySelectorAll<HTMLButtonElement>('[data-step-subcat]').forEach(btn => {
            btn.addEventListener('click', () => {
                const nextSub = btn.dataset.stepSubcat || 'all';
                if (this._activeTab === 'food') this._foodSubFilter = nextSub as typeof this._foodSubFilter;
                else if (this._activeTab === 'play') this._playSubFilter = nextSub as typeof this._playSubFilter;
                this.renderView(`[data-step-subcat="${nextSub}"]`);
            });
        });

        this.querySelectorAll<HTMLButtonElement>('[data-place-pick]').forEach(btn => {
            btn.addEventListener('click', e => {
                e.stopPropagation();
                if (!this._plan) return;
                const id = btn.dataset.placePick;
                const places = this.getPlaces();
                const target = places.find(p => p.id === id);
                if (!target) return;
                const maxDays = Math.max(1, this._plan.request.days || 1);
                const isNextSelected = !target.selected;
                const nextDays = isNextSelected
                    ? (Array.isArray(target.days) && target.days.length > 0 ? target.days : [Math.min(maxDays, Math.max(1, target.day || 1))])
                    : [];
                const nextPlaces = places.map(p => (p.id === id ? { ...p, selected: isNextSelected, day: nextDays[0] || p.day || 1, days: nextDays } : p));
                this.syncPlacesAndItinerary(nextPlaces);
                this.renderView(`[data-place-pick="${id}"]`);
                if (isNextSelected && id) void this.enrichPlaceAddress(id);
            });
        });

        const dialogElement = this.querySelector<HTMLDialogElement>('#tp-notebook-bridge-dialog');
        if (!dialogElement) return;

        dialogElement.addEventListener('cancel', e => {
            e.preventDefault();
            this.closeNotebookModal();
        });
        dialogElement.addEventListener('click', e => {
            if (e.target === dialogElement) this.closeNotebookModal();
        });
        this.querySelector('#btn-nb-close')?.addEventListener('click', () => this.closeNotebookModal());
        this.querySelector('#btn-nb-cancel')?.addEventListener('click', () => this.closeNotebookModal());

        this.querySelectorAll<HTMLButtonElement>('[data-nb-scope]').forEach(btn => {
            btn.addEventListener('click', () => {
                const nextScope = (btn.dataset.nbScope || 'all') as NotebookScope;
                this._notebookScope = nextScope;
                if (this._notebookJsonText.trim()) {
                    this._notebookValidation = validateAndSanitizeNotebookJson(this._notebookJsonText, nextScope);
                }
                this.renderView(`[data-nb-scope="${nextScope}"]`);
            });
        });

        this.querySelectorAll<HTMLButtonElement>('[data-nb-tab]').forEach(btn => {
            btn.addEventListener('click', () => {
                const nextTab = (btn.dataset.nbTab || 'research') as NotebookModalTab;
                this._notebookTab = nextTab;
                this.renderView(`[data-nb-tab="${nextTab}"]`);
            });
        });

        this.querySelector('#btn-nb-copy-p1')?.addEventListener('click', () => {
            void copyToClipboard(buildResearchPrompt(this.getNotebookPromptContext()), {
                successMsg: t('nb.copiedPrompt1'),
                errorMsg: t('toast.copyFailed')
            });
        });

        this.querySelector('#btn-nb-copy-p2')?.addEventListener('click', () => {
            void copyToClipboard(buildBilingualJsonPrompt(this.getNotebookPromptContext()), {
                successMsg: t('nb.copiedPrompt2'),
                errorMsg: t('toast.copyFailed')
            });
        });

        this.querySelector('#btn-nb-toggle-sample')?.addEventListener('click', () => {
            this._isNotebookSampleVisible = !this._isNotebookSampleVisible;
            this.renderView('#btn-nb-toggle-sample');
        });

        this.querySelector<HTMLTextAreaElement>('#tp-nb-json-input')?.addEventListener('input', e => {
            this.updateNotebookJsonInput((e.target as HTMLTextAreaElement).value);
        });

        this.querySelector('#btn-nb-clear-json')?.addEventListener('click', () => {
            this.updateNotebookJsonInput('', true);
        });

        this.querySelector('#btn-nb-paste-clipboard')?.addEventListener('click', async () => {
            try {
                const text = await navigator.clipboard.readText();
                if (!text || !text.trim()) {
                    showToast(t('nb.toastClipboardEmpty'), 'warn');
                    return;
                }
                this.updateNotebookJsonInput(text, true);
            } catch {
                showToast(t('nb.toastClipboardEmpty'), 'warn');
            }
        });

        const loadJsonFile = async (file: File | undefined) => {
            if (!file) return;
            try {
                const text = await file.text();
                this.updateNotebookJsonInput(text, true);
            } catch {
                showToast(t('nb.toastFileReadError'), 'error');
            }
        };

        this.querySelector<HTMLInputElement>('#tp-nb-file-input')?.addEventListener('change', e => {
            const file = (e.target as HTMLInputElement).files?.[0];
            void loadJsonFile(file);
        });

        const dropzoneElement = this.querySelector<HTMLElement>('#tp-nb-dropzone');
        dropzoneElement?.addEventListener('dragover', e => {
            e.preventDefault();
            dropzoneElement.classList.add('is-dragover');
        });
        dropzoneElement?.addEventListener('dragleave', () => {
            dropzoneElement.classList.remove('is-dragover');
        });
        dropzoneElement?.addEventListener('drop', e => {
            e.preventDefault();
            dropzoneElement.classList.remove('is-dragover');
            const file = e.dataTransfer?.files?.[0];
            void loadJsonFile(file);
        });

        this.querySelectorAll<HTMLInputElement>('input[name="nb-import-mode"]').forEach(radio => {
            radio.addEventListener('change', () => {
                if (radio.checked) this._notebookImportMode = radio.value === 'replace' ? 'replace' : 'merge';
            });
        });

        this.querySelector('#btn-nb-import-apply')?.addEventListener('click', () => {
            void this.applyNotebookImport();
        });

        this.querySelector('app-scraper-stage[cancel-event="tp:cancel-notebook-hydrate"]')?.addEventListener('tp:cancel-notebook-hydrate', () => {
            this._notebookHydrateCtrl?.abort();
            this._notebookHydrateCtrl = null;
            this._isNotebookHydrating = false;
            this.renderView('#btn-nb-import-apply');
        });
    }
}
