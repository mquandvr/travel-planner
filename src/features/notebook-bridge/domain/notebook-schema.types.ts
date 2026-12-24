import type {
    BilingualMap,
    FoodSubCategory,
    LangCode,
    PlaySubCategory,
    TripCitation
} from '../../../core';

export type NotebookScope = 'all' | 'auto_itinerary' | 'food_play' | 'flights' | 'hotels' | 'foods' | 'activities';
export type NotebookDetailLevel = 'lite' | 'full' | 'budget';
export type NotebookImportMode = 'merge' | 'fill_missing' | 'replace';
export type NotebookModalTab = 'research' | 'schema' | 'import';
export type NotebookProgressDefaultMode = 'expanded' | 'auto_minimize';
export type NotebookRecommendedPeriod = 'morning' | 'lunch' | 'afternoon' | 'dinner' | 'evening';
export type NotebookTimeSlot = 'morning' | 'afternoon' | 'evening' | 'night';

export interface NotebookStationDetail {
    stationCode?: string;
    name?: BilingualMap<string>;
    address?: BilingualMap<string>;
    stationLat?: number;
    stationLng?: number;
}

export interface NotebookSeatOption {
    seatClass: string;
    label?: BilingualMap<string>;
    estimatedPriceVnd: number;
}

export interface NotebookItineraryBlockRecord {
    period: string;
    time: string;
    startTime?: string;
    endTime?: string;
    placeId?: string;
    place: BilingualMap<string>;
    category?: 'airport' | 'station' | 'hotel' | 'food' | 'play';
    durationMin?: number;
    bufferMin?: number;
    transportHint?: BilingualMap<string>;
    travelNote?: BilingualMap<string>;
    estimatedCostVnd?: number;
    detail?: BilingualMap<string>;
    sourceLink?: string;
    imageUrl?: string;
    imageUrls?: string[];
    verifiedSource?: string;
    dataOrigin?: string;
}

export interface NotebookItineraryStopRecord {
    id: string;
    refItemId?: string;
    category: 'airport' | 'station' | 'hotel' | 'food' | 'play';
    subCategory?: FoodSubCategory | PlaySubCategory;
    period: NotebookRecommendedPeriod;
    startTime: string;
    endTime: string;
    durationMin: number;
    bufferMin: number;
    dataOrigin?: string;
    name: BilingualMap<string>;
    area: BilingualMap<string>;
    address: BilingualMap<string>;
    description: BilingualMap<string>;
    signature?: BilingualMap<string>;
    signatureItems: BilingualMap<string[]>;
    amenities?: BilingualMap<string[]>;
    transportHint: BilingualMap<string>;
    travelNote?: BilingualMap<string>;
    rating?: number;
    priceVnd: number;
    openingHours: string;
    lat?: number;
    lng?: number;
    hasValidCoords: boolean;
    sourceLink?: string;
    imageUrl?: string;
    images?: string[];
    imageUrls?: string[];
    hasValidImage: boolean;
    verifiedSource?: string;
}

export interface NotebookItineraryDayRecord {
    day: number;
    dayNumber?: number;
    date?: string;
    title: BilingualMap<string>;
    dayTitle?: BilingualMap<string>;
    blocks: NotebookItineraryBlockRecord[];
    stops?: NotebookItineraryStopRecord[];
}

export interface NotebookPromptContext {
    origin: string;
    destination: string;
    departDate: string;
    returnDate: string;
    days: number;
    adults: number;
    children: number;
    scope: NotebookScope;
    detailLevel?: NotebookDetailLevel;
    lang: LangCode;
}

export interface NotebookFlightRecord {
    id: string;
    mode?: 'flight' | 'train';
    leg: 'outbound' | 'return';
    airline: string;
    flightNumber?: string;
    aircraft?: string;
    trainType?: 'regular' | 'high-speed';
    trainCode?: string;
    operator?: BilingualMap<string>;
    departureStation?: string;
    arrivalStation?: string;
    departureStationDetail?: NotebookStationDetail;
    arrivalStationDetail?: NotebookStationDetail;
    departureStationLat?: number;
    departureStationLng?: number;
    stationLat?: number;
    stationLng?: number;
    seatClass?: string;
    seatOptions?: NotebookSeatOption[];
    maxSpeedKmh?: number;
    durationMin?: number;
    timeSlot?: NotebookTimeSlot;
    isCombinedLeg?: boolean;
    combinedTransferNote?: BilingualMap<string>;
    amenities?: BilingualMap<string[]>;
    route: string;
    departureTime: string;
    arrivalTime: string;
    duration: string;
    stops: BilingualMap<string>;
    cabin: BilingualMap<string>;
    estimatedPriceVnd: number;
    badge?: BilingualMap<string>;
    reason?: BilingualMap<string>;
    bookingUrl?: string;
    verifiedSource?: string;
}

export interface NotebookHotelRecord {
    id: string;
    name: BilingualMap<string>;
    area: BilingualMap<string>;
    address: BilingualMap<string>;
    description: BilingualMap<string>;
    amenities: BilingualMap<string[]>;
    stars: string;
    rating: number;
    estimatedNightlyVnd: number;
    lat?: number;
    lng?: number;
    hasValidCoords: boolean;
    imageUrl?: string;
    images?: string[];
    imageUrls?: string[];
    hasValidImage: boolean;
    propertyType: string;
    hasFreeCancellation: boolean;
    hasBreakfastIncluded: boolean;
    hasPool: boolean;
    isNearBeach: boolean;
    hasBidet: boolean;
    bookingUrl?: string;
    verifiedSource?: string;
}

export interface NotebookPlaceRecord {
    id: string;
    category: 'food' | 'play';
    subCategory?: FoodSubCategory | PlaySubCategory;
    name: BilingualMap<string>;
    area: BilingualMap<string>;
    address: BilingualMap<string>;
    description: BilingualMap<string>;
    amenities?: BilingualMap<string[]>;
    signature?: BilingualMap<string>;
    signatureItems: BilingualMap<string[]>;
    transportHint: BilingualMap<string>;
    priceVnd: number;
    openingHours: string;
    durationMin: number;
    recommendedPeriod: NotebookRecommendedPeriod;
    lat?: number;
    lng?: number;
    hasValidCoords: boolean;
    imageUrl?: string;
    images?: string[];
    imageUrls?: string[];
    hasValidImage: boolean;
    rating?: number;
    sourceLink?: string;
    verifiedSource?: string;
}

export interface NotebookParsedBundle {
    flights: NotebookFlightRecord[];
    returnFlights: NotebookFlightRecord[];
    trains: NotebookFlightRecord[];
    returnTrains: NotebookFlightRecord[];
    hotels: NotebookHotelRecord[];
    foods: NotebookPlaceRecord[];
    activities: NotebookPlaceRecord[];
    itineraryDays?: NotebookItineraryDayRecord[];
    sources: TripCitation[];
}

export interface NotebookValidationCounts {
    flights: number;
    returnFlights: number;
    trains: number;
    returnTrains: number;
    hotels: number;
    foods: number;
    activities: number;
    itineraryDays?: number;
    itineraryStops?: number;
    totalValid: number;
    skippedCount: number;
}

export interface NotebookValidationReport {
    isValid: boolean;
    hasStrippedFence: boolean;
    errors: string[];
    warnings: string[];
    counts: NotebookValidationCounts;
    bundle: NotebookParsedBundle | null;
}

export interface NotebookHydrationSummary {
    mode: NotebookImportMode;
    addedFlights: number;
    addedReturnFlights: number;
    addedTrains: number;
    addedReturnTrains: number;
    addedHotels: number;
    addedFoods: number;
    addedActivities: number;
    addedItineraryDays?: number;
    mergedCount: number;
    skippedApiCount: number;
    hydratedCoordsCount: number;
    hydratedImageCount: number;
    storeFailures: string[];
}

export interface NotebookGroupProgress {
    done: number;
    total: number;
}

export interface NotebookHydrationProgress {
    stage: 'validating' | 'hydrating' | 'saving' | 'done' | 'cancelled';
    percent: number;
    processedCount: number;
    totalCount: number;
    message: string;
    groups: {
        flights: NotebookGroupProgress;
        hotels: NotebookGroupProgress;
        foods: NotebookGroupProgress;
        activities: NotebookGroupProgress;
    };
}

export interface NotebookModalViewState {
    isOpen: boolean;
    scope: NotebookScope;
    detailLevel: NotebookDetailLevel;
    activeTab: NotebookModalTab;
    importMode: NotebookImportMode;
    progressDefault: NotebookProgressDefaultMode;
    isSampleVisible: boolean;
    isHydrating: boolean;
    rawJsonText: string;
    validation: NotebookValidationReport | null;
    progress: NotebookHydrationProgress | null;
    context: NotebookPromptContext;
}
