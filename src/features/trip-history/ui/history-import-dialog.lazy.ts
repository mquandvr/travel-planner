import { copyButtonWithFeedback, openModalDialogWithScrollLock, releaseModalScrollLock } from '../../../common';
import { currentLang, t } from '../../../core';
import { showToast } from '../../notifications';
import { MAX_HISTORY_IMPORT_BYTES, parseImportedTrips } from '../domain/data-transfer';
import { buildAiItineraryPrompt } from '../domain/ai-prompt.helper';
import { parseCsvTextToTripPreview, parseSpreadsheetToTripPreview } from '../domain/spreadsheet-to-trip.mapper';
import { buildTemplateCsvUtf8Bom, buildTemplateXlsxBytes } from '../domain/trip-template.helper';
import { parseXlsxBuffer } from '../domain/xlsx-reader';
import {
    renderHistoryImportDialogMarkup,
    type HistoryImportDialogState,
    type HistoryImportTab
} from './history-import-dialog.renderer';

function triggerDownloadBlob(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
}

export function openHistoryImportDialog(hostEl: HTMLElement): void {
    const existing = hostEl.querySelector<HTMLDialogElement>('#tp-hist-import-dialog');
    if (existing) {
        releaseModalScrollLock(existing);
        if (existing.open) existing.close();
        existing.remove();
    }

    const isEn = currentLang() === 'en';
    const state: HistoryImportDialogState = {
        activeTab: 'import',
        pasteText: '',
        preview: null,
        errorText: '',
        aiInput: {
            origin: isEn ? 'Ho Chi Minh City' : 'TP. Hồ Chí Minh',
            cities: isEn ? 'Shanghai, Suzhou, Hangzhou' : 'Thượng Hải, Tô Châu, Hàng Châu',
            departDate: '2027-02-07',
            returnDate: '2027-02-13',
            guests: 2,
            styleNotes: ''
        },
        aiPasteText: ''
    };

    const mountWrap = document.createElement('div');
    mountWrap.innerHTML = renderHistoryImportDialogMarkup(state).trim();
    const dlg = mountWrap.firstElementChild as HTMLDialogElement | null;
    if (!dlg) return;
    hostEl.appendChild(dlg);

    const closeDialog = () => {
        releaseModalScrollLock(dlg);
        if (dlg.open) dlg.close();
        dlg.remove();
    };

    const rerenderBody = () => {
        const tmp = document.createElement('div');
        tmp.innerHTML = renderHistoryImportDialogMarkup(state).trim();
        const nextShell = tmp.querySelector('.tp-imp-dlg-shell');
        const curShell = dlg.querySelector('.tp-imp-dlg-shell');
        if (nextShell && curShell) curShell.innerHTML = nextShell.innerHTML;
        bindEvents();
    };

    const handleFileSelect = async (file: File) => {
        state.errorText = '';
        state.preview = null;
        if (file.size > MAX_HISTORY_IMPORT_BYTES * 2) {
            state.errorText = t('io.errFileTooLarge');
            rerenderBody();
            return;
        }
        const lower = file.name.toLowerCase();
        if (lower.endsWith('.json')) {
            const parsed = parseImportedTrips(await file.text());
            if (!parsed.isOk || parsed.trips.length === 0) {
                state.errorText = t(parsed.errorKey || 'io.errInvalidJson');
                rerenderBody();
                return;
            }
            hostEl.dispatchEvent(new CustomEvent('tp:import-trips', { bubbles: true, detail: parsed.trips }));
            closeDialog();
            return;
        }
        if (lower.endsWith('.csv') || lower.endsWith('.tsv') || lower.endsWith('.txt')) {
            const res = parseCsvTextToTripPreview(await file.text(), currentLang(), file.name);
            if (!res.isOk || !res.preview) {
                state.errorText = t(res.errorKey || 'io.errParseSpreadsheet');
            } else {
                state.preview = res.preview;
            }
            rerenderBody();
            return;
        }
        const bytes = new Uint8Array(await file.arrayBuffer());
        const readRes = await parseXlsxBuffer(bytes);
        if (!readRes.isOk) {
            state.errorText = t(readRes.errorKey || 'io.errParseSpreadsheet');
            rerenderBody();
            return;
        }
        const mapped = parseSpreadsheetToTripPreview(readRes.sheets, currentLang(), file.name);
        if (!mapped.isOk || !mapped.preview) {
            state.errorText = t(mapped.errorKey || 'io.errParseSpreadsheet');
        } else {
            state.preview = mapped.preview;
        }
        rerenderBody();
    };

    const syncAiPromptPreview = () => {
        const promptArea = dlg.querySelector<HTMLTextAreaElement>('#tp-ai-prompt-out');
        if (promptArea) promptArea.value = buildAiItineraryPrompt(state.aiInput, currentLang());
    };

    const bindEvents = () => {
        dlg.querySelector('#btn-imp-dlg-close')?.addEventListener('click', closeDialog);
        dlg.querySelectorAll<HTMLButtonElement>('[data-imp-tab]').forEach(btn => {
            btn.addEventListener('click', () => {
                const next = (btn.dataset.impTab || 'import') as HistoryImportTab;
                if (next !== state.activeTab) {
                    state.activeTab = next;
                    state.errorText = '';
                    rerenderBody();
                }
            });
        });

        const fileInput = dlg.querySelector<HTMLInputElement>('#tp-imp-spreadsheet-file');
        dlg.querySelector('#btn-imp-pick-file')?.addEventListener('click', () => fileInput?.click());
        fileInput?.addEventListener('change', () => {
            const file = fileInput.files?.[0];
            fileInput.value = '';
            if (file) void handleFileSelect(file);
        });

        const pasteEl = dlg.querySelector<HTMLTextAreaElement>('#tp-imp-paste-text');
        pasteEl?.addEventListener('input', () => { state.pasteText = pasteEl.value; });
        dlg.querySelector('#btn-imp-parse-paste')?.addEventListener('click', () => {
            state.errorText = '';
            const res = parseCsvTextToTripPreview(state.pasteText, currentLang());
            if (!res.isOk || !res.preview) {
                state.preview = null;
                state.errorText = t(res.errorKey || 'io.errParseSpreadsheet');
            } else {
                state.preview = res.preview;
            }
            rerenderBody();
        });

        dlg.querySelector('#btn-imp-confirm-save')?.addEventListener('click', () => {
            if (!state.preview) return;
            hostEl.dispatchEvent(new CustomEvent('tp:import-trips', { bubbles: true, detail: [state.preview.trip] }));
            closeDialog();
        });

        dlg.querySelector('#btn-imp-dl-xlsx')?.addEventListener('click', () => {
            const bytes = buildTemplateXlsxBytes(currentLang());
            const copy = new Uint8Array(bytes.byteLength);
            copy.set(bytes);
            triggerDownloadBlob(
                new Blob([copy], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
                'Travel_Planner_Template_5Sheets.xlsx'
            );
            showToast(t('io.tplDownloadedToast'), 'success');
        });

        dlg.querySelector('#btn-imp-dl-csv')?.addEventListener('click', () => {
            const csv = buildTemplateCsvUtf8Bom(currentLang());
            triggerDownloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), 'Travel_Planner_Template_UTF8.csv');
            showToast(t('io.tplDownloadedToast'), 'success');
        });

        const bindAiField = (id: string, onVal: (v: string) => void) => {
            const el = dlg.querySelector<HTMLInputElement>(id);
            el?.addEventListener('input', () => { onVal(el.value); syncAiPromptPreview(); });
        };
        bindAiField('#tp-ai-origin', v => { state.aiInput.origin = v; });
        bindAiField('#tp-ai-cities', v => { state.aiInput.cities = v; });
        bindAiField('#tp-ai-depart', v => { state.aiInput.departDate = v; });
        bindAiField('#tp-ai-return', v => { state.aiInput.returnDate = v; });
        bindAiField('#tp-ai-guests', v => { state.aiInput.guests = Math.max(1, Number(v) || 2); });
        bindAiField('#tp-ai-style', v => { state.aiInput.styleNotes = v; });

        const copyBtn = dlg.querySelector<HTMLButtonElement>('#btn-imp-copy-prompt');
        copyBtn?.addEventListener('click', () => {
            const text = buildAiItineraryPrompt(state.aiInput, currentLang());
            void copyButtonWithFeedback(copyBtn, {
                text,
                copiedLabel: t('res.copiedShort'),
                defaultLabel: t('io.aiCopyPromptBtn'),
                resetMs: 2000
            });
        });

        const aiPasteEl = dlg.querySelector<HTMLTextAreaElement>('#tp-ai-paste-result');
        aiPasteEl?.addEventListener('input', () => { state.aiPasteText = aiPasteEl.value; });
        dlg.querySelector('#btn-imp-parse-ai')?.addEventListener('click', () => {
            state.errorText = '';
            const res = parseCsvTextToTripPreview(state.aiPasteText, currentLang());
            if (!res.isOk || !res.preview) {
                state.preview = null;
                state.errorText = t(res.errorKey || 'io.errParseSpreadsheet');
            } else {
                state.preview = res.preview;
            }
            rerenderBody();
        });
    };

    dlg.addEventListener('cancel', ev => { ev.preventDefault(); closeDialog(); });
    dlg.addEventListener('click', ev => { if (ev.target === dlg) closeDialog(); });
    bindEvents();
    openModalDialogWithScrollLock(dlg, { scrollContainerSelector: '.tp-imp-dlg-body' });
}
