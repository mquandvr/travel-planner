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
        searchQuery: 'crab roe noodles',
        requiredTokens: ['crab', 'crab roe', 'noodle', 'noodles', 'scallion', 'xiehuang', '蟹黄面', '蟹粉面'],
        forbiddenTokens: ['pho', 'banh mi', 'bun bo', 'sushi', 'pizza', 'oriental pearl', 'skyline', 'tower', 'cruise']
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
        id: 'banh_xeo',
        pattern: /b[aá]nh\s*x[eè]o/i,
        searchQuery: 'Banh xeo Vietnamese crepe',
        requiredTokens: ['banh xeo', 'banhxeo'],
        forbiddenTokens: ['xiaolongbao', 'steamed bun', 'pizza', 'sushi', 'burger', 'pita', 'pie']
    },
    {
        id: 'banh_trang_cuon',
        pattern: /b[aá]nh\s*tr[aá]ng\s*cu[oố]n|g[oỏ]i\s*cu[oố]n|spring\s*roll/i,
        searchQuery: 'Goi cuon Vietnamese spring roll',
        requiredTokens: ['goi cuon', 'goicuon', 'banh trang', 'spring roll', 'summer roll', 'nem cuon'],
        forbiddenTokens: ['xiaolongbao', 'steamed bun', 'pizza', 'sushi', 'burger', 'pita', 'pie']
    },
    {
        id: 'rice_roll_pancake',
        pattern: /b[aá]nh\s*(?:b[eè]o|n[aậ]m|l[oọ]c|cu[oố]n|tr[aá]ng)|c[oơ]m\s*(?:t[aấ]m|g[aà])/i,
        searchQuery: 'Banh cuon Vietnamese dish',
        requiredTokens: ['banh beo', 'banh nam', 'banh loc', 'banh cuon', 'banh trang', 'com tam', 'com ga', 'rice roll', 'rice cake'],
        forbiddenTokens: ['xiaolongbao', 'steamed bun', 'pizza', 'sushi', 'burger', 'pita', 'pie']
    },
    {
        id: 'jiangnan_regional_dishes',
        pattern: /s[aâ]n\s*xi[aā]|three[\s-]*shrimp|三虾面|t[oô]\s*ch[aâ]u\s*m[iì]|tongdexing|yu\s*xing\s*ji|s[oó]c|squirrel.*fish|松鼠桂鱼|松鼠鳜鱼|phi[eế]n\s*nhi\s*xuy[eê]n|pian\s*er\s*chuan|片儿川|[đd][oô]ng\s*pha|dongpo|东坡肉|long\s*t[iỉ]nh|longjing\s*shrimp|龙井虾仁|c[aá]\s*t[aâ]y\s*h[oồ]|西湖醋鱼/i,
        searchQuery: 'Chinese Jiangnan cuisine noodles braised pork',
        requiredTokens: ['noodle', 'noodles', 'pork', 'dongpo', 'shrimp', 'fish', 'suzhou', 'hangzhou', 'chinese food', 'dish', 'cuisine', 'soup', 'dim sum'],
        forbiddenTokens: ['pizza', 'burger', 'sushi', 'pho', 'banh mi', 'skyline', 'building', 'bridge']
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
    [/ch[uù]a\s*ph[aậ]t\s*ng[oọ]c|jade\s*buddha|玉佛禅寺/i, ['jade', 'buddha', 'temple']],
    [/ch[uù]a\s*long\s*hoa|longhua/i, ['longhua', 'temple']],
    [/chuy[eế]t\s*ch[ií]nh\s*vi[eê]n|humble\s*administrator|拙政园/i, ['humble', 'administrator', 'garden', 'zhuozheng']],
    [/s[uư]\s*t[uử]\s*l[aâ]m|lion\s*grove|狮子林/i, ['lion', 'grove', 'garden', 'shizilin']],
    [/b[iì]nh\s*giang|pingjiang|平江路/i, ['pingjiang', 'suzhou', 'canal']],
    [/th[aá]p\s*l[oô]i\s*phong|leifeng\s*pagoda|雷峰塔/i, ['leifeng', 'pagoda', 'west lake']],
    [/linh\s*[aẩ]n|lingyin|feilai\s*feng|灵隐寺|飞来峰/i, ['lingyin', 'temple', 'feilai']],
    [/tam\s*[đd][aà]n\s*[aấ]n\s*nguy[eệ]t|three\s*pools|三潭印月/i, ['three pools', 'west lake', 'santan']],
    [/t[oô]\s*[đd][eê]|su\s*causeway|gushan|苏堤|孤山|t[aâ]y\s*h[oồ]|west\s*lake/i, ['west lake', 'xihu', 'causeway', 'hangzhou']],
    [/h[aà]\s*ph[uườ]ng|hefang|河坊街/i, ['hefang', 'hangzhou', 'street']],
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

export const ALLOWED_PHOTO_MIME_RE = /^image\/(jpeg|jpg|png|webp|avif)$/i;

export const COMMONS_CIRRUS_EXCLUSION_FILTER = 'filetype:bitmap -incategory:"Scanned books" -incategory:"Paintings" -incategory:"Maps" -incategory:"Logos" -incategory:"Coats of arms"';

export const AMBIGUOUS_SINGLE_BRANDS = new Set([
    'courtyard', 'sheraton', 'hilton', 'marriott', 'ibis', 'holiday inn', 'hotel', 'central', 'grand', 'plaza', 'park',
    'hyatt', 'westin', 'novotel', 'mercure', 'pullman', 'sofitel', 'radisson', 'ramada', 'wyndham', 'crowne',
    'intercontinental', 'accor', 'moxy', 'aloft', 'four points', 'fairfield', 'renaissance', 'ritz', 'ritz carlton',
    'peninsula', 'waldorf', 'conrad', 'st regis', 'jw marriott', 'ji', 'ji hotel', 'atour', 'hanting', 'homeinn',
    'jinjiang', 'metropolo', 'vienna', 'lavande', 'tam'
]);

export const BAD_PHOTO_NAME_RE = /(^|[^a-z0-9])(maps?|locator|diagrams?|plans?|logos?|flags?|coats?[_ ]of[_ ]arms|icons?|blank|blueprints?|charts?|schematic|route[_ ]map|symbols?|emblems?|seals?|banners?|wordmarks?|signs?|signboards?|signposts?|road[_ ]signs?|traffic[_ ]signs?|street[_ ]signs?|plaques?|wayfinding|bus[_ ]stop|metro[_ ]sign|no[_ ]entry|warning[_ ]sign|prohibition|stamps?|signatures?|rega|html[_ ][a-z0-9]{5,})([^a-z0-9]|$)/i;

export const BAD_MEDIA_CONTENT_RE = /(^|[^a-z0-9])(portraits?|selfies?|person|people|man|woman|men|women|boy|girl|child|children|baby|family|wedding|bride|groom|face|headshot|avatar|profile|student|teacher|singer|actor|actress|politician|president|minister|mayor|speaker|author|artist|emperor|emperors|empress|dynast(?:y|ies)|imperial[_ ]robe|smiling|posing|group[_ ]photo|team[_ ]photo|crowd|audience|attendee|participant|visitor|opening|ceremony|conference|seminar|workshop|meeting|speech|interview|award|graduation|protest|rally|parade|propaganda|communist|posters?|billboards?|ubnd|uy[_ ]ban|people'?s[_ ]committee|city[_ ]hall|committee|headquarters|police|army|military|soldiers?|troops|self[_ -]defense|grave|cemetery|funeral|mourning|memorial|hospital|clinic|classroom|exam|election|newspapers?|magazine|books?|pages?|djvu|pdf|manuscripts?|inscriptions?|documents?|scanned|bookstore|bookshop|screenshot|ticket|receipt|coin|banknote|passport|license|specimen|herbarium|insect|larva|moth|beetle|spider|snail|shell|fossil|skeleton|microscope|x-ray|zoo|aquarium|zoological|eriocheir|taxonomy|inaturalist|sepiella|cephalopod|mollusca|artcollection[a-z0-9]*|palacemuseum[a-z0-9]*|myplate|usda|cultural[_ ]food|chilioil|chili[_ ]oil|condiment|maker[_ ]innovation|innovation[_ ]space|nha[_ ]may|loc[_ ]dau|refinery|factory|industrial|notice|parking[_ ]sign|traffic[_ ]light|paintings?|drawings?|watercolou?rs?|scrolls?|calligraphy|sketches?|illustrations?|engravings?|etchings?|woodblocks?|lithographs?|artworks?|canvas|oil[_ ]on|ink[_ ]on|coats?[_ ]of[_ ]arms|emblems?|flags?|logos?|icons?|maps?|diagrams?|plans?|stamps?|seals?|cartoons?|comics?|anime|manga|mascots?|dogs?|corgis?|pupp(?:y|ies)|cats?|kittens?|pets?|canine|feline|kindergartens?|mam[_ ]non|truong[_ ]mam[_ ]non|tieu[_ ]hoc|trung[_ ]hoc|elementary[_ ]school|primary[_ ]school|high[_ ]school|preschool|nursery|city[_ ]of[_ ][a-z]+[_ ]in[_ ]1[789]\d\d|postcards?)([^a-z0-9]|$)/i;

export const CJK_OFF_CATEGORY_RE = /哀悼|纪念活动|全国性|书城|书店|学校|小学|中学|幼儿园|医院|公安|警察|疫情|封控|核酸|游行|抗议|会议|古籍|书|書|卷|刻本|木刻|善本|文献|文獻|手稿|拓片|碑文|书法|書法|画像|畫像|肖像|皇帝|帝王|龙袍|龍袍|国画|國畫|古画|古畫|油画|油畫|水墨画|水墨畫|版画|版畫|地图|地圖|徽章|印章/;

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

export const INATURALIST_SPECIMEN_RE = /(?:^|[\s_-])\d{7,}\.(jpe?g|png|webp)$/i;

export const OFF_CATEGORY_GEOSEARCH_RE = /(^|[\s/_.-])(statue|monument|theatre|theater|museum|grave|tomb|cemetery|temple|church|cathedral|mosque|school|university|hospital|police|fire[_ ]station|wat|fort|palace|forb+idden|pagoda|shrine|monastery)([\s/_.-]|$)/i;

export const VIETNAM_DEST_RE = /\b(viet\s*nam|vietnam|ha\s*noi|hanoi|da\s*nang|danang|ho\s*chi\s*minh|saigon|sai\s*gon|tphcm|hcm|phu\s*quoc|nha\s*trang|da\s*lat|dalat|hue|hoi\s*an|sapa|sa\s*pa|ha\s*long|halong|can\s*tho|vung\s*tau|quy\s*nhon|ninh\s*binh|mui\s*ne|phan\s*thiet|hai\s*phong|con\s*dao)\b/i;

export const FOREIGN_VIETNAMESE_NOISE_RE = /(^|[^a-z0-9])(vietnam|viet[_ ]nam|trung[_ ]tam[_ ]thuong[_ ]mai|thanh[_ ]pho|thi[_ ]xa|tp[_ ]?hcm|tphcm)([^a-z0-9]|$)/i;

export const MAJOR_WORLD_COUNTRIES: readonly string[] = [
    'vietnam', 'viet nam', 'austria', 'austrian', 'tyrol', 'salzburg', 'germany', 'german', 'bavaria',
    'france', 'french', 'italy', 'italian', 'spain', 'spanish', 'portugal', 'england', 'scotland',
    'switzerland', 'swiss', 'belgium', 'netherlands', 'dutch', 'sweden', 'norway', 'denmark',
    'poland', 'polish', 'czech', 'hungary', 'greece', 'turkey', 'russia', 'russian', 'india', 'indian',
    'serbia', 'serbian', 'croatia', 'croatian', 'ukraine', 'ukrainian', 'romania', 'romanian', 'bulgaria', 'bulgarian',
    'brazil', 'canada', 'canadian', 'australia', 'australian', 'mexico', 'japan', 'japanese',
    'korea', 'korean', 'thailand', 'thai', 'indonesia', 'malaysia', 'philippines', 'singapore',
    'china', 'chinese', 'taiwan', 'united states', 'american'
];

export const DEST_NATIVE_NAMES_MAP: ReadonlyArray<readonly [RegExp, readonly string[]]> = [
    [/shanghai|thuong\s*hai/i, ['shanghai', '上海', 'thuong hai']],
    [/beijing|bac\s*kinh/i, ['beijing', '北京', 'bac kinh']],
    [/guangzhou|quang\s*chau/i, ['guangzhou', '广州', '廣州']],
    [/shenzhen|tham\s*quyen/i, ['shenzhen', '深圳']],
    [/hangzhou|hang\s*chau/i, ['hangzhou', '杭州']],
    [/suzhou|to\s*chau/i, ['suzhou', '苏州', '蘇州']],
    [/chengdu|thanh\s*do/i, ['chengdu', '成都']],
    [/chongqing|trung\s*khanh/i, ['chongqing', '重庆', '重慶']],
    [/nanjing|nam\s*kinh/i, ['nanjing', '南京']],
    [/xi'?an|tay\s*an/i, ['xian', 'xi an', '西安']],
    [/taipei|dai\s*bac/i, ['taipei', '台北', '臺北']],
    [/hong\s*kong/i, ['hong kong', '香港']],
    [/tokyo/i, ['tokyo', '東京']],
    [/osaka/i, ['osaka', '大阪']],
    [/kyoto/i, ['kyoto', '京都']],
    [/seoul/i, ['seoul', '서울']],
    [/busan/i, ['busan', '부산']],
    [/bangkok/i, ['bangkok', 'กรุงเทพ']],
    [/singapore/i, ['singapore', '新加坡']],
    [/da\s*nang|danang/i, ['da nang', 'danang']],
    [/ha\s*noi|hanoi/i, ['hanoi', 'ha noi']],
    [/ho\s*chi\s*minh|saigon|sai\s*gon|tphcm/i, ['ho chi minh', 'saigon', 'sai gon']]
];

export const DEST_TO_COUNTRY_KEYWORDS: ReadonlyArray<readonly [RegExp, readonly string[]]> = [
    [/shanghai|beijing|guangzhou|shenzhen|hangzhou|suzhou|chengdu|chongqing|nanjing|xi'?an|hong\s*kong/i, ['china', 'chinese']],
    [/taipei/i, ['taiwan', 'chinese']],
    [/tokyo|osaka|kyoto|yokohama|sapporo|nagoya|fukuoka/i, ['japan', 'japanese']],
    [/seoul|busan|jeju/i, ['korea', 'korean']],
    [/bangkok|phuket|chiang\s*mai/i, ['thailand', 'thai']],
    [/singapore/i, ['singapore']],
    [/hanoi|ho\s*chi\s*minh|da\s*nang|hoi\s*an|phu\s*quoc|nha\s*trang|da\s*lat|ha\s*long|hue/i, ['vietnam', 'viet nam']],
    [/paris/i, ['france', 'french']],
    [/london/i, ['england']],
    [/vienna|salzburg/i, ['austria', 'austrian', 'tyrol']],
    [/sydney|melbourne/i, ['australia', 'australian']]
];

export const HOTEL_LOCATION_TOKENS = new Set([
    'nanjing', 'bund', 'waitan', 'pudong', 'huangpu', 'hongkou', 'jingan', 'xuhui', 'changning', 'putuo',
    'minhang', 'qingpu', 'songjiang', 'lujiazui', 'xintiandi', 'yuyuan', 'people', 'peoples', 'renmin',
    'huaihai', 'fuzhou', 'jinling', 'zhongshan', 'sichuan', 'jiangxi', 'shanxi', 'fujian', 'zhejiang',
    'henan', 'tibet', 'chongqing', 'yanan', 'mengzi', 'julu', 'taicang', 'wukang', 'anfu', 'tianping',
    'huanghe', 'yunnan', 'jiujiang', 'suzhou', 'rd', 'st', 'ave', 'blvd', 'walkway', 'pedestrian', 'off',
    'temple', 'garden', 'bridge', 'beach', 'bay', 'river', 'creek', 'old', 'new', 'station', 'metro',
    'airport', 'french', 'concession', 'han', 'chao', 'phraya', 'premier', 'beachfront', 'riverfront',
    'lagoon', 'horizon', 'urban', 'design', 'artisan', 'family', 'tropical', 'villas', 'heritage',
    'riverside', 'waterfront', 'marina', 'smart', 'palm', 'coastal', 'cozy', 'skyline', 'executive'
]);

export const HOTEL_CJK_LOCATION_SEGMENTS = [
    '南京路步行街', '南京东路', '南京西路', '南京路', '步行街', '外滩', '浦东', '黄浦', '虹口',
    '静安寺', '静安', '徐汇', '长宁', '陆家嘴', '新天地', '豫园', '人民广场', '淮海路',
    '福州路', '金陵东路', '四川中路', '江西中路'
] as const;

export const HOTEL_FORBIDDEN_RETAIL_MALL_TERMS: readonly string[] = [
    'shopping mall', 'mall', 'department store', 'pedestrian street', 'neon sign', 'optical',
    'watch shop', 'eyewear', 'glasses shop', 'retail store', 'commercial plaza', 'shopping center',
    'shopping centre', 'shimao', 'brilliance shimao', 'metro station', 'subway station',
    'bridge', 'fort', 'wat', 'forbidden city', 'forbbiden city', 'river', 'canal',
    'underground station', 'railway station', 'platform'
];

export const HOTEL_FORBIDDEN_RETAIL_MALL_CJK_TERMS: readonly string[] = [
    '眼镜', '眼鏡', '钟表', '鐘錶', '步行街', '百联', '百聯', '世茂', '商场', '商場',
    '购物中心', '購物中心', '百货', '百貨', '商业广场', '商業廣場', '国际广场', '國際廣場', '地铁站', '地鐵站'
];

export const MAX_HOTEL_CLOSE_GEOSEARCH_METERS = 45;

export const HOTEL_GEOSEARCH_STREET_NOISE_RE = /(^|[^a-z0-9])(noodles?|soup|stalls?|shops?|stores?|supermarkets?|motors?|hardware|repair|clinics?|pharmacy|barber|salon|laundry|snacks?|eatery|canteen|kiosk|grocery|convenience|bridges?|rivers?|canals?|forts?|wat|palaces?|forb+idden|pagodas?|shrines?|duong|intersections?|underground|subways?|metros?|stations?|platforms?|restaurants?|roast[_ ]duck|diplomatic|embass(?:y|ies)|bureaus?|kites?)([^a-z0-9]|$)/i;

export const HOTEL_GEOSEARCH_STREET_NOISE_CJK_RE = /牛肉|汤馆|湯館|面馆|麵館|拉面|拉麵|小吃|快餐|餐馆|餐館|电机|電機|五金|维修|維修|超市|便利店|杂货|雜貨|小卖部|药店|藥店|诊所|診所|理发|理髮|水果店|菜市场|菜市場|烟酒|煙酒/;

export const HOTEL_GEOSEARCH_RELEVANCE_RE = /(^|[^a-z0-9])(hotels?|resorts?|inns?|marriott|sheraton|ritz|hilton|hyatt|courtyard|westin|peninsula|waldorf|intercontinental|pullman|sofitel|novotel|mercure|ibis|furama|facades?|exteriors?|lobb(?:y|ies)|rooms?|suites?)([^a-z0-9]|$)/i;

export const HOTEL_GEOSEARCH_RELEVANCE_CJK_RE = /酒店|宾馆|賓館|饭店|飯店|旅馆|旅館|大厦|大廈|大楼|大樓|客栈|客棧/;

export const GENERIC_PANORAMIO_NOISE_RE = /(?:^|[\s/:_-])(?:vietnam|china|thailand|japan|korea|beijing|shanghai|bangkok|danang|da[\s_]?nang|dalat|da[\s_]?lat|hanoi|saigon|tokyo|seoul)[\s_-]+panoramio/i;

export const PLAY_GEOSEARCH_NOISE_RE = /(^|[^a-z0-9])(underground[_ ]station|metro[_ ]station|subway[_ ]station|railway[_ ]station|train[_ ]station|bus[_ ]station|bus[_ ]stop|platform|line[_ ]\d+|restaurants?|roast[_ ]duck|noodles?|eatery|canteen|barber|supermarkets?|pharmacy|clinics?|service[_ ]bureau|diplomatic|embass(?:y|ies)|consulates?|ministry|tax[_ ]bureau|kites?)([^a-z0-9]|$)/i;

export const PLAY_GEOSEARCH_NOISE_CJK_RE = /地铁站|地鐵站|站台|月台|公交|餐馆|餐館|餐厅|餐廳|烤鸭|烤鴨|面馆|麵館|大使馆|大使館|领事馆|領事館|外交|风筝|風箏/;

export const BUS_FLEET_PHOTO_RE = /(?:^|[^a-z0-9])\d{5,}[\s_]+at[\s_]+/i;

export const STREET_ONLY_NOISE_RE = /(^|[^a-z0-9])(street|road|avenue|boulevard|bridge|river|canal|duong|pho|lane|alley|intersection)([^a-z0-9]|$)/i;

export const CATEGORY_CONTEXT_TOKENS: Record<'food' | 'hotel' | 'airport' | 'play', readonly string[]> = {
    food: ['food', 'dish', 'cuisine', 'restaurant', 'cafe', 'dining', 'meal'],
    hotel: ['hotel', 'resort', 'suite', 'room', 'lobby', 'pool', 'building', 'tower', 'exterior'],
    airport: ['airport', 'terminal', 'runway', 'aviation', 'aircraft', 'pvg', 'dad', 'sgn', 'han'],
    play: ['landmark', 'tower', 'bridge', 'temple', 'pagoda', 'garden', 'museum', 'beach', 'park', 'skyline', 'street', 'waterfront']
};

export const FOOD_STREET_PATTERN_RE = /(?:food\s*street|night\s*market|snack\s*street|culinary\s*street|ph[oố]\s*[aẩ]m\s*th[uự]c|ch[oợ]\s*[đd][eê]m|美食街|小吃街|夜市)/i;

export const NON_COMPOUND_PHRASE_RE = /\b(?:restaurant\s*&\s*lounge|bar\s*&\s*grill|radio\s*&\s*tv|bed\s*&\s*breakfast|food\s*&\s*drink|arts?\s*&\s*crafts?|spa\s*&\s*resort|hotel\s*&\s*resort|cafe\s*&\s*bakery|tea\s*&\s*coffee)\b/i;

export interface SubEntityAliasMeta {
    nativeName?: string;
    commonsCategory?: string;
}

export const KNOWN_SUB_ENTITY_ALIASES: Record<string, SubEntityAliasMeta> = {
    disneytown: { nativeName: '迪士尼小镇', commonsCategory: 'Category:Disneytown' },
    'wishing star park': { nativeName: '星愿公园' },
    'huanghe road': { nativeName: '黄河路', commonsCategory: 'Category:Huanghe Road' },
    'yunnan south road': { nativeName: '云南南路' },
    'south yunnan road': { nativeName: '云南南路' },
    'yu garden': { nativeName: '豫园', commonsCategory: 'Category:Yu Garden' },
    'yuyuan lantern festival': { nativeName: '豫园灯会' },
    'peoples square': { nativeName: '人民广场', commonsCategory: "Category:People's Square, Shanghai" },
    'shanghai museum': { nativeName: '上海博物馆', commonsCategory: 'Category:Shanghai Museum' },
    'wukang mansion': { nativeName: '武康大楼', commonsCategory: 'Category:Wukang Mansion' },
    'anfu road': { nativeName: '安福路' },
    'suzhou creek': { nativeName: '苏州河', commonsCategory: 'Category:Suzhou Creek' },
    'm50 creative park': { nativeName: 'M50创意园' },
    'binjiang avenue': { nativeName: '滨江大道' },
    'ifc mall': { nativeName: '上海国金中心' }
};

export const SINGLE_RESTAURANT_SKYLINE_NOISE_TERMS: readonly string[] = [
    'oriental pearl', 'skyline', 'skyscraper', 'tv tower', 'radio tower', 'huangpu river',
    'river cruise', 'lujiazui', 'shanghai tower', 'jin mao', 'world financial center',
    'bund skyline', 'tower', 'cruise'
];

export const SINGLE_RESTAURANT_SKYLINE_NOISE_CJK: readonly string[] = [
    '东方明珠', '東方明珠', '天际线', '天際線', '陆家嘴', '陸家嘴', '摩天大楼', '摩天大樓',
    '上海中心', '金茂大厦', '金茂大廈', '外滩夜景', '外灘夜景', '黄浦江游船', '黃浦江遊船'
];

export const FOOD_STREET_SPECIFIC_DISH_QUERIES: ReadonlyArray<readonly [RegExp, string]> = [
    [/pan[- ]?fried\s*dumpling|sheng\s*jian/i, 'Shengjian mantou Shanghai'],
    [/braised\s*duck|duck\s*neck/i, 'Chinese braised duck dish'],
    [/pork\s*ribs?\s*(?:&|and)?\s*rice\s*cake|pai\s*gu\s*nian\s*gao/i, 'Paigu Niangao Shanghai'],
    [/roast\s*meat|siu\s*mei|char\s*siu/i, 'Chinese roast meat siu mei'],
    [/crab\s*roe\s*noodle|m[iì]\s*g[aạ]ch\s*cua/i, 'crab roe noodles'],
    [/scallion\s*oil\s*noodle/i, 'scallion oil noodles Shanghai'],
    [/classic\s*dim\s*sum|dim\s*sum/i, 'Shanghai dim sum'],
    [/river\s*shrimp|crystal\s*shrimp|t[oô]m\s*s[oô]ng/i, 'Chinese stir-fried shrimp dish'],
    [/braised\s*pork|hongshao/i, 'Hongshao rou Shanghai'],
    [/street\s*snacks?/i, 'Shanghai street food snack']
];

export const FOOD_NATIVE_DISH_QUERIES: ReadonlyArray<readonly [RegExp, string]> = [
    [/crab\s*roe\s*noodle|m[iì]\s*g[aạ]ch\s*cua/i, '蟹黄面'],
    [/pork\s*ribs?\s*(?:&|and)?\s*rice\s*cake|pai\s*gu/i, '排骨年糕'],
    [/sheng\s*jian|pan[- ]?fried\s*dumpling/i, '生煎馒头']
];
