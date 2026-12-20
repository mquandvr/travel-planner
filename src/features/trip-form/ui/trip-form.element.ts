import {
    CoreElement,
    defineElement,
    currentLang,
    t,
    applyFieldErrors,
    clearAllFormErrors,
    clearFieldError,
    bindAutoClearErrors
} from '../../../core';
import type { TripRequest } from '../../../core';
import {
    addDaysToIso,
    createDefaultTripRequest,
    formatDisplayDate,
    parseDisplayDate,
    validateTripRequest
} from '../domain/trip-form.validator';
import { bindCalendarPopover, renderCalendarPopover, type CalendarViewState } from './date-range-picker';
import { bindCityComboboxes } from './city-combobox';
import { findCityEntry } from '../domain/city-catalog';
import { showToast } from '../../notifications';
import { enhanceCustomSelects } from '../../../components/app-select';
import {
    applyTripFormDates,
    buildTripFormMarkup,
    collectSubmitFieldErrors,
    formatDaysNightsLabel,
    parseIsoYearMonth,
    readTripFormValues
} from './trip-form.helper';

export class TripFormElement extends CoreElement {
    private _state: TripRequest = createDefaultTripRequest(currentLang());
    private _cal: CalendarViewState = {
        open: false,
        picking: 'depart',
        ...(() => {
            const ym = parseIsoYearMonth(this._state.departDate);
            return { viewYear: ym.year, viewMonth: ym.month };
        })()
    };

    public setRequest(req: TripRequest): void {
        this._state = { ...req, lang: currentLang() };
        const ym = parseIsoYearMonth(this._state.departDate);
        this._cal = { open: false, picking: 'depart', viewYear: ym.year, viewMonth: ym.month };
        this.renderView();
    }

    public resetForNewTrip(): void {
        const fresh = createDefaultTripRequest(currentLang());
        this._state = {
            ...fresh,
            destination: '',
            flightNotes: '',
            extraNotes: ''
        };
        const ym = parseIsoYearMonth(this._state.departDate);
        this._cal = { open: false, picking: 'depart', viewYear: ym.year, viewMonth: ym.month };
        this.renderView();
    }

    public refreshLanguage(): void {
        this._state = { ...this.readFormValues(), lang: currentLang() };
        this.renderView();
    }

    protected template(): string {
        return this.buildMarkup();
    }

    protected onMount(): void {
        this.bindEvents();
    }

    private renderView(): void {
        this.innerHTML = this.buildMarkup();
        this.bindEvents();
        enhanceCustomSelects(this);
    }

    private renderCalendarHost(): void {
        const host = this.querySelector<HTMLElement>('#tp-cal-host');
        if (!host) return;
        const departIso = this.querySelector<HTMLInputElement>('#tp-depart')?.value || this._state.departDate;
        const returnIso = this.querySelector<HTMLInputElement>('#tp-return')?.value || this._state.returnDate;
        host.innerHTML = renderCalendarPopover(this._cal, departIso, returnIso);
        this.bindCalendarEvents();
    }

    private buildMarkup(): string {
        return buildTripFormMarkup(this._state, this._cal);
    }

    private readFormValues(): TripRequest {
        return readTripFormValues(this, this._state);
    }

    private applyDateValues(departIso: string, returnIso: string): void {
        applyTripFormDates(this, departIso, returnIso);
    }

    private openCalendar(mode: 'depart' | 'return'): void {
        const refIso = mode === 'return'
            ? (this.querySelector<HTMLInputElement>('#tp-return')?.value || this._state.returnDate)
            : (this.querySelector<HTMLInputElement>('#tp-depart')?.value || this._state.departDate);
        const ym = parseIsoYearMonth(refIso);
        this._cal = { open: true, picking: mode, viewYear: ym.year, viewMonth: ym.month };
        this.renderCalendarHost();
    }

    private bindCalendarEvents(): void {
        bindCalendarPopover({
            root: this,
            getCal: () => this._cal,
            getState: () => this._state,
            applyDates: (d, r) => this.applyDateValues(d, r),
            rerender: () => this.renderCalendarHost()
        });
    }

    private bindEvents(): void {
        const form = this.querySelector<HTMLFormElement>('#tp-trip-form');
        const departDisp = this.querySelector<HTMLInputElement>('#tp-depart-display');
        const returnDisp = this.querySelector<HTMLInputElement>('#tp-return-display');
        const daysEl = this.querySelector<HTMLInputElement>('#tp-days');
        const errBox = this.querySelector<HTMLElement>('#tp-form-error');
        const origEl = this.querySelector<HTMLInputElement>('#tp-origin');
        const destEl = this.querySelector<HTMLInputElement>('#tp-destination');
        const submitBtn = this.querySelector<HTMLButtonElement>('#btn-submit-trip');
        bindAutoClearErrors(form);
        bindCityComboboxes(this);

        const syncSubmitState = () => {
            if (!submitBtn) return;
            const origVal = origEl?.value.trim() || '';
            const destVal = destEl?.value.trim() || '';
            submitBtn.disabled = !origVal || !destVal;
        };
        const syncIataBadge = (inputEl: HTMLInputElement | null) => {
            const badge = inputEl?.closest('[data-city-combo]')?.querySelector<HTMLElement>('[data-city-iata]');
            if (!badge || !inputEl) return;
            const hit = findCityEntry(inputEl.value);
            badge.textContent = hit ? hit.iata : '';
            badge.hidden = !hit;
        };
        syncSubmitState();
        origEl?.addEventListener('input', syncSubmitState);
        origEl?.addEventListener('change', syncSubmitState);
        destEl?.addEventListener('input', syncSubmitState);
        destEl?.addEventListener('change', syncSubmitState);

        this.querySelector('#btn-swap-route')?.addEventListener('click', () => {
            if (!origEl || !destEl) return;
            const tmp = origEl.value;
            origEl.value = destEl.value;
            destEl.value = tmp;
            this._state.origin = origEl.value;
            this._state.destination = destEl.value;
            syncIataBadge(origEl);
            syncIataBadge(destEl);
            clearFieldError(origEl);
            clearFieldError(destEl);
            syncSubmitState();
        });

        this.querySelector('#btn-form-back-home')?.addEventListener('click', () => {
            this.dispatchEvent(new CustomEvent('tp:go-home', { bubbles: true }));
        });

        departDisp?.addEventListener('click', () => this.openCalendar('depart'));
        returnDisp?.addEventListener('click', () => this.openCalendar('return'));

        this.querySelectorAll<HTMLButtonElement>('[data-open-cal]').forEach(btn => {
            btn.addEventListener('click', () => {
                const mode = btn.dataset.openCal === 'return' ? 'return' : 'depart';
                if (this._cal.open && this._cal.picking === mode) {
                    this._cal.open = false;
                    this.renderCalendarHost();
                } else {
                    this.openCalendar(mode);
                }
            });
        });

        departDisp?.addEventListener('change', () => {
            const iso = parseDisplayDate(departDisp.value);
            const curReturn = this.querySelector<HTMLInputElement>('#tp-return')?.value || this._state.returnDate;
            if (!iso) {
                departDisp.value = formatDisplayDate(this.querySelector<HTMLInputElement>('#tp-depart')?.value || this._state.departDate);
                return;
            }
            const nextReturn = !curReturn || curReturn < iso ? iso : curReturn;
            this.applyDateValues(iso, nextReturn);
            if (this._cal.open) this.renderCalendarHost();
        });

        returnDisp?.addEventListener('change', () => {
            const iso = parseDisplayDate(returnDisp.value);
            const curDepart = this.querySelector<HTMLInputElement>('#tp-depart')?.value || this._state.departDate;
            if (!iso) {
                returnDisp.value = formatDisplayDate(this.querySelector<HTMLInputElement>('#tp-return')?.value || this._state.returnDate);
                return;
            }
            const nextReturn = iso < curDepart ? curDepart : iso;
            this.applyDateValues(curDepart, nextReturn);
            if (this._cal.open) this.renderCalendarHost();
        });

        daysEl?.addEventListener('change', () => {
            const curDepart = this.querySelector<HTMLInputElement>('#tp-depart')?.value || this._state.departDate;
            const d = Math.max(1, Math.min(30, Number(daysEl.value) || 1));
            daysEl.value = String(d);
            const daysDisp = this.querySelector<HTMLInputElement>('#tp-days-display');
            if (daysDisp) daysDisp.value = formatDaysNightsLabel(d);
            if (curDepart) this.applyDateValues(curDepart, addDaysToIso(curDepart, d - 1));
            if (this._cal.open) this.renderCalendarHost();
        });

        this.bindCalendarEvents();

        this.querySelector('#btn-reset-form')?.addEventListener('click', () => {
            if (form) clearAllFormErrors(form);
            this._state = createDefaultTripRequest(currentLang());
            this._cal.open = false;
            this.renderView();
        });

        form?.addEventListener('submit', e => {
            e.preventDefault();
            const req = this.readFormValues();
            const check = validateTripRequest(req);
            const fieldErrors = collectSubmitFieldErrors(this, req, departDisp, returnDisp);
            if (!check.valid || fieldErrors.length > 0) {
                if (fieldErrors.length > 0) {
                    applyFieldErrors(form, fieldErrors, { scroll: true, focus: true });
                }
                if (errBox) {
                    errBox.hidden = false;
                    errBox.textContent = fieldErrors.map(f => f.message).join(' ') || check.errors.map(k => t(k)).join(' ');
                }
                showToast(t('toast.formInvalid'), 'warn');
                return;
            }
            clearAllFormErrors(form);
            if (errBox) errBox.hidden = true;
            this._cal.open = false;
            this._state = req;
            this.dispatchEvent(new CustomEvent('tp:submit-trip', { bubbles: true, detail: req }));
        });
    }
}

export function registerTripFormElement(): void {
    defineElement('tp-trip-form', TripFormElement);
}
