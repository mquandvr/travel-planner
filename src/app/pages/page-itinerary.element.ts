import { BaseElement, defineElement } from '../../core';
import type { TripPlan } from '../../core';
import type { ItineraryViewElement } from '../../features/itinerary';

export class PageItineraryElement extends BaseElement {
    private _syncedSignature = '';

    protected override onMount(): void {
        this.dataset.page = 'itinerary';
    }

    public getTimelineView(): ItineraryViewElement | null {
        return this.querySelector<ItineraryViewElement>('#el-itinerary-timeline');
    }

    public syncPlan(plan: TripPlan | null, isForce = false): boolean {
        const view = this.getTimelineView();
        if (!view || typeof view.setPlan !== 'function') return false;
        if (!plan) {
            if (this._syncedSignature || view.hasPlan?.()) {
                this._syncedSignature = '';
                view.clearPlan?.();
                return true;
            }
            return false;
        }
        const wxSig = `${plan.weather?.mode || ''}:${plan.weather?.updatedAt || ''}:${plan.weather?.destination?.days?.length ?? 0}`;
        const nextSig = `${plan.id}:${plan.updatedAt || plan.createdAt}:${plan.budget?.totalVnd ?? 0}:${plan.itinerary?.length ?? 0}:${(plan.places || []).filter(p => p.selected).length}:${wxSig}`;
        if (!isForce && nextSig === this._syncedSignature && view.hasPlan?.()) {
            return false;
        }
        this._syncedSignature = nextSig;
        view.setPlan(plan, 'timeline');
        return true;
    }

    public refreshLanguage(): void {
        this.getTimelineView()?.refreshLanguage?.();
    }

    public onPageEnter(): void {
        this.setAttribute('data-page-active', '1');
    }

    public onPageLeave(): void {
        this.removeAttribute('data-page-active');
    }
}

export function registerPageItinerary(): void {
    defineElement('page-itinerary', PageItineraryElement);
}
