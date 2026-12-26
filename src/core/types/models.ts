import type { FlightOption, HotelOption } from './booking.types';
import type { ItineraryDay, TripPlace, TripWeatherData } from './itinerary.types';

export type * from './booking.types';
export type * from './itinerary.types';

export type LangCode = 'vi' | 'en';
export type ToastType = 'success' | 'info' | 'warn' | 'error';
export type AppPage = 'home' | 'planner' | 'timeline' | 'tools';
export type PlannerStep = 'form' | 'pipeline' | 'result';

export interface ThemeManifest {
    id: string;
    name: Record<LangCode, string>;
    css?: string;
    js?: string;
}

export interface TripRequest {
    origin: string;
    destination: string;
    departDate: string;
    returnDate: string;
    days: number;
    adults: number;
    children: number;
    flightCabin: string;
    flightTime: string;
    directOnly: boolean;
    flightNotes: string;
    hotelStars: string;
    hotelPropertyType?: string;
    hotelPropertyTypes?: string[];
    hotelMinRating?: string;
    hotelBedType?: string;
    hotelRooms?: number;
    hotelPerks?: string[];
    hotelArea: string;
    hotelAmenities: string;
    hotelBudget: string;
    tripStyle: string;
    extraNotes: string;
    lang: LangCode;
}

export interface TripCitation {
    title: string;
    url: string;
    source: string;
}

export interface ResearchResult {
    mode: 'live' | 'demo';
    collectedAt: string;
    summary: string;
    notebookUsed: boolean;
    notebookSummary: string;
    citations: TripCitation[];
}

export interface BudgetItem {
    label: string;
    amountVnd: number;
    subItems?: BudgetItem[];
}

export interface TripBudget {
    currency: string;
    totalVnd: number;
    perPersonVnd: number;
    items: BudgetItem[];
}

export interface ChecklistItem {
    id: string;
    text: string;
    done: boolean;
}

export interface EmergencyContact {
    label: string;
    phone: string;
    note: string;
}

export interface DestinationGuide {
    isInternational: boolean;
    weatherSummary: string;
    clothingTips: string[];
    localTips: string[];
    embassy?: {
        name: string;
        address: string;
        phone: string;
        hotline: string;
    };
    emergencyContacts: EmergencyContact[];
}

export interface DayRoutePref {
    startPlaceId?: string;
    returnToHotel?: boolean;
}

export interface TripPlan {
    id: string;
    mode: 'live' | 'demo' | 'manual';
    createdAt: string;
    updatedAt?: string;
    request: TripRequest;
    headline: string;
    summary: string;
    flights: FlightOption[];
    returnFlights?: FlightOption[];
    trains?: FlightOption[];
    returnTrains?: FlightOption[];
    hotels: HotelOption[];
    places?: TripPlace[];
    dayRoutePrefs?: Record<number, DayRoutePref>;
    itinerary: ItineraryDay[];
    budget: TripBudget;
    checklist: ChecklistItem[];
    sources: TripCitation[];
    notebookSummary: string;
    guide?: DestinationGuide;
    weather?: TripWeatherData;
}