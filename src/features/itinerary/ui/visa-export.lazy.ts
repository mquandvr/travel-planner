import { currentLang, t } from '../../../core';
import type { TripPlan } from '../../../core';
import { showToast } from '../../notifications';
import {
    buildVisaDocumentTitle,
    buildVisaFileSlug,
    buildVisaItineraryDoc,
    type VisaApplicantInfo,
    type VisaLangMode
} from '../domain/visa-export.helper';
import { buildVisaDocxBytes } from '../domain/docx-writer';
import { renderVisaPreviewDialogMarkup, renderVisaSheetMarkup } from './renderers/visa-print.renderer';

const DIALOG_ID = 'tp-visa-preview-dialog';

export function downloadVisaDocx(
    plan: TripPlan,
    langMode: VisaLangMode = currentLang() === 'en' ? 'en' : 'bilingual',
    applicant: VisaApplicantInfo = {}
): void {
    const bytes = buildVisaDocxBytes(plan, langMode, applicant);
    const blob = new Blob([bytes.buffer as ArrayBuffer], {
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    });
    const url = URL.createObjectURL(blob);
    const downloadAnchorElement = document.createElement('a');
    downloadAnchorElement.href = url;
    downloadAnchorElement.download = `${buildVisaFileSlug(plan)}.docx`;
    downloadAnchorElement.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    showToast(t('visa.toastDocxReady'), 'success');
}

export function openVisaPdfPreview(plan: TripPlan): void {
    let dialogDialog = document.getElementById(DIALOG_ID) as HTMLDialogElement | null;
    if (!dialogDialog) {
        dialogDialog = document.createElement('dialog');
        dialogDialog.id = DIALOG_ID;
        dialogDialog.className = 'tp-visa-dialog';
        dialogDialog.setAttribute('aria-labelledby', 'tp-visa-dialog-title');
        document.body.appendChild(dialogDialog);
    }

    let langMode: VisaLangMode = currentLang() === 'en' ? 'en' : 'bilingual';
    const applicant: VisaApplicantInfo = { fullName: '', passportNumber: '', contact: '' };

    const syncApplicantFromDom = () => {
        if (!dialogDialog) return;
        const nameEl = dialogDialog.querySelector<HTMLInputElement>('[data-visa-field="fullName"]');
        const passEl = dialogDialog.querySelector<HTMLInputElement>('[data-visa-field="passportNumber"]');
        const contactEl = dialogDialog.querySelector<HTMLInputElement>('[data-visa-field="contact"]');
        if (nameEl) applicant.fullName = nameEl.value;
        if (passEl) applicant.passportNumber = passEl.value;
        if (contactEl) applicant.contact = contactEl.value;
    };

    const bindSheetInputs = () => {
        if (!dialogDialog) return;
        dialogDialog.querySelectorAll<HTMLInputElement>('[data-visa-field]').forEach(input => {
            input.addEventListener('input', () => {
                const key = input.dataset.visaField as keyof VisaApplicantInfo | undefined;
                if (key) applicant[key] = input.value;
                if (key === 'fullName') {
                    const signHint = dialogDialog?.querySelector('#tp-visa-sign-name');
                    if (signHint) signHint.textContent = input.value.trim() || '(Sign & Print Full Name)';
                }
            });
        });
    };

    const handleCloseVisaDialog = () => {
        document.body.classList.remove('tp-printing-visa');
        if (dialogDialog?.open) dialogDialog.close();
    };

    const renderDialog = () => {
        if (!dialogDialog) return;
        const doc = buildVisaItineraryDoc(plan, langMode, applicant);
        dialogDialog.innerHTML = renderVisaPreviewDialogMarkup(doc);

        dialogDialog.querySelectorAll<HTMLButtonElement>('[data-visa-lang]').forEach(btn => {
            btn.addEventListener('click', () => {
                syncApplicantFromDom();
                const next = btn.dataset.visaLang as VisaLangMode | undefined;
                if (!next || next === langMode) return;
                langMode = next;
                const hostElement = dialogDialog?.querySelector('#tp-visa-sheet-host');
                if (hostElement) {
                    hostElement.innerHTML = renderVisaSheetMarkup(buildVisaItineraryDoc(plan, langMode, applicant));
                    bindSheetInputs();
                }
                dialogDialog?.querySelectorAll<HTMLButtonElement>('[data-visa-lang]').forEach(b => {
                    b.classList.toggle('btn-accent', b.dataset.visaLang === langMode);
                });
            });
        });

        dialogDialog.querySelector('#btn-visa-print-now')?.addEventListener('click', () => {
            syncApplicantFromDom();
            document.body.classList.add('tp-printing-visa');
            const prevTitle = document.title;
            const pdfTitle = buildVisaDocumentTitle(plan);
            document.title = pdfTitle;
            let isRestored = false;
            const handleAfterPrint = () => {
                if (isRestored) return;
                isRestored = true;
                if (document.title === pdfTitle) document.title = prevTitle;
                window.removeEventListener('afterprint', handleAfterPrint);
            };
            window.addEventListener('afterprint', handleAfterPrint);
            window.print();
            setTimeout(handleAfterPrint, 3000);
        });

        dialogDialog.querySelector('#btn-visa-download-docx')?.addEventListener('click', () => {
            syncApplicantFromDom();
            downloadVisaDocx(plan, langMode, applicant);
        });

        dialogDialog.querySelector('#btn-visa-close')?.addEventListener('click', handleCloseVisaDialog);
        bindSheetInputs();
    };

    dialogDialog.oncancel = e => {
        e.preventDefault();
        handleCloseVisaDialog();
    };
    dialogDialog.onclick = e => {
        if (e.target === dialogDialog) handleCloseVisaDialog();
    };

    renderDialog();
    document.body.classList.add('tp-printing-visa');
    if (!dialogDialog.open) dialogDialog.showModal();
    dialogDialog.querySelector<HTMLButtonElement>('#btn-visa-print-now')?.focus();
}
