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
    const a = document.createElement('a');
    a.href = url;
    a.download = `${buildVisaFileSlug(plan)}.docx`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    showToast(t('visa.toastDocxReady'), 'success');
}

export function openVisaPdfPreview(plan: TripPlan): void {
    let dialog = document.getElementById(DIALOG_ID) as HTMLDialogElement | null;
    if (!dialog) {
        dialog = document.createElement('dialog');
        dialog.id = DIALOG_ID;
        dialog.className = 'tp-visa-dialog';
        dialog.setAttribute('aria-labelledby', 'tp-visa-dialog-title');
        document.body.appendChild(dialog);
    }

    let langMode: VisaLangMode = currentLang() === 'en' ? 'en' : 'bilingual';
    const applicant: VisaApplicantInfo = { fullName: '', passportNumber: '', contact: '' };

    const syncApplicantFromDom = () => {
        if (!dialog) return;
        const nameEl = dialog.querySelector<HTMLInputElement>('[data-visa-field="fullName"]');
        const passEl = dialog.querySelector<HTMLInputElement>('[data-visa-field="passportNumber"]');
        const contactEl = dialog.querySelector<HTMLInputElement>('[data-visa-field="contact"]');
        if (nameEl) applicant.fullName = nameEl.value;
        if (passEl) applicant.passportNumber = passEl.value;
        if (contactEl) applicant.contact = contactEl.value;
    };

    const bindSheetInputs = () => {
        if (!dialog) return;
        dialog.querySelectorAll<HTMLInputElement>('[data-visa-field]').forEach(input => {
            input.addEventListener('input', () => {
                const key = input.dataset.visaField as keyof VisaApplicantInfo | undefined;
                if (key) applicant[key] = input.value;
                if (key === 'fullName') {
                    const signHint = dialog?.querySelector('#tp-visa-sign-name');
                    if (signHint) signHint.textContent = input.value.trim() || '(Sign & Print Full Name)';
                }
            });
        });
    };

    const cleanupAndClose = () => {
        document.body.classList.remove('tp-printing-visa');
        if (dialog?.open) dialog.close();
    };

    const renderDialog = () => {
        if (!dialog) return;
        const doc = buildVisaItineraryDoc(plan, langMode, applicant);
        dialog.innerHTML = renderVisaPreviewDialogMarkup(doc);

        dialog.querySelectorAll<HTMLButtonElement>('[data-visa-lang]').forEach(btn => {
            btn.addEventListener('click', () => {
                syncApplicantFromDom();
                const next = btn.dataset.visaLang as VisaLangMode | undefined;
                if (!next || next === langMode) return;
                langMode = next;
                const host = dialog?.querySelector('#tp-visa-sheet-host');
                if (host) {
                    host.innerHTML = renderVisaSheetMarkup(buildVisaItineraryDoc(plan, langMode, applicant));
                    bindSheetInputs();
                }
                dialog?.querySelectorAll<HTMLButtonElement>('[data-visa-lang]').forEach(b => {
                    b.classList.toggle('btn-accent', b.dataset.visaLang === langMode);
                });
            });
        });

        dialog.querySelector('#btn-visa-print-now')?.addEventListener('click', () => {
            syncApplicantFromDom();
            document.body.classList.add('tp-printing-visa');
            const prevTitle = document.title;
            const pdfTitle = buildVisaDocumentTitle(plan);
            document.title = pdfTitle;
            let restored = false;
            const restoreTitle = () => {
                if (restored) return;
                restored = true;
                if (document.title === pdfTitle) document.title = prevTitle;
                window.removeEventListener('afterprint', restoreTitle);
            };
            window.addEventListener('afterprint', restoreTitle);
            window.print();
            setTimeout(restoreTitle, 3000);
        });

        dialog.querySelector('#btn-visa-download-docx')?.addEventListener('click', () => {
            syncApplicantFromDom();
            downloadVisaDocx(plan, langMode, applicant);
        });

        dialog.querySelector('#btn-visa-close')?.addEventListener('click', cleanupAndClose);
        bindSheetInputs();
    };

    dialog.oncancel = e => {
        e.preventDefault();
        cleanupAndClose();
    };
    dialog.onclick = e => {
        if (e.target === dialog) cleanupAndClose();
    };

    renderDialog();
    document.body.classList.add('tp-printing-visa');
    if (!dialog.open) dialog.showModal();
    dialog.querySelector<HTMLButtonElement>('#btn-visa-print-now')?.focus();
}
