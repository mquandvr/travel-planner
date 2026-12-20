export const HOTEL_IMAGES = [
    './assets/hotels/hotel-beach-infinity.webp',
    './assets/hotels/hotel-resort-villa.webp',
    './assets/hotels/hotel-river-tower.webp',
    './assets/hotels/hotel-boutique-oldtown.webp',
    './assets/hotels/hotel-family-suite.webp',
    './assets/hotels/hotel-city-design.webp',
    './assets/hotels/hotel-spa-wellness.webp',
    './assets/hotels/hotel-ocean-balcony.webp',
    './assets/hotels/hotel-rooftop-bar.webp',
    './assets/hotels/hotel-lobby-lounge.webp',
    './assets/hotels/hotel-luxury-bath.webp',
    './assets/hotels/hotel-breakfast-buffet.webp'
];

export const HOTEL_ADJS: Array<[string, string, string]> = [
    ['Ánh Dương', 'Sunrise', 'hotel'],
    ['Biển Ngọc', 'Pearl Coast', 'resort'],
    ['Trung Tâm', 'Central', 'hotel'],
    ['Phố Cổ', 'Old Town', 'hotel'],
    ['Gia Đình', 'Family Suites', 'apartment'],
    ['Thiết Kế', 'Urban Design', 'hotel'],
    ['An Hòa Spa', 'Wellness Spa', 'resort'],
    ['Ban Công Xanh', 'Sky Balcony', 'hotel'],
    ['Tầng Thượng', 'Rooftop Residence', 'hotel'],
    ['Boutique Vườn', 'Garden Boutique', 'hotel'],
    ['Hoàng Gia', 'Imperial', 'hotel'],
    ['Bình Minh', 'Morning Table', 'hotel'],
    ['Gió Mới', 'Breeze Homestay', 'homestay'],
    ['Sắc Màu', 'Atelier Stay', 'hotel'],
    ['Hòa Bình', 'Serenity Suites', 'apartment'],
    ['Ngọc Trai', 'White Pearl', 'hotel'],
    ['Cánh Buồm', 'Sail Hostel', 'hostel'],
    ['Bờ Sông', 'Riverfront', 'hotel'],
    ['Nhiệt Đới', 'Tropical Villa', 'resort'],
    ['Cao Cấp', 'Executive View', 'apartment']
];

export const DINING_SPECS: Array<[string, string, string, string, 'morning' | 'lunch' | 'afternoon' | 'evening']> = [
    ['Quán Sáng Bản Địa', 'Local Morning Kitchen', 'Bún / phở đặc sản', 'Signature morning noodles', 'morning'],
    ['Bếp Nhà Truyền Thống', 'Heritage Home Eatery', 'Cơm niêu gia đình', 'Claypot family rice', 'lunch'],
    ['Hải Sản & Nướng Tươi', 'Fresh Grill & Seafood', 'Món nướng than hoa', 'Charcoal grilled seafood', 'evening'],
    ['Tiệm Bánh Đường Phố', 'Street Bakery & Snacks', 'Bánh nóng giòn', 'Crispy local pastries', 'afternoon'],
    ['Phở / Mì Cổ Truyền', 'Classic Noodle House', 'Nước dùng ninh xương', 'Slow-simmered broth noodles', 'morning'],
    ['Cà Phê View Đẹp', 'Scenic Coffee Lounge', 'Cà phê đặc sản rang mộc', 'Specialty pour-over coffee', 'afternoon'],
    ['Chợ Đêm Ẩm Thực', 'Night Food Market', 'Món ăn vặt đêm', 'Evening street snacks', 'evening'],
    ['Bánh Mì Đặc Sản', 'Artisan Banh Mi Spot', 'Bánh mì pate nướng', 'Crispy artisan baguette', 'lunch'],
    ['Quán Ăn Lâu Đời', 'Old Quarter Diner', 'Món trộn đậm vị', 'Signature mixed bowl', 'lunch'],
    ['Nhà Hàng Cơm Gà', 'Chicken Rice House', 'Cơm gà xé phay', 'Fragrant shredded chicken rice', 'lunch'],
    ['Bếp Cuốn Hiện Đại', 'Modern Roll Kitchen', 'Mẹt cuốn tổng hợp', 'Fresh herb roll platter', 'evening'],
    ['Tiệm Chè & Tráng Miệng', 'Sweet Soup & Dessert', 'Chè mát nhiệt đới', 'Chilled tropical sweet soup', 'afternoon'],
    ['Góc Ăn Nhanh Địa Phương', 'Quick Local Bites', 'Món cuốn & nước chấm', 'Quick street-style bites', 'lunch'],
    ['Xưởng Rang Cà Phê', 'Roastery & Cafe', 'Cold brew thủ công', 'Craft cold brew', 'morning'],
    ['Quán Hải Sản Bình Dân', 'Neighborhood Seafood', 'Ốc & nghêu hấp sả', 'Lemongrass steamed clams', 'evening'],
    ['Nhà Hàng Ven Sông', 'Riverside Dining Room', 'Ẩm thực ba miền', 'Regional tasting menu', 'evening'],
    ['Cà Phê Sân Thượng', 'Rooftop Sunset Cafe', 'Cà phê trứng & trà', 'Egg coffee & herbal tea', 'afternoon'],
    ['Góc Ăn Vặt Chiều', 'Afternoon Street Stall', 'Xiên nướng & gỏi', 'Grilled skewers & salad', 'afternoon'],
    ['Bistro Nướng Củi', 'Wood-Fired Bistro', 'Pizza & pasta tươi', 'Wood-fired pizza & pasta', 'evening'],
    ['Bếp Chay Thanh Tịnh', 'Mindful Veggie Kitchen', 'Lẩu nấm chay hữu cơ', 'Organic mushroom hotpot', 'lunch']
];

export const ATTR_SPECS: Array<[string, string, string, string, number, 'morning' | 'lunch' | 'afternoon' | 'evening']> = [
    ['Biểu Tượng Trung Tâm', 'Central Landmark', 'Biểu tượng', 'Landmark', 60, 'evening'],
    ['Bãi Tắm & Công Viên', 'Waterfront Park', 'Thư giãn', 'Relaxation', 120, 'morning'],
    ['Điểm Ngắm Toàn Cảnh', 'Panoramic Viewpoint', 'Ngắm cảnh', 'Viewpoint', 150, 'morning'],
    ['Di Tích Cổ Kính', 'Historic Heritage Site', 'Lịch sử', 'History', 120, 'morning'],
    ['Chùa & Điểm Tâm Linh', 'Hilltop Pagoda', 'Tâm linh', 'Spiritual', 90, 'afternoon'],
    ['Phố Đi Bộ Đèn Lồng', 'Lantern Walking Street', 'Về đêm', 'Nightlife', 150, 'evening'],
    ['Chợ Truyền Thống', 'Central Traditional Market', 'Mua sắm', 'Shopping', 75, 'afternoon'],
    ['Bảo Tàng Văn Hóa', 'Cultural Museum', 'Bảo tàng', 'Museum', 90, 'afternoon'],
    ['Cầu Tình Yêu Ven Sông', 'Riverside Love Pier', 'Check-in', 'Photo spot', 45, 'evening'],
    ['Vườn Sinh Thái Xanh', 'Eco Nature Reserve', 'Thiên nhiên', 'Nature', 120, 'afternoon'],
    ['Đỉnh Đồi Đón Bình Minh', 'Sunrise Ridge', 'Khám phá', 'Adventure', 90, 'morning'],
    ['Tổ Hợp Giải Trí', 'Entertainment Complex', 'Giải trí', 'Entertainment', 150, 'evening'],
    ['Khu Phố Ẩm Thực', 'Local Foodie Quarter', 'Ẩm thực', 'Foodie', 90, 'afternoon'],
    ['Làng Nghề Thủ Công', 'Artisan Craft Village', 'Làng nghề', 'Craft', 90, 'afternoon'],
    ['Bãi Biển Yên Bình', 'Quiet Coastal Strip', 'Thư giãn', 'Relaxation', 120, 'afternoon'],
    ['Khu Suối Khoáng & Spa', 'Hot Springs Retreat', 'Sức khỏe', 'Wellness', 240, 'morning'],
    ['Bờ Đá Hoang Sơ', 'Hidden Rocky Coast', 'Hoang sơ', 'Hidden gem', 120, 'morning'],
    ['Phòng Tranh Nghệ Thuật', 'Fine Arts Gallery', 'Nghệ thuật', 'Art', 60, 'afternoon'],
    ['Du Thuyền Hoàng Hôn', 'Sunset River Cruise', 'Du thuyền', 'Cruise', 60, 'evening'],
    ['Quần Thể Di Sản', 'UNESCO Heritage Complex', 'Di sản', 'Heritage', 180, 'morning']
];

export const AUTHORS = ['Minh Tuấn', 'Sarah J.', 'Lan Anh', 'David K.', 'Thu Hà', 'Kenji S.', 'Hoàng Nam', 'Emily C.', 'Đức Thịnh', 'Hana P.'];
