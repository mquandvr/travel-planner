'use strict';

function normalizeKey(str) {
    return String(str || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').trim();
}

const CNY_TO_VND = 3871.56;
const cnyToVnd = cny => Math.round((cny * CNY_TO_VND) / 1000) * 1000;

function isSuzhouKey(v) { const k = normalizeKey(v); return k === 'szv' || k.includes('suzhou') || k.includes('to chau'); }
function isHangzhouKey(v) { const k = normalizeKey(v); return k === 'hgh' || k.includes('hangzhou') || k.includes('hang chau'); }

// Extra Shanghai items from real benchmark (merged into Shanghai trips)
const SHANGHAI_EXTRA_FOOD = [
    {
        id: 'sh-fd-23', lat: 31.2368, lng: 121.4775, city: 'Shanghai',
        name: 'Lai Lai Xiao Long', localName: '莱莱小笼',
        addressEn: 'No. 506 Tianjin Road, Huangpu District, Shanghai, China',
        addressLocal: '上海市黄浦区天津路506号', area: 'East Nanjing Rd',
        priceCny: 65, openHours: '08:00 – 21:30',
        signatureItems: ['Crab & Pork Xiaolongbao (蟹粉小笼)', 'Mini Wonton Soup'],
        highlightVi: 'Tiểu long bao cua & heo vỏ mỏng Michelin Bib Gourmand sát phố đi bộ Nam Kinh Đông',
        highlightEn: 'Michelin Bib Gourmand crab & pork soup dumplings steps from East Nanjing Rd',
        crowdTipsVi: 'Đi sáng sớm trước 09:30 hoặc sau 14:00 để tránh xếp hàng dài.',
        crowdTipsEn: 'Arrive before 09:30 or after 14:00 to avoid peak queues.',
        transportHint: 'Metro Line 2/10 East Nanjing Rd', day: 6
    },
    {
        id: 'sh-fd-24', lat: 31.2305, lng: 121.4614, city: 'Shanghai',
        name: 'Wujiang Road Breakfast Street', localName: '吴江路美食街',
        addressEn: 'Wujiang Road, Jing\'an District, Shanghai, China',
        addressLocal: '上海市静安区吴江路', area: 'Jing\'an / West Nanjing Rd',
        priceCny: 35, openHours: '07:00 – 21:00',
        signatureItems: ['Shengjianbao (小杨生煎)', 'Jianbing', 'Soy Milk'],
        highlightVi: 'Phố ăn sáng sầm uất gần Chùa Tĩnh An, đi thẳng Metro Line 2 từ PVG cực tiện',
        highlightEn: 'Bustling breakfast street near Jing\'an Temple, direct via Metro Line 2 from PVG',
        crowdTipsVi: 'Kết hợp ăn sáng + cà phê sau khi lễ Chùa Tĩnh An sáng sớm.',
        crowdTipsEn: 'Ideal breakfast stop right after an early morning visit to Jing\'an Temple.',
        transportHint: 'Metro Line 2 West Nanjing Rd', day: 1
    },
    {
        id: 'sh-fd-25', lat: 31.2244, lng: 121.4468, city: 'Shanghai',
        name: 'Lark Café / Plusone Coffee', localName: 'Lark Café / Plusone (巨鹿路)',
        addressEn: 'Near 1686 West Nanjing Road, Jing\'an District, Shanghai, China',
        addressLocal: '上海市静安区南京西路1686号附近', area: 'Jing\'an Temple',
        priceCny: 38, openHours: '07:30 – 18:00',
        signatureItems: ['Vienna Coffee', 'Winter Latte', 'Artisan Pastry'],
        highlightVi: 'Quán cà phê specialty ấm áp cạnh Chùa Tĩnh An, lý tưởng nghỉ chân sáng mùa đông',
        highlightEn: 'Cozy specialty coffee spot beside Jing\'an Temple for a warm winter morning break',
        transportHint: 'Walk from Jing\'an Temple Metro', day: 1
    },
    {
        id: 'sh-fd-26', lat: 31.1426, lng: 121.6621, city: 'Shanghai',
        name: 'Wandering Moon & Disneytown Dining', localName: '漫月轩 / 迪士尼小镇',
        addressEn: 'Shanghai Disney Resort & Disneytown, Pudong New Area, Shanghai, China',
        addressLocal: '上海迪士尼度假区 / 迪士尼小镇', area: 'Disney Resort',
        priceCny: 90, openHours: '10:00 – 22:00',
        signatureItems: ['Disneytown Local Chains', 'Quick Noodle & Bento'],
        highlightVi: 'Ăn tối tại Disneytown ngay ngoài cổng công viên ngon & dễ chịu hơn trong công viên',
        highlightEn: 'Better value & wider choices at Disneytown right outside the park gate',
        crowdTipsVi: 'Hỏi nhân viên điều kiện re-entry trước khi ra ăn tối; mang bình nước rỗng & snack.',
        crowdTipsEn: 'Confirm re-entry policy before exiting for dinner; bring an empty bottle & snacks.',
        transportHint: 'Walk 2 min outside Disneyland Gate', day: 5
    }
];

const SHANGHAI_EXTRA_PLAY = [
    {
        id: 'sh-py-21', lat: 31.2419, lng: 121.4454, city: 'Shanghai',
        name: 'Jade Buddha Temple', localName: '玉佛禅寺',
        addressEn: '170 Anyuan Road, Putuo District, Shanghai, China',
        addressLocal: '上海市普陀区安远路170号', area: 'Putuo / Jing\'an',
        priceCny: 0, openHours: '08:00 – 16:30', lastEntry: '16:00',
        signatureItems: ['White Jade Buddha Statues', 'New Year Temple Blessing'],
        highlightVi: 'Ngôi chùa nổi tiếng với hai tượng Phật ngọc trắng Miến Điện, không khí lễ đầu năm đậm nét',
        highlightEn: 'Renowned temple housing two white jade Buddha statues with vibrant New Year atmosphere',
        bookingRuleVi: 'Mang theo hộ chiếu gốc; vé vào cổng thường miễn phí.',
        bookingRuleEn: 'Bring original passport; general admission is free.',
        transportHint: 'Metro Line 13 Jiangning Rd / DiDi', day: 6
    }
];

const SHANGHAI_ENRICH_MAP = {
    'sh-fd-1': { localName: '小杨生煎(黄河路店)', addressLocal: '上海市黄浦区黄河路97号', priceCny: 35 },
    'sh-fd-3': { localName: '佳家汤包(黄河路店)', addressLocal: '上海市黄浦区黄河路90号', priceCny: 42, crowdTipsVi: 'Chỉ nhận Alipay/WeChat Pay/tiền mặt; đi lệch giờ cao điểm.', crowdTipsEn: 'Alipay/WeChat Pay/cash only; visit outside peak lunch rush.' },
    'sh-fd-11': { localName: '老正兴菜馆(福州路店)', addressLocal: '上海市黄浦区福州路556号', priceCny: 130, crowdTipsVi: 'Nhà hàng Benbang đạt sao Michelin; nên đặt bàn trước dịp lễ.', crowdTipsEn: 'Michelin-starred Benbang classic; reserve ahead on holidays.' },
    'sh-fd-16': { localName: '大壶春(四川中路店)', addressLocal: '上海市黄浦区四川中路136号', priceCny: 35 },
    'sh-py-3': { localName: '豫园', addressLocal: '上海市黄浦区福佑路168号', lastEntry: '16:00', crowdTipsVi: 'Khung 14:30–16:00 vắng đoàn tour hơn buổi sáng; khu BFC & Gucheng ngắm đèn miễn phí.', crowdTipsEn: '14:30–16:00 has fewer tour groups; BFC & Gucheng lantern zones are free.' },
    'sh-py-10': { localName: '上海迪士尼度假区', addressLocal: '上海市浦东新区川沙新镇黄赵路310号', bookingRuleVi: 'Đặt Early Bird trước 10–15 ngày bằng đúng số hộ chiếu gốc.', bookingRuleEn: 'Book Early Bird 10–15 days ahead with exact passport number.', crowdTipsVi: 'Dùng Single Rider miễn phí (TRON, Mine Train); xem pháo hoa suất 2 lúc 21:15 vắng hơn hẳn.', crowdTipsEn: 'Use free Single Rider (TRON, Mine Train); 2nd fireworks show at 21:15 is far less crowded.' },
    'sh-py-12': { localName: '静安寺', addressLocal: '上海市静安区南京西路1686号', lastEntry: '16:30', crowdTipsVi: 'Đi sáng sớm 08:00 rất thanh tịnh, nắng chiếu mái vàng cực đẹp.', crowdTipsEn: 'Visit around 08:00 for peaceful atmosphere and golden rooftop light.' }
};

const SUZHOU_FOOD = [
    {
        id: 'sz-fd-1', lat: 31.3238, lng: 120.6256, city: 'Suzhou',
        name: 'Yu Xing Ji Noodle House (Xibei St)', localName: '裕兴记·三虾面(西北街总店)',
        addressEn: 'No. 11 Xibei Street, Gusu District, Suzhou, China',
        addressLocal: '江苏省苏州市姑苏区西北街11号', area: 'Gusu / Museum',
        priceCny: 45, openHours: '07:00 – 20:00',
        signatureItems: ['Three-Shrimp Noodles (三虾面)', 'Braised Pork & Smoked Fish Topping'],
        highlightVi: 'Quán mì Tô Châu nổi tiếng ngay sát Bảo tàng Tô Châu & Chuyết Chính Viên',
        highlightEn: 'Iconic Suzhou noodle house right beside Suzhou Museum & Humble Administrator\'s Garden',
        crowdTipsVi: 'Nên đi trước giờ trưa để tránh chờ bàn và còn đủ topping ngon.',
        crowdTipsEn: 'Go before noon for shorter waits and full topping availability.',
        transportHint: 'Walk 4 min from Humble Administrator\'s Garden', day: 2
    },
    {
        id: 'sz-fd-2', lat: 31.2981, lng: 120.6295, city: 'Suzhou',
        name: 'Tongdexing Noodle House (Shiquan St)', localName: '同得兴面馆(十全街店)',
        addressEn: 'No. 624 Shiquan Street, Gusu District, Suzhou, China',
        addressLocal: '江苏省苏州市姑苏区十全街624号', area: 'Gusu / Shiquan St',
        priceCny: 48, openHours: '07:00 – 13:00', lastEntry: '12:45',
        signatureItems: ['Red/White Broth Suzhou Noodles', 'Fengzhen Braised Pork'],
        highlightVi: 'Thương hiệu mì sáng trứ danh Tô Châu với nước dùng thanh ngọt & thịt kho mềm',
        highlightEn: 'Celebrated Suzhou morning noodle house famous for white/red broth & tender braised pork',
        crowdTipsVi: 'Ngồi tầng 1 nhanh & rẻ; đến sau 12:30 dễ hết nước dùng ngon.',
        crowdTipsEn: '1st floor is faster & cheaper; arrive before 12:30 before signature broth sells out.',
        transportHint: 'Walk / DiDi 8 min from Pingjiang Rd', day: 2
    },
    {
        id: 'sz-fd-3', lat: 31.3125, lng: 120.6224, city: 'Suzhou',
        name: 'Songhelou Restaurant (Guanqian St)', localName: '松鹤楼菜馆(太监弄店)',
        addressEn: 'No. 72 Taijian Lane, Guanqian Street, Gusu District, Suzhou, China',
        addressLocal: '江苏省苏州市平江区太监弄72号', area: 'Guanqian St',
        priceCny: 130, openHours: '10:30 – 14:00 · 17:00 – 21:00',
        signatureItems: ['Squirrel-Shaped Mandarin Fish (松鼠桂鱼)', 'Stir-Fried River Shrimp'],
        highlightVi: 'Nhà hàng Tô Châu hơn 200 năm tuổi nổi tiếng nhất về món cá quế hình sóc',
        highlightEn: '200+ year-old Suzhou institution famous for Squirrel-Shaped Mandarin Fish',
        crowdTipsVi: 'Lấy số bàn sớm trước 18:00 dịp lễ Tết; ngay cạnh Deyuelou để linh hoạt đổi quán.',
        crowdTipsEn: 'Grab a queue number before 18:00 on holidays; Deyuelou is right next door as backup.',
        transportHint: 'Walk / DiDi 10 min from Pingjiang Rd', day: 1
    },
    {
        id: 'sz-fd-4', lat: 31.3122, lng: 120.6220, city: 'Suzhou',
        name: 'Deyuelou Restaurant', localName: '得月楼(观前街太监弄店)',
        addressEn: 'No. 43 Taijian Lane, Guanqian Street, Gusu District, Suzhou, China',
        addressLocal: '江苏省苏州市姑苏区太监弄43号', area: 'Guanqian St',
        priceCny: 135, openHours: '10:30 – 15:00 · 17:00 – 21:00',
        signatureItems: ['Squirrel-Shaped Mandarin Fish', 'Deyue Spring Chicken'],
        highlightVi: 'Nhà hàng ẩm thực Giang Nam lâu đời ngay cạnh Songhelou trên phố Quan Tiền',
        highlightEn: 'Historic Jiangnan banquet restaurant right beside Songhelou on Guanqian St',
        transportHint: 'Walk / DiDi 10 min from Pingjiang Rd', day: 1
    }
];

const SUZHOU_PLAY = [
    {
        id: 'sz-py-1', lat: 31.3242, lng: 120.6295, city: 'Suzhou',
        name: 'Humble Administrator\'s Garden', localName: '拙政园',
        addressEn: '178 Dongbei Street, Gusu District, Suzhou, China',
        addressLocal: '江苏省苏州市姑苏区东北街178号', area: 'Gusu / Pingjiang',
        priceCny: 70, openHours: '07:30 – 17:00', lastEntry: '16:30',
        signatureItems: ['UNESCO Classical Jiangnan Garden', 'Lotus Pavilions & Bridges'],
        highlightVi: 'Kiệt tác lâm viên cổ điển lớn nhất Tô Châu, di sản UNESCO tiêu biểu vùng Giang Nam',
        highlightEn: 'Suzhou\'s largest UNESCO classical garden showcasing timeless Jiangnan water pavilions',
        bookingRuleVi: 'BẮT BUỘC đặt vé thực danh bằng hộ chiếu trước 1–7 ngày qua WeChat / Trip.com.',
        bookingRuleEn: 'Passport-bound advance booking required 1–7 days prior via WeChat / Trip.com.',
        crowdTipsVi: 'Đi slot chiều 14:20–16:30 vắng đoàn tour hơn nhiều so với buổi sáng.',
        crowdTipsEn: 'Afternoon slot (14:20–16:30) is much quieter than morning tour-bus rush.',
        transportHint: 'Walk / DiDi 10 min from Suzhou Station', day: 1
    },
    {
        id: 'sz-py-2', lat: 31.3156, lng: 120.6345, city: 'Suzhou',
        name: 'Pingjiang Historic Road', localName: '平江路历史街区',
        addressEn: 'Pingjiang Road, Gusu District, Suzhou, China',
        addressLocal: '江苏省苏州市姑苏区平江路', area: 'Pingjiang',
        priceCny: 0, openHours: '00:00 – 24:00',
        signatureItems: ['Canal Lantern Walk', 'Suzhou Pingtan Ballad', 'Xuanqiao & Daru Lanes'],
        highlightVi: 'Phố cổ ven kênh hơn 800 năm tuổi tuyệt đẹp lúc lên đèn, rẽ ngõ nhỏ nghe bình đàn',
        highlightEn: '800-year-old canal quarter glowing with lanterns at dusk and traditional Pingtan tea houses',
        crowdTipsVi: 'Rẽ vào ngõ Xuanqiao / Daru Lane để tránh trục chính đông người.',
        crowdTipsEn: 'Turn into Xuanqiao or Daru side alleys to escape main-street crowds.',
        transportHint: 'Walk 10 min from Humble Administrator\'s Garden', day: 1
    },
    {
        id: 'sz-py-3', lat: 31.3221, lng: 120.6290, city: 'Suzhou',
        name: 'Lion Grove Garden', localName: '狮子林',
        addressEn: '23 Yuanlin Road, Gusu District, Suzhou, China',
        addressLocal: '江苏省苏州市姑苏区园林路23号', area: 'Gusu',
        priceCny: 30, openHours: '07:30 – 17:00', lastEntry: '16:30',
        signatureItems: ['Taihu Stone Rockery Labyrinth', 'Classical Pavilions'],
        highlightVi: 'Vườn cổ nổi tiếng với mê cung giả sơn đá Thái Hồ độc đáo ngay gần Chuyết Chính Viên',
        highlightEn: 'Classical garden famous for its intricate Taihu limestone rockery labyrinth',
        bookingRuleVi: 'Mang hộ chiếu gốc; nên đặt trước 1–3 ngày dịp lễ Tết.',
        bookingRuleEn: 'Carry original passport; reserve 1–3 days ahead during holidays.',
        transportHint: 'Walk 5–10 min from Yu Xing Ji / Pingjiang', day: 2
    }
];

const HANGZHOU_FOOD = [
    {
        id: 'hz-fd-1', lat: 30.2512, lng: 120.1715, city: 'Hangzhou',
        name: 'Kuiyuan Guan (Flagship)', localName: '奎元馆(解放路总店)',
        addressEn: 'No. 154 Jiefang Road, Shangcheng District, Hangzhou, China',
        addressLocal: '浙江省杭州市上城区解放路154号', area: 'Shangcheng / West Lake',
        priceCny: 45, openHours: '09:30 – 22:00',
        signatureItems: ['Pian Er Chuan Noodles (片儿川)', 'Shrimp & Eel Noodles'],
        highlightVi: 'Thương hiệu mì Phiến Nhi Xuyên Hàng Châu lâu đời từ 1867, Michelin Guide ghi nhận',
        highlightEn: 'Historic Hangzhou noodle institution since 1867 featured in the Michelin Guide',
        transportHint: 'Metro Line 1 Ding\'an Rd / Walk', day: 3
    },
    {
        id: 'hz-fd-2', lat: 30.2621, lng: 120.1518, city: 'Hangzhou',
        name: 'Grandma\'s Home / Wai Po Jia (West Lake)', localName: '外婆家(断桥·西湖总店)',
        addressEn: 'No. 10 Beishan Street, Xihu District, Hangzhou, China',
        addressLocal: '杭州市西湖区北山街10号', area: 'West Lake / Duanqiao',
        priceCny: 90, openHours: '10:00 – 21:30',
        signatureItems: ['Dongpo Braised Pork (东坡肉)', 'Tea-Smoked Chicken', 'Longjing Shrimp (龙井虾仁)'],
        highlightVi: 'Chuỗi ẩm thực Hàng Châu ngon-bổ-rẻ nổi tiếng nhất sát bờ Tây Hồ',
        highlightEn: 'Beloved value-packed Hangzhou cuisine flagship right beside West Lake',
        crowdTipsVi: 'Lấy số bàn sớm qua WeChat hoặc tới trước 17:30 để tránh chờ 45–60 phút.',
        crowdTipsEn: 'Queue early via WeChat or arrive before 17:30 to avoid 45–60 min waits.',
        transportHint: 'Walk along West Lake East Shore', day: 3
    },
    {
        id: 'hz-fd-3', lat: 30.2708, lng: 120.1636, city: 'Hangzhou',
        name: 'Grandma\'s Home / Wai Po Jia (Grand City Plaza)', localName: '外婆家(国大城市广场店)',
        addressEn: 'Shop 8F05, 8F, 609 Yan\'an Road, Gongshu District, Hangzhou, China',
        addressLocal: '杭州市拱墅区延安路609号8层8F05铺', area: 'Gongshu / Wulin Sq',
        priceCny: 90, openHours: '10:30 – 21:00',
        signatureItems: ['Dongpo Pork', 'Sweet & Sour Ribs', 'West Lake Vinegar Fish (西湖醋鱼)'],
        highlightVi: 'Chi nhánh trong TTTM ấm áp, sạch sẽ gần ga Metro trung tâm Vũ Lâm Quảng Trường',
        highlightEn: 'Warm, clean shopping-mall branch right next to central Wulin Square Metro',
        transportHint: 'Metro Line 1/3 Wulin Square', day: 3
    },
    {
        id: 'hz-fd-4', lat: 30.2564, lng: 120.1618, city: 'Hangzhou',
        name: 'Zhiwei Guan (Main Store)', localName: '知味观(总店)',
        addressEn: 'No. 83 Renhe Road, Shangcheng District, Hangzhou, China',
        addressLocal: '浙江省杭州市上城区仁和路83号', area: 'Hubin / Longxiangqiao',
        priceCny: 60, openHours: '09:00 – 22:00',
        signatureItems: ['1F: Cat-Ear Noodles & Soup Dumplings', '2F–3F: Dongpo Pork & Longjing Shrimp'],
        highlightVi: 'Biểu tượng ẩm thực Hàng Châu ngay ga Longxiangqiao; tầng 1 ăn nhanh cực rẻ, tầng 2–3 gọi món',
        highlightEn: 'Hangzhou culinary landmark near Longxiangqiao; quick snacks on 1F, full banquet on 2F–3F',
        crowdTipsVi: 'Tầng 1 quầy ăn nhanh ~116k–194k đ/người; tầng trên ~387k–581k đ/người.',
        crowdTipsEn: '1F snack hall is ~116k–194k VND/pax; upstairs sit-down dining ~387k–581k VND/pax.',
        transportHint: 'Metro Line 1 Longxiangqiao (Walk 3 min)', day: 4
    }
];

const HANGZHOU_PLAY = [
    {
        id: 'hz-py-1', lat: 30.2314, lng: 120.1489, city: 'Hangzhou',
        name: 'Leifeng Pagoda', localName: '雷峰塔',
        addressEn: '15 Nanshan Road, Xihu District, Hangzhou, China',
        addressLocal: '浙江省杭州市西湖区南山路15号', area: 'South West Lake',
        priceCny: 40, openHours: '08:00 – 17:30', lastEntry: '17:00',
        signatureItems: ['Legend of the White Snake', 'West Lake Sunset Panorama'],
        highlightVi: 'Tháp Lôi Phong gắn liền truyền thuyết Bạch Xà, có thang máy lên đỉnh ngắm trọn hoàng hôn Tây Hồ',
        highlightEn: 'Iconic White Snake legend pagoda with elevator access to panoramic West Lake sunset views',
        crowdTipsVi: 'Đến khoảng 15:40–17:15 để kịp ngắm hoàng hôn trước giờ nhận khách cuối 17:00.',
        crowdTipsEn: 'Arrive around 15:40–17:15 for sunset well before 17:00 last entry.',
        transportHint: 'Metro / DiDi 15 min from Longxiangqiao', day: 2
    },
    {
        id: 'hz-py-2', lat: 30.2414, lng: 120.1695, city: 'Hangzhou',
        name: 'Hefang Ancient Street', localName: '河坊街',
        addressEn: 'Hefang Street, Shangcheng District, Hangzhou, China',
        addressLocal: '浙江省杭州市上城区河坊街', area: 'Shangcheng',
        priceCny: 0, openHours: '09:00 – 22:30',
        signatureItems: ['Dingsheng Rice Cake', 'Longjing Tea Tasting', 'Southern Song Night Architecture'],
        highlightVi: 'Phố cổ văn hóa Nam Tống nhộn nhịp về đêm với bánh nếp nóng, trà Long Tỉnh & tiệm thuốc cổ',
        highlightEn: 'Lively Southern Song historic street for warm rice cakes, Longjing tea & evening strolls',
        crowdTipsVi: 'Hạn chế mua đồ lưu niệm giá cao; ưu tiên thưởng thức bánh nếp, trà & món nóng địa phương.',
        crowdTipsEn: 'Skip souvenir markups; focus on fresh rice cakes, tea & warm local snacks.',
        transportHint: 'Metro Line 7 Wushan Sq / Walk 10 min', day: 2
    },
    {
        id: 'hz-py-3', lat: 30.2409, lng: 120.1014, city: 'Hangzhou',
        name: 'Lingyin Temple & Feilai Feng', localName: '灵隐寺 / 飞来峰',
        addressEn: '1 Fayun Lane, Lingyin Road, Xihu District, Hangzhou, China',
        addressLocal: '浙江省杭州市西湖区灵隐路法云弄1号', area: 'Lingyin / West Lake',
        priceCny: 0, openHours: '07:00 – 17:30', lastEntry: '17:00',
        signatureItems: ['Feilai Feng Grotto Carvings', 'Lingyin & Yongfu Temples'],
        highlightVi: 'Cổ tự linh thiêng nổi tiếng nhất Hàng Châu cùng quần thể tượng đá Phi Lai Phong',
        highlightEn: 'Hangzhou\'s most famous ancient Buddhist temple complex and Feilai Feng rock carvings',
        bookingRuleVi: 'BẮT BUỘC đặt slot MIỄN PHÍ trước 7 ngày lúc 08:00 qua Mini-program Alipay/WeChat (không nhận khách vãng lai). Vào Gate 6/7.',
        bookingRuleEn: 'FREE slot MUST be booked 7 days ahead at 08:00 via Alipay/WeChat mini-program (no walk-ins). Enter Gate 6/7.',
        crowdTipsVi: 'Đặt slot chiều 12:00–17:00 (thường cho vào từ 11:00) để tránh tắc đường sáng sớm.',
        crowdTipsEn: 'Book afternoon slot 12:00–17:00 (entry allowed from 11:00) to dodge early-morning traffic.',
        transportHint: 'Direct Bus 7 / 278M / 505 to Lingyin', day: 3
    },
    {
        id: 'hz-py-4', lat: 30.2421, lng: 120.1419, city: 'Hangzhou',
        name: 'West Lake Boat → Three Pools Mirroring the Moon', localName: '西湖游船 · 三潭印月',
        addressEn: 'Hubin Pier / Xiaoyingzhou Island, West Lake, Hangzhou, China',
        addressLocal: '浙江省杭州市西湖区湖滨码头 / 三潭印月', area: 'West Lake',
        priceCny: 70, openHours: '08:00 – 16:30', lastEntry: '16:00',
        signatureItems: ['1-Yuan Banknote Scenic View', 'West Lake Wooden Boat Cruise'],
        highlightVi: 'Đi thuyền ra đảo Tiểu Doanh Châu ngắm 3 tháp đá Tam Đàn Ấn Nguyệt in trên tờ 1 Nhân dân tệ',
        highlightEn: 'Cruise to Xiaoyingzhou Island to see the Three Pools pagodas featured on the 1-RMB banknote',
        crowdTipsVi: 'Chuyến cuối lên đảo ~16:00–16:30; chọn thuyền về bến bờ Đông (Hồ Bân) để đi ăn tối tiện đường.',
        crowdTipsEn: 'Last island boat ~16:00–16:30; return to East Shore (Hubin Pier) for convenient dinner.',
        transportHint: 'Bus from Lingyin to West Lake Pier', day: 3
    },
    {
        id: 'hz-py-5', lat: 30.2528, lng: 120.1355, city: 'Hangzhou',
        name: 'Su Causeway & Gushan Island', localName: '苏堤 / 孤山',
        addressEn: 'Su Causeway, Xihu District, Hangzhou, China',
        addressLocal: '浙江省杭州市西湖区苏堤', area: 'West Lake',
        priceCny: 0, openHours: '00:00 – 24:00',
        signatureItems: ['Quiet Lakeside Winter Stroll', 'Six Stone Bridges'],
        highlightVi: 'Dạo bờ vắng Tây Hồ qua 6 cầu đá cổ đường Tô Đê và đảo Cô Sơn yên tĩnh',
        highlightEn: 'Peaceful lakeside walk across Su Causeway\'s six stone bridges and Gushan Island',
        crowdTipsVi: 'Né cầu Đoạn Kiều (Broken Bridge) vì cực kỳ đông dịp lễ Tết.',
        crowdTipsEn: 'Avoid Broken Bridge (Duanqiao) which gets heavily congested on holidays.',
        transportHint: 'Metro / Walk from West Lake', day: 4
    }
];

function mapCuratedPlace(item, category, isEn, days) {
    const priceVnd = item.priceCny > 0 ? cnyToVnd(item.priceCny) : 0;
    const priceNote = item.priceCny > 0
        ? `~${item.priceCny} CNY (~${priceVnd.toLocaleString('vi-VN')} đ)`
        : (isEn ? 'Free' : 'Miễn phí');
    return {
        id: item.id,
        name: item.name,
        localName: item.localName,
        city: item.city,
        category,
        address: isEn ? item.addressEn : `${item.addressEn}`,
        addressEn: item.addressEn,
        addressVi: item.addressEn,
        addressLocal: item.addressLocal,
        area: item.area,
        lat: item.lat,
        lng: item.lng,
        priceVnd,
        ...(item.priceCny > 0 ? { priceCny: item.priceCny } : {}),
        priceNote,
        openHours: item.openHours,
        ...(item.lastEntry ? { lastEntry: item.lastEntry } : {}),
        ...(item.bookingRuleVi ? { bookingRule: isEn ? item.bookingRuleEn : item.bookingRuleVi } : {}),
        ...(item.crowdTipsVi ? { crowdTips: isEn ? item.crowdTipsEn : item.crowdTipsVi } : {}),
        signatureItems: item.signatureItems,
        imageUrl: '',
        highlight: isEn ? item.highlightEn : item.highlightVi,
        transportHint: item.transportHint,
        durationMin: category === 'food' ? 60 : 105,
        recommendedPeriod: category === 'food' ? 'lunch' : 'afternoon',
        selected: true,
        day: Math.min(Math.max(1, days), item.day || 1),
        bilingual: {
            name: { vi: item.name, en: item.name },
            area: { vi: item.area, en: item.area },
            address: { vi: item.addressEn, en: item.addressEn }
        }
    };
}

function buildSuzhouHotels(nights, rooms, isEn) {
    const stayN = Math.min(nights, 1);
    return [
        {
            id: 'ht-sz-1', name: 'Suzhou Pingjiang Lodge / Gusu Boutique Hotel', localName: '苏州平江府酒店', city: 'Suzhou',
            stayNights: stayN, stars: '4★', propertyType: 'hotel', area: 'Pingjiang Rd / Suzhou Station',
            address: 'No. 60 Baita East Road, Gusu District, Suzhou, China',
            addressEn: 'No. 60 Baita East Road, Gusu District, Suzhou, China',
            addressLocal: '江苏省苏州市姑苏区白塔东路60号',
            distanceNote: isEn ? 'Walkable to Pingjiang Rd & Humble Administrator\'s Garden' : 'Đi bộ ra Phố cổ Bình Giang & Chuyết Chính Viên',
            rating: '9.4 / 10', ratingLabel: isEn ? 'Superb' : 'Xuất sắc',
            estimatedNightlyVnd: 1850000, nightlyPriceVnd: 1850000, totalEstimatedVnd: 1850000 * stayN * rooms,
            lat: 31.3204, lng: 120.6318, freeCancellation: true, breakfastIncluded: true, hasBidet: true, selected: true,
            badge: isEn ? 'Suzhou Pick' : 'Khuyên chọn Tô Châu',
            reason: isEn ? 'Classic Jiangnan courtyard near gardens and 15 min from Suzhou HSR Station.' : 'Sát Chuyết Chính Viên & Bình Giang, cách ga tàu cao tốc Tô Châu 15 phút.',
            highlights: isEn ? ['Near Suzhou HSR', 'Walk to Pingjiang Rd'] : ['Gần ga tàu Tô Châu', 'Đi bộ ra Bình Giang'],
            bookingUrl: 'https://www.trip.com/hotels/list?keyword=Suzhou%20Pingjiang'
        }
    ];
}

function buildHangzhouHotels(nights, rooms, isEn) {
    const stayN = Math.min(nights, 2);
    return [
        {
            id: 'ht-hz-1', name: 'JI Hotel Hangzhou West Lake Longxiangqiao', localName: '全季酒店(杭州西湖龙翔桥店)', city: 'Hangzhou',
            stayNights: stayN, stars: '4★', propertyType: 'hotel', area: 'Longxiangqiao / West Lake',
            address: 'No. 199 Yan\'an Road, Shangcheng District, Hangzhou, China',
            addressEn: 'No. 199 Yan\'an Road, Shangcheng District, Hangzhou, China',
            addressLocal: '浙江省杭州市上城区延安路199号',
            distanceNote: isEn ? 'Metro Line 1 direct from Hangzhou East · Steps to West Lake' : 'Metro Line 1 thẳng từ ga Hàng Châu Đông · Sát Tây Hồ',
            rating: '9.5 / 10', ratingLabel: isEn ? 'Superb' : 'Xuất sắc',
            estimatedNightlyVnd: 2150000, nightlyPriceVnd: 2150000, totalEstimatedVnd: 2150000 * stayN * rooms,
            lat: 30.2569, lng: 120.1631, freeCancellation: true, breakfastIncluded: true, hasBidet: true, selected: true,
            badge: isEn ? 'Hangzhou Pick' : 'Khuyên chọn Hàng Châu',
            reason: isEn ? 'Steps from Longxiangqiao Metro & West Lake Hubin Pier for effortless sunset walks.' : 'Ngay ga Longxiangqiao sát Tây Hồ, đi bộ ra bến thuyền & Zhiwei Guan chỉ 3 phút.',
            highlights: isEn ? ['Metro L1 to Hangzhou East', 'Steps to West Lake'] : ['Metro L1 ra ga Hàng Châu Đông', 'Đi bộ ra Tây Hồ'],
            bookingUrl: 'https://www.trip.com/hotels/list?keyword=Hangzhou%20Longxiangqiao'
        }
    ];
}

function buildYangtzeSideCityPlaces(input, isEn, days) {
    const wanted = [input.destination, ...(Array.isArray(input.sideCities) ? input.sideCities : [])].filter(Boolean);
    const out = [];
    if (wanted.some(isSuzhouKey)) {
        out.push(...SUZHOU_FOOD.map(it => mapCuratedPlace(it, 'food', isEn, days)));
        out.push(...SUZHOU_PLAY.map(it => mapCuratedPlace(it, 'play', isEn, days)));
    }
    if (wanted.some(isHangzhouKey)) {
        out.push(...HANGZHOU_FOOD.map(it => mapCuratedPlace(it, 'food', isEn, days)));
        out.push(...HANGZHOU_PLAY.map(it => mapCuratedPlace(it, 'play', isEn, days)));
    }
    return out;
}

function buildYangtzeSideCityHotels(input, nights, rooms, isEn) {
    const wanted = [input.destination, ...(Array.isArray(input.sideCities) ? input.sideCities : [])].filter(Boolean);
    const out = [];
    if (wanted.some(isSuzhouKey)) out.push(...buildSuzhouHotels(nights, rooms, isEn));
    if (wanted.some(isHangzhouKey)) out.push(...buildHangzhouHotels(nights, rooms, isEn));
    return out;
}

function buildYangtzeInterCityLegs(input, totalGuests, isEn) {
    const sideList = Array.isArray(input.sideCities) ? input.sideCities : [];
    if (sideList.length === 0) return [];
    const safeGuests = Math.max(1, Number(totalGuests || 2));
    const legs = [];
    const hasSz = sideList.some(isSuzhouKey);
    const hasHz = sideList.some(isHangzhouKey);
    if (hasSz) {
        legs.push({
            id: 'ic-sh-sz', day: 1,
            fromCity: isEn ? 'Shanghai' : 'Thượng Hải', toCity: isEn ? 'Suzhou' : 'Tô Châu',
            mode: 'hsr', durationMin: 26,
            departureHub: isEn ? 'Shanghai Hongqiao Station' : 'Ga Thượng Hải Hồng Kiều (上海虹桥站)',
            arrivalHub: isEn ? 'Suzhou Station' : 'Ga Tô Châu (苏州站)',
            securityBufferMin: 60, estimatedPriceVnd: 190000 * safeGuests,
            status: 'estimated', luggageLimitKg: 20, luggageSumCm: 130
        });
    }
    if (hasHz) {
        legs.push({
            id: 'ic-to-hz', day: hasSz ? 2 : 1,
            fromCity: hasSz ? (isEn ? 'Suzhou' : 'Tô Châu') : (isEn ? 'Shanghai' : 'Thượng Hải'),
            toCity: isEn ? 'Hangzhou' : 'Hàng Châu',
            mode: 'hsr', durationMin: hasSz ? 105 : 63,
            departureHub: hasSz ? (isEn ? 'Suzhou Station' : 'Ga Tô Châu (苏州站)') : (isEn ? 'Shanghai Hongqiao Station' : 'Ga Thượng Hải Hồng Kiều'),
            arrivalHub: isEn ? 'Hangzhou East Station' : 'Ga Hàng Châu Đông (杭州东站)',
            securityBufferMin: 60, estimatedPriceVnd: 455000 * safeGuests,
            status: 'estimated', luggageLimitKg: 20, luggageSumCm: 130
        });
    }
    if (hasSz || hasHz) {
        legs.push({
            id: 'ic-return-sh', day: Math.min(Math.max(2, Number(input.days || 4)), hasSz && hasHz ? 4 : 3),
            fromCity: hasHz ? (isEn ? 'Hangzhou' : 'Hàng Châu') : (isEn ? 'Suzhou' : 'Tô Châu'),
            toCity: isEn ? 'Shanghai' : 'Thượng Hải',
            mode: 'hsr', durationMin: hasHz ? 63 : 26,
            departureHub: hasHz ? (isEn ? 'Hangzhou East Station' : 'Ga Hàng Châu Đông (杭州东站)') : (isEn ? 'Suzhou Station' : 'Ga Tô Châu (苏州站)'),
            arrivalHub: isEn ? 'Shanghai Hongqiao Station' : 'Ga Thượng Hải Hồng Kiều (上海虹桥站)',
            securityBufferMin: 60, estimatedPriceVnd: (hasHz ? 500000 : 190000) * safeGuests,
            status: 'estimated', luggageLimitKg: 20, luggageSumCm: 130
        });
    }
    return legs;
}

module.exports = {
    isSuzhouKey,
    isHangzhouKey,
    SHANGHAI_EXTRA_FOOD,
    SHANGHAI_EXTRA_PLAY,
    SHANGHAI_ENRICH_MAP,
    mapCuratedPlace,
    buildYangtzeSideCityPlaces,
    buildYangtzeSideCityHotels,
    buildYangtzeInterCityLegs
};
