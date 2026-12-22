import { registerItineraryViewElement } from './ui/itinerary-view.element';
import { registerTripMapElement } from '../map';
import { registerHotelMapElement } from '../hotel';
import { createServerlessTripPlan } from './domain/plan.factory';

let _isRegistered = false;

export function registerItineraryFeatures(): void {
    if (_isRegistered) return;
    _isRegistered = true;
    registerTripMapElement();
    registerHotelMapElement();
    registerItineraryViewElement();
}

export { createServerlessTripPlan };
