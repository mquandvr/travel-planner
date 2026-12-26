'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');

let catalog;
let renderer;
let core;

test.before(async () => {
    catalog = await loadTsModule(path.join(ROOT, 'src/features/trip-form/domain/city-catalog.ts'));
    renderer = await loadTsModule(path.join(ROOT, 'src/features/trip-form/ui/city-combobox.renderer.ts'));
    core = await loadTsModule(path.join(ROOT, 'src/core/index.ts'));
});

test.afterEach(() => {
    if (core) core.setLanguage('vi');
});

test('catalog includes all 22 Vietnam airports, 7 non-airport gems, and 42 international cities across 4 regions', () => {
    const expectedVnAirports = [
        'SGN', 'HAN', 'DAD', 'PQC', 'CXR', 'DLI', 'HPH', 'VCA', 'HUI', 'VII', 'VDO',
        'VCS', 'BMV', 'TBB', 'UIH', 'PXU', 'VCL', 'VDH', 'DIN', 'CAH', 'VKG', 'THD'
    ];
    const domesticAirports = catalog.CITY_CATALOG.filter(c => c.region === 'domestic' && c.hasAirport);
    assert.equal(domesticAirports.length, 22);
    for (const code of expectedVnAirports) {
        const hit = domesticAirports.find(c => c.iata === code);
        assert.ok(hit, `Missing Vietnam airport ${code}`);
        assert.ok(hit.airportVi.length > 0 && hit.airportEn.length > 0);
    }

    const noAirportDomestic = catalog.CITY_CATALOG.filter(c => c.region === 'domestic' && !c.hasAirport);
    assert.equal(noAirportDomestic.length, 7);
    for (const name of ['Sa Pa', 'Ninh Bình', 'Mũi Né (Phan Thiết)', 'Vũng Tàu', 'Hội An', 'Hà Giang', 'Mộc Châu']) {
        const hit = noAirportDomestic.find(c => c.vi === name);
        assert.ok(hit, `Missing non-airport domestic destination ${name}`);
        assert.equal(hit.hasAirport, false);
        assert.ok(hit.nearestAirportIata);
    }

    const eastAsia = catalog.CITY_CATALOG.filter(c => c.region === 'east-asia');
    const seAsia = catalog.CITY_CATALOG.filter(c => c.region === 'southeast-asia');
    const global = catalog.CITY_CATALOG.filter(c => c.region === 'global');
    assert.equal(eastAsia.length, 18);
    assert.equal(seAsia.length, 13);
    assert.equal(global.length, 11);
    assert.equal(catalog.CITY_CATALOG.length, 71);

    // Multi-airport secondary IATA checks
    assert.deepEqual(catalog.findCityEntry('PVG').altIatas, ['SHA']);
    assert.deepEqual(catalog.findCityEntry('NRT').altIatas, ['HND']);
    assert.deepEqual(catalog.findCityEntry('BKK').altIatas, ['DMK']);
});

test('normalizeCityText, bilingual accessors, and formatCityCodeBadge cover all branches', () => {
    assert.equal(catalog.normalizeCityText('  Đà   Nẵng  '), 'da nang');
    assert.equal(catalog.normalizeCityText('TP. Hồ Chí Minh'), 'tp. ho chi minh');
    assert.equal(catalog.normalizeCityText(''), '');
    assert.equal(catalog.normalizeCityText(null), '');

    const shanghai = catalog.findCityEntry('PVG');
    const sgn = catalog.findCityEntry('SGN');
    const sapa = catalog.findCityEntry('Sa Pa');

    assert.equal(catalog.getCityLabel(shanghai, 'vi'), 'Thượng Hải');
    assert.equal(catalog.getCityLabel(shanghai, 'en'), 'Shanghai');
    assert.equal(catalog.getCityCountry(shanghai, 'vi'), 'Trung Quốc');
    assert.equal(catalog.getCityCountry(shanghai, 'en'), 'China');
    assert.equal(catalog.getCityAirport(shanghai, 'vi'), 'Phố Đông · Hồng Kiều');
    assert.equal(catalog.getCityAirport(shanghai, 'en'), 'Pudong · Hongqiao');

    assert.equal(catalog.formatCityCodeBadge(shanghai), 'PVG/SHA');
    assert.equal(catalog.formatCityCodeBadge(sgn), 'SGN');
    assert.equal(catalog.formatCityCodeBadge(sapa), '~HAN');
});

test('searchCities ranks IATA, alt IATA, accented/unaccented names, airports, countries, and multi-token queries', () => {
    // Primary & secondary IATA exact matches rank #1
    assert.equal(catalog.searchCities('SGN')[0].iata, 'SGN');
    assert.equal(catalog.searchCities('PVG')[0].iata, 'PVG');
    assert.equal(catalog.searchCities('SHA')[0].iata, 'PVG');
    assert.equal(catalog.searchCities('HND')[0].iata, 'NRT');
    assert.equal(catalog.searchCities('DMK')[0].iata, 'BKK');
    assert.equal(catalog.searchCities('HAN')[0].vi, 'Hà Nội');
    assert.equal(catalog.searchCities('THD')[0].vi, 'Thanh Hóa');
    assert.equal(catalog.searchCities('DIN')[0].vi, 'Điện Biên Phủ');

    // Exact VI/EN names, aliases, IATA prefix, name prefix, airport name, substring, country, multi-token
    assert.equal(catalog.searchCities('Đà Nẵng')[0].iata, 'DAD');
    assert.equal(catalog.searchCities('Ho Chi Minh City')[0].iata, 'SGN');
    assert.equal(catalog.searchCities('sai gon')[0].iata, 'SGN');
    assert.equal(catalog.searchCities('pv')[0].iata, 'PVG');
    assert.equal(catalog.searchCities('frank')[0].iata, 'FRA');
    assert.equal(catalog.searchCities('Tân Sơn Nhất')[0].iata, 'SGN');
    assert.equal(catalog.searchCities('tan son nhat')[0].iata, 'SGN');
    assert.equal(catalog.searchCities('Phố Đông')[0].iata, 'PVG');
    assert.equal(catalog.searchCities('Changi Airport')[0].iata, 'SIN');
    assert.equal(catalog.searchCities('Sân bay Thọ Xuân')[0].iata, 'THD');
    assert.ok(catalog.searchCities('angkor').some(c => c.iata === 'SAI'));
    assert.ok(catalog.searchCities('nhat ban').some(c => c.iata === 'NRT'));
    assert.ok(catalog.searchCities('Turkey').some(c => c.iata === 'IST'));
    assert.ok(catalog.searchCities('china pudong').some(c => c.iata === 'PVG'));
    assert.ok(catalog.searchCities('viet nam phong nha').some(c => c.iata === 'VDH'));
    assert.equal(catalog.searchCities('atlantis-999').length, 0);

    // Limit handling & balanced default distribution across all 4 regions
    assert.equal(catalog.searchCities('').length, 71);
    assert.equal(catalog.searchCities('', 100).length, 71);
    const limitedEmpty = catalog.searchCities('', 36);
    assert.equal(limitedEmpty.length, 36);
    assert.equal(new Set(limitedEmpty.map(c => c.region)).size, 4);
    assert.equal(catalog.searchCities('viet nam', 10).length, 10);
});

test('filterCitiesForDropdown enforces 30-40 cap with hasMore hint and findCityEntry/resolveValidCity cover all branches', () => {
    const defRes = catalog.filterCitiesForDropdown('');
    assert.equal(defRes.items.length, catalog.DEFAULT_DROPDOWN_LIMIT);
    assert.equal(defRes.totalMatches, 71);
    assert.equal(defRes.hasMore, true);
    assert.equal(new Set(defRes.items.map(c => c.region)).size, 4);

    const cappedQuery = catalog.filterCitiesForDropdown('a', 12);
    assert.equal(cappedQuery.items.length, 12);
    assert.ok(cappedQuery.totalMatches > 12);
    assert.equal(cappedQuery.hasMore, true);

    const narrowQuery = catalog.filterCitiesForDropdown('istanbul');
    assert.equal(narrowQuery.items.length, 1);
    assert.equal(narrowQuery.items[0].iata, 'IST');
    assert.equal(narrowQuery.hasMore, false);

    // findCityEntry exact & partial & null
    assert.equal(catalog.findCityEntry(''), null);
    assert.equal(catalog.findCityEntry('unknown-city-xyz'), null);
    assert.equal(catalog.findCityEntry('SHA').iata, 'PVG');
    assert.equal(catalog.findCityEntry('HAN').vi, 'Hà Nội');
    assert.equal(catalog.findCityEntry('Sân bay Thọ Xuân').iata, 'THD');
    assert.equal(catalog.findCityEntry('Heathrow Airport').iata, 'LHR');
    assert.equal(catalog.findCityEntry('hoian').vi, 'Hội An');
    assert.equal(catalog.findCityEntry('fansipan').vi, 'Sa Pa');
    assert.equal(catalog.findCityEntry('Đà N').iata, 'DAD');
    assert.equal(catalog.findCityEntry('Shangh').iata, 'PVG');

    // resolveValidCity
    assert.equal(catalog.resolveValidCity('SHA', 'Fallback', 'vi'), 'Thượng Hải');
    assert.equal(catalog.resolveValidCity('SHA', 'Fallback', 'en'), 'Shanghai');
    assert.equal(catalog.resolveValidCity('Custom Town', 'Fallback', 'vi'), 'Custom Town');
    assert.equal(catalog.resolveValidCity('x', 'Fallback', 'vi'), 'Fallback');
    assert.equal(catalog.resolveValidCity(null, 'Fallback', 'vi'), 'Fallback');
});

test('suggestTransportForRoute distinguishes direct airports, unknown cities, rail-friendly & road-only no-airport spots', () => {
    const direct = catalog.suggestTransportForRoute('TP. Hồ Chí Minh', 'Thượng Hải');
    assert.equal(direct.primaryMode, 'flight');
    assert.equal(direct.hasDirectAirport, true);
    assert.equal(direct.nearestOriginIata, 'SGN');
    assert.equal(direct.nearestDestIata, 'PVG');

    const unknown = catalog.suggestTransportForRoute('Atlantis', 'Narnia');
    assert.equal(unknown.primaryMode, 'flight');
    assert.equal(unknown.hasDirectAirport, true);
    assert.equal(unknown.nearestOriginIata, '');
    assert.equal(unknown.nearestDestIata, '');

    const toMuiNe = catalog.suggestTransportForRoute('TP. Hồ Chí Minh', 'Mũi Né');
    assert.equal(toMuiNe.primaryMode, 'train');
    assert.equal(toMuiNe.hasDirectAirport, false);
    assert.equal(toMuiNe.nearestDestIata, 'SGN');

    const toHaGiang = catalog.suggestTransportForRoute('Hà Nội', 'Hà Giang');
    assert.equal(toHaGiang.primaryMode, 'road');
    assert.equal(toHaGiang.hasDirectAirport, false);
    assert.equal(toHaGiang.nearestDestIata, 'HAN');

    const fromMocChau = catalog.suggestTransportForRoute('Mộc Châu', 'Đà Nẵng');
    assert.equal(fromMocChau.primaryMode, 'road');
    assert.equal(fromMocChau.hasDirectAirport, false);
    assert.equal(fromMocChau.nearestOriginIata, 'HAN');
});

test('city-combobox.renderer renders grouped VI/EN dropdowns, road pills, filter hint, and empty states', () => {
    // flattenGroupedCities restores region order
    const mixed = [
        catalog.findCityEntry('CDG'),
        catalog.findCityEntry('SIN'),
        catalog.findCityEntry('SGN'),
        catalog.findCityEntry('NRT')
    ];
    assert.deepEqual(
        renderer.flattenGroupedCities(mixed).map(c => c.iata),
        ['SGN', 'NRT', 'SIN', 'CDG']
    );

    // renderCityCombobox: airport, road hub, and empty
    const htmlAirport = renderer.renderCityCombobox({
        id: 'tp-dest', name: 'destination', label: 'Nơi đến', value: 'Thượng Hải', placeholder: 'Chọn...'
    });
    assert.ok(htmlAirport.includes('name="destination"'));
    assert.ok(htmlAirport.includes('>PVG/SHA<'));
    assert.equal(htmlAirport.includes('is-road'), false);

    const htmlRoad = renderer.renderCityCombobox({
        id: 'tp-dest', label: 'Nơi đến', value: 'Sa Pa', placeholder: 'Chọn...'
    });
    assert.equal(htmlRoad.includes('name="'), false);
    assert.ok(htmlRoad.includes('is-road'));
    assert.ok(htmlRoad.includes('>~HAN<'));

    const htmlEmpty = renderer.renderCityCombobox({
        id: 'tp-origin', label: 'Nơi đi', value: '', placeholder: 'Chọn...'
    });
    assert.ok(htmlEmpty.includes('data-city-iata hidden'));

    // renderCityDropdownMarkup: empty
    core.setLanguage('vi');
    const emptyMarkup = renderer.renderCityDropdownMarkup({ items: [], totalMatches: 0, hasMore: false }, '', 0);
    assert.ok(emptyMarkup.includes('tp-city-empty'));

    // Default VI dropdown (all 4 group labels + hint)
    const defaultRes = catalog.filterCitiesForDropdown('');
    const viMarkup = renderer.renderCityDropdownMarkup(defaultRes, 'TP. Hồ Chí Minh', 0);
    assert.ok(viMarkup.includes('Nội địa Việt Nam'));
    assert.ok(viMarkup.includes('Đông Bắc Á'));
    assert.ok(viMarkup.includes('Đông Nam Á'));
    assert.ok(viMarkup.includes('Châu Âu – Úc – Mỹ'));
    assert.ok(viMarkup.includes('tp-city-hint'));
    assert.ok(viMarkup.includes('36/71'));
    assert.ok(viMarkup.includes('is-selected'));
    assert.ok(viMarkup.includes('is-active'));

    // EN dropdown with road destination (no hint when hasMore is false)
    core.setLanguage('en');
    const sapaRes = catalog.filterCitiesForDropdown('sa pa');
    const enRoadMarkup = renderer.renderCityDropdownMarkup(sapaRes, '', 0, 'en');
    assert.ok(enRoadMarkup.includes('Domestic Vietnam'));
    assert.ok(enRoadMarkup.includes('Rail/Road · near HAN'));
    assert.ok(enRoadMarkup.includes('data-city-road="1"'));
    assert.equal(enRoadMarkup.includes('tp-city-hint'), false);
});
