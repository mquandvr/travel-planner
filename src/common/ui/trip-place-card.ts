import { BaseElement, currentLang, defineElement, escapeHtml, getActiveUiPlatform, isOfflineOrDataSaverMode, t, type LangCode, type UiPlatform } from '../../core';
import { getDisplayAddress, getDisplayPlaceName, type PlaceAddressInput } from '../place-address-service';
import { renderVerifiedBadge } from './action-cluster';
import { getTopicPlaceholderDataUri, normalizeMediaTopic } from './image-fallback.helper';
import { getItemImageState, resolveCardImageLifecycle, type ImageResolutionState } from './image-lifecycle.helper';
import { getImageQualityMode } from './image-progressive-state.helper';
import { extractCanonicalMediaFilenameKey } from './place-image-relevance.helper';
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
    images?: string[];
    activePhotoIdx?: number;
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

function collectCardGalleryUrls(coverUrl?: string, images?: string[]): string[] {
    const out: string[] = [];
    const seen = new Set<string>();
    for (const raw of [...(images || []), coverUrl]) {
        const clean = String(raw || '').trim();
        if (!clean) continue;
        const key = extractCanonicalMediaFilenameKey(clean) || clean;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(clean);
        if (out.length >= 5) break;
    }
    return out;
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
    const galleryUrls = collectCardGalleryUrls(opts.coverUrl, opts.images);
    const activeIdx = galleryUrls.length > 0 ? Math.min(Math.max(0, opts.activePhotoIdx || 0), galleryUrls.length - 1) : 0;
    const activeCover = galleryUrls[activeIdx] || '';
    const hasCover = Boolean(activeCover);
    const hasMultiPhotos = galleryUrls.length > 1;
    const lifecycle = resolveCardImageLifecycle({
        coverUrl: activeCover,
        resolutionState: opts.imageState ?? getItemImageState(`place:${opts.id}`),
        isOfflineOrTextOnly: isOfflineOrDataSaverMode() || getImageQualityMode() === 'text_only'
    });
    const imgW = isRich ? 196 : 96;
    const imgH = isRich ? 132 : 84;
    const photoUnit = t('hotel.photoCount');
    const compactBadgeHtml = !isRich && hasMultiPhotos
        ? `<span class="tp-thumb-photo-badge tp-mono" aria-hidden="true">${galleryUrls.length} ${escapeHtml(photoUnit)}</span>`
        : '';
    const fallbackImg = `<img class="tp-place-thumb is-fallback is-loaded is-instant" src="${escapeHtml(getTopicPlaceholderDataUri(topic))}" alt="${escapeHtml(displayName)}" width="${imgW}" height="${imgH}" data-no-progressive-img="1" data-topic-placeholder="${escapeHtml(topic)}">`;
    const mediaHtml = hasCover
        ? `<span class="tp-place-thumb-frame${isRich ? ' is-rich' : ''} tp-img-skeleton" data-img-state="loading">${renderTripSkeletonPlayer({ aspect: isRich ? '16/10' : '4/3', variant: 'thumb', isHidden: false })}${renderSafeImage({
            src: activeCover,
            alt: displayName,
            className: 'tp-place-thumb',
            width: imgW,
            height: imgH,
            emptyHtml: fallbackImg,
            topic: opts.category,
            placeName: opts.place.name || displayName
        })}${compactBadgeHtml}</span>`
        : (lifecycle !== 'exhausted'
            ? `<span class="tp-place-thumb-frame${isRich ? ' is-rich' : ''} tp-img-skeleton" data-img-state="${lifecycle}" aria-busy="true">${renderTripSkeletonPlayer({ aspect: isRich ? '16/10' : '4/3', variant: 'thumb', isHidden: false })}</span>`
            : `<span class="tp-place-thumb-frame${isRich ? ' is-rich' : ''} is-fallback" data-img-state="exhausted">${fallbackImg}</span>`);
    const scoreSuffix = opts.ratingScale === '10' ? '/10' : '/5';
    const surfaceAttr = opts.surface ? ` data-detail-surface="${escapeHtml(opts.surface)}"` : '';

    const infoHtml = `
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
        </span>`;

    const primaryContentHtml = isRich && hasMultiPhotos
        ? `<div class="tp-place-row-main is-rich">
            <div class="tp-card-media-wrap is-place-rich" data-card-photos="${escapeHtml(JSON.stringify(galleryUrls))}" data-card-photo-idx="${activeIdx}">
                <button type="button" class="tp-place-media-trigger" data-open-detail-place="${escapeHtml(opts.id)}"${surfaceAttr} aria-label="${escapeHtml(displayName)}">
                    ${mediaHtml}
                </button>
                <button type="button" class="tp-card-photo-nav is-prev" data-card-photo-prev="place:${escapeHtml(opts.id)}" aria-label="${escapeHtml(t('map.prevPhoto'))}">‹</button>
                <button type="button" class="tp-card-photo-nav is-next" data-card-photo-next="place:${escapeHtml(opts.id)}" aria-label="${escapeHtml(t('map.nextPhoto'))}">›</button>
                <span class="tp-thumb-photo-badge tp-mono" data-card-photo-badge="1" aria-hidden="true">${activeIdx + 1}/${galleryUrls.length}</span>
            </div>
            <button type="button" class="tp-place-row-btn" data-open-detail-place="${escapeHtml(opts.id)}"${surfaceAttr}>${infoHtml}</button>
        </div>`
        : `<button type="button" class="tp-place-row-btn" data-open-detail-place="${escapeHtml(opts.id)}"${surfaceAttr}>
            <span class="tp-place-row-main${isRich ? ' is-rich' : ''}">
                ${mediaHtml}
                ${infoHtml}
            </span>
        </button>`;

    return `
    <trip-place-card kind="${escapeHtml(opts.kind)}" layout="${escapeHtml(layout)}" data-item-id="${escapeHtml(opts.id)}" selected="${opts.isSelected ? 'true' : 'false'}" focused="${opts.isFocused ? 'true' : 'false'}">
    <trip-item-card kind="${escapeHtml(opts.kind)}" data-item-id="${escapeHtml(opts.id)}" selected="${opts.isSelected ? 'true' : 'false'}" focused="${opts.isFocused ? 'true' : 'false'}">
        ${opts.leadingHtml || ''}
        <div class="tp-place-row-content${isRich ? ' is-rich' : ''}">
            ${primaryContentHtml}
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
