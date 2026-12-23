const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const esbuild = require('esbuild');

const ROOT = path.resolve(__dirname, '..', '..');

async function loadTsBundle(entryCode) {
    const res = await esbuild.build({
        stdin: {
            contents: entryCode,
            resolveDir: ROOT,
            loader: 'ts'
        },
        bundle: true,
        write: false,
        platform: 'node',
        format: 'cjs',
        target: 'es2021',
        define: {
            __TP_STATIC_MODE__: 'false',
            __TP_PROD_BUILD__: 'false',
            __TP_CLOUD_PROXY_URL__: '""',
            __TP_CLOUD_PROXY_URL_TEST__: '""',
            __TP_CLOUD_SYNC_KEY__: '""',
            __TP_FIREBASE_CONFIG_PROD__: '""',
            __TP_FIREBASE_CONFIG_TEST__: '""',
            __TP_MAPILLARY_TOKEN__: '""'
        }
    });
    const mod = { exports: {} };
    const fn = new Function('require', 'module', 'exports', res.outputFiles[0].text);
    fn(require, mod, mod.exports);
    return mod.exports;
}

test('buildResearchPrompt includes trip context, dual-source rules & real API URLs', async () => {
    const nb = await loadTsBundle(`
        export { buildResearchPrompt, buildBilingualJsonPrompt, buildSampleJsonSchema } from './src/features/notebook-bridge/domain/notebook-prompt.helper';
    `);
    const promptAll = nb.buildResearchPrompt({
        origin: 'TP. Hồ Chí Minh',
        destination: 'Đà Nẵng',
        departDate: '2027-02-06',
        returnDate: '2027-02-10',
        days: 5,
        adults: 2,
        children: 1,
        scope: 'all',
        lang: 'vi'
    });
    assert.match(promptAll, /TP\. Hồ Chí Minh → Đà Nẵng/);
    assert.match(promptAll, /2027-02-06 → 2027-02-10/);
    assert.match(promptAll, /3 \(2 người lớn, 1 trẻ em\)/);
    assert.match(promptAll, /https:\/\/overpass-api\.de\/api\/interpreter/);
    assert.match(promptAll, /https:\/\/overpass\.private\.coffee\/api\/interpreter/);
    assert.match(promptAll, /https:\/\/nominatim\.openstreetmap\.org\/search\?format=jsonv2&addressdetails=1&extratags=1&q=/);
    assert.match(promptAll, /https:\/\/commons\.wikimedia\.org\/w\/api\.php\?action=query&format=json&generator=search/);
    assert.match(promptAll, /https:\/\/en\.wikipedia\.org\/api\/rest_v1\/page\/summary\//);
    assert.match(promptAll, /quốc tế/i);
    assert.match(promptAll, /bản địa/i);

    for (const scope of ['all', 'flights', 'hotels', 'foods', 'activities']) {
        const sample = nb.buildSampleJsonSchema(scope);
        const parsed = JSON.parse(sample);
        assert.ok(parsed && typeof parsed === 'object');
        const p2 = nb.buildBilingualJsonPrompt({
            origin: 'HCMC',
            destination: 'Da Nang',
            departDate: '2027-02-06',
            returnDate: '2027-02-10',
            days: 5,
            adults: 2,
            children: 0,
            scope,
            lang: 'en'
        });
        assert.match(p2, /```json/);
        assert.match(p2, /verifiedSource/);
    }
});

test('validateAndSanitizeNotebookJson extracts fenced JSON, filters bad records & reports counts', async () => {
    const { validateAndSanitizeNotebookJson, extractJsonText } = await loadTsBundle(`
        export { validateAndSanitizeNotebookJson, extractJsonText } from './src/features/notebook-bridge/domain/notebook-json.validator';
    `);

    const fenced = [
        'Here is your verified output:',
        '```json',
        JSON.stringify({
            flights: [
                { airline: 'Vietnam Airlines', flightNumber: 'VN118', departureTime: '08:15', route: 'SGN → DAD', estimatedPriceVnd: 1550000, verifiedSource: 'VN' },
                { airline: '', departureTime: '09:00' }
            ],
            hotels: [
                { name: { vi: 'Sala Beach', en: 'Sala Beach Hotel' }, lat: 16.06, lng: 108.24, imageUrl: 'https://upload.wikimedia.org/test.jpg', estimatedNightlyVnd: 1850000, verifiedSource: 'Booking' },
                { name: { vi: 'Bad Image', en: 'Bad Image Hotel' }, lat: 999, lng: 108.2, imageUrl: 'javascript:alert(1)' }
            ],
            foods: [
                { name: { vi: 'Mì Quảng Bà Mua', en: 'Mi Quang Ba Mua' }, subCategory: 'specialty', lat: 16.069, lng: 108.221, priceVnd: 65000, openingHours: '06:30-21:30', verifiedSource: 'Michelin' }
            ],
            activities: [
                { name: { vi: 'Bảo tàng Chăm', en: 'Cham Museum' }, subCategory: 'culture', lat: 16.060, lng: 108.223, priceVnd: 60000, verifiedSource: 'Wiki' }
            ]
        }),
        '```',
        'Hope this helps!'
    ].join('\n');

    const extracted = extractJsonText(fenced);
    assert.equal(extracted.hasStrippedFence, true);
    const report = validateAndSanitizeNotebookJson(fenced, 'all');
    assert.equal(report.isValid, true);
    assert.equal(report.hasStrippedFence, true);
    assert.equal(report.counts.flights, 1);
    assert.equal(report.counts.hotels, 2);
    assert.equal(report.counts.foods, 1);
    assert.equal(report.counts.activities, 1);
    assert.equal(report.counts.skippedCount, 1);
    assert.equal(report.bundle.hotels[1].hasValidCoords, false);
    assert.equal(report.bundle.hotels[1].hasValidImage, false);

    // Single-step bare array
    const bareArr = JSON.stringify([
        { name: { vi: 'Cà phê Muối', en: 'Salt Coffee' }, subCategory: 'cafe', lat: 16.06, lng: 108.22, priceVnd: 35000 }
    ]);
    const foodReport = validateAndSanitizeNotebookJson(bareArr, 'foods');
    assert.equal(foodReport.isValid, true);
    assert.equal(foodReport.counts.foods, 1);

    // Broken JSON
    const broken = validateAndSanitizeNotebookJson('{not valid json', 'all');
    assert.equal(broken.isValid, false);
    assert.ok(broken.errors.length > 0);

    // imageUrls: string[] deduplication + unsafe URL drop + backward compatibility imageUrl -> imageUrls
    const imgReport = validateAndSanitizeNotebookJson(JSON.stringify({
        hotels: [
            {
                name: { vi: 'KS Đa Ảnh', en: 'Multi Photo Hotel' },
                lat: 16.06,
                lng: 108.24,
                estimatedNightlyVnd: '1,250,000đ',
                imageUrls: [
                    'https://upload.wikimedia.org/photo-1.jpg',
                    'https://upload.wikimedia.org/photo-1.jpg',
                    'javascript:alert(1)',
                    'https://upload.wikimedia.org/photo-2.jpg'
                ],
                imageUrl: 'https://upload.wikimedia.org/photo-2.jpg'
            }
        ],
        foods: [
            {
                name: { vi: 'Quán Đơn Ảnh', en: 'Single Photo Spot' },
                lat: 'not-a-number',
                lng: 108.22,
                priceVnd: '85,000',
                imageUrl: 'https://upload.wikimedia.org/single.jpg'
            },
            {
                name: '',
                priceVnd: 50000
            }
        ]
    }), 'all');
    assert.equal(imgReport.isValid, true);
    assert.deepEqual(imgReport.bundle.hotels[0].imageUrls, [
        'https://upload.wikimedia.org/photo-1.jpg',
        'https://upload.wikimedia.org/photo-2.jpg'
    ]);
    assert.equal(imgReport.bundle.hotels[0].imageUrl, 'https://upload.wikimedia.org/photo-1.jpg');
    assert.equal(imgReport.bundle.hotels[0].estimatedNightlyVnd, 1250000);
    assert.deepEqual(imgReport.bundle.foods[0].imageUrls, ['https://upload.wikimedia.org/single.jpg']);
    assert.equal(imgReport.bundle.foods[0].hasValidCoords, false);
    assert.equal(imgReport.bundle.foods[0].priceVnd, 85000);
    assert.equal(imgReport.counts.skippedCount, 1);
});

test('hydrateNotebookImport skips API when valid, merges & replaces cleanly, preserves bilingual fields', async () => {
    const mod = await loadTsBundle(`
        export { hydrateNotebookImport } from './src/features/notebook-bridge/infrastructure/notebook-hydration.service';
        export { validateAndSanitizeNotebookJson } from './src/features/notebook-bridge/domain/notebook-json.validator';
        export { localizePlanFromCatalog } from './src/services/bilingual-catalog.service';
        export { classifyFoodSubCategory, classifyPlaySubCategory } from './src/features/itinerary/ui/renderers/place-category-picker.renderer';
    `);

    const basePlan = {
        id: 'trip-nb-test',
        mode: 'demo',
        createdAt: '2026-12-01T00:00:00Z',
        request: {
            origin: 'HCMC', destination: 'Da Nang', departDate: '2027-02-06', returnDate: '2027-02-08',
            days: 3, adults: 2, children: 0, flightCabin: 'Economy', flightTime: 'any', directOnly: false,
            flightNotes: '', hotelStars: '4', hotelArea: '', hotelAmenities: '', hotelBudget: '', tripStyle: '', extraNotes: '', lang: 'vi'
        },
        headline: 'Test', summary: 'Test',
        flights: [{ id: 'fl-1', airline: 'Vietnam Airlines', flightNumber: 'VN118', route: 'SGN → DAD', departureTime: '08:15', arrivalTime: '09:45', duration: '1h 30m', stops: 'Bay thẳng', cabin: 'Economy', estimatedPriceVnd: 1500000, badge: '', reason: '', bookingUrl: '#', selected: true }],
        hotels: [],
        places: [
            { id: 'pl-airport', name: 'DAD Airport', category: 'airport', address: 'Da Nang', area: 'Da Nang', lat: 16.05, lng: 108.20, priceVnd: 0, priceNote: '', highlight: '', transportHint: '', durationMin: 30, recommendedPeriod: 'morning', selected: true, day: 1 },
            { id: 'pl-food-old', name: 'Mì Quảng Bà Mua', category: 'food', address: 'Old', area: 'Hai Chau', lat: 16.0694, lng: 108.2212, priceVnd: 60000, priceNote: '60k', highlight: 'Old', transportHint: '', durationMin: 60, recommendedPeriod: 'lunch', selected: true, day: 2, days: [2] }
        ],
        itinerary: [],
        budget: { currency: 'VND', totalVnd: 0, perPersonVnd: 0, items: [] },
        checklist: [],
        sources: [],
        notebookSummary: ''
    };

    const payload = mod.validateAndSanitizeNotebookJson(JSON.stringify({
        foods: [
            {
                id: 'nb-food-1',
                name: { vi: 'Mì Quảng Bà Mua', en: 'Mi Quang Ba Mua' },
                area: { vi: 'Hải Châu', en: 'Hai Chau' },
                address: { vi: '19 Trần Bình Trọng', en: '19 Tran Binh Trong St' },
                description: { vi: 'Đặc sản lâu đời', en: 'Classic local specialty' },
                subCategory: 'specialty',
                lat: 16.0694, lng: 108.2212,
                imageUrl: 'https://upload.wikimedia.org/mi-quang.jpg',
                priceVnd: 65000,
                verifiedSource: 'Michelin & OSM'
            },
            {
                id: 'nb-food-2',
                name: { vi: 'Cà phê Cộng Bạch Đằng', en: 'Cong Caphe Bach Dang' },
                area: { vi: 'Hải Châu', en: 'Hai Chau' },
                address: { vi: '98 Bạch Đằng', en: '98 Bach Dang St' },
                description: { vi: 'Cà phê cốt dừa', en: 'Coconut coffee' },
                subCategory: 'cafe',
                lat: 16.067, lng: 108.225,
                imageUrl: 'https://upload.wikimedia.org/cong.jpg',
                priceVnd: 55000,
                verifiedSource: 'Google Maps'
            }
        ],
        activities: [
            {
                id: 'nb-act-1',
                name: { vi: 'Bảo tàng Chăm', en: 'Museum of Cham Sculpture' },
                area: { vi: 'Hải Châu', en: 'Hai Chau' },
                address: { vi: '02 Đường 2/9', en: '02 2 Thang 9 St' },
                description: { vi: 'Bảo tàng Chăm Pa', en: 'Cham heritage museum' },
                subCategory: 'culture',
                lat: 16.0605, lng: 108.2233,
                imageUrl: 'https://upload.wikimedia.org/cham.jpg',
                priceVnd: 60000,
                verifiedSource: 'Wikipedia'
            }
        ]
    }), 'all');

    let apiCalls = 0;
    const merged = await mod.hydrateNotebookImport(basePlan, payload.bundle, { mode: 'merge', lang: 'vi' }, {
        fallbackCenter: { lat: 16.0544, lng: 108.2222 },
        geocodeFn: async () => { apiCalls++; return { lat: 16.06, lng: 108.22 }; },
        resolveHotelImageFn: async () => { apiCalls++; return ['https://example.com/a.jpg']; }
    });
    assert.equal(apiCalls, 0, 'Must skip geocode/image APIs when coords and imageUrl are already valid');
    assert.equal(merged.summary.skippedApiCount, 3);
    assert.equal(merged.summary.mergedCount, 1);
    assert.equal(merged.summary.addedFoods, 1);
    assert.equal(merged.summary.addedActivities, 1);
    const oldMatched = merged.plan.places.find(p => p.id === 'pl-food-old');
    assert.equal(oldMatched.selected, true, 'Merge must preserve existing selected state');
    assert.deepEqual(oldMatched.days, [2], 'Merge must preserve existing assigned days');
    assert.equal(oldMatched.verifiedSource, 'Michelin & OSM');

    // Bilingual switch VI -> EN works directly from inline bilingual map even with null catalog
    const enPlan = mod.localizePlanFromCatalog(merged.plan, 'en', null);
    assert.equal(enPlan.places.find(p => p.id === 'pl-food-old').name, 'Mi Quang Ba Mua');
    assert.equal(enPlan.places.find(p => p.id === 'nb-act-1').name, 'Museum of Cham Sculpture');
    assert.equal(enPlan.places.find(p => p.id === 'nb-act-1').verifiedSource, 'Wikipedia');

    // Replace mode keeps airport and replaces foods only when activities absent
    const foodOnly = mod.validateAndSanitizeNotebookJson(JSON.stringify({
        foods: [{ id: 'f-new', name: { vi: 'Bánh xèo Bà Dưỡng', en: 'Ba Duong Pancake' }, lat: 16.058, lng: 108.212, imageUrl: 'https://upload.wikimedia.org/bx.jpg', priceVnd: 70000 }]
    }), 'foods');
    const replaced = await mod.hydrateNotebookImport(merged.plan, foodOnly.bundle, { mode: 'replace', lang: 'vi' }, {
        fallbackCenter: { lat: 16.0544, lng: 108.2222 }
    });
    assert.ok(replaced.plan.places.some(p => p.category === 'airport'), 'Replace must preserve airport');
    assert.ok(replaced.plan.places.some(p => p.category === 'play'), 'Replace must preserve untouched category');
    assert.equal(replaced.plan.places.filter(p => p.category === 'food').length, 1);

    // Sub-category classification
    assert.equal(mod.classifyFoodSubCategory({ name: 'Cà phê Muối Huế', highlight: '', signatureItems: [] }), 'cafe');
    assert.equal(mod.classifyFoodSubCategory({ name: 'Mì Quảng gia truyền', highlight: 'Đặc sản', signatureItems: [] }), 'specialty');
    assert.equal(mod.classifyPlaySubCategory({ name: 'Bảo tàng Mỹ thuật', highlight: '', signatureItems: [] }), 'culture');
    assert.equal(mod.classifyPlaySubCategory({ name: 'Công viên giải trí', highlight: 'Show', signatureItems: [] }), 'entertainment');
});

test('import guards block oversized (>2MB), non-.json, binary payloads & cap record counts', async () => {
    const mod = await loadTsBundle(`
        export {
            MAX_IMPORT_FILE_BYTES,
            MAX_IMPORT_JSON_CHARS,
            MAX_IMPORT_PLACES,
            MAX_IMPORT_FLIGHTS,
            MAX_IMPORT_HOTELS,
            validateImportFileMeta,
            hasBinaryContent
        } from './src/features/notebook-bridge/domain/notebook-import-guards.helper';
        export { validateAndSanitizeNotebookJson } from './src/features/notebook-bridge/domain/notebook-json.validator';
    `);

    assert.equal(mod.MAX_IMPORT_FILE_BYTES, 2 * 1024 * 1024);
    assert.equal(mod.MAX_IMPORT_JSON_CHARS, 2_000_000);

    assert.equal(mod.validateImportFileMeta({ name: 'trip.json', size: 1024, type: 'application/json' }).isValid, true);
    assert.equal(mod.validateImportFileMeta({ name: 'trip.json', size: mod.MAX_IMPORT_FILE_BYTES + 1, type: 'application/json' }).errorKey, 'nb.errFileTooLarge');
    assert.equal(mod.validateImportFileMeta({ name: 'notes.txt', size: 100, type: 'text/plain' }).errorKey, 'nb.errInvalidFileType');
    assert.equal(mod.validateImportFileMeta({ name: 'photo.json', size: 100, type: 'image/png' }).errorKey, 'nb.errInvalidFileType');
    assert.equal(mod.validateImportFileMeta({ name: 'bin.json', size: 100, type: 'application/octet-stream' }).errorKey, 'nb.errInvalidFileType');
    assert.equal(mod.hasBinaryContent('{"ok":true}'), false);
    assert.equal(mod.hasBinaryContent('{"bad":"\u0000"}'), true);

    const tooBigStr = 'a'.repeat(mod.MAX_IMPORT_JSON_CHARS + 10);
    const tooBigRes = mod.validateAndSanitizeNotebookJson(tooBigStr, 'all');
    assert.equal(tooBigRes.isValid, false);
    assert.match(tooBigRes.errors[0], /2,000,000/);

    const binRes = mod.validateAndSanitizeNotebookJson('{"a":"\u0000"}', 'all');
    assert.equal(binRes.isValid, false);
    assert.match(binRes.errors[0], /Binary/i);

    const hugePayload = {
        flights: Array.from({ length: 65 }, (_, i) => ({ airline: 'VN', flightNumber: `VN${i}`, departureTime: '08:00' })),
        hotels: Array.from({ length: 60 }, (_, i) => ({ name: { vi: `Hotel ${i}`, en: `Hotel ${i}` }, lat: 16.06, lng: 108.24 })),
        foods: Array.from({ length: 120 }, (_, i) => ({ name: { vi: `Food ${i}`, en: `Food ${i}` }, lat: 16.06, lng: 108.22 })),
        activities: Array.from({ length: 110 }, (_, i) => ({ name: { vi: `Act ${i}`, en: `Act ${i}` }, lat: 16.07, lng: 108.23 }))
    };
    const capped = mod.validateAndSanitizeNotebookJson(JSON.stringify(hugePayload), 'all');
    assert.equal(capped.isValid, true);
    assert.equal(capped.counts.flights, mod.MAX_IMPORT_FLIGHTS);
    assert.equal(capped.counts.hotels, mod.MAX_IMPORT_HOTELS);
    assert.equal(capped.counts.foods + capped.counts.activities, mod.MAX_IMPORT_PLACES);
    assert.equal(capped.counts.skippedCount, (65 - 50) + (60 - 50) + (230 - 200));
});

test('NotebookLM supports food_play scope, detail levels, WebP rules, fill_missing mode & granular progress/abort', async () => {
    const mod = await loadTsBundle(`
        export { buildResearchPrompt, buildBilingualJsonPrompt, buildSampleJsonSchema } from './src/features/notebook-bridge/domain/notebook-prompt.helper';
        export { validateAndSanitizeNotebookJson } from './src/features/notebook-bridge/domain/notebook-json.validator';
        export { hydrateNotebookImport } from './src/features/notebook-bridge/infrastructure/notebook-hydration.service';
    `);

    const p1 = mod.buildResearchPrompt({
        origin: 'HCMC', destination: 'Da Nang', departDate: '2027-02-06', returnDate: '2027-02-10',
        days: 5, adults: 2, children: 0, scope: 'food_play', detailLevel: 'budget', lang: 'vi'
    });
    assert.match(p1, /\.webp/);
    assert.match(p1, /\.avif/);
    assert.match(p1, /640px/);
    assert.match(p1, /Budget|TIẾT KIỆM/i);

    const p2 = mod.buildBilingualJsonPrompt({
        origin: 'HCMC', destination: 'Da Nang', departDate: '2027-02-06', returnDate: '2027-02-10',
        days: 5, adults: 2, children: 0, scope: 'food_play', detailLevel: 'lite', lang: 'en'
    });
    assert.match(p2, /LITE mode/i);
    assert.match(p2, /iiurlwidth=640/);

    const sampleFoodPlay = JSON.parse(mod.buildSampleJsonSchema('food_play'));
    assert.ok(Array.isArray(sampleFoodPlay.foods) && Array.isArray(sampleFoodPlay.activities));
    assert.equal(sampleFoodPlay.flights, undefined);

    const basePlan = {
        id: 'trip-fill', mode: 'demo', createdAt: '2026-12-01T00:00:00Z',
        request: { origin: 'HCMC', destination: 'Da Nang', departDate: '2027-02-06', returnDate: '2027-02-08', days: 3, adults: 2, children: 0, flightCabin: 'Economy', flightTime: 'any', directOnly: false, flightNotes: '', hotelStars: '4', hotelArea: '', hotelAmenities: '', hotelBudget: '', tripStyle: '', extraNotes: '', lang: 'vi' },
        headline: 'Fill Test', summary: 'Fill Test', flights: [], hotels: [],
        places: [
            { id: 'pl-1', name: 'Mì Quảng Bà Mua', category: 'food', address: 'Keep Addr', area: 'Hai Chau', lat: 0, lng: 0, priceVnd: 55000, priceNote: '55k', highlight: 'Keep Highlight', transportHint: '', durationMin: 60, recommendedPeriod: 'lunch', selected: true, day: 1, days: [1] }
        ],
        itinerary: [], budget: { currency: 'VND', totalVnd: 0, perPersonVnd: 0, items: [] }, checklist: [], sources: [], notebookSummary: ''
    };
    const bundle = mod.validateAndSanitizeNotebookJson(JSON.stringify({
        foods: [
            { name: { vi: 'Mì Quảng Bà Mua', en: 'Mi Quang Ba Mua' }, lat: 16.0694, lng: 108.2212, imageUrl: 'https://upload.wikimedia.org/mi-quang.webp', priceVnd: 99000 },
            { name: { vi: 'Quán Mới Không Thêm', en: 'Ignored New Spot' }, lat: 16.07, lng: 108.22, imageUrl: 'https://upload.wikimedia.org/new.webp', priceVnd: 40000 }
        ]
    }), 'food_play').bundle;

    const progressEvents = [];
    const filled = await mod.hydrateNotebookImport(basePlan, bundle, {
        mode: 'fill_missing',
        lang: 'vi',
        onProgress: ev => progressEvents.push(ev)
    }, { fallbackCenter: { lat: 16.0544, lng: 108.2222 } });

    assert.equal(filled.plan.places.length, 1, 'fill_missing must not add new records');
    assert.equal(filled.plan.places[0].priceVnd, 55000, 'fill_missing must preserve existing price');
    assert.equal(filled.plan.places[0].address, 'Keep Addr', 'fill_missing must preserve existing address');
    assert.equal(filled.plan.places[0].imageUrl, 'https://upload.wikimedia.org/mi-quang.webp');
    assert.equal(filled.plan.places[0].lat, 16.0694);
    assert.equal(filled.summary.mergedCount, 1);
    assert.ok(progressEvents.length >= 2);
    assert.equal(progressEvents[progressEvents.length - 1].percent, 100);
    assert.equal(progressEvents[progressEvents.length - 1].totalCount, 2);
    assert.equal(progressEvents[progressEvents.length - 1].groups.foods.total, 2);

    const ctrl = new AbortController();
    ctrl.abort();
    const abortedRes = await mod.hydrateNotebookImport(basePlan, bundle, {
        mode: 'merge',
        lang: 'vi',
        signal: ctrl.signal,
        onProgress: ev => progressEvents.push(ev)
    }, { fallbackCenter: { lat: 16.0544, lng: 108.2222 } });
    assert.equal(abortedRes.summary.addedFoods, 0);
    assert.equal(progressEvents[progressEvents.length - 1].stage, 'cancelled');
});
