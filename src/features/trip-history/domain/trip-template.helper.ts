import type { LangCode } from '../../../core';
import { buildXlsxWorkbook, type CellValue, type XlsxSheet } from '../../itinerary';

export interface TemplateSheetSpec {
    name: string;
    rows: string[][];
}

export function buildTemplateSheets(lang: LangCode = 'vi'): TemplateSheetSpec[] {
    const isEn = lang === 'en';
    const itineraryRows = isEn
        ? [
            ['Date / Lunar', 'City', 'Time Slot', 'Activity & Place', 'Transit', 'Opening Hours / Rules', 'Est. Cost / pax (VND)', 'Crowd / Saving Tips'],
            ['# Guide: dd/MM (Weekday) + Lunar', 'City or A -> B', 'HH:mm - HH:mm', 'Place name & highlight', 'Metro / HSR / Walk', 'HH:mm-HH:mm or note', 'e.g. 270.000 d or Free', 'Practical tips'],
            ['07/02 (Sun)\nLunar Day 2', 'Shanghai', '08:00 - 09:30', "Jing'an Temple", 'Metro Line 2', '07:30-17:00', '194.000 d', 'Arrive early morning to avoid tour groups.'],
            ['07/02 (Sun)\nLunar Day 2', 'Shanghai -> Suzhou', '12:00 - 13:35', 'Arrive Hongqiao 12:00 -> HSR to Suzhou (13:09-13:35)', 'HSR G-train (26m)', 'Passport security 1h early', '380.106 d / 2 tickets', 'Gates close 5 min before departure.'],
            ['07/02 (Sun)\nLunar Day 2', 'Suzhou', '14:20 - 16:15', "Humble Administrator's Garden", 'DiDi 10m', '07:30-17:00, last entry 16:30', '271.000 d', 'Book with passport 1-7 days ahead.']
        ]
        : [
            ['Ngày / Âm lịch', 'Thành phố', 'Khung giờ', 'Hoạt động & địa điểm', 'Di chuyển', 'Giờ mở cửa / quy định', 'Chi phí tham khảo / người', 'Mẹo né đông & tiết kiệm'],
            ['# Hướng dẫn: dd/MM + Âm lịch', 'Thành phố hoặc A → B', 'HH:mm – HH:mm', 'Tên địa điểm & hoạt động', 'Metro / Tàu G / Đi bộ', 'HH:mm–HH:mm hoặc ghi chú', 'VD: ~271.000 đ hoặc Miễn phí', 'Mẹo thực chiến'],
            ['07/02 (CN)\nMùng 2 Tết', 'Thượng Hải', '08:00 – 09:30', 'Chùa Tĩnh An (Jing\'an Temple)', 'Metro Line 2', '07:30–17:00', '~194.000 đ/người', 'Đi sáng sớm Mùng 2 Tết rất thanh tịnh.'],
            ['07/02 (CN)\nMùng 2 Tết', 'Thượng Hải → Tô Châu', '12:00 – 13:35', 'CÓ MẶT GA HỒNG KIỀU 12:00 → Tàu Hồng Kiều → Tô Châu (13:09–13:35)', 'Tàu cao tốc G (26p)', 'An ninh hộ chiếu trước 1 tiếng', '380.106 đ / 2 vé tàu', 'Gate đóng trước giờ tàu chạy 5 phút.'],
            ['07/02 (CN)\nMùng 2 Tết', 'Tô Châu', '14:20 – 16:15', 'Chuyết Chính Viên (Humble Administrator\'s Garden)', 'DiDi ~10p', '07:30–17:00, nhận cuối 16:30', '~271.000 đ/người', 'Đặt vé thực danh bằng hộ chiếu trước 1–7 ngày.']
        ];

    const diningRows = isEn
        ? [
            ['Area', 'Restaurant Name', 'Local Name (CJK)', 'Address (EN & Local)', 'Signature Dishes', 'Opening Hours', 'Cost / pax (VND)', 'Notes / Tips'],
            ['Suzhou (Gusu)', 'Songhelou Restaurant', '松鹤楼菜馆(太监弄店)', 'No. 72 Taijian Lane, Guanqian St\n江苏省苏州市平江区太监弄72号', 'Squirrel-shaped Mandarin Fish', '10:30-14:00, 17:00-21:00', '503.000 d', 'Copy local Chinese name for Amap/DiDi.'],
            ['Shanghai (Huangpu)', 'Jia Jia Tang Bao', '佳家汤包(黄河路店)', 'No. 90 Huanghe Rd, Huangpu\n上海市黄浦区黄河路90号', 'Crab Roe Soup Dumplings', '09:00-20:30', '162.000 d', 'Alipay / WeChat Pay / Cash only.']
        ]
        : [
            ['Khu vực', 'Tên quán', 'Tên tiếng Trung', 'Địa chỉ (tiếng Anh & tiếng Trung)', 'Món đặc sản nên gọi', 'Giờ mở cửa', 'Chi phí / người (VND)', 'Ghi chú / Mẹo'],
            ['Tô Châu (Quan Tiền)', 'Songhelou Restaurant', '松鹤楼菜馆(太监弄店)', 'No. 72 Taijian Lane, Guanqian St\n江苏省苏州市平江区太监弄72号', 'Cá quế hình sóc (松鼠桂鱼), tôm sông', '10:30–14:00, 17:00–21:00', '503.303 đ', 'Dùng tên tiếng Trung dán vào Amap/DiDi.'],
            ['Thượng Hải (People\'s Sq)', 'Jia Jia Tang Bao', '佳家汤包(黄河路店)', 'No. 90 Huanghe Rd, Huangpu District\n上海市黄浦区黄河路90号', 'Tiểu long bao gạch cua (蟹粉汤包)', '09:00–20:30', '162.606 đ', 'Chỉ nhận Alipay / WeChat Pay / tiền mặt.']
        ];

    const budgetRows = isEn
        ? [
            ['Exchange Rates:', '1 CNY =', '3871.56', '1 USD =', '25971', 'Auto-converted to VND', ''],
            ['A. BOOKED / PAID / PENDING (VND)', '', '', '', '', '', ''],
            ['Item', 'Status', 'Total Amount (VND)', 'Per Person (VND)', 'Source', 'Conversion Note', 'Ticket Status'],
            ['Round-trip Flight + 3N Shanghai Hotel Combo', 'Booked', '32000000', '16000000', 'Booking voucher', '16,000,000 x 2 pax', 'Confirmed'],
            ['HSR: Hongqiao -> Suzhou (07/02)', 'Requested', '380106', '190053', 'Trip.com', 'VND displayed', 'Opens T-15'],
            ['B. ESTIMATED REMAINING (VND)', '', '', '', '', '', ''],
            ['Item', 'Min (VND)', 'Max (VND)', 'Average (VND)', 'Avg / pax', 'Notes', 'Status'],
            ['Hotel 1N Suzhou', '1550000', '2500000', '2000000', '1000000', 'Peak holiday estimate', 'Estimated']
        ]
        : [
            ['Tỷ giá tham khảo:', '1 CNY =', '3871.56', '1 USD =', '25971', 'Tự động quy đổi sang VND', ''],
            ['A. CHI PHÍ ĐÃ ĐẶT / ĐÃ THANH TOÁN / CHỜ XUẤT VÉ (VND)', '', '', '', '', '', ''],
            ['Hạng mục', 'Trạng thái', 'Số tiền (2 người, VND)', 'Chi phí / người (VND)', 'Nguồn / Hồ sơ', 'Ghi chú quy đổi', 'Tình trạng vé'],
            ['Vé máy bay khứ hồi + 3 đêm KS Thượng Hải', 'Đã đặt', '32.000.000 đ', '16.000.000 đ', 'Combo đã đặt', '16.000.000 đ × 2 người', 'Đã có vé & voucher'],
            ['Tàu cao tốc: Hồng Kiều → Tô Châu (07/02)', 'Đã gửi yêu cầu', '380.106 đ', '190.053 đ', 'Trip.com', 'Giá VND trên app', 'Chờ xuất vé T-15'],
            ['B. CHI PHÍ DỰ TRÙ CÒN LẠI (VND)', '', '', '', '', '', ''],
            ['Hạng mục', 'Tối thiểu (VND)', 'Tối đa (VND)', 'Bình quân (VND)', 'TB / người (VND)', 'Chi tiết tính toán', 'Trạng thái'],
            ['Khách sạn 1 đêm Tô Châu', '1.550.000 đ', '2.500.000 đ', '2.000.000 đ', '1.000.000 đ', 'Ước tính dịp Tết', 'Dự kiến']
        ];

    const checklistRows = isEn
        ? [
            ['Timeline', 'Item', 'Action / Notes', 'Priority', 'Channel', 'Status'],
            ['Before 15 days (T-15)', 'High-Speed Rail tickets', 'Verify Trip.com / 12306 ticket issuance.', 'Critical', 'Trip.com / 12306', 'Pending'],
            ['Before 7 days (T-7)', "Humble Administrator's Garden", 'Reserve real-name passport ticket for afternoon slot.', 'High', 'WeChat / Trip.com', 'Todo']
        ]
        : [
            ['Mốc thời gian', 'Hạng mục', 'Nội dung cần làm / Lưu ý', 'Mức ưu tiên', 'Kênh thực hiện', 'Trạng thái'],
            ['Trước 15 ngày (T-15)', 'Vé tàu cao tốc', 'Kiểm tra app Trip.com xác nhận đã xuất vé.', 'Rất cao', 'Trip.com / 12306', 'Chờ xuất vé'],
            ['Trước 7 ngày (T-7)', 'Chuyết Chính Viên', 'Đặt vé thực danh bằng hộ chiếu cho slot chiều.', 'Cao', 'WeChat / Trip.com', 'Chưa xong']
        ];

    const packingRows = isEn
        ? [
            ['Group', 'Recommended Item', 'Qty (1 pax)', 'Importance', 'Usage / Rules'],
            ['Thermal Wear', 'Heattech thermal inner layer', '3-4 sets', 'Required', 'Winter temperatures -2C to 11C.'],
            ['Electronics', 'Powerbank 10,000-20,000 mAh', '1-2 units', 'Required', 'CARRY-ON ONLY (prohibited in checked luggage).']
        ]
        : [
            ['Nhóm đồ', 'Vật dụng gợi ý', 'Số lượng (1 người)', 'Mức cần thiết', 'Ghi chú sử dụng / quy định'],
            ['Trang phục giữ nhiệt', 'Áo giữ nhiệt (Heattech lớp trong)', '3–4 bộ', 'Bắt buộc', 'Nhiệt độ mùa đông -2°C đến 11°C.'],
            ['Thiết bị điện tử', 'Sạc dự phòng 10.000–20.000 mAh', '1–2 cái', 'Bắt buộc', 'Để HÀNH LÝ XÁCH TAY (cấm ký gửi!).']
        ];

    return [
        { name: '1_LichTrinh', rows: itineraryRows },
        { name: '2_QuanAn_DiaDiem', rows: diningRows },
        { name: '3_ChiPhi_TyGia', rows: budgetRows },
        { name: '4_Checklist', rows: checklistRows },
        { name: '5_HanhLy', rows: packingRows }
    ];
}

function escapeCsvCell(val: string): string {
    if (/[",\r\n]/.test(val)) return `"${val.replace(/"/g, '""')}"`;
    return val;
}

export function buildTemplateCsvUtf8Bom(lang: LangCode = 'vi'): string {
    const sheets = buildTemplateSheets(lang);
    const lines: string[] = [];
    for (const sheet of sheets) {
        lines.push(escapeCsvCell(`### ${sheet.name}`));
        for (const row of sheet.rows) {
            lines.push(row.map(escapeCsvCell).join(','));
        }
        lines.push('');
    }
    return `\uFEFF${lines.join('\r\n')}`;
}

export function buildTemplateXlsxBytes(lang: LangCode = 'vi'): Uint8Array {
    const sheets: XlsxSheet[] = buildTemplateSheets(lang).map(spec => ({
        name: spec.name,
        freezeRow: 1,
        rows: spec.rows.map((row, rowIdx) => row.map((cell): CellValue => ({
            type: 'string',
            value: cell,
            isBold: rowIdx === 0,
            style: rowIdx === 0 ? 'header' : 'plain'
        })))
    }));
    return buildXlsxWorkbook(sheets);
}
