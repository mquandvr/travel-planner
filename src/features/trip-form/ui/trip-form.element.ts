import { CoreElement, defineElement, escapeHtml, currentLang, t } from '../../../core';
import type { TripRequest } from '../../../core';
import {
    addDaysToIso,
    buildNotebookLmPrompt,
    calcDaysBetween,
    createDefaultTripRequest,
    formatDisplayDate,
    parseDisplayDate,
    validateTripRequest
} from '../domain/trip-form.validator';
import {
    applyCalendarPreset,
    renderCalendarPopover,
    type CalendarViewState
} from './date-range-picker';
import { renderHotelPrefsFieldset } from './hotel-prefs.renderer';
import { showToast } from '../../notifications/toast.element';
import { enhanceCustomSelects } from '../../../components/app-select';

function parseIsoYearMonth(iso: string): { year: number; month: number } {
    const dt = new Date(`${iso}T00:00:00`);
    const ref = Number.isNaN(dt.getTime()) ? new Date() : dt;
    return { year: ref.getFullYear(), month: ref.getMonth() };
}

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
            extraNotes: '',
            notebookNotes: ''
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
        const s = this._state;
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
                    <div class="tp-grid tp-grid-2">
                        <label class="tp-field">
                            <span>${escapeHtml(t('form.origin'))} *</span>
                            <input type="text" id="tp-origin" name="origin" required
                                value="${escapeHtml(s.origin)}"
                                placeholder="${escapeHtml(t('form.originPh'))}">
                        </label>
                        <label class="tp-field">
                            <span>${escapeHtml(t('form.destination'))} *</span>
                            <input type="text" id="tp-destination" name="destination" required
                                value="${escapeHtml(s.destination)}"
                                placeholder="${escapeHtml(t('form.destinationPh'))}">
                        </label>
                    </div>
                    <div class="tp-grid tp-grid-5">
                        <label class="tp-field">
                            <span>${escapeHtml(t('form.departDate'))} *</span>
                            <div class="tp-date-input-wrap">
                                <input type="hidden" id="tp-depart" name="departDate" value="${escapeHtml(s.departDate)}">
                                <input type="text" id="tp-depart-display" inputmode="numeric" autocomplete="off"
                                    value="${escapeHtml(formatDisplayDate(s.departDate))}"
                                    placeholder="dd/MM/yyyy" aria-label="${escapeHtml(t('form.departDate'))} (dd/MM/yyyy)">
                                <button type="button" class="tp-date-trigger" data-open-cal="depart" aria-label="${escapeHtml(t('form.calOpenDepart'))}">📅</button>
                            </div>
                        </label>
                        <label class="tp-field">
                            <span>${escapeHtml(t('form.returnDate'))} *</span>
                            <div class="tp-date-input-wrap">
                                <input type="hidden" id="tp-return" name="returnDate" value="${escapeHtml(s.returnDate)}">
                                <input type="text" id="tp-return-display" inputmode="numeric" autocomplete="off"
                                    value="${escapeHtml(formatDisplayDate(s.returnDate))}"
                                    placeholder="dd/MM/yyyy" aria-label="${escapeHtml(t('form.returnDate'))} (dd/MM/yyyy)">
                                <button type="button" class="tp-date-trigger" data-open-cal="return" aria-label="${escapeHtml(t('form.calOpenReturn'))}">📅</button>
                            </div>
                        </label>
                        <label class="tp-field">
                            <span>${escapeHtml(t('form.days'))}</span>
                            <input type="number" id="tp-days" name="days" min="1" max="30" value="${s.days}">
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
                    <div id="tp-cal-host">${renderCalendarPopover(this._cal, s.departDate, s.returnDate)}</div>
                </fieldset>

                <details class="tp-notebook-box tp-adv-prefs">
                    <summary>${escapeHtml(t('form.advancedToggle'))}</summary>
                    <div class="tp-notebook-body">
                        <fieldset class="tp-fieldset">
                            <legend>${escapeHtml(t('form.sectionFlight'))}</legend>
                            <div class="tp-grid tp-grid-3">
                                <label class="tp-field">
                                    <span>${escapeHtml(t('form.flightCabin'))}</span>
                                    <select id="tp-flight-cabin" name="flightCabin">
                                        <option value="Economy"${s.flightCabin === 'Economy' || s.flightCabin === 'Phổ thông' ? ' selected' : ''}>${escapeHtml(t('form.cabinEconomy'))}</option>
                                        <option value="Premium Economy"${s.flightCabin === 'Premium Economy' ? ' selected' : ''}>${escapeHtml(t('form.cabinPremium'))}</option>
                                        <option value="Business"${s.flightCabin === 'Business' ? ' selected' : ''}>${escapeHtml(t('form.cabinBusiness'))}</option>
                                    </select>
                                </label>
                                <label class="tp-field">
                                    <span>${escapeHtml(t('form.flightTime'))}</span>
                                    <select id="tp-flight-time" name="flightTime">
                                        <option value="any"${s.flightTime === 'any' ? ' selected' : ''}>${escapeHtml(t('form.timeAny'))}</option>
                                        <option value="morning"${s.flightTime === 'morning' ? ' selected' : ''}>${escapeHtml(t('form.timeMorning'))}</option>
                                        <option value="afternoon"${s.flightTime === 'afternoon' ? ' selected' : ''}>${escapeHtml(t('form.timeAfternoon'))}</option>
                                        <option value="evening"${s.flightTime === 'evening' ? ' selected' : ''}>${escapeHtml(t('form.timeEvening'))}</option>
                                    </select>
                                </label>
                                <label class="tp-field">
                                    <span>${escapeHtml(t('form.flightNotes'))}</span>
                                    <input type="text" id="tp-flight-notes" name="flightNotes"
                                        value="${escapeHtml(s.flightNotes)}"
                                        placeholder="${escapeHtml(t('form.flightNotesPh'))}">
                                </label>
                            </div>
                            <label class="tp-check">
                                <input type="checkbox" id="tp-direct-only" name="directOnly"${s.directOnly ? ' checked' : ''}>
                                <span>${escapeHtml(t('form.directOnly'))}</span>
                            </label>
                        </fieldset>

                        ${renderHotelPrefsFieldset(s)}

                        <fieldset class="tp-fieldset">
                            <legend>${escapeHtml(t('form.sectionStyle'))}</legend>
                            <div class="tp-grid tp-grid-2">
                                <label class="tp-field">
                                    <span>${escapeHtml(t('form.tripStyle'))}</span>
                                    <select id="tp-trip-style" name="tripStyle">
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
                    </div>
                </details>

                <details class="tp-notebook-box"${s.notebookNotes ? ' open' : ''}>
                    <summary>${escapeHtml(t('form.notebookToggle'))}</summary>
                    <div class="tp-notebook-body">
                        <p class="tp-muted">${escapeHtml(t('form.notebookDesc'))}</p>
                        <div class="tp-inline-actions">
                            <button type="button" class="btn" id="btn-copy-nb-prompt">${escapeHtml(t('form.btnCopyPrompt'))}</button>
                            <a class="btn" href="https://notebooklm.google.com/" target="_blank" rel="noopener noreferrer">${escapeHtml(t('form.btnOpenNotebook'))} ↗</a>
                        </div>
                        <label class="tp-field">
                            <span>${escapeHtml(t('form.notebookNotes'))}</span>
                            <textarea id="tp-notebook-notes" name="notebookNotes" rows="4"
                                placeholder="${escapeHtml(t('form.notebookNotesPh'))}">${escapeHtml(s.notebookNotes)}</textarea>
                        </label>
                    </div>
                </details>

                <div id="tp-form-error" class="tp-form-error" role="alert" hidden></div>

                <div class="tp-form-footer">
                    <button type="button" class="btn" id="btn-reset-form">${escapeHtml(t('form.btnReset'))}</button>
                    <button type="submit" class="btn btn-accent tp-btn-lg" id="btn-submit-trip">${escapeHtml(t('form.btnSubmit'))}</button>
                </div>
            </form>
        </section>`;
    }

    private readFormValues(): TripRequest {
        const val = (id: string) => (this.querySelector(`#${id}`) as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | null)?.value?.trim() ?? '';
        const num = (id: string, fallback: number) => {
            const parsed = Number(val(id));
            return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
        };
        const checked = (id: string) => Boolean((this.querySelector(`#${id}`) as HTMLInputElement | null)?.checked);
        const perks = Array.from(this.querySelectorAll<HTMLInputElement>('input[name="hotelPerks"]:checked')).map(el => el.value);
        const propTypes = Array.from(this.querySelectorAll<HTMLInputElement>('input[name="hotelPropertyTypes"]:checked')).map(el => el.value);

        return {
            origin: val('tp-origin'),
            destination: val('tp-destination'),
            departDate: val('tp-depart'),
            returnDate: val('tp-return'),
            days: Math.max(1, num('tp-days', 1)),
            adults: Math.max(1, num('tp-adults', 2)),
            children: Math.max(0, num('tp-children', 0)),
            flightCabin: val('tp-flight-cabin') || 'Economy',
            flightTime: val('tp-flight-time') || 'any',
            directOnly: checked('tp-direct-only'),
            flightNotes: val('tp-flight-notes'),
            hotelStars: val('tp-hotel-stars') || '4★',
            hotelPropertyTypes: propTypes,
            hotelPropertyType: propTypes[0] || 'any',
            hotelMinRating: val('tp-hotel-rating') || 'any',
            hotelBedType: val('tp-hotel-bed') || 'any',
            hotelRooms: Math.max(1, num('tp-hotel-rooms', 1)),
            hotelPerks: perks,
            hotelArea: val('tp-hotel-area'),
            hotelAmenities: val('tp-hotel-amenities'),
            hotelBudget: val('tp-hotel-budget'),
            tripStyle: val('tp-trip-style') || 'balanced',
            extraNotes: val('tp-extra-notes'),
            notebookNotes: val('tp-notebook-notes'),
            lang: currentLang()
        };
    }

    private applyDateValues(departIso: string, returnIso: string): void {
        const departEl = this.querySelector<HTMLInputElement>('#tp-depart');
        const returnEl = this.querySelector<HTMLInputElement>('#tp-return');
        const departDisp = this.querySelector<HTMLInputElement>('#tp-depart-display');
        const returnDisp = this.querySelector<HTMLInputElement>('#tp-return-display');
        const daysEl = this.querySelector<HTMLInputElement>('#tp-days');

        if (departEl) departEl.value = departIso;
        if (returnEl) returnEl.value = returnIso;
        if (departDisp) departDisp.value = formatDisplayDate(departIso);
        if (returnDisp) returnDisp.value = formatDisplayDate(returnIso);
        const days = calcDaysBetween(departIso, returnIso);
        if (daysEl && days >= 1) daysEl.value = String(days);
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
        const pop = this.querySelector<HTMLElement>('#tp-cal-popover');
        if (!pop) return;

        pop.querySelector('#btn-cal-close')?.addEventListener('click', () => {
            this._cal.open = false;
            this.renderCalendarHost();
        });

        pop.querySelectorAll<HTMLButtonElement>('[data-cal-nav]').forEach(btn => {
            btn.addEventListener('click', () => {
                const delta = Number(btn.dataset.calNav || 0);
                const next = new Date(this._cal.viewYear, this._cal.viewMonth + delta, 1);
                this._cal.viewYear = next.getFullYear();
                this._cal.viewMonth = next.getMonth();
                this.renderCalendarHost();
            });
        });

        pop.querySelectorAll<HTMLButtonElement>('[data-cal-preset]').forEach(btn => {
            btn.addEventListener('click', () => {
                const curDepart = this.querySelector<HTMLInputElement>('#tp-depart')?.value || this._state.departDate;
                const range = applyCalendarPreset(btn.dataset.calPreset || '3n', curDepart);
                this.applyDateValues(range.departDate, range.returnDate);
                this._cal.open = false;
                this.renderCalendarHost();
            });
        });

        pop.querySelectorAll<HTMLButtonElement>('[data-cal-date]').forEach(btn => {
            btn.addEventListener('click', () => {
                const picked = btn.dataset.calDate || '';
                if (!picked) return;
                const curDepart = this.querySelector<HTMLInputElement>('#tp-depart')?.value || this._state.departDate;
                const curReturn = this.querySelector<HTMLInputElement>('#tp-return')?.value || this._state.returnDate;

                if (this._cal.picking === 'depart') {
                    const days = Math.max(1, Number(this.querySelector<HTMLInputElement>('#tp-days')?.value) || 4);
                    const nextReturn = picked <= curReturn ? curReturn : addDaysToIso(picked, days - 1);
                    this.applyDateValues(picked, nextReturn);
                    this._cal.picking = 'return';
                    this.renderCalendarHost();
                } else {
                    const [d1, d2] = picked < curDepart ? [picked, curDepart] : [curDepart, picked];
                    this.applyDateValues(d1, d2);
                    this._cal.open = false;
                    this.renderCalendarHost();
                }
            });
        });
    }

    private bindEvents(): void {
        const form = this.querySelector<HTMLFormElement>('#tp-trip-form');
        const departDisp = this.querySelector<HTMLInputElement>('#tp-depart-display');
        const returnDisp = this.querySelector<HTMLInputElement>('#tp-return-display');
        const daysEl = this.querySelector<HTMLInputElement>('#tp-days');
        const errBox = this.querySelector<HTMLElement>('#tp-form-error');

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
            const d = Math.max(1, Number(daysEl?.value) || 4);
            const nextReturn = !curReturn || calcDaysBetween(iso, curReturn) < 1 ? addDaysToIso(iso, d - 1) : curReturn;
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
            const [d1, d2] = iso < curDepart ? [iso, curDepart] : [curDepart, iso];
            this.applyDateValues(d1, d2);
            if (this._cal.open) this.renderCalendarHost();
        });

        daysEl?.addEventListener('change', () => {
            const curDepart = this.querySelector<HTMLInputElement>('#tp-depart')?.value || this._state.departDate;
            const d = Math.max(1, Math.min(30, Number(daysEl.value) || 1));
            daysEl.value = String(d);
            if (curDepart) this.applyDateValues(curDepart, addDaysToIso(curDepart, d - 1));
            if (this._cal.open) this.renderCalendarHost();
        });

        this.querySelectorAll<HTMLInputElement>('input[name="hotelPerks"]').forEach(cb => {
            cb.addEventListener('change', () => {
                cb.closest('.tp-perk-chip')?.classList.toggle('is-active', cb.checked);
            });
        });

        this.querySelectorAll<HTMLInputElement>('input[name="hotelPropertyTypes"]').forEach(cb => {
            cb.addEventListener('change', () => {
                cb.closest('.tp-prop-type-card')?.classList.toggle('is-active', cb.checked);
            });
        });

        this.querySelectorAll<HTMLButtonElement>('[data-budget-preset]').forEach(btn => {
            btn.addEventListener('click', () => {
                const input = this.querySelector<HTMLInputElement>('#tp-hotel-budget');
                const val = btn.dataset.budgetPreset || '';
                if (input) input.value = val;
                this.querySelectorAll<HTMLButtonElement>('[data-budget-preset]').forEach(b => {
                    b.classList.toggle('is-active', b === btn);
                });
            });
        });

        this.bindCalendarEvents();

        this.querySelector('#btn-copy-nb-prompt')?.addEventListener('click', async () => {
            const prompt = buildNotebookLmPrompt(this.readFormValues());
            try {
                await navigator.clipboard.writeText(prompt);
                showToast(t('toast.copiedPrompt'), 'success');
            } catch {
                showToast(t('toast.copyFailed'), 'error');
            }
        });

        this.querySelector('#btn-reset-form')?.addEventListener('click', () => {
            this._state = createDefaultTripRequest(currentLang());
            this._cal.open = false;
            this.renderView();
        });

        form?.addEventListener('submit', e => {
            e.preventDefault();
            const req = this.readFormValues();
            const check = validateTripRequest(req);
            if (!check.valid) {
                if (errBox) {
                    errBox.hidden = false;
                    errBox.textContent = check.errors.map(k => t(k)).join(' ');
                }
                showToast(t('toast.formInvalid'), 'warn');
                return;
            }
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
