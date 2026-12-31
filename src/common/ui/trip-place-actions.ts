import { BaseElement, currentLang, defineElement, escapeHtml, hasNonLatinScript, t } from '../../core';
import { copyButtonWithFeedback } from '../data/clipboard.helper';
import {
    buildCopyAddressToastMessage,
    buildCopyLocalAddressToastMessage,
    buildPlaceMapLinks,
    getCopyableEnglishAddress,
    getCopyableLocalAddress,
    type PlaceAddressInput
} from '../place-address-service';
import type { HotelStayContext } from '../formatters/deep-links.helper';
import { renderCopyAddressButton } from './action-cluster';

const MAP_OPEN_SVG = `<svg class="tp-map-open-icon" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21"/><line x1="9" y1="3" x2="9" y2="18"/><line x1="15" y1="6" x2="15" y2="21"/></svg>`;
const LOCATE_PIN_SVG = `<svg class="tp-locate-pin-icon" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>`;

export interface PlaceSelectActionConfig {
    attrName: 'data-select-hotel-id' | 'data-place-pick';
    value: string;
    label: string;
    isSelected: boolean;
    extraClass?: string;
}

export interface PlaceLocateActionConfig {
    attrName: 'data-focus-hotel-map' | 'data-place-focus' | 'data-tl-focus-id';
    value: string;
    ariaLabel?: string;
    title?: string;
}

export interface TripPlaceActionsOptions {
    place: PlaceAddressInput;
    hotelStay?: HotelStayContext;
    variant?: 'card' | 'popup' | 'compact' | 'inline';
    shouldShowMapMenu?: boolean;
    shouldShowCopy?: boolean;
    locateAction?: PlaceLocateActionConfig;
    selectAction?: PlaceSelectActionConfig;
    extraButtonsHtml?: string[];
    className?: string;
}

function renderExtMapItem(cls: string, href: string, label: string): string {
    return `<a class="${cls}" role="menuitem" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a>`;
}

export function renderTripPlaceActions(opts: TripPlaceActionsOptions): string {
    const variant = opts.variant ?? 'card';
    const copyText = getCopyableEnglishAddress(opts.place);
    const links = buildPlaceMapLinks(opts.place, opts.hotelStay);
    const isCn = links.primary === 'amap';
    const shouldShowMapMenu = opts.shouldShowMapMenu !== false;
    const shouldShowCopy = opts.shouldShowCopy !== false && Boolean(copyText);
    const openMapLabel = t('place.openMapMenu');
    const copyTip = t('res.copyAddrTip');
    const copyBtnLabel = t('res.copyBtn');

    const mapItemsHtml = isCn
        ? renderExtMapItem('tp-dir-pop-link is-amap', links.amapUrl, t('place.openAmap'))
            + renderExtMapItem('tp-dir-pop-link', links.googleMapsUrl, t('place.openGoogleMaps'))
            + renderExtMapItem('tp-dir-pop-link', links.appleMapsUrl, t('place.openAppleMaps'))
        : renderExtMapItem('tp-dir-pop-link', links.googleMapsUrl, t('place.openGoogleMaps'))
            + renderExtMapItem('tp-dir-pop-link is-amap', links.amapUrl, t('place.openAmapShort'))
            + renderExtMapItem('tp-dir-pop-link', links.appleMapsUrl, t('place.openAppleMaps'));

    const mapMenuHtml = shouldShowMapMenu
        ? `<details class="tp-dir-more tp-map-open-menu"><summary class="btn btn-sm tp-btn-map-open" role="button" aria-label="${escapeHtml(openMapLabel)}" title="${escapeHtml(openMapLabel)}">${MAP_OPEN_SVG}<span class="tp-map-open-label">${escapeHtml(openMapLabel)}</span><span class="tp-map-open-caret" aria-hidden="true">▾</span></summary><div class="tp-dir-popover" role="menu">${mapItemsHtml}</div></details>`
        : '';

    const copyHtml = shouldShowCopy
        ? renderCopyAddressButton({ copyText, label: copyBtnLabel, tip: copyTip })
        : '';

    const localCopyText = shouldShowCopy ? getCopyableLocalAddress(opts.place) : '';
    const hasNativeCopy = Boolean(localCopyText && (isCn || hasNonLatinScript(localCopyText)));
    const localCopyHtml = hasNativeCopy
        ? `<button type="button" class="btn btn-sm tp-btn-copy-local" data-copy-local-addr="${escapeHtml(localCopyText)}" aria-label="${escapeHtml(t('res.copyLocalTip'))}" title="${escapeHtml(t('res.copyLocalTip'))}">${escapeHtml(t('res.copyLocalShort'))}</button>`
        : '';

    const locateHtml = opts.locateAction
        ? (() => {
            const locLabel = opts.locateAction.ariaLabel || t('place.locateOnMap');
            const locTitle = opts.locateAction.title || locLabel;
            return `<button type="button" class="tp-btn-locate-map" ${opts.locateAction.attrName}="${escapeHtml(opts.locateAction.value)}" aria-label="${escapeHtml(locLabel)}" title="${escapeHtml(locTitle)}">${LOCATE_PIN_SVG}</button>`;
        })()
        : '';

    const selectHtml = opts.selectAction
        ? (() => {
            const sel = opts.selectAction;
            const cls = [
                'btn btn-sm tp-pa-select-btn',
                sel.extraClass || '',
                sel.isSelected ? 'btn-accent is-picked is-selected' : ''
            ].filter(Boolean).join(' ');
            return `<button type="button" class="${escapeHtml(cls)}" ${sel.attrName}="${escapeHtml(sel.value)}" aria-pressed="${sel.isSelected ? 'true' : 'false'}">${escapeHtml(sel.label)}</button>`;
        })()
        : '';

    const extrasHtml = (opts.extraButtonsHtml || []).filter(Boolean).join('');
    const rootCls = ['tp-place-actions tp-dir-group tp-action-cluster', `is-${variant}`, opts.className || ''].filter(Boolean).join(' ');
    return `<trip-place-actions class="${escapeHtml(rootCls)}" variant="${escapeHtml(variant)}" data-en-address="${escapeHtml(copyText)}">${selectHtml}${locateHtml}${mapMenuHtml}${copyHtml}${localCopyHtml}${extrasHtml}</trip-place-actions>`;
}

export class TripPlaceActionsElement extends BaseElement {
    protected override onMount(): void {
        this.listen(this, 'click', ev => {
            const target = ev.target as HTMLElement | null;
            if (!target) return;

            const localCopyBtn = target.closest<HTMLButtonElement>('[data-copy-local-addr]');
            if (localCopyBtn && this.contains(localCopyBtn)) {
                ev.stopPropagation();
                const text = (localCopyBtn.dataset.copyLocalAddr || '').trim();
                if (!text) return;
                copyButtonWithFeedback(localCopyBtn, {
                    text,
                    copiedLabel: t('res.copiedShort'),
                    defaultLabel: t('res.copyLocalShort'),
                    successMsg: buildCopyLocalAddressToastMessage(text, currentLang()),
                    resetMs: 1500
                });
                return;
            }

            const copyBtn = target.closest<HTMLButtonElement>('[data-copy-addr]');
            if (copyBtn && this.contains(copyBtn)) {
                ev.stopPropagation();
                const text = (copyBtn.dataset.copyAddr || this.dataset.enAddress || '').trim();
                if (!text) return;
                copyButtonWithFeedback(copyBtn, {
                    text,
                    copiedLabel: t('res.copiedShort'),
                    defaultLabel: t('res.copyBtn'),
                    successMsg: buildCopyAddressToastMessage(text, currentLang()),
                    resetMs: 1500
                });
                return;
            }

            const summaryEl = target.closest<HTMLElement>('.tp-dir-more > summary');
            if (summaryEl && this.contains(summaryEl)) {
                ev.stopPropagation();
                const currentMenu = summaryEl.parentElement;
                const scopeRoot = this.ownerDocument || document;
                scopeRoot.querySelectorAll<HTMLDetailsElement>('details.tp-dir-more[open]').forEach(openMenu => {
                    if (openMenu !== currentMenu) openMenu.open = false;
                });
                return;
            }

            const popLink = target.closest<HTMLAnchorElement>('.tp-dir-popover .tp-dir-pop-link');
            if (popLink && this.contains(popLink)) {
                ev.stopPropagation();
                const parentMenu = popLink.closest<HTMLDetailsElement>('details.tp-dir-more');
                if (parentMenu) parentMenu.open = false;
                return;
            }

            if (target === this) {
                ev.stopPropagation();
            }
        });
    }
}

export function registerTripPlaceActions(): void {
    defineElement('trip-place-actions', TripPlaceActionsElement);
}
