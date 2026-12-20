import { escapeHtml, formatDateDdMmYyyy, t } from '../core';
import type { TripPlan } from '../core';

export function askDuplicateTripAction(dup: TripPlan): Promise<'overwrite' | 'new' | 'cancel'> {
    return new Promise(resolve => {
        const dialog = document.createElement('dialog');
        dialog.className = 'tp-dup-dialog';
        dialog.setAttribute('aria-labelledby', 'tp-dup-title');
        const routeText = `${dup.request.origin} → ${dup.request.destination}`;
        const dateText = `${formatDateDdMmYyyy(dup.request.departDate)} — ${formatDateDdMmYyyy(dup.request.returnDate)}`;
        dialog.innerHTML = `
            <h3 id="tp-dup-title" class="tp-dup-title">${escapeHtml(t('dup.title'))}</h3>
            <p class="tp-dup-desc">${escapeHtml(t('dup.desc'))}</p>
            <div class="tp-dup-meta">
                <strong>${escapeHtml(routeText)}</strong>
                <span class="tp-muted tp-mono">${escapeHtml(dateText)}</span>
            </div>
            <div class="tp-dup-actions">
                <button type="button" class="btn btn-sm" data-dup-act="cancel">${escapeHtml(t('dup.cancel'))}</button>
                <button type="button" class="btn btn-sm" data-dup-act="new">${escapeHtml(t('dup.createNew'))}</button>
                <button type="button" class="btn btn-sm btn-accent" data-dup-act="overwrite">${escapeHtml(t('dup.overwrite'))}</button>
            </div>
        `;
        let settled = false;
        const finish = (choice: 'overwrite' | 'new' | 'cancel') => {
            if (settled) return;
            settled = true;
            if (dialog.open) dialog.close();
            dialog.remove();
            resolve(choice);
        };
        dialog.addEventListener('cancel', ev => {
            ev.preventDefault();
            finish('cancel');
        });
        dialog.addEventListener('click', ev => {
            if (ev.target === dialog) finish('cancel');
        });
        dialog.querySelectorAll<HTMLButtonElement>('[data-dup-act]').forEach(btn => {
            btn.addEventListener('click', () => {
                const act = btn.dataset.dupAct as 'overwrite' | 'new' | 'cancel';
                finish(act || 'cancel');
            });
        });
        document.body.appendChild(dialog);
        if (typeof dialog.showModal === 'function') {
            dialog.showModal();
        } else {
            dialog.setAttribute('open', 'true');
        }
    });
}
