import type {
    BookedCostCurrency,
    BookedCostItem,
    BookedCostStatus,
    LangCode,
    TripExchangeRates,
    TripPlan
} from '../../../core';
import type { DetailedBudgetReport } from './day-budget.helper';

export const DEFAULT_EXCHANGE_RATES: TripExchangeRates = {
    base: 'VND',
    rates: Object.fromEntries([
        ['CNY', 3871.56],
        ['USD', 25971]
    ])
};

export interface BookedLineResolved {
    id: string;
    label: string;
    status: BookedCostStatus;
    statusLabel: string;
    originalAmount: number;
    currency: BookedCostCurrency;
    amountVnd: number;
    perPersonVnd: number;
    sourceNote?: string;
    ticketNote?: string;
}

export interface EstimatedRangeLine {
    id: string;
    label: string;
    minVnd: number;
    avgVnd: number;
    maxVnd: number;
    perPersonAvgVnd: number;
    isHotel?: boolean;
}

export interface SplitBudgetSummary {
    guests: number;
    rates: TripExchangeRates;
    partA: {
        items: BookedLineResolved[];
        totalVnd: number;
        perPersonVnd: number;
    };
    partB: {
        lines: EstimatedRangeLine[];
        minVnd: number;
        avgVnd: number;
        maxVnd: number;
        perPersonAvgVnd: number;
        exclHotelsMinVnd: number;
        exclHotelsAvgVnd: number;
        exclHotelsMaxVnd: number;
        exclHotelsPerPersonAvgVnd: number;
        excludeHotelsActive: boolean;
    };
    grandTotal: {
        minVnd: number;
        avgVnd: number;
        maxVnd: number;
        perPersonAvgVnd: number;
    };
}

export function resolveTripExchangeRates(plan: TripPlan): TripExchangeRates {
    const raw = plan.exchangeRates?.rates || {};
    const cny = Number(raw.CNY);
    const usd = Number(raw.USD);
    const nextRates: Record<string, number> = { ...raw };
    nextRates['CNY'] = Number.isFinite(cny) && cny > 0 ? cny : DEFAULT_EXCHANGE_RATES.rates['CNY'];
    nextRates['USD'] = Number.isFinite(usd) && usd > 0 ? usd : DEFAULT_EXCHANGE_RATES.rates['USD'];
    return {
        base: 'VND',
        updatedAt: plan.exchangeRates?.updatedAt,
        rates: nextRates
    };
}

export function convertCurrencyToVnd(
    amount: number,
    currency: BookedCostCurrency,
    rates: TripExchangeRates
): number {
    const safe = Math.max(0, Number(amount) || 0);
    if (currency === 'VND') return Math.round(safe);
    const rate = Number(rates.rates[currency]);
    if (!Number.isFinite(rate) || rate <= 0) return Math.round(safe);
    return Math.round(safe * rate);
}

export function formatBookedStatusLabel(status: BookedCostStatus, lang: LangCode): string {
    const isEn = lang === 'en';
    if (status === 'paid') return isEn ? 'Paid' : 'Đã thanh toán';
    if (status === 'pending') return isEn ? 'Requested' : 'Chờ xuất vé';
    return isEn ? 'Booked' : 'Đã đặt';
}

export function buildSplitBudgetSummary(
    plan: TripPlan,
    report: DetailedBudgetReport,
    lang: LangCode
): SplitBudgetSummary {
    const isEn = lang === 'en';
    const guests = Math.max(1, report.guests);
    const rates = resolveTripExchangeRates(plan);
    const rawBooked: BookedCostItem[] = Array.isArray(plan.bookedCosts) ? plan.bookedCosts : [];

    const coveredCats = new Set<string>();
    const partAItems: BookedLineResolved[] = rawBooked.map(item => {
        for (const cat of item.coversCategories || []) coveredCats.add(cat);
        const amountVnd = convertCurrencyToVnd(item.amount, item.currency, rates);
        return {
            id: item.id,
            label: item.label,
            status: item.status,
            statusLabel: formatBookedStatusLabel(item.status, lang),
            originalAmount: item.amount,
            currency: item.currency,
            amountVnd,
            perPersonVnd: Math.round(amountVnd / guests),
            sourceNote: item.sourceNote,
            ticketNote: item.ticketNote
        };
    });

    const partATotalVnd = partAItems.reduce((s, it) => s + it.amountVnd, 0);
    const partAPerPersonVnd = Math.round(partATotalVnd / guests);

    // Map base report sections into Part B (Estimated Remaining) with realistic Min/Avg/Max variance
    // Scale back to group VND if report was rendered in perPerson mode
    const isPerPersonReport = report.displayedTotalVnd === report.perPersonVnd && report.totalVnd !== report.perPersonVnd;
    const toGroup = (subtotal: number) => (isPerPersonReport ? subtotal * guests : subtotal);

    const varianceBySec: Record<string, [number, number]> = {
        flights: [1.0, 1.0],
        hotels: [0.85, 1.25],
        food: [0.8, 1.25],
        play: [0.95, 1.15],
        transport: [0.8, 1.25]
    };

    const partBLines: EstimatedRangeLine[] = [];
    for (const sec of report.sections) {
        if (sec.id === 'flights' && coveredCats.has('flight')) continue;
        const baseGroup = toGroup(sec.subtotalVnd);
        if (baseGroup <= 0) continue;
        const [minMul, maxMul] = varianceBySec[sec.id] || [0.9, 1.15];
        const minVnd = Math.round(baseGroup * minMul);
        const maxVnd = Math.round(baseGroup * maxMul);
        const avgVnd = baseGroup;
        partBLines.push({
            id: sec.id,
            label: sec.title,
            minVnd,
            avgVnd,
            maxVnd,
            perPersonAvgVnd: Math.round(avgVnd / guests),
            isHotel: sec.id === 'hotels'
        });
    }

    // Add inter-city HSR legs into Part B if not already covered in Part A
    const interCityLegs = (plan.interCityLegs || []).filter(l => l.status !== 'booked' && l.status !== 'paid');
    if (interCityLegs.length > 0 && !coveredCats.has('train')) {
        const hsrTotal = interCityLegs.reduce((s, l) => s + Math.max(0, Number(l.estimatedPriceVnd || 0)), 0);
        if (hsrTotal > 0) {
            partBLines.push({
                id: 'intercity_hsr',
                label: isEn ? `Inter-city rail (${interCityLegs.length} legs)` : `Tàu cao tốc liên thành phố (${interCityLegs.length} chặng)`,
                minVnd: Math.round(hsrTotal * 0.95),
                avgVnd: hsrTotal,
                maxVnd: Math.round(hsrTotal * 1.1),
                perPersonAvgVnd: Math.round(hsrTotal / guests)
            });
        }
    }

    const partBMin = partBLines.reduce((s, l) => s + l.minVnd, 0);
    const partBAvg = partBLines.reduce((s, l) => s + l.avgVnd, 0);
    const partBMax = partBLines.reduce((s, l) => s + l.maxVnd, 0);

    const hotelLine = partBLines.find(l => l.isHotel);
    const exclHotelsMin = partBMin - (hotelLine?.minVnd || 0);
    const exclHotelsAvg = partBAvg - (hotelLine?.avgVnd || 0);
    const exclHotelsMax = partBMax - (hotelLine?.maxVnd || 0);

    const isExcludeHotelsActive = Boolean(plan.excludeUnbookedHotelsInBudget);
    const effBMin = isExcludeHotelsActive ? exclHotelsMin : partBMin;
    const effBAvg = isExcludeHotelsActive ? exclHotelsAvg : partBAvg;
    const effBMax = isExcludeHotelsActive ? exclHotelsMax : partBMax;

    const grandMinVnd = partATotalVnd + effBMin;
    const grandAvgVnd = partATotalVnd + effBAvg;
    const grandMaxVnd = partATotalVnd + effBMax;

    return {
        guests,
        rates,
        partA: {
            items: partAItems,
            totalVnd: partATotalVnd,
            perPersonVnd: partAPerPersonVnd
        },
        partB: {
            lines: partBLines,
            minVnd: partBMin,
            avgVnd: partBAvg,
            maxVnd: partBMax,
            perPersonAvgVnd: Math.round(partBAvg / guests),
            exclHotelsMinVnd: exclHotelsMin,
            exclHotelsAvgVnd: exclHotelsAvg,
            exclHotelsMaxVnd: exclHotelsMax,
            exclHotelsPerPersonAvgVnd: Math.round(exclHotelsAvg / guests),
            excludeHotelsActive: isExcludeHotelsActive
        },
        grandTotal: {
            minVnd: grandMinVnd,
            avgVnd: grandAvgVnd,
            maxVnd: grandMaxVnd,
            perPersonAvgVnd: Math.round(grandAvgVnd / guests)
        }
    };
}
