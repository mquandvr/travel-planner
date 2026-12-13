'use strict';

const { TtlCache, runWithConcurrency } = require('./http.client');

const TR_CACHE = new TtlCache(60 * 60 * 1000, 400);

function looksEnglish(text) {
    const s = String(text || '').trim();
    if (s.length < 8) return false;
    if (/[àáảãạăắằẳẵặâấầẩẫậèéẻẽẹêếềểễệìíỉĩịòóỏõọôốồổỗộơớờởỡợùúủũụưứừửữựỳýỷỹỵđ]/i.test(s)) {
        return false;
    }
    const asciiLetters = (s.match(/[a-zA-Z]/g) || []).length;
    return asciiLetters / s.length > 0.45;
}

async function translateToVi(text) {
    const raw = String(text || '').trim();
    if (!looksEnglish(raw)) return raw;
    const cached = TR_CACHE.get(raw);
    if (cached !== undefined) return cached;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2400);
    try {
        const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=vi&dt=t&q=${encodeURIComponent(raw)}`;
        const res = await fetch(url, {
            headers: { 'User-Agent': 'TravelPlannerLocalApp/1.0' },
            signal: controller.signal
        });
        if (!res.ok) return raw;
        const data = await res.json();
        const translated = Array.isArray(data?.[0])
            ? data[0].map(part => (Array.isArray(part) ? part[0] : '')).join('').trim()
            : '';
        const out = translated || raw;
        TR_CACHE.set(raw, out);
        return out;
    } catch {
        return raw;
    } finally {
        clearTimeout(timer);
    }
}

async function translateListToVi(items) {
    if (!Array.isArray(items) || items.length === 0) return [];
    const results = await runWithConcurrency(items, 4, item => translateToVi(item));
    return results.map((r, i) => (typeof r === 'string' && r.trim() ? r : items[i]));
}

module.exports = { looksEnglish, translateToVi, translateListToVi };
