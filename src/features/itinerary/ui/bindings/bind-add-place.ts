import {
    currentLang,
    hasStreetAddress,
    t,
    applyFieldErrors,
    clearAllFormErrors,
    bindAutoClearErrors,
    type FieldErrorSpec
} from '../../../../core';
import type { PlaceCategory, TripPlace } from '../../../../core';
import {
    createCustomHotelOption,
    createCustomPlace,
    validateCustomPlace,
    type CustomPlaceInput
} from '../../domain/custom-place.helper';
import { reverseGeocodeCoordinate } from '../../infrastructure/osm-reverse-geocode.service';
import { renderPlaceSampleButtons } from '../renderers/add-place-dialog.renderer';
import { showToast } from '../../../notifications';
import { reconcileAndUpsertPlaces } from '../../../../services/place-reconcile.service';
import type { ItineraryViewElement } from '../itinerary-view.element';
import type { AddPlaceUi } from '../itinerary-view.element';

export class BindAddPlaceMethods {
    bindAddPlaceDialog(this: ItineraryViewElement): void {
        const addPlaceDialogElement = this.querySelector<HTMLDialogElement>('#tp-add-place-dialog');
        if (!addPlaceDialogElement || !this._plan) return;
        const ui = this.bindAddPlaceBasics(addPlaceDialogElement);
        this.bindAddPlaceOnlineSearch(addPlaceDialogElement, ui);
        this.bindAddPlaceSubmit(addPlaceDialogElement);
    }

    bindAddPlaceBasics(this: ItineraryViewElement, addDlg: HTMLDialogElement): AddPlaceUi {
        const handleCloseAddPlaceDialog = () => {
            if (this._onlineSearchTimer) {
                window.clearTimeout(this._onlineSearchTimer);
                this._onlineSearchTimer = null;
            }
            this._onlineSearchSeq++;
            this._onlineSearchCtrl?.abort();
            this._onlineSearchCtrl = null;
            this._addPlaceOpen = false;
            this._editingPlaceId = null;
            if (addDlg.open) addDlg.close();
            this.renderView('#btn-open-add-place');
        };

        addDlg.addEventListener('cancel', e => {
            e.preventDefault();
            handleCloseAddPlaceDialog();
        });
        addDlg.addEventListener('click', e => {
            if (e.target === addDlg) handleCloseAddPlaceDialog();
        });
        this.querySelector('#btn-add-place-close')?.addEventListener('click', handleCloseAddPlaceDialog);
        this.querySelector('#btn-add-place-cancel')?.addEventListener('click', handleCloseAddPlaceDialog);

        const categorySelectElement = this.querySelector<HTMLSelectElement>('#tp-add-cat');
        const hotelExtraSection = this.querySelector<HTMLElement>('#tp-add-hotel-extra');
        const imgUrlInput = this.querySelector<HTMLInputElement>('#tp-add-image-url');
        const imagePreviewElement = this.querySelector<HTMLImageElement>('#tp-add-img-preview');
        const imageEmptyPlaceholder = this.querySelector<HTMLElement>('#tp-add-img-empty');
        const samplesBox = this.querySelector<HTMLElement>('#tp-add-img-samples');

        const updatePreviewSrc = (url?: string) => {
            if (!imagePreviewElement) return;
            const resolved = (url && /^https?:\/\/.+/i.test(url.trim())) ? url.trim() : '';
            if (resolved) {
                imagePreviewElement.src = resolved;
                imagePreviewElement.hidden = false;
                if (imageEmptyPlaceholder) imageEmptyPlaceholder.hidden = true;
            } else {
                imagePreviewElement.removeAttribute('src');
                imagePreviewElement.hidden = true;
                if (imageEmptyPlaceholder) imageEmptyPlaceholder.hidden = false;
            }
        };

        const bindSampleButtons = () => {
            samplesBox?.querySelectorAll<HTMLButtonElement>('[data-sample-img-url]').forEach(btn => {
                btn.addEventListener('click', () => {
                    const url = btn.dataset.sampleImgUrl || '';
                    if (imgUrlInput) imgUrlInput.value = url;
                    samplesBox.querySelectorAll<HTMLButtonElement>('[data-sample-img-url]').forEach(b => {
                        b.classList.toggle('is-active', b === btn);
                    });
                    updatePreviewSrc(url);
                });
            });
        };

        const refreshSampleButtons = (cat: PlaceCategory, activeUrl = '') => {
            if (!samplesBox) return;
            samplesBox.innerHTML = renderPlaceSampleButtons(cat, activeUrl);
            bindSampleButtons();
        };

        imagePreviewElement?.addEventListener('error', () => {
            const fb = imagePreviewElement.dataset.fallbackSrc;
            if (fb && imagePreviewElement.dataset.fbApplied !== '1') {
                imagePreviewElement.dataset.fbApplied = '1';
                imagePreviewElement.src = fb;
            }
        });
        imgUrlInput?.addEventListener('input', () => {
            const v = imgUrlInput.value.trim();
            updatePreviewSrc(v);
            samplesBox?.querySelectorAll<HTMLButtonElement>('[data-sample-img-url]').forEach(b => {
                b.classList.toggle('is-active', b.dataset.sampleImgUrl === v);
            });
        });
        categorySelectElement?.addEventListener('change', () => {
            const cat = ((categorySelectElement.value as PlaceCategory) || 'food');
            if (hotelExtraSection) hotelExtraSection.hidden = cat !== 'hotel';
            const curUrl = imgUrlInput?.value.trim() || '';
            refreshSampleButtons(cat, curUrl);
            if (!curUrl) updatePreviewSrc('');
        });
        bindSampleButtons();
        return { hotelExtra: hotelExtraSection, imgUrlInput, refreshSampleButtons, updatePreviewSrc };
    }

    bindAddPlaceSubmit(this: ItineraryViewElement, addDlg: HTMLDialogElement): void {
        const addPlaceForm = this.querySelector<HTMLFormElement>('#tp-add-place-form');
        bindAutoClearErrors(addPlaceForm);
        let isSubmitting = false;
        addPlaceForm?.addEventListener('submit', async e => {
            e.preventDefault();
            if (!this._plan || isSubmitting) return;
            const startPlanId = this._plan.id;
            const val = (id: string) => (this.querySelector(`#${id}`) as HTMLInputElement | HTMLSelectElement | null)?.value?.trim() ?? '';
            const rawLat = val('tp-add-lat');
            const rawLng = val('tp-add-lng');
            const input: CustomPlaceInput = {
                name: val('tp-add-name'),
                category: (val('tp-add-cat') as PlaceCategory) || 'food',
                area: val('tp-add-area'),
                address: val('tp-add-address'),
                priceVnd: Number(val('tp-add-price')) || 0,
                highlight: val('tp-add-highlight'),
                day: Number(val('tp-add-day')) || 1,
                lat: rawLat ? Number(rawLat) : null,
                lng: rawLng ? Number(rawLng) : null,
                imageUrl: val('tp-add-image-url'),
                stars: val('tp-add-stars') || '4★',
                hasBidet: Boolean((this.querySelector('#tp-add-bidet') as HTMLInputElement | null)?.checked)
            };

            const check = validateCustomPlace(input);
            const errEl = this.querySelector<HTMLElement>('#tp-add-error');
            const fieldErrors: FieldErrorSpec[] = [];
            if (!check.isValid) {
                fieldErrors.push({
                    el: this.querySelector<HTMLInputElement>('#tp-add-name'),
                    message: t(check.errorKey || 'map.addErrName')
                });
            }
            if (fieldErrors.length > 0) {
                if (addPlaceForm) {
                    applyFieldErrors(addPlaceForm, fieldErrors, { shouldScroll: true, shouldFocus: true });
                }
                if (errEl) {
                    errEl.hidden = false;
                    errEl.textContent = fieldErrors.map(f => f.message).join(' ');
                }
                return;
            }
            if (addPlaceForm) clearAllFormErrors(addPlaceForm);
            if (errEl) errEl.hidden = true;

            const submitBtn = addPlaceForm?.querySelector<HTMLButtonElement>('button[type="submit"]');
            isSubmitting = true;
            if (submitBtn) submitBtn.disabled = true;
            try {
                const isLocal = typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1)$/i.test(location.hostname);
                const isProdBuild = typeof __TP_PROD_BUILD__ !== 'undefined' && Boolean(__TP_PROD_BUILD__);
                const isStaticMode = (typeof __TP_STATIC_MODE__ !== 'undefined' && __TP_STATIC_MODE__) || isProdBuild || !isLocal;
                if (!isStaticMode && (input.lat === null || input.lng === null)) {
                    const q = [input.name, input.address || input.area, this._plan.request.destination].filter(Boolean).join(', ');
                    try {
                        const res = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`);
                        const data = await res.json() as { found?: boolean; lat?: number; lng?: number };
                        if (data.found && Number.isFinite(data.lat) && Number.isFinite(data.lng)) {
                            input.lat = data.lat!;
                            input.lng = data.lng!;
                        }
                    } catch { /* ignore geocode error */ }
                }
                if (!this._plan || this._plan.id !== startPlanId) return;
                if (
                    typeof input.lat === 'number' && typeof input.lng === 'number'
                    && Number.isFinite(input.lat) && Number.isFinite(input.lng)
                    && !hasStreetAddress(input.address, this._plan.request.destination)
                ) {
                    const rev = await reverseGeocodeCoordinate(input.lat, input.lng, {
                        destination: this._plan.request.destination,
                        lang: currentLang()
                    });
                    if (rev?.address) {
                        input.address = rev.address;
                        if (!input.area && rev.area) input.area = rev.area;
                    }
                }
                if (!this._plan || this._plan.id !== startPlanId) return;

                const existing = this.getPlaces();
                const destCenter = this.resolveDestinationCoords();
                const editingId = this._editingPlaceId;
                let nextPlaces: TripPlace[];
                let nextHotels = this._plan.hotels;
                let focusId: string;

                if (editingId) {
                    const updatedOne = createCustomPlace(input, existing, currentLang(), destCenter);
                    nextPlaces = existing.map(p => p.id === editingId ? { ...updatedOne, id: editingId, selected: p.selected, isCustom: p.isCustom } : p);
                    focusId = editingId;
                } else {
                    const newPlace = createCustomPlace(input, existing, currentLang(), destCenter);
                    nextPlaces = [newPlace, ...existing];
                    if (newPlace.category === 'hotel') {
                        nextHotels = [createCustomHotelOption(newPlace, input, this._plan, currentLang()), ...this._plan.hotels];
                        this._hotelCache.resetForDestination(this._hotelDestKey || destCenter.key, nextHotels);
                    }
                    focusId = newPlace.id;
                }

                this._focusedPlaceId = focusId;
                this._addPlaceOpen = false;
                this._editingPlaceId = null;
                if (addDlg.open) addDlg.close();

                const savedPlace = nextPlaces.find(p => p.id === focusId);
                if (savedPlace && (savedPlace.category === 'hotel' || savedPlace.category === 'food' || savedPlace.category === 'play')) {
                    const col = savedPlace.category === 'hotel' ? 'hotels' : (savedPlace.category === 'food' ? 'dining' : 'attractions');
                    void reconcileAndUpsertPlaces(col, this._plan.request.destination, [{
                        id: savedPlace.id,
                        name: savedPlace.name,
                        area: savedPlace.area,
                        address: savedPlace.address,
                        description: savedPlace.highlight,
                        openHours: savedPlace.openHours,
                        imageUrl: savedPlace.imageUrl,
                        images: savedPlace.images,
                        lat: savedPlace.lat,
                        lng: savedPlace.lng,
                        priceVnd: savedPlace.priceVnd,
                        estimatedNightlyVnd: savedPlace.category === 'hotel' ? savedPlace.priceVnd : undefined,
                        stars: input.stars || '4★',
                        hasBidet: input.hasBidet
                    }]).catch(() => undefined);
                }

                this.syncPlacesAndItinerary(nextPlaces, undefined, nextHotels);
                this.renderView(`[data-place-focus="${focusId}"]`);
                showToast(t(editingId ? 'toast.placeUpdated' : 'toast.placeAdded'), 'success');
            } finally {
                isSubmitting = false;
                if (submitBtn) submitBtn.disabled = false;
            }
        });
    }
}
