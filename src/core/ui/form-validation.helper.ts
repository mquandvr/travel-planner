export interface FieldErrorSpec {
    el: HTMLElement | null;
    message: string;
}

function getErrorAnchor(el: HTMLElement): HTMLElement {
    return el.closest<HTMLElement>('.tp-date-input-wrap, .tp-city-input-wrap') ?? el;
}

function getErrorContainer(el: HTMLElement): HTMLElement | null {
    const anchor = getErrorAnchor(el);
    return anchor.parentElement;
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
    const container = getErrorContainer(el);
    const next = getErrorAnchor(el).nextElementSibling;
    if (next?.classList.contains('tp-field-error')) {
        next.remove();
    } else if (container) {
        const errId = el.id ? `${el.id}-err` : '';
        if (errId) {
            const errNode = el.ownerDocument.getElementById(errId);
            if (errNode && container.contains(errNode) && errNode.classList.contains('tp-field-error')) {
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
    options: { scroll?: boolean; focus?: boolean } = {}
): HTMLElement | null {
    const { scroll = true, focus = true } = options;
    clearAllFormErrors(root);

    let firstInvalid: HTMLElement | null = null;
    for (const item of errors) {
        const el = item.el;
        if (!el || !item.message) continue;
        el.classList.add('input-error');
        el.setAttribute('aria-invalid', 'true');
        if (!firstInvalid) firstInvalid = el;

        const anchor = getErrorAnchor(el);
        const msgEl = el.ownerDocument.createElement('span');
        msgEl.className = 'tp-field-error';
        msgEl.setAttribute('role', 'alert');
        msgEl.textContent = item.message;
        if (el.id) {
            const errId = `${el.id}-err`;
            msgEl.id = errId;
            el.setAttribute('aria-describedby', errId);
        }
        anchor.insertAdjacentElement('afterend', msgEl);
    }

    if (firstInvalid) {
        if (scroll && typeof firstInvalid.scrollIntoView === 'function') {
            firstInvalid.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        if (focus && typeof firstInvalid.focus === 'function') {
            firstInvalid.focus({ preventScroll: scroll });
        }
    }

    return firstInvalid;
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
