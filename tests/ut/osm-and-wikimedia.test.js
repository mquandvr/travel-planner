'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

let osmSvc;
let wikiImg;
let formHelper;
let formValidator;
test.before(async () => {
    const r = rel => loadTsModule(path.resolve(__dirname, '../..', rel));
    [osmSvc, wikiImg, formHelper, formValidator] = await Promise.all([
        r('src/features/itinerary/infrastructure/osm-destination.service.ts'),
        r('src/features/hotel/infrastructure/hotel-wikimedia-image.helper.ts'),
        r('src/features/trip-form/ui/trip-form.helper.ts'),
        r('src/features/trip-form/domain/trip-form.validator.ts')
    ]);
});

function jsonRes(body, ok = true, status = 200) {
    return {
        ok,
        status,
        json: async () => body,
        text: async () => JSON.stringify(body)
    };
}

test('trip-form renders city comboboxes for origin & destination and disables submit when empty', () => {
    const emptyReq = formValidator.createDefaultTripRequest('vi');
    assert.equal(emptyReq.origin, '');
    assert.equal(emptyReq.destination, '');
    const cal = { open: false, picking: 'depart', viewYear: 2026, viewMonth: 5 };
    const htmlEmpty = formHelper.buildTripFormMarkup(emptyReq, cal);
    assert.ok(htmlEmpty.includes('data-city-combo="tp-origin"'));
    assert.ok(htmlEmpty.includes('data-city-combo="tp-destination"'));
    assert.ok(htmlEmpty.includes('id="btn-submit-trip" disabled'));

    const filledReq = { ...emptyReq, origin: 'TP. Hồ Chí Minh', destination: 'Đà Nẵng' };
    const htmlFilled = formHelper.buildTripFormMarkup(filledReq, cal);
    assert.ok(htmlFilled.includes('id="btn-submit-trip">'));
    assert.ok(htmlFilled.includes('SGN'));
    assert.ok(htmlFilled.includes('DAD'));
});

test('osm-destination.service builds nwr(around:...) + out center 40 query and falls back to kumi.systems', async () => {
    osmSvc.clearOsmDestinationCache();
    const q = osmSvc.buildDestinationOverpassQuery(16.0544, 108.2222, 4500);
    assert.match(q, /nwr\(around:4500,16\.05440,108\.22220\)\["amenity"~"\^\(restaurant\|cafe\|fast_food\)\$"\]/);
    assert.match(q, /nwr\(around:4500,16\.05440,108\.22220\)\["tourism"~"\^\(attraction\|museum\|viewpoint\|theme_park\|gallery\)\$"\]/);
    assert.match(q, /nwr\(around:4500,16\.05440,108\.22220\)\["tourism"~"\^\(hotel\|resort\|guest_house\|hostel\)\$"\]/);
    assert.match(q, /out center 40;/);

    const calls = [];
    const mockFetch = async (url) => {
        calls.push(url);
        if (url.includes('nominatim.openstreetmap.org')) {
            return jsonRes([{ lat: '16.0544', lon: '108.2222', display_name: 'Da Nang, Vietnam' }]);
        }
        if (url.includes('overpass-api.de')) {
            return jsonRes({}, false, 504);
        }
        if (url.includes('overpass.kumi.systems')) {
            return jsonRes({
                elements: [
                    { id: 1, type: 'node', lat: 16.06, lon: 108.22, tags: { name: 'Bánh Mì Bà Lan', amenity: 'restaurant' } },
                    { id: 2, type: 'way', center: { lat: 16.07, lon: 108.23 }, tags: { name: 'Bảo tàng Chăm', tourism: 'museum' } },
                    { id: 3, type: 'node', lat: 16.05, lon: 108.24, tags: { name: 'Sala Danang Beach Hotel', tourism: 'hotel', stars: '4', wikimedia_commons: 'File:Sala_Danang.jpg' } }
                ]
            });
        }
        return jsonRes({}, false, 404);
    };

    const res = await osmSvc.fetchDestinationPlacesOverpass('Đà Nẵng', {
        lang: 'vi',
        days: 3,
        fetchFn: mockFetch,
        nowFn: () => 1700000000000
    });
    assert.equal(res.isOk, true);
    assert.equal(res.source, 'overpass');
    assert.equal(res.places.length, 2);
    assert.equal(res.places[0].category, 'food');
    assert.equal(res.places[1].category, 'play');
    assert.equal(res.hotels.length, 1);
    assert.equal(res.hotels[0].name, 'Sala Danang Beach Hotel');
    assert.equal(res.osmTagsByHotelId[res.hotels[0].id].wikimedia_commons, 'File:Sala_Danang.jpg');
    assert.ok(calls.some(u => u.includes('overpass-api.de')));
    assert.ok(calls.some(u => u.includes('overpass.kumi.systems')));

    // Second call within 24h hits cache without extra network requests
    const prevCount = calls.length;
    const cached = await osmSvc.fetchDestinationPlacesOverpass('Đà Nẵng', {
        lang: 'vi',
        days: 3,
        fetchFn: mockFetch,
        nowFn: () => 1700000000000 + 3600_000
    });
    assert.equal(cached.isOk, true);
    assert.equal(cached.source, 'cache');
    assert.equal(calls.length, prevCount);
});

test('osm-destination.service debounces Nominatim queries and falls back to local data on failure', async () => {
    osmSvc.clearOsmDestinationCache();
    let nomCalls = 0;
    const mockFetch = async () => {
        nomCalls++;
        return jsonRes([{ lat: '21.0285', lon: '105.8542', display_name: 'Hanoi, Vietnam' }]);
    };

    const p1 = osmSvc.debouncedGeocodeDestination('Ha', { debounceMs: 30, fetchFn: mockFetch, nowFn: () => 1700005000000 });
    const p2 = osmSvc.debouncedGeocodeDestination('Hanoi', { debounceMs: 30, fetchFn: mockFetch, nowFn: () => 1700005000000 });
    const [r1, r2] = await Promise.all([p1, p2]);
    assert.equal(r1, null);
    assert.equal(r2.lat, 21.0285);
    assert.equal(nomCalls, 1);

    // Fallback when Overpass mirrors fail
    const fbPlaces = [{ id: 'local-1', name: 'Local Spot', category: 'play', address: 'Hanoi', area: 'Hanoi', lat: 21.03, lng: 105.85, priceVnd: 0, priceNote: 'Free', highlight: '', openHours: '', transportHint: '', durationMin: 60, recommendedPeriod: 'morning', selected: false, day: 1 }];
    const fbRes = await osmSvc.fetchDestinationPlacesOverpass('Hanoi', {
        fallbackPlaces: fbPlaces,
        fallbackHotels: [],
        fetchFn: async () => jsonRes({}, false, 503),
        nowFn: () => 1700005000000
    });
    assert.equal(fbRes.isOk, false);
    assert.equal(fbRes.source, 'fallback');
    assert.equal(fbRes.places.length, 1);
    assert.equal(fbRes.places[0].id, 'local-1');
});

test('hotel-wikimedia-image.helper prioritizes OSM tags, filters svg/pdf, falls back to Wikipedia en/vi and local asset', async () => {
    wikiImg.clearHotelWikimediaImageCache();

    // 1. OSM wikimedia_commons tag priority
    const tagRes = await wikiImg.resolveHotelImageFromWikimedia(
        { name: 'Hotel Metropole', destination: 'Hanoi', osmTags: { wikimedia_commons: 'File:Metropole.jpg' } },
        {
            fetchFn: async (url) => {
                assert.ok(url.includes('commons.wikimedia.org'));
                assert.ok(url.includes('origin=*'));
                assert.ok(url.includes('iiurlwidth=500'));
                return jsonRes({
                    query: { pages: { '1': { imageinfo: [{ thumburl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/Metropole.jpg' }] } } }
                });
            }
        }
    );
    assert.equal(tagRes.source, 'osm-tag');
    assert.equal(tagRes.isCached, false);
    assert.match(tagRes.url, /Metropole\.jpg$/);

    // 2. Cache hit
    const cachedRes = await wikiImg.resolveHotelImageFromWikimedia(
        { name: 'Hotel Metropole', destination: 'Hanoi', osmTags: { wikimedia_commons: 'File:Metropole.jpg' } },
        { fetchFn: async () => { throw new Error('Should use cache'); } }
    );
    assert.equal(cachedRes.isCached, true);
    assert.equal(cachedRes.url, tagRes.url);

    // 3. Filters out .svg and .pdf from Commons, falls back to vi.wikipedia.org
    const wikiRes = await wikiImg.resolveHotelImageFromWikimedia(
        { name: 'Khách sạn Rex', destination: 'TP. Hồ Chí Minh' },
        {
            fetchFn: async (url) => {
                if (url.includes('commons.wikimedia.org')) {
                    return jsonRes({
                        query: {
                            pages: {
                                '1': { title: 'File:Logo.svg', imageinfo: [{ thumburl: 'https://upload.wikimedia.org/Logo.svg' }] },
                                '2': { title: 'File:Brochure.pdf', imageinfo: [{ url: 'https://upload.wikimedia.org/Brochure.pdf' }] }
                            }
                        }
                    });
                }
                if (url.includes('en.wikipedia.org')) return jsonRes({ query: { pages: {} } });
                if (url.includes('vi.wikipedia.org')) {
                    return jsonRes({
                        query: {
                            pages: {
                                '9': {
                                    title: 'Khách sạn Rex (TP. Hồ Chí Minh)',
                                    coordinates: [{ lat: 10.7755, lon: 106.7011 }],
                                    thumbnail: { source: 'https://upload.wikimedia.org/wikipedia/commons/thumb/Rex_Hotel_Ho_Chi_Minh.jpg' }
                                }
                            }
                        }
                    });
                }
                return jsonRes({}, false, 404);
            }
        }
    );
    assert.equal(wikiRes.source, 'wikipedia-vi');
    assert.match(wikiRes.url, /Rex_Hotel_Ho_Chi_Minh\.jpg$/);

    // 4. Empty fallback when nothing found (no bundled stock hotel images)
    const localRes = await wikiImg.resolveHotelImageFromWikimedia(
        { name: 'Unknown Secret Inn', destination: 'Nowhere' },
        { fetchFn: async () => jsonRes({ query: { pages: {} } }) }
    );
    assert.equal(localRes.source, 'local-fallback');
    assert.equal(localRes.url, '');
    assert.deepEqual(localRes.urls, []);
});
