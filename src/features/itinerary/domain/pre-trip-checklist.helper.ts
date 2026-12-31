import type { ChecklistItem, LangCode, TripPlan } from '../../../core';
import { isChinaDestination } from '../../../common';
import { detectHolidayPeakAdvisory } from './lunar-calendar.helper';

export function computeDueIsoDate(departDate: string, offsetDays: number): string {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(departDate || '').trim());
    if (!m) return '';
    const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) - offsetDays));
    return dt.toISOString().slice(0, 10);
}

export function formatShortDueDate(isoDate: string): string {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoDate || '').trim());
    return m ? `${m[3]}/${m[2]}` : '';
}

function collectTripTextBlob(plan: TripPlan): string {
    const parts = [
        plan.request.destination,
        ...(plan.request.sideCities || []),
        ...(plan.places || []).map(p => `${p.name} ${p.city || ''}`),
        ...(plan.itinerary || []).map(d => `${d.city || ''} ${d.blocks.map(b => b.place).join(' ')}`)
    ];
    return parts.join(' ').toLowerCase();
}

export function buildSmartCountdownChecklist(plan: TripPlan, lang: LangCode): ChecklistItem[] {
    const isEn = lang === 'en';
    const dep = plan.request.departDate || '';
    const dest = plan.request.destination || '';
    const blob = collectTripTextBlob(plan);
    const isCn = isChinaDestination(dest, blob);
    const hasHsr = (plan.interCityLegs || []).some(l => l.mode === 'hsr')
        || (plan.trains || []).some(tr => tr.selected)
        || (isCn && (plan.request.sideCities || []).length > 0);
    const hasShanghai = /shanghai|thượng hải|thuong hai/.test(blob);
    const hasDisney = /disneyland|disney/.test(blob);
    const hasSuzhou = /suzhou|tô châu|to chau|humble administrator|chuyết chính viên/.test(blob);
    const hasHangzhou = /hangzhou|hàng châu|hang chau|lingyin|linh ẩn/.test(blob);
    const holiday = detectHolidayPeakAdvisory(dep, plan.request.returnDate || dep, dest, lang);

    const generated: ChecklistItem[] = [];
    const pushItem = (item: ChecklistItem) => { generated.push(item); };

    if (holiday.isPeak) {
        pushItem({
            id: 'ck-peak-hotel',
            text: isEn
                ? `${holiday.badgeEn}: Lock in hotels across all cities immediately before holiday surcharges spike`
                : `${holiday.badgeVi}: Chốt sớm khách sạn các chặng ngay từ bây giờ vì trùng dịp lễ cao điểm`,
            done: false, dueOffsetDays: 30, priority: 'critical', category: 'booking',
            channel: 'Trip.com / Agoda', status: 'todo'
        });
    }

    if (isCn && hasHsr) {
        pushItem({
            id: 'ck-cn-hsr-15d',
            text: isEn
                ? 'China HSR tickets release 15 days prior — verify ticket issuance on Trip.com / 12306'
                : 'Vé tàu cao tốc Trung Quốc mở trước 15 ngày — kiểm tra trạng thái đã xuất vé trên Trip.com / 12306',
            done: false, dueOffsetDays: 15, dueDate: computeDueIsoDate(dep, 15),
            priority: 'critical', category: 'booking', channel: 'Trip.com / 12306', status: 'pending'
        });
    }

    if (hasDisney && hasShanghai) {
        pushItem({
            id: 'ck-sh-disney-10d',
            text: isEn
                ? 'Book Shanghai Disneyland Early Bird (10–15 days prior) with exact passport number; check DPA & banned items'
                : 'Đặt vé Shanghai Disneyland Early Bird trước 10–15 ngày bằng đúng số hộ chiếu (tiết kiệm ¥50–70/vé, nhớ đồ cấm mang vào cổng)',
            done: false, dueOffsetDays: 12, dueDate: computeDueIsoDate(dep, 12),
            priority: 'critical', category: 'booking', channel: 'Shanghai Disney App', status: 'todo'
        });
    }

    if (hasSuzhou) {
        pushItem({
            id: 'ck-sz-garden-7d',
            text: isEn
                ? 'Reserve Humble Administrator\'s Garden (afternoon slot 14:30–16:30) with passport 7 days ahead'
                : 'Đặt vé thực danh Chuyết Chính Viên bằng hộ chiếu trước 7 ngày (ưu tiên slot chiều 14:30–16:30 né đoàn tour)',
            done: false, dueOffsetDays: 7, dueDate: computeDueIsoDate(dep, 7),
            priority: 'high', category: 'booking', channel: 'WeChat / Trip.com', status: 'todo'
        });
    }

    if (hasHangzhou) {
        pushItem({
            id: 'ck-hz-lingyin-7d',
            text: isEn
                ? 'Reserve FREE Lingyin Temple & Feilai Feng slot 7 days ahead at 08:00 CN time (no walk-ins accepted)'
                : 'Đặt slot MIỄN PHÍ Chùa Linh Ẩn & Phi Lai Phong trước 7 ngày lúc 08:00 (không nhận khách vãng lai!)',
            done: false, dueOffsetDays: 7, dueDate: computeDueIsoDate(dep, 7),
            priority: 'critical', category: 'booking', channel: 'Alipay / WeChat Mini-program', status: 'todo'
        });
    }

    if (isCn) {
        pushItem({
            id: 'ck-cn-pay-apps',
            text: isEn
                ? 'Set up Alipay + WeChat Pay (Visa/Mastercard; note 3% fee on single payments >¥200) & install Amap / Apple Maps'
                : 'Cài Alipay + WeChat Pay (liên kết Visa/Mastercard; giao dịch >¥200 thu phí 3%) & cài Amap / Apple Maps',
            done: false, dueOffsetDays: 3, dueDate: computeDueIsoDate(dep, 3),
            priority: 'critical', category: 'payment', channel: 'Alipay / WeChat / Amap', status: 'todo'
        });
        pushItem({
            id: 'ck-cn-esim',
            text: isEn
                ? 'Activate China eSIM / roaming with built-in firewall bypass for Google Maps, Zalo & messaging'
                : 'Chuẩn bị eSIM Trung Quốc (hoặc roaming) vượt tường lửa sẵn để dùng Google Maps, Zalo, Facebook',
            done: false, dueOffsetDays: 2, dueDate: computeDueIsoDate(dep, 2),
            priority: 'high', category: 'apps', channel: 'eSIM Online', status: 'todo'
        });
    }

    if (hasShanghai) {
        pushItem({
            id: 'ck-sh-toiletries',
            text: isEn
                ? 'Shanghai hotel rule: bring personal toothbrush, comb & razor (hotels do not proactively supply disposables)'
                : 'Quy định KS Thượng Hải: tự mang bàn chải, lược, dao cạo (khách sạn không chủ động cấp đồ dùng 1 lần)',
            done: false, dueOffsetDays: 1, dueDate: computeDueIsoDate(dep, 1),
            priority: 'tip', category: 'onsite', channel: isEn ? 'Packing' : 'Hành lý', status: 'todo'
        });
    }

    if (hasHsr || plan.guide?.isInternational) {
        pushItem({
            id: 'ck-transit-buffers',
            text: isEn
                ? 'Keep original passport on hand; arrive ~1h before HSR trains (gates close 5m prior) & 3h before international flights'
                : 'Luôn mang hộ chiếu gốc; có mặt tại ga tàu cao tốc sớm ~1 giờ (gate đóng trước 5p) & sân bay quốc tế trước 3 giờ',
            done: false, dueOffsetDays: 0, priority: 'critical', category: 'documents',
            channel: isEn ? 'On-site rule' : 'Quy tắc di chuyển', status: 'todo'
        });
    }

    // Preserve user's existing items & checked state without duplicates
    const existing = Array.isArray(plan.checklist) ? plan.checklist : [];
    const doneById = new Map(existing.map(it => [it.id, Boolean(it.done)]));
    const merged: ChecklistItem[] = generated.map(g => ({
        ...g,
        done: doneById.get(g.id) ?? g.done,
        status: (doneById.get(g.id) ?? g.done) ? 'done' : g.status
    }));

    const seenIds = new Set(merged.map(m => m.id));
    for (const oldItem of existing) {
        if (!seenIds.has(oldItem.id)) merged.push(oldItem);
    }

    return merged;
}
