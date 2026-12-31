import { escapeHtml, type LangCode } from '../../core';
import { getLocalPlaceName, type PlaceAddressInput } from '../place-address-service';
import { extractCanonicalMediaFilenameKey } from './place-image-relevance.helper';

export function deduplicateCanonicalDrawerImages(urls: string[]): string[] {
    const out: string[] = [];
    const seen = new Set<string>();
    for (const raw of urls) {
        const clean = String(raw || '').trim();
        if (!clean) continue;
        const canonical = extractCanonicalMediaFilenameKey(clean) || clean.split('?')[0].split('#')[0];
        if (seen.has(canonical)) continue;
        seen.add(canonical);
        out.push(clean);
    }
    return out;
}

export interface DrawerOperationalMeta {
    place: PlaceAddressInput;
    lang: LangCode;
    lastEntry?: string;
    bookingRule?: string;
    crowdTips?: string;
}

export function renderDrawerOperationalMetaHtml(meta: DrawerOperationalMeta): string {
    const isEn = meta.lang === 'en';
    const localName = getLocalPlaceName(meta.place);
    const localAddr = String(meta.place.addressLocal || '').trim();
    const blocks: string[] = [];

    if (localName || localAddr) {
        const nativeLabel = isEn ? 'Local name & address (Amap / DiDi)' : 'Tên & địa chỉ bản địa (dán Amap / DiDi)';
        blocks.push(`
            <div class="tp-drawer-op-row is-native">
                <div class="tp-drawer-op-head">
                    <span class="tp-drawer-op-tag">${escapeHtml(nativeLabel)}</span>
                </div>
                ${localName ? `<strong class="tp-drawer-native-name">${escapeHtml(localName)}</strong>` : ''}
                ${localAddr ? `<span class="tp-drawer-native-addr">${escapeHtml(localAddr)}</span>` : ''}
                <span class="tp-muted tp-drawer-op-hint">${escapeHtml(isEn ? 'Use the 中文/Amap button above to copy in 1 tap.' : 'Bấm nút 中文/Amap ở trên để sao chép 1 chạm.')}</span>
            </div>
        `);
    }

    if (meta.lastEntry) {
        const label = isEn ? 'Last Entry' : 'Nhận khách cuối';
        blocks.push(`
            <div class="tp-drawer-op-row is-hours">
                <span class="tp-drawer-op-tag">${escapeHtml(label)}</span>
                <strong class="tp-mono">${escapeHtml(meta.lastEntry)}</strong>
            </div>
        `);
    }

    if (meta.bookingRule) {
        const label = isEn ? 'Booking & ID Rule' : 'Quy định đặt vé thực danh';
        blocks.push(`
            <div class="tp-drawer-op-row is-rule">
                <span class="tp-drawer-op-tag">${escapeHtml(label)}</span>
                <p>${escapeHtml(meta.bookingRule)}</p>
            </div>
        `);
    }

    if (meta.crowdTips) {
        const label = isEn ? 'Crowd-Avoidance & Saving Tip' : 'Mẹo né đông & tiết kiệm';
        blocks.push(`
            <div class="tp-drawer-op-row is-tip">
                <span class="tp-drawer-op-tag">${escapeHtml(label)}</span>
                <p>${escapeHtml(meta.crowdTips)}</p>
            </div>
        `);
    }

    if (blocks.length === 0) return '';
    return `<section class="tp-drawer-op-box" aria-label="${escapeHtml(isEn ? 'Operational tips' : 'Thông tin thực chiến')}">${blocks.join('')}</section>`;
}
