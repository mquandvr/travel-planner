import { formatVnd } from '../../../common';
import { currentLang, escapeHtml, t } from '../../../core';
import type { TripPlan } from '../../../core';

type InterCityLeg = NonNullable<TripPlan['interCityLegs']>[number];

function formatInterCityDuration(durationMin: number | undefined, isEn: boolean): string {
    const mins = Math.max(0, Math.round(Number(durationMin) || 0));
    if (mins <= 0) return '';
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    if (h === 0) return isEn ? `${m}m` : `${m}p`;
    if (m === 0) return isEn ? `${h}h` : `${h}g`;
    return isEn ? `${h}h ${m}m` : `${h}g ${m}p`;
}

function formatInterCityStatus(status: InterCityLeg['status'], isEn: boolean): { text: string; cls: string } {
    if (status === 'paid') return { text: isEn ? 'Paid' : 'Đã thanh toán', cls: 'is-paid' };
    if (status === 'booked') return { text: isEn ? 'Booked' : 'Đã đặt', cls: 'is-booked' };
    if (status === 'pending') return { text: isEn ? 'Pending issue' : 'Chờ xuất vé', cls: 'is-pending' };
    return { text: isEn ? 'Planned' : 'Dự kiến', cls: 'is-planned' };
}

export function renderInterCityLegsSection(
    plan: TripPlan,
    priceMode: 'group' | 'perPerson' = 'group'
): string {
    const legs = Array.isArray(plan.interCityLegs) ? plan.interCityLegs : [];
    if (legs.length === 0) return '';
    const isEn = currentLang() === 'en';
    const guests = Math.max(1, (plan.request.adults || 1) + (plan.request.children || 0));
    const displayPrice = (vnd: number) => (priceMode === 'perPerson' ? Math.round(vnd / guests) : vnd);
    const unitLabel = priceMode === 'perPerson'
        ? (isEn ? '/ guest' : '/ người')
        : (isEn ? `for ${guests} guests` : `${guests} khách`);
    const heading = isEn
        ? `Inter-City High-Speed Rail (${legs.length} legs)`
        : `Tàu cao tốc liên thành phố (${legs.length} chặng HSR)`;

    return `
    <section class="tp-ic-legs-card" aria-label="${escapeHtml(heading)}">
        <header class="tp-ic-legs-head">
            <div class="tp-ic-legs-title-row">
                <span aria-hidden="true">🚄</span>
                <h3>${escapeHtml(heading)}</h3>
            </div>
            <span class="tp-ic-legs-hint">${escapeHtml(isEn ? 'Arrive ~60m early with passport' : 'Có mặt trước ~60p · Quét hộ chiếu gốc')}</span>
        </header>
        <ul class="tp-ic-legs-list">
            ${legs.map(leg => {
                const dur = formatInterCityDuration(leg.durationMin, isEn);
                const status = formatInterCityStatus(leg.status, isEn);
                const priceVnd = displayPrice(Math.max(0, Number(leg.estimatedPriceVnd) || 0));
                const hubsText = [leg.departureHub, leg.arrivalHub].filter(Boolean).join(' → ');
                const timeText = leg.departTime && leg.arriveTime
                    ? `${leg.departTime} – ${leg.arriveTime}`
                    : (leg.departTime || '');
                const luggageNote = leg.luggageLimitKg || leg.luggageSumCm
                    ? (isEn
                        ? `Luggage ≤${leg.luggageLimitKg || 20}kg · ≤${leg.luggageSumCm || 130}cm`
                        : `Hành lý ≤${leg.luggageLimitKg || 20}kg · ≤${leg.luggageSumCm || 130}cm`)
                    : '';
                return `
                <li class="tp-ic-leg-row" data-intercity-leg-id="${escapeHtml(leg.id)}">
                    <div class="tp-ic-leg-main">
                        <div class="tp-ic-leg-top">
                            <span class="tp-ic-day-badge tp-mono">${escapeHtml(`${t('res.dayPrefix')} ${leg.day}`)}</span>
                            <strong class="tp-ic-route">${escapeHtml(leg.fromCity)} → ${escapeHtml(leg.toCity)}</strong>
                            <span class="tp-ic-status ${status.cls}">${escapeHtml(status.text)}</span>
                        </div>
                        <div class="tp-ic-leg-meta">
                            ${timeText ? `<span class="tp-mono"><strong>${escapeHtml(timeText)}</strong></span>` : ''}
                            ${leg.code ? `<span>${escapeHtml(leg.code)}</span>` : ''}
                            ${dur ? `<span class="tp-mono">${escapeHtml(dur)}</span>` : ''}
                        </div>
                        ${hubsText ? `<div class="tp-ic-leg-hubs tp-muted">${escapeHtml(hubsText)}</div>` : ''}
                        ${luggageNote ? `<div class="tp-ic-leg-luggage tp-muted">${escapeHtml(luggageNote)}</div>` : ''}
                    </div>
                    <div class="tp-ic-leg-price">
                        <strong class="tp-mono">${escapeHtml(formatVnd(priceVnd))}</strong>
                        <small class="tp-muted">${escapeHtml(unitLabel)}</small>
                    </div>
                </li>`;
            }).join('')}
        </ul>
    </section>`;
}
