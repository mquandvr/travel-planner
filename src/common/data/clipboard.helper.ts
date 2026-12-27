export type ToastLevel = 'success' | 'info' | 'warn' | 'error';
export type CommonNotifier = (message: string, level?: ToastLevel) => void;

export interface CopyToClipboardOptions {
    successMsg?: string;
    errorMsg?: string;
    shouldFallbackToTextToast?: boolean;
    onNotify?: CommonNotifier;
}

export interface CopyButtonFeedbackOptions {
    text: string;
    labelSelector?: string;
    copiedLabel: string;
    defaultLabel: string;
    successMsg?: string;
    resetMs?: number;
    onNotify?: CommonNotifier;
    onCopied?: () => void;
    onReset?: () => void;
}

let registeredNotifier: CommonNotifier | null = null;
const FEEDBACK_TIMERS = new WeakMap<HTMLButtonElement, number>();

export function registerCommonNotifier(fn: CommonNotifier): void {
    registeredNotifier = fn;
}

function notify(message: string | undefined, level: ToastLevel, override?: CommonNotifier): void {
    if (!message) return;
    const fn = override ?? registeredNotifier;
    fn?.(message, level);
}

function tryExecCommandCopy(value: string): boolean {
    if (typeof document === 'undefined' || !document.body || typeof document.execCommand !== 'function') return false;
    const prevFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const ta = document.createElement('textarea');
    ta.value = value;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;left:-9999px;top:-9999px;opacity:0;';
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange?.(0, value.length);
    let isCopied = false;
    try {
        isCopied = document.execCommand('copy');
    } catch {
        isCopied = false;
    } finally {
        ta.remove();
        prevFocus?.focus?.({ preventScroll: true });
    }
    return isCopied;
}

export async function copyToClipboard(
    text: string,
    opts: CopyToClipboardOptions = {}
): Promise<boolean> {
    const value = String(text || '');
    if (!value) return false;
    const canWrite = typeof navigator !== 'undefined' && typeof navigator.clipboard?.writeText === 'function';
    if (canWrite) {
        try {
            await navigator.clipboard.writeText(value);
            notify(opts.successMsg, 'success', opts.onNotify);
            return true;
        } catch {
            if (tryExecCommandCopy(value)) {
                notify(opts.successMsg, 'success', opts.onNotify);
                return true;
            }
            if (opts.shouldFallbackToTextToast) {
                notify(value, 'info', opts.onNotify);
            } else {
                notify(opts.errorMsg, 'error', opts.onNotify);
            }
            return false;
        }
    }
    if (tryExecCommandCopy(value)) {
        notify(opts.successMsg, 'success', opts.onNotify);
        return true;
    }
    if (opts.shouldFallbackToTextToast) {
        notify(value, 'info', opts.onNotify);
    } else {
        notify(opts.errorMsg, 'error', opts.onNotify);
    }
    return false;
}

export function copyButtonWithFeedback(
    btn: HTMLButtonElement,
    opts: CopyButtonFeedbackOptions
): void {
    const value = String(opts.text || '');
    if (!value) return;
    const labelElement = opts.labelSelector ? btn.querySelector<HTMLElement>(opts.labelSelector) : null;
    const prev = FEEDBACK_TIMERS.get(btn);
    if (prev !== undefined && typeof window !== 'undefined') {
        window.clearTimeout(prev);
    }
    const defaultTitle = btn.dataset.copyDefaultTip || btn.getAttribute('title') || opts.defaultLabel;
    if (!btn.dataset.copyDefaultTip) {
        btn.dataset.copyDefaultTip = defaultTitle;
    }
    const markDone = () => {
        btn.classList.add('is-copied');
        btn.dataset.copied = '1';
        btn.setAttribute('title', opts.copiedLabel);
        btn.setAttribute('aria-label', opts.copiedLabel);
        if (labelElement) labelElement.textContent = opts.copiedLabel;
        opts.onCopied?.();
        if (typeof window !== 'undefined') {
            FEEDBACK_TIMERS.set(btn, window.setTimeout(() => {
                btn.classList.remove('is-copied');
                delete btn.dataset.copied;
                btn.setAttribute('title', defaultTitle);
                btn.setAttribute('aria-label', defaultTitle);
                if (labelElement) labelElement.textContent = opts.defaultLabel;
                opts.onReset?.();
                FEEDBACK_TIMERS.delete(btn);
            }, opts.resetMs ?? 1500));
        }
    };
    void copyToClipboard(value, {
        successMsg: opts.successMsg,
        shouldFallbackToTextToast: true,
        onNotify: opts.onNotify
    }).then(isCopied => {
        if (isCopied) markDone();
    });
}
