import { registerItineraryViewElement } from './ui/itinerary-view.element';
import { registerTripMapElement } from '../map';
import { registerHotelMapElement } from '../hotel';
import { createServerlessTripPlan } from './domain/plan.factory';

let _registered = false;

export function registerItineraryFeatures(): void {
    if (_registered) return;
    _registered = true;
    registerTripMapElement();
    registerHotelMapElement();
    registerItineraryViewElement();
}

export { createServerlessTripPlan };
