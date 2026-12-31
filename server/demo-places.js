'use strict';

const { isShanghaiDestination, buildShanghaiPlaces } = require('./shanghai-data');
const { isSuzhouKey, isHangzhouKey, buildYangtzeSideCityPlaces } = require('./yangtze-delta-data');

function normalizeKey(str) {
    return String(str || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .trim();
}

const DA_NANG_EXTRA_FOOD = [
    ['pl-fd-7', 16.0702, 108.2218, 'Bún Chả Cá 109', '109 Fishcake Noodle', '109 Nguyễn Chí Thanh, Hải Châu, Đà Nẵng', 'Hải Châu', 55000, '45.000 – 65.000đ', 'Bún chả cá thu chiên & hấp, nước dùng ngọt thanh ăn kèm mắm ruốc', 'Signature fried & steamed fishcake noodle soup with savory broth', 'GrabBike 8 phút (2.9 km)', '109 Nguyen Chi Thanh Street, Hai Chau District, Da Nang, Vietnam'],
    ['pl-fd-8', 16.0674, 108.2181, 'Bún Bò Huế Bà Thương', 'Ba Thuong Hue Beef Noodles', '23 Trần Quốc Toản, Hải Châu, Đà Nẵng', 'Hải Châu', 60000, '50.000 – 70.000đ', 'Bún bò giò heo chả cua đậm vị mắm ruốc Huế chuẩn vị sáng', 'Rich Hue-style beef & pork knuckle noodle soup', 'GrabBike 9 phút (3.2 km)', '23 Tran Quoc Toan Street, Hai Chau District, Da Nang, Vietnam'],
    ['pl-fd-9', 16.0852, 108.2485, 'Hải Sản Năm Đảnh', 'Nam Danh Local Seafood', '139/59/38 Trần Quang Khải, Sơn Trà, Đà Nẵng', 'Sơn Trà', 220000, '180.000 – 260.000đ / người', 'Hàu nướng mỡ hành, mực hấp, ghẹ rang me đồng giá bình dân trong hẻm', 'Budget-friendly local seafood alley famous for grilled oysters & crabs', 'Taxi / GrabBike 12 phút (4.2 km)', '139/59/38 Tran Quang Khai Street, Son Tra District, Da Nang, Vietnam'],
    ['pl-fd-10', 16.0665, 108.2232, 'Bánh Mì Bà Lan', 'Ba Lan Crispy Banh Mi', '62 Trưng Nữ Vương, Hải Châu, Đà Nẵng', 'Hải Châu', 30000, '25.000 – 35.000đ', 'Bánh mì pate gan béo, chả bò Đà Nẵng và ớt xanh cay thơm', 'Crispy baguette with liver pate, local beef sausage & green chili', 'GrabBike 7 phút (2.5 km)', '62 Trung Nu Vuong Street, Hai Chau District, Da Nang, Vietnam'],
    ['pl-fd-11', 16.0641, 108.2122, 'Bún Mắm Nêm Bà Thuyên', 'Ba Thuyen Fermented Fish Noodles', 'K424/03 Lê Duẩn, Thanh Khê, Đà Nẵng', 'Thanh Khê', 45000, '35.000 – 55.000đ', 'Bún mắm nêm thịt heo quay da giòn, mít non trộn và đậu phộng rang', 'Crispy roast pork vermicelli tossed with savory anchovy sauce & jackfruit', 'GrabBike 11 phút (4.1 km)', 'K424/03 Le Duan Street, Thanh Khe District, Da Nang, Vietnam'],
    ['pl-fd-12', 16.0774, 108.2166, 'Ốc Hút Hạnh (Đống Đa)', 'Hanh Spicy Snails', '277 Đống Đa, Hải Châu, Đà Nẵng', 'Hải Châu', 70000, '50.000 – 90.000đ', 'Ốc hút xào sả ớt, mít trộn, bánh tráng đập ăn vặt chiều tối', 'Lemongrass-chili stir-fried snails & young jackfruit salad', 'GrabBike 9 phút (3.3 km)', '277 Dong Da Street, Hai Chau District, Da Nang, Vietnam'],
    ['pl-fd-13', 16.0615, 108.2145, 'Chè Sầu Liên', 'Che Sau Lien Durian Dessert', '175 Hải Phòng, Thanh Khê, Đà Nẵng', 'Thanh Khê', 35000, '30.000 – 45.000đ', 'Chè Thái sầu riêng béo mịn, tàu hũ sầu riêng đặc sản Đà Nẵng', 'Famous creamy Thai durian sweet soup & jelly dessert', 'GrabBike 10 phút (3.8 km)', '175 Hai Phong Street, Thanh Khe District, Da Nang, Vietnam'],
    ['pl-fd-14', 16.0462, 108.2448, '43 Factory Coffee Roaster', '43 Factory Specialty Coffee', '422 Ngô Thì Sĩ, Ngũ Hành Sơn, Đà Nẵng', 'Mỹ An', 85000, '70.000 – 110.000đ', 'Cà phê specialty rang mộc không gian hồ cá koi và kiến trúc mở', 'Specialty pour-over roastery in a minimalist koi-pond pavilion', 'GrabBike 5 phút từ Mỹ Khê (1.8 km)', '422 Ngo Thi Si Street, Ngu Hanh Son District, Da Nang, Vietnam'],
    ['pl-fd-15', 16.0681, 108.2165, 'Bánh Bèo Nậm Lọc Bà Bé', 'Ba Be Hue Steamed Rice Cakes', '100 Hoàng Văn Thụ, Hải Châu, Đà Nẵng', 'Hải Châu', 45000, '35.000 – 55.000đ', 'Bánh bèo chén tôm cháy, bánh nậm, bánh bột lọc dai mềm nước mắm ngọt', 'Steamed rice cakes topped with crispy shrimp & sweet chili fish sauce', 'GrabBike 9 phút (3.3 km)', '100 Hoang Van Thu Street, Hai Chau District, Da Nang, Vietnam'],
    ['pl-fd-16', 16.0405, 108.2435, 'Kem Bơ Cô Vân (Chợ Bắc Mỹ An)', 'Co Van Avocado Ice Cream', '25 Nguyễn Bá Lân, Chợ Bắc Mỹ An, Ngũ Hành Sơn, Đà Nẵng', 'Bắc Mỹ An', 30000, '25.000 – 35.000đ', 'Kem bơ xay đặc sánh thêm dừa khô giòn và kem dừa mát lạnh', 'Thick blended avocado topped with coconut ice cream & toasted coconut', 'GrabBike 6 phút (2.2 km)', '25 Nguyen Ba Lan Street, Bac My An Market, Ngu Hanh Son District, Da Nang, Vietnam'],
    ['pl-fd-17', 16.0595, 108.2096, 'Bê Thui Cầu Mống Mười', 'Muoi Roasted Veal', '138 Nguyễn Tri Phương, Thanh Khê, Đà Nẵng', 'Thanh Khê', 180000, '150.000 – 220.000đ / người', 'Bê thui da giòn thịt tái hồng cuốn rau sống chấm mắm cá cơm', 'Charcoal-roasted young veal wrapped with herbs & anchovy dip', 'Taxi 12 phút (4.6 km)', '138 Nguyen Tri Phuong Street, Thanh Khe District, Da Nang, Vietnam'],
    ['pl-fd-18', 16.0915, 108.1325, 'Gỏi Cá Nam Ô (Thanh Hương)', 'Nam O Raw Herring Salad', '1029 Nguyễn Lương Bằng, Liên Chiểu, Đà Nẵng', 'Nam Ô', 140000, '110.000 – 170.000đ', 'Gỏi cá trích khô/ướt cuốn bánh tráng Đại Lộc cùng lá rừng Nam Ô', 'Fresh coastal herring salad wrapped with wild local herbs', 'Taxi 25 phút ven vịnh Đà Nẵng (14 km)', '1029 Nguyen Luong Bang Street, Lien Chieu District, Da Nang, Vietnam'],
    ['pl-fd-19', 16.0620, 108.2323, 'Bánh Canh Ruộng Hà Thị Thân', 'Ha Thi Than Crab Noodle Soup', '20 Hà Thị Thân, Sơn Trà, Đà Nẵng', 'Sơn Trà', 40000, '30.000 – 50.000đ', 'Bánh canh cá nướng, chả cá, quẩy giòn nóng hổi buổi chiều tối', 'Thick rice noodle soup with grilled fish, crab cake & crispy dough sticks', 'GrabBike 5 phút từ Mỹ Khê (1.4 km)', '20 Ha Thi Than Street, Son Tra District, Da Nang, Vietnam'],
    ['pl-fd-20', 16.0719, 108.2246, 'Madame Lân (Ẩm thực 3 miền)', 'Madame Lan Riverfront Dining', '4 Bạch Đằng, Hải Châu, Đà Nẵng', 'Ven sông Hàn', 280000, '220.000 – 350.000đ / người', 'Không gian sân vườn đèn lồng ven sông Hàn, thực đơn món Việt tinh tế cho gia đình', 'Lantern-lit riverside courtyard serving refined Vietnamese family dishes', 'Taxi 8 phút (3.0 km)', '4 Bach Dang Street, Hai Chau District, Da Nang, Vietnam']
];

const DA_NANG_EXTRA_PLAY = [
    ['pl-py-7', 16.0608, 108.2235, 'Bảo tàng Điêu khắc Chăm', 'Museum of Cham Sculpture', '02 Đường 2/9, Hải Châu, Đà Nẵng', 'Hải Châu', 60000, 'Vé 60.000đ / người', 'Bộ sưu tập điêu khắc Champa lớn nhất thế giới với kiến trúc Pháp cổ', 'World largest collection of sandstone Cham artifacts in colonial galleries', 'GrabBike 7 phút (2.6 km)', '2 2/9 Street, Hai Chau District, Da Nang, Vietnam'],
    ['pl-py-8', 16.0628, 108.2279, 'Cầu Tình Yêu & Cá Chép Hóa Rồng', 'Love Lock Bridge & Carp Statue', 'Đường Trần Hưng Đạo, An Hải Tây, Sơn Trà, Đà Nẵng', 'Sông Hàn', 0, 'Miễn phí', 'Dạo bờ đông sông Hàn ngắm đèn lồng tim đỏ và tượng Cá Chép phun nước', 'Evening riverside promenade with heart lanterns & river skyline views', 'GrabBike 6 phút (2.1 km)', 'Tran Hung Dao Street, An Hai Tay Ward, Son Tra District, Da Nang, Vietnam'],
    ['pl-py-9', 16.1195, 108.2770, 'Đỉnh Bàn Cờ (Sơn Trà)', 'Ban Co Peak Overlook', 'Bán đảo Sơn Trà, Thọ Quang, Sơn Trà, Đà Nẵng', 'Sơn Trà', 0, 'Miễn phí (chỉ xe số/taxi)', 'Điểm ngắm toàn cảnh thành phố & biển Đà Nẵng từ độ cao 700m (lưu ý không đi xe tay ga)', '700m mountain summit overlooking the entire Da Nang bay & skyline', 'Xe số / Taxi 30 phút (13 km)', 'Son Tra Peninsula, Tho Quang Ward, Son Tra District, Da Nang, Vietnam'],
    ['pl-py-10', 16.0405, 108.2286, 'Da Nang Downtown (Công viên Châu Á)', 'Da Nang Downtown & Sun Wheel', '01 Phan Đăng Lưu, Hải Châu, Đà Nẵng', 'Hải Châu', 150000, 'Vào cổng miễn phí · Vòng quay ~150.000đ', 'Vòng quay Mặt Trời ngắm thành phố về đêm, chợ đêm Vui Phết & show nghệ thuật', 'Giant Sun Wheel night views, Vui Phet night market & live shows', 'Taxi 10 phút (3.8 km)', '1 Phan Dang Luu Street, Hai Chau District, Da Nang, Vietnam'],
    ['pl-py-11', 16.1045, 108.2980, 'Bãi Đá Obama & Bãi Rạng', 'Obama Rock Beach & Bai Rang', 'Đường Hoàng Sa, Bán đảo Sơn Trà, Đà Nẵng', 'Sơn Trà', 50000, 'Gửi xe / ghế ~50.000đ', 'Ghềnh đá tự nhiên nước trong vắt, lặn ngắm san hô và chụp ảnh biển hoang sơ', 'Clear rocky cove for snorkeling, coastal photos & seafood huts', 'Taxi / Xe máy 24 phút (12 km)', 'Hoang Sa Road, Son Tra Peninsula, Son Tra District, Da Nang, Vietnam'],
    ['pl-py-12', 15.8801, 108.3380, 'Phố cổ Hội An (Đi về trong ngày)', 'Hoi An Ancient Town', 'Phường Minh An, Hội An, Quảng Nam', 'Hội An', 120000, 'Vé phố cổ 120.000đ', 'Phố đèn lồng cổ kính, chùa Cầu, thả hoa đăng sông Hoài và ăn cao lầu buổi tối', 'UNESCO lantern-lit old town, Japanese Bridge & evening river boats', 'GrabCar / Xe ghép 45 phút (28 km)', 'Minh An Ward, Hoi An Ancient Town, Quang Nam, Vietnam'],
    ['pl-py-13', 15.8752, 108.3745, 'Rừng Dừa Bảy Mẫu', 'Bay Mau Coconut Forest', 'Xã Cẩm Thanh, Hội An, Quảng Nam', 'Hội An', 150000, 'Thuyền thúng ~150.000đ / 2 khách', 'Chèo thuyền thúng xuyên rừng dừa nước xanh mát và xem múa thúng', 'Basket-boat ride through lush water-coconut canals', 'Taxi 45 phút (29 km)', 'Cam Thanh Commune, Hoi An, Quang Nam, Vietnam'],
    ['pl-py-14', 15.9718, 108.0195, 'Công viên Suối Khoáng Nóng Núi Thần Tài', 'Nui Than Tai Hot Springs Park', 'QL14G, Hòa Phú, Hòa Vang, Đà Nẵng', 'Hòa Vang', 450000, 'Vé trọn gói từ 450.000đ', 'Tắm khoáng nóng tự nhiên, tắm bùn, công viên nước giữa rừng núi mát mẻ', 'Natural hot springs, mud baths & mountain water park', 'Xe riêng / Taxi 40 phút (28 km)', 'National Highway 14G, Hoa Phu Commune, Hoa Vang District, Da Nang, Vietnam'],
    ['pl-py-15', 16.0592, 108.2248, 'Công viên APEC (Mái vòm cánh diều)', 'APEC Sculpture Park', 'Đường 2/9, Bình Hiên, Hải Châu, Đà Nẵng', 'Hải Châu', 0, 'Miễn phí', 'Kiến trúc mái vòm trắng uốn lượn nghệ thuật ngay đầu cầu Rồng, chụp ảnh cực đẹp', 'Sculptural sweeping white kite-roof pavilion right beside Dragon Bridge', 'GrabBike 7 phút (2.5 km)', '2/9 Street, Binh Hien Ward, Hai Chau District, Da Nang, Vietnam'],
    ['pl-py-16', 16.0955, 108.2215, 'Cầu Thuận Phước & Công viên Biển Đông', 'Thuan Phuoc Bridge Sunset View', 'Phường Thuận Phước, Hải Châu, Đà Nẵng', 'Vịnh Đà Nẵng', 0, 'Miễn phí', 'Ngắm hoàng hôn buông xuống vịnh Đà Nẵng và cầu treo dây võng dài nhất Việt Nam', 'Golden-hour sunset viewpoint overlooking Da Nang Bay & suspension bridge', 'GrabBike 12 phút (4.8 km)', 'Thuan Phuoc Ward, Hai Chau District, Da Nang, Vietnam'],
    ['pl-py-17', 16.0725, 108.2175, 'Bảo tàng Mỹ thuật Đà Nẵng', 'Da Nang Fine Arts Museum', '78 Lê Duẩn, Hải Châu, Đà Nẵng', 'Hải Châu', 20000, 'Vé 20.000đ / người', 'Không gian nghệ thuật yên tĩnh, mát mẻ trưng bày tác phẩm mỹ thuật miền Trung', 'Quiet air-conditioned museum showcasing Central Vietnam contemporary art', 'GrabBike 10 phút (3.5 km)', '78 Le Duan Street, Hai Chau District, Da Nang, Vietnam'],
    ['pl-py-18', 16.1965, 108.1310, 'Đèo Hải Vân & Hải Vân Quan', 'Hai Van Pass & Historic Gate', 'Hòa Hiệp Bắc, Liên Chiểu, Đà Nẵng', 'Đèo Hải Vân', 0, 'Miễn phí', 'Cung đường đèo ven biển hùng vĩ bậc nhất Việt Nam, check-in Hải Vân Quan mới trùng tu', 'Iconic coastal mountain pass & restored ancient stone fortress gate', 'Thuê xe máy / Xe riêng 50 phút (27 km)', 'Hai Van Pass, Hoa Hiep Bac Ward, Lien Chieu District, Da Nang, Vietnam'],
    ['pl-py-19', 16.0684, 108.2138, 'Chợ Cồn (Thiên đường ăn vặt & mua sắm)', 'Con Market', '290 Hùng Vương, Hải Châu, Đà Nẵng', 'Hải Châu', 100000, 'Vào cổng miễn phí (ăn vặt ~100.000đ)', 'Khu chợ bản địa sầm uất bậc nhất Đà Nẵng với hàng trăm gian ẩm thực & đặc sản khô', 'Bustling local market packed with street-food alleys & dried specialties', 'GrabBike 10 phút (3.8 km)', '290 Hung Vuong Street, Hai Chau District, Da Nang, Vietnam'],
    ['pl-py-20', 16.0018, 108.2662, 'Làng Đá Mỹ Nghệ Non Nước', 'Non Nuoc Stone Carving Village', 'Phường Hòa Hải, Ngũ Hành Sơn, Đà Nẵng', 'Ngũ Hành Sơn', 0, 'Miễn phí tham quan', 'Làng nghề điêu khắc đá cẩm thạch hơn 400 năm tuổi dưới chân Ngũ Hành Sơn', '400-year-old marble sculpture village at the foot of Marble Mountains', 'Đi bộ 3 phút từ Ngũ Hành Sơn', 'Hoa Hai Ward, Ngu Hanh Son District, Da Nang, Vietnam']
];

function deriveOpenHours(category, period, isEn) {
    if (category === 'airport' || category === 'hotel') return isEn ? 'Open 24/7' : 'Mở cửa 24/7';
    if (category === 'food') {
        if (period === 'morning') return '06:00 – 13:30';
        if (period === 'evening') return '16:00 – 23:00';
        return '07:00 – 21:30';
    }
    if (period === 'evening') return '17:00 – 23:00';
    return '07:00 – 18:00';
}

function deriveSignatureItems(highlight, isEn) {
    const parts = String(highlight || '')
        .split(/[,&·+]/)
        .map(s => s.trim())
        .filter(s => s.length >= 4 && s.length <= 44);
    if (parts.length >= 2) return parts.slice(0, 3);
    return isEn ? ['Local favorite', 'Top-voted highlight'] : ['Món / điểm được bình chọn cao'];
}

function derivePlacePhoto(category, idx) {
    if (category === 'hotel') {
        const imgs = ['', '', ''];
        return imgs[idx % imgs.length];
    }
    if (category === 'food') {
        const imgs = ['', '', ''];
        return imgs[idx % imgs.length];
    }
    if (category === 'play') {
        const imgs = ['', '', ''];
        return imgs[idx % imgs.length];
    }
    return '';
}

function mapTuple(row, category, isEn, idx, days) {
    const period = idx % 2 === 0 ? 'lunch' : 'afternoon';
    const hl = isEn ? row[10] : row[9];
    const addrVi = row[5];
    const addrEn = row[12] || row[5];
    return {
        id: row[0],
        name: isEn ? row[4] : row[3],
        category,
        address: isEn ? addrEn : addrVi,
        addressEn: addrEn,
        addressVi: addrVi,
        area: row[6],
        lat: row[1],
        lng: row[2],
        priceVnd: row[7],
        priceNote: row[8],
        openHours: deriveOpenHours(category, period, isEn),
        signatureItems: deriveSignatureItems(hl, isEn),
        imageUrl: derivePlacePhoto(category, idx),
        highlight: hl,
        transportHint: row[11],
        durationMin: category === 'play' ? 90 : 60,
        recommendedPeriod: period,
        selected: false,
        day: Math.min(days, (idx % days) + 1),
        bilingual: {
            name: { vi: row[3], en: row[4] },
            area: { vi: row[6], en: row[6] },
            address: { vi: addrVi, en: addrEn }
        }
    };
}

const DA_NANG_CORE = [
    {
        id: 'pl-ap-1', category: 'airport', lat: 16.0539, lng: 108.1995,
        nameVi: 'Sân bay Quốc tế Đà Nẵng (DAD)', nameEn: 'Da Nang International Airport (DAD)',
        address: 'Duy Tân, Hòa Thuận Tây, Hải Châu, Đà Nẵng', addressEn: 'Duy Tan Street, Hoa Thuan Tay Ward, Hai Chau District, Da Nang, Vietnam', area: 'Hải Châu',
        priceVnd: 110000, priceNoteVi: 'Taxi về trung tâm/biển ~110.000đ', priceNoteEn: 'Taxi to center/beach ~110,000 VND',
        highlightVi: 'Hạ cánh, lấy hành lý và bắt GrabCar/Taxi Xanh SM về khách sạn (15 phút)',
        highlightEn: 'Land, collect luggage & take GrabCar/Taxi to hotel (15 min)',
        transportVi: 'Taxi / GrabCar 15 phút từ cổng ga đến (5.5 km)', transportEn: 'Taxi / GrabCar 15 min from arrival gate (5.5 km)',
        durationMin: 45, recommendedPeriod: 'morning', selected: true, day: 1
    },
    {
        id: 'pl-ht-1', category: 'hotel', lat: 16.0618, lng: 108.2454,
        nameVi: 'Sala Danang Beach Hotel', nameEn: 'Sala Danang Beach Hotel',
        address: '36-38 Lâm Hoành, Phước Mỹ, Sơn Trà, Đà Nẵng', addressEn: '36-38 Lam Hoanh Street, Phuoc My Ward, Son Tra District, Da Nang, Vietnam', area: 'Biển Mỹ Khê',
        priceVnd: 1950000, priceNoteVi: '1.950.000đ / đêm (gồm buffet sáng)', priceNoteEn: '1,950,000 VND / night (incl. breakfast)',
        highlightVi: 'Hồ bơi vô cực tầng 25 nhìn biển Mỹ Khê, đi bộ 2 phút ra bãi tắm',
        highlightEn: '25th-floor infinity pool over My Khe Beach, 2-min walk to sand',
        transportVi: 'Cách sân bay 5.8 km (~15 phút taxi)', transportEn: '5.8 km from airport (~15 min taxi)',
        durationMin: 60, recommendedPeriod: 'afternoon', selected: true, day: 1
    },
    {
        id: 'pl-ht-2', category: 'hotel', lat: 16.0715, lng: 108.2242,
        nameVi: 'Novotel Danang Premier Han River', nameEn: 'Novotel Danang Premier Han River',
        address: '36 Bạch Đằng, Thạch Thang, Hải Châu, Đà Nẵng', addressEn: '36 Bach Dang Street, Thach Thang Ward, Hai Chau District, Da Nang, Vietnam', area: 'Ven sông Hàn',
        priceVnd: 2650000, priceNoteVi: '2.650.000đ / đêm', priceNoteEn: '2,650,000 VND / night',
        highlightVi: 'Ngay trung tâm Bạch Đằng, xem cầu Rồng phun lửa & Sky36 cực tiện',
        highlightEn: 'Riverfront Bach Dang center, easy walk to Dragon Bridge & dining',
        transportVi: 'Cách sân bay 4.2 km (~12 phút taxi)', transportEn: '4.2 km from airport (~12 min taxi)',
        durationMin: 60, recommendedPeriod: 'afternoon', selected: false, day: 1
    },
    {
        id: 'pl-ht-3', category: 'hotel', lat: 16.0402, lng: 108.2489,
        nameVi: 'TMS Hotel Da Nang Beach', nameEn: 'TMS Hotel Da Nang Beach',
        address: '292 Võ Nguyên Giáp, Mỹ An, Ngũ Hành Sơn, Đà Nẵng', addressEn: '292 Vo Nguyen Giap Street, My An Ward, Ngu Hanh Son District, Da Nang, Vietnam', area: 'Biển Mỹ An',
        priceVnd: 2300000, priceNoteVi: '2.300.000đ / đêm', priceNoteEn: '2,300,000 VND / night',
        highlightVi: 'Phòng rộng cho gia đình, sát khu phố Tây An Thượng nhiều quán ăn',
        highlightEn: 'Spacious family suites next to An Thuong dining quarter',
        transportVi: 'Cách sân bay 6.1 km (~16 phút taxi)', transportEn: '6.1 km from airport (~16 min taxi)',
        durationMin: 60, recommendedPeriod: 'afternoon', selected: false, day: 1
    },
    {
        id: 'pl-fd-1', category: 'food', lat: 16.0689, lng: 108.2194,
        nameVi: 'Mì Quảng Bà Mua', nameEn: 'Mi Quang Ba Mua',
        address: '19 Trần Bình Trọng, Hải Châu, Đà Nẵng', addressEn: '19 Tran Binh Trong Street, Hai Chau District, Da Nang, Vietnam', area: 'Hải Châu',
        priceVnd: 75000, priceNoteVi: '55.000 – 85.000đ / người', priceNoteEn: '55,000 – 85,000 VND / person',
        highlightVi: 'Ăn Mì Quảng tôm thịt trứng cút, bánh tráng mè giòn & rau sống Trà Quế',
        highlightEn: 'Signature Mi Quang with shrimp, pork & crisp sesame rice cracker',
        transportVi: 'GrabBike ~10 phút từ biển Mỹ Khê (3.6 km)', transportEn: 'GrabBike ~10 min from My Khe (3.6 km)',
        durationMin: 60, recommendedPeriod: 'lunch', selected: true, day: 1
    },
    {
        id: 'pl-fd-2', category: 'food', lat: 16.0642, lng: 108.2431,
        nameVi: 'Hải sản Bé Mặn', nameEn: 'Be Man Seafood',
        address: 'Lô 8 Võ Nguyên Giáp, Mân Thái, Sơn Trà, Đà Nẵng', addressEn: 'Lot 8 Vo Nguyen Giap Street, Man Thai Ward, Son Tra District, Da Nang, Vietnam', area: 'Biển Mỹ Khê',
        priceVnd: 350000, priceNoteVi: '300.000 – 450.000đ / người', priceNoteEn: '300,000 – 450,000 VND / person',
        highlightVi: 'Tôm hùm nướng phô mai, chip chip hấp sả, mực trứng hấp gừng tươi sống chọn tại bể',
        highlightEn: 'Live-tank clams steamed with lemongrass, grilled squid & garlic prawns',
        transportVi: 'Đi bộ 8 phút hoặc GrabBike 3 phút từ khu Mỹ Khê', transportEn: '8-min walk or 3-min GrabBike from My Khe',
        durationMin: 90, recommendedPeriod: 'evening', selected: true, day: 1
    },
    {
        id: 'pl-fd-3', category: 'food', lat: 16.0734, lng: 108.2212,
        nameVi: 'Bánh tráng cuốn thịt heo Trần', nameEn: 'Tran Pork Rice Paper Rolls',
        address: '4 Lê Duẩn, Hải Châu, Đà Nẵng', addressEn: '4 Le Duan Street, Hai Chau District, Da Nang, Vietnam', area: 'Hải Châu',
        priceVnd: 160000, priceNoteVi: '140.000 – 180.000đ / người', priceNoteEn: '140,000 – 180,000 VND / person',
        highlightVi: 'Thịt heo hai đầu da cuốn bánh ướt + mắm nêm chuẩn vị miền Trung',
        highlightEn: 'Double-skin steamed pork rolls with house fermented anchovy dip',
        transportVi: 'Taxi/GrabBike 10 phút từ cầu Rồng (2.2 km)', transportEn: '10-min ride from Dragon Bridge (2.2 km)',
        durationMin: 70, recommendedPeriod: 'lunch', selected: true, day: 2
    },
    {
        id: 'pl-fd-4', category: 'food', lat: 16.0668, lng: 108.2248,
        nameVi: 'Cộng Cà Phê Bạch Đằng', nameEn: 'Cong Caphe Bach Dang',
        address: '96-98 Bạch Đằng, Hải Châu, Đà Nẵng', addressEn: '96-98 Bach Dang Street, Hai Chau District, Da Nang, Vietnam', area: 'Ven sông Hàn',
        priceVnd: 65000, priceNoteVi: '55.000 – 75.000đ / ly', priceNoteEn: '55,000 – 75,000 VND / drink',
        highlightVi: 'Cà phê cốt dừa, bạc xỉu đá ngồi ban công ngắm sông Hàn mát rượi',
        highlightEn: 'Coconut coffee & iced milk coffee on the Han River balcony',
        transportVi: 'Đi bộ 5 phút từ Chợ Hàn (0.4 km)', transportEn: '5-min walk from Han Market (0.4 km)',
        durationMin: 50, recommendedPeriod: 'afternoon', selected: true, day: 2
    },
    {
        id: 'pl-fd-5', category: 'food', lat: 16.0625, lng: 108.2150,
        nameVi: 'Bánh xèo Bà Dưỡng', nameEn: 'Ba Duong Crispy Pancakes',
        address: 'K280/23 Hoàng Diệu, Hải Châu, Đà Nẵng', addressEn: 'K280/23 Hoang Dieu Street, Hai Chau District, Da Nang, Vietnam', area: 'Hải Châu',
        priceVnd: 95000, priceNoteVi: '80.000 – 110.000đ / người', priceNoteEn: '80,000 – 110,000 VND / person',
        highlightVi: 'Bánh xèo vỏ giòn rụm, nem lụi nướng than chấm nước lèo gan đậu phộng béo thơm',
        highlightEn: 'Sizzling crispy Vietnamese pancakes & lemongrass pork skewers',
        transportVi: 'GrabBike 12 phút từ Mỹ Khê (4.0 km)', transportEn: '12-min GrabBike from My Khe (4.0 km)',
        durationMin: 60, recommendedPeriod: 'evening', selected: true, day: 3
    },
    {
        id: 'pl-fd-6', category: 'food', lat: 16.0512, lng: 108.2462,
        nameVi: 'Bikini Bottom Express (An Thượng)', nameEn: 'Bikini Bottom Express',
        address: '49 An Thượng 2, Mỹ An, Ngũ Hành Sơn, Đà Nẵng', addressEn: '49 An Thuong 2 Street, My An Ward, Ngu Hanh Son District, Da Nang, Vietnam', area: 'Phố Tây An Thượng',
        priceVnd: 150000, priceNoteVi: '120.000 – 180.000đ / người', priceNoteEn: '120,000 – 180,000 VND / person',
        highlightVi: 'Brunch kiểu Âu, burger & sinh tố nhiệt đới sát bãi biển Mỹ An',
        highlightEn: 'All-day brunch, smashed burgers & tropical smoothies near My An Beach',
        transportVi: 'Đi bộ 6 phút từ biển Mỹ Khê (0.5 km)', transportEn: '6-min walk from My Khe Beach (0.5 km)',
        durationMin: 60, recommendedPeriod: 'morning', selected: false, day: 3
    },
    {
        id: 'pl-py-1', category: 'play', lat: 16.0592, lng: 108.2478,
        nameVi: 'Bãi biển Mỹ Khê', nameEn: 'My Khe Beach',
        address: 'Đường Võ Nguyên Giáp, Sơn Trà, Đà Nẵng', addressEn: 'Vo Nguyen Giap Street, Son Tra District, Da Nang, Vietnam', area: 'Biển Mỹ Khê',
        priceVnd: 0, priceNoteVi: 'Miễn phí (ghế dù ~50.000đ)', priceNoteEn: 'Free (lounger ~50,000 VND)',
        highlightVi: 'Tắm biển sáng sớm, chèo SUP đón bình minh hoặc tản bộ cát mịn lúc hoàng hôn',
        highlightEn: 'Early morning swim, sunrise SUP paddling & golden-hour beach walk',
        transportVi: 'Đi bộ 3 phút từ khách sạn ven biển', transportEn: '3-min walk from beachfront hotels',
        durationMin: 90, recommendedPeriod: 'afternoon', selected: true, day: 1
    },
    {
        id: 'pl-py-2', category: 'play', lat: 16.0611, lng: 108.2275,
        nameVi: 'Cầu Rồng & Chợ đêm Sơn Trà', nameEn: 'Dragon Bridge & Son Tra Night Market',
        address: 'Đầu cầu Rồng phía Đông, An Hải Tây, Sơn Trà, Đà Nẵng', addressEn: 'East Dragon Bridge, An Hai Tay Ward, Son Tra District, Da Nang, Vietnam', area: 'Sông Hàn',
        priceVnd: 100000, priceNoteVi: 'Miễn phí tham quan (ăn vặt ~100.000đ)', priceNoteEn: 'Free entry (street snacks ~100,000 VND)',
        highlightVi: 'Ngắm cầu Rồng phun lửa/nước (21:00 T6–CN) & dạo chợ đêm ăn vặt, mua quà',
        highlightEn: 'Watch Dragon Bridge fire/water show (21:00 Fri–Sun) & browse night stalls',
        transportVi: 'GrabBike 7 phút từ Mỹ Khê (2.3 km)', transportEn: '7-min GrabBike from My Khe (2.3 km)',
        durationMin: 90, recommendedPeriod: 'evening', selected: true, day: 1
    },
    {
        id: 'pl-py-3', category: 'play', lat: 16.1003, lng: 108.2775,
        nameVi: 'Bán đảo Sơn Trà & Chùa Linh Ứng', nameEn: 'Son Tra Peninsula & Linh Ung Pagoda',
        address: 'Bãi Bụt, Hoàng Sa, Thọ Quang, Sơn Trà, Đà Nẵng', addressEn: 'Bai But, Hoang Sa Road, Tho Quang Ward, Son Tra District, Da Nang, Vietnam', area: 'Sơn Trà',
        priceVnd: 0, priceNoteVi: 'Miễn phí tham quan (xe máy/taxi ~180.000đ khứ hồi)', priceNoteEn: 'Free entry (round-trip ride ~180,000 VND)',
        highlightVi: 'Chiêm bái tượng Quan Âm cao 67m, ngắm toàn cảnh vịnh Đà Nẵng từ trên cao',
        highlightEn: '67m Lady Buddha statue & panoramic coastal overlook of Da Nang Bay',
        transportVi: 'Taxi / Thuê xe máy 20 phút dọc đường biển Hoàng Sa (9.5 km)', transportEn: '20-min coastal ride along Hoang Sa Rd (9.5 km)',
        durationMin: 120, recommendedPeriod: 'morning', selected: true, day: 2
    },
    {
        id: 'pl-py-4', category: 'play', lat: 16.0029, lng: 108.2634,
        nameVi: 'Danh thắng Ngũ Hành Sơn', nameEn: 'Marble Mountains (Ngu Hanh Son)',
        address: '81 Huyền Trân Công Chúa, Hòa Hải, Ngũ Hành Sơn, Đà Nẵng', addressEn: '81 Huyen Tran Cong Chua Street, Hoa Hai Ward, Ngu Hanh Son District, Da Nang, Vietnam', area: 'Ngũ Hành Sơn',
        priceVnd: 70000, priceNoteVi: 'Vé 40.000đ + thang máy 30.000đ', priceNoteEn: 'Entry 40,000 + lift 30,000 VND',
        highlightVi: 'Khám phá động Huyền Không, chùa Tam Thai và làng đá mỹ nghệ Non Nước',
        highlightEn: 'Explore Huyen Khong Cave, Tam Thai Pagoda & marble carving village',
        transportVi: 'Taxi / GrabCar 18 phút từ trung tâm (8.2 km)', transportEn: '18-min Taxi/GrabCar from center (8.2 km)',
        durationMin: 120, recommendedPeriod: 'morning', selected: true, day: 3
    },
    {
        id: 'pl-py-5', category: 'play', lat: 16.0680, lng: 108.2244,
        nameVi: 'Chợ Hàn (Đặc sản & Quà)', nameEn: 'Han Market (Local Specialties)',
        address: '119 Trần Phú, Hải Châu 1, Hải Châu, Đà Nẵng', addressEn: '119 Tran Phu Street, Hai Chau 1 Ward, Hai Chau District, Da Nang, Vietnam', area: 'Hải Châu',
        priceVnd: 250000, priceNoteVi: 'Dự trù mua quà ~250.000đ', priceNoteEn: 'Souvenir budget ~250,000 VND',
        highlightVi: 'Mua mực rim me, chả bò Đà Nẵng, trà sâm dứa và áo dài may lấy liền',
        highlightEn: 'Shop tamarind glazed squid, Da Nang beef sausage & pandan tea',
        transportVi: 'Taxi / GrabBike 8 phút từ Mỹ Khê (3.1 km)', transportEn: '8-min ride from My Khe (3.1 km)',
        durationMin: 75, recommendedPeriod: 'afternoon', selected: true, day: 3
    },
    {
        id: 'pl-py-6', category: 'play', lat: 15.9977, lng: 107.9881,
        nameVi: 'Sun World Bà Nà Hills (Cầu Vàng)', nameEn: 'Sun World Ba Na Hills & Golden Bridge',
        address: 'Thôn An Sơn, Hòa Ninh, Hòa Vang, Đà Nẵng', addressEn: 'An Son Village, Hoa Ninh Commune, Hoa Vang District, Da Nang, Vietnam', area: 'Hòa Vang (ngoại ô)',
        priceVnd: 950000, priceNoteVi: 'Vé cáp treo ~950.000đ / người lớn', priceNoteEn: 'Cable car ticket ~950,000 VND / adult',
        highlightVi: 'Check-in Cầu Vàng trên mây, Làng Pháp, vườn hoa Le Jardin và Fantasy Park',
        highlightEn: 'Golden Bridge in the clouds, French Village & alpine cable car',
        transportVi: 'Xe riêng / GrabCar khứ hồi 45 phút mỗi chiều (~26 km)', transportEn: 'Private car / GrabCar 45 min each way (~26 km)',
        durationMin: 300, recommendedPeriod: 'morning', selected: false, day: 2
    }
];

const GENERIC_CITY_COORDS = {
    'ho chi minh': [10.7769, 106.7009], 'saigon': [10.7769, 106.7009], 'sai gon': [10.7769, 106.7009],
    'ha noi': [21.0285, 105.8542], 'hanoi': [21.0285, 105.8542],
    'da nang': [16.0544, 108.2222], 'phu quoc': [10.227, 103.9672],
    'nha trang': [12.2388, 109.1967], 'da lat': [11.9404, 108.4583],
    'hue': [16.4637, 107.5909], 'quy nhon': [13.782, 109.2197],
    'can tho': [10.0452, 105.7469], 'hai phong': [20.8449, 106.6881],
    'vinh': [18.6796, 105.6813], 'van don': [21.1178, 107.4142], 'ha long': [21.1178, 107.4142],
    'con dao': [8.7318, 106.629], 'buon ma thuot': [12.6683, 108.1203],
    'tuy hoa': [13.0496, 109.3337], 'pleiku': [14.0045, 108.0172],
    'chu lai': [15.4061, 108.7056], 'dong hoi': [17.515, 106.5906],
    'dien bien': [21.3975, 103.0078], 'ca mau': [9.1756, 105.1794],
    'rach gia': [9.9597, 105.1338], 'thanh hoa': [19.9017, 105.4678],
    'sa pa': [22.3364, 103.8438], 'sapa': [22.3364, 103.8438],
    'ninh binh': [20.2506, 105.9745], 'mui ne': [10.9332, 108.2872], 'phan thiet': [10.9332, 108.2872],
    'vung tau': [10.346, 107.0843], 'hoi an': [15.8801, 108.338],
    'ha giang': [22.8233, 104.9836], 'moc chau': [20.8489, 104.6401],
    'shanghai': [31.2304, 121.4737], 'thuong hai': [31.2304, 121.4737],
    'beijing': [39.9042, 116.4074], 'bac kinh': [39.9042, 116.4074],
    'guangzhou': [23.1291, 113.2644], 'quang chau': [23.1291, 113.2644],
    'chengdu': [30.5728, 104.0668], 'thanh do': [30.5728, 104.0668],
    'shenzhen': [22.5431, 114.0579], 'tham quyen': [22.5431, 114.0579],
    'chongqing': [29.563, 106.5516], 'trung khanh': [29.563, 106.5516],
    'hangzhou': [30.2741, 120.1551], 'hang chau': [30.2741, 120.1551],
    'hong kong': [22.3193, 114.1694], 'taipei': [25.033, 121.5654], 'dai bac': [25.033, 121.5654],
    'kaohsiung': [22.6273, 120.3014], 'cao hung': [22.6273, 120.3014],
    'taichung': [24.1477, 120.6736], 'dai trung': [24.1477, 120.6736],
    'tokyo': [35.6762, 139.6503], 'osaka': [34.6937, 135.5023],
    'fukuoka': [33.5902, 130.4017], 'nagoya': [35.1815, 136.9066],
    'seoul': [37.5665, 126.978], 'busan': [35.1796, 129.0756], 'jeju': [33.4996, 126.5312],
    'bangkok': [13.7563, 100.5018], 'phuket': [7.8804, 98.3923], 'chiang mai': [18.7883, 98.9853],
    'singapore': [1.3521, 103.8198], 'kuala lumpur': [3.139, 101.6869], 'penang': [5.4141, 100.3288],
    'jakarta': [-6.2088, 106.8456], 'bali': [-8.4095, 115.1889], 'manila': [14.5995, 120.9842],
    'phnom penh': [11.5564, 104.9282], 'siem reap': [13.3633, 103.8564],
    'vientiane': [17.9757, 102.6331], 'vieng chan': [17.9757, 102.6331], 'luang prabang': [19.8833, 102.1347],
    'sydney': [-33.8688, 151.2093], 'melbourne': [-37.8136, 144.9631],
    'paris': [48.8566, 2.3522], 'frankfurt': [50.1109, 8.6821], 'london': [51.5072, -0.1276],
    'los angeles': [34.0522, -118.2437], 'san francisco': [37.7749, -122.4194], 'new york': [40.7128, -74.006],
    'dubai': [25.2048, 55.2708], 'doha': [25.2854, 51.531], 'istanbul': [41.0082, 28.9784]
};

function resolveGenericCenter(dest) {
    const k = normalizeKey(dest);
    for (const [name, coord] of Object.entries(GENERIC_CITY_COORDS)) {
        if (k.includes(name)) return coord;
    }
    return [16.05, 108.22];
}

function buildGenericPlaces(dest, isEn, hotelStars, hotelArea, hotelPerNight, days) {
    const [baseLat, baseLng] = resolveGenericCenter(dest);
    const areaLabel = hotelArea || (isEn ? 'City Center' : 'Trung tâm');
    const list = [
        {
            id: 'pl-ap-1', category: 'airport', lat: baseLat - 0.032, lng: baseLng - 0.038,
            name: isEn ? `${dest} International Airport` : `Sân bay ${dest}`,
            address: isEn ? `Airport Terminal, ${dest}` : `Nhà ga đến, Sân bay ${dest}`,
            area: isEn ? 'Airport Zone' : 'Khu sân bay',
            priceVnd: 150000, priceNote: isEn ? 'Transfer ~150,000 VND' : 'Taxi về trung tâm ~150.000đ',
            highlight: isEn ? 'Arrival, baggage claim & express transfer into town' : 'Hạ cánh, lấy hành lý và di chuyển về trung tâm',
            transportHint: isEn ? 'Taxi / GrabCar ~20 min' : 'Taxi / GrabCar ~20 phút',
            durationMin: 45, recommendedPeriod: 'morning', selected: true, day: 1
        },
        {
            id: 'pl-ht-1', category: 'hotel', lat: baseLat + 0.006, lng: baseLng + 0.012,
            name: `${dest} Heritage Boutique Hotel`,
            address: dest,
            area: areaLabel, priceVnd: hotelPerNight,
            priceNote: `${hotelPerNight.toLocaleString('vi-VN')} ₫ / ${isEn ? 'night' : 'đêm'} (${hotelStars})`,
            highlight: isEn ? 'Buffet breakfast, quiet rooms & walkable dining' : 'Gồm buffet sáng, phòng yên tĩnh, gần khu ăn uống',
            transportHint: isEn ? '15 min from airport' : 'Cách sân bay 15 phút taxi',
            durationMin: 60, recommendedPeriod: 'afternoon', selected: true, day: 1
        },
        {
            id: 'pl-ht-2', category: 'hotel', lat: baseLat + 0.019, lng: baseLng + 0.025,
            name: `The Horizon Resort & Spa ${dest}`,
            address: dest,
            area: isEn ? 'Waterfront' : 'Khu cảnh đẹp', priceVnd: Math.round(hotelPerNight * 1.35),
            priceNote: `${Math.round(hotelPerNight * 1.35).toLocaleString('vi-VN')} ₫ / ${isEn ? 'night' : 'đêm'}`,
            highlight: isEn ? 'Infinity pool, spa & sunset views' : 'Hồ bơi vô cực, spa và view hoàng hôn',
            transportHint: isEn ? '20 min from airport' : 'Cách sân bay 20 phút taxi',
            durationMin: 60, recommendedPeriod: 'afternoon', selected: false, day: 1
        }
    ];

    const isDomesticVn = /\b(viet\s*nam|vietnam|ha\s*noi|hanoi|da\s*nang|danang|ho\s*chi\s*minh|saigon|sai\s*gon|phu\s*quoc|nha\s*trang|da\s*lat|dalat|hue|hoi\s*an|sapa|sa\s*pa|ha\s*long|halong|can\s*tho|vung\s*tau|quy\s*nhon|ninh\s*binh|mui\s*ne|phan\s*thiet|hai\s*phong|con\s*dao|vinh|tuy\s*hoa|pleiku|buon\s*ma\s*thuot|dong\s*hoi|dien\s*bien|ca\s*mau|rach\s*gia|thanh\s*hoa|ha\s*giang|moc\s*chau)\b/i.test(normalizeKey(dest));
    const foodTemplatesVi = isDomesticVn ? [
        'Quán Phở / Mì Đặc Sản Bản Địa', 'Hải Sản & Nướng Than Hoa Đêm', 'Cà Phê Rang Xay Phố Cổ', 'Khu Ẩm Thực Chợ Trung Tâm',
        'Bánh Xèo & Nem Lụi Truyền Thống', 'Quán Cơm Nhà Đặc Sản Vùng', 'Bún Cá / Bún Hải Sản Sáng', 'Tiệm Bánh Mì Gia Truyền',
        'Quán Ốc & Ăn Vặt Chiều', 'Chè & Tráng Miệng Địa Phương', 'Lẩu Đặc Sản Nổi Tiếng', 'Quán Cà Phê Ngắm Cảnh Cao',
        'Nhà Hàng Gia Đình Sân Vườn', 'Phố Ăn Đêm Đường Phố', 'Quán Bún Bò / Mì Cay Nóng', 'Tiệm Trà & Bánh Ngọt Thủ Công',
        'Quán Gỏi & Món Cuốn Tươi', 'Bữa Sáng Dimsum / Bánh Cuốn', 'Quán Bia Thủ Công & Tapas', 'Quán Đặc Sản Mua Mang Về'
    ] : [
        'Quán Mì & Súp Đặc Sản Bản Địa', 'Ẩm Thực Nướng Than Hoa Đêm', 'Cà Phê Rang Xay Phố Cổ', 'Khu Ẩm Thực Chợ Trung Tâm',
        'Món Cuốn & Bánh Truyền Thống Bản Địa', 'Nhà Hàng Cơm Gia Đình Địa Phương', 'Quán Ăn Sáng Truyền Thống', 'Tiệm Bánh Nướng Gia Truyền',
        'Quán Ăn Vặt & Món Xào Chiều', 'Tráng Miệng & Đồ Ngọt Địa Phương', 'Lẩu Đặc Sản Nổi Tiếng', 'Quán Cà Phê Ngắm Cảnh Cao',
        'Nhà Hàng Gia Đình Sân Vườn', 'Phố Ăn Đêm Đường Phố', 'Quán Mì Cay Nóng Địa Phương', 'Tiệm Trà & Bánh Ngọt Thủ Công',
        'Quán Salad & Món Tươi Bản Địa', 'Bữa Sáng Dimsum & Điểm Tâm', 'Quán Bia Thủ Công & Đồ Nhắm', 'Cửa Hàng Đặc Sản Mua Mang Về'
    ];
    const foodTemplatesEn = [
        'Heritage Regional Noodle House', 'Charcoal Night Grill & Seafood', 'Old Quarter Specialty Roastery', 'Central Market Street Eats',
        'Traditional Savory Pancakes', 'Local Family Kitchen', 'Morning Fish Noodle Shop', 'Artisan Local Sandwich Bakery',
        'Evening Tapas & Shellfish Alley', 'Local Sweet Soup & Desserts', 'Signature Regional Hotpot', 'Rooftop View Coffee Lounge',
        'Garden Courtyard Dining', 'Night Market Food Strip', 'Spicy Broth Noodle Corner', 'Artisan Tea & Pastry House',
        'Fresh Herb Rolls & Salads', 'Morning Steamed Rice Rolls', 'Craft Beer & Local Skewers', 'Regional Delicacies Bistro'
    ];
    const playTemplatesVi = [
        'Điểm Ngắm Cảnh & Phố Đi Bộ', 'Di Tích Văn Hóa & Chùa Cổ', 'Khu Sinh Thái & Thiên Nhiên', 'Chợ Đêm & Đặc Sản Quà Tặng',
        'Bảo Tàng Lịch Sử & Nghệ Thuật', 'Quảng Trường & Cầu Biểu Tượng', 'Bãi Biển / Hồ Cảnh Quan Sáng', 'Đỉnh Đồi Ngắm Hoàng Hôn',
        'Làng Nghề Thủ Công Truyền Thống', 'Công Viên Giải Trí & Cáp Treo', 'Khu Phố Cổ & Kiến Trúc Di Sản', 'Suối Khoáng Nóng / Spa Thiên Nhiên',
        'Chợ Bản Địa Buổi Sáng', 'Tuyến Đường Ven Biển / Đèo Đẹp', 'Không Gian Triển Lãm Nghệ Thuật', 'Vườn Hoa / Công Viên Xanh',
        'Điểm Chèo Thuyền / Thể Thao Nước', 'Phố Cà Phê & Hiệu Sách Độc Lập', 'Show Biểu Diễn Văn Hóa Tối', 'Khu Mua Sắm Đặc Sản Sân Bay'
    ];
    const playTemplatesEn = [
        'Scenic Promenade & Overlook', 'Historic Temple & Cultural Landmark', 'Nature Reserve & Eco Trail', 'Night Market & Souvenirs',
        'History & Fine Arts Museum', 'Iconic Bridge & Civic Square', 'Morning Beach / Lakeside Walk', 'Sunset Hilltop Viewpoint',
        'Traditional Craft Village', 'Theme Park & Cable Car', 'Heritage Old Quarter Walk', 'Hot Springs & Wellness Park',
        'Morning Local Market', 'Scenic Coastal / Mountain Drive', 'Contemporary Art Pavilion', 'Botanical Garden & Park',
        'Kayak & Water Sports Cove', 'Indie Bookshop & Cafe Street', 'Evening Cultural Show', 'Local Specialty Shopping Hub'
    ];

    for (let i = 0; i < 20; i++) {
        const ang = (i * 0.63) % (Math.PI * 2);
        const rad = 0.008 + (i % 5) * 0.007;
        const price = 50000 + (i % 6) * 45000;
        list.push({
            id: `pl-fd-${i + 1}`, category: 'food',
            lat: Math.round((baseLat + Math.sin(ang) * rad) * 10000) / 10000,
            lng: Math.round((baseLng + Math.cos(ang) * rad) * 10000) / 10000,
            name: `${isEn ? foodTemplatesEn[i] : foodTemplatesVi[i]} · ${dest}`,
            address: dest,
            area: dest,
            priceVnd: price, priceNote: `~${price.toLocaleString('vi-VN')} ₫`,
            highlight: isEn ? `Local specialty dish #${i + 1} recommended in ${dest}` : `Món ngon bản địa đặc trưng #${i + 1} tại ${dest}`,
            transportHint: isEn ? 'GrabBike / Taxi 8–15 min' : 'GrabBike / Taxi 8–15 phút',
            durationMin: 60, recommendedPeriod: i % 2 === 0 ? 'lunch' : 'evening',
            selected: i < 5, day: Math.min(days, (i % days) + 1)
        });
    }

    for (let i = 0; i < 20; i++) {
        const ang = (i * 0.71 + 0.4) % (Math.PI * 2);
        const rad = 0.01 + (i % 5) * 0.009;
        const price = i % 3 === 0 ? 0 : 80000 + (i % 4) * 50000;
        list.push({
            id: `pl-py-${i + 1}`, category: 'play',
            lat: Math.round((baseLat + Math.sin(ang) * rad) * 10000) / 10000,
            lng: Math.round((baseLng + Math.cos(ang) * rad) * 10000) / 10000,
            name: `${isEn ? playTemplatesEn[i] : playTemplatesVi[i]} · ${dest}`,
            address: dest,
            area: dest,
            priceVnd: price, priceNote: price === 0 ? (isEn ? 'Free' : 'Miễn phí') : `~${price.toLocaleString('vi-VN')} ₫`,
            highlight: isEn ? `Curated landmark / activity #${i + 1} in ${dest}` : `Điểm tham quan / trải nghiệm nổi bật #${i + 1} tại ${dest}`,
            transportHint: isEn ? 'Taxi / GrabCar 10–20 min' : 'Taxi / GrabCar 10–20 phút',
            durationMin: 90, recommendedPeriod: i % 2 === 0 ? 'morning' : 'afternoon',
            selected: i < 5, day: Math.min(days, (i % days) + 1)
        });
    }

    return list;
}

function applyDefaultSelection(places, days) {
    let pickedAirport = false;
    let pickedHotel = false;
    return places.map(p => {
        if (p.category === 'airport' && !pickedAirport) {
            pickedAirport = true;
            return { ...p, selected: true, day: days, days: [days] };
        }
        if (p.category === 'hotel' && !pickedHotel) {
            pickedHotel = true;
            return { ...p, selected: true, day: 1, days: [1] };
        }
        return { ...p, selected: false, days: [] };
    });
}

function buildDemoPlaces(input, hotelPerNight) {
    const isEn = input.lang === 'en';
    const dest = input.destination || 'Đà Nẵng';
    const days = Math.max(1, Math.min(14, Number(input.days || 3)));
    const sideCityItems = buildYangtzeSideCityPlaces(input, isEn, days);
    if (isShanghaiDestination(dest)) {
        const shItems = buildShanghaiPlaces(input, isEn, days);
        return applyDefaultSelection([...shItems, ...sideCityItems], days);
    }
    if ((isSuzhouKey(dest) || isHangzhouKey(dest)) && sideCityItems.length > 0) {
        return applyDefaultSelection(sideCityItems, days);
    }
    const isDaNang = normalizeKey(dest).includes('da nang');

    if (!isDaNang) {
        const generic = buildGenericPlaces(dest, isEn, input.hotelStars || '4★', input.hotelArea, hotelPerNight, days).map((p, idx) => ({
            ...p,
            openHours: deriveOpenHours(p.category, p.recommendedPeriod, isEn),
            signatureItems: deriveSignatureItems(p.highlight, isEn),
            imageUrl: derivePlacePhoto(p.category, idx)
        }));
        return applyDefaultSelection(generic, days);
    }

    const core = DA_NANG_CORE.map((item, idx) => {
        const hl = isEn ? item.highlightEn : item.highlightVi;
        const addrEn = item.addressEn || `${item.address}, Vietnam`;
        return {
            id: item.id,
            name: isEn ? item.nameEn : item.nameVi,
            category: item.category,
            address: isEn ? addrEn : item.address,
            addressEn: addrEn,
            addressVi: item.address,
            area: item.area,
            lat: item.lat,
            lng: item.lng,
            priceVnd: item.priceVnd,
            priceNote: isEn ? item.priceNoteEn : item.priceNoteVi,
            openHours: deriveOpenHours(item.category, item.recommendedPeriod, isEn),
            signatureItems: deriveSignatureItems(hl, isEn),
            imageUrl: derivePlacePhoto(item.category, idx),
            highlight: hl,
            transportHint: isEn ? item.transportEn : item.transportVi,
            durationMin: item.durationMin,
            recommendedPeriod: item.recommendedPeriod,
            selected: item.selected,
            day: Math.min(days, item.day),
            bilingual: {
                name: { vi: item.nameVi, en: item.nameEn },
                area: { vi: item.area, en: item.area },
                address: { vi: item.address, en: addrEn }
            }
        };
    });

    const extraFood = DA_NANG_EXTRA_FOOD.map((r, i) => mapTuple(r, 'food', isEn, i, days));
    const extraPlay = DA_NANG_EXTRA_PLAY.map((r, i) => mapTuple(r, 'play', isEn, i, days));
    return applyDefaultSelection([...core, ...extraFood, ...extraPlay], days);
}

module.exports = { buildDemoPlaces, resolveGenericCenter };
