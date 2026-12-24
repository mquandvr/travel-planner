import { currentLang, t, clearFieldError, bindAutoClearErrors } from '../../../../core';
import { ensurePlanTrains, type FlightLegTab, type PriceDisplayMode, type TransportModeId } from '../../../transport';
import { bindCityComboboxes } from '../../../trip-form';
import { findCityEntry } from '../../../trip-form';
import { showToast } from '../../../notifications';
import { hapticTap } from '../../../../services/ux.service';
import type { ItineraryViewElement } from '../itinerary-view.element';
import type { TabKey } from '../itinerary-view.element';

export class BindCoreMethods {
    bindEvents(this: ItineraryViewElement): void {
        if (!this._eventsAbort) this.resetEventsAbort();
        this.bindNav();
        if (!this._plan) return;
        this.bindTopControls();
        this.bindTabsAndGallery();
        this.bindFlightFilters();
        this.bindHotelList();
        this.bindHotelFilters();
        this.bindSelection();
        this.bindTimeline();
        this.bindAddPlaceDialog();
        this.bindPlacesMap();
        this.bindNotebookBridge();
        this.bindExport();
    }

    bindNav(this: ItineraryViewElement): void {
        this.querySelector('#btn-back-home')?.addEventListener('click', () => {
            this.dispatchEvent(new CustomEvent('tp:go-home', { bubbles: true }));
        }, { signal: this.getBindSignal() });
        this.querySelector('#btn-empty-go-home')?.addEventListener('click', () => {
            this.dispatchEvent(new CustomEvent('tp:go-home', { bubbles: true }));
        }, { signal: this.getBindSignal() });
        this.querySelector('#btn-empty-new-trip')?.addEventListener('click', () => {
            this.dispatchEvent(new CustomEvent('tp:new-trip', { bubbles: true }));
        }, { signal: this.getBindSignal() });
    }

    bindTopControls(this: ItineraryViewElement): void {
        this.querySelector('#btn-mobile-map-fab')?.addEventListener('click', () => {
            hapticTap(8);
            this._isMobileMapMode = !this._isMobileMapMode;
            this.renderView('#btn-mobile-map-fab');
            if (this._isMobileMapMode) {
                requestAnimationFrame(() => {
                    this.syncHotelMapElement();
                    this.syncMapElement();
                    this.invalidateVisibleMaps();
                });
            }
        }, { signal: this.getBindSignal() });

        const inlineForm = this.querySelector<HTMLFormElement>('#tp-inline-trip-form');
        bindAutoClearErrors(inlineForm);
        inlineForm?.addEventListener('submit', e => {
            e.preventDefault();
            if (this.applyInlineTripEdit()) {
                this._isEditingTripBar = false;
            }
        }, { signal: this.getBindSignal() });

        bindCityComboboxes(this);
        this.querySelector('#btn-inline-swap-city')?.addEventListener('click', () => {
            const origEl = this.querySelector<HTMLInputElement>('#tp-inline-origin');
            const destEl = this.querySelector<HTMLInputElement>('#tp-inline-dest');
            if (!origEl || !destEl) return;
            const tmp = origEl.value;
            origEl.value = destEl.value;
            destEl.value = tmp;
            clearFieldError(origEl);
            clearFieldError(destEl);
            [origEl, destEl].forEach(el => {
                const boxElement = el.closest<HTMLElement>('[data-city-combo]');
                const iataLabelElement = boxElement?.querySelector<HTMLElement>('[data-city-iata]');
                const hit = findCityEntry(el.value);
                if (iataLabelElement) {
                    iataLabelElement.textContent = hit?.iata || '';
                    iataLabelElement.hidden = !hit;
                }
                boxElement?.classList.remove('is-open');
                el.setAttribute('aria-expanded', 'false');
            });
            this.querySelectorAll<HTMLElement>('.tp-city-dropdown').forEach(d => { d.hidden = true; });
        }, { signal: this.getBindSignal() });

        this.bindInlineCalendarEvents();

        this.querySelectorAll<HTMLButtonElement>('[data-price-mode]').forEach(btn => {
            btn.addEventListener('click', () => {
                const mode = btn.dataset.priceMode as PriceDisplayMode | undefined;
                if (!mode || mode === this._priceMode) return;
                this._priceMode = mode;
                this.renderView();
            }, { signal: this.getBindSignal() });
        });

        this.querySelectorAll<HTMLButtonElement>('[data-flight-leg]').forEach(btn => {
            btn.addEventListener('click', () => {
                const leg = btn.dataset.flightLeg as FlightLegTab | undefined;
                if (!leg || leg === this._activeFlightLeg) return;
                this._activeFlightLeg = leg;
                this._flightPage = 1;
                this._expandedFlightId = null;
                this.renderView(`[data-flight-leg="${leg}"]`);
            }, { signal: this.getBindSignal() });
        });

        this.querySelectorAll<HTMLButtonElement>('[data-transport-mode]').forEach(btn => {
            btn.addEventListener('click', () => {
                const mode = btn.dataset.transportMode as TransportModeId | undefined;
                if (!mode) return;
                if (mode === 'bus') {
                    showToast(t('transport.comingSoonToast'), 'info');
                    return;
                }
                if (mode === this._activeTransportMode) return;
                hapticTap(6);
                this._activeTransportMode = mode;
                this._expandedFlightId = null;
                this._focusedTrainId = null;
                if (mode === 'train' && this._plan) {
                    const withTrains = ensurePlanTrains(this._plan, currentLang());
                    if (withTrains !== this._plan) this._plan = withTrains;
                }
                this.renderView(`[data-transport-mode="${mode}"]`);
            }, { signal: this.getBindSignal() });
        });

        this.querySelector('#btn-search-flights')?.addEventListener('click', () => {
            void this.searchFlightsExplicit();
        }, { signal: this.getBindSignal() });

        this.querySelector('#btn-search-trains')?.addEventListener('click', () => {
            void this.searchTrainsExplicit();
        }, { signal: this.getBindSignal() });

        this.querySelector('#btn-search-hotels')?.addEventListener('click', () => {
            void this.searchHotelsExplicit();
        }, { signal: this.getBindSignal() });

        this.querySelector('app-scraper-stage[cancel-event="tp:cancel-flight-search"]')?.addEventListener('tp:cancel-flight-search', () => {
            this._flightReloadCtrl?.abort();
            this._flightReloadCtrl = null;
            this._isFlightsLoading = false;
            this.renderView('#btn-search-flights');
        }, { signal: this.getBindSignal() });

        this.querySelector('app-scraper-stage[cancel-event="tp:cancel-hotel-search"]')?.addEventListener('tp:cancel-hotel-search', () => {
            this._hotelReloadCtrl?.abort();
            this._hotelReloadCtrl = null;
            this._isHotelsLoading = false;
            this.renderView('#btn-search-hotels');
        }, { signal: this.getBindSignal() });

        this.querySelector<HTMLSelectElement>('#tp-flight-cabin-select')?.addEventListener('change', e => {
            if (!this._plan) return;
            const cabin = (e.target as HTMLSelectElement).value;
            this._flightFilter = { ...this._flightFilter, cabin };
            this._flightPage = 1;
            this.persistPlan({ ...this._plan, request: { ...this._plan.request, flightCabin: cabin } });
            this.renderView('#tp-flight-cabin-select');
        }, { signal: this.getBindSignal() });
    }

    bindTabsAndGallery(this: ItineraryViewElement): void {
        const tabsWrapElement = this.querySelector<HTMLElement>('.tp-tabs-scroll-wrap');
        const tabsScrollElement = this.querySelector<HTMLElement>('.tp-tabs');
        const syncTabsOverflow = () => {
            if (!tabsWrapElement || !tabsScrollElement) return;
            const hasMoreRight = tabsScrollElement.scrollLeft + tabsScrollElement.clientWidth < tabsScrollElement.scrollWidth - 4;
            tabsWrapElement.classList.toggle('has-overflow-right', hasMoreRight);
        };
        if (tabsScrollElement) {
            tabsScrollElement.addEventListener('scroll', syncTabsOverflow, { passive: true, signal: this.getBindSignal() });
            requestAnimationFrame(syncTabsOverflow);
        }
        this.querySelector('#btn-tabs-scroll-next')?.addEventListener('click', () => {
            tabsScrollElement?.scrollBy({ left: 140, behavior: 'smooth' });
        }, { signal: this.getBindSignal() });

        this.querySelectorAll<HTMLElement>('.tp-atlas-side-head .tp-cat-filters, .tp-atlas-side-head .tp-hours-filters').forEach(stripElement => {
            const syncFadeMask = () => {
                stripElement.classList.toggle('has-scroll-left', stripElement.scrollLeft > 4);
                stripElement.classList.toggle('has-scroll-right', stripElement.scrollLeft + stripElement.clientWidth < stripElement.scrollWidth - 4);
            };
            stripElement.addEventListener('scroll', syncFadeMask, { passive: true, signal: this.getBindSignal() });
            requestAnimationFrame(syncFadeMask);
        });

        this.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach(btn => {
            btn.addEventListener('click', () => {
                const key = btn.dataset.tab as TabKey;
                if (key && key !== this._activeTab) {
                    hapticTap(8);
                    this._activeTab = key;
                    this._focusedPlaceId = null;
                    this._tripMapView = null;
                    this._isMobileMapMode = false;
                    this.renderView(`#tp-tab-${key}`);
                    this.invalidateVisibleMaps();
                    requestAnimationFrame(() => {
                        this.querySelector<HTMLElement>(`#tp-tab-${key}`)?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
                    });
                }
            }, { signal: this.getBindSignal() });
        });

        this.querySelectorAll<HTMLButtonElement>('[data-thumb-hotel]').forEach(btn => {
            btn.addEventListener('click', () => {
                const hid = btn.dataset.thumbHotel;
                const idx = Number(btn.dataset.thumbIdx || 0);
                if (!hid) return;
                this._activePhotoByHotel[hid] = idx;
                this.renderView(`[data-thumb-hotel="${hid}"][data-thumb-idx="${idx}"]`);
            }, { signal: this.getBindSignal() });
        });

        this.querySelectorAll<HTMLButtonElement>('[data-open-gallery-id]').forEach(btn => {
            btn.addEventListener('click', () => {
                const hid = btn.dataset.openGalleryId || null;
                if (!hid) return;
                this._galleryHotelId = hid;
                this._galleryIdx = Number(btn.dataset.galleryIdx || 0);
                this.renderView('#btn-gallery-close');
                void this.enrichHotelAddress(hid);
            }, { signal: this.getBindSignal() });
        });

        const dialogElement = this.querySelector<HTMLDialogElement>('#tp-hotel-gallery-dialog');
        if (dialogElement) {
            const handleCloseGallery = () => {
                const prevId = this._galleryHotelId;
                this._galleryHotelId = null;
                if (dialogElement.open) dialogElement.close();
                this.renderView(prevId ? `[data-open-gallery-id="${prevId}"]` : undefined);
            };
            dialogElement.addEventListener('cancel', e => {
                e.preventDefault();
                handleCloseGallery();
            }, { signal: this.getBindSignal() });
            dialogElement.addEventListener('click', e => {
                if (e.target === dialogElement) handleCloseGallery();
            }, { signal: this.getBindSignal() });
            this.querySelector('#btn-gallery-close')?.addEventListener('click', handleCloseGallery, { signal: this.getBindSignal() });
            this.querySelector('#btn-gallery-prev')?.addEventListener('click', () => {
                this._galleryIdx--;
                this.renderView('#btn-gallery-prev');
            }, { signal: this.getBindSignal() });
            this.querySelector('#btn-gallery-next')?.addEventListener('click', () => {
                this._galleryIdx++;
                this.renderView('#btn-gallery-next');
            }, { signal: this.getBindSignal() });
            this.querySelectorAll<HTMLButtonElement>('[data-dialog-thumb-idx]').forEach(btn => {
                btn.addEventListener('click', () => {
                    this._galleryIdx = Number(btn.dataset.dialogThumbIdx || 0);
                    this.renderView(`[data-dialog-thumb-idx="${this._galleryIdx}"]`);
                }, { signal: this.getBindSignal() });
            });
            dialogElement.addEventListener('keydown', e => {
                if (e.key === 'ArrowLeft') {
                    e.preventDefault();
                    this._galleryIdx--;
                    this.renderView('#btn-gallery-prev');
                } else if (e.key === 'ArrowRight') {
                    e.preventDefault();
                    this._galleryIdx++;
                    this.renderView('#btn-gallery-next');
                }
            }, { signal: this.getBindSignal() });
        }
    }
}
