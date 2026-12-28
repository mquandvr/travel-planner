import { BaseElement, currentLang, defineElement, escapeHtml, getActiveUiPlatform, isOfflineOrDataSaverMode, t, type LangCode, type UiPlatform } from '../../core';
import { getDisplayAddress, getDisplayPlaceName, type PlaceAddressInput } from '../place-address-service';
import { renderVerifiedBadge } from './action-cluster';
import { getTopicPlaceholderDataUri, normalizeMediaTopic } from './image-fallback.helper';
import { getItemImageState, resolveCardImageLifecycle, type ImageResolutionState } from './image-lifecycle.helper';
import { getImageQualityMode } from './image-progressive-state.helper';
import { renderSafeImage } from './safe-image';
import { renderTripPlaceActions, type TripPlaceActionsOptions } from './trip-place-actions';
import { renderTripSkeletonPlayer } from './trip-skeleton-player';

export interface TripPlaceCardOptions {
    id: string;
    kind: 'hotel' | 'food' | 'play' | 'place';
    category: string;
    place: PlaceAddressInput;
    lang?: LangCode;
    platform?: UiPlatform;
    layout?: 'compact' | 'rich';
    surface?: 'hotels' | 'food' | 'play' | 'map' | 'days';
    isSelected: boolean;
    isFocused: boolean;
    coverUrl?: string;
    imageState?: ImageResolutionState;
    categoryBadgeLabel: string;
    verifiedSource?: string;
    openStatusLabel?: string;
    openStatusClass?: string;
    ratingText?: string;
    ratingScale?: '10' | '5';
    highlightText?: string;
    priceNote?: string;
    priceUnitLabel?: string;
    leadingHtml?: string;
    controlsLeadingHtml?: string;
    actions: Omit<TripPlaceActionsOptions, 'place'>;
}

export function renderTripPlaceCard(opts: TripPlaceCardOptions): string {
    const lang = opts.lang ?? currentLang();
    const platform = opts.platform ?? getActiveUiPlatform();
    const layout = opts.layout ?? 'compact';
    const isRich = layout === 'rich';
    const isTabletMinimal = platform === 'tablet' && isRich;
    const displayName = getDisplayPlaceName(opts.place, lang);
    const displayAddr = getDisplayAddress(opts.place, lang);
    const topic = normalizeMediaTopic(opts.category);
    const hasCover = Boolean(String(opts.coverUrl || '').trim());
    const lifecycle = resolveCardImageLifecycle({
        coverUrl: opts.coverUrl,
        resolutionState: opts.imageState ?? getItemImageState(`place:${opts.id}`),
        isOfflineOrTextOnly: isOfflineOrDataSaverMode() || getImageQualityMode() === 'text_only'
    });
    const imgW = isRich ? 148 : 44;
    const imgH = isRich ? 104 : 44;
    const fallbackImg = `<img class="tp-place-thumb is-fallback is-loaded is-instant" src="${escapeHtml(getTopicPlaceholderDataUri(topic))}" alt="${escapeHtml(displayName)}" width="${imgW}" height="${imgH}" data-no-progressive-img="1" data-topic-placeholder="${escapeHtml(topic)}">`;
    const mediaHtml = hasCover
        ? `<span class="tp-place-thumb-frame${isRich ? ' is-rich' : ''} tp-img-skeleton" data-img-state="loading">${renderTripSkeletonPlayer({ aspect: isRich ? '16/10' : '1/1', variant: 'thumb', isHidden: false })}${renderSafeImage({
            src: opts.coverUrl,
            alt: displayName,
            className: 'tp-place-thumb',
            width: imgW,
            height: imgH,
            emptyHtml: fallbackImg,
            topic: opts.category,
            placeName: opts.place.name || displayName
        })}</span>`
        : (lifecycle !== 'exhausted'
            ? `<span class="tp-place-thumb-frame${isRich ? ' is-rich' : ''} tp-img-skeleton" data-img-state="${lifecycle}" aria-busy="true">${renderTripSkeletonPlayer({ aspect: isRich ? '16/10' : '1/1', variant: 'thumb', isHidden: false })}</span>`
            : `<span class="tp-place-thumb-frame${isRich ? ' is-rich' : ''} is-fallback" data-img-state="exhausted">${fallbackImg}</span>`);
    const scoreSuffix = opts.ratingScale === '10' ? '/10' : '/5';
    const surfaceAttr = opts.surface ? ` data-detail-surface="${escapeHtml(opts.surface)}"` : '';

    return `
    <trip-place-card kind="${escapeHtml(opts.kind)}" layout="${escapeHtml(layout)}" data-item-id="${escapeHtml(opts.id)}" selected="${opts.isSelected ? 'true' : 'false'}" focused="${opts.isFocused ? 'true' : 'false'}">
    <trip-item-card kind="${escapeHtml(opts.kind)}" data-item-id="${escapeHtml(opts.id)}" selected="${opts.isSelected ? 'true' : 'false'}" focused="${opts.isFocused ? 'true' : 'false'}">
        ${opts.leadingHtml || ''}
        <div class="tp-place-row-content${isRich ? ' is-rich' : ''}">
            <button type="button" class="tp-place-row-btn" data-open-detail-place="${escapeHtml(opts.id)}"${surfaceAttr}>
                <span class="tp-place-row-main${isRich ? ' is-rich' : ''}">
                    ${mediaHtml}
                    <span class="tp-place-row-info">
                        <span class="tp-place-row-top">
                            <strong class="tp-place-name">${escapeHtml(displayName)}</strong>
                            ${opts.ratingText ? `<span class="tp-place-rating-pill tp-mono">★ ${escapeHtml(opts.ratingText)}<small>${scoreSuffix}</small></span>` : ''}
                            ${renderVerifiedBadge(opts.verifiedSource, t('nb.verifiedBadge'))}
                        </span>
                        <span class="tp-place-row-sub">
                            <span class="tp-cat-pill is-${escapeHtml(opts.category)}">${escapeHtml(opts.categoryBadgeLabel)}</span>
                            ${opts.openStatusLabel ? `<span class="tp-open-badge ${escapeHtml(opts.openStatusClass || 'is-unknown')}">${escapeHtml(opts.openStatusLabel)}</span>` : ''}
                            ${!isTabletMinimal && opts.priceNote ? `<span class="tp-mono tp-place-price">${escapeHtml(opts.priceNote)}</span>` : ''}
                        </span>
                        <span class="tp-place-row-addr" title="${escapeHtml(displayAddr)}">📍 ${escapeHtml(displayAddr)}</span>
                        ${isRich && !isTabletMinimal && opts.highlightText ? `<span class="tp-place-row-hl">${escapeHtml(opts.highlightText)}</span>` : ''}
                    </span>
                </span>
            </button>
            <div class="tp-place-row-controls${isTabletMinimal ? ' tp-place-tablet-aside' : ''}">
                ${isTabletMinimal && opts.priceNote ? `<div class="tp-place-tablet-price-box"><strong class="tp-mono tp-place-tablet-price">${escapeHtml(opts.priceNote)}</strong>${opts.priceUnitLabel ? `<span class="tp-place-tablet-unit">${escapeHtml(opts.priceUnitLabel)}</span>` : ''}</div>` : ''}
                ${opts.controlsLeadingHtml || ''}
                ${renderTripPlaceActions({
                    ...opts.actions,
                    place: opts.place
                })}
            </div>
        </div>
    </trip-item-card>
    </trip-place-card>`;
}

export class TripPlaceCardElement extends BaseElement {
    static readonly observedAttributes = ['selected', 'focused'];

    protected override onMount(): void {
        this.syncCardClasses();
    }

    attributeChangedCallback(): void {
        if (this.isMounted) this.syncCardClasses();
    }

    public syncCardClasses(): void {
        const isSelected = this.getAttribute('selected') === 'true';
        const isFocused = this.getAttribute('focused') === 'true';
        const itemCard = this.querySelector<HTMLElement>('trip-item-card');
        if (itemCard) {
            itemCard.setAttribute('selected', isSelected ? 'true' : 'false');
            itemCard.setAttribute('focused', isFocused ? 'true' : 'false');
        }
    }
}

export function registerTripPlaceCard(): void {
    defineElement('trip-place-card', TripPlaceCardElement);
}
