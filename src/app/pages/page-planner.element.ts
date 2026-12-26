import { BaseElement, defineElement } from '../../core';
import type { ItineraryViewElement } from '../../features/itinerary';
import type { TripFormElement } from '../../features/trip-form';
import type { AppScraperStage } from '../../components/app-scraper-stage';
import type { AppIntentPanel } from '../../components/app-intent-panel';

export class PagePlannerElement extends BaseElement {
    protected override onMount(): void {
        this.dataset.page = 'planner';
    }

    public getItineraryView(): ItineraryViewElement | null {
        return this.querySelector<ItineraryViewElement>('#el-itinerary');
    }

    public getTripForm(): TripFormElement | null {
        return this.querySelector<TripFormElement>('#el-trip-form');
    }

    public getScraperStage(): AppScraperStage | null {
        return this.querySelector<AppScraperStage>('#el-scraper');
    }

    public getIntentPanel(): AppIntentPanel | null {
        return this.querySelector<AppIntentPanel>('#el-intent-panel');
    }

    public refreshLanguage(): void {
        this.getTripForm()?.refreshLanguage?.();
        this.getScraperStage()?.refreshLanguage?.();
        this.getIntentPanel()?.refreshLanguage?.();
        this.getItineraryView()?.refreshLanguage?.();
    }

    public onPageEnter(): void {
        this.setAttribute('data-page-active', '1');
    }

    public onPageLeave(): void {
        this.removeAttribute('data-page-active');
    }
}

export function registerPagePlanner(): void {
    defineElement('page-planner', PagePlannerElement);
}
