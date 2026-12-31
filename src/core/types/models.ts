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

export interface CityStayLeg {
    city: string;
    cityCode?: string;
    nights: number;
    transitMode?: 'flight' | 'hsr' | 'train' | 'car';
}

export interface InterCityTransitLeg {
    id: string;
    day: number;
    fromCity: string;
    toCity: string;
    mode: 'hsr' | 'flight' | 'train';
    code?: string;
    departTime?: string;
    arriveTime?: string;
    durationMin?: number;
    departureHub: string;
    arrivalHub: string;
    securityBufferMin: number;
    estimatedPriceVnd: number;
    status?: 'booked' | 'paid' | 'pending' | 'estimated';
    luggageLimitKg?: number;
    luggageSumCm?: number;
}

export interface TripExchangeRates {
    base: 'VND';
    updatedAt?: string;
    rates: Record<string, number>;
}

export type BookedCostStatus = 'booked' | 'paid' | 'pending';
export type BookedCostCurrency = 'VND' | 'CNY' | 'USD';

export interface BookedCostItem {
    id: string;
    label: string;
    status: BookedCostStatus;
    amount: number;
    currency: BookedCostCurrency;
    coversCategories?: Array<'flight' | 'hotel' | 'train' | 'insurance' | 'ticket'>;
    sourceNote?: string;
    ticketNote?: string;
}

export interface PackingItem {
    id: string;
    group: 'clothing' | 'toiletries' | 'electronics' | 'documents' | 'essentials';
    label: string;
    qty: string;
    essential: 'required' | 'recommended' | 'tip';
    luggageZone: 'carry_on' | 'checked' | 'either';
    note?: string;
    packed: boolean;
}

export interface TripRequest {
    origin: string;
    destination: string;
    sideCities?: string[];
    cityLegs?: CityStayLeg[];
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
    dueOffsetDays?: number;
    dueDate?: string;
    priority?: 'critical' | 'high' | 'tip';
    category?: 'booking' | 'payment' | 'apps' | 'onsite' | 'documents';
    channel?: string;
    status?: 'todo' | 'pending' | 'done';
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
    interCityLegs?: InterCityTransitLeg[];
    hotels: HotelOption[];
    places?: TripPlace[];
    dayRoutePrefs?: Record<number, DayRoutePref>;
    itinerary: ItineraryDay[];
    budget: TripBudget;
    exchangeRates?: TripExchangeRates;
    bookedCosts?: BookedCostItem[];
    excludeUnbookedHotelsInBudget?: boolean;
    checklist: ChecklistItem[];
    packingList?: PackingItem[];
    sources: TripCitation[];
    notebookSummary: string;
    guide?: DestinationGuide;
    weather?: TripWeatherData;
}