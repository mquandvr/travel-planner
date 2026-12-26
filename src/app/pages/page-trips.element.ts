import { BaseElement, defineElement } from '../../core';
import type { TripPlan } from '../../core';
import type { HistoryPageElement } from '../../features/trip-history';

export class PageTripsElement extends BaseElement {
    protected override onMount(): void {
        this.dataset.page = 'trips';
    }

    public getHistoryView(): HistoryPageElement | null {
        return this.querySelector<HistoryPageElement>('#el-history');
    }

    public setTrips(trips: TripPlan[]): void {
        this.getHistoryView()?.setTrips(trips);
    }

    public refreshLanguage(): void {
        this.getHistoryView()?.refreshLanguage?.();
    }

    public onPageEnter(): void {
        this.setAttribute('data-page-active', '1');
    }

    public onPageLeave(): void {
        this.removeAttribute('data-page-active');
    }
}

export function registerPageTrips(): void {
    defineElement('page-trips', PageTripsElement);
}
