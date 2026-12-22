import { t } from '../../../../core';
import { applyCalendarPreset, renderCalendarPopover } from '../../../trip-form';
import { calcDaysBetween, formatDisplayDate, parseDisplayDate } from '../../../trip-form';
import type { ItineraryViewElement } from '../itinerary-view.element';

export class CalendarMethods {
    renderInlineCalendarHost(this: ItineraryViewElement): void {
        const hostElement = this.querySelector<HTMLElement>('#tp-inline-cal-host');
        if (!hostElement || !this._plan) return;
        const departIso = this.querySelector<HTMLInputElement>('#tp-inline-depart')?.value || this._plan.request.departDate;
        const returnIso = this.querySelector<HTMLInputElement>('#tp-inline-return')?.value || this._plan.request.returnDate;
        hostElement.innerHTML = renderCalendarPopover(this._inlineCal, departIso, returnIso);
        this.bindInlineCalendarPopover();
    }

    setInlineDatePair(this: ItineraryViewElement, departIso: string, returnIso: string): void {
        const clampedReturn = returnIso && returnIso >= departIso ? returnIso : departIso;
        const depEl = this.querySelector<HTMLInputElement>('#tp-inline-depart');
        const retEl = this.querySelector<HTMLInputElement>('#tp-inline-return');
        const departDisplayInput = this.querySelector<HTMLInputElement>('#tp-inline-depart-display');
        const returnDisplayInput = this.querySelector<HTMLInputElement>('#tp-inline-return-display');
        const daysDisplayInput = this.querySelector<HTMLInputElement>('#tp-inline-days-display');
        if (depEl) depEl.value = departIso;
        if (retEl) retEl.value = clampedReturn;
        if (departDisplayInput) departDisplayInput.value = formatDisplayDate(departIso);
        if (returnDisplayInput) returnDisplayInput.value = formatDisplayDate(clampedReturn);
        const days = Math.max(1, calcDaysBetween(departIso, clampedReturn));
        if (daysDisplayInput) daysDisplayInput.value = String(days);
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
            this._inlineCal = { isOpen: true, picking, viewYear: ref.getFullYear(), viewMonth: ref.getMonth() };
            this.renderInlineCalendarHost();
            const popoverElement = this.querySelector<HTMLElement>('#tp-cal-popover');
            if (popoverElement) {
                popoverElement.focus({ preventScroll: true });
                if (window.innerWidth > 768) {
                    popoverElement.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                }
            }
        };

        this.querySelectorAll<HTMLButtonElement>('[data-inline-cal]').forEach(btn => {
            btn.addEventListener('click', e => {
                e.preventDefault();
                e.stopPropagation();
                const mode = btn.dataset.inlineCal === 'return' ? 'return' : 'depart';
                if (this._inlineCal.isOpen && this._inlineCal.picking === mode) {
                    this._inlineCal = { ...this._inlineCal, isOpen: false };
                    this.renderInlineCalendarHost();
                } else {
                    openCal(mode);
                }
            });
        });

        const departDisplayInput = this.querySelector<HTMLInputElement>('#tp-inline-depart-display');
        const returnDisplayInput = this.querySelector<HTMLInputElement>('#tp-inline-return-display');
        departDisplayInput?.addEventListener('click', () => {
            if (!this._inlineCal.isOpen || this._inlineCal.picking !== 'depart') openCal('depart');
        });
        returnDisplayInput?.addEventListener('click', () => {
            if (!this._inlineCal.isOpen || this._inlineCal.picking !== 'return') openCal('return');
        });
        departDisplayInput?.addEventListener('blur', () => {
            const parsed = parseDisplayDate(departDisplayInput.value);
            const curRet = this.querySelector<HTMLInputElement>('#tp-inline-return')?.value || '';
            if (parsed) {
                const nextRet = curRet && curRet >= parsed ? curRet : parsed;
                this.setInlineDatePair(parsed, nextRet);
            } else if (this._plan) {
                departDisplayInput.value = formatDisplayDate(this._plan.request.departDate);
            }
        });
        returnDisplayInput?.addEventListener('blur', () => {
            const parsed = parseDisplayDate(returnDisplayInput.value);
            const curDep = this.querySelector<HTMLInputElement>('#tp-inline-depart')?.value || '';
            if (parsed) {
                const nextRet = curDep && parsed < curDep ? curDep : parsed;
                this.setInlineDatePair(curDep || nextRet, nextRet);
            } else if (this._plan) {
                returnDisplayInput.value = formatDisplayDate(this._plan.request.returnDate);
            }
        });

        this.bindInlineCalendarPopover();
    }

    bindInlineCalendarPopover(this: ItineraryViewElement): void {
        const hostElement = this.querySelector<HTMLElement>('#tp-inline-cal-host');
        if (!hostElement) return;
        hostElement.querySelectorAll<HTMLButtonElement>('[data-cal-nav]').forEach(btn => {
            btn.addEventListener('click', () => {
                const delta = Number(btn.dataset.calNav || 0);
                const next = new Date(this._inlineCal.viewYear, this._inlineCal.viewMonth + delta, 1);
                this._inlineCal = { ...this._inlineCal, viewYear: next.getFullYear(), viewMonth: next.getMonth() };
                this.renderInlineCalendarHost();
            });
        });
        hostElement.querySelector<HTMLButtonElement>('#btn-cal-close')?.addEventListener('click', () => {
            this._inlineCal = { ...this._inlineCal, isOpen: false };
            this.renderInlineCalendarHost();
        });
        hostElement.querySelector<HTMLElement>('#tp-cal-backdrop')?.addEventListener('click', () => {
            this._inlineCal = { ...this._inlineCal, isOpen: false };
            this.renderInlineCalendarHost();
        });
        hostElement.querySelector<HTMLElement>('#tp-cal-popover')?.addEventListener('keydown', e => {
            if (e.key === 'Escape') {
                this._inlineCal = { ...this._inlineCal, isOpen: false };
                this.renderInlineCalendarHost();
            }
        });
        hostElement.querySelectorAll<HTMLButtonElement>('[data-cal-preset]').forEach(btn => {
            btn.addEventListener('click', () => {
                const preset = btn.dataset.calPreset || '3n';
                const curDep = this.querySelector<HTMLInputElement>('#tp-inline-depart')?.value || this._plan?.request.departDate || '';
                const res = applyCalendarPreset(preset, curDep);
                this.setInlineDatePair(res.departDate, res.returnDate);
                const dt = new Date(`${res.departDate}T00:00:00`);
                this._inlineCal = { isOpen: false, picking: 'depart', viewYear: dt.getFullYear(), viewMonth: dt.getMonth() };
                this.renderInlineCalendarHost();
            });
        });
        hostElement.querySelectorAll<HTMLButtonElement>('[data-cal-date]').forEach(btn => {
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
                    this._inlineCal = { ...this._inlineCal, isOpen: false, picking: 'depart' };
                    this.renderInlineCalendarHost();
                }
            });
        });
    }
}
