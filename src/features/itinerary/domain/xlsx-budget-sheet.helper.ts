import type { LangCode, TripPlan } from '../../../core';
import { buildSplitBudgetSummary } from './budget-fx.helper';
import type { DetailedBudgetReport, DetailedBudgetSection } from './day-budget.helper';
import type { CellStyleHint, CellValue, XlsxSheet } from './xlsx-writer';

const s = (value: string, isBold = false, style?: CellStyleHint): CellValue => ({ type: 'string', value, isBold, ...(style ? { style } : {}) });
const n = (value: number, isBold = false, style?: CellStyleHint): CellValue => ({ type: 'number', value, isBold, ...(style ? { style } : {}) });
const f = (formula: string, value?: number, isBold = false): CellValue => ({ type: 'formula', formula, value, isBold });

function buildLightweightBudgetReportForXlsx(plan: TripPlan, lang: LangCode): DetailedBudgetReport {
    const isEn = lang === 'en';
    const guests = Math.max(1, Number(plan.request.adults || 1) + Number(plan.request.children || 0));
    const days = Math.max(1, Number(plan.request.days || plan.itinerary?.length || 1));
    const nights = Math.max(1, days - 1);
    const rooms = Math.max(1, Number(plan.request.hotelRooms || 1));
    const items = Array.isArray(plan.budget?.items) ? plan.budget.items : [];
    const pickAmt = (re: RegExp) => items.filter(it => re.test(it.label)).reduce((acc, it) => acc + Math.max(0, Number(it.amountVnd || 0)), 0);
    const sections: DetailedBudgetSection[] = [
        { id: 'flights', title: isEn ? 'Flights / Main Transport' : 'Chặng bay / Phương tiện chính', subtotalVnd: pickAmt(/bay|flight|tàu|train|phương tiện|transport.*round/i), lines: [] },
        { id: 'hotels', title: isEn ? 'Accommodation' : 'Khách sạn / Lưu trú', subtotalVnd: pickAmt(/khách sạn|hotel|lưu trú|stay/i), lines: [] },
        { id: 'food', title: isEn ? 'Dining by day' : 'Ăn uống theo ngày', subtotalVnd: pickAmt(/ăn|food|dining|cà phê/i), lines: [] },
        { id: 'play', title: isEn ? 'Attractions & Tickets' : 'Vé tham quan / Vui chơi', subtotalVnd: pickAmt(/vé|vui chơi|play|attraction|ticket/i), lines: [] },
        { id: 'transport', title: isEn ? 'Local transport' : 'Di chuyển nội địa', subtotalVnd: pickAmt(/nội địa|local transport/i), lines: [] }
    ];
    const totalVnd = sections.reduce((acc, sec) => acc + sec.subtotalVnd, 0) || Number(plan.budget?.totalVnd || 0);
    const perPersonVnd = Math.round(totalVnd / guests);
    return { guests, nights, rooms, totalVnd, perPersonVnd, displayedTotalVnd: totalVnd, displayedSecondaryVnd: perPersonVnd, sections, dayTotals: {}, daySchedules: {} };
}

export function buildGoldBudgetSheet(plan: TripPlan, sheetName: string, lang: LangCode): { sheet: XlsxSheet; totalRowNum: number } {
    const isEn = lang === 'en';
    const report = buildLightweightBudgetReportForXlsx(plan, lang);
    const split = buildSplitBudgetSummary(plan, report, lang);
    const guests = split.guests;
    const cnyRate = split.rates.rates['CNY'];
    const usdRate = split.rates.rates['USD'];

    const rows: CellValue[][] = [
        [s(isEn ? 'FX RATES (EDIT YELLOW CELLS)' : 'TỶ GIÁ QUY ĐỔI (SỬA Ô VÀNG TỰ CẬP NHẬT VND)', true, 'section'), s('', true, 'section'), s('', true, 'section'), s('', true, 'section'), s('', true, 'section'), s('', true, 'section')],
        [s(isEn ? 'Reference FX:' : 'Tỷ giá tham khảo:', true), s('1 CNY =', true), n(cnyRate, true, 'fxInput'), s('1 USD =', true), n(usdRate, true, 'fxInput'), s(isEn ? 'VND base' : 'Quy đổi 100% VND')],
        [s(''), s(''), s(''), s(''), s(''), s('')],
        [s(isEn ? 'A. BOOKED / PAID / REQUESTED (VND)' : 'A. CHI PHÍ ĐÃ ĐẶT / ĐÃ THANH TOÁN (VND)', true, 'section'), s('', true, 'section'), s('', true, 'section'), s('', true, 'section'), s('', true, 'section'), s('', true, 'section')],
        (isEn
            ? ['Item', 'Status', 'Total (VND)', 'Per Person (VND)', 'Original Currency', 'Notes']
            : ['Hạng mục', 'Trạng thái', 'Số tiền (VND)', 'Chi phí / người (VND)', 'Nguyên tệ', 'Ghi chú']
        ).map(v => s(v, true, 'header'))
    ];

    const partAStart = rows.length + 1;
    for (const item of split.partA.items) {
        const rIdx = rows.length + 1;
        const amtCell: CellValue = item.currency === 'CNY'
            ? f(`${item.originalAmount}*$C$2`, item.amountVnd)
            : item.currency === 'USD'
                ? f(`${item.originalAmount}*$E$2`, item.amountVnd)
                : n(item.amountVnd);
        rows.push([
            s(item.label), s(item.statusLabel), amtCell,
            f(`ROUND(C${rIdx}/${guests},0)`, item.perPersonVnd),
            s(`${item.originalAmount} ${item.currency}`), s(item.ticketNote || item.sourceNote || '')
        ]);
    }
    const partAEnd = rows.length;
    const partATotalRow = rows.length + 1;
    rows.push([
        s(isEn ? 'SUBTOTAL PART A' : 'TỔNG PHẦN A (ĐÃ ĐẶT)', true), s('', true),
        partAEnd >= partAStart ? f(`SUM(C${partAStart}:C${partAEnd})`, split.partA.totalVnd, true) : n(0, true),
        f(`ROUND(C${partATotalRow}/${guests},0)`, split.partA.perPersonVnd, true), s('', true), s('', true)
    ]);

    rows.push([s(''), s(''), s(''), s(''), s(''), s('')]);
    rows.push([s(isEn ? 'B. ESTIMATED REMAINING (MIN / MAX / AVG)' : 'B. CHI PHÍ DỰ TRÙ CÒN LẠI (MIN / MAX / BÌNH QUÂN)', true, 'section'), s('', true, 'section'), s('', true, 'section'), s('', true, 'section'), s('', true, 'section'), s('', true, 'section')]);
    rows.push((isEn
        ? ['Category', 'Min (VND)', 'Max (VND)', 'Average (VND)', 'Avg / Person (VND)', 'Status']
        : ['Hạng mục', 'Tối thiểu (VND)', 'Tối đa (VND)', 'Bình quân (VND)', 'TB / người (VND)', 'Trạng thái']
    ).map(v => s(v, true, 'header')));

    const partBStart = rows.length + 1;
    for (const line of split.partB.lines) {
        const rIdx = rows.length + 1;
        rows.push([
            s(line.label), n(line.minVnd), n(line.maxVnd),
            f(`ROUND(AVERAGE(B${rIdx},C${rIdx}),0)`, line.avgVnd),
            f(`ROUND(D${rIdx}/${guests},0)`, line.perPersonAvgVnd),
            s(isEn ? 'Estimated' : 'Dự kiến')
        ]);
    }
    const partBEnd = rows.length;
    const partBTotalRow = rows.length + 1;
    rows.push([
        s(isEn ? 'SUBTOTAL PART B' : 'TỔNG PHẦN B (DỰ TRÙ)', true),
        partBEnd >= partBStart ? f(`SUM(B${partBStart}:B${partBEnd})`, split.partB.minVnd, true) : n(0, true),
        partBEnd >= partBStart ? f(`SUM(C${partBStart}:C${partBEnd})`, split.partB.maxVnd, true) : n(0, true),
        partBEnd >= partBStart ? f(`SUM(D${partBStart}:D${partBEnd})`, split.partB.avgVnd, true) : n(0, true),
        f(`ROUND(D${partBTotalRow}/${guests},0)`, split.partB.perPersonAvgVnd, true),
        s(`${guests} ${isEn ? 'pax' : 'khách'}`, true)
    ]);

    const grandRow = rows.length + 1;
    rows.push([
        s(isEn ? 'GRAND TOTAL (A + B)' : 'TỔNG TOÀN BỘ CHUYẾN ĐI (A + B)', true, 'header'),
        f(`C${partATotalRow}+B${partBTotalRow}`, split.grandTotal.minVnd, true),
        f(`C${partATotalRow}+C${partBTotalRow}`, split.grandTotal.maxVnd, true),
        f(`C${partATotalRow}+D${partBTotalRow}`, split.grandTotal.avgVnd, true),
        f(`ROUND(D${grandRow}/${guests},0)`, split.grandTotal.perPersonAvgVnd, true),
        s(isEn ? 'All-in' : 'Trọn gói', true)
    ]);

    return { sheet: { name: sheetName, freezeRow: 2, colWidths: [34, 18, 18, 18, 18, 28], rows }, totalRowNum: grandRow };
}
