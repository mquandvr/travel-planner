export type LangCode = 'vi' | 'en';
export type ToastType = 'success' | 'info' | 'warn' | 'error';
export type AppPage = 'home' | 'planner' | 'timeline';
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
    notebookNotes: string;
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

export interface FlightOption {
    id: string;
    leg?: 'outbound' | 'return';
    airline: string;
    airlineCode?: string;
    flightNumber?: string;
    aircraft?: string;
    originAirport?: string;
    destinationAirport?: string;
    route: string;
    departureTime: string;
    arrivalTime: string;
    duration: string;
    stops: string;
    cabin: string;
    estimatedPriceVnd: number;
    badge: string;
    reason: string;
    bookingUrl: string;
    tripComUrl?: string;
    lat?: number;
    lng?: number;
    otaLinks?: {
        googleHotels?: string;
        trip?: string;
        booking?: string;
        agoda?: string;
        traveloka?: string;
    };
    selected?: boolean;
}

export interface HotelReview {
    author: string;
    travelerType: string;
    score: string;
    date: string;
    comment: string;
}

export interface HotelRatingsBreakdown {
    location: number;
    cleanliness: number;
    service: number;
    facilities: number;
}

export interface HotelOption {
    id: string;
    name: string;
    stars: string;
    area: string;
    address?: string;
    distanceNote?: string;
    rating: string;
    ratingLabel?: string;
    reviewCountLabel?: string;
    imageUrl?: string;
    images?: string[];
    roomType?: string;
    propertyType?: string;
    checkInTime?: string;
    checkOutTime?: string;
    freeCancellation?: boolean;
    breakfastIncluded?: boolean;
    hasPool?: boolean;
    nearBeach?: boolean;
    hasBidet?: boolean;
    bidetNote?: string;
    estimatedNightlyVnd: number;
    totalEstimatedVnd: number;
    highlights: string[];
    amenities?: string[];
    ratingsBreakdown?: HotelRatingsBreakdown;
    reviews?: HotelReview[];
    badge: string;
    reason: string;
    bookingUrl: string;
    tripComUrl?: string;
    lat?: number;
    lng?: number;
    otaLinks?: {
        googleHotels?: string;
        trip?: string;
        booking?: string;
        agoda?: string;
        traveloka?: string;
    };
    selected?: boolean;
}

export type PlaceCategory = 'airport' | 'hotel' | 'food' | 'play';

export interface TripPlace {
    id: string;
    name: string;
    category: PlaceCategory;
    address: string;
    area: string;
    lat: number;
    lng: number;
    priceVnd: number;
    priceNote: string;
    highlight: string;
    openHours?: string;
    signatureItems?: string[];
    imageUrl?: string;
    transportHint: string;
    durationMin: number;
    recommendedPeriod: 'morning' | 'lunch' | 'afternoon' | 'evening';
    selected: boolean;
    day: number;
    days?: number[];
    isCustom?: boolean;
}

export interface RouteLeg {
    fromId: string;
    toId: string;
    distanceKm: number;
    durationMin: number;
    mode: 'walk' | 'bike' | 'taxi';
    estimatedCostVnd: number;
}

export interface OptimizedDayRoute {
    day: number;
    stops: TripPlace[];
    legs: RouteLeg[];
    totalDistanceKm: number;
    totalDurationMin: number;
}

export interface HourlyWeatherPoint {
    hour: string;
    tempC: number;
    rainProb: number;
    condition: string;
    icon: string;
}

export interface DailyWeatherSummary {
    date: string;
    minC: number;
    maxC: number;
    rainProb: number;
    condition: string;
    icon: string;
    source: 'live' | 'historical' | 'seasonal';
    hourly?: HourlyWeatherPoint[];
}

export interface CityWeatherReport {
    city: string;
    currentTempC?: number;
    currentCondition?: string;
    currentIcon?: string;
    historicalNote: string;
    avgMinC: number;
    avgMaxC: number;
    rainyDaysHint: string;
    days: DailyWeatherSummary[];
}

export interface TripWeatherData {
    updatedAt: string;
    mode: 'live' | 'historical' | 'seasonal';
    origin: CityWeatherReport;
    destination: CityWeatherReport;
}

export interface ItineraryBlock {
    period: string;
    time: string;
    place: string;
    category?: PlaceCategory;
    placeId?: string;
    address?: string;
    openHours?: string;
    signatureItems?: string[];
    imageUrl?: string;
    dishOrActivity?: string;
    estimatedCostVnd?: number;
    costNote?: string;
    transport?: string;
    distanceKm?: number;
    lat?: number;
    lng?: number;
    detail: string;
    tip: string;
}

export interface ItineraryDay {
    day: number;
    date: string;
    title: string;
    totalDistanceKm?: number;
    estimatedDayCostVnd?: number;
    blocks: ItineraryBlock[];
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
