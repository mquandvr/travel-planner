import { CLOSE_ICON_SVG } from '../../common';
import { CoreElement, defineElement, t, type ToastType } from '../../core';

const MAX_TOASTS = 3;
const DURATIONS: Record<ToastType, number> = {
    success: 3200,
    info: 3500,
    warn: 4500,
    error: 5500
};

interface ToastEntry {
    el: HTMLElement;
    key: string;
    remaining: number;
    startedAt: number;
    timer: ReturnType<typeof setTimeout> | null;
}

const activeToasts: ToastEntry[] = [];

type PopoverStackElement = HTMLElement & {
    showPopover?: () => void;
    hidePopover?: () => void;
};

function promoteToastStackTopLayer(stack: HTMLElement): void {
    const popEl = stack as PopoverStackElement;
    if (typeof popEl.showPopover !== 'function') return;
    try {
        if (typeof popEl.hidePopover === 'function' && popEl.matches?.(':popover-open')) {
            popEl.hidePopover();
        }
        popEl.showPopover();
    } catch {
        // Ignore when detached or unsupported in synthetic DOM environments
    }
}

function hideToastStackTopLayerIfEmpty(): void {
    if (activeToasts.length > 0) return;
    const stack = document.getElementById('toast-stack') as PopoverStackElement | null;
    if (!stack || typeof stack.hidePopover !== 'function') return;
    try {
        if (stack.matches?.(':popover-open')) stack.hidePopover();
    } catch {
        // Ignore when already closed or detached
    }
}

function dismiss(entry: ToastEntry): void {
    const idx = activeToasts.indexOf(entry);
    if (idx === -1) return;
    activeToasts.splice(idx, 1);
    if (entry.timer) clearTimeout(entry.timer);
    entry.el.classList.remove('is-visible');
    entry.el.classList.add('is-leaving');
    setTimeout(() => {
        entry.el.remove();
        hideToastStackTopLayerIfEmpty();
    }, 220);
}

function startTimer(entry: ToastEntry): void {
    if (entry.timer) clearTimeout(entry.timer);
    entry.startedAt = Date.now();
    entry.timer = setTimeout(() => dismiss(entry), entry.remaining);
}

export function showToast(msg: string, type: ToastType = 'success'): void {
    const stackElement = document.getElementById('toast-stack');
    const cleanMsg = String(msg || '').trim();
    if (!stackElement || !cleanMsg) return;

    const key = `${type}::${cleanMsg}`;
    const existing = activeToasts.find(item => item.key === key);
    if (existing) {
        existing.remaining = DURATIONS[type];
        promoteToastStackTopLayer(stackElement);
        startTimer(existing);
        return;
    }

    while (activeToasts.length >= MAX_TOASTS) {
        dismiss(activeToasts[0]);
    }

    const itemDiv = document.createElement('div');
    itemDiv.className = `toast-item toast-item-${type}`;
    itemDiv.setAttribute('role', type === 'error' ? 'alert' : 'status');

    const textDiv = document.createElement('div');
    textDiv.className = 'toast-item-msg';
    textDiv.textContent = cleanMsg;

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'toast-item-close tp-close-btn is-compact';
    closeBtn.setAttribute('aria-label', t('btn.close'));
    closeBtn.setAttribute('title', t('btn.close'));
    closeBtn.innerHTML = CLOSE_ICON_SVG;

    itemDiv.appendChild(textDiv);
    itemDiv.appendChild(closeBtn);
    stackElement.appendChild(itemDiv);
    promoteToastStackTopLayer(stackElement);

    const entry: ToastEntry = {
        el: itemDiv,
        key,
        remaining: DURATIONS[type],
        startedAt: Date.now(),
        timer: null
    };
    activeToasts.push(entry);

    closeBtn.addEventListener('click', () => dismiss(entry));
    itemDiv.addEventListener('mouseenter', () => {
        if (entry.timer) clearTimeout(entry.timer);
        entry.remaining = Math.max(400, entry.remaining - (Date.now() - entry.startedAt));
    });
    itemDiv.addEventListener('mouseleave', () => startTimer(entry));

    requestAnimationFrame(() => itemDiv.classList.add('is-visible'));
    startTimer(entry);
}

export class AppToastElement extends CoreElement {
    protected template(): string {
        return `<div class="toast-stack" id="toast-stack" popover="manual" role="region" data-i18n-aria="toast.regionLabel" aria-label="Thông báo hệ thống" aria-live="polite"></div>`;
    }
}

export function registerToastElement(): void {
    defineElement('tp-toast', AppToastElement);
}
