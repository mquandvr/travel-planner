import { formatVnd, getDisplayAddress } from '../../../common';
import type { LangCode, TripPlace, TripPlan } from '../../../core';
import { resolveTripExchangeRates } from './budget-fx.helper';
import { buildXlsxWorkbook, type CellValue, type XlsxSheet } from './xlsx-writer';
import {
    buildGoldBudgetSheet,
    buildGoldChecklistSheet,
    buildGoldDayByDaySheet,
    buildGoldDiningSheet,
    buildGoldPackingSheet
} from './xlsx-sheets.helper';

export { formatVnd };

export function exportPlanToMarkdown(plan: TripPlan): string {
    const lines: string[] = [
        `# ${plan.headline}`,
        ``,
        `> ${plan.summary}`,
        ``,
        `- **Route**: ${plan.request.origin} -> ${plan.request.destination}`,
        `- **Dates**: ${plan.request.departDate} -> ${plan.request.returnDate} (${plan.request.days} days)`,
        `- **Travelers**: ${plan.request.adults} adults, ${plan.request.children} children`,
        `- **Estimated Total**: ${formatVnd(plan.budget.totalVnd)} (${formatVnd(plan.budget.perPersonVnd)} / traveler)`,
        ``,
        `## Flights`,
        ...plan.flights.map(f => `- **${f.airline}** (${f.departureTime}–${f.arrivalTime}, ${f.stops}, ${f.cabin}) — ${formatVnd(f.estimatedPriceVnd)} · ${f.reason}`),
        ``,
        `## Hotels`,
        ...plan.hotels.map(h => `- **${h.name}** (${h.stars}, ${h.area}, ${h.rating}) — ${formatVnd(h.estimatedNightlyVnd)}/night · ${h.reason}`),
        ``,
        `## Day-by-Day Itinerary`
    ];

    for (const day of plan.itinerary) {
        lines.push(``, `### Day ${day.day} (${day.date}) — ${day.title}`);
        for (const b of day.blocks) {
            const parts = [b.dishOrActivity || b.detail];
            if (b.address) parts.push(`Where: ${b.address}`);
            if (b.costNote) parts.push(`Cost: ${b.costNote}`);
            if (b.transport) parts.push(`Transport: ${b.transport}`);
            lines.push(`- **${b.time} (${b.period}) · ${b.place}**: ${parts.join(' · ')}`);
        }
    }

    lines.push(``, `## Budget Breakdown`);
    for (const item of plan.budget.items) {
        lines.push(`- ${item.label}: ${formatVnd(item.amountVnd)}`);
    }

    if (plan.sources.length) {
        lines.push(``, `## Reference Sources`);
        for (const src of plan.sources) {
            lines.push(`- [${src.title}](${src.url})`);
        }
    }

    return lines.join('\n');
}

const s = (value: string, isBold = false): CellValue => ({ type: 'string', value, isBold });
const n = (value: number, isBold = false): CellValue => ({ type: 'number', value, isBold });
const b = (isChecked: boolean): CellValue => ({ type: 'boolean', value: isChecked });
const f = (formula: string, value?: number, isBold = false): CellValue => ({ type: 'formula', formula, value, isBold });

function buildPlacesSheet(sheetName: string, places: TripPlace[], isEn: boolean): XlsxSheet {
    const header = isEn
        ? ['Select (☑)', 'Day', 'Name', 'Area', 'Address', 'Open Hours', 'Signature (Top Voted)', 'Est. Cost (VND)', 'Price Note', 'Transport'].map(v => s(v, true))
        : ['Chọn (☑)', 'Ngày', 'Tên địa điểm', 'Khu vực', 'Địa chỉ', 'Giờ mở cửa', 'Món / Điểm Signature', 'Chi phí dự kiến (VND)', 'Ghi chú giá', 'Di chuyển'].map(v => s(v, true));

    const dataRows: CellValue[][] = places.map(p => [
        b(Boolean(p.selected)),
        n(p.day || 1),
        s(p.name),
        s(p.area),
        s(getDisplayAddress({ address: p.address, addressEn: p.addressEn, addressVi: p.addressVi, area: p.area, bilingual: p.bilingual }, isEn ? 'en' : 'vi')),
        s(p.openHours || ''),
        s(Array.isArray(p.signatureItems) && p.signatureItems.length > 0 ? p.signatureItems.join(', ') : p.highlight),
        n(p.priceVnd || 0),
        s(p.priceNote || ''),
        s(p.transportHint || '')
    ]);

    const hasRows = dataRows.length > 0;
    const lastRow = dataRows.length + 1;
    const selectedSum = places.filter(p => p.selected).reduce((acc, p) => acc + (p.priceVnd || 0), 0);
    const totalRow: CellValue[] = [
        s(isEn ? 'TOTAL SELECTED' : 'TỔNG ĐÃ CHỌN', true),
        hasRows ? f(`COUNTIF(A2:A${lastRow},TRUE)`, places.filter(p => p.selected).length, true) : n(0, true),
        s('', true), s('', true), s('', true), s('', true), s('', true),
        hasRows ? f(`SUMIF(A2:A${lastRow},TRUE,H2:H${lastRow})`, selectedSum, true) : n(0, true),
        s('', true), s('', true)
    ];

    return {
        name: sheetName,
        colWidths: [14, 8, 28, 16, 30, 16, 38, 18, 22, 26],
        checkboxRanges: hasRows ? [`A2:A${lastRow}`] : undefined,
        rows: [header, ...dataRows, totalRow]
    };
}

function buildHotelsSheet(plan: TripPlan, sheetName: string, isEn: boolean): XlsxSheet {
    const header = isEn
        ? ['Select (☑)', 'Hotel Name', 'Stars', 'Area', 'Rating', 'Room Type', 'Bidet Sprayer', 'Bidet Note', 'Nightly (VND)', 'Total Stay (VND)', 'Amenities', 'Trip.com Link'].map(v => s(v, true))
        : ['Chọn (☑)', 'Tên khách sạn', 'Hạng sao', 'Khu vực', 'Đánh giá', 'Hạng phòng', 'Có vòi xịt', 'Ghi chú vòi xịt', 'Giá / đêm (VND)', 'Tổng lưu trú (VND)', 'Tiện ích cung cấp', 'Link Trip.com'].map(v => s(v, true));

    const dataRows: CellValue[][] = plan.hotels.map(h => [
        b(Boolean(h.selected)),
        s(h.name),
        s(h.stars),
        s(h.area),
        s(h.rating),
        s(h.roomType || ''),
        b(Boolean(h.hasBidet)),
        s(h.bidetNote || ''),
        n(h.estimatedNightlyVnd || 0),
        n(h.totalEstimatedVnd || 0),
        s((h.amenities || h.highlights || []).join(', ')),
        s(h.bookingUrl || '')
    ]);

    const hasRows = dataRows.length > 0;
    const lastRow = dataRows.length + 1;
    const selectedTotal = plan.hotels.filter(h => h.selected).reduce((acc, h) => acc + (h.totalEstimatedVnd || 0), 0);
    const totalRow: CellValue[] = [
        s(isEn ? 'TOTAL SELECTED' : 'TỔNG KS ĐÃ CHỌN', true),
        hasRows ? f(`COUNTIF(A2:A${lastRow},TRUE)`, plan.hotels.filter(h => h.selected).length, true) : n(0, true),
        s('', true), s('', true), s('', true), s('', true), s('', true), s('', true), s('', true),
        hasRows ? f(`SUMIF(A2:A${lastRow},TRUE,J2:J${lastRow})`, selectedTotal, true) : n(0, true),
        s('', true), s('', true)
    ];

    return {
        name: sheetName,
        colWidths: [14, 28, 10, 18, 12, 26, 12, 28, 16, 18, 36, 30],
        checkboxRanges: hasRows ? [`A2:A${lastRow}`, `G2:G${lastRow}`] : undefined,
        rows: [header, ...dataRows, totalRow]
    };
}

export function buildGoogleSheetsTsv(plan: TripPlan, lang: LangCode): string {
    const isEn = lang === 'en';
    const header = isEn
        ? ['Done', 'Day', 'Date', 'Time', 'Place', 'Activity', 'Address', 'Est. Cost (VND)']
        : ['Đã đi', 'Ngày', 'Lịch ngày', 'Giờ', 'Địa điểm', 'Hoạt động', 'Địa chỉ', 'Chi phí (VND)'];
    const lines = [header.join('\t')];
    for (const day of plan.itinerary) {
        for (const blk of day.blocks) {
            lines.push([
                '☐',
                String(day.day),
                day.date || '',
                blk.time || '',
                (blk.place || '').replace(/\t|\n/g, ' '),
                (blk.dishOrActivity || blk.detail || '').replace(/\t|\n/g, ' '),
                (blk.address || '').replace(/\t|\n/g, ' '),
                String(blk.estimatedCostVnd || 0)
            ].join('\t'));
        }
    }
    return lines.join('\n');
}

export function buildGoogleSheetXlsx(plan: TripPlan, lang: LangCode): Uint8Array {
    const isEn = lang === 'en';
    const totalGuests = Math.max(1, (plan.request.adults || 2) + (plan.request.children || 0));
    const names = isEn
        ? { summary: 'Summary', days: 'Day-by-Day', budget: 'Budget', food: 'Dining', play: 'Activities', hotels: 'Hotels', checklist: 'Checklist & Rules', packing: 'Packing & Luggage' }
        : { summary: 'Tổng quan', days: 'Lịch trình chi tiết', budget: 'Chi phí dự kiến', food: 'Quán ăn đặc sản', play: 'Vui chơi', hotels: 'Khách sạn', checklist: 'Lưu ý & Checklist', packing: 'Trang phục & Hành lý' };

    const places = Array.isArray(plan.places) ? plan.places : [];
    const foodPlaces = places.filter(p => p.category === 'food');
    const playPlaces = places.filter(p => p.category === 'play');
    const rates = resolveTripExchangeRates(plan);

    const daySheet = buildGoldDayByDaySheet(plan, names.days, lang);
    const { sheet: budgetSheet, totalRowNum: budgetTotalRowNum } = buildGoldBudgetSheet(plan, names.budget, lang);
    const foodSheet = buildGoldDiningSheet(foodPlaces, names.food, names.budget, rates.rates.CNY, lang);
    const playSheet = buildPlacesSheet(names.play, playPlaces, isEn);
    const hotelSheet = buildHotelsSheet(plan, names.hotels, isEn);
    const checklistSheet = buildGoldChecklistSheet(plan, names.checklist, lang);
    const packingSheet = buildGoldPackingSheet(plan, names.packing, lang);

    const foodTotalRow = foodSheet.rows.length;
    const playTotalRow = playSheet.rows.length;
    const hotelTotalRow = hotelSheet.rows.length;

    const summarySheet: XlsxSheet = {
        name: names.summary,
        colWidths: [30, 34, 20],
        rows: [
            [s(plan.headline, true), s('', true), s('', true)],
            [s(isEn ? 'Route' : 'Hành trình', true), s(`${plan.request.origin} → ${plan.request.destination}${plan.request.sideCities?.length ? ` (+${plan.request.sideCities.join(', ')})` : ''}`), s('')],
            [s(isEn ? 'Dates' : 'Thời gian', true), s(`${plan.request.departDate} → ${plan.request.returnDate} (${plan.request.days} ${isEn ? 'days' : 'ngày'})`), s('')],
            [s(isEn ? 'Travelers' : 'Số khách', true), n(totalGuests), s(isEn ? 'people' : 'khách')],
            [s(''), s(''), s('')],
            [s(isEn ? 'LIVE COST SUMMARY (AUTO-CALCULATED)' : 'TỔNG HỢP CHI PHÍ TỰ ĐỘNG', true), s(isEn ? 'Source Sheet' : 'Nguồn dữ liệu', true), s(isEn ? 'Amount (VND)' : 'Thành tiền (VND)', true)],
            [s(isEn ? 'Selected Hotels' : 'Khách sạn đã chọn'), s(names.hotels), f(`'${names.hotels}'!J${hotelTotalRow}`, plan.hotels.filter(h => h.selected).reduce((a, h) => a + h.totalEstimatedVnd, 0))],
            [s(isEn ? 'Selected Dining Spots' : 'Quán ăn đã chọn (× khách)'), s(names.food), f(`'${names.food}'!H${foodTotalRow}*${totalGuests}`, foodPlaces.filter(p => p.selected).reduce((a, p) => a + p.priceVnd, 0) * totalGuests)],
            [s(isEn ? 'Selected Activities' : 'Điểm vui chơi đã chọn (× khách)'), s(names.play), f(`'${names.play}'!H${playTotalRow}*${totalGuests}`, playPlaces.filter(p => p.selected).reduce((a, p) => a + p.priceVnd, 0) * totalGuests)],
            [s(isEn ? 'Selected Subtotal (Live)' : 'Tổng theo các mục đã tick chọn', true), s(''), f('SUM(C7:C9)', undefined, true)],
            [s(isEn ? 'Full Trip Budget Estimate (Avg A+B)' : 'Tổng dự trù toàn chuyến (TB A+B)', true), s(names.budget), f(`'${names.budget}'!D${budgetTotalRowNum}`, plan.budget.totalVnd, true)],
            [s(isEn ? 'Per Traveler Estimate' : 'Bình quân / khách', true), s(names.budget), f(`ROUND(C11/${totalGuests},0)`, Math.round(plan.budget.totalVnd / totalGuests), true)],
            [s(''), s(''), s('')],
            [s(isEn ? 'Google Sheets Tip' : 'Mẹo dùng trong Google Sheets', true), s(isEn ? 'Edit yellow FX cells on Budget sheet to update all VND formulas live!' : 'Sửa ô tỷ giá màu vàng ở sheet Chi phí dự kiến để tự động cập nhật VND toàn file!'), s('')]
        ]
    };

    return buildXlsxWorkbook([summarySheet, daySheet, foodSheet, budgetSheet, checklistSheet, packingSheet, playSheet, hotelSheet]);
}
