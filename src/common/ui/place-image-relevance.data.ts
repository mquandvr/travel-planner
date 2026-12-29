export interface DishMatchProfile {
    id: string;
    pattern: RegExp;
    searchQuery: string;
    requiredTokens: readonly string[];
    forbiddenTokens: readonly string[];
}

const NOODLE_SOUP_FORBIDDEN = [
    'pho', 'phobo', 'bun bo', 'bun cha', 'bun dau', 'bun rieu',
    'mi quang', 'hu tieu', 'banh mi', 'banh xeo', 'noodle soup', 'ramen', 'udon', 'sushi', 'pizza', 'burger'
] as const;

const DUMPLING_FORBIDDEN = [
    'xiaolongbao', 'steamed bun', 'mantou', 'dumpling', 'dim sum', 'banh mi', 'sushi', 'pizza', 'burger'
] as const;

export const DISH_MATCH_PROFILES: readonly DishMatchProfile[] = [
    {
        id: 'xiaolongbao',
        pattern: /xiaolongbao|ti[eể]u\s*long\s*bao|steamed\s*bun|mantou|nanxiang|tang\s*bao|soup\s*bun|baozi/i,
        searchQuery: 'Xiaolongbao steamed buns Shanghai',
        requiredTokens: ['xiaolongbao', 'steamed bun', 'steamed buns', 'mantou', 'nanxiang', 'dumpling', 'dumplings', 'baozi', 'tangbao', 'soup bun', 'dim sum'],
        forbiddenTokens: NOODLE_SOUP_FORBIDDEN
    },
    {
        id: 'shengjian',
        pattern: /sheng\s*jian|shengjian|b[aá]nh\s*bao\s*chi[eê]n/i,
        searchQuery: 'Shengjian mantou pan-fried bun',
        requiredTokens: ['shengjian', 'shengjianbao', 'mantou', 'pan fried', 'dumpling', 'baozi', 'bun'],
        forbiddenTokens: NOODLE_SOUP_FORBIDDEN
    },
    {
        id: 'dimsum',
        pattern: /dim\s*sum|h[aá]\s*c[aả]o|x[ií]u\s*m[aạ]i|dumpling|tangyuan|b[aá]nh\s*tr[oô]i/i,
        searchQuery: 'Dim sum dumplings',
        requiredTokens: ['dim sum', 'dumpling', 'dumplings', 'hargow', 'siumai', 'tangyuan', 'baozi', 'xiaolongbao'],
        forbiddenTokens: NOODLE_SOUP_FORBIDDEN
    },
    {
        id: 'pho',
        pattern: /(?:^|[\s,./-])ph[ở](?:$|[\s,./-])|(?:^|[\s,./-])pho(?:\s+(?:bo|ga|gia|ha\s*noi|vietnam|noodle|co|ba|thin|ly|le))|(?:^|[\s,./-])(?:quan|tiem)\s+pho(?:$|[\s,./-])/i,
        searchQuery: 'Pho Vietnamese noodle soup',
        requiredTokens: ['pho', 'phobo', 'phoga'],
        forbiddenTokens: DUMPLING_FORBIDDEN
    },
    {
        id: 'banh_mi',
        pattern: /b[aá]nh\s*m[iì]|banh\s*mi/i,
        searchQuery: 'Banh mi Vietnamese sandwich',
        requiredTokens: ['banh mi', 'banhmi', 'baguette', 'sandwich'],
        forbiddenTokens: ['pho', 'noodle soup', 'xiaolongbao', 'dumpling', 'sushi', 'pizza']
    },
    {
        id: 'mi_quang',
        pattern: /m[iì]\s*qu[aả]ng|mi\s*quang/i,
        searchQuery: 'Mi Quang Vietnamese noodle',
        requiredTokens: ['mi quang', 'miquang', 'quang', 'noodle'],
        forbiddenTokens: DUMPLING_FORBIDDEN
    },
    {
        id: 'bun_cha',
        pattern: /b[uú]n\s*ch[aả](?!\s*c[aá])/i,
        searchQuery: 'Bun cha Hanoi dish',
        requiredTokens: ['bun cha', 'buncha'],
        forbiddenTokens: DUMPLING_FORBIDDEN
    },
    {
        id: 'bun_bo',
        pattern: /b[uú]n\s*b[oò]/i,
        searchQuery: 'Bun bo Hue noodle soup',
        requiredTokens: ['bun bo', 'bunbo'],
        forbiddenTokens: DUMPLING_FORBIDDEN
    },
    {
        id: 'bun_noodle',
        pattern: /b[uú]n\s*(?:ch[aả]\s*c[aá]|m[aắ]m|[đd][aậ]u|ri[eê]u)|cao\s*l[aầ]u|h[uủ]\s*ti[eế]u|b[aá]nh\s*canh/i,
        searchQuery: 'Vietnamese vermicelli noodle dish',
        requiredTokens: ['bun', 'caolau', 'cao lau', 'hutieu', 'hu tieu', 'banh canh', 'noodle', 'vermicelli'],
        forbiddenTokens: ['xiaolongbao', 'steamed bun', 'mantou', 'pizza', 'burger', 'sushi']
    },
    {
        id: 'crab_noodle',
        pattern: /crab\s*roe\s*noodle|m[iì]\s*g[aạ]ch\s*cua|scallion\s*oil\s*noodle|m[iì]\s*d[aầ]u\s*h[aà]nh/i,
        searchQuery: 'Chinese Shanghai noodles crab roe',
        requiredTokens: ['crab', 'noodle', 'noodles', 'scallion', 'shanghai'],
        forbiddenTokens: ['pho', 'banh mi', 'bun bo', 'sushi', 'pizza']
    },
    {
        id: 'hairy_crab',
        pattern: /hairy\s*crab|dazhaxie|cua\s*l[oô]ng|crab\s*roe/i,
        searchQuery: 'Shanghai hairy crab Chinese mitten crab',
        requiredTokens: ['crab', 'mitten', 'dazhaxie', 'seafood'],
        forbiddenTokens: ['pho', 'noodle soup', 'banh mi', 'pizza', 'burger']
    },
    {
        id: 'hongshao_pork',
        pattern: /hongshao|th[iị]t\s*kho|braised\s*pork|pai\s*gu|s[uườ]n\s*chi[eê]n/i,
        searchQuery: 'Hongshao rou Chinese braised pork belly',
        requiredTokens: ['hongshao', 'braised', 'pork', 'ribs', 'dongpo'],
        forbiddenTokens: ['pho', 'noodle soup', 'banh mi', 'sushi', 'pizza']
    },
    {
        id: 'roast_duck',
        pattern: /braised\s*duck|roast\s*duck|eight-treasure\s*duck|v[iị]t\s*h[aầ]m|v[iị]t\s*quay/i,
        searchQuery: 'Chinese braised roast duck',
        requiredTokens: ['duck', 'roast', 'braised', 'peking'],
        forbiddenTokens: ['pho', 'noodle soup', 'banh mi', 'sushi', 'pizza']
    },
    {
        id: 'seafood',
        pattern: /h[aả]i\s*s[aả]n|seafood|t[oô]m|gh[eẹ]|h[aà]u|c[aá]\s*n[uướ]|g[oỏ]i\s*c[aá]|[oố]c\s*h[uú]t|crystal\s*shrimp/i,
        searchQuery: 'Grilled seafood shrimp fish dish',
        requiredTokens: ['seafood', 'shrimp', 'prawn', 'oyster', 'crab', 'fish', 'squid', 'clam', 'snail'],
        forbiddenTokens: ['pho', 'banh mi', 'xiaolongbao', 'pizza', 'burger']
    },
    {
        id: 'hotpot',
        pattern: /l[aẩ]u|hotpot|hot\s*pot|shabu/i,
        searchQuery: 'Hot pot Asian food',
        requiredTokens: ['hotpot', 'hot pot', 'shabu', 'lau'],
        forbiddenTokens: ['pho', 'banh mi', 'xiaolongbao', 'pizza', 'sushi']
    },
    {
        id: 'coffee',
        pattern: /c[aà]\s*ph[eê]|coffee|cafe|espresso|latte|matcha|roaster/i,
        searchQuery: 'Specialty coffee cafe cup',
        requiredTokens: ['coffee', 'cafe', 'espresso', 'latte', 'cappuccino', 'matcha', 'roaster'],
        forbiddenTokens: ['pho', 'noodle soup', 'xiaolongbao', 'seafood', 'sushi']
    },
    {
        id: 'tea',
        pattern: /tr[aà]\s*s[uữ]a|boba|bubble\s*tea|milk\s*tea|chagee|heytea/i,
        searchQuery: 'Bubble milk tea drink',
        requiredTokens: ['tea', 'boba', 'bubble', 'milk tea', 'chagee', 'heytea'],
        forbiddenTokens: ['pho', 'noodle soup', 'xiaolongbao', 'seafood', 'burger']
    },
    {
        id: 'dessert',
        pattern: /ch[eè]|kem\s*b[oơ]|gelato|ice\s*cream|dessert|patisserie|bakery/i,
        searchQuery: 'Sweet dessert ice cream',
        requiredTokens: ['dessert', 'ice cream', 'gelato', 'che', 'cake', 'pastry', 'sweet', 'avocado'],
        forbiddenTokens: ['pho', 'noodle soup', 'xiaolongbao', 'seafood', 'burger']
    },
    {
        id: 'rice_roll_pancake',
        pattern: /b[aá]nh\s*(?:x[eè]o|b[eè]o|n[aậ]m|l[oọ]c|cu[oố]n|tr[aá]ng)|g[oỏ]i\s*cu[oố]n|spring\s*roll|c[oơ]m\s*(?:t[aấ]m|g[aà])/i,
        searchQuery: 'Vietnamese traditional rice dish',
        requiredTokens: ['banh xeo', 'banh beo', 'banh cuon', 'goi cuon', 'spring roll', 'com tam', 'com ga', 'rice', 'pancake'],
        forbiddenTokens: ['xiaolongbao', 'steamed bun', 'pizza', 'sushi', 'burger']
    },
    {
        id: 'sushi_ramen_western',
        pattern: /sushi|sashimi|omakase|ramen|udon|pizza|pasta|steak|bbq|b[eê]\s*thui|cocktail|bar|burger/i,
        searchQuery: '',
        requiredTokens: ['sushi', 'sashimi', 'ramen', 'udon', 'pizza', 'pasta', 'steak', 'bbq', 'grill', 'veal', 'cocktail', 'burger'],
        forbiddenTokens: ['pho', 'xiaolongbao', 'banh mi']
    }
];

export const LANDMARK_ALIASES: ReadonlyArray<readonly [RegExp, readonly string[]]> = [
    [/c[aầ]u\s*r[oồ]ng/i, ['dragon', 'bridge']],
    [/d[uự]\s*vi[eê]n|yuyuan|yu\s*garden/i, ['yuyuan', 'yu garden', 'garden']],
    [/b[eế]n\s*th[uượ]ng\s*h[aả]i|waitan|\bbund\b/i, ['bund', 'waitan']],
    [/ch[uù]a\s*t[iĩ]nh\s*an|jing'?an/i, ['jingan', 'temple']],
    [/ch[uù]a\s*long\s*hoa|longhua/i, ['longhua', 'temple']],
    [/t[aâ]n\s*thi[eê]n\s*[đd][iị]a|xintiandi/i, ['xintiandi']],
    [/chu\s*gia\s*gi[aá]c|zhujiajiao/i, ['zhujiajiao']],
    [/[đd]i[eề]n\s*t[uử]\s*ph[uườ]ng|tianzifang/i, ['tianzifang']],
    [/m[yỹ]\s*kh[eê]/i, ['my khe', 'beach']],
    [/h[oộ]i\s*an/i, ['hoi an', 'ancient town']],
    [/s[oơ]n\s*tr[aà]/i, ['son tra', 'peninsula']],
    [/ng[uũ]\s*h[aà]nh\s*s[oơ]n/i, ['marble', 'mountains']],
    [/linh\s*[uứ]ng/i, ['linh ung', 'pagoda']],
    [/s[aâ]n\s*bay|airport/i, ['airport', 'terminal']],
    [/b[aả]o\s*t[aà]ng/i, ['museum']],
    [/nh[aà]\s*th[oờ]/i, ['cathedral', 'church']],
    [/c[aầ]u\s*(?!r[oồ]ng)/i, ['bridge']],
    [/ch[uù]a/i, ['pagoda', 'temple']],
    [/th[aá]p/i, ['tower']]
];

export const ENTITY_STOP_WORDS = new Set([
    'quan', 'nha', 'hang', 'tiem', 'restaurant', 'dining', 'kitchen', 'eatery', 'shop', 'store', 'house',
    'khach', 'san', 'hotel', 'resort', 'villa', 'inn', 'suite', 'suites', 'apartment', 'duplex', 'branch',
    'danang', 'nang', 'hanoi', 'vietnam', 'viet', 'nam', 'shanghai', 'thuong', 'hai', 'china', 'city',
    'beijing', 'tokyo', 'osaka', 'seoul', 'bangkok', 'singapore', 'japan', 'korea', 'thailand', 'saigon',
    'pho', 'duong', 'road', 'street', 'avenue', 'area', 'district', 'ward', 'center', 'central', 'main', 'local',
    'danh', 'thang', 'ban', 'dao', 'bai', 'bien', 'the', 'and', 'for', 'with', 'near', 'from', 'day', 'full',
    'truong', 'trung', 'lao', 'quoc', 'gia', 'phuong', 'tinh', 'thanh', 'hoa', 'van', 'binh', 'minh',
    'dong', 'tay', 'bac', 'cao', 'lon', 'nho', 'moi', 'tai', 'gan', 'khu', 'vuc', 'toa', 'lau', 'tang',
    'square', 'plaza', 'centre', 'tower', 'building', 'town', 'north', 'south', 'east', 'west', 'middle',
    'serviced', 'service', 'managed', 'luxury', 'grand', 'royal', 'international', 'express', 'budget',
    'boutique', 'classic', 'modern', 'star', 'stars', 'sao', 'hostel', 'motel', 'lodge', 'place', 'stay'
]);

export const CJK_GENERIC_SEGMENTS = [
    '酒店', '大酒店', '饭店', '大饭店', '宾馆', '旅馆', '旅社', '公寓', '民宿', '度假村', '客栈',
    '餐厅', '餐馆', '饭馆', '酒家', '酒楼', '茶楼', '小吃', '咖啡', '咖啡馆', '门店', '分店',
    '上海', '上海市', '北京', '北京市', '中国', '广场', '大厦', '大楼', '中心', '街道', '大道', '路', '区', '市', '店', '馆'
] as const;

export const BAD_MEDIA_EXT_RE = /\.(svg|gif|pdf|tif|tiff|ogg|ogv|webm|djvu|xcf|mid|midi|wav|mp3)(\?.*)?$/i;

export const BAD_PHOTO_NAME_RE = /(^|[^a-z0-9])(maps?|locator|diagrams?|logos?|flags?|coat[_ ]of[_ ]arms|icons?|blank|blueprints?|charts?|schematic|route[_ ]map|symbols?|emblems?|seals?|banners?|wordmarks?|signs?|signboards?|signposts?|road[_ ]signs?|traffic[_ ]signs?|street[_ ]signs?|plaques?|wayfinding|bus[_ ]stop|metro[_ ]sign|no[_ ]entry|warning[_ ]sign|prohibition|stamps?|signatures?|rega|html[_ ][a-z0-9]{5,})([^a-z0-9]|$)/i;

export const BAD_MEDIA_CONTENT_RE = /(^|[^a-z0-9])(portraits?|selfies?|person|people|man|woman|men|women|boy|girl|child|children|baby|family|wedding|bride|groom|face|headshot|avatar|profile|student|teacher|singer|actor|actress|politician|president|minister|mayor|speaker|author|artist|smiling|posing|group[_ ]photo|team[_ ]photo|crowd|audience|attendee|participant|visitor|opening|ceremony|conference|seminar|workshop|meeting|speech|interview|award|graduation|protest|rally|parade|propaganda|communist|posters?|billboards?|ubnd|uy[_ ]ban|people'?s[_ ]committee|city[_ ]hall|committee|headquarters|police|army|military|soldiers?|troops|self[_ -]defense|grave|cemetery|funeral|mourning|memorial|hospital|clinic|classroom|exam|election|newspaper|magazine|book[_ ]cover|bookstore|bookshop|screenshot|ticket|receipt|coin|banknote|passport|license|specimen|herbarium|insect|larva|moth|beetle|spider|snail|shell|fossil|skeleton|microscope|x-ray|zoo|aquarium|zoological|eriocheir|taxonomy|chilioil|chili[_ ]oil|condiment|maker[_ ]innovation|innovation[_ ]space|nha[_ ]may|loc[_ ]dau|refinery|factory|industrial|notice|parking[_ ]sign|traffic[_ ]light|paintings?|drawings?|watercolou?rs?|scrolls?|calligraphy|sketches?|illustrations?|engravings?|etchings?|woodblocks?|lithographs?|artworks?|canvas|oil[_ ]on|ink[_ ]on|cartoons?|comics?|anime|manga|mascots?|dogs?|corgis?|pupp(?:y|ies)|cats?|kittens?|pets?|canine|feline|kindergartens?|mam[_ ]non|truong[_ ]mam[_ ]non|tieu[_ ]hoc|trung[_ ]hoc|elementary[_ ]school|primary[_ ]school|high[_ ]school|preschool|nursery|city[_ ]of[_ ][a-z]+[_ ]in[_ ]1[789]\d\d|postcards?)([^a-z0-9]|$)/i;

export const CJK_OFF_CATEGORY_RE = /哀悼|纪念活动|全国性|书城|书店|学校|小学|中学|幼儿园|医院|公安|警察|疫情|封控|核酸|游行|抗议|会议/;

export const MAJOR_WORLD_CITIES: readonly string[] = [
    'shanghai', 'beijing', 'guangzhou', 'shenzhen', 'chengdu', 'hangzhou', 'nanjing', 'suzhou', 'xian', 'chongqing', 'hong kong', 'macau', 'taipei',
    'tokyo', 'osaka', 'kyoto', 'yokohama', 'sapporo', 'nagoya', 'fukuoka', 'seoul', 'busan', 'jeju',
    'bangkok', 'phuket', 'chiang mai', 'singapore', 'kuala lumpur', 'jakarta', 'bali', 'manila',
    'hanoi', 'ho chi minh', 'saigon', 'da nang', 'danang', 'hue', 'hoi an', 'nha trang', 'da lat', 'phu quoc', 'can tho',
    'paris', 'london', 'new york', 'chicago', 'los angeles', 'beverly hills', 'san francisco', 'boston', 'miami', 'seattle', 'houston', 'dallas', 'toronto', 'vancouver', 'montreal',
    'berlin', 'munich', 'koln', 'cologne', 'frankfurt', 'hamburg', 'zurich', 'geneva', 'brussels', 'rome', 'milan', 'madrid', 'barcelona', 'lisbon', 'athens', 'amsterdam', 'vienna', 'prague', 'warsaw', 'oslo', 'stockholm', 'copenhagen', 'dublin', 'kaunas', 'vilnius', 'polish', 'poland', 'sydney', 'melbourne', 'auckland', 'dubai'
];

export const DEST_VI_TO_EN_MAP: ReadonlyArray<readonly [RegExp, string]> = [
    [/thuong\s*hai/i, 'Shanghai'],
    [/bac\s*kinh/i, 'Beijing'],
    [/quang\s*chau/i, 'Guangzhou'],
    [/tham\s*quyen/i, 'Shenzhen'],
    [/hang\s*chau/i, 'Hangzhou'],
    [/to\s*chau/i, 'Suzhou'],
    [/thanh\s*do/i, 'Chengdu'],
    [/trung\s*khanh/i, 'Chongqing'],
    [/nam\s*kinh/i, 'Nanjing'],
    [/tay\s*an/i, 'Xi\'an'],
    [/dai\s*bac/i, 'Taipei'],
    [/hong\s*kong/i, 'Hong Kong'],
    [/da\s*nang/i, 'Da Nang'],
    [/ha\s*noi/i, 'Hanoi'],
    [/ho\s*chi\s*minh|tphcm/i, 'Ho Chi Minh City'],
    [/hoi\s*an/i, 'Hoi An'],
    [/phu\s*quoc/i, 'Phu Quoc'],
    [/nha\s*trang/i, 'Nha Trang'],
    [/da\s*lat/i, 'Da Lat'],
    [/ha\s*long/i, 'Ha Long']
];

export const NON_PLACE_WIKIDATA_DESC_RE = /\b(political party|politician|actor|actress|singer|musician|film|movie|television|album|song|novel|book|band|species|genus|software|video game|newspaper|magazine|journal|movement|organisation|organization|human|person|surname|given name|family name|footballer|athlete|painter|writer|author|poet)\b/i;

export const INATURALIST_SPECIMEN_RE = /_\d{7,}\.(jpe?g|png)$/i;

export const OFF_CATEGORY_GEOSEARCH_RE = /(^|[\s/_.-])(statue|monument|theatre|theater|museum|grave|tomb|cemetery|temple|church|cathedral|mosque|school|university|hospital|police|fire[_ ]station)([\s/_.-]|$)/i;

export const VIETNAM_DEST_RE = /\b(viet\s*nam|vietnam|ha\s*noi|hanoi|da\s*nang|danang|ho\s*chi\s*minh|saigon|sai\s*gon|tphcm|hcm|phu\s*quoc|nha\s*trang|da\s*lat|dalat|hue|hoi\s*an|sapa|sa\s*pa|ha\s*long|halong|can\s*tho|vung\s*tau|quy\s*nhon|ninh\s*binh|mui\s*ne|phan\s*thiet|hai\s*phong|con\s*dao)\b/i;

export const CATEGORY_CONTEXT_TOKENS: Record<'food' | 'hotel' | 'airport' | 'play', readonly string[]> = {
    food: ['food', 'dish', 'cuisine', 'restaurant', 'cafe', 'dining', 'meal'],
    hotel: ['hotel', 'resort', 'suite', 'room', 'lobby', 'pool', 'building', 'tower', 'exterior'],
    airport: ['airport', 'terminal', 'runway', 'aviation', 'aircraft', 'pvg', 'dad', 'sgn', 'han'],
    play: ['landmark', 'tower', 'bridge', 'temple', 'pagoda', 'garden', 'museum', 'beach', 'park', 'skyline', 'street', 'waterfront']
};
