import { buildSampleJsonSchema } from './notebook-sample-schema.helper';
import type { NotebookDetailLevel, NotebookPromptContext, NotebookScope } from './notebook-schema.types';

export { buildSampleJsonSchema };

const SCOPE_LABELS_VI: Record<NotebookScope, string> = {
    all: 'Cả 5 phần: Phương tiện (Máy bay & Tàu hỏa thường/cao tốc), Khách sạn, Quán ăn/Đặc sản/Cà phê, Điểm vui chơi/Tham quan & Tự động lập lịch trình theo ngày (3 tầng)',
    auto_itinerary: 'Tự động lập lịch trình (3 tầng): Ăn uống & vui chơi đầy đủ giờ giấc, link nguồn và ảnh WebP/640px',
    food_play: 'Chỉ bổ sung Món ăn (Quán ăn/Đặc sản/Cà phê), Điểm vui chơi/Tham quan & tự xếp lịch trình 3 tầng',
    flights: 'Chỉ phần Phương tiện xuyên tỉnh (Máy bay & Tàu hỏa thường/cao tốc chiều đi & chiều về)',
    hotels: 'Chỉ phần Khách sạn / Lưu trú',
    foods: 'Chỉ phần Món ăn / Quán ăn / Đặc sản / Cà phê địa phương',
    activities: 'Chỉ phần Điểm vui chơi / Tham quan / Bảo tàng / Văn hóa'
};

const SCOPE_LABELS_EN: Record<NotebookScope, string> = {
    all: 'All 5 sections: Main Transport (Flights & Regular/High-Speed Trains), Hotels, Dining/Specialty/Cafes, Attractions/Activities & Auto-Planned Daily Itinerary (3-tier)',
    auto_itinerary: 'Auto-plan Itinerary (3-tier): Complete daily schedule with times, source links & WebP/640px images',
    food_play: 'Food & Play only: Dining/Specialties/Cafes, Attractions/Activities & 3-tier auto-scheduled itinerary',
    flights: 'Inter-provincial Transport only (Flights & Regular/High-Speed Trains outbound & return)',
    hotels: 'Hotels / Accommodations only',
    foods: 'Food / Restaurants / Local Specialties / Cafes only',
    activities: 'Attractions / Museums / Parks / Cultural Experiences only'
};

const SCOPE_TARGETS_VI: Record<NotebookScope, string> = {
    all: '6–10 chuyến bay + 4–8 chuyến tàu hỏa thường/cao tốc (đi & về), 8–12 khách sạn, 10–15 quán ăn/đặc sản/cà phê, 10–15 điểm vui chơi/tham quan & lịch trình đầy đủ từng ngày',
    auto_itinerary: 'Tự động xếp đủ mọi ngày (3–4 điểm/ngày thong thả, 5–6 điểm/ngày cân bằng, hoặc 7+ điểm/ngày khám phá dày) kèm giờ giấc chi tiết',
    food_play: '10–15 quán ăn đặc sản/bình dân/cà phê, 10–15 điểm tham quan/vui chơi/văn hóa nổi bật & phân bổ lịch trình theo ngày',
    flights: '6–10 chuyến bay & 4–8 chuyến tàu hỏa xuyên tỉnh (VNR SE1–SE22, TN1/TN2 và tàu cao tốc 300–350 km/h G/D-series, Shinkansen, KTX) đi & về',
    hotels: '8–12 khách sạn/resort/căn hộ đa dạng hạng sao (3★–5★) và khu vực',
    foods: '10–15 quán ăn đặc sản, quán ăn bình dân, nhà hàng và cà phê/tráng miệng nổi bật',
    activities: '10–15 điểm tham quan, khu vui chơi, bảo tàng, công viên và trải nghiệm văn hóa/check-in'
};

const AUTO_ITINERARY_SCOPES = new Set<NotebookScope>(['all', 'auto_itinerary', 'food_play']);

const DETAIL_RULES_VI: Record<NotebookDetailLevel, string> = {
    lite: 'Chế độ GỌN NHẸ (Lite): giữ đủ khóa lõi (tên, địa chỉ, lat/lng, giá, giờ mở cửa, durationMin, recommendedPeriod) + 1–2 URL ảnh định dạng web nhẹ (.webp, .avif hoặc thumbnail Wikimedia 640px).',
    full: 'Chế độ ĐẦY ĐỦ (Full): đầy đủ song ngữ vi/en, mô tả, amenities, signature & signatureItems, rating (thang 5.0), transportHint, chi tiết tàu hỏa và 3–5 URL ảnh tối ưu web (.webp, .avif hoặc thumbnail Wikimedia 640px).',
    budget: 'Chế độ TIẾT KIỆM (Budget): ưu tiên các lựa chọn bình dân, miễn phí hoặc giá tốt (quán địa phương, vé tham quan thấp/miễn phí, khách sạn 2★–3★ sạch đẹp) + 1–3 URL ảnh nhẹ (.webp/.avif/640px).'
};

const DETAIL_RULES_EN: Record<NotebookDetailLevel, string> = {
    lite: 'LITE mode: core fields (name, address, lat/lng, price, opening hours, durationMin, recommendedPeriod) + 1–2 lightweight web image URLs (.webp, .avif, or Wikimedia 640px thumbnail).',
    full: 'FULL mode: complete VI/EN bilingual fields, description, amenities, signature & signatureItems, rating (out of 5.0), transportHint, detailed train records, and 3–5 web-optimized image URLs (.webp, .avif, or Wikimedia 640px thumbnail).',
    budget: 'BUDGET mode: prioritize affordable, local-value, and free options (street food, free/low-fee sights, clean value stays) + 1–3 lightweight image URLs (.webp/.avif/640px).'
};

export function buildResearchPrompt(ctx: NotebookPromptContext): string {
    const guests = Math.max(1, ctx.adults + ctx.children);
    const detailLevel: NotebookDetailLevel = ctx.detailLevel || 'full';
    const scopeLabel = ctx.lang === 'en' ? SCOPE_LABELS_EN[ctx.scope] : SCOPE_LABELS_VI[ctx.scope];
    const detailRule = ctx.lang === 'en' ? DETAIL_RULES_EN[detailLevel] : DETAIL_RULES_VI[detailLevel];
    const targetNote = SCOPE_TARGETS_VI[ctx.scope];

    const hasAutoItinerary = AUTO_ITINERARY_SCOPES.has(ctx.scope);
    const tierAndScheduleBlock = hasAutoItinerary ? [
        ``,
        `QUY TẮC XỬ LÝ NGUỒN DỮ LIỆU 3 TẦNG (BẮT BUỘC):`,
        `1. **Tầng 1 — Ưu tiên nguồn đã nạp trong NotebookLM:** Trích xuất toàn bộ địa điểm ăn uống (\`foods\`), vui chơi (\`activities\`), khách sạn (\`hotels\`), chuyến bay (\`flights\`) và tàu hỏa (\`trains\`) có trong tài liệu hiện tại.`,
        `2. **Tầng 2 — Trích xuất từ Link / Ảnh người dùng cung cấp:** Nếu nguồn nạp vào chỉ có đường dẫn URL (Google Maps, OpenStreetMap, Wikipedia, bài review) hoặc tệp/link ảnh địa điểm, hãy xác định tên địa điểm, tọa độ (\`lat\`, \`lng\`), giờ mở cửa và thông tin liên quan để đưa vào lịch trình.`,
        `3. **Tầng 3 — Tự động tìm kiếm bổ sung nếu thiếu dữ liệu:** Nếu Notebook chưa đủ điểm cho đủ ${ctx.days} ngày, hãy chủ động tìm thêm các quán ăn đặc sản/bình dân/nhà hàng/cà phê và điểm vui chơi/tham quan uy tín tại **${ctx.destination}** qua nguồn công khai (Google Maps, Michelin Guide, TripAdvisor, Wikipedia, OpenStreetMap Overpass/Nominatim).`,
        ``,
        `QUY TẮC TỰ ĐỘNG LÊN LỊCH TRÌNH CÓ GIỜ GIẤC ĐẦY ĐỦ (\`itineraryDays\`):`,
        `- Phân bổ ăn uống & vui chơi vào từng ngày (Ngày 1 .. Ngày ${ctx.days}) theo trình tự hợp lý:`,
        `  - **Sáng (\`08:00–09:00\`):** Ăn sáng / Cà phê (\`cafe\` / \`specialty\`).`,
        `  - **Trưa sáng (\`09:15–11:45\`):** Vui chơi / Tham quan buổi sáng (\`sightseeing\` / \`culture\`).`,
        `  - **Trưa (\`12:00–13:30\`):** Ăn trưa (\`restaurant\` / \`specialty\`).`,
        `  - **Chiều (\`14:00–17:30\`):** 1–2 điểm vui chơi / trải nghiệm buổi chiều (\`sightseeing\` / \`entertainment\`).`,
        `  - **Tối (\`18:00–19:30\`):** Ăn tối (\`restaurant\` / \`specialty\`).`,
        `  - **Đêm (\`20:00–21:30\`):** Dạo đêm / Cà phê tối (\`entertainment\` / \`cafe\`).`,
        `- **Ràng buộc logic bắt buộc:**`,
        `  1. Gom cụm các điểm gần nhau trong cùng quận/khu vực (\`area\`) trong cùng một ngày để tránh di chuyển chéo thành phố.`,
        `  2. Cộng thêm **15–30 phút thời gian di chuyển (\`bufferMin\`)** giữa hai điểm liên tiếp (\`startTime\` điểm sau >= \`endTime\` điểm trước + \`bufferMin\`).`,
        `  3. Đối chiếu giờ mở cửa (\`openingHours\`): không xếp địa điểm vào khung giờ đang đóng cửa.`,
        `  4. Ngày 1 bắt đầu sau giờ hạ cánh/đến ga + nhận phòng; Ngày cuối kết thúc trước giờ ra sân bay/ga tàu tối thiểu 2.5–3 tiếng.`,
        `  5. Gắn \`sourceLink\` thực tế (Google Maps / OpenStreetMap / Wikipedia / bài viết) và \`imageUrls\` định dạng web nhẹ (\`.webp\`, \`.avif\`, Wikimedia \`640px\`).`
    ] : [];

    return [
        `Vai trò: Chuyên gia nghiên cứu du lịch, kiểm chứng thực địa và điều phối lịch trình tự động cho ứng dụng Web Du Hí.`,
        `Hãy thu thập, đối chiếu chéo và xác thực 100% thông tin chuyến đi sau:`,
        `- Hành trình: ${ctx.origin} → ${ctx.destination}`,
        `- Ngày đi / về: ${ctx.departDate} → ${ctx.returnDate} (${ctx.days} ngày)`,
        `- Số khách: ${guests} (${ctx.adults} người lớn, ${ctx.children} trẻ em)`,
        `- Phạm vi thu thập: ${scopeLabel}`,
        `- Mức độ chi tiết: ${detailRule}`,
        `- Số lượng gợi ý: ${targetNote}`,
        ...tierAndScheduleBlock,
        ``,
        `YÊU CẦU KIỂM CHỨNG ĐA NGUỒN (BẮT BUỘC):`,
        `1. Tổng hợp từ CẢ nguồn quốc tế (Google Maps, TripAdvisor, Booking, Lonely Planet, Wikipedia EN, Michelin Guide) LẪN nguồn bản địa/trong nước (review địa phương, blog/diễn đàn du lịch bản địa, báo du lịch, Wikipedia VI/bản địa).`,
        `2. Đối chiếu chéo ít nhất 2 nguồn độc lập để loại bỏ địa điểm đã đóng cửa vĩnh viễn, đổi tên hoặc không tồn tại; ưu tiên còn hoạt động năm hiện tại.`,
        `3. Thu thập đủ 100% trường dữ liệu khớp Prompt 2:`,
        `   - Địa điểm (\`hotels\`, \`foods\`, \`activities\`): \`subCategory\`, \`name\` (\`vi\`/\`en\`), \`area\` (\`vi\`/\`en\`), \`address\` (\`vi\`/\`en\`), \`description\` (\`vi\`/\`en\`), \`amenities\` (\`vi\`/\`en\`), \`transportHint\` (\`vi\`/\`en\`), \`rating\` (\`hotels\`: thang 10.0 theo Booking/Trip.com; \`foods\`/\`activities\`: thang 5.0 theo Google Maps), \`priceVnd\` / \`estimatedNightlyVnd\` (số nguyên VND), \`openingHours\` (\`HH:MM-HH:MM\` hoặc \`24/7\`), \`durationMin\` (phút), \`recommendedPeriod\` (\`morning\` | \`lunch\` | \`afternoon\` | \`dinner\` | \`evening\`), \`lat\`, \`lng\`, \`sourceLink\`, \`imageUrl\`, \`imageUrls\` (1–5 URL \`.webp\`, \`.avif\` hoặc thumbnail Wikimedia \`640px\`), \`verifiedSource\`.`,
        `   - Riêng \`foods\`: BẮT BUỘC có cả \`signature\` (\`vi\`/\`en\`) lẫn mảng \`signatureItems\` (\`vi\`/\`en\`).`,
        `   - Riêng \`trains\` (Tàu thường VNR \`SE1–SE22\`, \`TN1/TN2\` & Tàu cao tốc \`300–350 km/h\` \`G/D-series\`, Shinkansen, KTX): \`mode: "train"\`, \`trainCode\`, \`trainType\` (\`"regular"\` | \`"high-speed"\`), \`maxSpeedKmh\`, \`operator\` (\`vi\`/\`en\`), \`departureStation\` & \`arrivalStation\` (kèm \`stationCode\`, \`name\`, \`address\`, \`stationLat\`, \`stationLng\`), \`departureTime\`, \`arrivalTime\`, \`durationMin\`, \`timeSlot\`, \`seatClass\` (\`"soft_seat"\` | \`"berth_6"\` | \`"berth_4_vip"\` | \`"business_hsr"\`), \`seatOptions\`, \`estimatedPriceVnd\`, \`isCombinedLeg\`, \`combinedTransferNote\` (\`vi\`/\`en\`), \`verifiedSource\`.`,
        ``,
        `DANH SÁCH API MỞ & THAM SỐ CHUẨN (ƯU TIÊN ẢNH WEB NHẸ):`,
        `- OpenStreetMap Overpass API: https://overpass-api.de/api/interpreter hoặc https://overpass.private.coffee/api/interpreter`,
        `  -> Trích xuất tên gốc bản địa (\`name\`), \`lat\`, \`lon\`, \`addr:*\`, \`opening_hours\`.`,
        `- Nominatim Search API: https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&extratags=1&q=<tên+thành_phố>`,
        `  -> Chuẩn hóa địa chỉ đường/quận/phường và tọa độ \`lat\` / \`lon\`.`,
        `- Wikimedia Commons API: https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&prop=imageinfo&iiprop=url&iiurlwidth=640&gsrsearch=<tên_địa_điểm>`,
        `  -> BẮT BUỘC ưu tiên URL ảnh định dạng tối ưu web (\`.webp\`, \`.avif\`) hoặc thumbnail Wikimedia \`640px\` (\`iiurlwidth=640\`). Tuyệt đối tránh link ảnh gốc chưa nén dung lượng lớn.`,
        `- Wikipedia REST API: https://en.wikipedia.org/api/rest_v1/page/summary/<title>`,
        `  -> Ưu tiên \`thumbnail.source\` gọn nhẹ (tránh \`originalimage.source\` nặng) và tóm tắt xác thực.`,
        ``,
        `Định dạng trả lời bước 1: Xuất bảng lịch trình chi tiết từng ngày kèm khung giờ \`HH:MM–HH:MM\`, tên địa điểm, món đặc trưng/trải nghiệm, tọa độ (\`lat\`, \`lng\`, \`stationLat\`, \`stationLng\`), giờ mở cửa, khoảng giá VND, \`sourceLink\` và link ảnh web nhẹ (.webp/.avif/640px) để sẵn sàng xuất JSON ở Bước 2.`
    ].join('\n');
}

export function buildBilingualJsonPrompt(ctx: NotebookPromptContext): string {
    const detailLevel: NotebookDetailLevel = ctx.detailLevel || 'full';
    const scopeLabel = ctx.lang === 'en' ? SCOPE_LABELS_EN[ctx.scope] : SCOPE_LABELS_VI[ctx.scope];
    const detailRule = ctx.lang === 'en' ? DETAIL_RULES_EN[detailLevel] : DETAIL_RULES_VI[detailLevel];
    const sample = buildSampleJsonSchema(ctx.scope);
    const hasAutoItinerary = AUTO_ITINERARY_SCOPES.has(ctx.scope);

    return [
        `Dựa vào toàn bộ nguồn dữ liệu${hasAutoItinerary ? ' và lịch trình từng ngày đã lập ở Bước 1' : ' đã thu thập & đối chiếu'} trong NotebookLM này, hãy xuất ra dữ liệu chuyến đi ${ctx.origin} → ${ctx.destination} (${ctx.departDate} → ${ctx.returnDate}, ${ctx.days} ngày, ${ctx.adults} người lớn, ${ctx.children} trẻ em).`,
        `Phạm vi xuất: ${scopeLabel}.`,
        `Mức độ chi tiết: ${detailRule}`,
        ``,
        `QUY TẮC BẮT BUỘC:`,
        `1. Song ngữ ĐẦY ĐỦ Tiếng Việt (\`vi\`) và Tiếng Anh (\`en\`) cho mọi trường mô tả: \`name\`, \`area\`, \`address\`, \`description\`, \`amenities\`, \`signature\`, \`signatureItems\`, \`transportHint\`, \`travelNote\`, \`dayTitle\`, \`operator\`, \`combinedTransferNote\`, \`stops\`, \`cabin\`, \`badge\`, \`reason\`.`,
        `2. Giữ chính xác \`lat\`/\`stationLat\` (-90..90) và \`lng\`/\`stationLng\` (-180..180). Trường \`imageUrls\` BẮT BUỘC ưu tiên 1–5 URL ảnh tối ưu web (\`.webp\`, \`.avif\`) hoặc thumbnail Wikimedia \`640px\` (\`iiurlwidth=640\`); không trùng lặp; \`imageUrl\` = \`imageUrls[0]\` (để [] / "" nếu chưa xác minh).`,
        ...(hasAutoItinerary ? [
            `   - Mỗi mục trong \`itineraryDays[].stops\` bắt buộc có \`startTime\` (\`"HH:MM"\`), \`endTime\` (\`"HH:MM"\`), \`durationMin\` (\`number\`), \`bufferMin\` (\`number\`), \`period\` (\`"morning" | "lunch" | "afternoon" | "dinner" | "evening"\`), \`dataOrigin\` (\`"notebook-auto-planned"\`), \`sourceLink\` (\`https://...\`).`
        ] : []),
        `3. \`priceVnd\` / \`estimatedNightlyVnd\` / \`estimatedPriceVnd\` là số nguyên VND (0 nếu miễn phí). \`rating\`: \`hotels\` chấm thang 10.0 (Booking/Trip.com), \`foods\`/\`activities\` chấm thang 5.0 (Google Maps).${detailLevel === 'budget' ? ' Ưu tiên mức giá tiết kiệm/bình dân hoặc miễn phí.' : ''}`,
        `4. \`openingHours\` ghi dạng \`HH:MM-HH:MM\` hoặc \`24/7\`; \`durationMin\` là số nguyên phút; \`recommendedPeriod\` thuộc \`morning | lunch | afternoon | dinner | evening\`.`,
        `5. Enum & khóa chuyên biệt:`,
        `   - \`foods\`: \`subCategory: "specialty" | "restaurant" | "cafe"\`; BẮT BUỘC có cả \`signature\` (\`vi\`/\`en\`) và mảng \`signatureItems\` (\`vi\`/\`en\`).`,
        `   - \`activities\`: \`subCategory: "sightseeing" | "entertainment" | "culture"\`.`,
        `   - \`trains\`: \`mode: "train"\`, \`trainType: "regular" | "high-speed"\`, \`seatClass: "soft_seat" | "berth_6" | "berth_4_vip" | "business_hsr"\`, \`operator\`, \`departureStation\` & \`arrivalStation\` (kèm \`stationCode\`, \`name\`, \`address\`, \`stationLat\`, \`stationLng\`), \`durationMin\`, \`timeSlot\`, \`seatOptions\`, \`maxSpeedKmh\`, \`isCombinedLeg\`, \`combinedTransferNote\`.`,
        `6. Giới hạn an toàn: tổng số bản ghi toàn file \`<= 200\`. Mọi mục đều có \`verifiedSource\` và \`sourceLink\` (nếu có).`,
        `7. CHỈ XUẤT RA DUY NHẤT MỘT KHỐI JSON HỢP LỆ (không kèm lời chào, không kèm giải thích ngoài khối \`\`\`json ... \`\`\`).`,
        ``,
        `JSON SCHEMA MẪU ĐẦY ĐỦ CẦN KHỚP CHÍNH XÁC:`,
        '```json',
        sample,
        '```'
    ].join('\n');
}
