import { t } from '../../../../core';
import {
    type HotelBedFilter,
    type HotelBudgetPreset,
    type HotelPropTypeFilter,
    type HotelRatingFilter,
    type HotelSortKey,
    type HotelStarFilter
} from '../../../hotel';
import type { ItineraryViewElement } from '../itinerary-view.element';

export class BindHotelFiltersMethods {
    bindHotelFilters(this: ItineraryViewElement): void {
        const root = this.getBindRoot();
        root.querySelectorAll<HTMLButtonElement>('[data-hotel-star]').forEach(btn => {
            btn.addEventListener('click', () => {
                const star = btn.dataset.hotelStar as HotelStarFilter;
                if (!star) return;
                const nextStar: HotelStarFilter = this._hotelFilter.star === star ? 'all' : star;
                this._hotelFilter = { ...this._hotelFilter, star: nextStar };
                this._hotelPage = 1;
                if (this._plan) {
                    this.persistPlan({ ...this._plan, request: { ...this._plan.request, hotelStars: nextStar === 'all' ? 'any' : `${nextStar}★` } }, ['hotels']);
                }
                this.renderView(`[data-hotel-star="${star}"]`, false, 'active');
            }, { signal: this.getBindSignal() });
        });

        root.querySelectorAll<HTMLButtonElement>('[data-hotel-type]').forEach(btn => {
            btn.addEventListener('click', () => {
                const propType = btn.dataset.hotelType as HotelPropTypeFilter;
                if (!propType) return;
                const nextType: HotelPropTypeFilter = this._hotelFilter.propType === propType ? 'all' : propType;
                this._hotelFilter = { ...this._hotelFilter, propType: nextType };
                this._hotelPage = 1;
                if (this._plan) {
                    this.persistPlan({ ...this._plan, request: { ...this._plan.request, hotelPropertyType: nextType } }, ['hotels']);
                }
                this.renderView(`[data-hotel-type="${propType}"]`, false, 'active');
            }, { signal: this.getBindSignal() });
        });

        root.querySelectorAll<HTMLButtonElement>('[data-hotel-quick-toggle]').forEach(btn => {
            btn.addEventListener('click', () => {
                const qKey = btn.dataset.hotelQuickToggle || '';
                if (!qKey) return;
                const cur = new Set(this._hotelFilter.quickToggles || []);
                if (cur.has(qKey)) cur.delete(qKey);
                else cur.add(qKey);
                this._hotelFilter = { ...this._hotelFilter, quickToggles: [...cur] };
                this._hotelPage = 1;
                this.renderView(`[data-hotel-quick-toggle="${qKey}"]`, false, 'active');
            }, { signal: this.getBindSignal() });
        });

        root.querySelectorAll<HTMLInputElement>('[data-hotel-extra-chk]').forEach(chk => {
            chk.addEventListener('change', () => {
                const eKey = chk.dataset.hotelExtraChk || '';
                if (!eKey) return;
                const cur = new Set(this._hotelFilter.extraPerks || []);
                if (chk.checked) cur.add(eKey);
                else cur.delete(eKey);
                this._hotelFilter = { ...this._hotelFilter, extraPerks: [...cur] };
                this._hotelPage = 1;
                this.renderView('#tp-hotel-extra-pop > summary', false, 'active');
            }, { signal: this.getBindSignal() });
        });

        root.querySelector<HTMLInputElement>('#tp-hotel-extra-notes')?.addEventListener('change', e => {
            const notes = (e.target as HTMLInputElement).value.trim();
            this._hotelFilter = { ...this._hotelFilter, extraNotes: notes };
            if (this._plan) {
                this.persistPlan({ ...this._plan, request: { ...this._plan.request, hotelAmenities: notes } }, ['hotels']);
            }
            const sumSpan = root.querySelector('#tp-hotel-extra-pop > summary span');
            if (sumSpan) {
                const cnt = (this._hotelFilter.extraPerks?.length || 0) + (notes ? 1 : 0);
                sumSpan.textContent = `${t('hotel.extraPerksBtn')}${cnt > 0 ? ` (${cnt})` : ' (+)'}`;
            }
        }, { signal: this.getBindSignal() });

        root.querySelectorAll<HTMLButtonElement>('[data-hotel-budget-preset]').forEach(btn => {
            btn.addEventListener('click', () => {
                const preset = (btn.dataset.hotelBudgetPreset || 'all') as HotelBudgetPreset;
                this._hotelFilter = { ...this._hotelFilter, budgetPreset: preset, minPriceM: '', maxPriceM: '' };
                this._hotelPage = 1;
                this.renderView('#tp-hotel-budget-pop > summary', false, 'active');
            }, { signal: this.getBindSignal() });
        });

        root.querySelector<HTMLInputElement>('#tp-hotel-min-m')?.addEventListener('input', e => {
            const minPriceM = (e.target as HTMLInputElement).value.trim();
            this._hotelFilter = { ...this._hotelFilter, budgetPreset: 'custom', minPriceM };
            this._hotelPage = 1;
            this.renderView(undefined, false, 'active');
        }, { signal: this.getBindSignal() });

        root.querySelector<HTMLInputElement>('#tp-hotel-max-m')?.addEventListener('input', e => {
            const maxPriceM = (e.target as HTMLInputElement).value.trim();
            this._hotelFilter = { ...this._hotelFilter, budgetPreset: 'custom', maxPriceM };
            this._hotelPage = 1;
            this.renderView(undefined, false, 'active');
        }, { signal: this.getBindSignal() });

        root.querySelector<HTMLSelectElement>('#tp-hotel-rating-select')?.addEventListener('change', e => {
            const minRating = ((e.target as HTMLSelectElement).value || 'all') as HotelRatingFilter;
            this._hotelFilter = { ...this._hotelFilter, minRating };
            this._hotelPage = 1;
            if (this._plan) {
                this.persistPlan({ ...this._plan, request: { ...this._plan.request, hotelMinRating: minRating } }, ['hotels']);
            }
            this.renderView('#tp-hotel-rating-select', false, 'active');
        }, { signal: this.getBindSignal() });

        root.querySelector<HTMLInputElement>('#tp-hotel-rooms-input')?.addEventListener('change', e => {
            const rooms = Math.max(1, Math.min(10, Number((e.target as HTMLInputElement).value) || 1));
            this._hotelFilter = { ...this._hotelFilter, rooms };
            if (this._plan) {
                const nights = Math.max(1, (this._plan.request.days || 2) - 1);
                const nextHotels = this._plan.hotels.map(h => (
                    h.estimatedNightlyVnd > 0
                        ? { ...h, totalEstimatedVnd: h.estimatedNightlyVnd * nights * rooms }
                        : h
                ));
                this._hotelCache.syncFromPlanHotels(nextHotels);
                const nextPlan = this.recalcFlightHotelBudget({
                    ...this._plan,
                    updatedAt: new Date().toISOString(),
                    request: { ...this._plan.request, hotelRooms: rooms },
                    hotels: nextHotels
                });
                this.persistPlan(nextPlan);
            }
            this.renderView('#tp-hotel-room-pop > summary');
        }, { signal: this.getBindSignal() });

        root.querySelector<HTMLSelectElement>('#tp-hotel-bed-select')?.addEventListener('change', e => {
            const bedType = ((e.target as HTMLSelectElement).value || 'any') as HotelBedFilter;
            this._hotelFilter = { ...this._hotelFilter, bedType };
            this._hotelPage = 1;
            if (this._plan) {
                this.persistPlan({ ...this._plan, request: { ...this._plan.request, hotelBedType: bedType === 'king_twin' ? 'king' : bedType } }, ['hotels']);
            }
            this.renderView('#tp-hotel-bed-select', false, 'active');
        }, { signal: this.getBindSignal() });

        root.querySelector<HTMLInputElement>('#tp-hotel-search')?.addEventListener('input', e => {
            const query = (e.target as HTMLInputElement).value;
            this._hotelFilter = { ...this._hotelFilter, query };
            this._hotelPage = 1;
            this.renderView(undefined, false, 'active');
        }, { signal: this.getBindSignal() });

        root.querySelector<HTMLSelectElement>('#tp-hotel-sort')?.addEventListener('change', e => {
            const sort = (e.target as HTMLSelectElement).value as HotelSortKey;
            this._hotelFilter = { ...this._hotelFilter, sort };
            this.renderView('#tp-hotel-sort', false, 'active');
        }, { signal: this.getBindSignal() });

        root.querySelector('#btn-hotel-reset-filter')?.addEventListener('click', () => {
            const rooms = this._plan?.request.hotelRooms || 1;
            this._hotelFilter = { star: 'all', propType: 'all', quick: 'all', quickToggles: [], extraPerks: [], budgetPreset: 'all', minPriceM: '', maxPriceM: '', minRating: 'all', bedType: 'any', rooms, sort: 'recommended' };
            this._hotelPage = 1;
            if (this._plan) {
                this.persistPlan({
                    ...this._plan,
                    request: {
                        ...this._plan.request,
                        hotelStars: 'all',
                        hotelPropertyType: 'all',
                        hotelMinRating: 'all',
                        hotelBedType: 'any',
                        hotelAmenities: ''
                    }
                }, ['hotels']);
            }
            this.renderView('#tp-tab-hotels', false, 'active');
        }, { signal: this.getBindSignal() });

        root.querySelectorAll<HTMLDetailsElement>('details.tp-filter-pop').forEach(pop => {
            pop.addEventListener('toggle', () => {
                if (!pop.open) return;
                root.querySelectorAll<HTMLDetailsElement>('details.tp-filter-pop[open]').forEach(other => {
                    if (other !== pop) other.open = false;
                });
            }, { signal: this.getBindSignal() });
        });
    }
}
