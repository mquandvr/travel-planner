import { escapeHtml } from '../../core';

export interface PopoverMenuOptions {
    id?: string;
    triggerHtml: string;
    triggerClass?: string;
    triggerAriaLabel?: string;
    triggerTitle?: string;
    rootClass?: string;
    bodyClass?: string;
    contentHtml: string;
    role?: string;
}

export function renderPopoverMenu(opts: PopoverMenuOptions): string {
    const idAttr = opts.id ? ` id="${escapeHtml(opts.id)}"` : '';
    const rootCls = opts.rootClass ? `tp-pop-menu ${opts.rootClass}` : 'tp-pop-menu';
    const triggerCls = opts.triggerClass ? `tp-pop-menu-trigger ${opts.triggerClass}` : 'tp-pop-menu-trigger';
    const bodyCls = opts.bodyClass ? `tp-pop-menu-body ${opts.bodyClass}` : 'tp-pop-menu-body';
    const ariaAttr = opts.triggerAriaLabel ? ` aria-label="${escapeHtml(opts.triggerAriaLabel)}"` : '';
    const titleAttr = opts.triggerTitle ? ` title="${escapeHtml(opts.triggerTitle)}"` : '';
    const roleAttr = opts.role ? ` role="${escapeHtml(opts.role)}"` : '';
    return `<details class="${escapeHtml(rootCls)}"${idAttr}><summary class="${escapeHtml(triggerCls)}"${ariaAttr}${titleAttr}>${opts.triggerHtml}</summary><div class="${escapeHtml(bodyCls)}"${roleAttr}>${opts.contentHtml}</div></details>`;
}

export function bindPopoverDismiss(
    root: Document | HTMLElement,
    selector = 'details.tp-pop-menu[open]'
): () => void {
    const doc = root instanceof Document ? root : (root.ownerDocument ?? document);
    const handleDocumentClick = (e: MouseEvent) => {
        const target = e.target as Node | null;
        root.querySelectorAll<HTMLDetailsElement>(selector).forEach(pop => {
            if (!target || !pop.contains(target)) {
                pop.open = false;
            }
        });
    };
    const handleDocumentKeyDown = (e: KeyboardEvent) => {
        if (e.key !== 'Escape') return;
        const openPops = root.querySelectorAll<HTMLDetailsElement>(selector);
        if (openPops.length === 0) return;
        let lastClosed: HTMLDetailsElement | null = null;
        openPops.forEach(pop => {
            if (pop.querySelector('.tp-cselect-wrap.is-open')) return;
            pop.open = false;
            lastClosed = pop;
        });
        const lastSummary = (lastClosed as HTMLDetailsElement | null)?.querySelector<HTMLElement>('summary');
        lastSummary?.focus();
    };
    doc.addEventListener('click', handleDocumentClick);
    doc.addEventListener('keydown', handleDocumentKeyDown);
    return () => {
        doc.removeEventListener('click', handleDocumentClick);
        doc.removeEventListener('keydown', handleDocumentKeyDown);
    };
}
