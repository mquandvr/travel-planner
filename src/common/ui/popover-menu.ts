import { escapeHtml, getActiveUiPlatform } from '../../core';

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

export interface ViewportRectLike {
    left: number;
    right: number;
    top: number;
    bottom: number;
    width: number;
    height: number;
}

export interface PopoverClampInput {
    anchorRect: ViewportRectLike;
    popupWidth: number;
    popupHeight: number;
    viewportWidth: number;
    viewportHeight: number;
    margin?: number;
    bottomMargin?: number;
    gap?: number;
    preferredPlacement?: 'bottom' | 'top';
    preferredAlign?: 'left' | 'right';
}

export interface ClampedPopoverPosition {
    left: number;
    top: number;
    placement: 'bottom' | 'top';
    maxWidth: number;
}

const ANCHORED_BODY_SELECTOR = ':scope > .tp-dir-popover, :scope > .tp-pop-menu-body, :scope > .tp-more-menu-pop, :scope > .tp-filter-pop-body';
const FILTER_POP_MIN_CLAMP_WIDTH = 768;

export function computeClampedPopoverPosition(input: PopoverClampInput): ClampedPopoverPosition {
    const margin = input.margin ?? 12;
    const bottomMargin = input.bottomMargin ?? margin;
    const gap = input.gap ?? 6;
    const preferredPlacement = input.preferredPlacement ?? 'bottom';
    const preferredAlign = input.preferredAlign ?? 'left';

    const maxWidth = Math.max(0, Math.floor(input.viewportWidth - margin * 2));
    const effectiveWidth = Math.min(Math.max(0, input.popupWidth), maxWidth);
    const calculatedLeft = preferredAlign === 'right'
        ? (input.anchorRect.right - effectiveWidth)
        : input.anchorRect.left;
    const maxLeft = Math.max(margin, input.viewportWidth - effectiveWidth - margin);
    const left = Math.round(Math.max(margin, Math.min(calculatedLeft, maxLeft)));

    const belowTop = input.anchorRect.bottom + gap;
    const aboveTop = input.anchorRect.top - input.popupHeight - gap;
    const spaceBelow = input.viewportHeight - bottomMargin - input.anchorRect.bottom;
    const spaceAbove = input.anchorRect.top - margin;
    const canFitBelow = belowTop + input.popupHeight <= input.viewportHeight - bottomMargin;
    const canFitAbove = aboveTop >= margin;

    let placement: 'bottom' | 'top';
    let rawTop: number;
    if (preferredPlacement === 'bottom') {
        if (canFitBelow) {
            placement = 'bottom';
            rawTop = belowTop;
        } else if (canFitAbove || spaceAbove >= spaceBelow) {
            placement = 'top';
            rawTop = aboveTop;
        } else {
            placement = 'bottom';
            rawTop = belowTop;
        }
    } else if (canFitAbove) {
        placement = 'top';
        rawTop = aboveTop;
    } else if (canFitBelow || spaceBelow >= spaceAbove) {
        placement = 'bottom';
        rawTop = belowTop;
    } else {
        placement = 'top';
        rawTop = aboveTop;
    }

    const maxTop = Math.max(margin, input.viewportHeight - input.popupHeight - bottomMargin);
    const top = Math.round(Math.max(margin, Math.min(rawTop, maxTop)));
    return { left, top, placement, maxWidth };
}

export function clearAnchoredPopoverPosition(bodyEl: HTMLElement): void {
    bodyEl.classList.remove('is-clamped');
    bodyEl.style.position = '';
    bodyEl.style.left = '';
    bodyEl.style.top = '';
    bodyEl.style.right = '';
    bodyEl.style.bottom = '';
    bodyEl.style.minWidth = '';
    bodyEl.style.maxWidth = '';
    bodyEl.style.zIndex = '';
    delete bodyEl.dataset.popoverPlacement;
}

export interface AnchorPositionOptions {
    preferredAlign?: 'left' | 'right';
    shouldMatchAnchorMinWidth?: boolean;
    onOffscreen?: () => void;
}

export function positionAnchoredElement(
    anchorEl: HTMLElement,
    bodyEl: HTMLElement,
    win: Window | undefined = globalThis.window,
    opts: AnchorPositionOptions = {}
): ClampedPopoverPosition | null {
    if (!win) return null;
    const anchorRect = anchorEl.getBoundingClientRect();
    const viewportWidth = win.innerWidth;
    const viewportHeight = win.innerHeight;
    if (anchorRect.width === 0 || anchorRect.bottom < 0 || anchorRect.top > viewportHeight) {
        opts.onOffscreen?.();
        clearAnchoredPopoverPosition(bodyEl);
        return null;
    }

    const doc = anchorEl.ownerDocument;
    let bottomMargin = 12;
    if (viewportWidth <= 920 && doc) {
        const navRect = doc.getElementById('el-bottom-nav')?.getBoundingClientRect();
        if (navRect && navRect.height > 0) bottomMargin = Math.max(12, Math.round(navRect.height) + 8);
    }

    const maxViewportWidth = Math.max(0, Math.floor(viewportWidth - 24));
    bodyEl.classList.add('is-clamped');
    bodyEl.style.position = 'fixed';
    bodyEl.style.right = 'auto';
    bodyEl.style.bottom = 'auto';
    bodyEl.style.zIndex = '1550';
    bodyEl.style.maxWidth = `${maxViewportWidth}px`;
    if (opts.shouldMatchAnchorMinWidth) {
        bodyEl.style.minWidth = `${Math.min(Math.round(anchorRect.width), maxViewportWidth)}px`;
    }
    bodyEl.style.left = '0px';
    bodyEl.style.top = '0px';

    const probe = bodyEl.getBoundingClientRect();
    const preferredAlign = opts.preferredAlign
        ?? ((anchorRect.left + anchorRect.width / 2) > (viewportWidth / 2) ? 'right' : 'left');
    const pos = computeClampedPopoverPosition({
        anchorRect,
        popupWidth: probe.width,
        popupHeight: probe.height,
        viewportWidth,
        viewportHeight,
        margin: 12,
        bottomMargin,
        gap: 6,
        preferredPlacement: 'bottom',
        preferredAlign
    });

    bodyEl.style.left = `${Math.round(pos.left - probe.left)}px`;
    bodyEl.style.top = `${Math.round(pos.top - probe.top)}px`;
    bodyEl.dataset.popoverPlacement = pos.placement;
    return pos;
}

export function positionAnchoredPopover(
    detailsEl: HTMLDetailsElement,
    win: Window | undefined = globalThis.window
): ClampedPopoverPosition | null {
    const bodyEl = detailsEl.querySelector<HTMLElement>(ANCHORED_BODY_SELECTOR);
    if (!bodyEl) return null;
    if (!detailsEl.open) {
        clearAnchoredPopoverPosition(bodyEl);
        return null;
    }
    const isFilterPop = detailsEl.classList?.contains('tp-filter-pop') || bodyEl.classList?.contains('tp-filter-pop-body');
    const isTabletDrawer = Boolean(detailsEl.classList?.contains('tp-tablet-filter-drawer'));
    const isMobilePlatform = getActiveUiPlatform(detailsEl.ownerDocument ?? null, win ?? null) === 'mobile';
    if (isTabletDrawer || (isFilterPop && (isMobilePlatform || (win && win.innerWidth < FILTER_POP_MIN_CLAMP_WIDTH)))) {
        clearAnchoredPopoverPosition(bodyEl);
        return null;
    }
    const summaryEl = detailsEl.querySelector<HTMLElement>(':scope > summary');
    if (!summaryEl || !win) return null;
    return positionAnchoredElement(summaryEl, bodyEl, win, {
        onOffscreen: () => { detailsEl.open = false; }
    });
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
    const doc = (root as HTMLElement).ownerDocument ?? (root as Document);
    const win = doc.defaultView ?? globalThis.window;
    const syncAllOpen = () => {
        root.querySelectorAll<HTMLDetailsElement>(selector).forEach(pop => {
            positionAnchoredPopover(pop, win);
        });
    };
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
    const handleToggle = (e: Event) => {
        const el = e.target as HTMLDetailsElement | null;
        if (!el || el.tagName !== 'DETAILS') return;
        positionAnchoredPopover(el, win);
    };
    const handleScroll = (e: Event) => {
        const target = e.target as Node | null;
        root.querySelectorAll<HTMLDetailsElement>(selector).forEach(pop => {
            const bodyEl = pop.querySelector<HTMLElement>(ANCHORED_BODY_SELECTOR);
            if (!bodyEl) return;
            if (target && bodyEl.contains(target)) return;
            positionAnchoredPopover(pop, win);
        });
    };
    doc.addEventListener('click', handleDocumentClick);
    doc.addEventListener('keydown', handleDocumentKeyDown);
    root.addEventListener('toggle', handleToggle, true);
    doc.addEventListener('scroll', handleScroll, { capture: true, passive: true });
    win?.addEventListener('resize', syncAllOpen, { passive: true });
    return () => {
        doc.removeEventListener('click', handleDocumentClick);
        doc.removeEventListener('keydown', handleDocumentKeyDown);
        root.removeEventListener('toggle', handleToggle, true);
        doc.removeEventListener('scroll', handleScroll, true);
        win?.removeEventListener('resize', syncAllOpen);
    };
}
