import type { LangCode, TripPlace, TripPlan } from '../../../core';
import { buildXlsxWorkbook, type CellValue, type XlsxSheet } from './xlsx-writer';

const s = (value: string, bold = false): CellValue => ({ type: 'string', value, bold });
const n = (value: number, bold = false): CellValue => ({ type: 'number', value, bold });
const b = (value: boolean): CellValue => ({ type: 'boolean', value });
const f = (formula: string, value?: number, bold = false): CellValue => ({ type: 'formula', formula, value, bold });

function buildPlacesSheet(
    sheetName: string,
    places: TripPlace[],
    isEn: boolean
): XlsxSheet {
    const header = isEn
        ? ['Select (TRUE/FALSE)', 'Day', 'Name', 'Area', 'Address', 'Open Hours', 'Signature (Top Voted)', 'Est. Cost (VND)', 'Price Note', 'Transport'].map(v => s(v, true))
        : ['Chọn (TRUE/FALSE)', 'Ngày', 'Tên địa điểm', 'Khu vực', 'Địa chỉ', 'Giờ mở cửa', 'Món / Điểm Signature', 'Chi phí dự kiến (VND)', 'Ghi chú giá', 'Di chuyển'].map(v => s(v, true));

    const dataRows: CellValue[][] = places.map(p => [
        b(Boolean(p.selected)),
        n(p.day || 1),
        s(p.name),
        s(p.area),
        s(p.address),
        s(p.openHours || ''),
        s(Array.isArray(p.signatureItems) && p.signatureItems.length > 0 ? p.signatureItems.join(', ') : p.highlight),
        n(p.priceVnd || 0),
        s(p.priceNote || ''),
        s(p.transportHint || '')
    ]);

    const lastRow = Math.max(2, dataRows.length + 1);
    const selectedSum = places.filter(p => p.selected).reduce((acc, p) => acc + (p.priceVnd || 0), 0);
    const totalRow: CellValue[] = [
        s(isEn ? 'TOTAL SELECTED' : 'TỔNG ĐÃ CHỌN', true),
        f(`COUNTIF(A2:A${lastRow},TRUE)`, places.filter(p => p.selected).length, true),
        s('', true), s('', true), s('', true), s('', true), s('', true),
        f(`SUMIF(A2:A${lastRow},TRUE,H2:H${lastRow})`, selectedSum, true),
        s('', true), s('', true)
    ];

    return {
        name: sheetName,
        colWidths: [18, 8, 28, 16, 30, 16, 38, 18, 22, 26],
        rows: [header, ...dataRows, totalRow]
    };
}

function buildHotelsSheet(plan: TripPlan, sheetName: string, isEn: boolean): XlsxSheet {
    const header = isEn
        ? ['Select (TRUE/FALSE)', 'Hotel Name', 'Stars', 'Area', 'Rating', 'Room Type', 'Bidet Sprayer', 'Bidet Note', 'Nightly (VND)', 'Total Stay (VND)', 'Amenities', 'Trip.com Link'].map(v => s(v, true))
        : ['Chọn (TRUE/FALSE)', 'Tên khách sạn', 'Hạng sao', 'Khu vực', 'Đánh giá', 'Hạng phòng', 'Có vòi xịt', 'Ghi chú vòi xịt', 'Giá / đêm (VND)', 'Tổng lưu trú (VND)', 'Tiện ích cung cấp', 'Link Trip.com'].map(v => s(v, true));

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

    const lastRow = Math.max(2, dataRows.length + 1);
    const selectedTotal = plan.hotels.filter(h => h.selected).reduce((acc, h) => acc + (h.totalEstimatedVnd || 0), 0);
    const totalRow: CellValue[] = [
        s(isEn ? 'TOTAL SELECTED' : 'TỔNG KS ĐÃ CHỌN', true),
        f(`COUNTIF(A2:A${lastRow},TRUE)`, plan.hotels.filter(h => h.selected).length, true),
        s('', true), s('', true), s('', true), s('', true), s('', true), s('', true), s('', true),
        f(`SUMIF(A2:A${lastRow},TRUE,J2:J${lastRow})`, selectedTotal, true),
        s('', true), s('', true)
    ];

    return {
        name: sheetName,
        colWidths: [18, 28, 10, 18, 12, 26, 12, 28, 16, 18, 36, 30],
        rows: [header, ...dataRows, totalRow]
    };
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

    // 1. Day-by-Day sheet
    const dayHeader = isEn
        ? ['Done (TRUE/FALSE)', 'Day', 'Date', 'Time', 'Period', 'Category', 'Place', 'Eat / Do', 'Address', 'Transport', 'Distance (km)', 'Est. Cost (VND)'].map(v => s(v, true))
        : ['Đã đi (TRUE/FALSE)', 'Ngày', 'Lịch ngày', 'Giờ', 'Buổi', 'Loại', 'Địa điểm', 'Ăn gì / Chơi gì', 'Địa chỉ', 'Di chuyển', 'Quãng đường (km)', 'Chi phí dự kiến (VND)'].map(v => s(v, true));

    const dayRows: CellValue[][] = [];
    for (const day of plan.itinerary) {
        for (const blk of day.blocks) {
            dayRows.push([
                b(false),
                n(day.day),
                s(day.date),
                s(blk.time),
                s(blk.period),
                s(blk.category || ''),
                s(blk.place),
                s(blk.dishOrActivity || blk.detail),
                s(blk.address || ''),
                s(blk.transport || ''),
                n(blk.distanceKm || 0),
                n(blk.estimatedCostVnd || 0)
            ]);
        }
    }
    const dayLast = Math.max(2, dayRows.length + 1);
    const totalDayCost = dayRows.reduce((acc, r) => acc + (r[11].type === 'number' ? r[11].value : 0), 0);
    const totalDayKm = dayRows.reduce((acc, r) => acc + (r[10].type === 'number' ? r[10].value : 0), 0);
    const daySheet: XlsxSheet = {
        name: names.days,
        colWidths: [16, 8, 13, 8, 10, 12, 26, 36, 28, 28, 14, 18],
        rows: [
            dayHeader,
            ...dayRows,
            [
                s(isEn ? 'TOTAL' : 'TỔNG CỘNG', true),
                s('', true), s('', true), s('', true), s('', true), s('', true), s('', true), s('', true), s('', true), s('', true),
                f(`SUM(K2:K${dayLast})`, Math.round(totalDayKm * 10) / 10, true),
                f(`SUM(L2:L${dayLast})`, totalDayCost, true)
            ]
        ]
    };

    // 2. Budget sheet
    const budgetHeader = isEn
        ? ['Category', 'Estimated (VND)', 'Actual (VND)', 'Difference (VND)'].map(v => s(v, true))
        : ['Hạng mục chi phí', 'Dự kiến (VND)', 'Thực tế (VND)', 'Chênh lệch (VND)'].map(v => s(v, true));
    const budgetRows: CellValue[][] = plan.budget.items.map((item, i) => {
        const rNum = i + 2;
        return [s(item.label), n(item.amountVnd), n(0), f(`B${rNum}-C${rNum}`, item.amountVnd)];
    });
    const bLast = Math.max(2, budgetRows.length + 1);
    const budgetTotalRowNum = bLast + 1;
    const budgetSheet: XlsxSheet = {
        name: names.budget,
        colWidths: [32, 20, 20, 20],
        rows: [
            budgetHeader,
            ...budgetRows,
            [
                s(isEn ? 'ESTIMATED TOTAL' : 'TỔNG CỘNG DỰ KIẾN', true),
                f(`SUM(B2:B${bLast})`, plan.budget.totalVnd, true),
                f(`SUM(C2:C${bLast})`, 0, true),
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

    // 3. Place & Hotel sheets
    const foodSheet = buildPlacesSheet(names.food, foodPlaces, isEn);
    const playSheet = buildPlacesSheet(names.play, playPlaces, isEn);
    const hotelSheet = buildHotelsSheet(plan, names.hotels, isEn);

    const foodTotalRow = foodSheet.rows.length;
    const playTotalRow = playSheet.rows.length;
    const hotelTotalRow = hotelSheet.rows.length;

    // 4. Summary (Tổng quan) sheet with live cross-sheet formulas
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
