import { renderAdaptiveDialogCloseButton } from '../../../../common';
import { escapeHtml, t } from '../../../../core';
import type { PlaceCategory, TripPlace } from '../../../../core';
import { getPlaceCategoryIcon, isValidImageUrl } from '../../domain/place-media.helper';

export function renderAddPlaceDialog(
    isOpen: boolean,
    defaultCategory: PlaceCategory,
    totalDays: number,
    defaultDay: number,
    editingPlace: TripPlace | null = null,
    destinationName = ''
): string {
    if (!isOpen) return '';
    const safeDays = Math.max(1, totalDays || 3);
    const activeCat: PlaceCategory = editingPlace?.category ?? defaultCategory;
    const activeDay = Math.min(safeDays, Math.max(1, editingPlace?.day ?? defaultDay ?? 1));
    const isHotel = activeCat === 'hotel';
    const isEdit = Boolean(editingPlace);
    const searchPh = t('map.onlineSearchPh').replace('{city}', destinationName || '...');
    const initialImg = editingPlace?.imageUrl && isValidImageUrl(editingPlace.imageUrl) ? editingPlace.imageUrl : '';
    const previewUrl = initialImg;
    const catIcon = getPlaceCategoryIcon(activeCat);

    return `
    <dialog class="tp-add-dialog" id="tp-add-place-dialog" aria-labelledby="tp-add-place-title">
        <trip-fullscreen-view class="tp-add-fs-view" mode="dialog" title="${escapeHtml(t(isEdit ? 'map.editTitle' : 'map.addTitle'))}" back-label="${escapeHtml(t('btn.back'))}">
        <form class="tp-add-form" id="tp-add-place-form" novalidate>
            <header class="tp-add-head">
                <h3 id="tp-add-place-title">${escapeHtml(t(isEdit ? 'map.editTitle' : 'map.addTitle'))}</h3>
                ${renderAdaptiveDialogCloseButton({ id: 'btn-add-place-close', closeAriaLabel: t('btn.close'), backLabel: t('btn.back') })}
            </header>

            <div class="tp-add-body">
                <div class="tp-online-search-box">
                    <label class="tp-field" for="tp-add-online-search">
                        <span>${escapeHtml(t('map.onlineSearchLabel'))}</span>
                        <input type="search" id="tp-add-online-search" autocomplete="off"
                            placeholder="${escapeHtml(searchPh)}"
                            aria-autocomplete="list" aria-controls="tp-add-online-results">
                    </label>
                    <div class="tp-online-results" id="tp-add-online-results" role="listbox" hidden></div>
                </div>
                <div class="tp-grid tp-grid-2">
                    <label class="tp-field">
                        <span>${escapeHtml(t('map.addCategory'))} *</span>
                        <select id="tp-add-cat" name="category">
                            <option value="food"${activeCat === 'food' ? ' selected' : ''}>${escapeHtml(t('map.cat.food'))}</option>
                            <option value="play"${activeCat === 'play' ? ' selected' : ''}>${escapeHtml(t('map.cat.play'))}</option>
                            <option value="hotel"${activeCat === 'hotel' ? ' selected' : ''}>${escapeHtml(t('map.cat.hotel'))}</option>
                            <option value="airport"${activeCat === 'airport' ? ' selected' : ''}>${escapeHtml(t('map.cat.airport'))}</option>
                        </select>
                    </label>
                    <label class="tp-field">
                        <span>${escapeHtml(t('map.addDay'))}</span>
                        <select id="tp-add-day" name="day">
                            ${Array.from({ length: safeDays }, (_, i) => `
                                <option value="${i + 1}"${activeDay === i + 1 ? ' selected' : ''}>${escapeHtml(t('res.dayPrefix'))} ${i + 1}</option>
                            `).join('')}
                        </select>
                    </label>
                </div>

                <label class="tp-field">
                    <span>${escapeHtml(t('map.addName'))} *</span>
                    <input type="text" id="tp-add-name" name="name" required
                        value="${escapeHtml(editingPlace?.name || '')}"
                        placeholder="${escapeHtml(t('map.addNamePh'))}">
                </label>

                <div class="tp-grid tp-grid-2">
                    <label class="tp-field">
                        <span>${escapeHtml(t('map.addArea'))}</span>
                        <input type="text" id="tp-add-area" name="area"
                            value="${escapeHtml(editingPlace?.area || '')}"
                            placeholder="${escapeHtml(t('map.addAreaPh'))}">
                    </label>
                    <label class="tp-field">
                        <span>${escapeHtml(t('map.addPrice'))}</span>
                        <input type="number" id="tp-add-price" name="priceVnd" min="0" step="10000"
                            value="${editingPlace && editingPlace.priceVnd > 0 ? editingPlace.priceVnd : ''}"
                            placeholder="150000">
                    </label>
                </div>

                <label class="tp-field">
                    <span>${escapeHtml(t('map.addAddress'))}</span>
                    <input type="text" id="tp-add-address" name="address"
                        value="${escapeHtml(editingPlace?.address || '')}"
                        placeholder="${escapeHtml(t('map.addAddressPh'))}">
                </label>

                <label class="tp-field">
                    <span>${escapeHtml(t('map.addHighlight'))}</span>
                    <input type="text" id="tp-add-highlight" name="highlight"
                        value="${escapeHtml(editingPlace?.highlight || '')}"
                        placeholder="${escapeHtml(t('map.addHighlightPh'))}">
                </label>

                <div class="tp-add-img-block">
                    <label class="tp-field" for="tp-add-image-url">
                        <span>${escapeHtml(t('map.addImageUrl'))}</span>
                        <input type="url" id="tp-add-image-url" name="imageUrl"
                            value="${escapeHtml(initialImg)}"
                            placeholder="${escapeHtml(t('map.addImageUrlPh'))}">
                    </label>
                    <div class="tp-add-img-preview-row">
                        <img id="tp-add-img-preview" class="tp-add-img-preview"
                            ${previewUrl ? `src="${escapeHtml(previewUrl)}"` : ''}
                            alt="${escapeHtml(t('map.addImagePreview'))}"
                            width="112" height="68" loading="lazy" decoding="async"${previewUrl ? '' : ' hidden'}>
                        <div id="tp-add-img-empty" class="tp-add-img-empty"${previewUrl ? ' hidden' : ''}>
                            <span aria-hidden="true">${catIcon}</span>
                            <span>${escapeHtml(t('map.noRealPhoto'))}</span>
                        </div>
                    </div>
                </div>

                <div class="tp-add-hotel-extra" id="tp-add-hotel-extra"${isHotel ? '' : ' hidden'}>
                    <div class="tp-grid tp-grid-2">
                        <label class="tp-field">
                            <span>${escapeHtml(t('form.hotelStars'))}</span>
                            <select id="tp-add-stars" name="stars">
                                <option value="3★">3★</option>
                                <option value="4★" selected>4★</option>
                                <option value="5★">5★</option>
                            </select>
                        </label>
                        <label class="tp-check tp-add-bidet-check">
                            <input type="checkbox" id="tp-add-bidet" name="hasBidet" checked>
                            <span>${escapeHtml(t('map.addBidet'))}</span>
                        </label>
                    </div>
                </div>

                <details class="tp-add-coords"${isEdit ? ' open' : ''}>
                    <summary>${escapeHtml(t('map.addCoordsHint'))}</summary>
                    <div class="tp-grid tp-grid-2 tp-add-coords-grid">
                        <label class="tp-field">
                            <span>${escapeHtml(t('map.addLat'))}</span>
                            <input type="number" id="tp-add-lat" name="lat" step="0.0001"
                                value="${editingPlace ? editingPlace.lat : ''}" placeholder="16.0544">
                        </label>
                        <label class="tp-field">
                            <span>${escapeHtml(t('map.addLng'))}</span>
                            <input type="number" id="tp-add-lng" name="lng" step="0.0001"
                                value="${editingPlace ? editingPlace.lng : ''}" placeholder="108.2222">
                        </label>
                    </div>
                </details>

                <div class="tp-form-error" id="tp-add-error" role="alert" hidden></div>
            </div>

            <footer class="tp-add-foot">
                <button type="button" class="btn" id="btn-add-place-cancel">${escapeHtml(t('map.addCancel'))}</button>
                <button type="submit" class="btn btn-accent" id="btn-add-place-submit">${escapeHtml(t(isEdit ? 'map.editSubmit' : 'map.addSubmit'))}</button>
            </footer>
        </form>
        </trip-fullscreen-view>
    </dialog>`;
}
