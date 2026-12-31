import type { LangCode } from '../../../core';

export interface AiItineraryPromptInput {
    origin: string;
    cities: string;
    departDate: string;
    returnDate: string;
    guests: number;
    styleNotes: string;
}

export function buildAiItineraryPrompt(input: AiItineraryPromptInput, lang: LangCode = 'vi'): string {
    const origin = String(input.origin || '').trim() || (lang === 'en' ? 'Ho Chi Minh City' : 'TP. Hồ Chí Minh');
    const cities = String(input.cities || '').trim() || (lang === 'en' ? 'Shanghai, Suzhou, Hangzhou' : 'Thượng Hải, Tô Châu, Hàng Châu');
    const depart = String(input.departDate || '').trim() || '2027-02-07';
    const ret = String(input.returnDate || '').trim() || '2027-02-13';
    const guests = Math.max(1, Math.round(Number(input.guests) || 2));
    const notes = String(input.styleNotes || '').trim()
        || (lang === 'en'
            ? 'Prioritize culture & local specialty dining, avoid tour crowds, include realistic transit buffers.'
            : 'Ưu tiên văn hóa, ẩm thực đặc sản địa phương, né đoàn tour, xếp khung giờ thực tế.');

    if (lang === 'en') {
        return [
            `Act as an expert travel planner. Create a complete, realistic trip itinerary and return ONLY a single valid UTF-8 CSV code block with 5 sections matching the exact Travel Planner Template below (no extra prose outside the code block).`,
            ``,
            `TRIP PARAMETERS:`,
            `- Origin: ${origin}`,
            `- Destination cities (in order): ${cities}`,
            `- Travel dates: ${depart} to ${ret}`,
            `- Travelers: ${guests} adults`,
            `- Style & constraints: ${notes}`,
            ``,
            `MANDATORY REAL-WORLD RULES:`,
            `1. Transit buffers: arrive at High-Speed Rail (HSR) stations ~1 hour early; arrive at international airports 3 hours early; account for 14:00 hotel check-in / luggage drop.`,
            `2. Bilingual local info: include native local names (Chinese/Japanese/Korean if applicable) and bilingual English + local addresses for Amap / DiDi / Google Maps.`,
            `3. Operational clarity: provide real opening hours & last entry, real-name passport booking rules, and crowd-avoidance tips.`,
            `4. VND Budget: separate Part A (already booked combos/flights/HSR/insurance) from Part B (estimated remaining Min/Max/Avg in VND) and include exchange rates (1 CNY, 1 USD -> VND).`,
            `5. Countdown Checklist & Packing: include T-15 / T-7 booking deadlines and temperature-aware packing with Airline (23kg) vs HSR (<=20kg, <=130cm, carry-on powerbank) constraints.`,
            ``,
            `EXACT 5-SECTION CSV FORMAT (keep exact ### headers & column order):`,
            `### 1_LichTrinh`,
            `Date / Lunar,City,Time Slot,Activity & Place,Transit,Opening Hours / Rules,Est. Cost / pax (VND),Crowd / Saving Tips`,
            ``,
            `### 2_QuanAn_DiaDiem`,
            `Area,Restaurant Name,Local Name (CJK),Address (EN & Local),Signature Dishes,Opening Hours,Cost / pax (VND),Notes / Tips`,
            ``,
            `### 3_ChiPhi_TyGia`,
            `Exchange Rates:,1 CNY =,3871.56,1 USD =,25971,Auto-converted to VND,`,
            `A. BOOKED / PAID / PENDING (VND),,,,,,`,
            `Item,Status,Total Amount (VND),Per Person (VND),Source,Conversion Note,Ticket Status`,
            `B. ESTIMATED REMAINING (VND),,,,,,`,
            `Item,Min (VND),Max (VND),Average (VND),Avg / pax,Notes,Status`,
            ``,
            `### 4_Checklist`,
            `Timeline,Item,Action / Notes,Priority,Channel,Status`,
            ``,
            `### 5_HanhLy`,
            `Group,Recommended Item,Qty (1 pax),Importance,Usage / Rules`
        ].join('\n');
    }

    return [
        `Hãy đóng vai chuyên gia lập lịch trình du lịch thực chiến. Lập kế hoạch chi tiết cho chuyến đi dưới đây và CHỈ trả về duy nhất 1 khối CSV chuẩn UTF-8 gồm đủ 5 phân đoạn đúng định dạng Template của Travel Planner (không viết văn xuôi bên ngoài khối CSV).`,
        ``,
        `THÔNG TIN CHUYẾN ĐI:`,
        `- Điểm xuất phát: ${origin}`,
        `- Các thành phố đến (theo thứ tự): ${cities}`,
        `- Thời gian: ${depart} đến ${ret}`,
        `- Số khách: ${guests} người lớn`,
        `- Phong cách & lưu ý: ${notes}`,
        ``,
        `QUY TẮC THỰC TẾ BẮT BUỘC:`,
        `1. Buffer di chuyển thực tế: ra ga tàu cao tốc trước ~1 giờ, ra sân bay quốc tế trước 3 giờ, tính khung gửi hành lý trước giờ check-in khách sạn 14:00.`,
        `2. Địa chỉ song ngữ bản địa: ghi rõ tên bản địa (tiếng Trung/Nhật/Hàn nếu đi nước ngoài) và địa chỉ song ngữ Anh + Bản địa để dán thẳng vào Amap / DiDi / Alipay.`,
        `3. Thông tin vận hành: ghi rõ giờ mở cửa, giờ nhận khách cuối (last entry), quy định đặt vé thực danh bằng hộ chiếu và mẹo né đông.`,
        `4. Ngân sách quy đổi 100% VND: tách rõ Phần A (Đã đặt / Combo / Vé tàu / Bảo hiểm) và Phần B (Dự trù Tối thiểu / Tối đa / Bình quân VND), kèm dòng tỷ giá 1 CNY, 1 USD -> VND.`,
        `5. Checklist đếm ngược & Hành lý: liệt kê mốc T-15 / T-7 đặt vé thực danh và hành lý theo nhiệt độ mùa, cảnh báo hạn mức ký gửi Máy bay (23kg) vs Tàu cao tốc (<=20kg, <=130cm, sạc dự phòng xách tay).`,
        ``,
        `ĐỊNH DẠNG CSV 5 PHÂN ĐOẠN BẮT BUỘC (giữ nguyên dòng ### và đúng thứ tự cột):`,
        `### 1_LichTrinh`,
        `Ngày / Âm lịch,Thành phố,Khung giờ,Hoạt động & địa điểm,Di chuyển,Giờ mở cửa / quy định,Chi phí tham khảo / người,Mẹo né đông & tiết kiệm`,
        ``,
        `### 2_QuanAn_DiaDiem`,
        `Khu vực,Tên quán,Tên tiếng Trung,Địa chỉ (tiếng Anh & tiếng Trung),Món đặc sản nên gọi,Giờ mở cửa,Chi phí / người (VND),Ghi chú / Mẹo`,
        ``,
        `### 3_ChiPhi_TyGia`,
        `Tỷ giá tham khảo:,1 CNY =,3871.56,1 USD =,25971,Tự động quy đổi VND,`,
        `A. CHI PHÍ ĐÃ ĐẶT / ĐÃ THANH TOÁN / CHỜ XUẤT VÉ (VND),,,,,,`,
        `Hạng mục,Trạng thái,Số tiền (2 người, VND),Chi phí / người (VND),Nguồn / Hồ sơ,Ghi chú quy đổi,Tình trạng vé`,
        `B. CHI PHÍ DỰ TRÙ CÒN LẠI (VND),,,,,,`,
        `Hạng mục,Tối thiểu (VND),Tối đa (VND),Bình quân (VND),TB / người (VND),Chi tiết tính toán,Trạng thái`,
        ``,
        `### 4_Checklist`,
        `Mốc thời gian,Hạng mục,Nội dung cần làm / Lưu ý,Mức ưu tiên,Kênh thực hiện,Trạng thái`,
        ``,
        `### 5_HanhLy`,
        `Nhóm đồ,Vật dụng gợi ý,Số lượng (1 người),Mức cần thiết,Ghi chú sử dụng / quy định`
    ].join('\n');
}
