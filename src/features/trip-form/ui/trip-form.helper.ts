import { clearFieldError, currentLang, escapeHtml, t } from '../../../core';
import type { FieldErrorSpec, TripRequest } from '../../../core';
import { calcDaysBetween, formatDisplayDate, parseDisplayDate } from '../domain/trip-form.validator';
import { renderCalendarPopover, type CalendarViewState } from './date-range-picker';
import { renderCityCombobox } from './city-combobox';
import { readSelectedSideCitiesFromDom, renderSideCitiesPicker } from './side-cities-picker.helper';
import { buildCityStayLegs } from '../domain/nearby-cities.helper';

export function parseIsoYearMonth(iso: string): { year: number; month: number } {
    const dt = new Date(`${iso}T00:00:00`);
    const ref = Number.isNaN(dt.getTime()) ? new Date() : dt;
    return { year: ref.getFullYear(), month: ref.getMonth() };
}

export function formatDaysNightsLabel(days: number): string {
    const safeDays = Math.max(1, Math.round(days) || 1);
    const nights = Math.max(0, safeDays - 1);
    return t('form.daysAutoLabel')
        .replace('{days}', String(safeDays))
        .replace('{nights}', String(nights));
}

export function buildTripFormMarkup(s: TripRequest, cal: CalendarViewState): string {
    const canSubmit = Boolean(s.origin.trim() && s.destination.trim());
    return `
    <section class="tp-form-card" aria-labelledby="tp-form-heading">
        <div class="tp-view-back-row">
            <button type="button" class="btn btn-sm tp-back-home-btn" id="btn-form-back-home">${escapeHtml(t('res.btnBackHome'))}</button>
        </div>
        <header class="tp-section-head">
            <h2 id="tp-form-heading">${escapeHtml(t('form.heading'))}</h2>
            <p class="tp-lead">${escapeHtml(t('form.lead'))}</p>
        </header>

        <form id="tp-trip-form" class="tp-form" novalidate>
            <fieldset class="tp-fieldset">
                <legend>${escapeHtml(t('form.sectionRoute'))}</legend>
                <div class="tp-route-row">
                    ${renderCityCombobox({
                        id: 'tp-origin',
                        name: 'origin',
                        label: `${t('form.origin')} *`,
                        value: s.origin,
                        placeholder: t('form.originPh')
                    })}
                    <button type="button" class="btn btn-sm tp-route-swap-btn" id="btn-swap-route"
                        aria-label="${escapeHtml(t('city.swapAria'))}" title="${escapeHtml(t('city.swapAria'))}">⇄</button>
                    ${renderCityCombobox({
                        id: 'tp-destination',
                        name: 'destination',
                        label: `${t('form.destination')} *`,
                        value: s.destination,
                        placeholder: t('form.destinationPh')
                    })}
                </div>
                <div id="tp-side-cities-host" class="tp-side-cities-host">${renderSideCitiesPicker(s.destination, s.sideCities || [])}</div>
                <div class="tp-grid tp-grid-5">
                    <label class="tp-field">
                        <span>${escapeHtml(t('form.departDate'))} *</span>
                        <div class="tp-date-input-wrap">
                            <input type="hidden" id="tp-depart" name="departDate" value="${escapeHtml(s.departDate)}">
                            <input type="text" id="tp-depart-display" inputmode="numeric" autocomplete="off"
                                value="${escapeHtml(formatDisplayDate(s.departDate))}"
                                placeholder="dd/MM/yyyy" aria-label="${escapeHtml(t('form.departDate'))} (dd/MM/yyyy)">
                            <button type="button" class="tp-date-trigger" data-open-cal="depart" aria-label="${escapeHtml(t('form.calOpenDepart'))}"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg></button>
                        </div>
                    </label>
                    <label class="tp-field">
                        <span>${escapeHtml(t('form.returnDate'))} *</span>
                        <div class="tp-date-input-wrap">
                            <input type="hidden" id="tp-return" name="returnDate" value="${escapeHtml(s.returnDate)}">
                            <input type="text" id="tp-return-display" inputmode="numeric" autocomplete="off"
                                value="${escapeHtml(formatDisplayDate(s.returnDate))}"
                                placeholder="dd/MM/yyyy" aria-label="${escapeHtml(t('form.returnDate'))} (dd/MM/yyyy)">
                            <button type="button" class="tp-date-trigger" data-open-cal="return" aria-label="${escapeHtml(t('form.calOpenReturn'))}"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg></button>
                        </div>
                    </label>
                    <label class="tp-field">
                        <span>${escapeHtml(t('form.days'))}</span>
                        <input type="hidden" id="tp-days" name="days" value="${s.days}">
                        <input type="text" id="tp-days-display" class="tp-days-readonly" readonly tabindex="-1"
                            value="${escapeHtml(formatDaysNightsLabel(s.days))}"
                            aria-label="${escapeHtml(t('form.days'))}">
                    </label>
                    <label class="tp-field">
                        <span>${escapeHtml(t('form.adults'))}</span>
                        <input type="number" id="tp-adults" name="adults" min="1" max="20" value="${s.adults}">
                    </label>
                    <label class="tp-field">
                        <span>${escapeHtml(t('form.children'))}</span>
                        <input type="number" id="tp-children" name="children" min="0" max="15" value="${s.children}">
                    </label>
                </div>
                <div id="tp-cal-host">${renderCalendarPopover(cal, s.departDate, s.returnDate)}</div>
            </fieldset>

            <fieldset class="tp-fieldset">
                <legend>${escapeHtml(t('form.sectionStyle'))}</legend>
                <div class="tp-grid tp-grid-2">
                    <label class="tp-field">
                        <span>${escapeHtml(t('form.tripStyle'))}</span>
                        <select id="tp-trip-style" name="tripStyle" aria-label="${escapeHtml(t('form.tripStyle'))}">
                            <option value="balanced"${s.tripStyle === 'balanced' ? ' selected' : ''}>${escapeHtml(t('form.styleBalanced'))}</option>
                            <option value="relax"${s.tripStyle === 'relax' ? ' selected' : ''}>${escapeHtml(t('form.styleRelax'))}</option>
                            <option value="food"${s.tripStyle === 'food' ? ' selected' : ''}>${escapeHtml(t('form.styleFood'))}</option>
                            <option value="family"${s.tripStyle === 'family' ? ' selected' : ''}>${escapeHtml(t('form.styleFamily'))}</option>
                        </select>
                    </label>
                    <label class="tp-field">
                        <span>${escapeHtml(t('form.extraNotes'))}</span>
                        <input type="text" id="tp-extra-notes" name="extraNotes"
                            value="${escapeHtml(s.extraNotes)}"
                            placeholder="${escapeHtml(t('form.extraNotesPh'))}">
                    </label>
                </div>
            </fieldset>

            <div id="tp-form-error" class="tp-form-error" role="alert" hidden></div>

            <div class="tp-form-footer">
                <button type="button" class="btn" id="btn-reset-form">${escapeHtml(t('form.btnReset'))}</button>
                <button type="submit" class="btn btn-accent tp-btn-lg" id="btn-submit-trip"${canSubmit ? '' : ' disabled'}>${escapeHtml(t('form.btnSubmit'))}</button>
            </div>
        </form>
    </section>`;
}

export function readTripFormValues(root: HTMLElement, state: TripRequest): TripRequest {
    const val = (id: string) => (root.querySelector(`#${id}`) as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | null)?.value?.trim() ?? '';
    const num = (id: string, fallback: number) => {
        const parsed = Number(val(id));
        return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
    };
    const destination = val('tp-destination');
    const days = Math.max(1, num('tp-days', 1));
    const lang = currentLang();
    const domSideCities = readSelectedSideCitiesFromDom(root);
    const sideCities = domSideCities.length > 0 ? domSideCities : undefined;
    const cityLegs = sideCities ? buildCityStayLegs(destination, sideCities, days, lang) : undefined;
    return {
        origin: val('tp-origin'),
        destination,
        ...(sideCities ? { sideCities } : {}),
        ...(cityLegs ? { cityLegs } : {}),
        departDate: val('tp-depart'),
        returnDate: val('tp-return'),
        days,
        adults: Math.max(1, num('tp-adults', 2)),
        children: Math.max(0, num('tp-children', 0)),
        flightCabin: state.flightCabin || '',
        flightTime: state.flightTime || '',
        directOnly: Boolean(state.directOnly),
        flightNotes: state.flightNotes || '',
        hotelStars: state.hotelStars || '',
        hotelPropertyTypes: state.hotelPropertyTypes || [],
        hotelPropertyType: state.hotelPropertyType || '',
        hotelMinRating: state.hotelMinRating || '',
        hotelBedType: state.hotelBedType || '',
        hotelRooms: Math.max(1, state.hotelRooms || 1),
        hotelPerks: state.hotelPerks || [],
        hotelArea: state.hotelArea || '',
        hotelAmenities: state.hotelAmenities || '',
        hotelBudget: state.hotelBudget || '',
        tripStyle: val('tp-trip-style') || 'balanced',
        extraNotes: val('tp-extra-notes'),
        lang
    };
}

export function applyTripFormDates(root: HTMLElement, departIso: string, returnIso: string): void {
    const departEl = root.querySelector<HTMLInputElement>('#tp-depart');
    const returnEl = root.querySelector<HTMLInputElement>('#tp-return');
    const departDisplayInput = root.querySelector<HTMLInputElement>('#tp-depart-display');
    const returnDisplayInput = root.querySelector<HTMLInputElement>('#tp-return-display');
    const daysEl = root.querySelector<HTMLInputElement>('#tp-days');

    if (departEl) departEl.value = departIso;
    if (returnEl) returnEl.value = returnIso;
    if (departDisplayInput) departDisplayInput.value = formatDisplayDate(departIso);
    if (returnDisplayInput) returnDisplayInput.value = formatDisplayDate(returnIso);
    const days = calcDaysBetween(departIso, returnIso);
    const daysDisplayInput = root.querySelector<HTMLInputElement>('#tp-days-display');
    if (daysEl && days >= 1) {
        daysEl.value = String(days);
        if (daysDisplayInput) daysDisplayInput.value = formatDaysNightsLabel(days);
    }
    clearFieldError(departDisplayInput);
    clearFieldError(returnDisplayInput);
}

export function collectSubmitFieldErrors(
    root: HTMLElement,
    req: TripRequest,
    departDisp: HTMLInputElement | null,
    returnDisp: HTMLInputElement | null
): FieldErrorSpec[] {
    const originEl = root.querySelector<HTMLInputElement>('#tp-origin');
    const destEl = root.querySelector<HTMLInputElement>('#tp-destination');
    const adultsEl = root.querySelector<HTMLInputElement>('#tp-adults');
    const rawAdults = adultsEl?.value.trim() ?? '';
    const parsedAdults = Number(rawAdults);
    const fieldErrors: FieldErrorSpec[] = [];

    if (!req.origin.trim()) fieldErrors.push({ el: originEl, message: t('form.errOrigin') });
    if (!req.destination.trim()) fieldErrors.push({ el: destEl, message: t('form.errDestination') });
    const rawDepText = departDisp ? departDisp.value.trim() : req.departDate;
    const rawRetText = returnDisp ? returnDisp.value.trim() : req.returnDate;
    const parsedDep = parseDisplayDate(rawDepText);
    const parsedRet = parseDisplayDate(rawRetText);
    if (!parsedDep) fieldErrors.push({ el: departDisp, message: t('form.errDateFormat') });
    if (!parsedRet) {
        fieldErrors.push({ el: returnDisp, message: t('form.errDateFormat') });
    } else if (parsedDep && calcDaysBetween(parsedDep, parsedRet) < 1) {
        fieldErrors.push({ el: returnDisp, message: t('form.errDates') });
    }
    if (!rawAdults || !Number.isFinite(parsedAdults) || parsedAdults < 1) {
        fieldErrors.push({ el: adultsEl, message: t('form.errAdults') });
    }
    return fieldErrors;
}
