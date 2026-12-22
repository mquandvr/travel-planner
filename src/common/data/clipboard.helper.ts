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
}

let registeredNotifier: CommonNotifier | null = null;
const feedbackTimers = new WeakMap<HTMLButtonElement, number>();

export function registerCommonNotifier(fn: CommonNotifier): void {
    registeredNotifier = fn;
}

function notify(message: string | undefined, level: ToastLevel, override?: CommonNotifier): void {
    if (!message) return;
    const fn = override ?? registeredNotifier;
    fn?.(message, level);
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
            if (opts.shouldFallbackToTextToast) {
                notify(value, 'info', opts.onNotify);
            } else {
                notify(opts.errorMsg, 'error', opts.onNotify);
            }
            return false;
        }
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
    const prev = feedbackTimers.get(btn);
    if (prev !== undefined && typeof window !== 'undefined') {
        window.clearTimeout(prev);
    }
    const markDone = () => {
        btn.classList.add('is-copied');
        btn.dataset.copied = '1';
        if (labelElement) labelElement.textContent = opts.copiedLabel;
        if (typeof window !== 'undefined') {
            feedbackTimers.set(btn, window.setTimeout(() => {
                btn.classList.remove('is-copied');
                delete btn.dataset.copied;
                if (labelElement) labelElement.textContent = opts.defaultLabel;
                feedbackTimers.delete(btn);
            }, opts.resetMs ?? 2000));
        }
    };
    void copyToClipboard(value, {
        successMsg: opts.successMsg,
        shouldFallbackToTextToast: true,
        onNotify: opts.onNotify
    }).then(ok => {
        if (ok) markDone();
    });
}
