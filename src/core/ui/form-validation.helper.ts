export interface FieldErrorSpec {
    el: HTMLElement | null;
    message: string;
}

function getErrorAnchor(el: HTMLElement): HTMLElement {
    return el.closest<HTMLElement>('.tp-date-input-wrap, .tp-city-input-wrap') ?? el;
}

function getErrorContainer(el: HTMLElement): HTMLElement | null {
    const anchorElement = getErrorAnchor(el);
    return anchorElement.parentElement;
}

export function clearFieldError(el: HTMLElement | null): void {
    if (!el) return;
    el.classList.remove('input-error');
    el.removeAttribute('aria-invalid');
    const describedBy = el.getAttribute('aria-describedby');
    if (describedBy) {
        const msgEl = el.ownerDocument.getElementById(describedBy);
        if (msgEl?.classList.contains('tp-field-error')) {
            msgEl.remove();
        }
        el.removeAttribute('aria-describedby');
    }
    const containerElement = getErrorContainer(el);
    const nextElement = getErrorAnchor(el).nextElementSibling;
    if (nextElement?.classList.contains('tp-field-error')) {
        nextElement.remove();
    } else if (containerElement) {
        const errId = el.id ? `${el.id}-err` : '';
        if (errId) {
            const errNode = el.ownerDocument.getElementById(errId);
            if (errNode && containerElement.contains(errNode) && errNode.classList.contains('tp-field-error')) {
                errNode.remove();
            }
        }
    }
}

export function clearAllFormErrors(root: ParentNode): void {
    root.querySelectorAll<HTMLElement>('.input-error').forEach(el => {
        el.classList.remove('input-error');
        el.removeAttribute('aria-invalid');
        const describedBy = el.getAttribute('aria-describedby');
        if (describedBy && describedBy.endsWith('-err')) {
            el.removeAttribute('aria-describedby');
        }
    });
    root.querySelectorAll<HTMLElement>('.tp-field-error').forEach(el => el.remove());
}

export function applyFieldErrors(
    root: ParentNode,
    errors: FieldErrorSpec[],
    options: { shouldScroll?: boolean; shouldFocus?: boolean } = {}
): HTMLElement | null {
    const { shouldScroll = true, shouldFocus = true } = options;
    clearAllFormErrors(root);

    let firstInvalidElement: HTMLElement | null = null;
    for (const item of errors) {
        const targetElement = item.el;
        if (!targetElement || !item.message) continue;
        targetElement.classList.add('input-error');
        targetElement.setAttribute('aria-invalid', 'true');
        if (!firstInvalidElement) firstInvalidElement = targetElement;

        const anchorElement = getErrorAnchor(targetElement);
        const msgEl = targetElement.ownerDocument.createElement('span');
        msgEl.className = 'tp-field-error';
        msgEl.setAttribute('role', 'alert');
        msgEl.textContent = item.message;
        if (targetElement.id) {
            const errId = `${targetElement.id}-err`;
            msgEl.id = errId;
            targetElement.setAttribute('aria-describedby', errId);
        }
        anchorElement.insertAdjacentElement('afterend', msgEl);
    }

    if (firstInvalidElement) {
        if (shouldScroll && typeof firstInvalidElement.scrollIntoView === 'function') {
            firstInvalidElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        if (shouldFocus && typeof firstInvalidElement.focus === 'function') {
            firstInvalidElement.focus({ preventScroll: shouldScroll });
        }
    }

    return firstInvalidElement;
}

export function bindAutoClearErrors(form: HTMLElement | null): void {
    if (!form) return;
    const handleClear = (ev: Event) => {
        const target = ev.target;
        if (!(target instanceof HTMLElement)) return;
        if (target.matches('input, select, textarea') && target.classList.contains('input-error')) {
            clearFieldError(target);
        }
    };
    form.addEventListener('input', handleClear);
    form.addEventListener('change', handleClear);
}
