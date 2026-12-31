'use strict';

const {
    SHANGHAI_EXTRA_FOOD,
    SHANGHAI_EXTRA_PLAY,
    SHANGHAI_ENRICH_MAP,
    mapCuratedPlace
} = require('./yangtze-delta-data');

function normalizeKey(str) {
    return String(str || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .trim();
}

function isShanghaiDestination(dest) {
    const k = normalizeKey(dest);
    return k.includes('shanghai') || k.includes('thuong hai') || k === 'pvg';
}

function buildHotelUrl(name, input) {
    const kw = encodeURIComponent(`${name} Shanghai`);
    const ci = encodeURIComponent(input.departDate || '');
    const co = encodeURIComponent(input.returnDate || '');
    return `https://www.trip.com/hotels/list?keyword=${kw}&checkin=${ci}&checkout=${co}`;
}

function buildShanghaiFlights(input, links, totalGuests, cabin) {
    const isEn = input.lang === 'en';
    const route = `${input.origin || 'TP. Hồ Chí Minh'} → ${input.destination || 'Thượng Hải'} (PVG)`;
    return [
        {
            id: 'fl-sh-1',
            airline: 'China Eastern Airlines',
            route,
            departureTime: '02:00',
            arrivalTime: '07:15',
            duration: '3h 15m',
            stops: isEn ? 'Direct' : 'Bay thẳng',
            cabin,
            estimatedPriceVnd: 9500000 * totalGuests,
            badge: isEn ? 'Best Balance' : 'Cân bằng nhất',
            reason: isEn
                ? 'Direct PVG flight (~8.5–11.57M VND/pax), includes 1–2 checked bags (23 kg), 8 kg carry-on & meals.'
                : 'Bay thẳng PVG (~8.5–11.57tr/người), gồm 1–2 kiện ký gửi 23 kg, 8 kg xách tay và suất ăn.',
            bookingUrl: links.flightsUrl
        },
        {
            id: 'fl-sh-2',
            airline: 'Spring Airlines',
            route,
            departureTime: '23:05',
            arrivalTime: '04:05',
            duration: '4h 00m',
            stops: isEn ? 'Direct' : 'Bay thẳng',
            cabin,
            estimatedPriceVnd: 5800000 * totalGuests,
            badge: isEn ? 'Best Value' : 'Tiết kiệm nhất',
            reason: isEn
                ? 'Shanghai-based budget carrier (5.13–7.5M VND round-trip/pax); checked baggage purchased separately.'
                : 'Hãng giá rẻ đặt trụ sở tại Thượng Hải (5.13–7.5tr khứ hồi/người); hành lý ký gửi mua riêng.',
            bookingUrl: links.flightsUrl
        },
        {
            id: 'fl-sh-3',
            airline: 'Vietnam Airlines',
            route,
            departureTime: '08:40',
            arrivalTime: '13:15',
            duration: '3h 35m',
            stops: isEn ? 'Direct' : 'Bay thẳng',
            cabin,
            estimatedPriceVnd: 10500000 * totalGuests,
            badge: isEn ? 'Full Service' : 'Đầy đủ dịch vụ',
            reason: isEn
                ? 'Full-service direct carrier (9–12.5M VND round-trip/pax) with 23 kg checked baggage & meals.'
                : 'Hãng truyền thống bay thẳng (9–12.5tr khứ hồi/người), gồm 23 kg ký gửi và suất ăn nóng.',
            bookingUrl: links.flightsUrl
        },
        {
            id: 'fl-sh-4',
            airline: 'VietJet Air',
            route,
            departureTime: '21:25',
            arrivalTime: '02:25',
            duration: '4h 00m',
            stops: isEn ? 'Direct' : 'Bay thẳng',
            cabin,
            estimatedPriceVnd: 6200000 * totalGuests,
            badge: isEn ? 'Night Direct' : 'Bay đêm thẳng',
            reason: isEn
                ? '~1 direct flight/day; includes 7 kg carry-on, checked baggage extra. Book 2–4 months early to save 25–48%.'
                : '~1 chuyến thẳng/ngày; gồm 7 kg xách tay, ký gửi mua thêm. Đặt sớm 2–4 tháng tiết kiệm 25–48%.',
            bookingUrl: links.flightsUrl
        }
    ];
}

// [id, name, stars, area, addressEn, distanceNote, rating, nightly, propertyType, lat, lng, reasonVi, reasonEn, selected]
const SHANGHAI_HOTEL_ROWS = [
    ['ht-sh-1', 'JI Hotel (Shanghai People\'s Square)', '4★', 'People\'s Square', '212 North Chongqing Road, Huangpu District, Shanghai, China', 'Near Metro Lines 1, 2, 8 · Central Huangpu', '9.5 / 10', 2184000, 'hotel', 31.2314, 121.4694, 'Gần ga Metro 1, 2, 8 (9.544 đánh giá); phòng tối giản hiện đại, cực tiện đi khắp Thượng Hải.', 'Near Metro Lines 1, 2, 8 (9,544 reviews); modern minimalist rooms, ideal transit hub.', true],
    ['ht-sh-2', 'Jinjiang Metropolo Shanghai Xintiandi Hotel', '4★', 'Dapuqiao / Xintiandi', '123 Mengzi Road, Huangpu District, Shanghai, China', 'Near Metro · Surrounded by local restaurants', '9.6 / 10', 1291000, 'hotel', 31.2098, 121.4754, 'Điểm cực cao 9.6/10 (5.561 đánh giá), gần Metro, nhiều quán ăn xung quanh, có xe đạp trước cửa.', 'Top-rated 9.6/10 (5,561 reviews), near Metro, surrounded by dining, bikes out front.', false],
    ['ht-sh-3', 'Metropolo Xin Cheng Hotel, The Bund', '4★', 'The Bund', '180 Middle Jiangxi Road, Huangpu District, Shanghai, China', 'Walkable to The Bund & Nanjing Road', '9.6 / 10', 2445000, 'hotel', 31.2371, 121.4867, 'Kiến trúc Art Deco cổ điển (3.249 đánh giá), đi bộ thẳng ra Bến Thượng Hải & phố Nam Kinh.', 'Classic Art Deco stay (3,249 reviews), walkable to The Bund & Nanjing Road.', false],
    ['ht-sh-4', 'Metropolo Nanjing Road Nanjing Hotel', '4★', 'People\'s Square / Nanjing Rd', '200 South Shanxi Road, Huangpu District, Shanghai, China', 'Walkable to Nanjing Rd & The Bund', '9.5 / 10', 2379000, 'hotel', 31.2375, 121.4823, '6.894 đánh giá trên Trip.com, đối diện nhiều quán ăn địa phương, sát phố đi bộ Nam Kinh.', '6,894 Trip.com reviews, dining across the street, steps from Nanjing Rd Pedestrian St.', false],
    ['ht-sh-5', 'Shanghai Jinjiang Metropolo East Nanjing Rd', '4★', 'The Bund', 'No. 98 East Nanjing Road, Huangpu District, Shanghai, China', 'Near The Bund & East Nanjing Rd · Metro Line 2', '9.4 / 10', 2410000, 'hotel', 31.2389, 121.4883, 'Nằm tại số 98 đường Nam Kinh Đông sát Bến Thượng Hải, gần Metro Line 2 (đi thẳng PVG), phòng có bồn tắm.', 'Located at No. 98 East Nanjing Rd near The Bund and Metro Line 2 (direct to PVG), rooms feature bathtubs.', false, '上海外滩南京路步行街锦江都城酒店 · 上海市黄浦区南京东路98号'],
    ['ht-sh-6', 'JI Hotel (People\'s Square Nanjing Road)', '4★', 'People\'s Square', '228 Middle Fujian Road, Huangpu District, Shanghai, China', 'Central Nanjing Road · Foreign-guest friendly', '9.4 / 10', 1412000, 'hotel', 31.2354, 121.4810, 'Giá cực tốt từ 1.41tr/đêm (6.446 đánh giá), phòng sạch và nhân viên hỗ trợ khách quốc tế nhiệt tình.', 'Great value from 1.41M VND/night (6,446 reviews); spotless rooms, helpful staff for foreign guests.', false],
    ['ht-sh-7', 'JI Hotel (People\'s Square Fuzhou Road)', '4★', 'People\'s Square', '142 Middle Zhejiang Road, Huangpu District, Shanghai, China', 'Next to Nanjing Rd · 900m from The Bund', '9.1 / 10', 2090000, 'hotel', 31.2342, 121.4789, 'Sát phố đi bộ Nam Kinh, cách Bến Thượng Hải 900m, dưới nhà có rất nhiều nhà hàng.', 'Next to Nanjing Rd Pedestrian St, 900m from The Bund, packed with restaurants downstairs.', false],
    ['ht-sh-8', 'JI Hotel (The Bund Jinling East Road)', '4★', 'The Bund', '33 South Henan Road, Huangpu District, Shanghai, China', '100m from Yuyuan Garden Metro Station', '8.9 / 10', 1840000, 'hotel', 31.2292, 121.4876, 'Chỉ cách ga Metro Vườn Dự Viên 100m (8.708 đánh giá), thuận tiện tham quan phố cổ & Bến Thượng Hải.', '100m from Yuyuan Garden Metro (8,708 reviews), ideal for Yu Garden & The Bund.', false],
    ['ht-sh-9', 'Metropolo YMCA Hotel, People\'s Square', '4★', 'Huaihai Rd / People\'s Square', '123 South Tibet Road, Huangpu District, Shanghai, China', 'Right behind Metro Line 2 · 500 CNY deposit', '9.5 / 10', 2078000, 'hotel', 31.2294, 121.4785, 'Ngay sau ga Metro Line 2 (3.307 đánh giá); lưu ý đặt cọc hoàn lại 500 CNY khi nhận phòng.', 'Right behind Metro Line 2 (3,307 reviews); requires a 500 CNY refundable check-in deposit.', false],
    ['ht-sh-10', 'Metropolo Dahua Hotel Jing\'an Temple', '4★', 'Jing\'an', '918 West Yan\'an Road, Changning District, Shanghai, China', 'Quiet soundproof windows · Afternoon tea', '9.5 / 10', 1376000, 'hotel', 31.2194, 121.4326, 'Cửa sổ cách âm tốt, có trà chiều sảnh, cho thuê xe đạp dạo khu Tô Giới Pháp gần đó.', 'Well-sealed quiet windows, lobby afternoon tea, bike rentals near French Concession.', false],
    ['ht-sh-11', 'Waldorf Astoria Shanghai on the Bund', '5★', 'The Bund', '2 Zhongshan East 1st Road, Huangpu District, Shanghai, China', 'Direct Huangpu River skyline views', '9.6 / 10', 8500000, 'hotel', 31.2344, 121.4906, 'Khách sạn 5★ biểu tượng nhìn trực diện sông Hoàng Phố và đường chân trời Lục Gia Chủy.', 'Iconic 5★ landmark with direct Huangpu River & Lujiazui skyline views.', false],
    ['ht-sh-12', 'People\'s Square Serviced Apartment', '4★', 'People\'s Square', '188 North Tibet Road, Huangpu District, Shanghai, China', 'Central Duplex · HD Projector · Family stay', '9.0 / 10', 1700000, 'home', 31.2356, 121.4750, 'Căn hộ / Duplex trung tâm Quảng trường Nhân Dân có máy chiếu HD, phù hợp nhóm bạn hoặc gia đình.', 'Central People\'s Square serviced apartment/duplex with HD projector for groups & families.', false],
    ['ht-sh-13', 'Wanhe Zhizhen Hotel (Dapuqiao)', '4★', 'Dapuqiao / Tianzifang', 'No. 679-1 Xujiahui Road, Huangpu District, Shanghai, China', '350m to Tianzifang · Metro Line 9 Dapuqiao', '9.4 / 10', 1950000, 'hotel', 31.2063, 121.4697, 'Chỉ cách Điền Tử Phường 350m, ngay ga Dapuqiao Line 9 đi thẳng Disney (đổi Line 11 tại Xujiahui).', '350m walk to Tianzifang, right by Dapuqiao Metro Line 9 (easy transfer to Disneyland Line 11).', false, '上海万和至臻酒店(打浦桥店) · 上海市黄浦区徐家汇路679-1号']
];

function buildShanghaiHotels(input, nights, rooms) {
    const isEn = input.lang === 'en';
    const reviewTag = isEn ? 'Guest reviews · Trip.com / Google' : 'Đánh giá khách lưu trú · Trip.com / Google';
    return SHANGHAI_HOTEL_ROWS.map((r, idx) => {
        const [id, name, stars, area, addressEn, distanceNote, rating, nightly, propertyType, lat, lng, reasonVi, reasonEn, selected, addressLocal] = r;
        const scoreNum = parseFloat(rating);
        return {
            id,
            name,
            stars,
            propertyType,
            area,
            address: addressEn,
            addressEn,
            addressVi: addressEn.replace(/, Shanghai, China$/i, ', Thượng Hải, Trung Quốc'),
            ...(addressLocal ? { addressLocal } : {}),
            distanceNote,
            lat,
            lng,
            rating,
            ratingLabel: scoreNum >= 9.3 ? (isEn ? 'Superb' : 'Xuất sắc') : (isEn ? 'Very Good' : 'Tuyệt vời'),
            imageUrl: '',
            images: [],
            roomType: propertyType === 'home'
                ? (isEn ? 'Serviced Apartment · Living & Projector' : 'Căn hộ dịch vụ · Phòng khách & Máy chiếu')
                : (isEn ? 'Superior King / Twin Room · 28–35 m²' : 'Phòng Superior King / Twin · 28–35 m²'),
            estimatedNightlyVnd: nightly,
            nightlyPriceVnd: nightly,
            totalEstimatedVnd: nightly * nights * rooms,
            freeCancellation: true,
            breakfastIncluded: idx < 5 || stars === '5★',
            hasPool: stars === '5★',
            nearBeach: false,
            hasBidet: stars === '5★',
            bidetNote: stars === '5★'
                ? (isEn ? 'Smart washlet available in luxury suites' : 'Có nắp rửa điện tử tại hạng phòng cao cấp')
                : (isEn ? 'Confirm bidet/washlet directly on Trip.com before booking' : 'Cần kiểm tra lại vòi xịt trực tiếp trên Trip.com trước khi đặt'),
            badge: idx === 0 ? (isEn ? 'Top Pick' : 'Đề xuất hàng đầu') : (idx === 1 ? (isEn ? 'Best Rating & Value' : 'Điểm cao · Giá tốt') : ''),
            reason: isEn ? reasonEn : reasonVi,
            highlights: isEn
                ? ['Trip.com verified score', 'Near Shanghai Metro', 'Easy access to The Bund & Nanjing Rd']
                : ['Điểm đánh giá Trip.com cao', 'Gần tuyến Metro Thượng Hải', 'Tiện đi Bến Thượng Hải & Phố Nam Kinh'],
            amenities: isEn
                ? ['High-speed Wi-Fi', 'Slippers & Toothbrush set', 'Electric Kettle', 'Air Conditioning / Heating', 'Hair Dryer', '24/7 Front Desk', 'Luggage Storage']
                : ['Wi-Fi miễn phí', 'Dép đi trong phòng', 'Bàn chải & đồ vệ sinh', 'Ấm đun nước', 'Điều hòa / Sưởi ấm mùa đông', 'Máy sấy tóc', 'Gửi hành lý miễn phí'],
            ratingsBreakdown: { location: Math.min(9.9, scoreNum + 0.2), cleanliness: scoreNum, service: Math.max(8.8, scoreNum - 0.1), facilities: Math.max(8.7, scoreNum - 0.2) },
            reviews: [{ author: 'Trip.com / Google', travelerType: isEn ? 'Verified Guest' : 'Khách lưu trú', score: rating.split(' ')[0], date: '2026-12', comment: isEn ? reasonEn : reasonVi }],
            reviewSummaryTag: reviewTag,
            selected,
            bookingUrl: buildHotelUrl(name, input),
            bilingual: {
                name: { vi: name, en: name },
                area: { vi: area, en: area },
                address: { vi: addressEn.replace(/, Shanghai, China$/i, ', Thượng Hải, Trung Quốc'), en: addressEn }
            }
        };
    });
}

const SHANGHAI_FOOD = [
    ['sh-fd-1', 31.2362, 121.4718, 'Xiao Yang Sheng Jian (小杨生煎)', '97 Huanghe Road, Huangpu District, Shanghai, China', 'People\'s Square', 90000, '~30 RMB (~90.000đ)', '07:00 – 21:30', ['Sheng Jian Bao', 'Suan La Fen', 'Crab Roe Xiaolongbao'], 'Bánh bao chiên áp chảo nước súp (4.5/5), miến chua cay và súp cá viên', 'Metro People\'s Square đi bộ 4 phút', true, 1],
    ['sh-fd-2', 31.2272, 121.4921, 'Nanxiang Steamed Bun Restaurant (南翔馒头店)', '85 Yuyuan Old Street, Huangpu District, Shanghai, China', 'Yu Garden', 120000, '~35–60 RMB', '08:00 – 21:00', ['Traditional Xiaolongbao', 'Crab Roe Steamed Soup Bun', 'Tiểu long bao cua'], 'Tiệm bánh bao tiểu long bao di sản từ năm 1900 ngay khu Vườn Dự Viên', 'Metro Line 10/14 Yuyuan Garden', true, 2, { wikidata: 'Q6964451', wikimedia_commons: 'Category:Nanxiang Mantou dian' }],
    ['sh-fd-3', 31.2356, 121.4712, 'Jia Jia Tang Bao (佳佳汤包)', '90 Huanghe Road, Huangpu District, Shanghai, China', 'People\'s Square', 100000, '~30–45 RMB', '07:30 – 19:30', ['Pork Xiaolongbao', 'Fresh Crab Xiaolongbao'], 'Tiểu long bao vỏ mỏng nhân thịt heo & cua tươi hấp nóng từng xửng', 'Đi bộ 3 phút từ Quảng trường Nhân Dân', true, 1],
    ['sh-fd-4', 31.2165, 121.4765, 'Linlongfang (麟笼坊)', '10 East Jianguo Road, Huangpu District, Shanghai, China', 'Xintiandi', 95000, '7–9 CNY / cái', '10:30 – 21:30', ['Pork Xiaolongbao', 'Spinach & Egg Dumpling'], 'Tiểu long bao thủ công nổi tiếng với nhân thịt, rau chân vịt, trứng & đậu phụ', 'Metro Line 8/9 Lujiabang Rd', true, 4],
    ['sh-fd-5', 31.2275, 121.4926, 'Lu Bo Lang Restaurant (绿波廊)', '115 Yuyuan Old Street, Huangpu District, Shanghai, China', 'Yu Garden', 260000, '~80–120 RMB', '10:30 – 21:00', ['Black Sesame Tangyuan', 'State-Banquet Dim Sum'], 'Dim sum chuẩn quốc yến bên hồ sen Dự Viên, nổi tiếng bánh trôi mè đen', 'Ngay trong khuôn viên Vườn Dự Viên', false, 2],
    ['sh-fd-6', 31.2098, 121.4485, 'Old Jesse Restaurant (老吉士)', '41 Tianping Road, Xuhui District, Shanghai, China', 'French Concession', 350000, '~100–150 RMB', '11:00 – 14:00 · 17:00 – 21:30', ['Hongshao Rou (Thịt kho Thượng Hải)', 'Scallion Oil Noodles'], 'Nhà hàng ẩm thực bản địa Thượng Hải trứ danh với món thịt kho tàu bóng mượt', 'Metro Line 1/9/11 Xujiahui', true, 4],
    ['sh-fd-7', 31.2279, 121.4812, 'Xian De Lai (鲜得来)', '46 South Yunnan Road, Huangpu District, Shanghai, China', 'Huangpu', 85000, '~25–40 RMB', '08:00 – 21:30', ['Pai Gu Nian Gao (Sườn chiên bánh gạo)'], 'Sườn heo chiên giòn ăn kèm bánh gạo dẻo chấm sốt tương đậm vị Thượng Hải', 'Metro Line 8 Dashijie', false, 1],
    ['sh-fd-8', 31.2351, 121.4822, 'Wang Baohe Restaurant (王宝和)', '555 Jiujiang Road, Huangpu District, Shanghai, China', 'Nanjing Rd', 850000, '~722 CNY/kg cua lông', '11:00 – 14:00 · 17:00 – 21:30', ['Shanghai Hairy Crab (Dazhaxie)', 'Shaoxing Rice Wine'], 'Nhà hàng cua lông Thượng Hải lâu đời bậc nhất kết hợp rượu Hoàng Tửu', 'Đi bộ 5 phút từ phố Nam Kinh', false, 2],
    ['sh-fd-9', 31.2348, 121.4841, 'Cheng Long Hang Crab Palace (成隆行蟹王府)', '216 Jiujiang Road, Huangpu District, Shanghai, China', 'The Bund', 780000, '~250–350 RMB', '11:00 – 21:30', ['Hairy Crab Banquet', 'Crab Roe Tofu'], 'Chuyên thực đơn cua lông Thượng Hải chế biến sẵn không cần tự gỡ vỏ', 'Gần Bến Thượng Hải', false, 2],
    ['sh-fd-10', 31.2212, 121.4562, 'Shanghai Xi Jia Garden (上海席家花园)', '889 Julu Road, Jing\'an District, Shanghai, China', 'French Concession', 517000, '~150 CNY (~517.000đ)', '11:00 – 21:30', ['Eight-Treasure Braised Duck (Vịt hầm bát bảo)'], 'Vịt hầm bát bảo nhồi nếp hạt sen trong biệt thự sân vườn đường Cự Lộc', 'Metro Line 2/7 Jing\'an Temple', false, 4],
    ['sh-fd-11', 31.2339, 121.4810, 'Lao Zheng Xing Restaurant (老正兴菜馆)', '556 Fuzhou Road, Huangpu District, Shanghai, China', 'People\'s Square', 320000, '~100–150 RMB', '11:00 – 14:00 · 17:00 – 21:00', ['Crispy Fried River Shrimp (Tôm sông chiên giòn)', 'Zhengxing Braised Pork (Thịt kho chính hiệu)'], 'Nhà hàng ẩm thực bản địa Thượng Hải lâu đời từ năm 1862 đạt 1 sao Michelin trên đường Phúc Châu', 'Metro Line 1/2/8 People\'s Square', false, 5],
    ['sh-fd-12', 31.2335, 121.4735, 'Barbarossa Restaurant & Lounge', '231 West Nanjing Road, People\'s Park, Huangpu District, Shanghai, China', 'People\'s Square', 320000, '~100–150 RMB', '11:00 – 23:30', ['Lakeside Cocktail', 'Middle Eastern Grill'], 'Nhà hàng & lounge phong cách Ả Rập bên hồ sen ngay Công viên Nhân Dân', 'Đi bộ 3 phút từ People\'s Square', false, 1],
    ['sh-fd-13', 31.2368, 121.4715, 'Huanghe Road Food Street', 'Huanghe Road, Huangpu District, Shanghai, China', 'People\'s Square', 120000, '~30–60 RMB', '17:00 – 23:00', ['Street Snacks', 'Pan-fried Dumplings', 'Braised Duck Neck'], 'Phố ẩm thực đêm sôi động ngay gần phố đi bộ Nam Kinh', 'Đi bộ từ People\'s Square', false, 1],
    ['sh-fd-14', 31.2286, 121.4809, 'Yunnan South Road Food Street', 'South Yunnan Road, Huangpu District, Shanghai, China', 'Huangpu', 130000, '~35–60 RMB', '10:00 – 22:30', ['Roast Meats', 'Classic Dim Sum', 'Pork Ribs & Rice Cake'], 'Phố ẩm thực truyền thống lâu đời với đồ quay và điểm tâm bản địa', 'Metro Line 8 Dashijie', false, 2],
    ['sh-fd-15', 31.2360, 121.4792, 'Chagee & Heytea Nanjing Road', 'East Nanjing Road Pedestrian Street, Huangpu District, Shanghai, China', 'Nanjing Rd', 85000, '~22–32 RMB', '10:00 – 22:30', ['Jasmine Green Milk Tea', 'Cheese Grape Tea'], 'Chuỗi trà sữa lá trà tươi nổi tiếng nhất Trung Quốc, nên thử tại Thượng Hải', 'Trên phố đi bộ Nam Kinh', true, 1],
    ['sh-fd-16', 31.2382, 121.4865, 'Da Hu Chun (大壶春)', '136 Middle Sichuan Road, Huangpu District, Shanghai, China', 'The Bund', 75000, '~20–30 RMB', '07:00 – 19:30', ['Traditional Sheng Jian (Vỏ dày ít nước)'], 'Tiệm bánh bao chiên vỏ lên men truyền thống được Michelin Bib Gourmand gợi ý', 'Đi bộ 5 phút từ Bến Thượng Hải', false, 2],
    ['sh-fd-17', 31.2268, 121.4682, 'Dongtaixiang Shengjian Guan', '188 North Chongqing Road, Huangpu District, Shanghai, China', 'Huangpu', 80000, '~25–35 RMB', '00:00 – 24:00', ['Crispy Sheng Jian', 'Scallion Oil Noodles'], 'Quán bánh bao chiên & mì dầu hành mở 24/7 cực tiện ăn sáng sớm hoặc khuya', 'Metro Line 1 South Huangpi Rd', false, 4],
    ['sh-fd-18', 31.2270, 121.4918, 'Shanghai Classical Restaurant (上海老饭店)', '242 Fuyou Road, Huangpu District, Shanghai, China', 'Yu Garden', 380000, '~120–160 RMB', '11:00 – 21:00', ['Eight-Treasure Duck', 'Crab Roe Rice'], 'Ẩm thực Thượng Hải cổ điển đạt chuẩn Michelin với không gian đậm chất lịch sử', 'Khu Vườn Dự Viên', false, 2],
    ['sh-fd-19', 31.2232, 121.4618, 'Ruifuyuan Restaurant (瑞福园)', '132 South Maoming Road, Huangpu District, Shanghai, China', 'French Concession', 450000, '~150–200 RMB', '11:30 – 21:30', ['Braised Pork Belly', 'Smoked Fish'], 'Biệt thự cổ phục vụ ẩm thực bản địa tinh tế ngay trung tâm đường Mậu Danh Nam', 'Metro Line 1/10/12 South Shaanxi Rd', false, 4],
    ['sh-fd-20', 31.2412, 121.4895, 'Jichangxing Crab Roe Noodles', '27 Zhongshan East 1st Road, Huangpu District, Shanghai, China', 'The Bund', 280000, '~88–138 RMB', '10:30 – 21:30', ['Century-Old Crab Roe Noodles (Mì gạch cua)'], 'Mì trộn gạch cua tươi nguyên chất ngay số 27 Bến Thượng Hải', 'Ngay trên tuyến Bến Thượng Hải', true, 2],
    ['sh-fd-21', 31.1434, 121.6580, 'Royal Banquet Hall', '310 Huangzhao Road, Shanghai Disneyland, Pudong New Area, Shanghai, China', 'Disney Resort', 950000, '200–350 RMB / người', '11:00 – 20:00', ['Disney Character Dining', 'Lunar New Year Family Set'], 'Dùng bữa cùng nhân vật Disney ngay trong lâu đài với thực đơn Tết Nguyên Đán', 'Bên trong Shanghai Disneyland', false, 3],
    ['sh-fd-22', 31.1422, 121.6602, 'Barbossa\'s Bounty & CookieAnn Cafe', 'Treasure Cove, 310 Huangzhao Road, Pudong New Area, Shanghai, China', 'Disney Resort', 260000, '60–100 RMB', '10:30 – 20:00', ['Smoked Turkey Leg', 'Pulled Pork Rice Bowl', 'Mickey Desserts'], 'Đùi gà tây xông khói, cơm sườn xé và bánh kem Mickey đặc trưng công viên', 'Khu Treasure Cove · Disneyland', true, 3]
];

const SHANGHAI_PLAY = [
    ['sh-py-1', 31.2400, 121.4903, 'The Bund (Bến Thượng Hải)', 'Zhongshan East 1st Road, Huangpu District, Shanghai, China', 'The Bund', 0, 'Miễn phí', '24/7', ['Kiến trúc Gothic/Baroque', 'Ngắm Lục Gia Chủy lên đèn'], 'Tuyến bờ sông biểu tượng đối diện tháp Đông Phương Minh Châu, đẹp nhất sau 18:00', 'Đi bộ từ phố Nam Kinh (Metro Line 2)', true, 1],
    ['sh-py-2', 31.2368, 121.4798, 'Nanjing Road Pedestrian Street', 'East Nanjing Road, Huangpu District, Shanghai, China', 'Nanjing Rd', 0, 'Miễn phí', '24/7', ['Phố đi bộ mua sắm', 'Đèn lồng & cờ Tết Nguyên Đán'], 'Đại lộ mua sắm sầm uất bậc nhất Thượng Hải, rực rỡ trang trí Tết tháng 2', 'Metro Line 2 East Nanjing Rd', true, 1],
    ['sh-py-3', 31.2272, 121.4922, 'Yu Garden & Yuyuan Lantern Festival', '279 Yuyuan Old Street, Huangpu District, Shanghai, China', 'Yu Garden', 102500, '30 CNY (~102.500đ mùa đông)', '09:00 – 21:30', ['Lễ hội Đèn lồng Tết', 'Kiến trúc cổ Minh – Thanh'], 'Vườn cổ hơn 400 năm tuổi với Lễ hội Đèn lồng linh vật cực kỳ hoành tráng dịp Tết', 'Metro Line 10/14 Yuyuan Garden', true, 2],
    ['sh-py-4', 31.2365, 121.4932, 'Huangpu River Cruise (Shiliupu Pier)', '481 Zhongshan East 2nd Road, Huangpu District, Shanghai, China', 'The Bund', 350000, 'Du thuyền ~120 RMB · Phà 2 CNY', '18:00 – 21:30', ['Ngắm cả Phố Tây & Phố Đông', 'Phà 2 CNY siêu tiết kiệm'], 'Ngắm trọn hai bờ sông Hoàng Phố rực sáng về đêm (mẹo tiết kiệm: đi phà 2 CNY)', 'Bến Thập Lục Phố · Bến Thượng Hải', true, 2],
    ['sh-py-5', 31.2304, 121.4737, 'People\'s Square & Shanghai Museum', '201 Renmin Avenue, Huangpu District, Shanghai, China', 'People\'s Square', 0, 'Miễn phí (nên đặt chỗ trước)', '09:00 – 17:00', ['Thư pháp & Gốm sứ cổ', 'Cổ vật đồng Trung Hoa'], 'Công viên trung tâm và Bảo tàng Thượng Hải lưu giữ kho báu nghệ thuật cổ đại', 'Metro Line 1/2/8 People\'s Square', false, 1],
    ['sh-py-6', 31.2335, 121.5055, 'Shanghai Tower (Observation Deck)', '501 Middle Yincheng Road, Pudong New Area, Shanghai, China', 'Lujiazui', 615000, '~180 RMB', '08:30 – 22:00', ['Tòa nhà cao nhất TQ (632m)', 'Thang máy siêu tốc lên tầng 118'], 'Đài quan sát cao nhất Trung Quốc nhìn toàn cảnh sông Hoàng Phố 360 độ', 'Metro Line 2/14 Lujiazui', true, 2],
    ['sh-py-7', 31.2397, 121.4998, 'Oriental Pearl Radio & TV Tower', '1 Century Avenue, Pudong New Area, Shanghai, China', 'Lujiazui', 680000, '~199 RMB', '09:00 – 21:00', ['Sàn kính 360°', 'Biểu tượng đường chân trời'], 'Tháp truyền hình Đông Phương Minh Châu với đài quan sát đáy kính nổi tiếng', 'Metro Line 2 Lujiazui', false, 2],
    ['sh-py-8', 31.2385, 121.4968, 'Binjiang Avenue & IFC Mall', '8 Century Avenue, Lujiazui, Pudong New Area, Shanghai, China', 'Lujiazui', 0, 'Miễn phí', '24/7', ['Góc chụp ngược sang Bến Thượng Hải', 'Mua sắm IFC & Super Brand Mall'], 'Đường dạo ven sông Phố Đông ngắm trọn kiến trúc cổ Bến Thượng Hải', 'Đi bộ 5 phút từ Metro Lujiazui', false, 2],
    ['sh-py-9', 31.2158, 121.5522, 'Century Park (Công viên Thế Kỷ)', '1001 Jinxiu Road, Pudong New Area, Shanghai, China', 'Pudong', 0, 'Miễn phí', '06:00 – 21:00', ['Hoa mơ nở sớm tháng 2', 'Công viên lớn nhất Thượng Hải'], 'Không gian xanh rộng nhất Thượng Hải, đầu tháng 2 bắt đầu nở hoa mơ mùa xuân', 'Metro Line 2 Century Park', false, 2],
    ['sh-py-10', 31.1434, 121.6580, 'Shanghai Disneyland', '310 Huangzhao Road, Chuansha New Town, Pudong New Area, Shanghai, China', 'Disney Resort', 2400000, '699 RMB (Mùa Tết · Tier 4)', '08:30 – 21:30', ['Zootopia: Hot Pursuit', 'TRON Lightcycle', 'Pháo hoa Ignite the New Year'], 'Công viên Disney duy nhất có khu Zootopia, lễ hội Winter Frostival đến 20/02/2027 (mang Hộ chiếu gốc)', 'Metro Line 11 thẳng tới Disney Resort (8 RMB · ~60 phút)', true, 3],
    ['sh-py-11', 31.1418, 121.6628, 'Disneytown & Wishing Star Park', 'Lane 255, West Shendi Road, Pudong New Area, Shanghai, China', 'Disney Resort', 0, 'Miễn phí', '10:00 – 22:00', ['Chợ Tết Spring Festival', 'Disney Store lớn nhất châu Á', 'Hồ phản chiếu Lâu đài'], 'Khu phố mua sắm & 30+ nhà hàng ngay ngoài cổng công viên, ngắm lâu đài phản chiếu', 'Đi bộ 2 phút từ cổng Disneyland', true, 3],
    ['sh-py-12', 31.2232, 121.4455, 'Jing\'an Temple (Chùa Tĩnh An)', '1686 West Nanjing Road, Jing\'an District, Shanghai, China', 'Jing\'an', 171000, '50 CNY (~171.000đ)', '07:30 – 17:00', ['Mái ngói vàng rực', 'Cổ tự giữa rừng cao ốc'], 'Ngôi chùa vàng uy nghi giữa khu thương mại sầm uất bậc nhất Thượng Hải', 'Metro Line 2/7/14 Jing\'an Temple', true, 4],
    ['sh-py-13', 31.1726, 121.4508, 'Longhua Temple (Chùa Long Hoa)', '2853 Longhua Road, Xuhui District, Shanghai, China', 'Xuhui', 0, 'Miễn phí / Công đức', '07:00 – 16:30', ['Cổ tự lâu đời nhất Thượng Hải', 'Cầu an đầu năm mới'], 'Ngôi chùa cổ nhất Thượng Hải với tháp gỗ và nghi lễ đánh chuông cầu an dịp Tết', 'Metro Line 11/12 Longhua', false, 4],
    ['sh-py-14', 31.2194, 121.4748, 'Xintiandi (Tân Thiên Địa)', '181 Taicang Road, Huangpu District, Shanghai, China', 'Xintiandi', 0, 'Miễn phí', '10:00 – 23:00', ['Kiến trúc Thạch Khố Môn', 'Ẩm thực & bar sang trọng'], 'Khu phố giao thoa giữa nhà gạch cổ Thạch Khố Môn và nhà hàng, quán bar hiện đại', 'Metro Line 10/13 Site of the First CPC', true, 4],
    ['sh-py-15', 31.2064, 121.4368, 'Wukang Mansion & Anfu Road', '1850 Middle Huaihai Road, Xuhui District, Shanghai, China', 'French Concession', 0, 'Miễn phí', '24/7', ['Tòa nhà Wukang Mansion', 'Biệt thự cổ & boutique Anfu Rd'], 'Cung đường hàng cây ngô đồng lãng mạn nhất Khu Tô Giới Pháp với vô số quán cà phê & local brand', 'Metro Line 10/11 Jiaotong University', true, 4],
    ['sh-py-16', 31.2082, 121.4685, 'Tianzifang (Điền Tử Phường)', '210 Taikang Road, Huangpu District, Shanghai, China', 'Huangpu', 0, 'Miễn phí', '10:00 – 22:00', ['Ngõ nhỏ thủ công mỹ nghệ', 'Quà lưu niệm & trà quán'], 'Mê cung ngõ nhỏ đậm chất nghệ thuật với hàng trăm tiệm đồ thủ công và quán trà ấm cúng', 'Metro Line 9 Dapuqiao', false, 4],
    ['sh-py-17', 31.2368, 121.4622, 'Shanghai Natural History Museum', '510 West Beijing Road, Jing\'an District, Shanghai, China', 'Jing\'an', 103000, '~30 RMB', '09:00 – 17:00', ['Kiến trúc xanh độc đáo', 'Hàng vạn mẫu hóa thạch'], 'Bảo tàng lịch sử tự nhiên hiện đại với kiến trúc xoắn ốc tuyệt đẹp', 'Metro Line 13 Natural History Museum', false, 5],
    ['sh-py-18', 31.2465, 121.4512, 'Suzhou Creek & M50 Creative Park', '50 Moganshan Road, Putuo District, Shanghai, China', 'Suzhou Creek', 0, 'Miễn phí', '10:00 – 18:00', ['Phòng tranh nghệ thuật đương đại', 'Dạo bờ sông Tô Châu yên bình'], 'Tổ hợp xưởng dệt cũ chuyển đổi thành khu triển lãm nghệ thuật đương đại bên sông Tô Châu', 'Metro Line 13 Jiangning Rd', true, 5],
    ['sh-py-19', 31.1095, 121.0545, 'Zhujiajiao Water Town (Chu Gia Giác)', '555 Kezhiyuan Road, Zhujiajiao Town, Qingpu District, Shanghai, China', 'Qingpu', 0, 'Vào cổng miễn phí · Thuyền ~80 RMB', '08:30 – 17:00', ['Venice của Thượng Hải (1.700 năm)', 'Cầu đá cổ & thuyền gỗ'], 'Cổ trấn sông nước 1.700 năm tuổi với cầu Phóng Sinh, kênh đào và quán trà ven sông', 'Metro Line 17 thẳng tới Zhujiajiao', true, 5],
    ['sh-py-20', 31.0112, 121.3125, 'Shanghai Film Park', '4915 Beisong Highway, Chedun Town, Songjiang District, Shanghai, China', 'Songjiang', 171000, '50 CNY (~171.000đ)', '08:30 – 14:30', ['Phim trường Bến Thượng Hải xưa', 'Xe điện cổ thập niên 1930'], 'Phim trường tái hiện nguyên bản Thượng Hải cổ thập niên 1930', 'Taxi / Metro Line 22 Chedun', false, 5]
];

function buildShanghaiPlaces(input, isEn, days) {
    const core = [
        {
            id: 'sh-air-1',
            name: isEn ? 'Shanghai Pudong International Airport (PVG)' : 'Sân bay Quốc tế Phố Đông Thượng Hải (PVG)',
            category: 'airport',
            address: '900 Qihang Road, Pudong New Area, Shanghai, China',
            addressEn: '900 Qihang Road, Pudong New Area, Shanghai, China',
            addressVi: '900 Qihang Road, Khu mới Phố Đông, Thượng Hải, Trung Quốc',
            area: 'Pudong',
            lat: 31.1443,
            lng: 121.8083,
            priceVnd: 170000,
            priceNote: isEn ? 'Maglev 50 RMB (40 w/ ticket) · Metro L2 3–9 CNY · DiDi 130–180 CNY' : 'Maglev 50 RMB (40 RMB kèm vé bay) · Metro L2 3–9 CNY · DiDi 130–180 CNY',
            openHours: isEn ? 'Open 24/7' : 'Mở cửa 24/7',
            signatureItems: ['Maglev 8 phút', 'Metro Line 2', 'SIM 7 ngày 80–150 RMB'],
            imageUrl: '',
            highlight: isEn ? 'Arrive at PVG, pick up 7-day SIM (80–150 RMB) or activate eSIM, ride Maglev/Metro Line 2 to People\'s Square' : 'Hạ cánh PVG, kích hoạt eSIM/VPN hoặc mua SIM 7 ngày (80–150 RMB), đi Maglev hoặc Metro Line 2 vào trung tâm',
            transportHint: isEn ? 'Maglev 8 min + Metro L2 (~45 min total)' : 'Maglev 8 phút + Metro Line 2 (~45 phút)',
            durationMin: 60,
            recommendedPeriod: 'morning',
            selected: true,
            day: 1,
            bilingual: {
                name: { vi: 'Sân bay Quốc tế Phố Đông Thượng Hải (PVG)', en: 'Shanghai Pudong International Airport (PVG)' },
                area: { vi: 'Khu mới Phố Đông', en: 'Pudong New Area' },
                address: { vi: '900 Qihang Road, Khu mới Phố Đông, Thượng Hải, Trung Quốc', en: '900 Qihang Road, Pudong New Area, Shanghai, China' }
            }
        },
        {
            id: 'sh-ht-1',
            name: 'JI Hotel (Shanghai People\'s Square)',
            category: 'hotel',
            address: '212 North Chongqing Road, Huangpu District, Shanghai, China',
            addressEn: '212 North Chongqing Road, Huangpu District, Shanghai, China',
            addressVi: '212 North Chongqing Road, Quận Hoàng Phố, Thượng Hải, Trung Quốc',
            area: 'People\'s Square',
            lat: 31.2314,
            lng: 121.4694,
            priceVnd: 2184000,
            priceNote: '2.184.000đ / đêm (9.5/10)',
            openHours: isEn ? 'Open 24/7' : 'Mở cửa 24/7',
            signatureItems: ['Metro Lines 1, 2, 8', '9.5/10 Trip.com'],
            imageUrl: '',
            highlight: isEn ? 'Top central hub right at People\'s Square Metro Lines 1, 2, 8' : 'Vị trí trung tâm cực tiện ngay nút giao Metro 1, 2, 8 Quảng trường Nhân Dân',
            transportHint: isEn ? 'Start point for daily routes' : 'Điểm xuất phát tối ưu cho các ngày',
            durationMin: 30,
            recommendedPeriod: 'afternoon',
            selected: true,
            day: 1
        },
        {
            id: 'sh-ht-2',
            name: 'Jinjiang Metropolo Shanghai Xintiandi Hotel',
            category: 'hotel',
            address: '123 Mengzi Road, Huangpu District, Shanghai, China',
            addressEn: '123 Mengzi Road, Huangpu District, Shanghai, China',
            addressVi: '123 Mengzi Road, Quận Hoàng Phố, Thượng Hải, Trung Quốc',
            area: 'Xintiandi',
            lat: 31.2098,
            lng: 121.4754,
            priceVnd: 1291000,
            priceNote: '1.291.000đ / đêm (9.6/10)',
            openHours: isEn ? 'Open 24/7' : 'Mở cửa 24/7',
            signatureItems: ['9.6/10 Trip.com', 'Giá tốt nhất'],
            imageUrl: '',
            highlight: isEn ? '9.6/10 rated stay near Xintiandi & Metro' : 'Điểm 9.6/10 gần Tân Thiên Địa & ga Metro',
            transportHint: 'Metro Line 9/10',
            durationMin: 20,
            recommendedPeriod: 'afternoon',
            selected: false,
            day: 1
        },
        {
            id: 'sh-ht-3',
            name: 'Metropolo Xin Cheng Hotel, The Bund',
            category: 'hotel',
            address: '180 Middle Jiangxi Road, Huangpu District, Shanghai, China',
            addressEn: '180 Middle Jiangxi Road, Huangpu District, Shanghai, China',
            addressVi: '180 Middle Jiangxi Road, Quận Hoàng Phố, Thượng Hải, Trung Quốc',
            area: 'The Bund',
            lat: 31.2371,
            lng: 121.4867,
            priceVnd: 2445000,
            priceNote: '2.445.000đ / đêm (9.6/10)',
            openHours: isEn ? 'Open 24/7' : 'Mở cửa 24/7',
            signatureItems: ['Đi bộ ra Bến Thượng Hải', 'Art Deco'],
            imageUrl: '',
            highlight: isEn ? 'Walkable to The Bund & Nanjing Rd' : 'Đi bộ thẳng ra Bến Thượng Hải & Phố Nam Kinh',
            transportHint: 'Metro Line 2 East Nanjing Rd',
            durationMin: 20,
            recommendedPeriod: 'afternoon',
            selected: false,
            day: 1
        }
    ];

    const mapItems = (rows, category, imgList) => rows.map((r, i) => {
        const addrEn = r[4];
        const addrVi = addrEn.replace(/, Shanghai, China$/i, ', Thượng Hải, Trung Quốc');
        const cleanEnName = String(r[3]).replace(/\s*\([^)]*[\u3040-\u9FFFàáảãạăắằẳẵặâấầẩẫậèéẻẽẹêếềểễệìíỉĩịòóỏõọôốồổỗộơớờởỡợùúủũụưứừửữựỳýỷỹỵđ][^)]*\)\s*$/i, '').trim();
        const extra = SHANGHAI_ENRICH_MAP[r[0]] || {};
        return {
            id: r[0],
            name: r[3],
            city: 'Shanghai',
            ...(extra.localName ? { localName: extra.localName } : {}),
            category,
            address: isEn ? addrEn : addrVi,
            addressEn: addrEn,
            addressVi: addrVi,
            ...(extra.addressLocal ? { addressLocal: extra.addressLocal } : {}),
            area: r[5],
            lat: r[1],
            lng: r[2],
            priceVnd: r[6],
            ...(extra.priceCny ? { priceCny: extra.priceCny } : {}),
            priceNote: r[7],
            openHours: r[8],
            ...(extra.lastEntry ? { lastEntry: extra.lastEntry } : {}),
            ...(extra.bookingRuleVi ? { bookingRule: isEn ? extra.bookingRuleEn : extra.bookingRuleVi } : {}),
            ...(extra.crowdTipsVi ? { crowdTips: isEn ? extra.crowdTipsEn : extra.crowdTipsVi } : {}),
            signatureItems: r[9],
            imageUrl: imgList[i % imgList.length],
            highlight: r[10],
            transportHint: r[11],
            durationMin: category === 'food' ? 60 : (r[0] === 'sh-py-10' ? 480 : 90),
            recommendedPeriod: category === 'food' ? (i % 2 === 0 ? 'lunch' : 'evening') : (i % 2 === 0 ? 'morning' : 'afternoon'),
            selected: Boolean(r[12]),
            day: Math.min(days, r[13]),
            bilingual: {
                name: { vi: r[3], en: cleanEnName || r[3] },
                area: { vi: r[5], en: r[5] },
                address: { vi: addrVi, en: addrEn }
            },
            ...(r[14] ? { osmTags: r[14] } : {})
        };
    });

    const food = [
        ...mapItems(SHANGHAI_FOOD, 'food', ['', '', '']),
        ...SHANGHAI_EXTRA_FOOD.map(it => mapCuratedPlace(it, 'food', isEn, days))
    ];
    const play = [
        ...mapItems(SHANGHAI_PLAY, 'play', ['', '', '']),
        ...SHANGHAI_EXTRA_PLAY.map(it => mapCuratedPlace(it, 'play', isEn, days))
    ];
    return [...core, ...food, ...play];
}

module.exports = {
    isShanghaiDestination,
    buildShanghaiFlights,
    buildShanghaiHotels,
    buildShanghaiPlaces
};
