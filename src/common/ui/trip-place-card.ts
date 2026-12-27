import { BaseElement, currentLang, defineElement, escapeHtml, t, type LangCode } from '../../core';
import { getDisplayAddress, getDisplayPlaceName, type PlaceAddressInput } from '../place-address-service';
import { renderVerifiedBadge } from './action-cluster';
import { getTopicPlaceholderDataUri, normalizeMediaTopic } from './image-fallback.helper';
import { renderSafeImage } from './safe-image';
import { renderTripPlaceActions, type TripPlaceActionsOptions } from './trip-place-actions';
import { renderTripSkeletonPlayer } from './trip-skeleton-player';

export interface TripPlaceCardOptions {
    id: string;
    kind: 'hotel' | 'food' | 'play' | 'place';
    category: string;
    place: PlaceAddressInput;
    lang?: LangCode;
    isSelected: boolean;
    isFocused: boolean;
    coverUrl?: string;
    categoryBadgeLabel: string;
    verifiedSource?: string;
    openStatusLabel?: string;
    openStatusClass?: string;
    priceNote?: string;
    leadingHtml?: string;
    controlsLeadingHtml?: string;
    actions: Omit<TripPlaceActionsOptions, 'place'>;
}

export function renderTripPlaceCard(opts: TripPlaceCardOptions): string {
    const lang = opts.lang ?? currentLang();
    const displayName = getDisplayPlaceName(opts.place, lang);
    const displayAddr = getDisplayAddress(opts.place, lang);
    const topic = normalizeMediaTopic(opts.category);
    const hasCover = Boolean(String(opts.coverUrl || '').trim());
    const fallbackImg = `<img class="tp-place-thumb is-fallback is-loaded is-instant" src="${escapeHtml(getTopicPlaceholderDataUri(topic))}" alt="${escapeHtml(displayName)}" width="44" height="44" data-no-progressive-img="1" data-topic-placeholder="${escapeHtml(topic)}">`;
    const mediaHtml = hasCover
        ? `<span class="tp-place-thumb-frame tp-img-skeleton">${renderTripSkeletonPlayer({ aspect: '16/9', variant: 'thumb', isHidden: false })}${renderSafeImage({
            src: opts.coverUrl,
            alt: displayName,
            className: 'tp-place-thumb',
            width: 44,
            height: 44,
            emptyHtml: fallbackImg,
            topic: opts.category,
            placeName: opts.place.name || displayName
        })}</span>`
        : `<span class="tp-place-thumb-frame is-fallback">${fallbackImg}</span>`;

    return `
    <trip-place-card kind="${escapeHtml(opts.kind)}" data-item-id="${escapeHtml(opts.id)}" selected="${opts.isSelected ? 'true' : 'false'}" focused="${opts.isFocused ? 'true' : 'false'}">
    <trip-item-card kind="${escapeHtml(opts.kind)}" data-item-id="${escapeHtml(opts.id)}" selected="${opts.isSelected ? 'true' : 'false'}" focused="${opts.isFocused ? 'true' : 'false'}">
        ${opts.leadingHtml || ''}
        <div class="tp-place-row-content">
            <button type="button" class="tp-place-row-btn" data-place-focus="${escapeHtml(opts.id)}">
                <span class="tp-place-row-main">
                    ${mediaHtml}
                    <span class="tp-place-row-info">
                        <span class="tp-place-row-top">
                            <strong class="tp-place-name">${escapeHtml(displayName)}</strong>
                            ${renderVerifiedBadge(opts.verifiedSource, t('nb.verifiedBadge'))}
                        </span>
                        <span class="tp-place-row-sub">
                            <span class="tp-cat-pill is-${escapeHtml(opts.category)}">${escapeHtml(opts.categoryBadgeLabel)}</span>
                            ${opts.openStatusLabel ? `<span class="tp-open-badge ${escapeHtml(opts.openStatusClass || 'is-unknown')}">${escapeHtml(opts.openStatusLabel)}</span>` : ''}
                            ${opts.priceNote ? `<span class="tp-mono tp-place-price">${escapeHtml(opts.priceNote)}</span>` : ''}
                        </span>
                        <span class="tp-place-row-addr" title="${escapeHtml(displayAddr)}">📍 ${escapeHtml(displayAddr)}</span>
                    </span>
                </span>
            </button>
            <div class="tp-place-row-controls">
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
