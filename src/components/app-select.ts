import { escapeHtml } from '../core';

function closeAllSelectMenus(except?: HTMLElement): void {
    document.querySelectorAll<HTMLElement>('.tp-cselect-wrap.is-open').forEach(wrap => {
        if (wrap === except) return;
        wrap.classList.remove('is-open');
        const triggerButton = wrap.querySelector<HTMLButtonElement>('.tp-cselect-trigger');
        const menuElement = wrap.querySelector<HTMLElement>('.tp-cselect-menu');
        triggerButton?.setAttribute('aria-expanded', 'false');
        if (menuElement) menuElement.hidden = true;
    });
}

let _isGlobalBound = false;

function bindGlobalClose(): void {
    if (_isGlobalBound || typeof document === 'undefined') return;
    _isGlobalBound = true;
    document.addEventListener('click', e => {
        const targetElement = e.target as HTMLElement | null;
        if (!targetElement?.closest('.tp-cselect-wrap')) {
            closeAllSelectMenus();
        }
    });
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape') closeAllSelectMenus();
    });
}

function buildOptionsMarkup(selectEl: HTMLSelectElement): string {
    return Array.from(selectEl.options).map(opt => {
        const isActive = opt.value === selectEl.value;
        return `<button type="button" class="tp-cselect-opt${isActive ? ' is-selected' : ''}" role="option" aria-selected="${isActive ? 'true' : 'false'}" data-cval="${escapeHtml(opt.value)}">${escapeHtml(opt.textContent || opt.value)}</button>`;
    }).join('');
}

function syncTriggerLabel(selectEl: HTMLSelectElement, wrap: HTMLElement): void {
    const labelEl = wrap.querySelector<HTMLElement>('.tp-cselect-label');
    const selectedOption = selectEl.options[selectEl.selectedIndex];
    if (labelEl) labelEl.textContent = selectedOption?.textContent || selectEl.value || '';
    wrap.querySelectorAll<HTMLButtonElement>('.tp-cselect-opt').forEach(btn => {
        const isSel = btn.dataset.cval === selectEl.value;
        btn.classList.toggle('is-selected', isSel);
        btn.setAttribute('aria-selected', isSel ? 'true' : 'false');
    });
}

let _isEnhancing = false;

export function enhanceCustomSelects(root: ParentNode = document): void {
    if (typeof document === 'undefined' || _isEnhancing) return;
    _isEnhancing = true;
    try {
        bindGlobalClose();

    root.querySelectorAll<HTMLSelectElement>('select').forEach(selectEl => {
        if (selectEl.dataset.cselectBound === '1') {
            const wrapElement = selectEl.closest<HTMLElement>('.tp-cselect-wrap');
            if (wrapElement) {
                const menuElement = wrapElement.querySelector<HTMLElement>('.tp-cselect-menu');
                if (menuElement) {
                    menuElement.innerHTML = buildOptionsMarkup(selectEl);
                }
                const triggerButton = wrapElement.querySelector<HTMLButtonElement>('.tp-cselect-trigger');
                const freshAria = selectEl.getAttribute('aria-label');
                if (triggerButton && freshAria) triggerButton.setAttribute('aria-label', freshAria);
                syncTriggerLabel(selectEl, wrapElement);
            }
            return;
        }

        selectEl.dataset.cselectBound = '1';
        const wrapDiv = document.createElement('div');
        wrapDiv.className = 'tp-cselect-wrap';
        if (selectEl.classList.contains('tp-pref-select') || selectEl.classList.contains('tp-place-day-select')) {
            wrapDiv.classList.add('is-compact');
        }

        const parent = selectEl.parentNode;
        if (!parent) return;
        parent.insertBefore(wrapDiv, selectEl);
        wrapDiv.appendChild(selectEl);
        selectEl.classList.add('tp-cselect-native');
        selectEl.tabIndex = -1;
        selectEl.setAttribute('aria-hidden', 'true');

        const triggerButton = document.createElement('button');
        triggerButton.type = 'button';
        triggerButton.className = 'tp-cselect-trigger';
        triggerButton.setAttribute('role', 'combobox');
        triggerButton.setAttribute('aria-haspopup', 'listbox');
        triggerButton.setAttribute('aria-expanded', 'false');
        const ariaLabel = selectEl.getAttribute('aria-label');
        const ariaLabelledBy = selectEl.getAttribute('aria-labelledby');
        if (ariaLabel) {
            triggerButton.setAttribute('aria-label', ariaLabel);
        } else if (ariaLabelledBy) {
            triggerButton.setAttribute('aria-labelledby', ariaLabelledBy);
        } else {
            const linkedLabel = (selectEl.id
                ? document.querySelector<HTMLLabelElement>(`label[for="${CSS.escape(selectEl.id)}"]`)
                : null) || selectEl.closest('label');
            const labelText = linkedLabel
                ? (linkedLabel.querySelector('span')?.textContent || linkedLabel.textContent || '').trim()
                : '';
            if (labelText) triggerButton.setAttribute('aria-label', labelText);
        }

        const labelSpan = document.createElement('span');
        labelSpan.className = 'tp-cselect-label';
        const chevronSpan = document.createElement('span');
        chevronSpan.className = 'tp-cselect-chev';
        chevronSpan.setAttribute('aria-hidden', 'true');
        chevronSpan.innerHTML = `<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8l4 4 4-4"/></svg>`;
        triggerButton.append(labelSpan, chevronSpan);

        const menuDiv = document.createElement('div');
        menuDiv.className = 'tp-cselect-menu';
        menuDiv.setAttribute('role', 'listbox');
        menuDiv.hidden = true;
        menuDiv.innerHTML = buildOptionsMarkup(selectEl);

        wrapDiv.append(triggerButton, menuDiv);
        syncTriggerLabel(selectEl, wrapDiv);

        const toggleMenu = (shouldOpen?: boolean) => {
            const isNextActive = typeof shouldOpen === 'boolean' ? shouldOpen : menuDiv.hidden;
            if (isNextActive) closeAllSelectMenus(wrapDiv);
            wrapDiv.classList.toggle('is-open', isNextActive);
            triggerButton.setAttribute('aria-expanded', isNextActive ? 'true' : 'false');
            menuDiv.hidden = !isNextActive;
        };

        triggerButton.addEventListener('click', () => toggleMenu());
        triggerButton.addEventListener('keydown', e => {
            if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                toggleMenu(true);
                const activeOptionButton = menuDiv.querySelector<HTMLButtonElement>('.tp-cselect-opt.is-selected')
                    || menuDiv.querySelector<HTMLButtonElement>('.tp-cselect-opt');
                activeOptionButton?.focus();
            }
        });

        menuDiv.addEventListener('click', e => {
            const optBtn = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>('.tp-cselect-opt');
            if (!optBtn) return;
            const nextVal = optBtn.dataset.cval ?? '';
            if (selectEl.value !== nextVal) {
                selectEl.value = nextVal;
                selectEl.dispatchEvent(new Event('change', { bubbles: true }));
            }
            syncTriggerLabel(selectEl, wrapDiv);
            toggleMenu(false);
            triggerButton.focus();
        });

        menuDiv.addEventListener('keydown', e => {
            const opts = Array.from(menuDiv.querySelectorAll<HTMLButtonElement>('.tp-cselect-opt'));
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
                triggerButton.focus();
            }
        });

        selectEl.addEventListener('change', () => syncTriggerLabel(selectEl, wrapDiv));
    });
    } finally {
        _isEnhancing = false;
    }
}
