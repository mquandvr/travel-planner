import type { NotebookDetailLevel, NotebookPromptContext, NotebookScope } from './notebook-schema.types';

const SCOPE_LABELS_VI: Record<NotebookScope, string> = {
    all: 'Cả 4 phần: Phương tiện (Máy bay & Tàu hỏa thường/cao tốc), Khách sạn, Quán ăn/Đặc sản/Cà phê, Điểm vui chơi/Tham quan',
    food_play: 'Chỉ bổ sung Món ăn (Quán ăn/Đặc sản/Cà phê) & Điểm vui chơi/Tham quan',
    flights: 'Chỉ phần Phương tiện xuyên tỉnh (Máy bay & Tàu hỏa thường/cao tốc chiều đi & chiều về)',
    hotels: 'Chỉ phần Khách sạn / Lưu trú',
    foods: 'Chỉ phần Món ăn / Quán ăn / Đặc sản / Cà phê địa phương',
    activities: 'Chỉ phần Điểm vui chơi / Tham quan / Bảo tàng / Văn hóa'
};

const SCOPE_LABELS_EN: Record<NotebookScope, string> = {
    all: 'All 4 sections: Main Transport (Flights & Regular/High-Speed Trains), Hotels, Dining/Specialty/Cafes, Attractions/Activities',
    food_play: 'Food & Play only: Dining/Specialties/Cafes & Attractions/Activities',
    flights: 'Inter-provincial Transport only (Flights & Regular/High-Speed Trains outbound & return)',
    hotels: 'Hotels / Accommodations only',
    foods: 'Food / Restaurants / Local Specialties / Cafes only',
    activities: 'Attractions / Museums / Parks / Cultural Experiences only'
};

const SCOPE_TARGETS_VI: Record<NotebookScope, string> = {
    all: '6–10 chuyến bay + 4–8 chuyến tàu hỏa thường/cao tốc (đi & về), 8–12 khách sạn, 10–15 quán ăn/đặc sản/cà phê, 10–15 điểm vui chơi/tham quan',
    food_play: '10–15 quán ăn đặc sản/bình dân/cà phê và 10–15 điểm tham quan/vui chơi/văn hóa nổi bật',
    flights: '6–10 chuyến bay & 4–8 chuyến tàu hỏa xuyên tỉnh (tàu thường SE1–SE8/SE19 và tàu cao tốc G/Shinkansen/KTX/TGV nếu có tuyến) cả chiều đi và chiều về',
    hotels: '8–12 khách sạn/resort/căn hộ đa dạng hạng sao (3★–5★) và khu vực',
    foods: '10–15 quán ăn đặc sản, quán ăn bình dân, nhà hàng và cà phê/tráng miệng nổi bật',
    activities: '10–15 điểm tham quan, khu vui chơi, bảo tàng, công viên và trải nghiệm văn hóa/check-in'
};

const DETAIL_RULES_VI: Record<NotebookDetailLevel, string> = {
    lite: 'Chế độ GỌN NHẸ (Lite): chỉ lấy trường cốt lõi (tên, địa chỉ, lat/lng, giá, giờ mở cửa) + 1–2 URL ảnh định dạng web nhẹ (.webp, .avif hoặc thumbnail Wikimedia 640px).',
    full: 'Chế độ ĐẦY ĐỦ (Full): đầy đủ song ngữ vi/en, mô tả, tiện ích, món đặc trưng, rating và 3–5 URL ảnh tối ưu web (.webp, .avif hoặc thumbnail Wikimedia 640px).',
    budget: 'Chế độ TIẾT KIỆM (Budget): ưu tiên các lựa chọn bình dân, miễn phí hoặc giá tốt (quán địa phương, vé tham quan thấp/miễn phí, khách sạn 2★–3★ sạch đẹp) + 1–3 URL ảnh nhẹ (.webp/.avif/640px).'
};

const DETAIL_RULES_EN: Record<NotebookDetailLevel, string> = {
    lite: 'LITE mode: core fields only (name, address, lat/lng, price, opening hours) + 1–2 lightweight web image URLs (.webp, .avif, or Wikimedia 640px thumbnail).',
    full: 'FULL mode: complete VI/EN bilingual fields, descriptions, amenities, signature items, ratings, and 3–5 web-optimized image URLs (.webp, .avif, or Wikimedia 640px thumbnail).',
    budget: 'BUDGET mode: prioritize affordable, local-value, and free options (street food, free/low-fee sights, clean value stays) + 1–3 lightweight image URLs (.webp/.avif/640px).'
};

export function buildResearchPrompt(ctx: NotebookPromptContext): string {
    const guests = Math.max(1, ctx.adults + ctx.children);
    const detailLevel: NotebookDetailLevel = ctx.detailLevel || 'full';
    const scopeLabel = ctx.lang === 'en' ? SCOPE_LABELS_EN[ctx.scope] : SCOPE_LABELS_VI[ctx.scope];
    const detailRule = ctx.lang === 'en' ? DETAIL_RULES_EN[detailLevel] : DETAIL_RULES_VI[detailLevel];
    const targetNote = SCOPE_TARGETS_VI[ctx.scope];

    return [
        `Vai trò: Chuyên gia nghiên cứu du lịch & kiểm chứng dữ liệu thực địa cho ứng dụng Du Hí.`,
        `Hãy thu thập, đối chiếu chéo và xác thực thông tin chuyến đi sau:`,
        `- Hành trình: ${ctx.origin} → ${ctx.destination}`,
        `- Ngày đi / về: ${ctx.departDate} → ${ctx.returnDate} (${ctx.days} ngày)`,
        `- Số khách: ${guests} (${ctx.adults} người lớn, ${ctx.children} trẻ em)`,
        `- Phạm vi thu thập: ${scopeLabel}`,
        `- Mức độ chi tiết: ${detailRule}`,
        `- Số lượng gợi ý: ${targetNote}`,
        ``,
        `YÊU CẦU KIỂM CHỨNG ĐA NGUỒN (BẮT BUỘC):`,
        `1. Tổng hợp từ CẢ nguồn quốc tế (Google Maps, TripAdvisor, Booking, Lonely Planet, Wikipedia EN, Michelin Guide) LẪN nguồn bản địa/trong nước (review địa phương, blog/diễn đàn du lịch bản địa, báo du lịch, Wikipedia VI/bản địa).`,
        `2. Đối chiếu chéo ít nhất 2 nguồn độc lập để loại bỏ địa điểm đã đóng cửa vĩnh viễn, đổi tên hoặc không tồn tại; ưu tiên còn hoạt động năm hiện tại.`,
        `3. Ghi rõ nguồn xác thực (\`verifiedSource\`) gồm tên nguồn + đường dẫn tham khảo cho từng mục.`,
        `4. Cung cấp thông tin thực tế: tên gốc bản địa, địa chỉ số nhà/tên đường đầy đủ, quận/khu vực, giờ mở cửa thật, món đặc trưng (\`signature\`), giá tham khảo quy đổi VND, ghi chú di chuyển.`,
        `5. Với tuyến đường sắt xuyên tỉnh (nếu có): thu thập cả Tàu thường (VNR SE1–SE8/SE19, SNT2...) lẫn Tàu cao tốc (300–350 km/h như G/D-series, Shinkansen, KTX, TGV/Eurostar), ghi rõ mác tàu (\`trainCode\`), nhà khai thác, Ga đi – Ga đến kèm tọa độ \`stationLat\`/\`stationLng\`, hạng chỗ (\`soft_seat\` | \`berth_6\` | \`berth_4_vip\` | \`business_hsr\`) và vận tốc tối đa \`maxSpeedKmh\`.`,
        ``,
        `DANH SÁCH API CÔNG KHAI & QUY TẮC ẢNH ĐỊNH DẠNG WEB TỐI ƯU:`,
        `- OpenStreetMap Overpass API: https://overpass-api.de/api/interpreter hoặc https://overpass.private.coffee/api/interpreter`,
        `  -> Trích xuất tên gốc bản địa (\`name\`), \`lat\`, \`lon\`, \`addr:*\`, \`opening_hours\`.`,
        `- Nominatim Search API: https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&extratags=1&q=<tên+thành_phố>`,
        `  -> Chuẩn hóa địa chỉ đường/quận/phường và tọa độ \`lat\` / \`lon\`.`,
        `- Wikimedia Commons API: https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&prop=imageinfo&iiprop=url&iiurlwidth=640&gsrsearch=<tên_địa_điểm>`,
        `  -> BẮT BUỘC ưu tiên URL ảnh định dạng tối ưu web (\`.webp\`, \`.avif\`) hoặc thumbnail Wikimedia có gắn kích thước web (\`640px-...\`, \`iiurlwidth=640\`). Tuyệt đối tránh trả về link ảnh gốc dung lượng lớn chưa nén (.jpg/.png vài MB).`,
        `- Wikipedia REST API: https://en.wikipedia.org/api/rest_v1/page/summary/<title>`,
        `  -> Ưu tiên \`thumbnail.source\` gọn nhẹ (tránh \`originalimage.source\` nặng) và tóm tắt xác thực.`,
        ``,
        `Định dạng trả lời bước 1: Lập bảng/danh sách rõ ràng kèm nguồn đối chiếu, tọa độ (\`lat\`, \`lng\`), giờ mở cửa, khoảng giá VND và link ảnh web nhẹ thực tế (.webp/.avif/640px) để nạp vào NotebookLM trước khi chạy Prompt 2.`
    ].join('\n');
}

export function buildBilingualJsonPrompt(ctx: NotebookPromptContext): string {
    const detailLevel: NotebookDetailLevel = ctx.detailLevel || 'full';
    const scopeLabel = ctx.lang === 'en' ? SCOPE_LABELS_EN[ctx.scope] : SCOPE_LABELS_VI[ctx.scope];
    const detailRule = ctx.lang === 'en' ? DETAIL_RULES_EN[detailLevel] : DETAIL_RULES_VI[detailLevel];
    const sample = buildSampleJsonSchema(ctx.scope);

    return [
        `Dựa HOÀN TOÀN vào các nguồn tài liệu đã thu thập & đối chiếu trong NotebookLM này, hãy chuẩn hóa dữ liệu chuyến đi ${ctx.origin} → ${ctx.destination} (${ctx.departDate} → ${ctx.returnDate}, ${ctx.days} ngày, ${ctx.adults} người lớn, ${ctx.children} trẻ em).`,
        `Phạm vi xuất: ${scopeLabel}.`,
        `Mức độ chi tiết: ${detailRule}`,
        ``,
        `QUY TẮC BẮT BUỘC:`,
        `1. Song ngữ ĐẦY ĐỦ Tiếng Việt (\`vi\`) và Tiếng Anh (\`en\`) cho mọi trường mô tả: \`name\`, \`area\`, \`address\`, \`description\`, \`signature\` / \`signatureItems\`, \`transportHint\`, \`amenities\`, \`stops\`, \`cabin\`, \`badge\`, \`reason\`.`,
        `2. Giữ chính xác \`lat\` (-90..90), \`lng\` (-180..180). Trường \`imageUrls\` BẮT BUỘC ưu tiên URL ảnh định dạng tối ưu cho web (\`.webp\`, \`.avif\`) hoặc thumbnail Wikimedia gắn kích thước web (\`640px-...\`, \`iiurlwidth=640\`); tuyệt đối KHÔNG trả về ảnh gốc dung lượng lớn chưa nén; không trùng lặp; \`imageUrl\` là ảnh đầu tiên (để [] / "" nếu chưa xác minh được).`,
        `3. \`priceVnd\` / \`estimatedNightlyVnd\` / \`estimatedPriceVnd\` là số nguyên VND (0 nếu miễn phí).${detailLevel === 'budget' ? ' Ưu tiên mức giá tiết kiệm/bình dân hoặc miễn phí.' : ''}`,
        `4. \`openingHours\` ghi dạng ngắn gọn dễ máy đọc, ví dụ: "07:00-22:00" hoặc "24/7".`,
        `5. \`subCategory\` dùng đúng enum:`,
        `   - Với \`foods\`: "specialty" | "restaurant" | "cafe"`,
        `   - Với \`activities\`: "sightseeing" | "entertainment" | "culture"`,
        `   - Với \`trains\`: \`mode: "train"\`, \`trainType: "regular" | "high-speed"\`, \`seatClass: "soft_seat" | "berth_6" | "berth_4_vip" | "business_hsr"\`, kèm \`trainCode\`, \`departureStation\`, \`arrivalStation\`, \`stationLat\`, \`stationLng\`, \`maxSpeedKmh\`.`,
        `6. Mọi mục đều có \`verifiedSource\` ghi rõ nguồn đối chiếu đã xác thực.`,
        `7. CHỈ XUẤT RA DUY NHẤT MỘT KHỐI JSON HỢP LỆ (không kèm lời chào, không kèm giải thích ngoài khối \`\`\`json ... \`\`\`).`,
        ``,
        `JSON SCHEMA MẪU CẦN KHỚP CHÍNH XÁC:`,
        '```json',
        sample,
        '```'
    ].join('\n');
}

export function buildSampleJsonSchema(scope: NotebookScope): string {
    const flightSample = {
        id: 'nb-fl-out-1',
        mode: 'flight',
        leg: 'outbound',
        airline: 'Vietnam Airlines',
        flightNumber: 'VN 118',
        route: 'SGN → DAD',
        departureTime: '08:15',
        arrivalTime: '09:45',
        duration: '1h 30m',
        stops: { vi: 'Bay thẳng', en: 'Nonstop' },
        cabin: { vi: 'Phổ thông', en: 'Economy' },
        estimatedPriceVnd: 1550000,
        badge: { vi: 'Giờ đẹp', en: 'Best timing' },
        reason: { vi: 'Bay thẳng sáng sớm, tiết kiệm thời gian.', en: 'Direct morning flight maximizing day 1.' },
        verifiedSource: 'Vietnam Airlines & Google Flights'
    };
    const trainSample = {
        id: 'nb-tr-out-1',
        mode: 'train',
        leg: 'outbound',
        trainType: 'regular',
        trainCode: 'SE3',
        airline: 'Đường sắt Việt Nam (VNR)',
        departureStation: 'Ga Sài Gòn',
        arrivalStation: 'Ga Đà Nẵng',
        departureStationLat: 10.7826,
        departureStationLng: 106.6774,
        stationLat: 16.0715,
        stationLng: 108.2121,
        seatClass: 'berth_4_vip',
        maxSpeedKmh: 90,
        departureTime: '19:25',
        arrivalTime: '11:55',
        duration: '16g 30p',
        stops: { vi: 'Chạy thẳng', en: 'Direct rail' },
        cabin: { vi: 'Giường nằm khoang 4 (VIP)', en: '4-Berth VIP Sleeper' },
        estimatedPriceVnd: 1120000,
        badge: { vi: 'Tàu Thống Nhất', en: 'Reunification Express' },
        reason: { vi: 'Tàu đêm giường nằm khoang 4 êm ái, đến trung tâm Đà Nẵng buổi trưa.', en: 'Smooth overnight 4-berth sleeper arriving downtown Da Nang.' },
        verifiedSource: 'dsvn.vn & OpenStreetMap'
    };
    const hotelSample = {
        id: 'nb-ht-1',
        name: { vi: 'Khách sạn Sala Đà Nẵng Beach', en: 'Sala Danang Beach Hotel' },
        area: { vi: 'Mỹ Khê, Sơn Trà', en: 'My Khe Beach, Son Tra' },
        address: { vi: '36-38 Lâm Hoành, Sơn Trà, Đà Nẵng', en: '36-38 Lam Hoanh St, Son Tra, Da Nang' },
        description: { vi: 'Gần biển Mỹ Khê, hồ bơi vô cực tầng thượng.', en: 'Near My Khe Beach with rooftop infinity pool.' },
        amenities: { vi: ['Hồ bơi', 'Bữa sáng', 'Vòi xịt'], en: ['Pool', 'Breakfast', 'Bidet sprayer'] },
        stars: '4★',
        rating: 9.0,
        estimatedNightlyVnd: 1850000,
        lat: 16.0602,
        lng: 108.2454,
        imageUrl: '',
        imageUrls: [],
        propertyType: 'hotel',
        freeCancellation: true,
        breakfastIncluded: true,
        hasPool: true,
        nearBeach: true,
        hasBidet: true,
        verifiedSource: 'Booking.com & OpenStreetMap Nominatim'
    };
    const foodSample = {
        id: 'nb-food-1',
        category: 'food',
        subCategory: 'specialty',
        name: { vi: 'Mì Quảng Bà Mua', en: 'Mi Quang Ba Mua' },
        area: { vi: 'Hải Châu', en: 'Hai Chau' },
        address: { vi: '19 Trần Bình Trọng, Hải Châu, Đà Nẵng', en: '19 Tran Binh Trong St, Hai Chau, Da Nang' },
        description: { vi: 'Thương hiệu mì Quảng lâu đời đậm vị bản địa.', en: 'Long-standing local brand serving classic Mi Quang.' },
        signature: { vi: 'Mì Quảng gà, Mì Quảng ếch', en: 'Chicken Mi Quang, Frog Mi Quang' },
        signatureItems: { vi: ['Mì Quảng gà', 'Bánh tráng mè'], en: ['Chicken Mi Quang', 'Sesame rice cracker'] },
        transportHint: { vi: 'Đi bộ hoặc Grab 5 phút từ trung tâm', en: 'Walk or 5-min Grab from city center' },
        priceVnd: 65000,
        openingHours: '06:30-21:30',
        durationMin: 60,
        recommendedPeriod: 'lunch',
        lat: 16.0694,
        lng: 108.2212,
        imageUrl: '',
        imageUrls: [],
        verifiedSource: 'Google Maps & Michelin Guide'
    };
    const activitySample = {
        id: 'nb-act-1',
        category: 'play',
        subCategory: 'culture',
        name: { vi: 'Bảo tàng Điêu khắc Chăm', en: 'Museum of Cham Sculpture' },
        area: { vi: 'Hải Châu', en: 'Hai Chau' },
        address: { vi: '02 Đường 2 Tháng 9, Hải Châu, Đà Nẵng', en: '02 2 Thang 9 St, Hai Chau, Da Nang' },
        description: { vi: 'Bộ sưu tập hiện vật Chăm Pa lớn nhất thế giới.', en: 'World largest collection of Cham sandstone artifacts.' },
        signatureItems: { vi: ['Hiện vật Trà Kiệu', 'Kiến trúc Pháp cổ'], en: ['Tra Kieu relics', 'French colonial architecture'] },
        transportHint: { vi: 'Ngay chân cầu Rồng, dễ đi bộ', en: 'Right by Dragon Bridge, walkable' },
        priceVnd: 60000,
        openingHours: '07:00-17:00',
        durationMin: 90,
        recommendedPeriod: 'morning',
        lat: 16.0605,
        lng: 108.2233,
        imageUrl: '',
        imageUrls: [],
        verifiedSource: 'Wikipedia & OpenStreetMap Overpass'
    };

    if (scope === 'flights') return JSON.stringify({ flights: [flightSample], trains: [trainSample] }, null, 2);
    if (scope === 'hotels') return JSON.stringify({ hotels: [hotelSample] }, null, 2);
    if (scope === 'foods') return JSON.stringify({ foods: [foodSample] }, null, 2);
    if (scope === 'activities') return JSON.stringify({ activities: [activitySample] }, null, 2);
    if (scope === 'food_play') return JSON.stringify({ foods: [foodSample], activities: [activitySample] }, null, 2);
    return JSON.stringify({
        flights: [flightSample],
        trains: [trainSample],
        hotels: [hotelSample],
        foods: [foodSample],
        activities: [activitySample],
        sources: [{ title: 'OpenStreetMap Nominatim', url: 'https://nominatim.openstreetmap.org/', source: 'OSM' }]
    }, null, 2);
}
