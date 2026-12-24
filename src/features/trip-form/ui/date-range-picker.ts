import { renderCloseButton } from '../../../common';
import { escapeHtml, currentLang, t } from '../../../core';
import type { TripRequest } from '../../../core';
import { addDaysToIso, calcDaysBetween, formatDisplayDate, formatIsoDate } from '../domain/trip-form.validator';

export interface CalendarViewState {
    isOpen: boolean;
    picking: 'depart' | 'return';
    viewYear: number;
    viewMonth: number;
}

export interface CalendarCell {
    iso: string;
    day: number;
    isInMonth: boolean;
    isToday: boolean;
    isPast: boolean;
    isStart: boolean;
    isEnd: boolean;
    isInRange: boolean;
}

export interface CalendarBindContext {
    root: HTMLElement;
    getCal: () => CalendarViewState;
    getState: () => TripRequest;
    applyDates: (departIso: string, returnIso: string) => void;
    rerender: () => void;
}

export function getNextFridayIso(fromDate: Date = new Date()): string {
    const dt = new Date(fromDate.getFullYear(), fromDate.getMonth(), fromDate.getDate());
    const dow = dt.getDay();
    const delta = ((5 - dow + 7) % 7) || 7;
    dt.setDate(dt.getDate() + delta);
    return formatIsoDate(dt);
}

export function buildMonthCells(
    year: number,
    month: number,
    departIso: string,
    returnIso: string,
    todayIso: string = formatIsoDate(new Date())
): CalendarCell[] {
    const first = new Date(year, month, 1);
    const startOffset = (first.getDay() + 6) % 7;
    const cursor = new Date(year, month, 1 - startOffset);
    const cells: CalendarCell[] = [];

    for (let i = 0; i < 42; i++) {
        const iso = formatIsoDate(cursor);
        const isStart = Boolean(departIso && iso === departIso);
        const isEnd = Boolean(returnIso && iso === returnIso);
        const isInRange = Boolean(departIso && returnIso && iso > departIso && iso < returnIso);
        cells.push({
            iso,
            day: cursor.getDate(),
            isInMonth: cursor.getMonth() === month,
            isToday: iso === todayIso,
            isPast: iso < todayIso,
            isStart,
            isEnd,
            isInRange
        });
        cursor.setDate(cursor.getDate() + 1);
    }
    return cells;
}

export function renderCalendarPopover(
    state: CalendarViewState,
    departIso: string,
    returnIso: string
): string {
    if (!state.isOpen) return '';

    const isEn = currentLang() === 'en';
    const monthNamesEn = [
        'January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October', 'November', 'December'
    ];
    const monthTitle = isEn
        ? `${monthNamesEn[state.viewMonth]} ${state.viewYear}`
        : `Tháng ${state.viewMonth + 1}, ${state.viewYear}`;
    const weekdays = isEn
        ? ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']
        : ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

    const cells = buildMonthCells(state.viewYear, state.viewMonth, departIso, returnIso);
    const days = calcDaysBetween(departIso, returnIso);
    const nights = Math.max(0, days - 1);
    const hintKey = state.picking === 'return' ? 'form.calPickReturn' : 'form.calPickDepart';

    const quickBtns = [
        { preset: 'weekend', label: t('form.calWeekend') },
        { preset: '2n', label: t('form.calNights2') },
        { preset: '3n', label: t('form.calNights3') },
        { preset: '4n', label: t('form.calNights4') },
        { preset: '5n', label: t('form.calNights5') },
        { preset: '7n', label: t('form.calNights7') }
    ];

    return `
    <div class="tp-cal-backdrop" id="tp-cal-backdrop" aria-hidden="true"></div>
    <div class="tp-cal-popover" id="tp-cal-popover" role="dialog" tabindex="-1" aria-modal="true" aria-label="${escapeHtml(t('form.calTitle'))}">
        <div class="tp-cal-top">
            <div class="tp-cal-status">
                <strong>${escapeHtml(t(hintKey))}</strong>
                <span class="tp-cal-summary tp-mono">${escapeHtml(formatDisplayDate(departIso))} → ${escapeHtml(formatDisplayDate(returnIso))} (${nights} ${escapeHtml(t('form.calNightUnit'))})</span>
            </div>
            ${renderCloseButton({ id: 'btn-cal-close', ariaLabel: t('form.calClose'), isCompact: true })}
        </div>

        <div class="tp-cal-presets" role="group" aria-label="${escapeHtml(t('form.calQuickLabel'))}">
            ${quickBtns.map(b => `<button type="button" class="tp-cal-preset" data-cal-preset="${b.preset}">${escapeHtml(b.label)}</button>`).join('')}
        </div>

        <div class="tp-cal-nav">
            <button type="button" class="btn btn-sm tp-cal-nav-btn" data-cal-nav="-1" aria-label="${escapeHtml(t('form.calPrevMonth'))}">‹</button>
            <strong class="tp-cal-month">${escapeHtml(monthTitle)}</strong>
            <button type="button" class="btn btn-sm tp-cal-nav-btn" data-cal-nav="1" aria-label="${escapeHtml(t('form.calNextMonth'))}">›</button>
        </div>

        <div class="tp-cal-weekdays" aria-hidden="true">
            ${weekdays.map(w => `<span>${escapeHtml(w)}</span>`).join('')}
        </div>

        <div class="tp-cal-grid">
            ${cells.map(c => {
                const cls = [
                    'tp-cal-day',
                    !c.isInMonth ? 'is-muted' : '',
                    c.isToday ? 'is-today' : '',
                    c.isPast ? 'is-past' : '',
                    c.isStart ? 'is-start' : '',
                    c.isEnd ? 'is-end' : '',
                    c.isInRange ? 'is-in-range' : ''
                ].filter(Boolean).join(' ');
                return `<button type="button" class="${cls}" data-cal-date="${c.iso}" aria-label="${escapeHtml(formatDisplayDate(c.iso))}" aria-pressed="${c.isStart || c.isEnd ? 'true' : 'false'}">${c.day}</button>`;
            }).join('')}
        </div>
    </div>`;
}

export function applyCalendarPreset(
    preset: string,
    currentDepart: string
): { departDate: string; returnDate: string } {
    const base = currentDepart || formatIsoDate(new Date());
    if (preset === 'weekend') {
        const fri = getNextFridayIso();
        return { departDate: fri, returnDate: addDaysToIso(fri, 2) };
    }
    const nightsMap: Record<string, number> = { '2n': 2, '3n': 3, '4n': 4, '5n': 5, '7n': 7 };
    const nights = nightsMap[preset] ?? 3;
    return { departDate: base, returnDate: addDaysToIso(base, nights) };
}

export function bindCalendarPopover(ctx: CalendarBindContext): void {
    const { root } = ctx;
    const cal = ctx.getCal();
    const popoverElement = root.querySelector<HTMLElement>('#tp-cal-popover');
    if (!popoverElement) return;
    const curDepartIso = () => root.querySelector<HTMLInputElement>('#tp-depart')?.value || ctx.getState().departDate;
    const curReturnIso = () => root.querySelector<HTMLInputElement>('#tp-return')?.value || ctx.getState().returnDate;

    const handleCloseCalendar = () => {
        cal.isOpen = false;
        ctx.rerender();
    };
    root.querySelector('#tp-cal-backdrop')?.addEventListener('click', handleCloseCalendar);
    popoverElement.querySelector('#btn-cal-close')?.addEventListener('click', handleCloseCalendar);
    popoverElement.addEventListener('keydown', e => {
        if (e.key === 'Escape') {
            e.preventDefault();
            handleCloseCalendar();
        }
    });

    popoverElement.querySelectorAll<HTMLButtonElement>('[data-cal-nav]').forEach(btn => {
        btn.addEventListener('click', () => {
            const delta = Number(btn.dataset.calNav || 0);
            const next = new Date(cal.viewYear, cal.viewMonth + delta, 1);
            cal.viewYear = next.getFullYear();
            cal.viewMonth = next.getMonth();
            ctx.rerender();
        });
    });

    popoverElement.querySelectorAll<HTMLButtonElement>('[data-cal-preset]').forEach(btn => {
        btn.addEventListener('click', () => {
            const range = applyCalendarPreset(btn.dataset.calPreset || '3n', curDepartIso());
            ctx.applyDates(range.departDate, range.returnDate);
            cal.isOpen = false;
            ctx.rerender();
        });
    });

    popoverElement.querySelectorAll<HTMLButtonElement>('[data-cal-date]').forEach(btn => {
        btn.addEventListener('click', () => {
            const picked = btn.dataset.calDate || '';
            if (!picked) return;
            const curDepart = curDepartIso();
            const curReturn = curReturnIso();

            if (cal.picking === 'depart') {
                const nextReturn = !curReturn || curReturn < picked ? picked : curReturn;
                ctx.applyDates(picked, nextReturn);
                cal.picking = 'return';
                ctx.rerender();
            } else {
                const nextReturn = picked < curDepart ? curDepart : picked;
                ctx.applyDates(curDepart, nextReturn);
                cal.isOpen = false;
                ctx.rerender();
            }
        });
    });
}
