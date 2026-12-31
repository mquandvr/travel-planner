import { formatCompactVnd, resolveStayNights } from '../../../common';
import type { LangCode, OptimizedDayRoute, TripPlan } from '../../../core/types/models';
import { formatTransportShortLabel, getSelectedLegTransport } from '../../transport';
import {
    buildDayScheduleCosts, scaleBudgetVnd,
    type BudgetLineStatusBadge, type BudgetPriceMode, type DayBlockCostEntry, type DayBlockCostKind,
    type DayScheduleCostSummary, type DetailedBudgetLine, type DetailedBudgetReport, type DetailedBudgetSection
} from './day-budget.helper';
import { getPlaceDays } from './route-optimizer';
import { resolveDayLocalTransit } from './transit-buffer.helper';

export {
    formatCompactVnd, buildDayScheduleCosts, scaleBudgetVnd,
    type BudgetLineStatusBadge, type BudgetPriceMode, type DayBlockCostEntry, type DayBlockCostKind,
    type DayScheduleCostSummary, type DetailedBudgetLine, type DetailedBudgetReport, type DetailedBudgetSection
};

export function buildDetailedBudgetBreakdown(
    plan: TripPlan,
    routes: OptimizedDayRoute[] = [],
    priceMode: BudgetPriceMode = 'group',
    lang: LangCode = 'vi'
): DetailedBudgetReport {
    const isEn = lang === 'en';
    const guests = Math.max(1, Number(plan.request.adults || 1) + Number(plan.request.children || 0));
    const totalDays = Math.max(1, Number(plan.request.days || plan.itinerary?.length || 1));
    const nights = resolveStayNights({ departDate: plan.request.departDate, returnDate: plan.request.returnDate, days: totalDays });
    const rooms = Math.max(1, Number(plan.request.hotelRooms || 1));

    const scale = (vnd: number): number => scaleBudgetVnd(vnd, guests, priceMode);

    // 1. Flights / Trains (main transport — supports mixed Flight + Train legs)
    const outFl = getSelectedLegTransport(plan, 'outbound');
    const retFl = getSelectedLegTransport(plan, 'return');
    const flightLines: DetailedBudgetLine[] = [];
    let rawFlightTotal = 0;

    if (outFl) {
        const amt = Number(outFl.estimatedPriceVnd || 0);
        rawFlightTotal += amt;
        const unit = Math.round(amt / guests);
        flightLines.push({
            label: `${isEn ? 'Outbound' : 'Chiều đi'}: ${formatTransportShortLabel(outFl)}`,
            detail: `${unit.toLocaleString(isEn ? 'en-US' : 'vi-VN')} đ × ${guests} ${isEn ? (guests === 1 ? 'guest' : 'guests') : 'khách'}`,
            amountVnd: scale(amt)
        });
    } else {
        flightLines.push({
            label: isEn ? 'Outbound: No transport selected (0 VND)' : 'Chiều đi: Chưa chọn phương tiện (0 đ)',
            amountVnd: 0,
            isEmpty: true
        });
    }

    if ((plan.returnFlights || []).length > 0 || (plan.returnTrains || []).length > 0 || retFl) {
        if (retFl) {
            const amt = Number(retFl.estimatedPriceVnd || 0);
            rawFlightTotal += amt;
            const unit = Math.round(amt / guests);
            flightLines.push({
                label: `${isEn ? 'Return' : 'Chiều về'}: ${formatTransportShortLabel(retFl)}`,
                detail: `${unit.toLocaleString(isEn ? 'en-US' : 'vi-VN')} đ × ${guests} ${isEn ? (guests === 1 ? 'guest' : 'guests') : 'khách'}`,
                amountVnd: scale(amt)
            });
        } else {
            flightLines.push({
                label: isEn ? 'Return: No transport selected (0 VND)' : 'Chiều về: Chưa chọn phương tiện (0 đ)',
                amountVnd: 0,
                isEmpty: true
            });
        }
    }

    // 2. Hotels
    const chosenHotels = (plan.hotels || []).filter(h => h.selected);
    const hotelLines: DetailedBudgetLine[] = [];
    let rawHotelTotal = 0;
    if (chosenHotels.length === 0) {
        hotelLines.push({
            label: isEn ? 'No hotel selected (0 VND)' : 'Chưa chọn khách sạn (0 đ)',
            amountVnd: 0,
            isEmpty: true
        });
    } else {
        const hasComboHotelBooked = (plan.bookedCosts || []).some(b => (b.coversCategories || []).includes('hotel'));
        for (const h of chosenHotels) {
            const hotelNights = typeof h.stayNights === 'number' && h.stayNights >= 1 ? Math.round(h.stayNights) : nights;
            const nightlyRaw = Number(h.estimatedNightlyVnd || 0);
            const isIncludedInCombo = nightlyRaw === 0 && Number(h.totalEstimatedVnd || 0) === 0;
            const amt = isIncludedInCombo
                ? 0
                : (nightlyRaw > 0 ? nightlyRaw * hotelNights * rooms : Number(h.totalEstimatedVnd || 0));
            rawHotelTotal += amt;
            const nightly = nightlyRaw > 0 ? nightlyRaw : Math.round(amt / Math.max(1, hotelNights * rooms));
            const nightLbl = `${hotelNights} ${isEn ? (hotelNights === 1 ? 'night' : 'nights') : 'đêm'}`;
            hotelLines.push({
                label: h.city ? `${h.name} (${h.city})` : h.name,
                detail: isIncludedInCombo
                    ? (isEn ? `0 VND (Included in Combo · ${nightLbl})` : `0 đ (Đã gồm trong Combo · ${nightLbl})`)
                    : `${nightly.toLocaleString(isEn ? 'en-US' : 'vi-VN')} đ × ${nightLbl} × ${rooms} ${isEn ? (rooms === 1 ? 'room' : 'rooms') : 'phòng'}`,
                amountVnd: scale(amt),
                isEmpty: isIncludedInCombo,
                statusBadge: isIncludedInCombo ? (hasComboHotelBooked ? 'included_combo' : 'booked') : 'estimated'
            });
        }
    }

    // Day totals map (tracks food + play + local transport per day scaled by priceMode)
    const dayTotals: Record<number, number> = {};
    for (let d = 1; d <= totalDays; d++) dayTotals[d] = 0;

    // 3. Food by day & 4. Play by day
    const foodLines: DetailedBudgetLine[] = [];
    const playLines: DetailedBudgetLine[] = [];
    let rawFoodTotal = 0;
    let rawPlayTotal = 0;

    const selectedPlaces = (plan.places || []).filter(p => p.selected);
    const pushPlaceLines = (category: 'food' | 'play', target: DetailedBudgetLine[]) => {
        const items = selectedPlaces.filter(p => p.category === category);
        if (items.length > 0) {
            const dayGroups: Array<{ day: number; name: string; unit: number; amt: number }> = [];
            for (const p of items) {
                const days = getPlaceDays(p, totalDays);
                const useDays = days.length > 0 ? days : [Math.max(1, Math.min(totalDays, p.day || 1))];
                for (const d of useDays) {
                    const unit = Math.max(0, Number(p.priceVnd || 0));
                    const amt = unit * guests;
                    dayGroups.push({ day: d, name: p.name, unit, amt });
                }
            }
            dayGroups.sort((a, b) => a.day - b.day || a.name.localeCompare(b.name));
            for (const g of dayGroups) {
                const scaledAmt = scale(g.amt);
                if (category === 'food') rawFoodTotal += g.amt;
                else rawPlayTotal += g.amt;
                dayTotals[g.day] = (dayTotals[g.day] || 0) + scaledAmt;
                const dayLbl = isEn ? `D${g.day}` : `N${g.day}`;
                target.push({
                    day: g.day,
                    label: `${dayLbl} · ${g.name}`,
                    detail: g.unit > 0
                        ? `${g.unit.toLocaleString(isEn ? 'en-US' : 'vi-VN')} đ × ${guests} ${isEn ? (guests === 1 ? 'guest' : 'guests') : 'khách'}`
                        : (isEn ? 'Free' : 'Miễn phí'),
                    amountVnd: scaledAmt,
                    isEmpty: g.amt === 0
                });
            }
            return;
        }
        // Fallback: extract from itinerary blocks if places list is empty
        for (const day of plan.itinerary || []) {
            for (const b of day.blocks || []) {
                if (b.category !== category) continue;
                const unit = Math.max(0, Number(b.estimatedCostVnd || 0));
                const amt = unit * guests;
                const scaledAmt = scale(amt);
                if (category === 'food') rawFoodTotal += amt;
                else rawPlayTotal += amt;
                dayTotals[day.day] = (dayTotals[day.day] || 0) + scaledAmt;
                const dayLbl = isEn ? `D${day.day}` : `N${day.day}`;
                target.push({
                    day: day.day,
                    label: `${dayLbl} · ${b.place}`,
                    amountVnd: scaledAmt,
                    isEmpty: amt === 0
                });
            }
        }
    };

    pushPlaceLines('food', foodLines);
    pushPlaceLines('play', playLines);

    // 5. Local urban transport by day (strictly prioritizes intra-city block costs & skips >45km/inter-city legs)
    const transportLines: DetailedBudgetLine[] = [];
    let rawTransportTotal = 0;
    let displayedTransportTotal = 0;
    const routeByDay = new Map(routes.map(r => [r.day, r]));
    const dayByNum = new Map((plan.itinerary || []).map(d => [d.day, d]));
    const allDayNums = [...new Set([...dayByNum.keys(), ...routeByDay.keys()])].sort((a, b) => a - b);

    for (const dayNum of allDayNums) {
        const local = resolveDayLocalTransit(dayByNum.get(dayNum), routeByDay.get(dayNum), guests, priceMode);
        if (local.rawTotalVnd <= 0 && local.totalDistanceKm <= 0) continue;
        rawTransportTotal += local.rawTotalVnd;
        displayedTransportTotal += local.displayedTotalVnd;
        dayTotals[dayNum] = (dayTotals[dayNum] || 0) + local.displayedTotalVnd;
        const distPart = local.totalDistanceKm > 0 ? ` (${local.totalDistanceKm} km)` : '';
        const detail = local.source === 'blocks'
            ? (isEn ? `${local.legCount} local transit ${local.legCount === 1 ? 'trip' : 'trips'}` : `${local.legCount} chặng Metro/nội đô`)
            : (isEn ? `${local.legCount} ${local.legCount === 1 ? 'leg' : 'legs'}` : `${local.legCount} chặng`);
        transportLines.push({
            day: dayNum,
            label: isEn ? `Day ${dayNum}${distPart}` : `Ngày ${dayNum}${distPart}`,
            detail,
            amountVnd: local.displayedTotalVnd,
            statusBadge: 'estimated'
        });
    }
    if (transportLines.length === 0 && routes.length === 0) {
        const fallbackTrans = (plan.budget?.items || []).find(it => /di chuyển|transport/i.test(it.label));
        if (fallbackTrans && fallbackTrans.amountVnd > 0) {
            rawTransportTotal = fallbackTrans.amountVnd;
            displayedTransportTotal = scale(fallbackTrans.amountVnd);
            transportLines.push({
                label: isEn ? 'Estimated local transport' : 'Dự trù di chuyển nội đô',
                amountVnd: displayedTransportTotal,
                statusBadge: 'estimated'
            });
        }
    }

    const totalVnd = rawFlightTotal + rawHotelTotal + rawFoodTotal + rawPlayTotal + rawTransportTotal;
    const perPersonVnd = Math.round(totalVnd / guests);

    const sections: DetailedBudgetSection[] = [
        {
            id: 'flights',
            title: isEn ? 'Flights / Main Transport' : 'Chặng bay / Phương tiện chính',
            subtotalVnd: scale(rawFlightTotal),
            lines: flightLines
        },
        {
            id: 'hotels',
            title: isEn ? 'Accommodation' : 'Khách sạn / Lưu trú',
            subtotalVnd: scale(rawHotelTotal),
            lines: hotelLines
        },
        {
            id: 'food',
            title: isEn ? 'Dining by day' : 'Ăn uống theo ngày',
            subtotalVnd: scale(rawFoodTotal),
            lines: foodLines.length > 0 ? foodLines : [{
                label: isEn ? 'No dining places selected (0 VND)' : 'Chưa chọn quán ăn (0 đ)',
                amountVnd: 0,
                isEmpty: true
            }]
        },
        {
            id: 'play',
            title: isEn ? 'Attractions & Tickets by day' : 'Vé tham quan / Vui chơi theo ngày',
            subtotalVnd: scale(rawPlayTotal),
            lines: playLines.length > 0 ? playLines : [{
                label: isEn ? 'No attractions selected (0 VND)' : 'Chưa chọn điểm tham quan (0 đ)',
                amountVnd: 0,
                isEmpty: true
            }]
        },
        {
            id: 'transport',
            title: isEn ? 'Local transport by day' : 'Di chuyển nội địa theo ngày',
            subtotalVnd: displayedTransportTotal,
            lines: transportLines.length > 0 ? transportLines : [{
                label: isEn ? 'Walk / No local transport cost (0 VND)' : 'Đi bộ / Chưa phát sinh chi phí di chuyển (0 đ)',
                amountVnd: 0,
                isEmpty: true
            }]
        }
    ];

    const displayedTotalVnd = priceMode === 'perPerson' ? perPersonVnd : totalVnd;
    const displayedSecondaryVnd = priceMode === 'perPerson' ? totalVnd : perPersonVnd;
    const daySchedules = buildDayScheduleCosts(plan, routes, guests, totalDays, priceMode);

    return {
        guests,
        nights,
        rooms,
        totalVnd,
        perPersonVnd,
        displayedTotalVnd,
        displayedSecondaryVnd,
        sections,
        dayTotals,
        daySchedules
    };
}
