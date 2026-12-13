'use strict';

function normalizeKey(str) {
    return String(str || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .trim();
}

const VN_KEYWORDS = [
    'da nang', 'ha noi', 'hanoi', 'ho chi minh', 'sai gon', 'phu quoc', 'da lat',
    'nha trang', 'hoi an', 'hue', 'sapa', 'sa pa', 'ha long', 'ninh binh', 'quy nhon',
    'vung tau', 'can tho', 'phan thiet', 'mui ne', 'con dao', 'viet nam', 'vietnam', 'hai phong'
];

const EMBASSY_DIRECTORY = [
    {
        keys: ['shanghai', 'thuong hai', 'pvg', 'trung quoc', 'china', 'beijing', 'bac kinh'],
        countryVi: 'Trung Quốc (Thượng Hải)', countryEn: 'China (Shanghai)',
        nameVi: 'Tổng Lãnh sự quán Việt Nam tại Thượng Hải (ĐSQ Bắc Kinh: +86-10-65321155)',
        nameEn: 'Consulate General of Vietnam in Shanghai (Beijing Embassy: +86-10-65321155)',
        address: '3rd Floor, Huachen Financial Mansion, No. 900 Pudong Avenue, Shanghai (200135) · Mon–Fri 09:00–17:00',
        phone: '+86-21-68555871 / +86-21-68555872',
        hotline: '+86-13472652588',
        police: '110', ambulance: '120',
        plugVi: 'Ổ cắm 2 chấu dẹt hoặc 3 chấu dẹt 220V (nên mang đầu chuyển). Múi giờ nhanh hơn Việt Nam 1 tiếng.',
        plugEn: 'Flat 2-pin or 3-pin 220V outlets (bring an adapter). Time zone is 1 hour ahead of Vietnam.',
        currencyVi: 'Nhân dân tệ (CNY/RMB); liên kết Visa/Mastercard vào Alipay & WeChat Pay trước khi bay (giao dịch >200 RMB chịu phí 3%, ≤200 RMB miễn phí). Cài eSIM/VPN trước để dùng Google/FB/Zalo; tuyệt đối không mua vé Disneyland từ cò ngoài phố.',
        currencyEn: 'Chinese Yuan (CNY/RMB); link Visa/Mastercard to Alipay & WeChat Pay before departure (>200 RMB incurs 3% fee; ≤200 RMB is fee-free). Set up travel eSIM/VPN before arrival; never buy Disneyland tickets from street touts.'
    },
    {
        keys: ['tokyo', 'osaka', 'kyoto', 'nhat ban', 'japan', 'fukuoka', 'sapporo'],
        countryVi: 'Nhật Bản', countryEn: 'Japan',
        nameVi: 'Đại sứ quán Việt Nam tại Nhật Bản (Tokyo)',
        nameEn: 'Embassy of Vietnam in Japan (Tokyo)',
        address: '50-11 Motoyoyogi-cho, Shibuya-ku, Tokyo 151-0062, Japan',
        phone: '+81 3-3466-3311',
        hotline: '+81 80-3590-9136',
        police: '110', ambulance: '119',
        plugVi: 'Ổ cắm loại A (2 chấu dẹt, 100V) — cần mang đầu chuyển nếu dùng phích tròn.',
        plugEn: 'Type A flat-pin outlets (100V) — bring a flat-pin adapter.',
        currencyVi: 'Yên Nhật (JPY); tàu điện dùng thẻ Suica/ICOCA (thêm vào Apple Wallet), nhiều quán nhỏ vẫn ưu tiên tiền mặt.',
        currencyEn: 'Japanese Yen (JPY); load Suica/ICOCA for transit and keep cash for small eateries.'
    },
    {
        keys: ['seoul', 'busan', 'jeju', 'han quoc', 'korea'],
        countryVi: 'Hàn Quốc', countryEn: 'South Korea',
        nameVi: 'Đại sứ quán Việt Nam tại Hàn Quốc (Seoul)',
        nameEn: 'Embassy of Vietnam in South Korea (Seoul)',
        address: '123 Bukchon-ro, Jongno-gu, Seoul 03052, South Korea',
        phone: '+82 2-720-5124',
        hotline: '+82 10-6315-6618',
        police: '112', ambulance: '119',
        plugVi: 'Ổ cắm loại C/F (2 chấu tròn, 220V) — tương thích tốt với phích cắm Việt Nam.',
        plugEn: 'Type C/F round-pin outlets (220V).',
        currencyVi: 'Won (KRW); dùng Naver Map hoặc KakaoMap thay Google Maps, mua thẻ T-money tại cửa hàng tiện lợi.',
        currencyEn: 'Korean Won (KRW); use Naver Map or KakaoMap instead of Google Maps, plus a T-money card.'
    },
    {
        keys: ['bangkok', 'phuket', 'chiang mai', 'thai lan', 'thailand', 'pattaya'],
        countryVi: 'Thái Lan', countryEn: 'Thailand',
        nameVi: 'Đại sứ quán Việt Nam tại Thái Lan (Bangkok)',
        nameEn: 'Embassy of Vietnam in Thailand (Bangkok)',
        address: '83/1 Wireless Road, Lumpini, Pathumwan, Bangkok 10330',
        phone: '+66 2-251-5838',
        hotline: '+66 89-896-6653',
        police: '191 (Tourist Police: 1155)', ambulance: '1669',
        plugVi: 'Ổ cắm đa năng 220V (A/B/C), dùng bình thường với sạc Việt Nam.',
        plugEn: 'Universal 220V outlets (Type A/B/C).',
        currencyVi: 'Baht (THB); đi Grab/Bolt hoặc BTS/MRT tránh kẹt xe, nhớ mặc trang phục kín đáo khi vào Hoàng Cung/Chùa.',
        currencyEn: 'Thai Baht (THB); use BTS/MRT or Grab/Bolt to avoid traffic, dress modestly at temples.'
    },
    {
        keys: ['singapore'],
        countryVi: 'Singapore', countryEn: 'Singapore',
        nameVi: 'Đại sứ quán Việt Nam tại Singapore',
        nameEn: 'Embassy of Vietnam in Singapore',
        address: '10 Leedon Park, Singapore 267887',
        phone: '+65 6462-5938',
        hotline: '+65 9182-1518',
        police: '999', ambulance: '995',
        plugVi: 'Ổ cắm 3 chấu vuông loại G (230V) — BẮT BUỘC mang đầu chuyển 3 chấu.',
        plugEn: 'Type G 3-pin square outlets (230V) — bring a UK-style adapter.',
        currencyVi: 'Đô la Singapore (SGD); chạm thẻ Visa/Mastercard trực tiếp qua cổng MRT/bus, không mang kẹo cao su và giữ vệ sinh nơi công cộng.',
        currencyEn: 'Singapore Dollar (SGD); tap contactless cards directly on MRT/bus, follow strict public cleanliness rules.'
    },
    {
        keys: ['taipei', 'dai loan', 'taiwan', 'kaohsiung', 'taichung'],
        countryVi: 'Đài Loan', countryEn: 'Taiwan',
        nameVi: 'Văn phòng Kinh tế & Văn hóa Việt Nam tại Đài Bắc',
        nameEn: 'Vietnam Economic & Cultural Office in Taipei',
        address: '3F, No. 65 Songjiang Rd, Zhongshan District, Taipei 104',
        phone: '+886 2-2516-6626',
        hotline: '+886 933-262-936',
        police: '110', ambulance: '119',
        plugVi: 'Ổ cắm 2 chấu dẹt loại A (110V) — mang đầu chuyển chấu dẹt.',
        plugEn: 'Type A flat-pin outlets (110V).',
        currencyVi: 'Đài tệ (TWD); mua thẻ EasyCard để đi MRT/xe buýt và thanh toán ở 7-Eleven/FamilyMart.',
        currencyEn: 'New Taiwan Dollar (TWD); get an EasyCard for MRT, buses, and convenience stores.'
    }
];

function isDomesticVietnam(dest) {
    const k = normalizeKey(dest);
    if (!k) return true;
    return VN_KEYWORDS.some(w => k.includes(w));
}

function buildDestinationGuide(input) {
    const isEn = input.lang === 'en';
    const dest = input.destination || 'Đà Nẵng';
    const key = normalizeKey(dest);
    const isInternational = !isDomesticVietnam(dest);
    const month = Number(String(input.departDate || '').split('-')[1]) || 6;
    const isCoolSeason = month <= 2 || month >= 11;

    if (!isInternational) {
        return {
            isInternational: false,
            weatherSummary: isEn
                ? `${dest} in month ${month}: ${isCoolSeason ? '21–26°C, mild breeze with occasional light showers.' : '26–33°C, bright sun and warm evenings.'}`
                : `${dest} tháng ${month}: ${isCoolSeason ? '21–26°C, mát mẻ, đôi lúc có mưa nhẹ hoặc gió biển chiều tối.' : '26–33°C, nắng đẹp ban ngày, chiều tối thoáng mát.'}`,
            clothingTips: isEn ? [
                'Breathable cotton/linen outfits + comfortable walking sneakers for daytime sightseeing.',
                isCoolSeason ? 'Light windbreaker or cardigan for evening breeze / mountain spots (Son Tra, Ba Na).' : 'Wide-brim hat, UV sunglasses, and SPF 50+ sunscreen.',
                'Modest shoulder/knee-covering attire when visiting pagodas (Linh Ung, Marble Mountains).',
                'Swimwear, quick-dry sandals, and a compact foldable umbrella.'
            ] : [
                'Quần áo cotton/linen thoáng mát + giày thể thao đế êm vì đi bộ khá nhiều.',
                isCoolSeason ? 'Áo khoác gió mỏng hoặc cardigan giữ ấm buổi tối / khi lên núi (Sơn Trà, Bà Nà, Đà Lạt).' : 'Mũ rộng vành, kính râm chống UV và kem chống nắng SPF 50+.',
                'Trang phục lịch sự qua gối, có tay khi vào chùa / đền (Chùa Linh Ứng, Ngũ Hành Sơn).',
                'Đồ bơi, dép đi biển chống trượt và 1 chiếc ô gấp gọn đề phòng mưa bất chợt.'
            ],
            localTips: isEn ? [
                'Ask prices before ordering fresh seafood by weight; verify per-kg vs per-dish pricing.',
                'Use Grab / Xanh SM apps for transparent fares instead of unmetered taxis.',
                'Carry some small-denomination VND cash (20k–100k) for street food & traditional markets (QR banking widely accepted too).',
                'Check weekend showtimes (e.g. Dragon Bridge fire/water show at 21:00 Fri–Sun) and arrive 15 min early.'
            ] : [
                'Hỏi giá rõ ràng theo kg hay theo đĩa trước khi gọi hải sản tươi sống; ưu tiên quán niêm yết giá.',
                'Đặt xe qua Grab / Xanh SM để minh bạch giá, tránh taxi dù ở cổng sân bay hoặc điểm du lịch.',
                'Mang theo một ít tiền mặt mệnh giá nhỏ (20k–100k) cho quán vỉa hè & gửi xe; phần lớn quán đã nhận chuyển khoản QR.',
                'Kiểm tra lịch biểu diễn cuối tuần (như Cầu Rồng phun lửa 21:00 T6–CN) và đến sớm 15 phút để có góc đẹp.'
            ],
            emergencyContacts: isEn ? [
                { label: 'Police', phone: '113', note: '24/7 emergency security' },
                { label: 'Fire & Rescue', phone: '114', note: 'Fire emergency' },
                { label: 'Ambulance', phone: '115', note: 'Medical emergency' },
                { label: 'Local Tourism Hotline', phone: '1022', note: 'Tourist support & feedback (press branch 8 in Da Nang)' }
            ] : [
                { label: 'Công an khẩn cấp', phone: '113', note: 'Hỗ trợ an ninh 24/7' },
                { label: 'Cứu hỏa & Cứu nạn', phone: '114', note: 'Báo cháy, cứu hộ' },
                { label: 'Cấp cứu y tế', phone: '115', note: 'Xe cứu thương khẩn cấp' },
                { label: 'Tổng đài hỗ trợ Du khách', phone: '1022', note: 'Phản ánh dịch vụ / hỗ trợ du lịch địa phương' }
            ]
        };
    }

    const matched = EMBASSY_DIRECTORY.find(item => item.keys.some(k => key.includes(k)));
    const embassy = matched ? {
        name: isEn ? matched.nameEn : matched.nameVi,
        address: matched.address,
        phone: matched.phone,
        hotline: matched.hotline
    } : {
        name: isEn ? `Embassy of Vietnam serving ${dest}` : `Đại sứ quán / Lãnh sự quán Việt Nam tại ${dest}`,
        address: isEn ? `Check official MOFA directory before departure for ${dest}` : `Tra cứu địa chỉ Đại sứ quán Việt Nam tại ${dest} trên mofa.gov.vn trước khi bay`,
        phone: '+84 981 84 84 84',
        hotline: '+84 981 84 84 84'
    };

    return {
        isInternational: true,
        weatherSummary: isEn
            ? `International trip to ${dest} (month ${month}): pack layered clothing and check 7-day forecast before packing.`
            : `Chuyến đi quốc tế tới ${dest} (tháng ${month}): chuẩn bị trang phục nhiều lớp linh hoạt và xem dự báo thời tiết trước ngày bay 3 ngày.`,
        clothingTips: isEn ? [
            'Layered outfits (breathable base + warm outer layer or windbreaker) for outdoor/indoor AC shifts.',
            'Broken-in walking shoes (expect 12,000–18,000 steps/day on public transit).',
            'Compact rain jacket/umbrella and modest attire for religious sites.',
            'Keep passport, travel insurance, and 1 spare outfit in carry-on luggage.'
        ] : [
            'Mặc đồ nhiều lớp (áo mỏng bên trong + áo khoác gió/giữ nhiệt) vì chênh lệch nhiệt độ ngoài trời và tàu điện/trung tâm thương mại.',
            'Giày đi bộ thật êm (đi du lịch nước ngoài thường đi bộ 12.000–18.000 bước/ngày).',
            'Áo mưa mỏng/ô gấp gọn và trang phục kín đáo khi vào đền chùa, di tích tôn giáo.',
            'Luôn để hộ chiếu, bảo hiểm du lịch, thuốc cá nhân và 1 bộ đồ dự phòng trong hành lý xách tay.'
        ],
        localTips: isEn ? [
            matched ? matched.plugEn : 'Pack a universal travel power adapter (Type A/C/G) and a 10,000mAh power bank in carry-on.',
            matched ? matched.currencyEn : 'Notify your bank before international card use and prepare an eSIM/roaming data pack before landing.',
            'Save offline copies of passport bio page, visa, hotel booking, and return flight ticket on your phone.',
            'Check local customs restrictions (prohibited fresh foods, meats, prescription medicine declarations).'
        ] : [
            matched ? matched.plugVi : 'Mang ổ cắm chuyển đổi đa năng (Universal Adapter) và sạc dự phòng (bắt buộc để hành lý xách tay).',
            matched ? matched.currencyVi : 'Mua trước eSIM / gói roaming 4G trước khi hạ cánh và bật thanh toán quốc tế cho thẻ Visa/Mastercard.',
            'Lưu ảnh chụp hộ chiếu, visa, booking khách sạn và vé khứ hồi ngoại tuyến trong điện thoại + bản in giấy dự phòng.',
            'Kiểm tra kỹ quy định hải quan nước sở tại (không mang thịt/trái cây tươi, mang đơn thuốc nếu có thuốc đặc trị).'
        ],
        embassy,
        emergencyContacts: [
            {
                label: isEn ? 'Vietnam Citizen Protection Hotline (24/7)' : 'Tổng đài Bảo hộ Công dân Việt Nam (24/7)',
                phone: '+84 981 84 84 84',
                note: isEn ? 'Ministry of Foreign Affairs — lost passport / emergencies abroad' : 'Bộ Ngoại giao — hỗ trợ mất hộ chiếu, sự cố khẩn cấp ở nước ngoài'
            },
            {
                label: isEn ? 'Local Police' : 'Cảnh sát địa phương',
                phone: matched ? matched.police : '112 / 911',
                note: isEn ? 'Emergency police assistance' : 'Gọi khẩn cấp khi gặp sự cố an ninh'
            },
            {
                label: isEn ? 'Local Ambulance / Fire' : 'Cấp cứu / Cứu hỏa địa phương',
                phone: matched ? matched.ambulance : '112 / 911',
                note: isEn ? 'Medical & rescue emergency' : 'Cấp cứu y tế & cứu hộ'
            }
        ]
    };
}

module.exports = { buildDestinationGuide, isDomesticVietnam };
