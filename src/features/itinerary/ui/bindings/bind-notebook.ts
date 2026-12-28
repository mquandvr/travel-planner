import { copyButtonWithFeedback } from '../../../../common';
import { currentLang, t } from '../../../../core';
import {
    MAX_IMPORT_JSON_CHARS, buildBilingualJsonPrompt, buildResearchPrompt, buildSampleJsonSchema,
    hasBinaryContent, renderNotebookValidationMarkup,
    validateAndSanitizeNotebookJson, validateImportFileMeta,
    type NotebookDetailLevel, type NotebookImportMode, type NotebookModalTab,
    type NotebookProgressDefaultMode, type NotebookScope
} from '../../../notebook-bridge';
import { loadUiPreferences } from '../../../../core/ui/ui-preferences.store';
import { showToast } from '../../../notifications';
import { prefersReducedMotion } from '../../../../services/ux.service';
import { runNotebookBackgroundImport } from './bind-notebook-import.helper';
import type { ItineraryViewElement } from '../itinerary-view.element';

const EMPTY_NB_COUNTS = { flights: 0, returnFlights: 0, trains: 0, returnTrains: 0, hotels: 0, foods: 0, activities: 0, itineraryDays: 0, itineraryStops: 0, totalValid: 0, skippedCount: 0 };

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
            detailLevel: this._notebookDetailLevel,
            lang: currentLang()
        };
    }

    openNotebookModal(this: ItineraryViewElement, scope: NotebookScope = 'all'): void {
        if (!this._plan) return;
        this._notebookScope = scope;
        this._notebookProgressDefault = loadUiPreferences().importProgressDefault;
        this._isNotebookOpen = true;
        this._notebookValidation = this._notebookJsonText.trim()
            ? validateAndSanitizeNotebookJson(this._notebookJsonText, scope)
            : null;
        this.renderView('#btn-nb-close', false, 'none');
    }

    closeNotebookModal(this: ItineraryViewElement): void {
        // Closing the dialog keeps any running background hydration active; use the progress Cancel button to abort.
        this._isNotebookOpen = false;
        const finishClose = () => {
            const dlg = this.querySelector<HTMLDialogElement>('#tp-notebook-bridge-dialog');
            if (dlg?.open) dlg.close();
            if (!this._isNotebookOpen) this.renderView(undefined, false, 'none');
        };
        const dialogElement = this.querySelector<HTMLDialogElement>('#tp-notebook-bridge-dialog');
        if (dialogElement?.open && !prefersReducedMotion()) {
            dialogElement.classList.add('is-closing');
            window.setTimeout(finishClose, 180);
            return;
        }
        finishClose();
    }

    syncNotebookValidationDom(this: ItineraryViewElement, errorMessage?: string): void {
        if (errorMessage) {
            this._notebookValidation = { isValid: false, hasStrippedFence: false, errors: [errorMessage], warnings: [], counts: EMPTY_NB_COUNTS, bundle: null };
            showToast(errorMessage, 'error');
        }
        const validationBoxElement = this.querySelector<HTMLElement>('#tp-nb-validation-box');
        if (validationBoxElement) validationBoxElement.innerHTML = renderNotebookValidationMarkup(this._notebookValidation, this._notebookJsonText);
        const applyButtonElement = this.querySelector<HTMLButtonElement>('#btn-nb-import-apply');
        if (applyButtonElement) applyButtonElement.disabled = !this._notebookValidation?.isValid || this._isNotebookHydrating;
    }

    updateNotebookJsonInput(this: ItineraryViewElement, rawText: string, shouldSyncTextarea = false): void {
        if (rawText.length > MAX_IMPORT_JSON_CHARS) { this._notebookJsonText = ''; this.syncNotebookValidationDom(t('nb.errTooManyChars')); return; }
        if (hasBinaryContent(rawText)) { this._notebookJsonText = ''; this.syncNotebookValidationDom(t('nb.errBinaryFile')); return; }
        this._notebookJsonText = rawText;
        this._notebookValidation = rawText.trim() ? validateAndSanitizeNotebookJson(rawText, this._notebookScope) : null;
        if (shouldSyncTextarea) {
            const textareaElement = this.querySelector<HTMLTextAreaElement>('#tp-nb-json-input');
            if (textareaElement) textareaElement.value = rawText;
        }
        this.syncNotebookValidationDom();
    }

    async applyNotebookImport(this: ItineraryViewElement): Promise<void> {
        await runNotebookBackgroundImport(this);
    }

    bindPlacePickerControls(this: ItineraryViewElement): void {
        const root = this.getBindRoot();
        root.querySelectorAll<HTMLButtonElement>('[data-step-subcat]').forEach(btn => {
            btn.addEventListener('click', () => {
                const nextSub = btn.dataset.stepSubcat || 'all';
                if (this._activeTab === 'food') this._foodSubFilter = nextSub as typeof this._foodSubFilter;
                else if (this._activeTab === 'play') this._playSubFilter = nextSub as typeof this._playSubFilter;
                this.renderView(`[data-step-subcat="${nextSub}"]`, false, 'active');
            }, { signal: this.getBindSignal() });
        });

        root.querySelectorAll<HTMLButtonElement>('[data-food-price]').forEach(btn => {
            btn.addEventListener('click', () => {
                const raw = (btn.dataset.foodPrice || 'all') as typeof this._foodPriceFilter;
                this._foodPriceFilter = raw === this._foodPriceFilter ? 'all' : raw;
                this.renderView(`[data-food-price="${raw}"]`, false, 'active');
            }, { signal: this.getBindSignal() });
        });

        root.querySelectorAll<HTMLButtonElement>('[data-play-free]').forEach(btn => {
            btn.addEventListener('click', () => {
                this._isPlayFreeOnly = btn.dataset.playFree === '1';
                this.renderView('[data-play-free]', false, 'active');
            }, { signal: this.getBindSignal() });
        });

        root.querySelector<HTMLSelectElement>('#tp-place-sort')?.addEventListener('change', e => {
            const val = (e.target as HTMLSelectElement).value as typeof this._placeSort;
            this._placeSort = val || 'recommended';
            this.renderView('#tp-place-sort', false, 'active');
        }, { signal: this.getBindSignal() });

        root.querySelectorAll<HTMLButtonElement>('[data-place-pick]').forEach(btn => {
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
            }, { signal: this.getBindSignal() });
        });
    }

    bindNotebookDialogEvents(this: ItineraryViewElement): void {
        const root = this.getBindRoot();
        const dialogElement = root.querySelector<HTMLDialogElement>('#tp-notebook-bridge-dialog');
        if (!dialogElement) return;

        dialogElement.addEventListener('cancel', e => {
            e.preventDefault();
            this.closeNotebookModal();
        }, { signal: this.getBindSignal() });
        dialogElement.addEventListener('tp:fs-close', () => this.closeNotebookModal(), { signal: this.getBindSignal() });
        dialogElement.addEventListener('click', e => {
            if (e.target === dialogElement) this.closeNotebookModal();
        }, { signal: this.getBindSignal() });
        root.querySelector('#btn-nb-close')?.addEventListener('click', () => this.closeNotebookModal(), { signal: this.getBindSignal() });
        root.querySelector('#btn-nb-cancel')?.addEventListener('click', () => this.closeNotebookModal(), { signal: this.getBindSignal() });

        root.querySelectorAll<HTMLButtonElement>('[data-nb-scope]').forEach(btn => {
            btn.addEventListener('click', () => {
                const nextScope = (btn.dataset.nbScope || 'all') as NotebookScope;
                this._notebookScope = nextScope;
                if (this._notebookJsonText.trim()) {
                    this._notebookValidation = validateAndSanitizeNotebookJson(this._notebookJsonText, nextScope);
                }
                this.renderView(`[data-nb-scope="${nextScope}"]`, false, 'none');
            }, { signal: this.getBindSignal() });
        });

        root.querySelectorAll<HTMLButtonElement>('[data-nb-detail]').forEach(btn => {
            btn.addEventListener('click', () => {
                const nextDetail = (btn.dataset.nbDetail || 'full') as NotebookDetailLevel;
                this._notebookDetailLevel = nextDetail;
                this.renderView(`[data-nb-detail="${nextDetail}"]`, false, 'none');
            }, { signal: this.getBindSignal() });
        });

        root.querySelectorAll<HTMLButtonElement>('[data-nb-tab]').forEach(btn => {
            btn.addEventListener('click', () => {
                const nextTab = (btn.dataset.nbTab || 'research') as NotebookModalTab;
                this._notebookTab = nextTab;
                this.renderView(`[data-nb-tab="${nextTab}"]`, false, 'none');
            }, { signal: this.getBindSignal() });
        });

        const bindCopyBtn = (
            selector: string,
            getText: () => string,
            defaultKey: string,
            copiedKey: string,
            toastKey: string
        ) => {
            const btn = root.querySelector<HTMLButtonElement>(selector);
            if (!btn) return;
            btn.addEventListener('click', () => {
                const successMsg = t(toastKey);
                copyButtonWithFeedback(btn, {
                    text: getText(),
                    labelSelector: '.tp-nb-copy-lbl',
                    defaultLabel: t(defaultKey),
                    copiedLabel: t(copiedKey),
                    successMsg,
                    resetMs: 2200,
                    onCopied: () => {
                        const statusEl = dialogElement.querySelector<HTMLElement>('#tp-nb-copy-status');
                        if (statusEl) statusEl.textContent = successMsg;
                    },
                    onReset: () => {
                        const statusEl = dialogElement.querySelector<HTMLElement>('#tp-nb-copy-status');
                        if (statusEl && statusEl.textContent === successMsg) statusEl.textContent = '';
                    }
                });
            }, { signal: this.getBindSignal() });
        };
        bindCopyBtn('#btn-nb-copy-p1', () => buildResearchPrompt(this.getNotebookPromptContext()), 'nb.btnCopyP1', 'nb.btnCopiedP1', 'nb.copiedPrompt1');
        bindCopyBtn('#btn-nb-copy-p2', () => buildBilingualJsonPrompt(this.getNotebookPromptContext()), 'nb.btnCopyP2', 'nb.btnCopiedP2', 'nb.copiedPrompt2');
        bindCopyBtn('#btn-nb-copy-schema', () => buildSampleJsonSchema(this._notebookScope), 'nb.btnCopySchema', 'nb.btnCopiedSchema', 'nb.copiedSchema');
        root.querySelector('#btn-nb-toggle-sample')?.addEventListener('click', () => {
            this._isNotebookSampleVisible = !this._isNotebookSampleVisible;
            this.renderView('#btn-nb-toggle-sample', false, 'none');
        }, { signal: this.getBindSignal() });
        root.querySelector<HTMLTextAreaElement>('#tp-nb-json-input')?.addEventListener('input', e => this.updateNotebookJsonInput((e.target as HTMLTextAreaElement).value), { signal: this.getBindSignal() });
        root.querySelector('#btn-nb-clear-json')?.addEventListener('click', () => this.updateNotebookJsonInput('', true), { signal: this.getBindSignal() });
        root.querySelector('#btn-nb-paste-clipboard')?.addEventListener('click', async () => {
            try {
                const text = await navigator.clipboard.readText();
                if (!text?.trim()) { showToast(t('nb.toastClipboardEmpty'), 'warn'); return; }
                this.updateNotebookJsonInput(text, true);
            } catch { showToast(t('nb.toastClipboardEmpty'), 'warn'); }
        }, { signal: this.getBindSignal() });

        const fileInputElement = root.querySelector<HTMLInputElement>('#tp-nb-file-input');
        const loadJsonFile = async (file: File | undefined) => {
            if (!file) return;
            const metaCheck = validateImportFileMeta(file);
            if (!metaCheck.isValid) {
                this.syncNotebookValidationDom(t(metaCheck.errorKey || 'nb.toastFileReadError'));
                if (fileInputElement) fileInputElement.value = '';
                return;
            }
            try { this.updateNotebookJsonInput(await file.text(), true); }
            catch { showToast(t('nb.toastFileReadError'), 'error'); }
            finally { if (fileInputElement) fileInputElement.value = ''; }
        };
        fileInputElement?.addEventListener('change', e => void loadJsonFile((e.target as HTMLInputElement).files?.[0]), { signal: this.getBindSignal() });
        const dropzoneElement = root.querySelector<HTMLElement>('#tp-nb-dropzone');
        dropzoneElement?.addEventListener('dragover', e => { e.preventDefault(); dropzoneElement.classList.add('is-dragover'); }, { signal: this.getBindSignal() });
        dropzoneElement?.addEventListener('dragleave', () => dropzoneElement.classList.remove('is-dragover'), { signal: this.getBindSignal() });
        dropzoneElement?.addEventListener('drop', e => { e.preventDefault(); dropzoneElement.classList.remove('is-dragover'); void loadJsonFile(e.dataTransfer?.files?.[0]); }, { signal: this.getBindSignal() });

        root.querySelectorAll<HTMLInputElement>('input[name="nb-import-mode"]').forEach(radio => {
            radio.addEventListener('change', () => {
                if (!radio.checked) return;
                const val = radio.value;
                this._notebookImportMode = (val === 'replace' || val === 'fill_missing' ? val : 'merge') as NotebookImportMode;
            }, { signal: this.getBindSignal() });
        });

        root.querySelectorAll<HTMLInputElement>('input[name="nb-prog-mode"]').forEach(radio => {
            radio.addEventListener('change', () => {
                if (radio.checked) {
                    this._notebookProgressDefault = (radio.value === 'auto_minimize' ? 'auto_minimize' : 'expanded') as NotebookProgressDefaultMode;
                }
            }, { signal: this.getBindSignal() });
        });

        root.querySelector('#btn-nb-import-apply')?.addEventListener('click', () => {
            void this.applyNotebookImport();
        }, { signal: this.getBindSignal() });

        root.querySelector('app-scraper-stage[cancel-event="tp:cancel-notebook-hydrate"]')?.addEventListener('tp:cancel-notebook-hydrate', () => {
            this._notebookHydrateCtrl?.abort();
            this._notebookHydrateCtrl = null;
            this._isNotebookHydrating = false;
            this.renderView('#btn-nb-import-apply', false, 'none');
        }, { signal: this.getBindSignal() });
    }
}
