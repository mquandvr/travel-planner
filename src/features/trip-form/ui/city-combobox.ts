import { currentLang, escapeHtml, t } from '../../../core';
import {
    findCityEntry,
    getCityCountry,
    getCityLabel,
    searchCities,
    type CityEntry
} from '../domain/city-catalog';

export interface CityComboboxProps {
    id: string;
    name?: string;
    label: string;
    value: string;
    placeholder: string;
}

export function renderCityCombobox(props: CityComboboxProps): string {
    const matched = findCityEntry(props.value);
    const codeBadge = matched ? matched.iata : '';
    const listId = `${props.id}-listbox`;
    const nameAttr = props.name ? ` name="${escapeHtml(props.name)}"` : '';

    return `
    <div class="tp-inline-field is-city tp-city-combo" data-city-combo="${escapeHtml(props.id)}">
        <label for="${escapeHtml(props.id)}">${escapeHtml(props.label)}</label>
        <div class="tp-city-input-wrap">
            <input type="text" id="${escapeHtml(props.id)}"${nameAttr} class="tp-city-input"
                value="${escapeHtml(props.value)}"
                placeholder="${escapeHtml(props.placeholder)}"
                autocomplete="off"
                role="combobox"
                aria-expanded="false"
                aria-autocomplete="list"
                aria-controls="${escapeHtml(listId)}"
                required>
            ${codeBadge ? `<span class="tp-city-iata tp-mono" data-city-iata>${escapeHtml(codeBadge)}</span>` : '<span class="tp-city-iata tp-mono" data-city-iata hidden></span>'}
            <button type="button" class="tp-city-toggle" data-city-toggle tabindex="-1" aria-label="${escapeHtml(props.label)}">▾</button>
        </div>
        <div class="tp-city-dropdown" id="${escapeHtml(listId)}" role="listbox" aria-label="${escapeHtml(props.label)}" hidden></div>
    </div>`;
}

function renderOptionsMarkup(items: CityEntry[], selectedValue: string, activeIndex: number): string {
    const lang = currentLang();
    if (items.length === 0) {
        return `<div class="tp-city-empty">${escapeHtml(t('city.empty'))}</div>`;
    }
    const domestic = items.filter(c => c.group === 'domestic');
    const intl = items.filter(c => c.group === 'intl');
    let idx = 0;

    const renderGroup = (title: string, list: CityEntry[]): string => {
        if (list.length === 0) return '';
        const rows = list.map(c => {
            const label = getCityLabel(c, lang);
            const country = getCityCountry(c, lang);
            const isSelected = label.toLowerCase() === selectedValue.trim().toLowerCase();
            const isActive = idx === activeIndex;
            const curIdx = idx++;
            return `
            <button type="button" role="option"
                class="tp-city-opt${isSelected ? ' is-selected' : ''}${isActive ? ' is-active' : ''}"
                aria-selected="${isSelected ? 'true' : 'false'}"
                data-city-opt="${escapeHtml(label)}"
                data-city-code="${escapeHtml(c.iata)}"
                data-city-idx="${curIdx}">
                <span class="tp-city-opt-main">
                    <strong>${escapeHtml(label)}</strong>
                    <small>${escapeHtml(country)}</small>
                </span>
                <span class="tp-city-opt-code tp-mono">${escapeHtml(c.iata)}</span>
            </button>`;
        }).join('');
        return `<div class="tp-city-group-label">${escapeHtml(title)}</div>${rows}`;
    };

    return `${renderGroup(t('city.groupDomestic'), domestic)}${renderGroup(t('city.groupIntl'), intl)}`;
}

export function bindCityComboboxes(root: HTMLElement): void {
    const combos = Array.from(root.querySelectorAll<HTMLElement>('[data-city-combo]'));

    const closeAll = (except?: HTMLElement) => {
        combos.forEach(box => {
            if (box === except) return;
            const listElement = box.querySelector<HTMLElement>('.tp-city-dropdown');
            const inputInput = box.querySelector<HTMLInputElement>('.tp-city-input');
            if (listElement) listElement.hidden = true;
            inputInput?.setAttribute('aria-expanded', 'false');
            box.classList.remove('is-open');
        });
    };

    combos.forEach(box => {
        const inputInput = box.querySelector<HTMLInputElement>('.tp-city-input');
        const listElement = box.querySelector<HTMLElement>('.tp-city-dropdown');
        const toggleBtn = box.querySelector<HTMLButtonElement>('[data-city-toggle]');
        const iataEl = box.querySelector<HTMLElement>('[data-city-iata]');
        if (!inputInput || !listElement) return;

        let lastValid = inputInput.value.trim();
        let activeIdx = 0;
        let currentItems: CityEntry[] = [];

        const updateBadge = (val: string) => {
            if (!iataEl) return;
            const hit = findCityEntry(val);
            if (hit) {
                iataEl.textContent = hit.iata;
                iataEl.hidden = false;
            } else {
                iataEl.textContent = '';
                iataEl.hidden = true;
            }
        };

        const selectEntry = (label: string, code: string) => {
            const hasChanged = inputInput.value !== label;
            inputInput.value = label;
            lastValid = label;
            if (iataEl) {
                iataEl.textContent = code;
                iataEl.hidden = !code;
            }
            listElement.hidden = true;
            inputInput.setAttribute('aria-expanded', 'false');
            box.classList.remove('is-open');
            if (hasChanged) {
                inputInput.dispatchEvent(new Event('input', { bubbles: true }));
                inputInput.dispatchEvent(new Event('change', { bubbles: true }));
            }
        };

        const renderList = (query: string) => {
            currentItems = searchCities(query);
            activeIdx = Math.min(activeIdx, Math.max(0, currentItems.length - 1));
            listElement.innerHTML = renderOptionsMarkup(currentItems, lastValid, activeIdx);
            listElement.querySelectorAll<HTMLButtonElement>('[data-city-opt]').forEach(btn => {
                btn.addEventListener('mousedown', e => {
                    e.preventDefault();
                    selectEntry(btn.dataset.cityOpt || lastValid, btn.dataset.cityCode || '');
                });
            });
        };

        const openDropdown = (shouldShowAll: boolean) => {
            closeAll(box);
            activeIdx = 0;
            renderList(shouldShowAll ? '' : inputInput.value);
            listElement.hidden = false;
            inputInput.setAttribute('aria-expanded', 'true');
            box.classList.add('is-open');
        };

        inputInput.addEventListener('focus', () => {
            inputInput.select();
            openDropdown(true);
        });

        inputInput.addEventListener('click', () => {
            if (listElement.hidden) openDropdown(true);
        });

        inputInput.addEventListener('input', () => {
            activeIdx = 0;
            renderList(inputInput.value);
            if (listElement.hidden) {
                closeAll(box);
                listElement.hidden = false;
                inputInput.setAttribute('aria-expanded', 'true');
                box.classList.add('is-open');
            }
            updateBadge(inputInput.value);
        });

        inputInput.addEventListener('keydown', e => {
            if (e.key === 'Escape') {
                inputInput.value = lastValid;
                updateBadge(lastValid);
                closeAll();
                return;
            }
            if (e.key === 'ArrowDown') {
                e.preventDefault();
                if (listElement.hidden) openDropdown(false);
                else if (currentItems.length > 0) {
                    activeIdx = (activeIdx + 1) % currentItems.length;
                    renderList(inputInput.value === lastValid ? '' : inputInput.value);
                    listElement.querySelector<HTMLElement>('.tp-city-opt.is-active')?.scrollIntoView({ block: 'nearest' });
                }
                return;
            }
            if (e.key === 'ArrowUp') {
                e.preventDefault();
                if (!listElement.hidden && currentItems.length > 0) {
                    activeIdx = (activeIdx - 1 + currentItems.length) % currentItems.length;
                    renderList(inputInput.value === lastValid ? '' : inputInput.value);
                    listElement.querySelector<HTMLElement>('.tp-city-opt.is-active')?.scrollIntoView({ block: 'nearest' });
                }
                return;
            }
            if (e.key === 'Enter' && !listElement.hidden && currentItems.length > 0) {
                e.preventDefault();
                const chosen = currentItems[activeIdx] || currentItems[0];
                selectEntry(getCityLabel(chosen, currentLang()), chosen.iata);
            }
        });

        inputInput.addEventListener('blur', () => {
            setTimeout(() => {
                if (!box.contains(document.activeElement)) {
                    const hit = findCityEntry(inputInput.value);
                    if (hit) {
                        selectEntry(getCityLabel(hit, currentLang()), hit.iata);
                    } else if (!inputInput.value.trim()) {
                        selectEntry('', '');
                    } else {
                        lastValid = inputInput.value.trim();
                        updateBadge(lastValid);
                        listElement.hidden = true;
                        inputInput.setAttribute('aria-expanded', 'false');
                        box.classList.remove('is-open');
                    }
                }
            }, 120);
        });

        toggleBtn?.addEventListener('mousedown', e => {
            e.preventDefault();
            if (listElement.hidden) {
                inputInput.focus();
                openDropdown(true);
            } else {
                closeAll();
            }
        });
    });
}
