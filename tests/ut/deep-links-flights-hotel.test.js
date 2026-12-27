'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
let deepLinks, addrSvc, mapLinksHelper, placeActions, flHelper, hotelCard, hotelPopup, hotelMapMod, mapTabRenderer, i18n;

test.before(async () => {
    [deepLinks, addrSvc, mapLinksHelper, placeActions, flHelper, hotelCard, hotelPopup, hotelMapMod, mapTabRenderer, i18n] = await Promise.all([
        loadTsModule(path.join(ROOT, 'src/common/formatters/deep-links.helper.ts')),
        loadTsModule(path.join(ROOT, 'src/common/place-address-service.ts')),
        loadTsModule(path.join(ROOT, 'src/common/formatters/map-links.helper.ts')),
        loadTsModule(path.join(ROOT, 'src/common/ui/trip-place-actions.ts')),
        loadTsModule(path.join(ROOT, 'src/features/transport/ui/flights.helper.ts')),
        loadTsModule(path.join(ROOT, 'src/features/hotel/ui/hotel-card.renderer.ts')),
        loadTsModule(path.join(ROOT, 'src/features/hotel/ui/hotel-map-popup.renderer.ts')),
        loadTsModule(path.join(ROOT, 'src/features/hotel/ui/hotel-map.element.ts')),
        loadTsModule(path.join(ROOT, 'src/features/itinerary/ui/renderers/itinerary-map-tab.renderer.ts')),
        loadTsModule(path.join(ROOT, 'src/core/i18n/index.ts'))
    ]);
});

test.afterEach(() => { i18n.setLanguage('vi'); });

function decodeBase64Url(token) {
    assert.ok(!/[+/=]/.test(token), `Base64URL token must not contain +, /, or =: ${token}`);
    const pad = (4 - (token.length % 4)) % 4;
    return new Uint8Array(Buffer.from(token.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(pad), 'base64'));
}

function decodeProtoFields(bytes) {
    const fields = [];
    let i = 0;
    const readVarint = () => {
        let val = 0n, shift = 0n;
        while (i < bytes.length) {
            const b = BigInt(bytes[i++]);
            val |= (b & 0x7fn) << shift;
            if ((b & 0x80n) === 0n) return val;
            shift += 7n;
        }
        throw new Error('Truncated varint');
    };
    while (i < bytes.length) {
        const tag = Number(readVarint());
        const fieldNumber = tag >> 3;
        const wireType = tag & 7;
        if (wireType === 0) {
            fields.push({ fieldNumber, wireType, value: readVarint() });
        } else {
            const len = Number(readVarint());
            const slice = bytes.slice(i, i + len);
            i += len;
            fields.push({ fieldNumber, wireType, bytes: slice, text: Buffer.from(slice).toString('utf8') });
        }
    }
    return fields;
}

function decodeFlightLeg(legBytes) {
    const sub = decodeProtoFields(legBytes);
    const decodeAirport = n => {
        const raw = sub.find(f => f.fieldNumber === n);
        if (!raw) return null;
        const af = decodeProtoFields(raw.bytes);
        return { type: af.find(x => x.fieldNumber === 1)?.value, code: af.find(x => x.fieldNumber === 2)?.text };
    };
    return {
        date: sub.find(f => f.fieldNumber === 2)?.text,
        maxStops: sub.find(f => f.fieldNumber === 5)?.value,
        airlines: sub.filter(f => f.fieldNumber === 6).map(f => f.text),
        origin: decodeAirport(13),
        destination: decodeAirport(14)
    };
}

test('Google Flights Protobuf tfs= encoder encodes exact wire fields for SGN->PVG MU282 round-trip, mixed airlines & one-way', () => {
    const url = deepLinks.buildGoogleFlightsUrl({
        legs: [
            { originIata: 'sgn', destinationIata: 'pvg', date: '2027-01-03', maxStops: 0, airlines: ['mu', 'MU', 'INVALID'] },
            { originIata: 'PVG', destinationIata: 'SGN', date: '2027-01-06', maxStops: 0, airlines: ['VN'] }
        ],
        guests: 2, cabin: 'Economy', currency: 'VND', lang: 'vi'
    });
    assert.ok(url.startsWith('https://www.google.com/travel/flights?tfs='));
    assert.ok(url.endsWith('&tfu=EgYIABAAGAA&curr=VND&hl=vi'));

    const fields = decodeProtoFields(decodeBase64Url(new URL(url).searchParams.get('tfs')));
    assert.equal(fields.find(f => f.fieldNumber === 1)?.value, 28n);
    assert.equal(fields.find(f => f.fieldNumber === 2)?.value, 2n);

    const legFields = fields.filter(f => f.fieldNumber === 3);
    assert.equal(legFields.length, 2);
    assert.deepEqual(decodeFlightLeg(legFields[0].bytes), {
        date: '2027-01-03', maxStops: 0n, airlines: ['MU'],
        origin: { type: 1n, code: 'SGN' }, destination: { type: 1n, code: 'PVG' }
    });
    assert.deepEqual(decodeFlightLeg(legFields[1].bytes), {
        date: '2027-01-06', maxStops: 0n, airlines: ['VN'],
        origin: { type: 1n, code: 'PVG' }, destination: { type: 1n, code: 'SGN' }
    });

    const paxFields = fields.filter(f => f.fieldNumber === 8);
    assert.equal(paxFields.length, 2);
    assert.ok(paxFields.every(p => p.value === 1n));
    assert.equal(fields.find(f => f.fieldNumber === 9)?.value, 1n);
    assert.equal(decodeProtoFields(fields.find(f => f.fieldNumber === 16).bytes).find(f => f.fieldNumber === 1)?.value, 0xffffffffffffffffn);
    assert.equal(fields.find(f => f.fieldNumber === 19)?.value, 1n);

    assert.equal(deepLinks.resolveGoogleFlightsCabin(4), 4);
    assert.equal(deepLinks.resolveGoogleFlightsCabin('First Class'), 4);
    assert.equal(deepLinks.resolveGoogleFlightsCabin('Hạng Thương gia'), 3);
    assert.equal(deepLinks.resolveGoogleFlightsCabin('Premium Economy'), 2);
    assert.equal(deepLinks.resolveGoogleFlightsCabin(''), 1);

    assert.equal(deepLinks.extractAirlineIataCode({ airlineCode: '9c' }), '9C');
    assert.equal(deepLinks.extractAirlineIataCode({ flightNumber: 'MU282' }), 'MU');
    assert.equal(deepLinks.extractAirlineIataCode({ airline: 'Vietnam Airlines' }), 'VN');
    assert.equal(deepLinks.extractAirlineIataCode({ airlineCode: '99', flightNumber: '1234', airline: 'Unknown Carrier' }), '');
    assert.equal(deepLinks.extractAirlineIataCode({}), '');

    assert.equal(deepLinks.bytesToBase64Url(new Uint8Array([0x01])), 'AQ');
    assert.equal(deepLinks.bytesToBase64Url(new Uint8Array([0x01, 0x02])), 'AQI');
    assert.equal(deepLinks.bytesToBase64Url(new Uint8Array([0x01, 0x02, 0x03])), 'AQID');

    const owUrl = deepLinks.buildGoogleFlightsUrl({
        legs: [
            { originIata: '', destinationIata: '' },
            { originIata: '', destinationIata: 'PVG', airlines: [''] },
            { originIata: 'SGN', destinationIata: '', date: '2027-02-30', maxStops: -1, airlines: undefined }
        ],
        guests: 25, cabin: 'First', tripType: 2, currency: '   '
    });
    assert.ok(owUrl.endsWith('&tfu=EgYIABAAGAA&curr=VND'));
    const defaultPaxEnUrl = deepLinks.buildGoogleFlightsUrl({
        legs: [{ originIata: 'SGN', destinationIata: 'PVG', date: '2027-01-03' }], lang: 'en'
    });
    assert.ok(defaultPaxEnUrl.endsWith('&tfu=EgYIABAAGAA&curr=VND&hl=en'));
    const owFields = decodeProtoFields(decodeBase64Url(new URL(owUrl).searchParams.get('tfs')));
    assert.equal(owFields.filter(f => f.fieldNumber === 8).length, 9);
    assert.equal(owFields.find(f => f.fieldNumber === 9)?.value, 4n);
    assert.equal(owFields.find(f => f.fieldNumber === 19)?.value, 2n);
    const owLeg = decodeFlightLeg(owFields.filter(f => f.fieldNumber === 3)[1].bytes);
    assert.equal(owLeg.date, undefined);
    assert.equal(owLeg.maxStops, undefined);
    assert.deepEqual(owLeg.airlines, []);
    assert.equal(owLeg.destination, null);
});

test('buildLiveGoogleFlightsUrl handles outbound/return legs, different carriers per leg, unselected partner & one-way', () => {
    const plan = {
        request: { origin: 'TP. Hồ Chí Minh', destination: 'Thượng Hải', departDate: '2027-01-03', returnDate: '2027-01-06', adults: 2, children: 0, flightCabin: 'Economy' },
        flights: [{ id: 'f-out', leg: 'outbound', airline: 'China Eastern Airlines', flightNumber: 'MU282', stops: 'Bay thẳng', cabin: 'Economy', selected: true }],
        returnFlights: [{ id: 'f-ret', leg: 'return', airline: 'Vietnam Airlines', flightNumber: 'VN523', stops: 'Bay thẳng', cabin: 'Economy', selected: true }]
    };

    const outLegs = decodeProtoFields(decodeBase64Url(new URL(flHelper.buildLiveGoogleFlightsUrl(plan, plan.flights[0], 'outbound')).searchParams.get('tfs')))
        .filter(f => f.fieldNumber === 3).map(f => decodeFlightLeg(f.bytes));
    assert.deepEqual(outLegs[0].airlines, ['MU']);
    assert.equal(outLegs[0].maxStops, 0n);
    assert.deepEqual(outLegs[1].airlines, ['VN']);
    assert.equal(outLegs[1].maxStops, 0n);

    const retNoOutPlan = { ...plan, flights: [{ ...plan.flights[0], selected: false }] };
    const retLegs = decodeProtoFields(decodeBase64Url(new URL(flHelper.buildLiveGoogleFlightsUrl(retNoOutPlan, plan.returnFlights[0], 'return')).searchParams.get('tfs')))
        .filter(f => f.fieldNumber === 3).map(f => decodeFlightLeg(f.bytes));
    assert.deepEqual(retLegs[0].airlines, []);
    assert.deepEqual(retLegs[1].airlines, ['VN']);

    const retOnlyPlan = { request: { origin: 'TP. Hồ Chí Minh', destination: 'Thượng Hải', departDate: '', returnDate: '2027-01-06', adults: 0, children: 0 } };
    const retOwFields = decodeProtoFields(decodeBase64Url(new URL(flHelper.buildLiveGoogleFlightsUrl(retOnlyPlan, { leg: 'return', airline: 'Unknown', stops: '1 stop', cabin: '' })).searchParams.get('tfs')));
    assert.equal(retOwFields.find(f => f.fieldNumber === 19)?.value, 2n);
    const retOwLeg = decodeFlightLeg(retOwFields.find(f => f.fieldNumber === 3).bytes);
    assert.equal(retOwLeg.origin.code, 'PVG');
    assert.equal(retOwLeg.destination.code, 'SGN');
    assert.equal(retOwLeg.date, '2027-01-06');

    const retFbUrl = flHelper.buildLiveGoogleFlightsUrl(
        { request: { origin: 'SGN', destination: 'PVG', departDate: '2027-01-03', returnDate: '', adults: 1, children: 0 } },
        { leg: 'return', airline: 'Vietnam Airlines', stops: 'Direct', cabin: '' }
    );
    assert.equal(decodeFlightLeg(decodeProtoFields(decodeBase64Url(new URL(retFbUrl).searchParams.get('tfs'))).find(f => f.fieldNumber === 3).bytes).date, '2027-01-03');
});

test('Google Maps Hotel deep-link pins checkIn/nights/guests, handles coords/fallbacks, and preserves standard buildGoogleMapsUrl', () => {
    const jiHotel = {
        name: "JI Hotel (Shanghai People's Square)",
        addressEn: '212 North Chongqing Road, Huangpu District, Shanghai, China',
        destination: 'Thượng Hải', lat: 31.2314, lng: 121.4694
    };
    const stay = deepLinks.buildHotelStayContext({ departDate: '2027-01-03', returnDate: '2027-01-06', adults: 2, children: 0 });
    assert.deepEqual(stay, { checkInDate: '2027-01-03', checkOutDate: '2027-01-06', guests: 2 });
    assert.equal(deepLinks.buildHotelStayContext(null), undefined);
    assert.deepEqual(deepLinks.buildHotelStayContext({}), { checkInDate: '', checkOutDate: '', guests: 1 });

    const hotelUrl = addrSvc.buildGoogleMapsHotelUrl(jiHotel, stay);
    assert.equal(
        hotelUrl,
        "https://www.google.com/maps/search/JI%20Hotel%20(Shanghai%20People's%20Square)%2C%20212%20North%20Chongqing%20Road%2C%20Huangpu%20District%2C%20Shanghai%2C%20China/@31.2314,121.4694,16z/data=!3m1!4b1!4m8!2m7!5m5!5m4!1s2027-01-03!2i3!4m1!1i2!6e3!5m1!1e4"
    );

    const noCoordUrl = addrSvc.buildGoogleMapsHotelUrl({ ...jiHotel, lat: 0, lng: 0 }, { checkInDate: '2027-01-03', nights: 3, guests: 2 });
    assert.ok(!noCoordUrl.includes('/@') && noCoordUrl.endsWith('/data=!3m1!4b1!4m8!2m7!5m5!5m4!1s2027-01-03!2i3!4m1!1i2!6e3!5m1!1e4'));

    const stdUrl = addrSvc.buildGoogleMapsUrl(jiHotel);
    assert.ok(stdUrl.startsWith('https://www.google.com/maps/search/?api=1&query='));
    for (const badStay of [
        null, {}, { checkInDate: '2027-02-30', checkOutDate: '2027-03-02', guests: 2 },
        { checkInDate: '2027-01-06', checkOutDate: '2027-01-03', guests: 2 },
        { checkInDate: '2027-01-03', nights: 0, guests: 2 }, { checkInDate: '2027-01-03', guests: 2 },
        { checkInDate: '2027-01-03', checkOutDate: '2027-01-06', guests: 0 }, { checkInDate: '2027-01-03', checkOutDate: '2027-01-06' }
    ]) {
        assert.equal(addrSvc.buildGoogleMapsHotelUrl(jiHotel, badStay), stdUrl);
    }
    assert.equal(deepLinks.parseIsoDateUtcMs(undefined), null);
    assert.equal(deepLinks.computeUtcStayNights('bad', '2027-01-06'), null);
    assert.equal(deepLinks.computeUtcStayNights('2027-01-03', 'bad'), null);
    assert.equal(deepLinks.formatGoogleMapsHotelUrl('', 31.2, 121.4, stdUrl, stay), stdUrl);

    assert.equal(mapLinksHelper.buildMapLinks(jiHotel, stay).googleMapsUrl, hotelUrl);
    assert.equal(placeActions.renderTripPlaceActions({ place: jiHotel, hotelStay: stay }).includes('1s2027-01-03!2i3!4m1!1i2!6e3!5m1!1e4'), true);

    const plan = { id: 'p-sh', request: { origin: 'TP. Hồ Chí Minh', destination: 'Thượng Hải', departDate: '2027-01-03', returnDate: '2027-01-06', days: 4, adults: 2, children: 0 } };
    const hotelOpt = { id: 'ht-sh-1', ...jiHotel, stars: '4★', area: "People's Square", rating: '9.5/10', estimatedNightlyVnd: 2184000, totalEstimatedVnd: 6552000, reason: 'Near Metro', selected: true };
    const ctxBase = { activePhotoByHotel: {}, focusedHotelId: null, priceMode: 'group', nights: 3, rooms: 1, scaleHotelPrice: v => v };
    assert.ok(hotelCard.renderHotelGroupCard({ key: 'g1', lead: hotelOpt, siblings: [] }, plan, { ...ctxBase, shouldShowHotelMap: true }).includes('/@31.2314,121.4694,16z/data=!3m1!4b1!4m8!2m7!5m5!5m4!1s2027-01-03!2i3!4m1!1i2!6e3!5m1!1e4'));
    assert.ok(hotelCard.renderHotelGroupCard({ key: 'g1', lead: hotelOpt, siblings: [] }, plan, { ...ctxBase, shouldShowHotelMap: false }).includes('/@31.2314,121.4694,16z/data=!3m1!4b1!4m8!2m7!5m5!5m4!1s2027-01-03!2i3!4m1!1i2!6e3!5m1!1e4'));
    assert.ok(hotelPopup.renderHotelMapPopup(hotelOpt, { isOfflineMode: false, destinationCity: 'Thượng Hải', priceDivisor: 1, lang: 'vi', hotelStay: stay }).includes('1s2027-01-03!2i3!4m1!1i2!6e3!5m1!1e4'));

    const hm = Object.create(hotelMapMod.HotelMapElement.prototype);
    Object.assign(hm, {
        _hotels: [], _focusedId: null, _centerLat: 31.23, _centerLng: 121.47, _zoom: 13, _width: 560, _height: 620,
        _destLat: 31.23, _destLng: 121.47, _destinationKey: 'sh', _destinationCity: 'Thượng Hải', _priceDivisor: 1,
        _offlineState: { cachedRange: null, isCacheChecked: false, isDownloading: false, percent: 0, completed: 0, total: 0, savedBytes: 0 },
        renderView: () => {}, refreshCachedAreaStatus: () => {}
    });
    hm.setHotels([hotelOpt], 'ht-sh-1', false, 1, { key: 'sh', city: 'Thượng Hải', lat: 31.23, lng: 121.47, hotelStay: stay }, { lat: 31.23, lng: 121.47, zoom: 13 });
    assert.deepEqual(hm._hotelStay, stay);
    hm._hotelStay = undefined;
    hm.setHotels([hotelOpt], 'ht-sh-1', false, 1, { key: 'sh', city: 'Thượng Hải', lat: 31.23, lng: 121.47, hotelStay: stay }, null);
    assert.deepEqual(hm._hotelStay, stay);

    const mapTabHtml = mapTabRenderer.renderMapPlannerTab(plan, [
        { id: 'pl-h1', category: 'hotel', name: jiHotel.name, addressEn: jiHotel.addressEn, area: "People's Square", lat: 31.2314, lng: 121.4694, selected: true, day: 1, days: [1], priceVnd: 0, priceNote: '', highlight: '', transportHint: '', durationMin: 30, recommendedPeriod: 'afternoon' },
        { id: 'pl-f1', category: 'food', name: 'Nanxiang Steamed Bun Restaurant', addressEn: '85 Yuyuan Old Street, Huangpu District, Shanghai, China', area: 'Huangpu', lat: 31.2272, lng: 121.4921, selected: true, day: 1, days: [1], priceVnd: 100000, priceNote: '100k', highlight: 'Xiaolongbao', transportHint: 'Walk', durationMin: 60, recommendedPeriod: 'lunch' }
    ], [], { activeDay: 1, activeCategory: 'all' });
    assert.ok(mapTabHtml.includes('1s2027-01-03!2i3!4m1!1i2!6e3!5m1!1e4'));
    assert.ok(mapTabHtml.includes('https://www.google.com/maps/search/?api=1&amp;query=Nanxiang%20Steamed%20Bun%20Restaurant'));
});
