import { escapeHtml } from '../../core';
import { buildMapLinks, type MapLinksInput } from '../formatters/map-links.helper';

const COPY_SVG = `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`;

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
    const cls = opts.className ? `tp-btn-copy-addr ${opts.className}` : 'tp-btn-copy-addr';
    const safeTip = escapeHtml(opts.tip);
    return `<button type="button" class="${escapeHtml(cls)}" data-copy-addr="${escapeHtml(opts.copyText)}" title="${safeTip}" aria-label="${safeTip}">${COPY_SVG}<span class="tp-copy-label">${escapeHtml(opts.label)}</span></button>`;
}

export interface MapLinkClusterLabels {
    amap: string;
    amapShort: string;
    googleMaps: string;
    appleMaps: string;
    moreMaps: string;
    copyBtn: string;
    copyTip: string;
}

export interface MapLinkClusterOptions extends MapLinksInput {
    variant?: 'card' | 'popup';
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
    const primaryLinks = isCn
        ? renderExternalLink('btn btn-sm tp-btn-gmaps tp-btn-map-primary is-amap', links.amapUrl, labels.amap)
            + renderExternalLink('btn btn-sm tp-btn-map-alt', links.googleMapsUrl, labels.googleMaps)
        : renderExternalLink('btn btn-sm tp-btn-gmaps tp-btn-map-primary', links.googleMapsUrl, labels.googleMaps);
    const copyHtml = opts.copyText
        ? renderCopyAddressButton({
            copyText: opts.copyText,
            label: labels.copyBtn,
            tip: labels.copyTip
        })
        : '';
    const popItems = (isCn ? '' : renderExternalLink('tp-dir-pop-link', links.amapUrl, labels.amapShort, true))
        + renderExternalLink('tp-dir-pop-link', links.appleMapsUrl, labels.appleMaps, true);
    const moreLabel = escapeHtml(labels.moreMaps);
    const popupCls = opts.variant === 'popup' ? ' is-popup' : '';
    return `<div class="tp-dir-group tp-action-cluster${popupCls}">${primaryLinks}${copyHtml}<details class="tp-dir-more"><summary class="btn btn-sm tp-btn-map-more" aria-label="${moreLabel}" title="${moreLabel}">▾</summary><div class="tp-dir-popover" role="menu">${popItems}</div></details></div>`;
}
