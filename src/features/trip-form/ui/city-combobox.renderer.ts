import { currentLang, escapeHtml, t } from '../../../core';
import type { LangCode } from '../../../core';
import {
    CITY_REGION_ORDER,
    findCityEntry,
    formatCityCodeBadge,
    getCityAirport,
    getCityCountry,
    getCityLabel,
    type CityDropdownResult,
    type CityEntry,
    type CityRegion
} from '../domain/city-catalog';

export interface CityComboboxProps {
    id: string;
    name?: string;
    label: string;
    value: string;
    placeholder: string;
}

const REGION_LABEL_KEY: Record<CityRegion, string> = {
    domestic: 'city.groupDomestic',
    'east-asia': 'city.groupEastAsia',
    'southeast-asia': 'city.groupSoutheastAsia',
    global: 'city.groupGlobal'
};

export function flattenGroupedCities(items: CityEntry[]): CityEntry[] {
    const ordered: CityEntry[] = [];
    for (const region of CITY_REGION_ORDER) {
        for (const item of items) {
            if (item.region === region) ordered.push(item);
        }
    }
    return ordered;
}

export function renderCityCombobox(props: CityComboboxProps): string {
    const matched = findCityEntry(props.value);
    const codeBadge = matched ? formatCityCodeBadge(matched) : '';
    const isRoadHub = Boolean(matched && !matched.hasAirport);
    const listId = `${props.id}-listbox`;
    const nameAttr = props.name ? ` name="${escapeHtml(props.name)}"` : '';
    const badgeCls = `tp-city-iata tp-mono${isRoadHub ? ' is-road' : ''}`;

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
            <span class="${badgeCls}" data-city-iata${codeBadge ? '' : ' hidden'}>${escapeHtml(codeBadge)}</span>
            <button type="button" class="tp-city-toggle" data-city-toggle tabindex="-1" aria-label="${escapeHtml(props.label)}">▾</button>
        </div>
        <div class="tp-city-dropdown" id="${escapeHtml(listId)}" role="listbox" aria-label="${escapeHtml(props.label)}" hidden></div>
    </div>`;
}

export function renderCityDropdownMarkup(
    result: CityDropdownResult,
    selectedValue: string,
    activeIndex: number,
    lang: LangCode = currentLang()
): string {
    if (result.items.length === 0) {
        return `<div class="tp-city-empty">${escapeHtml(t('city.empty'))}</div>`;
    }
    const normSelected = selectedValue.trim().toLowerCase();
    let idx = 0;

    const groupsHtml = CITY_REGION_ORDER.map(region => {
        const list = result.items.filter(c => c.region === region);
        if (list.length === 0) return '';
        const title = t(REGION_LABEL_KEY[region]);
        const rows = list.map(c => {
            const label = getCityLabel(c, lang);
            const country = getCityCountry(c, lang);
            const airport = getCityAirport(c, lang);
            const metaText = c.hasAirport
                ? `${country} • ${airport}`
                : `${country} • ${t('city.noAirportTag').replace('{hub}', c.iata)}`;
            const badge = formatCityCodeBadge(c);
            const isSelected = label.toLowerCase() === normSelected;
            const isActive = idx === activeIndex;
            const curIdx = idx++;
            return `
            <button type="button" role="option"
                class="tp-city-opt${isSelected ? ' is-selected' : ''}${isActive ? ' is-active' : ''}"
                aria-selected="${isSelected ? 'true' : 'false'}"
                data-city-opt="${escapeHtml(label)}"
                data-city-code="${escapeHtml(badge)}"
                data-city-road="${c.hasAirport ? '0' : '1'}"
                data-city-idx="${curIdx}">
                <span class="tp-city-opt-main">
                    <strong>${escapeHtml(label)}</strong>
                    <small>${escapeHtml(metaText)}</small>
                </span>
                <span class="tp-city-opt-code tp-mono${c.hasAirport ? '' : ' is-road'}">${escapeHtml(badge)}</span>
            </button>`;
        }).join('');
        return `<div class="tp-city-group-label" role="presentation">${escapeHtml(title)}</div>${rows}`;
    }).join('');

    const hintHtml = result.hasMore
        ? `<div class="tp-city-hint" role="status">${escapeHtml(
            t('city.filterHint')
                .replace('{shown}', String(result.items.length))
                .replace('{total}', String(result.totalMatches))
        )}</div>`
        : '';

    return `${groupsHtml}${hintHtml}`;
}
