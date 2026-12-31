import type { BookedCostCurrency, BookedCostStatus, LangCode, OptimizedDayRoute, TripExchangeRates, TripPlan } from '../../../core';
import { buildDetailedBudgetBreakdown, scaleBudgetVnd, type BudgetPriceMode, type BudgetLineStatusBadge, type DetailedBudgetReport } from './budget-detail.helper';
import { buildSplitBudgetSummary, formatBookedStatusLabel } from './budget-fx.helper';

export type LedgerGroupId = 'transport_main' | 'hotels' | 'food' | 'play' | 'local_transit';

export interface LedgerLineItem {
    id?: string;
    label: string;
    detail?: string;
    amountVnd: number;
    statusBadge: BudgetLineStatusBadge;
    statusText: string;
    isEditableBooked?: boolean;
    originalAmount?: number;
    currency?: BookedCostCurrency;
    bookedStatus?: BookedCostStatus;
    isEmpty?: boolean;
}

export interface LedgerGroup {
    id: LedgerGroupId;
    title: string;
    subtotalVnd: number;
    lines: LedgerLineItem[];
    hasUnbookedHotels?: boolean;
    excludeHotelsActive?: boolean;
    canAddBooked?: boolean;
}

export interface UnifiedBudgetLedger {
    guests: number;
    priceMode: BudgetPriceMode;
    rates: TripExchangeRates;
    report: DetailedBudgetReport;
    summary: {
        grandAvgVnd: number;
        grandMinVnd: number;
        grandMaxVnd: number;
        grandPerPersonAvgVnd: number;
        grandDisplayedAvgVnd: number;
        grandDisplayedMinVnd: number;
        grandDisplayedMaxVnd: number;
        bookedVnd: number;
        bookedDisplayedVnd: number;
        bookedCount: number;
        remainingMinVnd: number;
        remainingAvgVnd: number;
        remainingMaxVnd: number;
        remainingDisplayedAvgVnd: number;
        excludeHotelsActive: boolean;
    };
    groups: LedgerGroup[];
}

export function formatLedgerBadgeLabel(badge: BudgetLineStatusBadge, lang: LangCode): string {
    const isEn = lang === 'en';
    if (badge === 'paid') return isEn ? 'Paid' : 'Đã thanh toán';
    if (badge === 'booked') return isEn ? 'Booked' : 'Đã đặt';
    if (badge === 'pending') return isEn ? 'Pending' : 'Chờ xuất vé';
    if (badge === 'included_combo') return isEn ? 'In Combo' : 'Đã gồm Combo';
    if (badge === 'free') return isEn ? 'Free' : 'Miễn phí';
    return isEn ? 'Estimated' : 'Dự kiến';
}

export function buildUnifiedBudgetLedger(
    plan: TripPlan,
    routes: OptimizedDayRoute[] = [],
    priceMode: BudgetPriceMode = 'group',
    lang: LangCode = 'vi'
): UnifiedBudgetLedger {
    const isEn = lang === 'en';
    const report = buildDetailedBudgetBreakdown(plan, routes, priceMode, lang);
    const split = buildSplitBudgetSummary(plan, report, lang);
    const guests = Math.max(1, report.guests);
    const scale = (vnd: number): number => scaleBudgetVnd(vnd, guests, priceMode);

    const coveredCats = new Set<string>();
    for (const item of plan.bookedCosts || []) {
        for (const c of item.coversCategories || []) coveredCats.add(c);
    }

    const findSec = (id: 'flights' | 'hotels' | 'food' | 'play' | 'transport') => report.sections.find(s => s.id === id)!;

    // Group 1: Flights, Inter-City Rail, Combo & Insurance
    const group1Lines: LedgerLineItem[] = [];
    for (const it of split.partA.items) {
        const fxDetail = it.currency !== 'VND'
            ? `${it.originalAmount.toLocaleString(isEn ? 'en-US' : 'vi-VN')} ${it.currency} → `
            : '';
        const paxUnit = isEn ? 'pax' : 'người';
        const notePart = it.ticketNote || it.sourceNote || '';
        group1Lines.push({
            id: it.id,
            label: it.label,
            detail: `${fxDetail}${it.perPersonVnd.toLocaleString(isEn ? 'en-US' : 'vi-VN')} đ/${paxUnit}${notePart ? ` · ${notePart}` : ''}`,
            amountVnd: scale(it.amountVnd),
            statusBadge: it.status,
            statusText: formatBookedStatusLabel(it.status, lang),
            isEditableBooked: true,
            originalAmount: it.originalAmount,
            currency: it.currency,
            bookedStatus: it.status
        });
    }
    const flSec = findSec('flights');
    if (flSec && !coveredCats.has('flight')) {
        for (const line of flSec.lines) {
            if (line.isEmpty && group1Lines.length > 0) continue;
            group1Lines.push({
                label: line.label,
                detail: line.detail,
                amountVnd: line.amountVnd,
                statusBadge: line.isEmpty ? 'free' : 'estimated',
                statusText: formatLedgerBadgeLabel(line.isEmpty ? 'free' : 'estimated', lang),
                isEmpty: line.isEmpty
            });
        }
    }
    const unbookedInterCity = (plan.interCityLegs || []).filter(l => l.status !== 'booked' && l.status !== 'paid');
    if (unbookedInterCity.length > 0 && !coveredCats.has('train')) {
        for (const leg of unbookedInterCity) {
            const amt = Math.max(0, Number(leg.estimatedPriceVnd || 0));
            group1Lines.push({
                label: `${isEn ? 'Rail' : 'Tàu cao tốc'}: ${leg.fromCity} → ${leg.toCity}`,
                detail: `${leg.code || 'HSR'} · ${leg.departTime || ''}`,
                amountVnd: scale(amt),
                statusBadge: 'estimated',
                statusText: formatLedgerBadgeLabel('estimated', lang)
            });
        }
    }
    const group1Subtotal = group1Lines.reduce((s, l) => s + l.amountVnd, 0);

    // Group 2: Hotels / Accommodation
    const htSec = findSec('hotels');
    const isExclHotels = split.partB.excludeHotelsActive;
    const group2Lines: LedgerLineItem[] = htSec.lines.map(line => {
        const isCombo = line.statusBadge === 'included_combo' || line.statusBadge === 'booked';
        const badge: BudgetLineStatusBadge = line.statusBadge || (line.amountVnd === 0 ? 'free' : 'estimated');
        const isHiddenByToggle = isExclHotels && !isCombo && line.amountVnd > 0;
        return {
            label: line.label,
            detail: isHiddenByToggle
                ? (isEn ? 'Hidden (already booked separately)' : 'Đã ẩn (tự đặt ngoài)')
                : line.detail,
            amountVnd: isHiddenByToggle ? 0 : line.amountVnd,
            statusBadge: isHiddenByToggle ? 'booked' : badge,
            statusText: isHiddenByToggle
                ? (isEn ? 'Self-booked' : 'Đã tự đặt')
                : formatLedgerBadgeLabel(badge, lang),
            isEmpty: line.isEmpty || isHiddenByToggle
        };
    });
    const hasUnbookedHotels = htSec.lines.some(l => l.amountVnd > 0 && l.statusBadge !== 'included_combo');
    const group2Subtotal = group2Lines.reduce((s, l) => s + l.amountVnd, 0);

    // Groups 3, 4, 5: Food, Play, Local Urban Transit
    const mapSimpleLines = (sec: ReturnType<typeof findSec>): LedgerLineItem[] => sec.lines.map(line => {
        const badge: BudgetLineStatusBadge = line.amountVnd === 0 ? 'free' : (line.statusBadge || 'estimated');
        return {
            label: line.label,
            detail: line.detail,
            amountVnd: line.amountVnd,
            statusBadge: badge,
            statusText: formatLedgerBadgeLabel(badge, lang),
            isEmpty: line.isEmpty
        };
    });

    const foodSec = findSec('food');
    const playSec = findSec('play');
    const transSec = findSec('transport');

    const groups: LedgerGroup[] = [
        {
            id: 'transport_main',
            title: isEn ? 'Flights, Inter-City Rail, Combo & Insurance' : 'Vé bay, Tàu liên tỉnh, Combo & Bảo hiểm',
            subtotalVnd: group1Subtotal,
            lines: group1Lines,
            canAddBooked: true
        },
        {
            id: 'hotels',
            title: isEn ? 'Accommodation' : 'Khách sạn / Lưu trú',
            subtotalVnd: group2Subtotal,
            lines: group2Lines,
            hasUnbookedHotels,
            excludeHotelsActive: isExclHotels
        },
        {
            id: 'food',
            title: isEn ? 'Dining by day' : 'Ăn uống theo ngày',
            subtotalVnd: foodSec?.subtotalVnd || 0,
            lines: mapSimpleLines(foodSec)
        },
        {
            id: 'play',
            title: isEn ? 'Attractions & Tickets by day' : 'Vé tham quan / Vui chơi theo ngày',
            subtotalVnd: playSec?.subtotalVnd || 0,
            lines: mapSimpleLines(playSec)
        },
        {
            id: 'local_transit',
            title: isEn ? 'Local Urban Transit (Metro / Bus / DiDi)' : 'Di chuyển nội đô (Metro / Bus / DiDi)',
            subtotalVnd: transSec?.subtotalVnd || 0,
            lines: mapSimpleLines(transSec)
        }
    ];

    const remMin = isExclHotels ? split.partB.exclHotelsMinVnd : split.partB.minVnd;
    const remAvg = isExclHotels ? split.partB.exclHotelsAvgVnd : split.partB.avgVnd;
    const remMax = isExclHotels ? split.partB.exclHotelsMaxVnd : split.partB.maxVnd;

    return {
        guests,
        priceMode,
        rates: split.rates,
        report,
        summary: {
            grandAvgVnd: split.grandTotal.avgVnd,
            grandMinVnd: split.grandTotal.minVnd,
            grandMaxVnd: split.grandTotal.maxVnd,
            grandPerPersonAvgVnd: split.grandTotal.perPersonAvgVnd,
            grandDisplayedAvgVnd: scale(split.grandTotal.avgVnd),
            grandDisplayedMinVnd: scale(split.grandTotal.minVnd),
            grandDisplayedMaxVnd: scale(split.grandTotal.maxVnd),
            bookedVnd: split.partA.totalVnd,
            bookedDisplayedVnd: scale(split.partA.totalVnd),
            bookedCount: split.partA.items.length,
            remainingMinVnd: remMin,
            remainingAvgVnd: remAvg,
            remainingMaxVnd: remMax,
            remainingDisplayedAvgVnd: scale(remAvg),
            excludeHotelsActive: isExclHotels
        },
        groups
    };
}
