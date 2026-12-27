import {
    registerTripFilterBar, registerTripFullscreenView, registerTripItemCard,
    registerTripMediaGallery, registerTripPlaceActions, registerTripPlaceCard,
    registerTripPlaceDetailDrawer, registerTripSkeletonPlayer
} from '../../../common';
import { PlanStateMethods } from './controllers/plan-state.controller';
import { SearchMethods } from './controllers/search.controller';
import { AsyncDataMethods } from './controllers/async-data.controller';
import { RenderMethods } from './controllers/render.controller';
import { MarkupMethods } from './controllers/markup.controller';
import { CalendarMethods } from './controllers/calendar.controller';
import { TripMergeMethods } from './controllers/trip-merge.controller';
import { TripEditMethods } from './controllers/trip-edit.controller';
import { BindCoreMethods } from './bindings/bind-core';
import { BindFlightsMethods } from './bindings/bind-flights';
import { BindHotelsMethods } from './bindings/bind-hotels';
import { BindHotelFiltersMethods } from './bindings/bind-hotel-filters';
import { BindTimelineMethods } from './bindings/bind-timeline';
import { BindPlacesMethods } from './bindings/bind-places';
import { BindAddPlaceSearchMethods } from './bindings/bind-add-place-search';
import { BindAddPlaceMethods } from './bindings/bind-add-place';
import { BindNotebookMethods } from './bindings/bind-notebook';
import { registerLiveClock } from './elements/live-clock';
import { registerBudgetSummary } from './elements/budget-summary';
import { registerMapPanel } from './elements/map-panel';
import { registerTripHeaderBar } from './elements/trip-header-bar';
import { registerTripPlanTabs } from './elements/trip-plan-tabs';
import { registerSelectionSummaryStrip } from './elements/selection-summary-strip';

export type ItineraryViewMixins =
    & PlanStateMethods
    & SearchMethods
    & AsyncDataMethods
    & RenderMethods
    & MarkupMethods
    & CalendarMethods
    & TripMergeMethods
    & TripEditMethods
    & BindCoreMethods
    & BindFlightsMethods
    & BindHotelsMethods
    & BindHotelFiltersMethods
    & BindTimelineMethods
    & BindPlacesMethods
    & BindAddPlaceSearchMethods
    & BindAddPlaceMethods
    & BindNotebookMethods;

const MIXIN_SOURCES: Array<{ prototype: object }> = [
    PlanStateMethods, SearchMethods, AsyncDataMethods, RenderMethods, MarkupMethods,
    CalendarMethods, TripMergeMethods, TripEditMethods, BindCoreMethods, BindFlightsMethods,
    BindHotelsMethods, BindHotelFiltersMethods, BindTimelineMethods, BindPlacesMethods,
    BindAddPlaceSearchMethods, BindAddPlaceMethods, BindNotebookMethods
];

export function applyItineraryViewMixins(target: { prototype: object }): void {
    for (const src of MIXIN_SOURCES) {
        for (const key of Object.getOwnPropertyNames(src.prototype)) {
            if (key === 'constructor') continue;
            const desc = Object.getOwnPropertyDescriptor(src.prototype, key);
            if (desc) Object.defineProperty(target.prototype, key, desc);
        }
    }
}

export function registerItinerarySubElements(): void {
    registerTripFullscreenView();
    registerTripItemCard();
    registerTripFilterBar();
    registerTripSkeletonPlayer();
    registerTripMediaGallery();
    registerTripPlaceActions();
    registerTripPlaceCard();
    registerTripPlaceDetailDrawer();
    registerLiveClock();
    registerBudgetSummary();
    registerMapPanel();
    registerTripHeaderBar();
    registerTripPlanTabs();
    registerSelectionSummaryStrip();
}
