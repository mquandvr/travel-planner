const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { resolveAirportCode, buildGoogleFlightsUrl } = require('../../server/flights.service');
const { parseNotebookDossier } = require('../../server/notebook-parser');

test('resolveAirportCode maps Vietnamese & international cities to IATA codes', () => {
    assert.equal(resolveAirportCode('TP. Hồ Chí Minh'), 'SGN');
    assert.equal(resolveAirportCode('Thượng Hải'), 'PVG');
    assert.equal(resolveAirportCode('Shanghai'), 'PVG');
    assert.equal(resolveAirportCode('Đà Nẵng'), 'DAD');
    assert.equal(resolveAirportCode('Tokyo'), 'NRT');
    const url = buildGoogleFlightsUrl('SGN', 'PVG', '2027-02-07', '2027-02-11', 'Economy', true);
    assert.ok(url.startsWith('https://www.google.com/travel/flights?q='));
    assert.ok(url.includes('SGN'));
    assert.ok(url.includes('PVG'));
    assert.ok(url.includes('nonstop'));
});

test('parseNotebookDossier extracts fenced JSON block produced by Agent prompt', () => {
    const sample = `Here is your travel dossier:\n\`\`\`json\n{"flights":[{"airline":"Spring Airlines","estimatedPriceVnd":11600000}],"hotels":[{"name":"JI Hotel People's Square","area":"People's Square","nightlyPriceVnd":2184000}],"food":[{"name":"Xiao Yang Sheng Jian","area":"Huangpu","priceVnd":90000}],"attractions":[{"name":"The Bund","area":"Huangpu","priceVnd":0}]}\n\`\`\``;
    const parsed = parseNotebookDossier(sample, { origin: 'SGN', destination: 'Shanghai', days: 5, adults: 2 });
    assert.ok(parsed);
    assert.equal(parsed.format, 'json');
    assert.equal(parsed.flights.length, 1);
    assert.equal(parsed.hotels[0].name, "JI Hotel People's Square");
    assert.equal(parsed.food[0].name, 'Xiao Yang Sheng Jian');
    assert.equal(parsed.attractions[0].name, 'The Bund');
});

test('parseNotebookDossier extracts Markdown tables and numbered lists from raw NotebookLM output', () => {
    const md = `
### 1. Flights & Hotels
#### Flights
| Airline | Route & Type | Flight Duration | Reference Price (VND) | Baggage & Notes |
| :--- | :--- | :--- | :--- | :--- |
| **Spring Airlines** | SGN – PVG (Direct) | ~4h 00m | 5,127,000 VND | Budget carrier |

#### Hotels
| Property Name | Area | Type / Tier | Trip.com Rating | Price / Night (VND) | Highlights |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **JI Hotel People's Square** | People's Square | 4★ Hotel | 9.5 / 10 | 2,183,576 | Near Metro |

### 2. Local Food
1. **Xiao Yang Sheng Jian** – *97 Huanghe Rd*. **Price**: ~90,000 VND. **Signatures**: Sheng Jian Bao, Suan La Fen.

### 3. Attractions & Activities
1. **The Bund** – *Waitan, Huangpu*. **Hours**: 24/7. **Price**: Free. **Highlights**: Night skyline views.
`;
    const parsed = parseNotebookDossier(md, { origin: 'TP. Hồ Chí Minh', destination: 'Thượng Hải', days: 5, adults: 2 });
    assert.ok(parsed);
    assert.equal(parsed.format, 'markdown');
    assert.equal(parsed.flights.length, 1);
    assert.equal(parsed.hotels.length, 1);
    assert.equal(parsed.food.length, 1);
    assert.equal(parsed.attractions.length, 1);
});

test('index.html has zero Gemini API Key modal or button clutter', () => {
    const html = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'index.html'), 'utf8');
    assert.ok(!html.includes('tp-apikey-dialog'));
    assert.ok(!html.includes('btn-api-key'));
    assert.ok(!html.includes('GEMINI_API_KEY'));
});
