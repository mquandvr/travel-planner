'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const esbuild = require('esbuild');
const { buildDemoHotels } = require('../../server/demo-hotels');

function loadTs(relPath) {
    const abs = path.join(__dirname, '..', '..', relPath);
    const out = esbuild.buildSync({
        entryPoints: [abs],
        bundle: true,
        write: false,
        format: 'cjs',
        platform: 'node'
    });
    const mod = { exports: {} };
    const fn = new Function('exports', 'require', 'module', out.outputFiles[0].text);
    fn(mod.exports, require, mod);
    return mod.exports;
}

const hotelsUi = loadTs('src/features/itinerary/ui/itinerary-hotels.renderer.ts');

test('buildDemoHotels returns 6 Trip.com-style options with real local images, amenities, breakdown, and reviews', () => {
    const hotels = buildDemoHotels({
        destination: 'Đà Nẵng',
        departDate: '2026-12-22',
        returnDate: '2026-12-25',
        lang: 'vi'
    }, 3, 1);

    assert.equal(hotels.length, 12);
    for (const h of hotels) {
        assert.ok(h.imageUrl && h.imageUrl.startsWith('assets/hotels/'));
        assert.ok(Array.isArray(h.images) && h.images.length >= 4, `Expected >=4 photos for ${h.name}`);
        for (const imgRel of h.images) {
            const imgPath = path.join(__dirname, '..', '..', 'src', imgRel);
            assert.ok(fs.existsSync(imgPath), `Missing image asset: ${imgPath}`);
        }
        assert.ok(Array.isArray(h.amenities) && h.amenities.length >= 6);
        assert.ok(h.ratingsBreakdown && h.ratingsBreakdown.location > 8);
        assert.ok(Array.isArray(h.reviews) && h.reviews.length >= 2);
        assert.equal(typeof h.hasBidet, 'boolean');
        assert.ok(Boolean(h.bidetNote));
        assert.ok(h.bookingUrl.includes('trip.com/hotels'));
    }
});

test('filterAndSortHotels filters by star rating, perks, and sorts by price or rating', () => {
    const hotels = buildDemoHotels({
        destination: 'Đà Nẵng',
        departDate: '2026-12-22',
        returnDate: '2026-12-25',
        lang: 'en'
    }, 3, 1);

    const fiveStar = hotelsUi.filterAndSortHotels(hotels, { star: '5', quick: 'all', sort: 'recommended' });
    assert.ok(fiveStar.length >= 2);
    assert.ok(fiveStar.every(h => h.stars === '5★'));

    const beachOnly = hotelsUi.filterAndSortHotels(hotels, { star: 'all', quick: 'beach', sort: 'priceAsc' });
    assert.ok(beachOnly.length >= 3);
    assert.ok(beachOnly.every(h => h.nearBeach));
    for (let i = 1; i < beachOnly.length; i++) {
        assert.ok(beachOnly[i].estimatedNightlyVnd >= beachOnly[i - 1].estimatedNightlyVnd);
    }

    const topRated = hotelsUi.filterAndSortHotels(hotels, { star: 'all', quick: 'all', sort: 'ratingDesc' });
    assert.equal(topRated[0].rating, '9.4 / 10');

    const withBidet = hotelsUi.filterAndSortHotels(hotels, { star: 'all', quick: 'bidet', sort: 'recommended' });
    assert.ok(withBidet.length >= 1 && withBidet.length < hotels.length);
    assert.ok(withBidet.every(h => h.hasBidet === true));

    const under1500 = hotelsUi.filterAndSortHotels(hotels, { star: 'all', quick: 'under1500', sort: 'priceAsc' });
    assert.ok(under1500.length >= 3);
    assert.ok(under1500.every(h => h.estimatedNightlyVnd <= 1500000));

    const searched = hotelsUi.filterAndSortHotels(hotels, { star: 'all', quick: 'all', sort: 'recommended', query: 'hilton' });
    assert.equal(searched.length, 1);

    const html = hotelsUi.renderHotelsSection({ hotels, request: { adults: 2, children: 0 }, itinerary: [], budget: {}, flights: [], places: [] }, { star: 'all', quick: 'all', sort: 'recommended' });
    assert.ok(html.includes('tp-hotel-aside-amenities'));
    assert.ok(!html.includes('tp-hotel-amenities-block'));

    const perPersonHtml = hotelsUi.renderHotelsSection(
        { hotels: [hotels[0]], request: { adults: 2, children: 0 }, itinerary: [], budget: {}, flights: [], places: [] },
        { star: 'all', quick: 'all', sort: 'recommended' },
        {},
        1,
        false,
        null,
        false,
        'perPerson'
    );
    assert.ok(perPersonHtml.includes('1.100.000') || perPersonHtml.includes('600.000') || perPersonHtml.includes('/ người'));
});
