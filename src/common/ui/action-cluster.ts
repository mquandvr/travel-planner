import { escapeHtml } from '../../core';
import { buildMapLinks, type MapLinksInput } from '../formatters/map-links.helper';

const COPY_SVG = `<svg class="tp-copy-icon-default" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`;
const CHECK_SVG = `<svg class="tp-copy-icon-done" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>`;
const MAP_PIN_SVG = `<svg class="tp-map-open-icon" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>`;
export const CLOSE_ICON_SVG = `<svg class="tp-close-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;

export interface CloseButtonOptions {
    id?: string;
    ariaLabel: string;
    className?: string;
    title?: string;
    dataAttrs?: Record<string, string>;
    isCompact?: boolean;
}

export function renderCloseButton(opts: CloseButtonOptions): string {
    const classes = ['tp-close-btn', opts.isCompact ? 'is-compact' : '', opts.className || ''].filter(Boolean).join(' ');
    const idAttr = opts.id ? ` id="${escapeHtml(opts.id)}"` : '';
    const safeLabel = escapeHtml(opts.ariaLabel);
    const titleAttr = ` title="${escapeHtml(opts.title || opts.ariaLabel)}"`;
    const extraAttrs = opts.dataAttrs
        ? Object.entries(opts.dataAttrs).map(([k, v]) => ` ${escapeHtml(k)}="${escapeHtml(v)}"`).join('')
        : '';
    return `<button type="button" class="${escapeHtml(classes)}"${idAttr}${extraAttrs} aria-label="${safeLabel}"${titleAttr}>${CLOSE_ICON_SVG}</button>`;
}

export interface ActionClusterOptions {
    className?: string;
    ariaLabel?: string;
}

export function renderActionCluster(
    buttonsHtml: string[],
    opts: ActionClusterOptions = {}
): string {
    const cls = opts.className ? `tp-action-cluster ${opts.className}` : 'tp-action-cluster';
    const aria = opts.ariaLabel ? ` role="group" aria-label="${escapeHtml(opts.ariaLabel)}"` : '';
    const inner = buttonsHtml.filter(Boolean).join('');
    return `<div class="${escapeHtml(cls)}"${aria}>${inner}</div>`;
}

export interface CopyAddressButtonOptions {
    copyText: string;
    label: string;
    tip: string;
    className?: string;
}

export function renderCopyAddressButton(opts: CopyAddressButtonOptions): string {
    const cls = opts.className ? `tp-btn-copy-addr is-icon-only ${opts.className}` : 'tp-btn-copy-addr is-icon-only';
    const safeTip = escapeHtml(opts.tip);
    return `<button type="button" class="${escapeHtml(cls)}" data-copy-addr="${escapeHtml(opts.copyText)}" title="${safeTip}" aria-label="${safeTip}">${COPY_SVG}${CHECK_SVG}</button>`;
}

export interface MapLinkClusterLabels {
    openMap?: string;
    directionsLabel?: string;
    amap: string;
    amapShort: string;
    googleMaps: string;
    appleMaps: string;
    moreMaps: string;
    copyBtn: string;
    copyTip: string;
}

export interface MapLinkClusterOptions extends MapLinksInput {
    variant?: 'card' | 'popup' | 'inline-link';
    copyText?: string;
    labels: MapLinkClusterLabels;
}

function renderExternalLink(cls: string, href: string, label: string, isMenuItem = false): string {
    const roleAttr = isMenuItem ? ' role="menuitem"' : '';
    return `<a class="${cls}"${roleAttr} href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a>`;
}

export function renderMapLinkCluster(opts: MapLinkClusterOptions): string {
    const links = buildMapLinks(opts);
    const isCn = links.primary === 'amap';
    const { labels } = opts;
    const openMapLabel = labels.openMap || labels.moreMaps;
    const mapMenuItems = isCn
        ? renderExternalLink('tp-dir-pop-link is-amap', links.amapUrl, labels.amap, true)
            + renderExternalLink('tp-dir-pop-link', links.googleMapsUrl, labels.googleMaps, true)
            + renderExternalLink('tp-dir-pop-link', links.appleMapsUrl, labels.appleMaps, true)
        : renderExternalLink('tp-dir-pop-link', links.googleMapsUrl, labels.googleMaps, true)
            + renderExternalLink('tp-dir-pop-link is-amap', links.amapUrl, labels.amapShort, true)
            + renderExternalLink('tp-dir-pop-link', links.appleMapsUrl, labels.appleMaps, true);

    if (opts.variant === 'inline-link') {
        const dirText = escapeHtml(openMapLabel);
        return `<details class="tp-dir-more tp-dir-inline-menu"><summary class="tp-dir-link-trigger" aria-label="${dirText}">${dirText} <span class="tp-map-open-caret" aria-hidden="true">▾</span></summary><div class="tp-dir-popover" role="menu">${mapMenuItems}</div></details>`;
    }

    const copyHtml = opts.copyText
        ? renderCopyAddressButton({
            copyText: opts.copyText,
            label: labels.copyBtn,
            tip: labels.copyTip
        })
        : '';
    const safeOpenLabel = escapeHtml(openMapLabel);
    const popupCls = opts.variant === 'popup' ? ' is-popup' : '';
    return `<div class="tp-dir-group tp-action-cluster${popupCls}"><details class="tp-dir-more tp-map-open-menu"><summary class="btn btn-sm tp-btn-map-open" role="button" aria-label="${safeOpenLabel}" title="${safeOpenLabel}">${MAP_PIN_SVG}<span class="tp-map-open-label">${safeOpenLabel}</span><span class="tp-map-open-caret" aria-hidden="true">▾</span></summary><div class="tp-dir-popover" role="menu">${mapMenuItems}</div></details>${copyHtml}</div>`;
}

export function renderVerifiedBadge(verifiedSource?: string, label = 'Verified'): string {
    const source = String(verifiedSource || '').trim();
    if (!source) return '';
    return `<span class="tp-verified-badge" title="${escapeHtml(source)}">✓ ${escapeHtml(label)}</span>`;
}

export function bindMapLinkClusters(
    root: ParentNode,
    onCopyAddress: (buttonElement: HTMLButtonElement) => void,
    shouldSkipMapPopup = false
): void {
    root.querySelectorAll<HTMLElement>('.tp-dir-group').forEach(groupElement => {
        if (shouldSkipMapPopup && groupElement.closest('.tp-map-popup')) return;
        if (groupElement.dataset.dirBound === '1') return;
        groupElement.dataset.dirBound = '1';
        groupElement.addEventListener('click', e => {
            e.stopPropagation();
        });
    });

    root.querySelectorAll<HTMLElement>('.tp-dir-more > summary').forEach(summaryElement => {
        if (shouldSkipMapPopup && summaryElement.closest('.tp-map-popup')) return;
        if (summaryElement.dataset.dirSummaryBound === '1') return;
        summaryElement.dataset.dirSummaryBound = '1';
        summaryElement.addEventListener('click', e => {
            e.stopPropagation();
            const currentMenu = summaryElement.parentElement;
            root.querySelectorAll<HTMLDetailsElement>('details.tp-dir-more[open]').forEach(openMenu => {
                if (openMenu !== currentMenu) openMenu.open = false;
            });
        });
    });

    root.querySelectorAll<HTMLAnchorElement>('.tp-dir-popover .tp-dir-pop-link').forEach(linkElement => {
        if (shouldSkipMapPopup && linkElement.closest('.tp-map-popup')) return;
        if (linkElement.dataset.dirLinkBound === '1') return;
        linkElement.dataset.dirLinkBound = '1';
        linkElement.addEventListener('click', e => {
            e.stopPropagation();
            const parentMenu = linkElement.closest<HTMLDetailsElement>('details.tp-dir-more');
            if (parentMenu) parentMenu.open = false;
        });
    });

    root.querySelectorAll<HTMLButtonElement>('[data-copy-addr]').forEach(copyButton => {
        if (shouldSkipMapPopup && copyButton.closest('.tp-map-popup')) return;
        if (copyButton.dataset.copyBound === '1') return;
        copyButton.dataset.copyBound = '1';
        copyButton.addEventListener('click', e => {
            e.stopPropagation();
            onCopyAddress(copyButton);
        });
    });
}
