import { t } from '../../../../core';
import { applyCalendarPreset, renderCalendarPopover } from '../../../trip-form';
import { calcDaysBetween, formatDisplayDate, parseDisplayDate } from '../../../trip-form';
import type { ItineraryViewElement } from '../itinerary-view.element';

export class CalendarMethods {
    renderInlineCalendarHost(this: ItineraryViewElement): void {
        const host = this.querySelector<HTMLElement>('#tp-inline-cal-host');
        if (!host || !this._plan) return;
        const departIso = this.querySelector<HTMLInputElement>('#tp-inline-depart')?.value || this._plan.request.departDate;
        const returnIso = this.querySelector<HTMLInputElement>('#tp-inline-return')?.value || this._plan.request.returnDate;
        host.innerHTML = renderCalendarPopover(this._inlineCal, departIso, returnIso);
        this.bindInlineCalendarPopover();
    }

    setInlineDatePair(this: ItineraryViewElement, departIso: string, returnIso: string): void {
        const clampedReturn = returnIso && returnIso >= departIso ? returnIso : departIso;
        const depEl = this.querySelector<HTMLInputElement>('#tp-inline-depart');
        const retEl = this.querySelector<HTMLInputElement>('#tp-inline-return');
        const depDisp = this.querySelector<HTMLInputElement>('#tp-inline-depart-display');
        const retDisp = this.querySelector<HTMLInputElement>('#tp-inline-return-display');
        const daysDisp = this.querySelector<HTMLInputElement>('#tp-inline-days-display');
        if (depEl) depEl.value = departIso;
        if (retEl) retEl.value = clampedReturn;
        if (depDisp) depDisp.value = formatDisplayDate(departIso);
        if (retDisp) retDisp.value = formatDisplayDate(clampedReturn);
        const days = Math.max(1, calcDaysBetween(departIso, clampedReturn));
        if (daysDisp) daysDisp.value = String(days);
        const sumEl = this.querySelector<HTMLElement>('#tp-inline-summary');
        if (sumEl) {
            const ad = Math.max(1, Number(this.querySelector<HTMLInputElement>('#tp-inline-adults')?.value || this._plan?.request.adults || 2));
            const ch = Math.max(0, Number(this.querySelector<HTMLInputElement>('#tp-inline-children')?.value || this._plan?.request.children || 0));
            sumEl.textContent = `${days} ${t('res.metaDays')} · ${ad + ch} ${t('res.metaGuests')}`;
        }
    }

    bindInlineCalendarEvents(this: ItineraryViewElement): void {
        const openCal = (picking: 'depart' | 'return') => {
            if (document.activeElement instanceof HTMLElement) {
                document.activeElement.blur();
            }
            const targetIso = picking === 'return'
                ? (this.querySelector<HTMLInputElement>('#tp-inline-return')?.value || this._plan?.request.returnDate || '')
                : (this.querySelector<HTMLInputElement>('#tp-inline-depart')?.value || this._plan?.request.departDate || '');
            const dt = new Date(`${targetIso}T00:00:00`);
            const ref = Number.isNaN(dt.getTime()) ? new Date() : dt;
            this._inlineCal = { open: true, picking, viewYear: ref.getFullYear(), viewMonth: ref.getMonth() };
            this.renderInlineCalendarHost();
            const pop = this.querySelector<HTMLElement>('#tp-cal-popover');
            if (pop) {
                pop.focus({ preventScroll: true });
                if (window.innerWidth > 768) {
                    pop.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                }
            }
        };

        this.querySelectorAll<HTMLButtonElement>('[data-inline-cal]').forEach(btn => {
            btn.addEventListener('click', e => {
                e.preventDefault();
                e.stopPropagation();
                const mode = btn.dataset.inlineCal === 'return' ? 'return' : 'depart';
                if (this._inlineCal.open && this._inlineCal.picking === mode) {
                    this._inlineCal = { ...this._inlineCal, open: false };
                    this.renderInlineCalendarHost();
                } else {
                    openCal(mode);
                }
            });
        });

        const depDisp = this.querySelector<HTMLInputElement>('#tp-inline-depart-display');
        const retDisp = this.querySelector<HTMLInputElement>('#tp-inline-return-display');
        depDisp?.addEventListener('click', () => {
            if (!this._inlineCal.open || this._inlineCal.picking !== 'depart') openCal('depart');
        });
        retDisp?.addEventListener('click', () => {
            if (!this._inlineCal.open || this._inlineCal.picking !== 'return') openCal('return');
        });
        depDisp?.addEventListener('blur', () => {
            const parsed = parseDisplayDate(depDisp.value);
            const curRet = this.querySelector<HTMLInputElement>('#tp-inline-return')?.value || '';
            if (parsed) {
                const nextRet = curRet && curRet >= parsed ? curRet : parsed;
                this.setInlineDatePair(parsed, nextRet);
            } else if (this._plan) {
                depDisp.value = formatDisplayDate(this._plan.request.departDate);
            }
        });
        retDisp?.addEventListener('blur', () => {
            const parsed = parseDisplayDate(retDisp.value);
            const curDep = this.querySelector<HTMLInputElement>('#tp-inline-depart')?.value || '';
            if (parsed) {
                const nextRet = curDep && parsed < curDep ? curDep : parsed;
                this.setInlineDatePair(curDep || nextRet, nextRet);
            } else if (this._plan) {
                retDisp.value = formatDisplayDate(this._plan.request.returnDate);
            }
        });

        this.bindInlineCalendarPopover();
    }

    bindInlineCalendarPopover(this: ItineraryViewElement): void {
        const host = this.querySelector<HTMLElement>('#tp-inline-cal-host');
        if (!host) return;
        host.querySelectorAll<HTMLButtonElement>('[data-cal-nav]').forEach(btn => {
            btn.addEventListener('click', () => {
                const delta = Number(btn.dataset.calNav || 0);
                const next = new Date(this._inlineCal.viewYear, this._inlineCal.viewMonth + delta, 1);
                this._inlineCal = { ...this._inlineCal, viewYear: next.getFullYear(), viewMonth: next.getMonth() };
                this.renderInlineCalendarHost();
            });
        });
        host.querySelector<HTMLButtonElement>('#btn-cal-close')?.addEventListener('click', () => {
            this._inlineCal = { ...this._inlineCal, open: false };
            this.renderInlineCalendarHost();
        });
        host.querySelector<HTMLElement>('#tp-cal-backdrop')?.addEventListener('click', () => {
            this._inlineCal = { ...this._inlineCal, open: false };
            this.renderInlineCalendarHost();
        });
        host.querySelector<HTMLElement>('#tp-cal-popover')?.addEventListener('keydown', e => {
            if (e.key === 'Escape') {
                this._inlineCal = { ...this._inlineCal, open: false };
                this.renderInlineCalendarHost();
            }
        });
        host.querySelectorAll<HTMLButtonElement>('[data-cal-preset]').forEach(btn => {
            btn.addEventListener('click', () => {
                const preset = btn.dataset.calPreset || '3n';
                const curDep = this.querySelector<HTMLInputElement>('#tp-inline-depart')?.value || this._plan?.request.departDate || '';
                const res = applyCalendarPreset(preset, curDep);
                this.setInlineDatePair(res.departDate, res.returnDate);
                const dt = new Date(`${res.departDate}T00:00:00`);
                this._inlineCal = { open: false, picking: 'depart', viewYear: dt.getFullYear(), viewMonth: dt.getMonth() };
                this.renderInlineCalendarHost();
            });
        });
        host.querySelectorAll<HTMLButtonElement>('[data-cal-date]').forEach(btn => {
            btn.addEventListener('click', () => {
                const iso = btn.dataset.calDate || '';
                if (!iso) return;
                const curDep = this.querySelector<HTMLInputElement>('#tp-inline-depart')?.value || '';
                const curRet = this.querySelector<HTMLInputElement>('#tp-inline-return')?.value || '';
                if (this._inlineCal.picking === 'depart' || !curDep || iso < curDep) {
                    const nextRet = curRet && curRet >= iso ? curRet : iso;
                    this.setInlineDatePair(iso, nextRet);
                    this._inlineCal = { ...this._inlineCal, picking: 'return' };
                    this.renderInlineCalendarHost();
                } else {
                    this.setInlineDatePair(curDep, iso);
                    this._inlineCal = { ...this._inlineCal, open: false, picking: 'depart' };
                    this.renderInlineCalendarHost();
                }
            });
        });
    }
}
