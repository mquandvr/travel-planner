import { currentLang, escapeHtml, t } from '../../../../core';
import { searchPlacesInCity } from '../../infrastructure/osm-places.api';
import { showToast } from '../../../notifications';
import { readCollectionRegion, toDestinationKey } from '../../../../services/bilingual-store.service';
import { findMatchingRecord } from '../../../../services/place-reconcile.service';
import type { BilingualAttractionRecord, BilingualDiningRecord, BilingualHotelRecord } from '../../../../core';
import type { ItineraryViewElement } from '../itinerary-view.element';
import type { AddPlaceUi } from '../itinerary-view.element';

export class BindAddPlaceSearchMethods {
    bindAddPlaceOnlineSearch(this: ItineraryViewElement, addDlg: HTMLDialogElement, ui: AddPlaceUi): void {
        const { hotelExtra, imgUrlInput, refreshSampleButtons, updatePreviewSrc } = ui;
        const onlineInput = this.querySelector<HTMLInputElement>('#tp-add-online-search');
        const resultsBox = this.querySelector<HTMLElement>('#tp-add-online-results');
        if (onlineInput && resultsBox && this._plan) {
            const destName = this._plan.request.destination;
            const destCoords = this.resolveDestinationCoords();
            const fallbackLat = destCoords.lat;
            const fallbackLng = destCoords.lng;
            onlineInput.addEventListener('keydown', e => {
                if (e.key === 'Escape' && !resultsBox.hidden) {
                    e.preventDefault();
                    e.stopPropagation();
                    resultsBox.hidden = true;
                }
            });
            onlineInput.addEventListener('input', () => {
                if (this._onlineSearchTimer) window.clearTimeout(this._onlineSearchTimer);
                this._onlineSearchCtrl?.abort();
                this._onlineSearchCtrl = null;
                const seq = ++this._onlineSearchSeq;
                const q = onlineInput.value.trim();
                if (q.length < 2) {
                    resultsBox.hidden = true;
                    resultsBox.innerHTML = '';
                    return;
                }
                resultsBox.hidden = false;
                resultsBox.innerHTML = `<div class="tp-online-msg">${escapeHtml(t('map.onlineSearching'))}</div>`;
                this._onlineSearchTimer = window.setTimeout(async () => {
                    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
                    this._onlineSearchCtrl = ctrl;
                    const hits = await searchPlacesInCity(q, destName, fallbackLat, fallbackLng, currentLang(), ctrl?.signal);
                    if (seq !== this._onlineSearchSeq || !addDlg.open || onlineInput.value.trim() !== q) return;
                    if (hits.length === 0) {
                        resultsBox.innerHTML = `<div class="tp-online-msg">${escapeHtml(t('map.onlineEmpty'))}</div>`;
                        return;
                    }
                    const destKey = toDestinationKey(destName);
                    const [dbHotels, dbDining, dbAttrs] = await Promise.all([
                        readCollectionRegion<BilingualHotelRecord>('hotels', destKey),
                        readCollectionRegion<BilingualDiningRecord>('dining', destKey),
                        readCollectionRegion<BilingualAttractionRecord>('attractions', destKey)
                    ]);
                    if (seq !== this._onlineSearchSeq || !addDlg.open) return;
                    const lang = currentLang();
                    const enrichedHits = hits.map(h => {
                        const pool = h.category === 'hotel' ? dbHotels : (h.category === 'food' ? dbDining : dbAttrs);
                        const match = findMatchingRecord(pool as Array<BilingualHotelRecord & BilingualDiningRecord & BilingualAttractionRecord>, h);
                        if (!match) return { hit: h, inDb: false, priceVnd: 0, highlight: '' };
                        const mName = (match.name?.[lang] || match.name?.vi || match.name?.en || h.name);
                        const mArea = (match.area?.[lang] || match.area?.vi || match.area?.en || h.area);
                        const mAddr = (match.address?.[lang] || match.address?.vi || match.address?.en || h.address);
                        const mDesc = (match.description?.[lang] || match.description?.vi || match.description?.en || '');
                        const mPrice = 'estimatedNightlyVnd' in match
                            ? match.estimatedNightlyVnd
                            : (match as BilingualDiningRecord | BilingualAttractionRecord).priceVnd;
                        return {
                            hit: { ...h, name: mName, area: mArea, address: mAddr },
                            inDb: true,
                            priceVnd: mPrice || 0,
                            highlight: mDesc
                        };
                    });
                    resultsBox.innerHTML = enrichedHits.map((row, i) => `
                        <button type="button" class="tp-online-item" role="option" data-nom-idx="${i}">
                            <strong>${escapeHtml(row.hit.name)}${row.inDb ? ` <span class="tp-online-db-badge">${escapeHtml(t('map.onlineInDbBadge'))}</span>` : ''}</strong>
                            <span class="tp-online-type">${escapeHtml(row.hit.typeLabel)}</span>
                            <small class="tp-muted">${escapeHtml(row.hit.address)}</small>
                        </button>
                    `).join('');
                    resultsBox.querySelectorAll<HTMLButtonElement>('[data-nom-idx]').forEach(btn => {
                        btn.addEventListener('click', () => {
                            const row = enrichedHits[Number(btn.dataset.nomIdx || 0)];
                            if (!row) return;
                            const { hit } = row;
                            const setVal = (id: string, v: string) => {
                                const targetElement = this.querySelector<HTMLInputElement | HTMLSelectElement>(`#${id}`);
                                if (targetElement) targetElement.value = v;
                            };
                            setVal('tp-add-name', hit.name);
                            setVal('tp-add-area', hit.area);
                            setVal('tp-add-address', hit.address);
                            setVal('tp-add-cat', hit.category);
                            setVal('tp-add-lat', hit.lat.toFixed(5));
                            setVal('tp-add-lng', hit.lng.toFixed(5));
                            if (row.priceVnd > 0) setVal('tp-add-price', String(row.priceVnd));
                            if (row.highlight) setVal('tp-add-highlight', row.highlight);
                            if (hotelExtra) hotelExtra.hidden = hit.category !== 'hotel';
                            refreshSampleButtons(hit.category, imgUrlInput?.value.trim() || '');
                            updatePreviewSrc(imgUrlInput?.value.trim() || '');
                            resultsBox.hidden = true;
                            resultsBox.innerHTML = '';
                            onlineInput.value = hit.name;
                            showToast(t('map.onlineSelected'), 'success');
                        });
                    });
                }, 400);
            });
        }
    }
}
