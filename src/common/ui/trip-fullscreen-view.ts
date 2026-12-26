import { BaseElement, defineElement, escapeHtml } from '../../core';
import { CLOSE_ICON_SVG } from './action-cluster';

export const BACK_ARROW_ICON_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5"/><path d="M12 19l-7-7 7-7"/></svg>';

export interface FullscreenPopoverOptions {
    id: string;
    triggerClass: string;
    triggerHtml: string;
    triggerAriaLabel?: string;
    title: string;
    backLabel: string;
    doneLabel: string;
    bodyHtml: string;
    bodyClass?: string;
    role?: string;
    groupAriaLabel?: string;
}

export interface AdaptiveCloseButtonOptions {
    id: string;
    closeAriaLabel: string;
    backLabel: string;
    className?: string;
}

export function renderAdaptiveDialogCloseButton(opts: AdaptiveCloseButtonOptions): string {
    const cls = ['tp-close-btn', 'tp-fs-adaptive-close', opts.className || ''].filter(Boolean).join(' ');
    const safeAria = escapeHtml(opts.closeAriaLabel);
    return `<button type="button" class="${escapeHtml(cls)}" id="${escapeHtml(opts.id)}" aria-label="${safeAria}" title="${safeAria}"><span class="tp-fs-mobile-back" aria-hidden="true">${BACK_ARROW_ICON_SVG}<span>${escapeHtml(opts.backLabel)}</span></span><span class="tp-fs-desktop-close" aria-hidden="true">${CLOSE_ICON_SVG}</span></button>`;
}

export function renderFullscreenPopoverView(opts: FullscreenPopoverOptions): string {
    const bodyCls = ['tp-filter-pop-body', opts.bodyClass || ''].filter(Boolean).join(' ');
    const triggerAria = opts.triggerAriaLabel ? ` aria-label="${escapeHtml(opts.triggerAriaLabel)}"` : '';
    const roleAttr = opts.role ? ` role="${escapeHtml(opts.role)}"` : '';
    const groupAria = opts.groupAriaLabel ? ` aria-label="${escapeHtml(opts.groupAriaLabel)}"` : '';
    return `
    <details class="tp-filter-pop" id="${escapeHtml(opts.id)}">
        <summary class="${escapeHtml(opts.triggerClass)}"${triggerAria}>${opts.triggerHtml}</summary>
        <trip-fullscreen-view class="${escapeHtml(bodyCls)}" mode="popover"
            title="${escapeHtml(opts.title)}"
            back-label="${escapeHtml(opts.backLabel)}"
            done-label="${escapeHtml(opts.doneLabel)}"${roleAttr}${groupAria}>
            <header class="tp-fs-header">
                <button type="button" class="tp-fs-back-btn" data-fs-close="1" aria-label="${escapeHtml(opts.backLabel)}">
                    ${BACK_ARROW_ICON_SVG}<span>${escapeHtml(opts.backLabel)}</span>
                </button>
                <h4 class="tp-fs-title" data-bind="fs-title">${escapeHtml(opts.title)}</h4>
            </header>
            <div class="tp-fs-body">
                ${opts.bodyHtml}
            </div>
            <footer class="tp-fs-footer">
                <button type="button" class="btn btn-accent tp-fs-done-btn" data-fs-close="1" data-fs-apply="1" data-bind="fs-done">${escapeHtml(opts.doneLabel)}</button>
            </footer>
        </trip-fullscreen-view>
    </details>`;
}

export class TripFullscreenViewElement extends BaseElement {
    static readonly observedAttributes = ['title', 'back-label', 'done-label', 'mode'];

    protected override onMount(): void {
        this.syncLabels();
        this.listen(this, 'click', ev => {
            const target = ev.target as HTMLElement | null;
            const closeTrigger = target?.closest<HTMLElement>('[data-fs-close]');
            if (!closeTrigger) return;
            ev.preventDefault();
            ev.stopPropagation();
            const isApply = closeTrigger.dataset.fsApply === '1';
            this.dismissView(isApply);
            if (isApply) this.dispatchEvent(new CustomEvent('tp:fs-apply', { bubbles: true }));
        });
        this.listen(this, 'keydown', ev => {
            if ((ev as KeyboardEvent).key !== 'Escape') return;
            if (this.querySelector('.tp-cselect-wrap.is-open')) return;
            const parentDetails = this.closest<HTMLDetailsElement>('details.tp-filter-pop[open]');
            if (parentDetails) {
                ev.preventDefault();
                ev.stopPropagation();
                this.dismissView();
            }
        });
    }

    attributeChangedCallback(): void {
        if (this.isMounted) this.syncLabels();
    }

    public dismissView(shouldSkipTriggerFocus = false): void {
        const parentDetails = this.closest<HTMLDetailsElement>('details.tp-filter-pop');
        if (parentDetails) {
            parentDetails.open = false;
            if (!shouldSkipTriggerFocus) parentDetails.querySelector<HTMLElement>(':scope > summary')?.focus();
            return;
        }
        this.dispatchEvent(new CustomEvent('tp:fs-close', { bubbles: true }));
    }

    private syncLabels(): void {
        const title = this.getAttribute('title');
        if (title) this.patchText('[data-bind="fs-title"]', title);
        const backLabel = this.getAttribute('back-label');
        if (backLabel) {
            const backBtn = this.querySelector<HTMLButtonElement>('.tp-fs-back-btn');
            if (backBtn) {
                this.toggleAttr(backBtn, 'aria-label', true, backLabel);
                this.patchText(backBtn.querySelector('span'), backLabel);
            }
        }
        const doneLabel = this.getAttribute('done-label');
        if (doneLabel) this.patchText('[data-bind="fs-done"]', doneLabel);
    }
}

export function registerTripFullscreenView(): void {
    defineElement('trip-fullscreen-view', TripFullscreenViewElement);
}
