import type {
    BilingualMap,
    FoodSubCategory,
    LangCode,
    PlaySubCategory,
    TripCitation
} from '../../../core';

export type NotebookScope = 'all' | 'flights' | 'hotels' | 'foods' | 'activities';
export type NotebookImportMode = 'merge' | 'replace';
export type NotebookModalTab = 'research' | 'schema' | 'import';

export interface NotebookPromptContext {
    origin: string;
    destination: string;
    departDate: string;
    returnDate: string;
    days: number;
    adults: number;
    children: number;
    scope: NotebookScope;
    lang: LangCode;
}

export interface NotebookFlightRecord {
    id: string;
    leg: 'outbound' | 'return';
    airline: string;
    flightNumber?: string;
    aircraft?: string;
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
    signatureItems: BilingualMap<string[]>;
    transportHint: BilingualMap<string>;
    priceVnd: number;
    openingHours: string;
    durationMin: number;
    recommendedPeriod: 'morning' | 'lunch' | 'afternoon' | 'evening';
    lat?: number;
    lng?: number;
    hasValidCoords: boolean;
    imageUrl?: string;
    images?: string[];
    imageUrls?: string[];
    hasValidImage: boolean;
    rating?: number;
    verifiedSource?: string;
}

export interface NotebookParsedBundle {
    flights: NotebookFlightRecord[];
    returnFlights: NotebookFlightRecord[];
    hotels: NotebookHotelRecord[];
    foods: NotebookPlaceRecord[];
    activities: NotebookPlaceRecord[];
    sources: TripCitation[];
}

export interface NotebookValidationCounts {
    flights: number;
    returnFlights: number;
    hotels: number;
    foods: number;
    activities: number;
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
    addedHotels: number;
    addedFoods: number;
    addedActivities: number;
    mergedCount: number;
    skippedApiCount: number;
    hydratedCoordsCount: number;
    hydratedImageCount: number;
    storeFailures: string[];
}

export interface NotebookHydrationProgress {
    stage: 'validating' | 'hydrating' | 'saving' | 'done';
    percent: number;
    message: string;
}

export interface NotebookModalViewState {
    isOpen: boolean;
    scope: NotebookScope;
    activeTab: NotebookModalTab;
    importMode: NotebookImportMode;
    isSampleVisible: boolean;
    isHydrating: boolean;
    rawJsonText: string;
    validation: NotebookValidationReport | null;
    progress: NotebookHydrationProgress | null;
    context: NotebookPromptContext;
}
