import type { LangCode, PackingItem, TripPlan } from '../../../core';
import { isChinaDestination } from '../../../common';

export interface LuggageConstraintAdvisory {
    hasConflict: boolean;
    airlineSummary: string;
    railSummary: string;
    recommendation: string;
    powerbankRule: string;
}

function getTripTempRange(plan: TripPlan): { minC: number; maxC: number; hasRainRisk: boolean } {
    const days = plan.weather?.destination?.days || [];
    if (days.length > 0) {
        const minC = Math.min(...days.map(d => d.minC));
        const maxC = Math.max(...days.map(d => d.maxC));
        const hasRainRisk = days.some(d => d.rainProb >= 35);
        return { minC, maxC, hasRainRisk };
    }
    return {
        minC: plan.weather?.destination?.avgMinC ?? 18,
        maxC: plan.weather?.destination?.avgMaxC ?? 27,
        hasRainRisk: false
    };
}

export function buildLuggageConstraintAdvisory(plan: TripPlan, lang: LangCode): LuggageConstraintAdvisory {
    const isEn = lang === 'en';
    const dest = plan.request.destination || '';
    const sideBlob = (plan.request.sideCities || []).join(' ');
    const isCn = isChinaDestination(dest, sideBlob);
    const hasHsr = (plan.interCityLegs || []).some(l => l.mode === 'hsr')
        || (plan.trains || []).some(tr => tr.selected && tr.trainType === 'high-speed')
        || (isCn && (plan.request.sideCities || []).length > 0);
    const hasFlight = (plan.flights || []).length > 0 || plan.guide?.isInternational;

    if (isCn && hasHsr && hasFlight) {
        return {
            hasConflict: true,
            airlineSummary: isEn
                ? 'Flight allowance: 5–7 kg carry-on + 20–23 kg checked (<=158 cm)'
                : 'Hạn mức máy bay: 5–7 kg xách tay + 20–23 kg ký gửi (<=158 cm)',
            railSummary: isEn
                ? 'China HSR free limit: <=20 kg/person & L+W+H <=130 cm'
                : 'Tàu cao tốc Trung Quốc: miễn phí <=20 kg/người & tổng 3 chiều <=130 cm',
            recommendation: isEn
                ? 'Pack each suitcase <=18–20 kg and compact (<=130 cm) despite 23 kg flight limit so you breeze through HSR security.'
                : 'Đóng gọn mỗi vali <=18–20 kg & tổng 3 chiều <=130 cm (dù máy bay cho 23 kg) để không bị chặn khi lên tàu cao tốc.',
            powerbankRule: isEn
                ? 'Powerbanks (10,000–20,000 mAh, <=100Wh, clear label) MUST stay in CARRY-ON only — strictly banned from checked luggage.'
                : 'Sạc dự phòng (10.000–20.000 mAh, <=100Wh, rõ thông số) BẮT BUỘC để HÀNH LÝ XÁCH TAY — cấm ký gửi!'
        };
    }

    return {
        hasConflict: false,
        airlineSummary: isEn
            ? 'Standard flight allowance: 7 kg carry-on + 20–23 kg checked (verify ticket class).'
            : 'Hạn mức bay tiêu chuẩn: 7 kg xách tay + 20–23 kg ký gửi (kiểm tra theo hạng vé).',
        railSummary: hasHsr
            ? (isEn ? 'High-speed rail: keep suitcases compact for overhead racks.' : 'Tàu cao tốc: nên dùng vali gọn để vừa khoang hành lý.')
            : '',
        recommendation: isEn
            ? 'Keep documents, medication, and lithium batteries in carry-on.'
            : 'Giữ giấy tờ gốc, thuốc cá nhân và pin/sạc dự phòng trong hành lý xách tay.',
        powerbankRule: isEn
            ? 'Powerbanks MUST be in carry-on luggage only (never checked).'
            : 'Sạc dự phòng BẮT BUỘC để trong hành lý xách tay (cấm ký gửi).'
    };
}

export function buildSmartPackingList(plan: TripPlan, lang: LangCode): PackingItem[] {
    const isEn = lang === 'en';
    const { minC, maxC, hasRainRisk } = getTripTempRange(plan);
    const blob = [plan.request.destination, ...(plan.request.sideCities || []), ...(plan.places || []).map(p => p.name)].join(' ').toLowerCase();
    const isCn = isChinaDestination(plan.request.destination, blob);
    const hasShanghai = /shanghai|thượng hải|thuong hai/.test(blob);
    const hasDisney = /disneyland|disney/.test(blob);
    const isColdWinter = minC <= 6;
    const isCool = minC > 6 && minC <= 15;
    const days = Math.max(1, Number(plan.request.days || 4));
    const socksQty = Math.min(10, Math.max(3, days));

    const items: PackingItem[] = [];

    if (isColdWinter) {
        items.push(
            {
                id: 'pk-thermal', group: 'clothing',
                label: isEn ? 'Thermal base layer (Heattech)' : 'Áo giữ nhiệt (Heattech / lớp trong)',
                qty: '3–4', essential: 'required', luggageZone: 'checked', packed: false,
                note: isEn ? `Essential for ${minC}–${maxC}°C chilly mornings & windy waterfronts.` : `Mặc sát người; giữ ấm buổi sáng sớm & gió lạnh (${minC}–${maxC}°C).`
            },
            {
                id: 'pk-midlayer', group: 'clothing',
                label: isEn ? 'Fleece / Wool sweater (mid-layer)' : 'Áo len / nỉ / sweater lớp giữa',
                qty: '2–3', essential: 'required', luggageZone: 'checked', packed: false,
                note: isEn ? 'Easy to peel off inside heated Metro stations & malls.' : 'Phối kiểu layer dễ cởi khi vào Metro / TTTM có sưởi.'
            },
            {
                id: 'pk-down-coat', group: 'clothing',
                label: isEn ? 'Windproof down / insulated jacket' : 'Áo khoác phao lông vũ / dạ dày cản gió',
                qty: '1–2', essential: 'required', luggageZone: 'either', packed: false,
                note: isEn ? 'Prefer hooded or water-repellent shell for winter drizzle.' : 'Ưu tiên có mũ trùm hoặc chống thấm nhẹ nếu gặp mưa phùn.'
            },
            {
                id: 'pk-winter-acc', group: 'clothing',
                label: isEn ? 'Scarf, touchscreen gloves & beanie' : 'Khăn quàng cổ, găng tay cảm ứng, mũ len',
                qty: '1 set', essential: 'recommended', luggageZone: 'carry_on', packed: false,
                note: isEn ? 'Crucial for outdoor evening shows & waterfront walks.' : 'Rất cần khi dạo bờ sông / xem pháo hoa buổi tối ngoài trời.'
            }
        );
    } else if (isCool) {
        items.push(
            {
                id: 'pk-light-jacket', group: 'clothing',
                label: isEn ? 'Light windbreaker & cardigan' : 'Áo khoác gió nhẹ & áo dài tay',
                qty: '2', essential: 'required', luggageZone: 'checked', packed: false,
                note: isEn ? `Comfortable layering for ${minC}–${maxC}°C.` : `Phù hợp nhiệt độ mát lạnh ${minC}–${maxC}°C.`
            }
        );
    } else {
        items.push(
            {
                id: 'pk-breathable', group: 'clothing',
                label: isEn ? 'Breathable tees, sun hat & sunglasses' : 'Quần áo thoáng mát, mũ & kính râm',
                qty: `${Math.min(7, days)}`, essential: 'required', luggageZone: 'checked', packed: false,
                note: isEn ? `Warm weather ${minC}–${maxC}°C.` : `Thời tiết ấm áp ${minC}–${maxC}°C.`
            }
        );
    }

    items.push(
        {
            id: 'pk-shoes', group: 'clothing',
            label: isEn ? 'Cushioned walking shoes + thick socks' : 'Giày thể thao êm chân, đế bám tốt + tất',
            qty: isEn ? `1–2 pairs / ${socksQty} socks` : `1–2 đôi / ${socksQty} đôi tất`,
            essential: 'required', luggageZone: 'either', packed: false,
            note: isEn ? 'High daily step count; choose non-slip soles.' : 'Đi bộ nhiều mỗi ngày; tránh đế trơn khi đường ẩm.'
        },
        {
            id: 'pk-toiletries', group: 'toiletries',
            label: isEn ? 'Personal toothbrush, toothpaste, comb & skincare (<100ml)' : 'Bàn chải, kem đánh răng, lược, dưỡng ẩm (<100ml)',
            qty: '1 kit', essential: hasShanghai ? 'required' : 'recommended', luggageZone: 'checked', packed: false,
            note: hasShanghai
                ? (isEn ? 'Shanghai hotels do NOT proactively provide disposable toiletries.' : 'Khách sạn Thượng Hải KHÔNG chủ động cấp bàn chải, lược, dao cạo dùng 1 lần.')
                : (isEn ? 'Keep liquids <=100ml per bottle if carried on.' : 'Chất lỏng mang xách tay phải <=100ml/chai.')
        },
        {
            id: 'pk-powerbank', group: 'electronics',
            label: isEn ? 'Powerbank (10,000–20,000 mAh) + charging cables' : 'Sạc dự phòng (10.000–20.000 mAh) + cáp sạc',
            qty: '1–2', essential: 'required', luggageZone: 'carry_on', packed: false,
            note: isEn ? 'CARRY-ON ONLY (banned in checked luggage). Heavy map/payment app usage.' : 'Để trong HÀNH LÝ XÁCH TAY (cấm ký gửi!). Mở bản đồ & app thanh toán rất tốn pin.'
        },
        {
            id: 'pk-adapter', group: 'electronics',
            label: isEn ? 'Universal travel plug adapter' : 'Ổ cắm chuyển đổi đa năng',
            qty: '1', essential: isCn || plan.guide?.isInternational ? 'required' : 'recommended', luggageZone: 'carry_on', packed: false,
            note: isCn ? (isEn ? 'China uses flat Type A/I plugs.' : 'Trung Quốc dùng chấu dẹt / 3 chấu chéo.') : undefined
        },
        {
            id: 'pk-docs', group: 'documents',
            label: isEn ? 'Original passport, printed vouchers, insurance & backup cash' : 'Hộ chiếu gốc, bản in vé/KS, bảo hiểm & ít tiền mặt dự phòng',
            qty: '1 pouch', essential: 'required', luggageZone: 'carry_on', packed: false,
            note: isCn ? (isEn ? 'Keep ¥300–500 cash backup if Alipay fails; passport scanned at HSR & sights.' : 'Đổi sẵn ~¥300–500 tiền mặt dự phòng; quét hộ chiếu gốc lên tàu & vào cổng.') : undefined
        },
        {
            id: 'pk-essentials', group: 'essentials',
            label: isEn
                ? `Basic meds${hasRainRisk || isColdWinter ? ', foldable umbrella' : ''}${hasDisney ? ', empty water bottle' : ''}`
                : `Thuốc cơ bản${hasRainRisk || isColdWinter ? ', ô gấp gọn' : ''}${hasDisney ? ', bình nước rỗng' : ''}`,
            qty: '1 set', essential: 'recommended', luggageZone: 'carry_on', packed: false,
            note: hasDisney
                ? (isEn ? 'Empty bottle can be refilled free inside Disneyland.' : 'Bình nước rỗng mang vào Disneyland lấy nước miễn phí; tháng 2 hay mưa phùn.')
                : undefined
        }
    );

    const existing = Array.isArray(plan.packingList) ? plan.packingList : [];
    const packedById = new Map(existing.map(it => [it.id, Boolean(it.packed)]));
    const merged = items.map(it => ({ ...it, packed: packedById.get(it.id) ?? it.packed }));
    const seen = new Set(merged.map(it => it.id));
    for (const custom of existing) {
        if (!seen.has(custom.id)) merged.push(custom);
    }
    return merged;
}
