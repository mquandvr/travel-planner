import type { ItineraryDay, LangCode, TripPlan, TripRequest } from '../../../core';

function addIsoDays(isoDate: string, offset: number): string {
    const parts = String(isoDate || '').split('-').map(Number);
    if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
    const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + offset));
    return d.toISOString().slice(0, 10);
}

export function createManualTripPlan(req: TripRequest, lang: LangCode): TripPlan {
    const isEn = lang === 'en';
    const days = Math.max(1, Math.min(14, Math.round(req.days || 3)));
    const dest = req.destination || (isEn ? 'My Trip' : 'Chuyến đi mới');
    const orig = req.origin || '';
    const itinerary: ItineraryDay[] = Array.from({ length: days }, (_, idx) => ({
        day: idx + 1,
        date: addIsoDays(req.departDate, idx),
        title: isEn ? `Day ${idx + 1} — Manual Schedule` : `Ngày ${idx + 1} — Lịch trình tự lập`,
        totalDistanceKm: 0,
        estimatedDayCostVnd: 0,
        blocks: []
    }));

    return {
        id: `trip-manual-${Date.now()}`,
        mode: 'manual',
        createdAt: new Date().toISOString(),
        request: { ...req, days, lang },
        headline: isEn
            ? `${days}-Day ${dest} Plan (Manual)`
            : `Hành trình ${days} ngày tại ${dest} (Thủ công)`,
        summary: isEn
            ? `Manual offline trip from ${orig} to ${dest} (${req.departDate} → ${req.returnDate}). Add your own hotels, restaurants, and stops on the Map tab or import a JSON plan.`
            : `Kế hoạch thủ công không dùng API key từ ${orig} đến ${dest} (${req.departDate} → ${req.returnDate}). Hãy tự thêm khách sạn, quán ăn, điểm vui chơi ở tab Bản đồ hoặc nhập từ file JSON.`,
        flights: [],
        hotels: [],
        places: [],
        itinerary,
        budget: {
            currency: 'VND',
            totalVnd: 0,
            perPersonVnd: 0,
            items: []
        },
        checklist: isEn
            ? [
                { id: 'ck-m-1', text: 'Add your hotel, restaurants & activities on Map & Places', done: false },
                { id: 'ck-m-2', text: 'Click Optimize Daily Route & Apply to Itinerary', done: false },
                { id: 'ck-m-3', text: 'Export JSON backup to share or reopen on another device', done: false }
            ]
            : [
                { id: 'ck-m-1', text: 'Thêm khách sạn, quán ăn & điểm vui chơi ở tab Bản đồ & Chọn điểm', done: false },
                { id: 'ck-m-2', text: 'Bấm Tối ưu đường đi theo ngày & Áp dụng vào Lịch trình', done: false },
                { id: 'ck-m-3', text: 'Xuất file JSON để sao lưu hoặc mở lại trên thiết bị khác', done: false }
            ],
        sources: [],
        notebookSummary: req.notebookNotes || ''
    };
}
