/**
 * Cross-browser background scroll lock for modal <dialog> & fullscreen sheets.
 * Never mutates html/body overflow or position:fixed (preserves 0 CLS, sticky
 * headers, and Keep-Alive scroll positions across all 4 pages).
 */

export interface ModalScrollLockOptions {
    scrollContainerSelector?: string;
}

interface ScrollLockEntry {
    element: HTMLElement;
    scrollSelector?: string;
    hostPage: HTMLElement | null;
    onDialogClose?: () => void;
}

const activeLockStack: ScrollLockEntry[] = [];
let isGlobalBound = false;
let lastTouchY = 0;
let lastTouchX = 0;

function isDialogElement(el: HTMLElement): el is HTMLDialogElement {
    return el.tagName.toUpperCase() === 'DIALOG';
}

function isScrollableOverflow(val: string): boolean {
    return val === 'auto' || val === 'scroll' || val === 'overlay';
}

function getComputedOverflow(el: HTMLElement): { x: string; y: string } {
    if (typeof window === 'undefined' || typeof window.getComputedStyle !== 'function') {
        return { x: 'visible', y: 'visible' };
    }
    const cs = window.getComputedStyle(el);
    return { x: cs.overflowX || '', y: cs.overflowY || '' };
}

function findScrollableAncestor(
    startTarget: EventTarget | null,
    boundary: HTMLElement,
    axis: 'x' | 'y',
    scrollSelector?: string
): HTMLElement | null {
    let cur: HTMLElement | null = startTarget instanceof Element ? (startTarget as HTMLElement) : null;
    while (cur) {
        const isTextarea = cur.tagName.toUpperCase() === 'TEXTAREA';
        const isHintMatched = Boolean(scrollSelector && typeof cur.matches === 'function' && cur.matches(scrollSelector));
        if (axis === 'y') {
            const hasVerticalOverflow = cur.scrollHeight > cur.clientHeight + 1;
            if (hasVerticalOverflow) {
                const { y } = getComputedOverflow(cur);
                if (isScrollableOverflow(y) || isHintMatched || isTextarea) return cur;
            }
        } else {
            const hasHorizontalOverflow = cur.scrollWidth > cur.clientWidth + 1;
            if (hasHorizontalOverflow) {
                const { x } = getComputedOverflow(cur);
                if (isScrollableOverflow(x)) return cur;
            }
        }
        if (cur === boundary) break;
        cur = cur.parentElement;
    }
    return null;
}

function isPointOutsideDialogBox(el: HTMLElement, clientX?: number, clientY?: number): boolean {
    if (!isDialogElement(el)) return false;
    if (typeof clientX !== 'number' || typeof clientY !== 'number') return false;
    if (clientX === 0 && clientY === 0) return false;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    return clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom;
}

function pruneStaleLocks(): ScrollLockEntry | null {
    while (activeLockStack.length > 0) {
        const top = activeLockStack[activeLockStack.length - 1];
        const isClosedDialog = isDialogElement(top.element) && !top.element.open;
        if (!top.element.isConnected || isClosedDialog) {
            removeEntryAt(activeLockStack.length - 1);
            continue;
        }
        return top;
    }
    return null;
}

export function shouldPreventModalScrollEvent(
    target: EventTarget | null,
    top: { element: HTMLElement; scrollSelector?: string },
    deltaX: number,
    deltaY: number,
    clientX?: number,
    clientY?: number
): boolean {
    if (!(target instanceof Node) || !top.element.contains(target)) return true;
    if (target === top.element && isPointOutsideDialogBox(top.element, clientX, clientY)) return true;

    const absX = Math.abs(deltaX);
    const absY = Math.abs(deltaY);
    if (absX === 0 && absY === 0) return false;

    if (absX > absY) {
        const horiz = findScrollableAncestor(target, top.element, 'x');
        if (!horiz) return true;
        if (deltaX < 0 && horiz.scrollLeft <= 0) return true;
        if (deltaX > 0 && Math.ceil(horiz.scrollLeft + horiz.clientWidth) >= horiz.scrollWidth) return true;
        return false;
    }

    const vert = findScrollableAncestor(target, top.element, 'y', top.scrollSelector);
    if (!vert) return true;
    if (deltaY < 0 && vert.scrollTop <= 0) return true;
    if (deltaY > 0 && Math.ceil(vert.scrollTop + vert.clientHeight) >= vert.scrollHeight) return true;
    return false;
}

function handleWheelGuard(ev: WheelEvent): void {
    const top = pruneStaleLocks();
    if (!top) return;
    if (shouldPreventModalScrollEvent(ev.target, top, ev.deltaX, ev.deltaY, ev.clientX, ev.clientY)) {
        ev.preventDefault();
    }
}

function handleTouchStartGuard(ev: TouchEvent): void {
    const touch = ev.touches?.[0];
    if (!touch) return;
    lastTouchX = touch.clientX;
    lastTouchY = touch.clientY;
}

function handleTouchMoveGuard(ev: TouchEvent): void {
    const top = pruneStaleLocks();
    if (!top) return;
    const touch = ev.touches?.[0];
    if (!touch) return;
    const deltaX = lastTouchX - touch.clientX;
    const deltaY = lastTouchY - touch.clientY;
    lastTouchX = touch.clientX;
    lastTouchY = touch.clientY;
    if (shouldPreventModalScrollEvent(ev.target, top, deltaX, deltaY, touch.clientX, touch.clientY)) {
        ev.preventDefault();
    }
}

function attachGlobalListeners(): void {
    if (isGlobalBound || typeof window === 'undefined') return;
    isGlobalBound = true;
    window.addEventListener('wheel', handleWheelGuard, { passive: false, capture: true });
    window.addEventListener('touchstart', handleTouchStartGuard, { passive: true, capture: true });
    window.addEventListener('touchmove', handleTouchMoveGuard, { passive: false, capture: true });
}

function detachGlobalListeners(): void {
    isGlobalBound = false;
    window.removeEventListener('wheel', handleWheelGuard, { capture: true });
    window.removeEventListener('touchstart', handleTouchStartGuard, { capture: true });
    window.removeEventListener('touchmove', handleTouchMoveGuard, { capture: true });
}

function resolveHostPage(element: HTMLElement): HTMLElement | null {
    if (typeof element.closest !== 'function') return null;
    return element.closest<HTMLElement>('page-trips, page-planner, page-itinerary, page-tools, .tp-keep-alive-pane');
}

function removeEntryAt(idx: number): void {
    const [removed] = activeLockStack.splice(idx, 1);
    if (removed?.onDialogClose) {
        removed.element.removeEventListener('close', removed.onDialogClose);
    }
    if (removed?.hostPage && !activeLockStack.some(entry => entry.hostPage === removed.hostPage)) {
        removed.hostPage.classList?.remove('tp-has-open-modal');
    }
    if (activeLockStack.length === 0) {
        detachGlobalListeners();
    }
}

export function acquireModalScrollLock(
    element: HTMLElement,
    opts: ModalScrollLockOptions = {}
): () => void {
    const existingIdx = activeLockStack.findIndex(entry => entry.element === element);
    if (existingIdx >= 0) {
        activeLockStack[existingIdx].scrollSelector = opts.scrollContainerSelector ?? activeLockStack[existingIdx].scrollSelector;
        return () => releaseModalScrollLock(element);
    }

    const hostPage = resolveHostPage(element);
    if (hostPage) hostPage.classList?.add('tp-has-open-modal');

    const entry: ScrollLockEntry = {
        element,
        scrollSelector: opts.scrollContainerSelector,
        hostPage
    };

    if (isDialogElement(element)) {
        const onClose = () => releaseModalScrollLock(element);
        entry.onDialogClose = onClose;
        element.addEventListener('close', onClose);
    }

    activeLockStack.push(entry);
    attachGlobalListeners();
    return () => releaseModalScrollLock(element);
}

export function releaseModalScrollLock(element: HTMLElement): void {
    const idx = activeLockStack.findIndex(entry => entry.element === element);
    if (idx < 0) return;
    removeEntryAt(idx);
}

export function openModalDialogWithScrollLock(
    dialogEl: HTMLDialogElement,
    opts: ModalScrollLockOptions = {}
): () => void {
    if (!dialogEl.open) {
        if (typeof dialogEl.showModal === 'function') {
            dialogEl.showModal();
        } else {
            dialogEl.setAttribute('open', '');
        }
    }
    return acquireModalScrollLock(dialogEl, opts);
}

export function getModalScrollLockCount(): number {
    pruneStaleLocks();
    return activeLockStack.length;
}

export function resetModalScrollLock(): void {
    while (activeLockStack.length > 0) {
        removeEntryAt(activeLockStack.length - 1);
    }
    lastTouchX = 0;
    lastTouchY = 0;
}
