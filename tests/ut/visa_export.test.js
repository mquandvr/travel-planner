'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const esbuild = require('esbuild');
const { buildDemoPlan, buildDemoResearch } = require('../../server/demo-data');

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

const visaHelper = loadTs('src/features/itinerary/domain/visa-export.helper.ts');
const docxWriter = loadTs('src/features/itinerary/domain/docx-writer.ts');
const visaRenderer = loadTs('src/features/itinerary/ui/renderers/visa-print.renderer.ts');

function createShanghaiTripPlan() {
    const input = {
        origin: 'TP. Hồ Chí Minh',
        destination: 'Thượng Hải',
        departDate: '2027-02-06',
        returnDate: '2027-02-11',
        days: 6,
        adults: 2,
        children: 0,
        flightCabin: 'Phổ thông',
        flightTime: 'morning',
        directOnly: true,
        flightNotes: '',
        hotelStars: '4★',
        hotelArea: 'The Bund / Nanjing East Road',
        hotelAmenities: '',
        hotelBudget: '',
        tripStyle: 'balanced',
        extraNotes: '',
        notebookNotes: '',
        lang: 'vi'
    };

    const plan = buildDemoPlan(input, buildDemoResearch(input));
    // Ensure round-trip flights & Shanghai hotel with bilingual/Chinese address
    if (plan.flights[0]) {
        plan.flights[0].selected = true;
        plan.flights[0].flightNumber = 'VN522';
        plan.flights[0].route = 'SGN → PVG';
    }
    plan.returnFlights = [{
        id: 'ret-vn523',
        leg: 'return',
        airline: 'Vietnam Airlines',
        flightNumber: 'VN523',
        route: 'PVG → SGN',
        departureTime: '15:10',
        arrivalTime: '18:35',
        duration: '4h 25m',
        stops: 'Bay thẳng',
        cabin: 'Economy',
        estimatedPriceVnd: 5200000,
        badge: 'Return',
        reason: 'Direct afternoon flight',
        bookingUrl: 'https://example.com',
        selected: true
    }];
    if (plan.hotels[0]) {
        plan.hotels[0].selected = true;
        plan.hotels[0].name = 'Central Hotel Shanghai (上海王宝和大酒店)';
        plan.hotels[0].address = '555 Jiujiang Road, Huangpu District, Shanghai · 上海市黄浦区九江路555号';
    }
    return plan;
}

test('buildVisaItineraryDoc builds complete 6-day consular model for Shanghai trip', () => {
    const plan = createShanghaiTripPlan();
    const doc = visaHelper.buildVisaItineraryDoc(plan, 'bilingual', {
        fullName: 'NGUYEN MINH QUAN',
        passportNumber: 'C8899001',
        contact: '+84 901 234 567 · quan@example.com'
    });

    assert.equal(doc.title, 'TRAVEL ITINERARY');
    assert.equal(doc.departDate, '06/02/2027');
    assert.equal(doc.returnDate, '11/02/2027');
    assert.equal(doc.days, 6);
    assert.equal(doc.nights, 5);
    assert.equal(doc.itineraryDays.length, 6);
    assert.ok(doc.destination.includes('Shanghai'));
    assert.ok(doc.origin.includes('Ho Chi Minh City'));
    assert.equal(doc.flights.length, 2);
    assert.equal(doc.flights[0].flightNumber, 'VN522');
    assert.equal(doc.flights[1].flightNumber, 'VN523');
    assert.equal(doc.hotels.length, 1);
    assert.ok(doc.hotels[0].address.includes('上海市黄浦区九江路555号'));
    assert.ok(doc.itineraryDays[0].transportation.includes('Flight'));
    assert.ok(doc.itineraryDays[5].accommodation.includes('11/02/2027'));

    const enDoc = visaHelper.buildVisaItineraryDoc(plan, 'en');
    assert.equal(enDoc.destination, 'Shanghai');
    assert.equal(enDoc.origin, 'Ho Chi Minh City');
    assert.equal(
        visaHelper.buildVisaDocumentTitle(plan),
        'Travel_Itinerary_Shanghai_06-02-2027_11-02-2027'
    );
    // Verify English-only mode translates Vietnamese flight/hotel/activity strings cleanly
    for (const fl of enDoc.flights) {
        assert.ok(!/Phổ thông|Bay thẳng|TP\. Hồ Chí Minh|Thượng Hải/i.test(`${fl.route} ${fl.cabinStops}`), `Unexpected Vietnamese in EN flight: ${fl.route} ${fl.cabinStops}`);
    }
    for (const ht of enDoc.hotels) {
        assert.ok(!/Phòng\s/i.test(ht.roomNote), `Unexpected Vietnamese in EN hotel room: ${ht.roomNote}`);
    }
    for (const d of enDoc.itineraryDays) {
        for (const act of d.activities) {
            assert.ok(!/[àáảãạăắằẳẵặâấầẩẫậèéẻẽẹêếềểễệìíỉĩịòóỏõọôốồổỗộơớờởỡợùúủũụưứừửữựỳýỷỹỵđ]/i.test(act), `Unexpected Vietnamese diacritics in EN activity: ${act}`);
        }
    }
});

test('buildVisaDocxBytes generates valid A4 OOXML .docx archive with all consular sections', () => {
    const plan = createShanghaiTripPlan();
    const bytes = docxWriter.buildVisaDocxBytes(plan, 'bilingual', {
        fullName: 'NGUYEN MINH QUAN',
        passportNumber: 'C8899001',
        contact: '+84 901 234 567'
    });

    assert.ok(bytes instanceof Uint8Array && bytes.length > 6000);
    // ZIP signature PK\x03\x04
    assert.equal(bytes[0], 0x50);
    assert.equal(bytes[1], 0x4b);
    assert.equal(bytes[2], 0x03);
    assert.equal(bytes[3], 0x04);

    const xmlBundle = new TextDecoder().decode(bytes);
    for (const entry of [
        '[Content_Types].xml',
        '_rels/.rels',
        'word/document.xml',
        'word/styles.xml',
        'word/_rels/document.xml.rels',
        'docProps/core.xml',
        'docProps/app.xml'
    ]) {
        assert.ok(xmlBundle.includes(entry), `Missing OOXML part: ${entry}`);
    }

    // A4 page size in twips & required consular sections
    assert.ok(xmlBundle.includes('w:w="11906" w:h="16838"'), 'Expected A4 page size');
    assert.ok(xmlBundle.includes('TRAVEL ITINERARY'));
    assert.ok(xmlBundle.includes('Specific Attractions &amp; Activities'));
    assert.ok(xmlBundle.includes('Accommodation (Hotel Name &amp; Address)'));
    assert.ok(xmlBundle.includes('VN522') && xmlBundle.includes('VN523'));
    assert.ok(xmlBundle.includes('上海市黄浦区九江路555号'), 'Expected Chinese address preserved in UTF-8');
    assert.ok(xmlBundle.includes('06/02/2027') && xmlBundle.includes('11/02/2027'));
    assert.ok(xmlBundle.includes('Day 6 · 11/02/2027'), 'Expected all 6 days in itinerary table');
    assert.ok(xmlBundle.includes('Applicant Signature'));
    assert.ok(xmlBundle.includes('NGUYEN MINH QUAN'));
    assert.ok(xmlBundle.includes('C8899001'));
});

test('renderVisaSheetMarkup renders printable A4 HTML with 5-column table and signature block', () => {
    const plan = createShanghaiTripPlan();
    const doc = visaHelper.buildVisaItineraryDoc(plan, 'bilingual');
    const html = visaRenderer.renderVisaSheetMarkup(doc);

    assert.ok(html.includes('TRAVEL ITINERARY'));
    assert.ok(html.includes('tp-visa-sheet'));
    assert.ok(html.includes('Specific Attractions &amp; Activities'));
    assert.ok(html.includes('Accommodation (Hotel Name &amp; Address)'));
    assert.ok(html.includes('Day 1 · 06/02/2027'));
    assert.ok(html.includes('Day 6 · 11/02/2027'));
    assert.ok(html.includes('tp-visa-sign-box'));
    assert.ok(html.includes('id="tp-visa-passport"'));
});
