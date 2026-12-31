import { currentLang, escapeHtml, t, type LangCode } from '../../../core';
import {
    formatRailDurationCompact,
    getNearbySideCitiesForDestination,
    matchSelectedSideCities
} from '../domain/nearby-cities.helper';

export function renderSideCitiesPicker(
    destination: string,
    selectedSideCities: string[] = [],
    lang: LangCode = currentLang()
): string {
    const options = getNearbySideCitiesForDestination(destination);
    if (options.length === 0) return '';
    const isEn = lang === 'en';
    const selectedCodes = new Set(matchSelectedSideCities(destination, selectedSideCities).map(o => o.cityCode));

    return `
    <div class="tp-side-cities-box" data-side-cities-dest="${escapeHtml(destination)}">
        <div class="tp-side-cities-head">
            <span class="tp-side-cities-label">${escapeHtml(t('form.sideCitiesLabel'))}</span>
            <span class="tp-side-cities-hint">${escapeHtml(t('form.sideCitiesHint'))}</span>
        </div>
        <div class="tp-side-cities-strip" role="group" aria-label="${escapeHtml(t('form.sideCitiesLabel'))}">
            ${options.map(opt => {
                const isPicked = selectedCodes.has(opt.cityCode);
                const name = isEn ? opt.nameEn : opt.nameVi;
                const modeTag = opt.transitMode === 'hsr' ? 'HSR' : (isEn ? 'Rail' : 'Tàu');
                const dur = formatRailDurationCompact(opt.railDurationMin, lang);
                const stationTitle = isEn ? opt.railStationEn : opt.railStationVi;
                return `<button type="button"
                    class="tp-pill tp-side-city-chip${isPicked ? ' is-active' : ''}"
                    data-side-city-code="${escapeHtml(opt.cityCode)}"
                    aria-pressed="${isPicked ? 'true' : 'false'}"
                    title="${escapeHtml(stationTitle)}">
                    <span class="tp-side-city-mark" aria-hidden="true">${isPicked ? '✓' : '+'}</span>
                    <span>${escapeHtml(name)}</span>
                    <small class="tp-mono">${escapeHtml(dur)} ${escapeHtml(modeTag)}</small>
                </button>`;
            }).join('')}
        </div>
    </div>`;
}

export function readSelectedSideCitiesFromDom(root: HTMLElement): string[] {
    if (!root || typeof root.querySelectorAll !== 'function') return [];
    const active: string[] = [];
    root.querySelectorAll<HTMLButtonElement>('[data-side-city-code][aria-pressed="true"]').forEach(btn => {
        const code = (btn.dataset.sideCityCode || '').trim();
        if (code && !active.includes(code)) active.push(code);
    });
    return active;
}

export function syncSideCitiesHost(
    root: HTMLElement,
    destination: string,
    selectedSideCities: string[],
    onSelectionChanged: (next: string[]) => void
): void {
    const host = root.querySelector<HTMLElement>('#tp-side-cities-host');
    if (!host) return;
    const validSelected = matchSelectedSideCities(destination, selectedSideCities).map(o => o.cityCode);
    host.innerHTML = renderSideCitiesPicker(destination, validSelected);
    host.querySelectorAll<HTMLButtonElement>('[data-side-city-code]').forEach(btn => {
        btn.addEventListener('click', () => {
            const isNextPressed = btn.getAttribute('aria-pressed') !== 'true';
            btn.setAttribute('aria-pressed', isNextPressed ? 'true' : 'false');
            btn.classList.toggle('is-active', isNextPressed);
            const mark = btn.querySelector('.tp-side-city-mark');
            if (mark) mark.textContent = isNextPressed ? '✓' : '+';
            onSelectionChanged(readSelectedSideCitiesFromDom(host));
        });
    });
}
