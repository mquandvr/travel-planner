import { formatVnd, getDisplayAddress } from '../../../common';
import type { LangCode, TripPlace, TripPlan } from '../../../core';
import { buildXlsxWorkbook, type CellValue, type XlsxSheet } from './xlsx-writer';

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
        ? { summary: 'Summary', days: 'Day-by-Day', budget: 'Budget', food: 'Dining', play: 'Activities', hotels: 'Hotels' }
        : { summary: 'Tổng quan', days: 'Từng ngày', budget: 'Chi phí dự kiến', food: 'Ăn uống', play: 'Vui chơi', hotels: 'Khách sạn' };

    const places = Array.isArray(plan.places) ? plan.places : [];
    const foodPlaces = places.filter(p => p.category === 'food');
    const playPlaces = places.filter(p => p.category === 'play');

    const dayHeader = isEn
        ? ['Done (☑)', 'Day', 'Date', 'Time', 'Period', 'Category', 'Place', 'Eat / Do', 'Address', 'Transport', 'Distance (km)', 'Est. Cost (VND)'].map(v => s(v, true))
        : ['Đã đi (☑)', 'Ngày', 'Lịch ngày', 'Giờ', 'Buổi', 'Loại', 'Địa điểm', 'Ăn gì / Chơi gì', 'Địa chỉ', 'Di chuyển', 'Quãng đường (km)', 'Chi phí dự kiến (VND)'].map(v => s(v, true));

    const dayRows: CellValue[][] = [];
    let totalDayCost = 0;
    let totalDayKm = 0;
    for (const day of plan.itinerary) {
        for (const blk of day.blocks) {
            const distKm = blk.distanceKm || 0;
            const costVnd = blk.estimatedCostVnd || 0;
            totalDayKm += distKm;
            totalDayCost += costVnd;
            dayRows.push([
                b(false), n(day.day), s(day.date), s(blk.time), s(blk.period),
                s(blk.category || ''), s(blk.place), s(blk.dishOrActivity || blk.detail),
                s(blk.address || ''), s(blk.transport || ''), n(distKm), n(costVnd)
            ]);
        }
    }
    const hasDayRows = dayRows.length > 0;
    const dayLast = dayRows.length + 1;
    const daySheet: XlsxSheet = {
        name: names.days,
        colWidths: [14, 8, 13, 8, 10, 12, 26, 36, 28, 28, 14, 18],
        checkboxRanges: hasDayRows ? [`A2:A${dayLast}`] : undefined,
        rows: [
            dayHeader,
            ...dayRows,
            [
                s(isEn ? 'TOTAL' : 'TỔNG CỘNG', true),
                s('', true), s('', true), s('', true), s('', true), s('', true), s('', true), s('', true), s('', true), s('', true),
                hasDayRows ? f(`SUM(K2:K${dayLast})`, Math.round(totalDayKm * 10) / 10, true) : n(0, true),
                hasDayRows ? f(`SUM(L2:L${dayLast})`, totalDayCost, true) : n(0, true)
            ]
        ]
    };

    const budgetHeader = isEn
        ? ['Category', 'Estimated (VND)', 'Actual (VND)', 'Difference (VND)'].map(v => s(v, true))
        : ['Hạng mục chi phí', 'Dự kiến (VND)', 'Thực tế (VND)', 'Chênh lệch (VND)'].map(v => s(v, true));
    const budgetRows: CellValue[][] = plan.budget.items.map((item, i) => {
        const rNum = i + 2;
        return [s(item.label), n(item.amountVnd), n(0), f(`B${rNum}-C${rNum}`, item.amountVnd)];
    });
    const hasBudgetRows = budgetRows.length > 0;
    const bLast = budgetRows.length + 1;
    const budgetTotalRowNum = bLast + 1;
    const budgetSheet: XlsxSheet = {
        name: names.budget,
        colWidths: [32, 20, 20, 20],
        rows: [
            budgetHeader,
            ...budgetRows,
            [
                s(isEn ? 'ESTIMATED TOTAL' : 'TỔNG CỘNG DỰ KIẾN', true),
                hasBudgetRows ? f(`SUM(B2:B${bLast})`, plan.budget.totalVnd, true) : n(plan.budget.totalVnd, true),
                hasBudgetRows ? f(`SUM(C2:C${bLast})`, 0, true) : n(0, true),
                f(`B${budgetTotalRowNum}-C${budgetTotalRowNum}`, plan.budget.totalVnd, true)
            ],
            [
                s(isEn ? `PER TRAVELER (${totalGuests})` : `BÌNH QUÂN / KHÁCH (${totalGuests} khách)`, true),
                f(`ROUND(B${budgetTotalRowNum}/${totalGuests},0)`, Math.round(plan.budget.totalVnd / totalGuests), true),
                f(`ROUND(C${budgetTotalRowNum}/${totalGuests},0)`, 0, true),
                s('', true)
            ]
        ]
    };

    const foodSheet = buildPlacesSheet(names.food, foodPlaces, isEn);
    const playSheet = buildPlacesSheet(names.play, playPlaces, isEn);
    const hotelSheet = buildHotelsSheet(plan, names.hotels, isEn);

    const foodTotalRow = foodSheet.rows.length;
    const playTotalRow = playSheet.rows.length;
    const hotelTotalRow = hotelSheet.rows.length;

    const summarySheet: XlsxSheet = {
        name: names.summary,
        colWidths: [30, 34, 20],
        rows: [
            [s(plan.headline, true), s('', true), s('', true)],
            [s(isEn ? 'Route' : 'Hành trình', true), s(`${plan.request.origin} → ${plan.request.destination}`), s('')],
            [s(isEn ? 'Dates' : 'Thời gian', true), s(`${plan.request.departDate} → ${plan.request.returnDate} (${plan.request.days} ${isEn ? 'days' : 'ngày'})`), s('')],
            [s(isEn ? 'Travelers' : 'Số khách', true), n(totalGuests), s(isEn ? 'people' : 'khách')],
            [s(''), s(''), s('')],
            [s(isEn ? 'LIVE COST SUMMARY (AUTO-CALCULATED)' : 'TỔNG HỢP CHI PHÍ TỰ ĐỘNG', true), s(isEn ? 'Source Sheet' : 'Nguồn dữ liệu', true), s(isEn ? 'Amount (VND)' : 'Thành tiền (VND)', true)],
            [s(isEn ? 'Selected Hotels' : 'Khách sạn đã chọn'), s(names.hotels), f(`'${names.hotels}'!J${hotelTotalRow}`, plan.hotels.filter(h => h.selected).reduce((a, h) => a + h.totalEstimatedVnd, 0))],
            [s(isEn ? 'Selected Dining Spots' : 'Quán ăn đã chọn (× khách)'), s(names.food), f(`'${names.food}'!H${foodTotalRow}*${totalGuests}`, foodPlaces.filter(p => p.selected).reduce((a, p) => a + p.priceVnd, 0) * totalGuests)],
            [s(isEn ? 'Selected Activities' : 'Điểm vui chơi đã chọn (× khách)'), s(names.play), f(`'${names.play}'!H${playTotalRow}*${totalGuests}`, playPlaces.filter(p => p.selected).reduce((a, p) => a + p.priceVnd, 0) * totalGuests)],
            [s(isEn ? 'Selected Subtotal (Live)' : 'Tổng theo các mục đã tick chọn', true), s(''), f('SUM(C7:C9)', undefined, true)],
            [s(isEn ? 'Full Trip Budget Estimate' : 'Tổng dự trù toàn chuyến (gồm vé bay)', true), s(names.budget), f(`'${names.budget}'!B${budgetTotalRowNum}`, plan.budget.totalVnd, true)],
            [s(isEn ? 'Per Traveler Estimate' : 'Bình quân / khách', true), s(names.budget), f(`ROUND(C11/${totalGuests},0)`, Math.round(plan.budget.totalVnd / totalGuests), true)],
            [s(''), s(''), s('')],
            [s(isEn ? 'Google Sheets Tip' : 'Mẹo dùng trong Google Sheets', true), s(isEn ? 'Select column A on Dining/Activities/Hotels -> Insert -> Checkbox to toggle live totals!' : 'Bôi đen cột A ở các sheet Ăn uống / Vui chơi / Khách sạn -> Chèn (Insert) -> Hộp kiểm (Checkbox) để tick chọn và tự cộng tổng!'), s('')]
        ]
    };

    return buildXlsxWorkbook([summarySheet, daySheet, budgetSheet, foodSheet, playSheet, hotelSheet]);
}
