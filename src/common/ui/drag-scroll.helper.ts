export const DEFAULT_DRAG_SCROLL_SELECTORS = [
    '.tp-cat-filters',
    '.tp-hours-filters',
    '.tp-nb-scope-pills',
    '.tp-nb-tabs',
    '.tp-tabs',
    '.tp-day-pills',
    '.tp-hotel-filters',
    '.tp-map-area-pills',
    '.chip-row'
].join(', ');

const DRAG_THRESHOLD_PX = 5;

export function syncHorizontalFadeMask(el: HTMLElement): void {
    const canScrollLeft = el.scrollLeft > 4;
    const canScrollRight = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    el.classList.toggle('has-scroll-left', canScrollLeft);
    el.classList.toggle('has-scroll-right', canScrollRight);
}

/**
 * Enables smooth mouse drag-to-scroll on horizontal scrollable strips
 * while distinguishing real drags (> 5px) from ordinary button clicks.
 */
export function bindDragScroll(root: Document | ShadowRoot | HTMLElement, selector = DEFAULT_DRAG_SCROLL_SELECTORS): () => void {
    let activeEl: HTMLElement | null = null;
    let startX = 0;
    let startScrollLeft = 0;
    let hasDragged = false;

    const handleMouseDown = (ev: Event): void => {
        const me = ev as MouseEvent;
        if (me.button !== 0) return;
        const target = me.target instanceof HTMLElement ? me.target : null;
        if (!target) return;
        if (target.closest('input, textarea, select')) return;
        const container = target.closest<HTMLElement>(selector);
        if (!container || container.scrollWidth <= container.clientWidth + 1) return;
        activeEl = container;
        startX = me.clientX;
        startScrollLeft = container.scrollLeft;
        hasDragged = false;
    };

    const handleMouseMove = (ev: Event): void => {
        if (!activeEl) return;
        const me = ev as MouseEvent;
        const deltaX = me.clientX - startX;
        if (!hasDragged && Math.abs(deltaX) > DRAG_THRESHOLD_PX) {
            hasDragged = true;
            activeEl.classList.add('is-dragging');
        }
        if (hasDragged) {
            me.preventDefault();
            activeEl.scrollLeft = startScrollLeft - deltaX;
            syncHorizontalFadeMask(activeEl);
        }
    };

    const handleMouseUp = (): void => {
        if (!activeEl) return;
        activeEl.classList.remove('is-dragging');
        syncHorizontalFadeMask(activeEl);
        activeEl = null;
        if (hasDragged) {
            window.setTimeout(() => { hasDragged = false; }, 0);
        }
    };

    const handleClickCapture = (ev: Event): void => {
        if (hasDragged) {
            ev.preventDefault();
            ev.stopPropagation();
            hasDragged = false;
        }
    };

    const handleScrollCapture = (ev: Event): void => {
        const target = ev.target instanceof HTMLElement ? ev.target : null;
        if (target && target.matches(selector)) {
            syncHorizontalFadeMask(target);
        }
    };

    root.addEventListener('mousedown', handleMouseDown);
    root.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    root.addEventListener('click', handleClickCapture, true);
    root.addEventListener('scroll', handleScrollCapture, true);

    root.querySelectorAll<HTMLElement>(selector).forEach(syncHorizontalFadeMask);

    return () => {
        root.removeEventListener('mousedown', handleMouseDown);
        root.removeEventListener('mousemove', handleMouseMove);
        window.removeEventListener('mouseup', handleMouseUp);
        root.removeEventListener('click', handleClickCapture, true);
        root.removeEventListener('scroll', handleScrollCapture, true);
    };
}
