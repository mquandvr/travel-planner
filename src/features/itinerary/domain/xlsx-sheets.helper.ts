import { getCopyableLocalAddress, getDisplayAddress, getLocalPlaceName } from '../../../common';
import type { LangCode, TripPlace, TripPlan } from '../../../core';
import { formatLunarDayBadge } from './lunar-calendar.helper';
import { buildLuggageConstraintAdvisory, buildSmartPackingList } from './packing-advisor.helper';
import { buildSmartCountdownChecklist, formatShortDueDate } from './pre-trip-checklist.helper';
import type { CellStyleHint, CellValue, XlsxSheet } from './xlsx-writer';

export { buildGoldBudgetSheet } from './xlsx-budget-sheet.helper';

const s = (value: string, isBold = false, style?: CellStyleHint): CellValue => ({ type: 'string', value, isBold, ...(style ? { style } : {}) });
const n = (value: number, isBold = false): CellValue => ({ type: 'number', value, isBold });
const b = (isChecked: boolean): CellValue => ({ type: 'boolean', value: isChecked });
const f = (formula: string, value?: number, isBold = false): CellValue => ({ type: 'formula', formula, value, isBold });

export function buildGoldDayByDaySheet(plan: TripPlan, sheetName: string, lang: LangCode): XlsxSheet {
    const isEn = lang === 'en';
    const header = (isEn
        ? ['Done (☑)', 'Day', 'Date', 'Lunar Date', 'City', 'Time', 'Place', 'Activity / Detail', 'Open Hours / Rules', 'Transport', 'Distance (km)', 'Est. Cost / Pax (VND)', 'Crowd & Saving Tips']
        : ['Đã đi (☑)', 'Ngày', 'Lịch ngày', 'Âm lịch', 'Thành phố', 'Khung giờ', 'Địa điểm', 'Hoạt động chi tiết', 'Giờ mở cửa / Quy định', 'Di chuyển', 'Quãng đường (km)', 'Chi phí / người (VND)', 'Mẹo né đông & tiết kiệm']
    ).map(v => s(v, true, 'header'));

    const rows: CellValue[][] = [];
    let totalKm = 0;
    let totalCost = 0;
    for (const day of plan.itinerary) {
        const lunar = day.lunarLabel || formatLunarDayBadge(day.date, lang);
        const dayCity = day.city || plan.request.destination;
        for (const blk of day.blocks) {
            const distKm = blk.distanceKm || 0;
            const costVnd = blk.estimatedCostVnd || 0;
            totalKm += distKm;
            totalCost += costVnd;
            const hoursAndRules = [blk.openHours, blk.lastEntry ? `${isEn ? 'Last entry' : 'Nhận cuối'} ${blk.lastEntry}` : '', blk.bookingRule].filter(Boolean).join(' · ');
            const timeRange = blk.startTime && blk.endTime ? `${blk.startTime}–${blk.endTime}` : (blk.time || '');
            rows.push([
                b(false), n(day.day), s(day.date), s(lunar), s(dayCity), s(timeRange),
                s(blk.place), s(blk.dishOrActivity || blk.detail), s(hoursAndRules),
                s(blk.transport || ''), n(distKm), n(costVnd), s(blk.crowdTips || blk.tip || '')
            ]);
        }
    }
    const hasRows = rows.length > 0;
    const last = rows.length + 1;
    return {
        name: sheetName,
        freezeRow: 1,
        colWidths: [12, 7, 12, 14, 16, 14, 28, 34, 28, 24, 12, 18, 36],
        checkboxRanges: hasRows ? [`A2:A${last}`] : undefined,
        rows: [
            header,
            ...rows,
            [
                s(isEn ? 'TOTAL' : 'TỔNG CỘNG', true),
                s('', true), s('', true), s('', true), s('', true), s('', true),
                s('', true), s('', true), s('', true), s('', true),
                hasRows ? f(`SUM(K2:K${last})`, Math.round(totalKm * 10) / 10, true) : n(0, true),
                hasRows ? f(`SUM(L2:L${last})`, totalCost, true) : n(0, true),
                s('', true)
            ]
        ]
    };
}

export function buildGoldDiningSheet(
    places: TripPlace[],
    sheetName: string,
    budgetSheetName: string,
    cnyRate: number,
    lang: LangCode
): XlsxSheet {
    const isEn = lang === 'en';
    const header = (isEn
        ? ['Select (☑)', 'City / Area', 'Restaurant Name', 'Native Name (Amap)', 'Bilingual Address (EN & Local)', 'Signature Dishes', 'Open Hours', 'Cost / Pax (VND)', 'Tips']
        : ['Chọn (☑)', 'Khu vực', 'Tên quán', 'Tên bản địa (Amap)', 'Địa chỉ song ngữ (Anh & Bản địa)', 'Món đặc sản nên gọi', 'Giờ mở cửa', 'Chi phí / người (VND)', 'Ghi chú / Mẹo']
    ).map(v => s(v, true, 'header'));

    const rows: CellValue[][] = places.map(p => {
        const areaText = [p.city, p.area].filter(Boolean).join(' · ');
        const localName = getLocalPlaceName({ name: p.name, localName: p.localName });
        const enAddr = getDisplayAddress({ address: p.address, addressEn: p.addressEn, addressVi: p.addressVi, area: p.area, bilingual: p.bilingual }, isEn ? 'en' : 'vi');
        const localAddr = p.addressLocal || getCopyableLocalAddress({ name: p.name, localName: p.localName, addressLocal: p.addressLocal });
        const biAddr = localAddr && localAddr !== enAddr ? `${enAddr}\n${localAddr}` : enAddr;
        const costCell: CellValue = typeof p.priceCny === 'number' && p.priceCny > 0
            ? f(`${p.priceCny}*'${budgetSheetName}'!$C$2`, Math.round(p.priceCny * cnyRate))
            : n(p.priceVnd || 0);
        return [
            b(Boolean(p.selected)), s(areaText), s(p.name), s(localName), s(biAddr),
            s(Array.isArray(p.signatureItems) && p.signatureItems.length > 0 ? p.signatureItems.join(', ') : p.highlight),
            s(p.openHours || ''), costCell, s(p.crowdTips || p.transportHint || '')
        ];
    });

    const hasRows = rows.length > 0;
    const last = rows.length + 1;
    const selectedSum = places.filter(p => p.selected).reduce((acc, p) => acc + (p.priceVnd || 0), 0);
    return {
        name: sheetName,
        freezeRow: 1,
        colWidths: [12, 18, 28, 24, 38, 34, 18, 18, 34],
        checkboxRanges: hasRows ? [`A2:A${last}`] : undefined,
        rows: [
            header,
            ...rows,
            [
                s(isEn ? 'TOTAL SELECTED' : 'TỔNG ĐÃ CHỌN', true),
                hasRows ? f(`COUNTIF(A2:A${last},TRUE)`, places.filter(p => p.selected).length, true) : n(0, true),
                s('', true), s('', true), s('', true), s('', true), s('', true),
                hasRows ? f(`SUMIF(A2:A${last},TRUE,H2:H${last})`, selectedSum, true) : n(0, true),
                s('', true)
            ]
        ]
    };
}

export function buildGoldChecklistSheet(plan: TripPlan, sheetName: string, lang: LangCode): XlsxSheet {
    const isEn = lang === 'en';
    const items = buildSmartCountdownChecklist(plan, lang);
    const header = (isEn
        ? ['Done (☑)', 'Timeline Milestone', 'Action / Rule', 'Priority', 'Channel', 'Status']
        : ['Xong (☑)', 'Mốc thời gian', 'Nội dung cần làm / Lưu ý', 'Ưu tiên', 'Kênh thực hiện', 'Trạng thái']
    ).map(v => s(v, true, 'header'));

    const rows: CellValue[][] = items.map(it => {
        const milestone = typeof it.dueOffsetDays === 'number'
            ? (it.dueOffsetDays === 0 ? (isEn ? 'On-site' : 'Tại chỗ') : `T-${it.dueOffsetDays}${it.dueDate ? ` (${formatShortDueDate(it.dueDate)})` : ''}`)
            : (isEn ? 'Pre-trip' : 'Trước chuyến đi');
        const pri = it.priority === 'critical' ? (isEn ? 'Critical' : 'Rất cao') : it.priority === 'high' ? (isEn ? 'High' : 'Cao') : (isEn ? 'Tip' : 'Mẹo hay');
        return [
            b(Boolean(it.done)), s(milestone), s(it.text),
            s(pri, it.priority === 'critical', it.priority === 'critical' ? 'highlight' : undefined),
            s(it.channel || ''), s(it.done ? (isEn ? 'Done' : 'Đã xong') : (isEn ? 'Pending' : 'Chưa xong'))
        ];
    });
    const last = rows.length + 1;
    return {
        name: sheetName,
        freezeRow: 1,
        colWidths: [10, 18, 52, 12, 24, 14],
        checkboxRanges: rows.length > 0 ? [`A2:A${last}`] : undefined,
        rows: [header, ...rows]
    };
}

export function buildGoldPackingSheet(plan: TripPlan, sheetName: string, lang: LangCode): XlsxSheet {
    const isEn = lang === 'en';
    const advisory = buildLuggageConstraintAdvisory(plan, lang);
    const items = buildSmartPackingList(plan, lang);
    const bannerRow: CellValue[] = [
        s(`${advisory.airlineSummary}${advisory.railSummary ? ` | ${advisory.railSummary}` : ''}`, true, 'section'),
        s('', true, 'section'), s('', true, 'section'), s('', true, 'section'), s('', true, 'section'), s('', true, 'section')
    ];
    const header = (isEn
        ? ['Packed (☑)', 'Group', 'Suggested Item', 'Qty', 'Luggage Zone', 'Notes & Rules']
        : ['Đã xếp (☑)', 'Nhóm đồ', 'Vật dụng gợi ý', 'Số lượng', 'Vị trí hành lý', 'Ghi chú / Quy định']
    ).map(v => s(v, true, 'header'));

    const rows: CellValue[][] = items.map(it => [
        b(Boolean(it.packed)), s(it.group), s(it.label), s(it.qty),
        s(it.luggageZone === 'carry_on' ? (isEn ? 'Carry-on ONLY' : 'Xách tay') : it.luggageZone === 'checked' ? (isEn ? 'Checked' : 'Ký gửi') : (isEn ? 'Either' : 'Linh hoạt')),
        s(it.note || '')
    ]);
    const last = rows.length + 2;
    return {
        name: sheetName,
        freezeRow: 2,
        colWidths: [12, 16, 36, 14, 16, 44],
        checkboxRanges: [`A3:A${last}`],
        rows: [bannerRow, header, ...rows]
    };
}
