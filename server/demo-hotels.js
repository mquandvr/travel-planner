'use strict';

const { isShanghaiDestination, buildShanghaiHotels } = require('./shanghai-data');
const { isSuzhouKey, isHangzhouKey, buildYangtzeSideCityHotels } = require('./yangtze-delta-data');
const { resolveGenericCenter } = require('./demo-places');

function normalizeKey(str) {
    return String(str || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .trim();
}

function buildHotelBookingUrl(hotelName, dest, input) {
    const keyword = encodeURIComponent(`${hotelName} ${dest}`);
    const checkin = encodeURIComponent(input.departDate || '');
    const checkout = encodeURIComponent(input.returnDate || '');
    return `https://www.trip.com/hotels/list?keyword=${keyword}&checkin=${checkin}&checkout=${checkout}`;
}

function buildDemoHotels(input, nights, rooms) {
    const isEn = input.lang === 'en';
    const sideHotels = buildYangtzeSideCityHotels(input, nights, rooms, isEn);
    if (isShanghaiDestination(input.destination)) {
        const shHotels = buildShanghaiHotels(input, nights, rooms);
        return sideHotels.length > 0 ? [...shHotels, ...sideHotels] : shHotels;
    }
    if ((isSuzhouKey(input.destination) || isHangzhouKey(input.destination)) && sideHotels.length > 0) {
        return sideHotels;
    }
    const dest = input.destination || 'Đà Nẵng';
    const isDaNang = normalizeKey(dest).includes('da nang');
    const reviewSummaryTag = isEn ? 'Guest review highlights · Trip.com / Google' : 'Đánh giá khách lưu trú · Trip.com / Google';

    const specs = [
        {
            id: 'ht-1',
            name: isDaNang ? 'Sala Danang Beach Hotel' : `${dest} Grand Central Hotel`,
            stars: '4★',
            area: isDaNang ? (isEn ? 'My Khe Beach' : 'Biển Mỹ Khê') : (input.hotelArea || (isEn ? 'City Center' : 'Trung tâm thành phố')),
            address: isDaNang ? '36-38 Lâm Hoành, Phước Mỹ, Sơn Trà, Đà Nẵng' : `${dest}`,
            addressEn: isDaNang ? '36-38 Lam Hoanh Street, Phuoc My Ward, Son Tra District, Da Nang, Vietnam' : `City Center, ${dest}`,
            lat: isDaNang ? 16.0618 : undefined,
            lng: isDaNang ? 108.2454 : undefined,
            distanceNote: isEn ? '2 min walk to beach · 5.8 km from airport' : 'Đi bộ 2 phút ra biển · Cách sân bay 5.8 km',
            rating: '9.3 / 10',
            ratingLabel: isEn ? 'Superb' : 'Xuất sắc',
            imageUrl: '',
            images: [],
            roomType: isEn ? 'Deluxe Ocean View King · 34 m²' : 'Phòng Deluxe View Biển · 34 m²',
            nightly: 1950000,
            freeCancellation: true,
            breakfastIncluded: true,
            hasPool: true,
            nearBeach: true,
            hasBidet: true,
            bidetNote: isEn ? 'Handheld bidet sprayer available in all rooms' : 'Có vòi xịt vệ sinh cầm tay ở tất cả các phòng',
            badge: isEn ? 'Agent Top Pick' : 'Agent khuyên chọn',
            reason: isEn
                ? 'Rooftop infinity pool facing sunrise, generous breakfast buffet, and effortless 2-minute beach access.'
                : 'Hồ bơi vô cực tầng 25 ngắm bình minh biển Mỹ Khê, buffet sáng phong phú và chỉ 2 phút đi bộ ra bãi tắm.',
            highlights: isEn
                ? ['Free cancellation', 'Buffet breakfast included', 'Rooftop infinity pool']
                : ['Miễn phí hủy phòng', 'Gồm buffet sáng', 'Hồ bơi vô cực tầng 25'],
            amenities: isEn
                ? ['High-speed Wi-Fi', 'Rooftop Infinity Pool', 'International Breakfast Buffet', 'Airport Shuttle', 'Spa & Sauna', 'Fitness Center', '24/7 Front Desk', 'Ocean-view Balcony']
                : ['Wi-Fi tốc độ cao', 'Hồ bơi vô cực sân thượng', 'Buffet sáng Á–Âu', 'Đưa đón sân bay', 'Spa & Xông hơi', 'Phòng Gym', 'Lễ tân 24/7', 'Ban công view biển'],
            ratingsBreakdown: { location: 9.5, cleanliness: 9.4, service: 9.3, facilities: 9.1 },
            reviews: isEn ? [
                { author: 'Minh T.', travelerType: 'Couple', score: '9.6', date: '2026-10', comment: 'Clean sea-view room, quiet AC, and the rooftop pool at 6:30 AM is worth waking up for.' },
                { author: 'Sarah L.', travelerType: 'Family', score: '9.1', date: '2026-09', comment: 'Staff arranged airport pickup smoothly. Breakfast had great local noodle soup alongside Western options.' }
            ] : [
                { author: 'Minh T.', travelerType: 'Cặp đôi', score: '9.6', date: '10/2026', comment: 'Phòng sạch, cách âm tốt, hồ bơi sân thượng ngắm bình minh rất thoáng. Đi bộ sang biển chỉ mất vài phút.' },
                { author: 'Lan Anh', travelerType: 'Gia đình', score: '9.1', date: '09/2026', comment: 'Nhân viên hỗ trợ nhận phòng nhanh, buffet sáng có cả món địa phương lẫn món Âu, trẻ nhỏ rất thích.' }
            ]
        },
        {
            id: 'ht-2',
            name: isDaNang ? 'Novotel Danang Premier Han River' : `${dest} Grand Riverfront Hotel`,
            stars: '5★',
            area: isDaNang ? (isEn ? 'Han Riverfront · Hai Chau' : 'Ven sông Hàn · Hải Châu') : (isEn ? 'Downtown Riverfront' : 'Trung tâm ven sông'),
            address: isDaNang ? '36 Bạch Đằng, Thạch Thang, Hải Châu, Đà Nẵng' : `${dest}`,
            addressEn: isDaNang ? '36 Bach Dang Street, Thach Thang Ward, Hai Chau District, Da Nang, Vietnam' : `Riverfront Center, ${dest}`,
            lat: isDaNang ? 16.0715 : undefined,
            lng: isDaNang ? 108.2242 : undefined,
            distanceNote: isEn ? 'Center · 4.2 km from airport' : 'Ngay trung tâm · Cách sân bay 4.2 km',
            rating: '9.2 / 10',
            ratingLabel: isEn ? 'Superb' : 'Xuất sắc',
            imageUrl: '',
            images: [],
            roomType: isEn ? 'Superior River View · 38 m²' : 'Phòng Superior View Sông · 38 m²',
            nightly: 2650000,
            freeCancellation: true,
            breakfastIncluded: true,
            hasPool: true,
            nearBeach: false,
            hasBidet: true,
            bidetNote: isEn ? 'Electronic washlet / bidet sprayer equipped' : 'Có vòi xịt vệ sinh / nắp rửa điện tử trong phòng tắm',
            badge: isEn ? 'Best City View' : 'View trung tâm đẹp nhất',
            reason: isEn
                ? 'Prime central address for dining and evening riverfront walks with reliable 5-star service.'
                : 'Vị trí vàng ngay trục Bạch Đằng, dễ đi bộ tới chợ Hàn, cầu Rồng và các quán ăn ngon trung tâm.',
            highlights: isEn
                ? ['Free cancellation', 'River & bridge skyline view', 'Outdoor pool + Sky bar']
                : ['Miễn phí hủy phòng', 'View sông & cầu biểu tượng', 'Hồ bơi ngoài trời & Sky bar'],
            amenities: isEn
                ? ['High-speed Wi-Fi', 'Outdoor Heated Pool', 'Breakfast Buffet', 'Sky Bar & Lounge', 'Full-service Spa', '24h Gym', 'Free Parking', 'Executive Concierge']
                : ['Wi-Fi tốc độ cao', 'Hồ bơi ngoài trời', 'Buffet sáng 5★', 'Sky Bar tầng thượng', 'Spa cao cấp', 'Phòng Gym 24/7', 'Bãi đỗ xe miễn phí', 'Hỗ trợ đặt tour & xe'],
            ratingsBreakdown: { location: 9.6, cleanliness: 9.3, service: 9.2, facilities: 9.0 },
            reviews: isEn ? [
                { author: 'David K.', travelerType: 'Business', score: '9.4', date: '2026-10', comment: 'Fast check-in, strong Wi-Fi for calls, and unbeatable river view at night.' },
                { author: 'Quang H.', travelerType: 'Couple', score: '9.0', date: '2026-08', comment: 'Super convenient for street food walks without needing a taxi every evening.' }
            ] : [
                { author: 'Quang H.', travelerType: 'Công tác', score: '9.4', date: '10/2026', comment: 'Nhận phòng nhanh, Wi-Fi mạnh, tối mở rèm nhìn toàn cảnh sông Hàn và cầu Rồng lên đèn rất ấn tượng.' },
                { author: 'Thảo N.', travelerType: 'Cặp đôi', score: '9.0', date: '08/2026', comment: 'Gần loạt quán ăn nổi tiếng nên đi lại rất tiết kiệm thời gian, phòng rộng và giường ngủ êm.' }
            ]
        },
        {
            id: 'ht-3',
            name: isDaNang ? 'TMS Hotel Da Nang Beach' : `${dest} Family Suites & Pool`,
            stars: '5★',
            area: isDaNang ? (isEn ? 'My An Beach · An Thuong' : 'Biển Mỹ An · Phố An Thượng') : (isEn ? 'Dining Quarter' : 'Khu phố ẩm thực'),
            address: isDaNang ? '292 Võ Nguyên Giáp, Mỹ An, Ngũ Hành Sơn, Đà Nẵng' : `${dest}`,
            addressEn: isDaNang ? '292 Vo Nguyen Giap Street, My An Ward, Ngu Hanh Son District, Da Nang, Vietnam' : `Dining Quarter, ${dest}`,
            lat: isDaNang ? 16.0402 : undefined,
            lng: isDaNang ? 108.2489 : undefined,
            distanceNote: isEn ? 'Across from beach · Next to An Thuong cafes' : 'Đối diện bãi biển · Sát phố café An Thượng',
            rating: '9.1 / 10',
            ratingLabel: isEn ? 'Wonderful' : 'Tuyệt vời',
            imageUrl: '',
            images: [],
            roomType: isEn ? 'Premier Suite Oceanfront · 45 m²' : 'Suite Premier Gia Đình · 45 m²',
            nightly: 2300000,
            freeCancellation: true,
            breakfastIncluded: true,
            hasPool: true,
            nearBeach: true,
            hasBidet: true,
            bidetNote: isEn ? 'Handheld bidet sprayer available in all rooms' : 'Có vòi xịt vệ sinh cầm tay ở tất cả các phòng',
            badge: isEn ? 'Family Favorite' : 'Phù hợp gia đình',
            reason: isEn
                ? 'Generous 45 m² suites with separate lounge area, kids club, and dozens of cafes steps away.'
                : 'Phòng rộng 45 m² có khu sofa riêng cho trẻ nhỏ, câu lạc bộ trẻ em và bước chân ra là phố ẩm thực.',
            highlights: isEn
                ? ['45 m² family suite', 'Kids Club & glass-bottom pool', 'Buffet breakfast included']
                : ['Phòng Suite rộng 45 m²', 'Kids Club & hồ bơi đáy kính', 'Gồm buffet sáng'],
            amenities: isEn
                ? ['Free Wi-Fi', 'Glass-bottom Rooftop Pool', 'Kids Club', 'Family Connecting Rooms', 'Breakfast Buffet', 'Japanese Spa', 'Airport Transfer', 'Kitchenette']
                : ['Wi-Fi miễn phí', 'Hồ bơi đáy kính sân thượng', 'Khu vui chơi trẻ em', 'Phòng thông nhau gia đình', 'Buffet sáng', 'Spa kiểu Nhật', 'Xe đưa đón sân bay', 'Góc bếp nhỏ tiện lợi'],
            ratingsBreakdown: { location: 9.3, cleanliness: 9.1, service: 9.0, facilities: 9.2 },
            reviews: isEn ? [
                { author: 'Huyền P.', travelerType: 'Family', score: '9.3', date: '2026-11', comment: 'Loved the spacious suite and balcony. Our kids spent hours at the Kids Club and pool.' },
                { author: 'Chris W.', travelerType: 'Friends', score: '8.9', date: '2026-09', comment: 'Great value for a 5-star beachfront suite, elevator can get busy around 8:30 AM breakfast peak.' }
            ] : [
                { author: 'Huyền P.', travelerType: 'Gia đình', score: '9.3', date: '11/2026', comment: 'Phòng cực rộng, ban công nhìn thẳng ra biển. Khu vui chơi trẻ em sạch sẽ, bố mẹ có thời gian nghỉ ngơi.' },
                { author: 'Đức M.', travelerType: 'Nhóm bạn', score: '8.9', date: '09/2026', comment: 'Giá rất mềm so với tiêu chuẩn 5 sao mặt biển; giờ cao điểm 8h30 sáng thang máy hơi đông nhẹ.' }
            ]
        },
        {
            id: 'ht-4',
            name: isDaNang ? 'Sanouva Danang Hotel' : `${dest} Artisan Boutique Stay`,
            stars: '3★',
            area: isDaNang ? (isEn ? 'Hai Chau Center' : 'Trung tâm Hải Châu') : (isEn ? 'Old Quarter' : 'Khu phố trung tâm'),
            address: isDaNang ? '68 Phan Châu Trinh, Hải Châu, Đà Nẵng' : `${dest}`,
            addressEn: isDaNang ? '68 Phan Chau Trinh Street, Hai Chau District, Da Nang, Vietnam' : `Old Quarter, ${dest}`,
            lat: isDaNang ? 16.0672 : undefined,
            lng: isDaNang ? 108.2221 : undefined,
            distanceNote: isEn ? '3.5 km from airport · Walkable to markets' : 'Cách sân bay 3.5 km · Đi bộ tới chợ & quán ăn',
            rating: '8.9 / 10',
            ratingLabel: isEn ? 'Very Good' : 'Rất tốt',
            imageUrl: '',
            images: [],
            roomType: isEn ? 'Deluxe City Window · 28 m²' : 'Phòng Deluxe Cửa Sổ Thành Phố · 28 m²',
            nightly: 1120000,
            freeCancellation: true,
            breakfastIncluded: true,
            hasPool: false,
            nearBeach: false,
            hasBidet: false,
            bidetNote: isEn ? 'No bidet sprayer in standard rooms (toilet paper only — confirm at check-in)' : 'Không có vòi xịt ở hạng phòng tiêu chuẩn (chỉ có giấy — nên hỏi lễ tân khi nhận phòng)',
            badge: isEn ? 'Best Value' : 'Tiết kiệm đáng tiền',
            reason: isEn
                ? 'Warm boutique service, complimentary foot massage voucher, and budget-friendly rate right downtown.'
                : 'Giá tối ưu ngay trung tâm ăn uống, dịch vụ thân thiện và thường kèm ưu đãi trà chiều / ngâm chân thư giãn.',
            highlights: isEn
                ? ['Free cancellation', 'Breakfast + afternoon tea', 'Walk to local eateries']
                : ['Miễn phí hủy phòng', 'Bữa sáng + trà chiều', 'Đi bộ ra loạt quán ngon'],
            amenities: isEn
                ? ['Free Wi-Fi', 'Breakfast Included', 'Complimentary Afternoon Tea', 'Foot Spa', 'Gym', 'Laundry Service', '24/7 Reception', 'Luggage Storage']
                : ['Wi-Fi miễn phí', 'Gồm bữa sáng', 'Trà chiều miễn phí', 'Spa chăm sóc chân', 'Phòng Gym', 'Giặt ủi lấy nhanh', 'Lễ tân 24/7', 'Giữ hành lý miễn phí'],
            ratingsBreakdown: { location: 9.2, cleanliness: 8.9, service: 9.4, facilities: 8.4 },
            reviews: isEn ? [
                { author: 'Ngọc B.', travelerType: 'Solo', score: '9.2', date: '2026-10', comment: 'Attentive staff who gave genuinely good local food tips instead of tourist traps.' },
                { author: 'Alex R.', travelerType: 'Couple', score: '8.7', date: '2026-08', comment: 'No pool, but immaculate room and very easy to explore the city on foot.' }
            ] : [
                { author: 'Ngọc B.', travelerType: 'Đi một mình', score: '9.2', date: '10/2026', comment: 'Nhân viên cực kỳ nhiệt tình, gợi ý toàn quán ăn bản địa chuẩn vị. Phòng gọn gàng, sạch sẽ.' },
                { author: 'Hải Yến', travelerType: 'Cặp đôi', score: '8.7', date: '08/2026', comment: 'Không có hồ bơi nhưng bù lại vị trí trung tâm rất tiện và giá phòng dễ chịu cho chuyến đi dài ngày.' }
            ]
        },
        {
            id: 'ht-5',
            name: isDaNang ? 'Furama Resort Danang' : `${dest} Garden Resort & Spa`,
            stars: '5★',
            area: isDaNang ? (isEn ? 'Bac My An Private Beach' : 'Bãi biển riêng Bắc Mỹ An') : (isEn ? 'Quiet Resort Quarter' : 'Khu nghỉ dưỡng yên tĩnh'),
            address: isDaNang ? '105 Võ Nguyên Giáp, Khuê Mỹ, Ngũ Hành Sơn, Đà Nẵng' : `${dest}`,
            addressEn: isDaNang ? '105 Vo Nguyen Giap Street, Khue My Ward, Ngu Hanh Son District, Da Nang, Vietnam' : `Resort Area, ${dest}`,
            lat: isDaNang ? 16.0389 : undefined,
            lng: isDaNang ? 108.2512 : undefined,
            distanceNote: isEn ? 'Private beach · 15 min from center' : 'Bãi biển riêng · 15 phút về trung tâm',
            rating: '9.4 / 10',
            ratingLabel: isEn ? 'Exceptional' : 'Tuyệt hảo',
            imageUrl: '',
            images: [],
            roomType: isEn ? 'Garden Lagoon Deluxe · 40 m²' : 'Phòng Deluxe Hướng Vườn Nhiệt Đới · 40 m²',
            nightly: 4250000,
            freeCancellation: true,
            breakfastIncluded: true,
            hasPool: true,
            nearBeach: true,
            hasBidet: true,
            bidetNote: isEn ? 'Handheld bidet sprayer available in all rooms' : 'Có vòi xịt vệ sinh cầm tay ở tất cả các phòng',
            badge: isEn ? 'Luxury Resort' : 'Nghỉ dưỡng cao cấp',
            reason: isEn
                ? 'Lush tropical garden resort with private beach, lagoon pools, and serene atmosphere away from traffic.'
                : 'Khu nghỉ dưỡng vườn dừa yên tĩnh, bãi biển riêng sạch đẹp và hệ thống hồ bơi lagoon tách biệt ồn ào.',
            highlights: isEn
                ? ['Private sandy beach', 'Lagoon & oceanfront pools', 'Full resort spa & dining']
                : ['Bãi biển riêng yên tĩnh', 'Hồ bơi Lagoon giữa vườn', 'Spa & nhà hàng hải sản'],
            amenities: isEn
                ? ['Private Beach Access', '3 Resort Pools', 'Breakfast Buffet', 'Water Sports & Kayak', 'Luxury Spa', 'Tennis & Yoga', 'Kids Club', 'Airport Limousine']
                : ['Bãi biển riêng', '3 hồ bơi resort & lagoon', 'Buffet sáng cao cấp', 'Chèo Kayak & thể thao biển', 'Spa trị liệu', 'Sân Tennis & Yoga sáng', 'Kids Club', 'Xe đưa đón hạng sang'],
            ratingsBreakdown: { location: 9.4, cleanliness: 9.5, service: 9.6, facilities: 9.4 },
            reviews: isEn ? [
                { author: 'Thu Hà', travelerType: 'Family', score: '9.6', date: '2026-11', comment: 'Unmatched lush garden vibe and private beach. Worth the splurge if you want true rest.' },
                { author: 'Kenji S.', travelerType: 'Couple', score: '9.3', date: '2026-10', comment: 'Classic Indochine timber interiors, warm hospitality, and quiet mornings by the lagoon pool.' }
            ] : [
                { author: 'Thu Hà', travelerType: 'Gia đình', score: '9.6', date: '11/2026', comment: 'Không gian xanh mát, bãi biển riêng rất sạch và vắng. Phù hợp tuyệt đối nếu muốn nghỉ dưỡng thực sự.' },
                { author: 'Tuấn Kiệt', travelerType: 'Cặp đôi', score: '9.3', date: '10/2026', comment: 'Nội thất gỗ Đông Dương ấm cúng, nhân viên chu đáo từ lúc đón sảnh đến bữa sáng bên biển.' }
            ]
        },
        {
            id: 'ht-6',
            name: isDaNang ? 'Monarque Hotel Danang' : `${dest} Urban Design Hotel`,
            stars: '4★',
            area: isDaNang ? (isEn ? 'My Khe Beachfront' : 'Mặt tiền biển Mỹ Khê') : (isEn ? 'Central Boulevard' : 'Trục phố chính'),
            address: isDaNang ? '238 Võ Nguyên Giáp, Phước Mỹ, Sơn Trà, Đà Nẵng' : `${dest}`,
            addressEn: isDaNang ? '238 Vo Nguyen Giap Street, Phuoc My Ward, Son Tra District, Da Nang, Vietnam' : `City Center, ${dest}`,
            lat: isDaNang ? 16.0588 : undefined,
            lng: isDaNang ? 108.2468 : undefined,
            distanceNote: isEn ? '1 min across road to beach · 6 km from airport' : 'Qua đường 1 phút tới biển · Cách sân bay 6 km',
            rating: '9.2 / 10',
            ratingLabel: isEn ? 'Superb' : 'Xuất sắc',
            imageUrl: '',
            images: [],
            roomType: isEn ? 'Deluxe Partial Ocean View · 32 m²' : 'Phòng Deluxe Hướng Biển · 32 m²',
            nightly: 1680000,
            freeCancellation: true,
            breakfastIncluded: true,
            hasPool: true,
            nearBeach: true,
            hasBidet: true,
            bidetNote: isEn ? 'Handheld bidet sprayer available in all rooms' : 'Có vòi xịt vệ sinh cầm tay ở tất cả các phòng',
            badge: isEn ? 'Top Rated Service' : 'Dịch vụ được khen nhiều',
            reason: isEn
                ? 'Balanced 4-star beachfront rate with complimentary afternoon tea and warm, detail-oriented staff.'
                : 'Mức giá 4★ mặt biển hợp lý, nổi tiếng nhờ dịch vụ tận tâm và tiệc trà chiều miễn phí nhìn ra biển.',
            highlights: isEn
                ? ['Free afternoon tea', 'Rooftop pool & ocean bar', '1 min to My Khe Beach']
                : ['Tặng trà chiều mỗi ngày', 'Hồ bơi tầng thượng', '1 phút qua biển Mỹ Khê'],
            amenities: isEn
                ? ['High-speed Wi-Fi', 'Rooftop Pool', 'Breakfast Buffet', 'Daily Afternoon Tea', 'Gym', 'Airport Shuttle', 'Free Cancellation', '24/7 Concierge']
                : ['Wi-Fi tốc độ cao', 'Hồ bơi tầng thượng', 'Buffet sáng', 'Trà chiều miễn phí mỗi ngày', 'Phòng Gym', 'Đưa đón sân bay', 'Miễn phí hủy phòng', 'Lễ tân 24/7'],
            ratingsBreakdown: { location: 9.4, cleanliness: 9.2, service: 9.6, facilities: 8.9 },
            reviews: isEn ? [
                { author: 'Linh V.', travelerType: 'Couple', score: '9.5', date: '2026-10', comment: 'Afternoon tea with ocean breeze was a lovely surprise. Rooms feel fresh and bright.' },
                { author: 'Mark D.', travelerType: 'Friends', score: '9.0', date: '2026-09', comment: 'Easy walk to seafood restaurants along Vo Nguyen Giap street. Great value for money.' }
            ] : [
                { author: 'Linh V.', travelerType: 'Cặp đôi', score: '9.5', date: '10/2026', comment: 'Tiệc trà chiều miễn phí rất chỉn chu, phòng sáng sủa và nhân viên nhớ tên khách rất thiện cảm.' },
                { author: 'Hoàng Nam', travelerType: 'Nhóm bạn', score: '9.0', date: '09/2026', comment: 'Ngay mặt đường Võ Nguyên Giáp nên tối đi bộ ăn hải sản cực gần, giá mềm hơn nhiều khách sạn kế bên.' }
            ]
        },
        {
            id: 'ht-7',
            name: isDaNang ? 'Stella Maris Beach Danang' : `${dest} Central Avenue Hotel`,
            stars: '4★',
            propertyType: isDaNang ? (isEn ? 'Beach Hotel' : 'Khách sạn biển') : (isEn ? 'City Hotel' : 'Khách sạn trung tâm'),
            area: isDaNang ? (isEn ? 'My Khe Beach' : 'Biển Mỹ Khê') : (isEn ? 'Central Avenue' : 'Trục trung tâm'),
            address: isDaNang ? '03 Võ Văn Kiệt, Phước Mỹ, Sơn Trà, Đà Nẵng' : `${dest}`,
            addressEn: isDaNang ? '3 Vo Van Kiet Street, Phuoc My Ward, Son Tra District, Da Nang, Vietnam' : `Central Avenue, ${dest}`,
            lat: isDaNang ? 16.0609 : undefined,
            lng: isDaNang ? 108.2462 : undefined,
            distanceNote: isEn ? '1 min walk to beach · Near Dragon Bridge road' : '1 phút ra biển · Ngay trục Võ Văn Kiệt thẳng cầu Rồng',
            rating: '9.1 / 10',
            ratingLabel: isEn ? 'Wonderful' : 'Tuyệt vời',
            imageUrl: '',
            images: [],
            roomType: isEn ? 'Senior Deluxe Ocean View · 35 m²' : 'Phòng Senior Deluxe View Biển · 35 m²',
            nightly: 1580000,
            freeCancellation: true,
            breakfastIncluded: true,
            hasPool: true,
            nearBeach: true,
            hasBidet: true,
            bidetNote: isEn ? 'Handheld bidet sprayer in all bathrooms' : 'Có vòi xịt vệ sinh cầm tay ở mọi phòng tắm',
            badge: isEn ? 'Great Location' : 'Vị trí thuận tiện',
            reason: isEn ? 'Right on the main avenue linking the airport, Dragon Bridge, and My Khe Beach.' : 'Nằm ngay trục đường lớn nối thẳng sân bay – Cầu Rồng – biển Mỹ Khê, di chuyển cực tiện.',
            highlights: isEn ? ['Rooftop infinity pool', 'Free breakfast buffet', 'Direct avenue to airport'] : ['Hồ bơi sân thượng', 'Buffet sáng đa dạng', 'Trục đường thẳng ra sân bay'],
            amenities: isEn ? ['Free Wi-Fi', 'Rooftop Pool', 'Breakfast Buffet', 'Spa & Sauna', 'Gym', 'Airport Shuttle', '24/7 Reception'] : ['Wi-Fi miễn phí', 'Hồ bơi sân thượng', 'Buffet sáng', 'Spa & Xông hơi', 'Phòng Gym', 'Đưa đón sân bay', 'Lễ tân 24/7'],
            ratingsBreakdown: { location: 9.5, cleanliness: 9.1, service: 9.1, facilities: 8.9 },
            reviews: isEn ? [
                { author: 'Tuấn A.', travelerType: 'Family', score: '9.2', date: '2026-10', comment: 'Super easy to hail Grab right outside; great sea breeze from the rooftop pool.' },
                { author: 'Emily C.', travelerType: 'Couple', score: '9.0', date: '2026-09', comment: 'Clean modern rooms and hearty breakfast before day trips.' }
            ] : [
                { author: 'Tuấn A.', travelerType: 'Gia đình', score: '9.2', date: '10/2026', comment: 'Vị trí siêu dễ bắt xe, phòng sạch sẽ và hồ bơi tầng thượng gió biển rất mát.' },
                { author: 'Phương L.', travelerType: 'Cặp đôi', score: '9.0', date: '09/2026', comment: 'Bữa sáng ngon, đi bộ 1 phút là chạm cát biển Mỹ Khê.' }
            ]
        },
        {
            id: 'ht-8',
            name: isDaNang ? 'Wink Hotel Danang Centre' : `${dest} Smart Urban Hotel`,
            stars: '4★',
            propertyType: isEn ? 'Design Hotel' : 'Khách sạn thiết kế',
            area: isDaNang ? (isEn ? 'Hai Chau Center' : 'Trung tâm Hải Châu') : (isEn ? 'Downtown' : 'Trung tâm'),
            address: isDaNang ? '178 Trần Phú, Phước Ninh, Hải Châu, Đà Nẵng' : `${dest}`,
            addressEn: isDaNang ? '178 Tran Phu Street, Phuoc Ninh Ward, Hai Chau District, Da Nang, Vietnam' : `Downtown, ${dest}`,
            lat: isDaNang ? 16.0652 : undefined,
            lng: isDaNang ? 108.2236 : undefined,
            distanceNote: isEn ? '3 min walk to Han Market · 24h stay policy' : 'Đi bộ 3 phút ra Chợ Hàn · Nhận/trả phòng linh hoạt 24h',
            rating: '9.0 / 10',
            ratingLabel: isEn ? 'Wonderful' : 'Tuyệt vời',
            imageUrl: '',
            images: [],
            roomType: isEn ? 'Wink Standard Queen · 22 m²' : 'Phòng Wink Standard Queen · 22 m²',
            nightly: 1290000,
            freeCancellation: true,
            breakfastIncluded: true,
            hasPool: false,
            nearBeach: false,
            hasBidet: true,
            bidetNote: isEn ? 'Modern handheld bidet sprayer equipped' : 'Có vòi xịt vệ sinh hiện đại trong phòng',
            badge: isEn ? '24h Flexible Stay' : 'Ở đủ 24 giờ linh hoạt',
            reason: isEn ? 'Unique 24-hour stay policy (check in at 18:00, check out at 18:00 next day) + vibrant co-working lounge.' : 'Chính sách ở trọn 24 giờ cực tiện cho chuyến bay đêm/trưa, ngay trung tâm ẩm thực Trần Phú.',
            highlights: isEn ? ['Stay24 flexible check-out', '24/7 Grab & Go bar', 'Steps to Han Market'] : ['Trả phòng đúng 24h sau check-in', 'Quầy bar & coworking 24/7', 'Sát Chợ Hàn & sông Hàn'],
            amenities: isEn ? ['Ultra-fast Wi-Fi', '24h Gym', 'Self-service Laundromat', 'Breakfast Buffet', 'Co-working Lounge', '24/7 Bar'] : ['Wi-Fi siêu nhanh', 'Phòng Gym 24/7', 'Phòng giặt tự phục vụ', 'Buffet sáng', 'Co-working Lounge', 'Quầy bar 24/7'],
            ratingsBreakdown: { location: 9.5, cleanliness: 9.2, service: 9.0, facilities: 8.7 },
            reviews: isEn ? [
                { author: 'Khánh D.', travelerType: 'Solo', score: '9.3', date: '2026-11', comment: 'Stay24 policy saved us half a day before our evening flight!' },
                { author: 'Rachel M.', travelerType: 'Business', score: '8.9', date: '2026-10', comment: 'Compact room, spotless design, and fast Wi-Fi for remote work.' }
            ] : [
                { author: 'Khánh D.', travelerType: 'Đi một mình', score: '9.3', date: '11/2026', comment: 'Nhờ chính sách ở đủ 24h mà hôm bay tối không cần thuê thêm phòng, quá tiện!' },
                { author: 'Bảo Trâm', travelerType: 'Công tác', score: '8.9', date: '10/2026', comment: 'Phòng gọn hiện đại, sạch tinh tươm, đi bộ ăn uống trung tâm không cần gọi xe.' }
            ]
        },
        {
            id: 'ht-9',
            name: isDaNang ? 'Pullman Danang Beach Resort' : `${dest} Sanctuary Resort & Spa`,
            stars: '5★',
            propertyType: isDaNang ? (isEn ? 'Beach Resort' : 'Resort bãi biển') : (isEn ? 'Resort' : 'Khu nghỉ dưỡng'),
            area: isDaNang ? (isEn ? 'Bac My An Beach' : 'Biển Bắc Mỹ An') : (isEn ? 'Scenic Quarter' : 'Khu nghỉ dưỡng'),
            address: isDaNang ? '101 Võ Nguyên Giáp, Khuê Mỹ, Ngũ Hành Sơn, Đà Nẵng' : `${dest}`,
            addressEn: isDaNang ? '101 Vo Nguyen Giap Street, Khue My Ward, Ngu Hanh Son District, Da Nang, Vietnam' : `Resort Quarter, ${dest}`,
            lat: isDaNang ? 16.0414 : undefined,
            lng: isDaNang ? 108.2504 : undefined,
            distanceNote: isEn ? 'Direct private sandy beach · 12 min to center' : 'Bãi biển riêng cát mịn · 12 phút vào trung tâm',
            rating: '9.4 / 10',
            ratingLabel: isEn ? 'Exceptional' : 'Tuyệt hảo',
            imageUrl: '',
            images: [],
            roomType: isEn ? 'Superior Garden Balcony · 42 m²' : 'Phòng Superior Ban Công Vườn · 42 m²',
            nightly: 3850000,
            freeCancellation: true,
            breakfastIncluded: true,
            hasPool: true,
            nearBeach: true,
            hasBidet: true,
            bidetNote: isEn ? 'Handheld bidet sprayer + bathtub in all rooms' : 'Có vòi xịt vệ sinh + bồn tắm nằm riêng',
            badge: isEn ? 'Resort Pick' : 'Resort nổi bật',
            reason: isEn ? 'Expansive beachfront infinity pool, renowned breakfast spread, and effortless beach access.' : 'Hồ bơi vô cực sát biển siêu rộng, buffet sáng đẳng cấp 5★ và không gian xanh yên bình.',
            highlights: isEn ? ['Private beachfront', 'Giant infinity pool', 'Kids club & water sports'] : ['Bãi biển riêng sạch đẹp', 'Hồ bơi vô cực sát biển', 'Kids club & chèo SUP'],
            amenities: isEn ? ['Private Beach', 'Infinity Pool', '5★ Breakfast Buffet', 'Nang Spa', 'Tennis Court', 'Kids Club', 'Airport Limousine'] : ['Bãi biển riêng', 'Hồ bơi vô cực', 'Buffet sáng 5★', 'Spa trị liệu', 'Sân Tennis', 'Kids Club', 'Xe đưa đón sân bay'],
            ratingsBreakdown: { location: 9.4, cleanliness: 9.5, service: 9.5, facilities: 9.4 },
            reviews: isEn ? [
                { author: 'Gia Huy', travelerType: 'Family', score: '9.6', date: '2026-10', comment: 'Best resort pool and beach combo for families with kids.' },
                { author: 'Claire B.', travelerType: 'Couple', score: '9.3', date: '2026-09', comment: 'Outstanding breakfast buffet and sunset cocktails right on the sand.' }
            ] : [
                { author: 'Gia Huy', travelerType: 'Gia đình', score: '9.6', date: '10/2026', comment: 'Hồ bơi và bãi biển riêng đẹp xuất sắc, trẻ nhỏ chơi cả ngày không chán.' },
                { author: 'Minh Châu', travelerType: 'Cặp đôi', score: '9.3', date: '09/2026', comment: 'Buffet sáng rất phong phú, chiều ngồi bar bãi biển ngắm hoàng hôn cực thư giãn.' }
            ]
        },
        {
            id: 'ht-10',
            name: isDaNang ? 'Canvas Danang Beach Hotel' : `${dest} Modern Suite Hotel`,
            stars: '4★',
            propertyType: isDaNang ? (isEn ? 'Beach Hotel' : 'Khách sạn biển') : (isEn ? 'City Hotel' : 'Khách sạn trung tâm'),
            area: isDaNang ? (isEn ? 'My Khe Beachfront' : 'Mặt tiền Mỹ Khê') : (isEn ? 'Midtown' : 'Khu trung tâm'),
            address: isDaNang ? '234 Võ Nguyên Giáp, Phước Mỹ, Sơn Trà, Đà Nẵng' : `${dest}`,
            addressEn: isDaNang ? '234 Vo Nguyen Giap Street, Phuoc My Ward, Son Tra District, Da Nang, Vietnam' : `Midtown, ${dest}`,
            lat: isDaNang ? 16.0593 : undefined,
            lng: isDaNang ? 108.2466 : undefined,
            distanceNote: isEn ? '1 min to beach · Quiet modern rooms' : '1 phút qua đường ra biển · Phòng mới sạch đẹp',
            rating: '9.0 / 10',
            ratingLabel: isEn ? 'Wonderful' : 'Tuyệt vời',
            imageUrl: '',
            images: [],
            roomType: isEn ? 'Deluxe Twin / King · 32 m²' : 'Phòng Deluxe 2 Giường / King · 32 m²',
            nightly: 1450000,
            freeCancellation: true,
            breakfastIncluded: true,
            hasPool: true,
            nearBeach: true,
            hasBidet: true,
            bidetNote: isEn ? 'Handheld bidet sprayer available' : 'Có vòi xịt vệ sinh cầm tay',
            badge: isEn ? 'Value Beach 4★' : '4★ biển giá tốt',
            reason: isEn ? 'Under 1.5M VND/night right on the beachfront strip with infinity pool and bright modern interiors.' : 'Dưới 1.5 triệu/đêm ngay mặt tiền biển Mỹ Khê, có hồ bơi vô cực và phòng thiết kế sáng đẹp.',
            highlights: isEn ? ['Under 1.5M VND / night', 'Oceanfront infinity pool', 'Free breakfast included'] : ['Giá dưới 1.5tr / đêm', 'Hồ bơi vô cực hướng biển', 'Đã gồm buffet sáng'],
            amenities: isEn ? ['Free Wi-Fi', 'Infinity Pool', 'Breakfast Buffet', 'Spa', 'Gym', 'Airport Transfer', '24/7 Front Desk'] : ['Wi-Fi miễn phí', 'Hồ bơi vô cực', 'Buffet sáng', 'Spa', 'Phòng Gym', 'Đưa đón sân bay', 'Lễ tân 24/7'],
            ratingsBreakdown: { location: 9.3, cleanliness: 9.1, service: 9.0, facilities: 8.8 },
            reviews: isEn ? [
                { author: 'Hồng Phúc', travelerType: 'Friends', score: '9.1', date: '2026-10', comment: 'Hard to beat this price for a clean 4-star directly facing My Khe Beach.' },
                { author: 'Liam T.', travelerType: 'Couple', score: '8.9', date: '2026-08', comment: 'Good shower pressure, comfortable bed, and quick beach access.' }
            ] : [
                { author: 'Hồng Phúc', travelerType: 'Nhóm bạn', score: '9.1', date: '10/2026', comment: 'Tầm giá dưới 1.5tr ngay mặt biển có hồ bơi vô cực thì quá hời, phòng mới sạch.' },
                { author: 'Ngọc Ánh', travelerType: 'Cặp đôi', score: '8.9', date: '08/2026', comment: 'Giường êm, nước nóng mạnh, buổi tối đi bộ sang quán hải sản kế bên rất tiện.' }
            ]
        },
        {
            id: 'ht-11',
            name: isDaNang ? 'Sea Near Me Hotel Danang' : `${dest} Cozy City Boutique`,
            stars: '3★',
            propertyType: isEn ? 'Boutique' : 'Boutique tiết kiệm',
            area: isDaNang ? (isEn ? 'An Thuong · My An' : 'Phố An Thượng · Mỹ An') : (isEn ? 'Local Cafe Quarter' : 'Khu phố ăn uống'),
            address: isDaNang ? '42 An Thượng 26, Mỹ An, Ngũ Hành Sơn, Đà Nẵng' : `${dest}`,
            addressEn: isDaNang ? '42 An Thuong 26 Street, My An Ward, Ngu Hanh Son District, Da Nang, Vietnam' : `Cafe Quarter, ${dest}`,
            lat: isDaNang ? 16.0488 : undefined,
            lng: isDaNang ? 108.2463 : undefined,
            distanceNote: isEn ? '4 min walk to beach · Surrounded by cafes' : 'Đi bộ 4 phút ra biển · Xung quanh toàn quán café ngon',
            rating: '8.8 / 10',
            ratingLabel: isEn ? 'Very Good' : 'Rất tốt',
            imageUrl: '',
            images: [],
            roomType: isEn ? 'Superior Double · 25 m²' : 'Phòng Superior 1 Giường Đôi · 25 m²',
            nightly: 890000,
            freeCancellation: true,
            breakfastIncluded: true,
            hasPool: true,
            nearBeach: true,
            hasBidet: true,
            bidetNote: isEn ? 'Handheld bidet sprayer available' : 'Có vòi xịt vệ sinh trong phòng',
            badge: isEn ? 'Budget Pick' : 'Siêu tiết kiệm',
            reason: isEn ? 'Under 900k VND/night with a rooftop plunge pool, breakfast, and 4-minute walk to My An Beach.' : 'Chưa tới 900k/đêm vẫn có hồ bơi sân thượng, bữa sáng và đi bộ 4 phút ra bãi biển Mỹ An.',
            highlights: isEn ? ['Under 900k VND / night', 'Rooftop plunge pool', '4 min to beach & cafes'] : ['Dưới 900k / đêm', 'Có hồ bơi nhỏ sân thượng', 'Gần biển & phố café An Thượng'],
            amenities: isEn ? ['Free Wi-Fi', 'Rooftop Plunge Pool', 'Breakfast', 'Motorbike Rental', 'Laundry', '24/7 Front Desk'] : ['Wi-Fi miễn phí', 'Hồ bơi sân thượng', 'Bữa sáng', 'Cho thuê xe máy', 'Giặt ủi', 'Lễ tân 24/7'],
            ratingsBreakdown: { location: 9.1, cleanliness: 8.8, service: 9.0, facilities: 8.4 },
            reviews: isEn ? [
                { author: 'Trung K.', travelerType: 'Friends', score: '9.0', date: '2026-10', comment: 'Clean, quiet street, friendly staff who helped us rent scooters effortlessly.' },
                { author: 'Nina P.', travelerType: 'Solo', score: '8.7', date: '2026-09', comment: 'Great budget base near brunch cafes and the beach.' }
            ] : [
                { author: 'Trung K.', travelerType: 'Nhóm bạn', score: '9.0', date: '10/2026', comment: 'Giá rất mềm cho chuyến đi tự túc, lễ tân hỗ trợ thuê xe máy giao tận cửa.' },
                { author: 'Thùy Linh', travelerType: 'Đi một mình', score: '8.7', date: '09/2026', comment: 'Khu An Thượng buổi tối vui và an toàn, bước ra cửa là có đủ quán ăn sáng & café.' }
            ]
        },
        {
            id: 'ht-12',
            name: isDaNang ? 'Hilton Da Nang' : `${dest} Skyline Executive Hotel`,
            stars: '5★',
            propertyType: isEn ? 'Luxury City' : '5★ Trung tâm',
            area: isDaNang ? (isEn ? 'Bach Dang · Han River' : 'Bạch Đằng · Sông Hàn') : (isEn ? 'Financial Center' : 'Trung tâm thành phố'),
            address: isDaNang ? '50 Bạch Đằng, Hải Châu 1, Hải Châu, Đà Nẵng' : `${dest}`,
            addressEn: isDaNang ? '50 Bach Dang Street, Hai Chau 1 Ward, Hai Chau District, Da Nang, Vietnam' : `City Center, ${dest}`,
            lat: isDaNang ? 16.0716 : undefined,
            lng: isDaNang ? 108.2248 : undefined,
            distanceNote: isEn ? 'Next to Han River Bridge · 10 min to airport' : 'Sát cầu Sông Hàn · 10 phút ra sân bay',
            rating: '9.3 / 10',
            ratingLabel: isEn ? 'Superb' : 'Xuất sắc',
            imageUrl: '',
            images: [],
            roomType: isEn ? 'Guest Room River View · 37 m²' : 'Phòng Guest Room View Sông · 37 m²',
            nightly: 3150000,
            freeCancellation: true,
            breakfastIncluded: true,
            hasPool: true,
            nearBeach: false,
            hasBidet: false,
            bidetNote: isEn ? 'Standard rooms have no handheld sprayer (confirm suite upgrade)' : 'Phòng tiêu chuẩn không có vòi xịt cầm tay (nên hỏi nâng hạng hoặc xác nhận trước)',
            badge: isEn ? 'International 5★' : 'Chuẩn 5★ Quốc tế',
            reason: isEn ? 'Polished international 5-star standard with panoramic river views, rooftop bar, and prime downtown access.' : 'Tiêu chuẩn 5★ quốc tế ổn định, phòng view cầu Sông Hàn rộng thoáng và nhà hàng tầng cao.',
            highlights: isEn ? ['Panoramic river & bridge view', 'Rooftop bar & outdoor pool', 'Executive lounge'] : ['View cầu Sông Hàn toàn cảnh', 'Hồ bơi ngoài trời & Sky bar', 'Executive Lounge'],
            amenities: isEn ? ['High-speed Wi-Fi', 'Outdoor Pool', '5★ Breakfast Buffet', 'Rooftop Bar', '24h Fitness Center', 'Executive Lounge', 'Valet Parking'] : ['Wi-Fi tốc độ cao', 'Hồ bơi ngoài trời', 'Buffet sáng 5★', 'Rooftop Bar', 'Phòng Gym 24/7', 'Executive Lounge', 'Đỗ xe có nhân viên'],
            ratingsBreakdown: { location: 9.6, cleanliness: 9.4, service: 9.3, facilities: 9.2 },
            reviews: isEn ? [
                { author: 'Việt Anh', travelerType: 'Business', score: '9.5', date: '2026-11', comment: 'Quiet soundproof rooms, consistent Hilton bed comfort, and lovely river sunrise.' },
                { author: 'Sophie G.', travelerType: 'Couple', score: '9.1', date: '2026-10', comment: 'Walkable to central cafes and Dragon Bridge; rooftop bar views are fantastic.' }
            ] : [
                { author: 'Việt Anh', travelerType: 'Công tác', score: '9.5', date: '11/2026', comment: 'Cách âm tuyệt đối, giường cực êm và vị trí ngay trung tâm Bạch Đằng rất đẳng cấp.' },
                { author: 'Thanh Tùng', travelerType: 'Cặp đôi', score: '9.1', date: '10/2026', comment: 'Tối lên bar tầng cao ngắm thành phố rất đẹp; lưu ý hỏi trước về vòi xịt nếu cần.' }
            ]
        }
    ];

    const roomAmenitiesBase = isEn
        ? ['Free Wi-Fi', 'Room slippers', 'Toothbrush & toiletries', 'Hair dryer', 'Electric kettle', 'Mini fridge', 'Air conditioning', 'In-room safe']
        : ['Wi-Fi miễn phí', 'Dép đi trong phòng', 'Bàn chải & đồ vệ sinh', 'Máy sấy tóc', 'Ấm đun nước', 'Tủ lạnh mini', 'Điều hòa', 'Két an toàn'];

    const roomCount = Math.max(1, Number(input.hotelRooms) || rooms || 1);
    const wantedPerks = new Set(Array.isArray(input.hotelPerks) ? input.hotelPerks : []);
    const wantedStars = String(input.hotelStars || '');
    const wantedType = String(input.hotelPropertyType || 'any').toLowerCase();
    const minRating = Number(input.hotelMinRating) || 0;

    function scoreHotel(h) {
        let score = 0;
        if (wantedStars && wantedStars !== 'any' && h.stars === wantedStars) score += 3;
        if (minRating > 0 && parseFloat(h.rating) >= minRating) score += 2;
        if (wantedType !== 'any') {
            const pType = normalizeKey(h.propertyType || '');
            if (wantedType === 'resort' && pType.includes('resort')) score += 3;
            else if (wantedType === 'apartment' && (pType.includes('can ho') || pType.includes('apartment') || pType.includes('suite'))) score += 3;
            else if (wantedType === 'villa' && pType.includes('villa')) score += 3;
            else if (wantedType === 'homestay' && (pType.includes('boutique') || pType.includes('homestay'))) score += 3;
            else if (wantedType === 'hotel' && (pType.includes('khach san') || pType.includes('hotel'))) score += 2;
        }
        if (wantedPerks.has('bidet') && h.hasBidet) score += 3;
        if (wantedPerks.has('breakfast') && h.breakfastIncluded) score += 2;
        if (wantedPerks.has('free_cancel') && h.freeCancellation) score += 2;
        if (wantedPerks.has('pool') && h.hasPool) score += 2;
        if (wantedPerks.has('near_beach') && h.nearBeach) score += 2;
        return score;
    }

    const ensureGallery = (h) => {
        const list = [];
        const add = (u) => { if (u && !list.includes(u)) list.push(u); };
        add(h.imageUrl);
        add(h.nearBeach ? '' : '');
        add('');
        add('');
        add(h.hasPool ? '' : '');
        if (list.length < 5) {
            for (const extra of ['', '', '', '']) {
                if (list.length >= 5) break;
                add(extra);
            }
        }
        return list.slice(0, 5);
    };

    const sanitizeCityCopy = (text) => {
        if (isDaNang || !text) return text;
        const localHub = isEn ? `${dest} center` : `trung tâm ${dest}`;
        return String(text)
            .replace(/biển Mỹ Khê|bãi biển Mỹ An|bãi tắm/gi, localHub)
            .replace(/My Khe Beach|My An Beach/gi, localHub)
            .replace(/trục Bạch Đằng|mặt đường Võ Nguyên Giáp|trục Võ Văn Kiệt thẳng cầu Rồng|trung tâm ẩm thực Trần Phú|trung tâm Bạch Đằng/gi, isEn ? `central ${dest}` : `trục trung tâm ${dest}`)
            .replace(/Vo Nguyen Giap street|An Thuong cafes|Han Market|Dragon Bridge|Han River Bridge/gi, localHub)
            .replace(/chợ Hàn và cầu Rồng|Chợ Hàn & sông Hàn|Chợ Hàn|cầu Rồng|cầu Sông Hàn|phố café An Thượng|Khu An Thượng|khu An Thượng/gi, localHub)
            .replace(/– Cầu Rồng – /gi, ' – ')
            .replace(/mặt tiền biển|mặt biển/gi, isEn ? 'central' : 'trung tâm');
    };

    const [centerLat, centerLng] = resolveGenericCenter(dest);
    const mapped = specs.map((h, idx) => {
        const extraRoom = h.stars === '5★'
            ? (isEn ? ['Bathrobes', 'Bathtub', 'Espresso machine'] : ['Áo choàng tắm', 'Bồn tắm nằm', 'Máy pha cà phê'])
            : h.stars === '4★'
                ? (isEn ? ['Bathrobes', 'Work desk', 'Balcony'] : ['Áo choàng tắm', 'Bàn làm việc', 'Ban công riêng'])
                : (isEn ? ['Fresh towels', 'Work desk'] : ['Khăn tắm mới mỗi ngày', 'Bàn làm việc']);
        const lat = Number.isFinite(h.lat) ? h.lat : Math.round((centerLat + ((idx % 5) - 2) * 0.008) * 10000) / 10000;
        const lng = Number.isFinite(h.lng) ? h.lng : Math.round((centerLng + ((idx % 4) - 1.5) * 0.009) * 10000) / 10000;
        const cleanReviews = Array.isArray(h.reviews)
            ? h.reviews.map(r => ({ ...r, comment: sanitizeCityCopy(r.comment) }))
            : h.reviews;
        return {
            id: h.id,
            name: h.name,
            stars: h.stars,
            area: h.area,
            address: isEn && h.addressEn ? h.addressEn : h.address,
            addressEn: h.addressEn || h.address,
            addressVi: h.address,
            lat,
            lng,
            distanceNote: sanitizeCityCopy(h.distanceNote),
            rating: h.rating,
            ratingLabel: h.ratingLabel,
            reviewCountLabel: reviewSummaryTag,
            imageUrl: h.imageUrl,
            images: ensureGallery(h),
            propertyType: h.propertyType || (isDaNang && h.nearBeach ? (isEn ? 'Beach Hotel' : 'Khách sạn biển') : (isEn ? 'City Hotel' : 'Khách sạn trung tâm')),
            roomType: sanitizeCityCopy(h.roomType),
            checkInTime: '14:00',
            checkOutTime: '12:00',
            freeCancellation: h.freeCancellation,
            breakfastIncluded: h.breakfastIncluded,
            hasPool: h.hasPool,
            nearBeach: isDaNang ? h.nearBeach : false,
            hasBidet: Boolean(h.hasBidet),
            bidetNote: h.bidetNote || (h.hasBidet
                ? (isEn ? 'Handheld bidet sprayer available' : 'Có vòi xịt vệ sinh trong phòng')
                : (isEn ? 'No bidet sprayer (confirm with hotel)' : 'Không có vòi xịt (nên xác nhận trước với khách sạn)')),
            estimatedNightlyVnd: h.nightly,
            totalEstimatedVnd: h.nightly * nights * roomCount,
            highlights: Array.isArray(h.highlights) ? h.highlights.map(sanitizeCityCopy) : h.highlights,
            amenities: [...roomAmenitiesBase, ...extraRoom],
            ratingsBreakdown: h.ratingsBreakdown,
            reviews: cleanReviews,
            badge: h.badge,
            reason: sanitizeCityCopy(h.reason),
            bookingUrl: buildHotelBookingUrl(h.name, dest, input),
            selected: false
        };
    });

    const hasCustomPrefs = wantedPerks.size > 0 || (wantedType !== 'any') || minRating > 0 || (wantedStars && wantedStars !== 'any');
    if (hasCustomPrefs) {
        mapped.sort((a, b) => scoreHotel(b) - scoreHotel(a));
    }
    if (mapped.length > 0) mapped[0].selected = true;
    return mapped;
}

module.exports = { buildDemoHotels };
