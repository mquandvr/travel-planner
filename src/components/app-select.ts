import { escapeHtml } from '../core';

function closeAllSelectMenus(except?: HTMLElement): void {
    document.querySelectorAll<HTMLElement>('.tp-cselect-wrap.is-open').forEach(wrap => {
        if (wrap === except) return;
        wrap.classList.remove('is-open');
        const btn = wrap.querySelector<HTMLButtonElement>('.tp-cselect-trigger');
        const menu = wrap.querySelector<HTMLElement>('.tp-cselect-menu');
        btn?.setAttribute('aria-expanded', 'false');
        if (menu) menu.hidden = true;
    });
}

let _globalBound = false;

function bindGlobalClose(): void {
    if (_globalBound || typeof document === 'undefined') return;
    _globalBound = true;
    document.addEventListener('click', e => {
        const target = e.target as HTMLElement | null;
        if (!target?.closest('.tp-cselect-wrap')) {
            closeAllSelectMenus();
        }
    });
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape') closeAllSelectMenus();
    });
}

function buildOptionsMarkup(selectEl: HTMLSelectElement): string {
    return Array.from(selectEl.options).map(opt => {
        const active = opt.value === selectEl.value;
        return `<button type="button" class="tp-cselect-opt${active ? ' is-selected' : ''}" role="option" aria-selected="${active ? 'true' : 'false'}" data-cval="${escapeHtml(opt.value)}">${escapeHtml(opt.textContent || opt.value)}</button>`;
    }).join('');
}

function syncTriggerLabel(selectEl: HTMLSelectElement, wrap: HTMLElement): void {
    const labelEl = wrap.querySelector<HTMLElement>('.tp-cselect-label');
    const selectedOpt = selectEl.options[selectEl.selectedIndex];
    if (labelEl) labelEl.textContent = selectedOpt?.textContent || selectEl.value || '';
    wrap.querySelectorAll<HTMLButtonElement>('.tp-cselect-opt').forEach(btn => {
        const isSel = btn.dataset.cval === selectEl.value;
        btn.classList.toggle('is-selected', isSel);
        btn.setAttribute('aria-selected', isSel ? 'true' : 'false');
    });
}

let _enhancing = false;

export function enhanceCustomSelects(root: ParentNode = document): void {
    if (typeof document === 'undefined' || _enhancing) return;
    _enhancing = true;
    try {
        bindGlobalClose();

    root.querySelectorAll<HTMLSelectElement>('select').forEach(selectEl => {
        if (selectEl.dataset.cselectBound === '1') {
            const wrap = selectEl.closest<HTMLElement>('.tp-cselect-wrap');
            if (wrap) {
                const menu = wrap.querySelector<HTMLElement>('.tp-cselect-menu');
                if (menu) {
                    menu.innerHTML = buildOptionsMarkup(selectEl);
                }
                const trigger = wrap.querySelector<HTMLButtonElement>('.tp-cselect-trigger');
                const freshAria = selectEl.getAttribute('aria-label');
                if (trigger && freshAria) trigger.setAttribute('aria-label', freshAria);
                syncTriggerLabel(selectEl, wrap);
            }
            return;
        }

        selectEl.dataset.cselectBound = '1';
        const wrap = document.createElement('div');
        wrap.className = 'tp-cselect-wrap';
        if (selectEl.classList.contains('tp-pref-select') || selectEl.classList.contains('tp-place-day-select')) {
            wrap.classList.add('is-compact');
        }

        const parent = selectEl.parentNode;
        if (!parent) return;
        parent.insertBefore(wrap, selectEl);
        wrap.appendChild(selectEl);
        selectEl.classList.add('tp-cselect-native');
        selectEl.tabIndex = -1;
        selectEl.setAttribute('aria-hidden', 'true');

        const trigger = document.createElement('button');
        trigger.type = 'button';
        trigger.className = 'tp-cselect-trigger';
        trigger.setAttribute('role', 'combobox');
        trigger.setAttribute('aria-haspopup', 'listbox');
        trigger.setAttribute('aria-expanded', 'false');
        const ariaLabel = selectEl.getAttribute('aria-label');
        const ariaLabelledBy = selectEl.getAttribute('aria-labelledby');
        if (ariaLabel) {
            trigger.setAttribute('aria-label', ariaLabel);
        } else if (ariaLabelledBy) {
            trigger.setAttribute('aria-labelledby', ariaLabelledBy);
        } else {
            const linkedLabel = (selectEl.id
                ? document.querySelector<HTMLLabelElement>(`label[for="${CSS.escape(selectEl.id)}"]`)
                : null) || selectEl.closest('label');
            const labelText = linkedLabel
                ? (linkedLabel.querySelector('span')?.textContent || linkedLabel.textContent || '').trim()
                : '';
            if (labelText) trigger.setAttribute('aria-label', labelText);
        }

        const labelSpan = document.createElement('span');
        labelSpan.className = 'tp-cselect-label';
        const chev = document.createElement('span');
        chev.className = 'tp-cselect-chev';
        chev.setAttribute('aria-hidden', 'true');
        chev.innerHTML = `<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8l4 4 4-4"/></svg>`;
        trigger.append(labelSpan, chev);

        const menu = document.createElement('div');
        menu.className = 'tp-cselect-menu';
        menu.setAttribute('role', 'listbox');
        menu.hidden = true;
        menu.innerHTML = buildOptionsMarkup(selectEl);

        wrap.append(trigger, menu);
        syncTriggerLabel(selectEl, wrap);

        const toggleMenu = (open?: boolean) => {
            const next = typeof open === 'boolean' ? open : menu.hidden;
            if (next) closeAllSelectMenus(wrap);
            wrap.classList.toggle('is-open', next);
            trigger.setAttribute('aria-expanded', next ? 'true' : 'false');
            menu.hidden = !next;
        };

        trigger.addEventListener('click', () => toggleMenu());
        trigger.addEventListener('keydown', e => {
            if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                toggleMenu(true);
                const active = menu.querySelector<HTMLButtonElement>('.tp-cselect-opt.is-selected')
                    || menu.querySelector<HTMLButtonElement>('.tp-cselect-opt');
                active?.focus();
            }
        });

        menu.addEventListener('click', e => {
            const optBtn = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>('.tp-cselect-opt');
            if (!optBtn) return;
            const nextVal = optBtn.dataset.cval ?? '';
            if (selectEl.value !== nextVal) {
                selectEl.value = nextVal;
                selectEl.dispatchEvent(new Event('change', { bubbles: true }));
            }
            syncTriggerLabel(selectEl, wrap);
            toggleMenu(false);
            trigger.focus();
        });

        menu.addEventListener('keydown', e => {
            const opts = Array.from(menu.querySelectorAll<HTMLButtonElement>('.tp-cselect-opt'));
            const idx = opts.indexOf(document.activeElement as HTMLButtonElement);
            if (e.key === 'ArrowDown') {
                e.preventDefault();
                opts[Math.min(opts.length - 1, idx + 1)]?.focus();
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                opts[Math.max(0, idx - 1)]?.focus();
            } else if (e.key === 'Escape') {
                e.preventDefault();
                toggleMenu(false);
                trigger.focus();
            }
        });

        selectEl.addEventListener('change', () => syncTriggerLabel(selectEl, wrap));
    });
    } finally {
        _enhancing = false;
    }
}

let _observerStarted = false;

export function observeCustomSelects(): void {
    enhanceCustomSelects(document);
    if (_observerStarted || typeof MutationObserver === 'undefined') return;
    _observerStarted = true;
    const obs = new MutationObserver(() => {
        enhanceCustomSelects(document);
    });
    obs.observe(document.body, { childList: true, subtree: true });
}
