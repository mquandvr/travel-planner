import { clearAnchoredPopoverPosition, positionAnchoredElement } from '../../../common';
import { currentLang } from '../../../core';
import {
    DEFAULT_DROPDOWN_LIMIT,
    filterCitiesForDropdown,
    findCityEntry,
    formatCityCodeBadge,
    getCityLabel,
    type CityEntry
} from '../domain/city-catalog';
import {
    flattenGroupedCities,
    renderCityCombobox,
    renderCityDropdownMarkup,
    type CityComboboxProps
} from './city-combobox.renderer';

export { renderCityCombobox, renderCityDropdownMarkup, type CityComboboxProps };

export function bindCityComboboxes(root: HTMLElement): void {
    const combos = Array.from(root.querySelectorAll<HTMLElement>('[data-city-combo]'));

    const closeAll = (except?: HTMLElement) => {
        combos.forEach(box => {
            if (box === except) return;
            const listElement = box.querySelector<HTMLElement>('.tp-city-dropdown');
            const inputElement = box.querySelector<HTMLInputElement>('.tp-city-input');
            if (listElement) {
                clearAnchoredPopoverPosition(listElement);
                listElement.hidden = true;
            }
            inputElement?.setAttribute('aria-expanded', 'false');
            box.classList.remove('is-open');
        });
    };

    combos.forEach(box => {
        const inputElement = box.querySelector<HTMLInputElement>('.tp-city-input');
        const listElement = box.querySelector<HTMLElement>('.tp-city-dropdown');
        const toggleBtn = box.querySelector<HTMLButtonElement>('[data-city-toggle]');
        const iataEl = box.querySelector<HTMLElement>('[data-city-iata]');
        if (!inputElement || !listElement) return;

        let lastValid = inputElement.value.trim();
        let activeIdx = 0;
        let currentItems: CityEntry[] = [];
        let isSyncingSelection = false;

        const applyBadge = (code: string, isRoad: boolean) => {
            if (!iataEl) return;
            iataEl.textContent = code;
            iataEl.hidden = !code;
            iataEl.classList.toggle('is-road', isRoad);
        };

        const updateBadgeFromText = (val: string) => {
            const hit = findCityEntry(val);
            if (hit) applyBadge(formatCityCodeBadge(hit), !hit.hasAirport);
            else applyBadge('', false);
        };

        const selectEntry = (label: string, code: string, isRoad: boolean) => {
            const hasChanged = inputElement.value !== label;
            inputElement.value = label;
            lastValid = label;
            applyBadge(code, isRoad);
            clearAnchoredPopoverPosition(listElement);
            listElement.hidden = true;
            inputElement.setAttribute('aria-expanded', 'false');
            box.classList.remove('is-open');
            if (hasChanged) {
                isSyncingSelection = true;
                try {
                    inputElement.dispatchEvent(new Event('input', { bubbles: true }));
                    inputElement.dispatchEvent(new Event('change', { bubbles: true }));
                } finally {
                    isSyncingSelection = false;
                }
            }
        };

        const renderList = (query: string) => {
            const result = filterCitiesForDropdown(query, DEFAULT_DROPDOWN_LIMIT);
            currentItems = flattenGroupedCities(result.items);
            activeIdx = Math.min(activeIdx, Math.max(0, currentItems.length - 1));
            listElement.innerHTML = renderCityDropdownMarkup(result, lastValid, activeIdx, currentLang());
            listElement.querySelectorAll<HTMLButtonElement>('[data-city-opt]').forEach(btn => {
                btn.addEventListener('mousedown', e => {
                    e.preventDefault();
                    selectEntry(
                        btn.dataset.cityOpt || lastValid,
                        btn.dataset.cityCode || '',
                        btn.dataset.cityRoad === '1'
                    );
                });
            });
        };

        const clampDropdown = () => {
            if (!listElement.hidden && typeof window !== 'undefined') {
                positionAnchoredElement(inputElement, listElement, window, {
                    preferredAlign: 'left',
                    shouldMatchAnchorMinWidth: true
                });
            }
        };

        const openDropdown = (shouldShowAll: boolean) => {
            closeAll(box);
            activeIdx = 0;
            renderList(shouldShowAll ? '' : inputElement.value);
            listElement.hidden = false;
            inputElement.setAttribute('aria-expanded', 'true');
            box.classList.add('is-open');
            clampDropdown();
        };

        inputElement.addEventListener('focus', () => {
            inputElement.select();
            openDropdown(true);
        });

        inputElement.addEventListener('click', () => {
            if (listElement.hidden) openDropdown(true);
        });

        inputElement.addEventListener('input', () => {
            if (isSyncingSelection) return;
            activeIdx = 0;
            renderList(inputElement.value);
            if (listElement.hidden) {
                closeAll(box);
                listElement.hidden = false;
                inputElement.setAttribute('aria-expanded', 'true');
                box.classList.add('is-open');
                clampDropdown();
            }
            updateBadgeFromText(inputElement.value);
        });

        inputElement.addEventListener('keydown', e => {
            if (e.key === 'Escape') {
                inputElement.value = lastValid;
                updateBadgeFromText(lastValid);
                closeAll();
                return;
            }
            if (e.key === 'ArrowDown') {
                e.preventDefault();
                if (listElement.hidden) openDropdown(false);
                else if (currentItems.length > 0) {
                    activeIdx = (activeIdx + 1) % currentItems.length;
                    renderList(inputElement.value === lastValid ? '' : inputElement.value);
                    listElement.querySelector<HTMLElement>('.tp-city-opt.is-active')?.scrollIntoView({ block: 'nearest' });
                }
                return;
            }
            if (e.key === 'ArrowUp') {
                e.preventDefault();
                if (!listElement.hidden && currentItems.length > 0) {
                    activeIdx = (activeIdx - 1 + currentItems.length) % currentItems.length;
                    renderList(inputElement.value === lastValid ? '' : inputElement.value);
                    listElement.querySelector<HTMLElement>('.tp-city-opt.is-active')?.scrollIntoView({ block: 'nearest' });
                }
                return;
            }
            if (e.key === 'Enter' && !listElement.hidden && currentItems.length > 0) {
                e.preventDefault();
                const chosen = currentItems[activeIdx];
                selectEntry(getCityLabel(chosen, currentLang()), formatCityCodeBadge(chosen), !chosen.hasAirport);
            }
        });

        inputElement.addEventListener('blur', () => {
            setTimeout(() => {
                if (!box.contains(document.activeElement)) {
                    const hit = findCityEntry(inputElement.value);
                    if (hit) {
                        selectEntry(getCityLabel(hit, currentLang()), formatCityCodeBadge(hit), !hit.hasAirport);
                    } else if (!inputElement.value.trim()) {
                        selectEntry('', '', false);
                    } else {
                        lastValid = inputElement.value.trim();
                        updateBadgeFromText(lastValid);
                        listElement.hidden = true;
                        inputElement.setAttribute('aria-expanded', 'false');
                        box.classList.remove('is-open');
                    }
                }
            }, 120);
        });

        toggleBtn?.addEventListener('mousedown', e => {
            e.preventDefault();
            if (listElement.hidden) {
                inputElement.focus();
                openDropdown(true);
            } else {
                closeAll();
            }
        });
    });
}
