'use strict';

function parseVndNumber(raw) {
    const str = String(raw || '').replace(/[^\d.,]/g, '');
    if (!str) return 0;
    const cleaned = str.replace(/[.,](?=\d{3}\b)/g, '');
    const num = Number(cleaned.replace(',', '.'));
    return Number.isFinite(num) && num > 0 ? Math.round(num) : 0;
}

function parseFirstPriceVnd(text) {
    const s = String(text || '');
    const vndMatch = s.match(/(\d{1,3}(?:[.,]\d{3})+)\s*(?:VND|đ|vnđ)?/i);
    if (vndMatch) return parseVndNumber(vndMatch[1]);
    const rmbMatch = s.match(/(\d+(?:\.\d+)?)\s*(?:RMB|CNY)/i);
    if (rmbMatch) return Math.round(Number(rmbMatch[1]) * 3500);
    return 0;
}

function extractFencedJson(notes) {
    const text = String(notes || '');
    const match = text.match(/```json\s*([\s\S]*?)```/i) || text.match(/<tp-agent-json>\s*([\s\S]*?)<\/tp-agent-json>/i);
    if (!match) return null;
    try {
        const parsed = JSON.parse(match[1].trim());
        return parsed && typeof parsed === 'object' ? parsed : null;
    } catch {
        return null;
    }
}

function parseMarkdownTable(sectionText) {
    const lines = String(sectionText || '').split(/\r?\n/).map(l => l.trim()).filter(l => l.startsWith('|'));
    if (lines.length < 3) return [];
    const rows = [];
    for (let i = 2; i < lines.length; i++) {
        const cols = lines[i].split('|').slice(1, -1).map(c => c.replace(/\*\*/g, '').replace(/<br\s*\/?>/gi, ' · ').trim());
        if (cols.length >= 2 && cols[0]) rows.push(cols);
    }
    return rows;
}

function parseNumberedItems(sectionText) {
    const lines = String(sectionText || '').split(/\r?\n/);
    const items = [];
    for (const raw of lines) {
        const m = raw.trim().match(/^\d+\.\s+\*\*(.+?)\*\*(.*)$/);
        if (!m) continue;
        const name = m[1].trim();
        const rest = m[2].trim();
        const areaMatch = rest.match(/^[–-]\s*\*([^*]+)\*/);
        const hoursMatch = rest.match(/\*\*Hours\*\*:\s*([^.*]+)/i) || rest.match(/(\d{1,2}:\d{2}\s*[–-]\s*\d{1,2}:\d{2})/);
        const priceMatch = rest.match(/\*\*Price\*\*:\s*([^.]+)/i);
        const sigMatch = rest.match(/\*\*(?:Signatures?|Highlights?)\*\*:\s*([^.]+)/i);
        const transportMatch = rest.match(/\*\*Transport\*\*:\s*([^.]+)/i);
        const rawSig = sigMatch ? sigMatch[1].replace(/\*/g, '').trim() : '';
        const signatures = rawSig
            ? rawSig.split(/[,;·]/).map(x => x.trim()).filter(x => x.length >= 2).slice(0, 3)
            : [];
        items.push({
            name,
            address: areaMatch ? areaMatch[1].trim() : '',
            openHours: hoursMatch ? hoursMatch[1].replace(/\*\*/g, '').trim() : '',
            priceNote: priceMatch ? priceMatch[1].replace(/\*\*/g, '').trim() : '',
            priceVnd: parseFirstPriceVnd(priceMatch ? priceMatch[1] : rest),
            signatureItems: signatures,
            highlight: rawSig || rest.replace(/\*\*/g, '').replace(/\*/g, '').replace(/^[–-]\s*/, '').slice(0, 140),
            transportHint: transportMatch ? transportMatch[1].replace(/\*\*/g, '').trim() : ''
        });
    }
    return items;
}

function splitSections(notes) {
    const text = String(notes || '');
    const getSub = (pattern) => {
        const subRe = new RegExp(`(?:^|\\n)####\\s*[^\\n]*(?:${pattern})[^\\n]*\\n([\\s\\S]*?)(?=\\n#{2,4}\\s|$)`, 'i');
        const m1 = text.match(subRe);
        if (m1) return m1[1];
        const mainRe = new RegExp(`(?:^|\\n)#{2,3}\\s*[^\\n]*(?:${pattern})[^\\n]*\\n([\\s\\S]*?)(?=\\n#{2,3}\\s|$)`, 'i');
        const m2 = text.match(mainRe);
        return m2 ? m2[1] : '';
    };
    return {
        flights: getSub('Flights'),
        hotels: getSub('Hotels'),
        food: getSub('Local Food|Ăn uống'),
        attractions: getSub('Attractions|Activities|Địa điểm'),
        packing: getSub('Clothing|Packing|Trang phục'),
        localNotes: getSub('Important Local Notes|Lưu ý'),
        emergency: getSub('Emergency|Embassy|Đại sứ quán')
    };
}

function parseNotebookDossier(notes, input) {
    const text = String(notes || '').trim();
    if (!text) return null;

    const jsonData = extractFencedJson(text);
    const totalGuests = Math.max(1, Number(input?.adults || 2) + Number(input?.children || 0));
    const days = Math.max(1, Math.min(14, Number(input?.days || 3)));
    const nights = Math.max(1, days - 1);
    const rooms = Math.max(1, Math.ceil(totalGuests / 2));

    if (jsonData) {
        return {
            format: 'json',
            flights: Array.isArray(jsonData.flights) ? jsonData.flights : [],
            hotels: Array.isArray(jsonData.hotels) ? jsonData.hotels : [],
            food: Array.isArray(jsonData.food) ? jsonData.food : [],
            attractions: Array.isArray(jsonData.attractions) ? jsonData.attractions : [],
            packing: Array.isArray(jsonData.packing) ? jsonData.packing : [],
            localNotes: Array.isArray(jsonData.localNotes) ? jsonData.localNotes : [],
            embassy: jsonData.embassy || null
        };
    }

    const sec = splitSections(text);
    const flightRows = parseMarkdownTable(sec.flights);
    const hotelRows = parseMarkdownTable(sec.hotels);
    const foodItems = parseNumberedItems(sec.food);
    const attrItems = parseNumberedItems(sec.attractions);

    if (flightRows.length === 0 && hotelRows.length === 0 && foodItems.length === 0 && attrItems.length === 0) {
        return null;
    }

    const flights = flightRows.map((cols, idx) => {
        const pricePerPax = parseFirstPriceVnd(cols[3] || cols[2]) || 6500000;
        return {
            id: `fl-nb-${idx + 1}`,
            airline: cols[0],
            route: cols[1] || `${input?.origin || ''} → ${input?.destination || ''}`,
            departureTime: idx === 0 ? '08:30' : idx === 1 ? '13:15' : '22:30',
            arrivalTime: idx === 0 ? '12:30' : idx === 1 ? '17:15' : '02:30',
            duration: cols[2] || '3h 30m',
            stops: /direct|thẳng/i.test(cols[1] || '') ? (input?.lang === 'en' ? 'Direct' : 'Bay thẳng') : (cols[1] || 'Direct'),
            cabin: input?.flightCabin || 'Economy',
            estimatedPriceVnd: pricePerPax * totalGuests,
            badge: idx === 0 ? 'NotebookLM' : '',
            reason: cols[4] || cols[3] || ''
        };
    });

    const hotels = hotelRows.map((cols, idx) => {
        const nightly = parseFirstPriceVnd(cols[4] || cols[3]) || 1800000;
        const ratingMatch = String(cols[3] || '').match(/(\d+(?:\.\d+)?)\s*\/\s*10/);
        const rating = ratingMatch ? `${ratingMatch[1]} / 10` : '9.2 / 10';
        const isHome = /apartment|duplex|home|villa|căn hộ/i.test(cols[2] || '');
        const starsMatch = String(cols[2] || '').match(/[345]★/);
        return {
            id: `ht-nb-${idx + 1}`,
            name: cols[0],
            area: cols[1] || input?.destination || '',
            propertyType: isHome ? 'home' : 'hotel',
            stars: starsMatch ? starsMatch[0] : '4★',
            rating,
            estimatedNightlyVnd: nightly,
            nightlyPriceVnd: nightly,
            totalEstimatedVnd: nightly * nights * rooms,
            reason: cols[5] || '',
            selected: idx === 0
        };
    });

    const phoneMatch = sec.emergency.match(/\+\d[\d\s-]{7,}/g) || [];
    const addrMatch = sec.emergency.match(/\*\*Address\*\*:\s*([^\n]+)/i);
    const embassy = phoneMatch.length > 0 ? {
        name: input?.lang === 'en' ? `Vietnam Diplomatic Mission (${input?.destination || ''})` : `Cơ quan đại diện Việt Nam (${input?.destination || ''})`,
        address: addrMatch ? addrMatch[1].trim() : '',
        phone: phoneMatch[0] || '',
        hotline: phoneMatch[1] || phoneMatch[0] || ''
    } : null;

    const cleanBullets = (block) => String(block || '')
        .split(/\r?\n/)
        .filter(l => /^\s*(?:[*•]|-\s)/.test(l))
        .map(l => l.replace(/^\s*[*•-]\s*/, '').replace(/\*\*/g, '').trim())
        .filter(l => l.length >= 6 && !/^[-*_=\s]+$/.test(l))
        .slice(0, 6);

    return {
        format: 'markdown',
        flights,
        hotels,
        food: foodItems,
        attractions: attrItems,
        packing: cleanBullets(sec.packing),
        localNotes: cleanBullets(sec.localNotes),
        embassy
    };
}

module.exports = { parseNotebookDossier, extractFencedJson, parseFirstPriceVnd };
