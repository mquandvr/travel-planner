'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { buildDemoPlaces } = require('../../server/demo-places');
const { buildDestinationGuide } = require('../../server/demo-guide');

test('buildDemoPlaces returns at least 20 local food spots and 20 attractions for both Da Nang and international cities', () => {
    for (const destination of ['Đà Nẵng', 'Tokyo']) {
        const places = buildDemoPlaces({ destination, days: 4, lang: 'vi' }, 1950000);
        const food = places.filter(p => p.category === 'food');
        const play = places.filter(p => p.category === 'play');
        assert.ok(food.length >= 20, `Expected >=20 food places for ${destination}, got ${food.length}`);
        assert.ok(play.length >= 20, `Expected >=20 play places for ${destination}, got ${play.length}`);
        assert.ok(food.every(p => Boolean(p.openHours) && Array.isArray(p.signatureItems) && p.signatureItems.length >= 1));
        assert.ok(play.every(p => Boolean(p.openHours) && Array.isArray(p.signatureItems) && p.signatureItems.length >= 1));
    }
});

test('buildDestinationGuide returns Vietnam Embassy & international tips for Tokyo and domestic hotlines for Da Nang', () => {
    const vnGuide = buildDestinationGuide({ destination: 'Đà Nẵng', departDate: '2026-12-22', lang: 'vi' });
    assert.equal(vnGuide.isInternational, false);
    assert.ok(vnGuide.clothingTips.length >= 3);
    assert.ok(vnGuide.localTips.length >= 3);
    assert.ok(vnGuide.emergencyContacts.some(c => c.phone === '113'));

    const jpGuide = buildDestinationGuide({ destination: 'Tokyo', departDate: '2026-11-10', lang: 'vi' });
    assert.equal(jpGuide.isInternational, true);
    assert.ok(jpGuide.embassy && jpGuide.embassy.phone.includes('+81'));
    assert.ok(jpGuide.emergencyContacts.some(c => c.phone.includes('+84 981 84 84 84')));
    assert.ok(jpGuide.clothingTips.length >= 3);
    assert.ok(jpGuide.localTips.length >= 3);
});
