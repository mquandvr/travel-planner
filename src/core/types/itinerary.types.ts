import type { BilingualMap } from './bilingual.models';

export type PlaceCategory = 'airport' | 'station' | 'hotel' | 'food' | 'play';
export type FoodSubCategory = 'specialty' | 'restaurant' | 'cafe';
export type PlaySubCategory = 'sightseeing' | 'entertainment' | 'culture';
export type PlaceSubCategory = FoodSubCategory | PlaySubCategory;

export interface PlaceBilingualFields {
    name?: BilingualMap<string>;
    area?: BilingualMap<string>;
    address?: BilingualMap<string>;
    highlight?: BilingualMap<string>;
    signatureItems?: BilingualMap<string[]>;
    transportHint?: BilingualMap<string>;
}

export interface TripPlace {
    id: string;
    name: string;
    localName?: string;
    city?: string;
    category: PlaceCategory;
    address: string;
    addressEn?: string;
    addressVi?: string;
    addressLocal?: string;
    googlePlaceId?: string;
    area: string;
    lat: number;
    lng: number;
    priceVnd: number;
    priceCny?: number;
    priceRangeVnd?: { min: number; max: number };
    priceNote: string;
    highlight: string;
    openHours?: string;
    lastEntry?: string;
    bookingRule?: string;
    crowdTips?: string;
    signatureItems?: string[];
    imageUrl?: string;
    images?: string[];
    transportHint: string;
    durationMin: number;
    recommendedPeriod: 'morning' | 'lunch' | 'afternoon' | 'evening';
    selected: boolean;
    day: number;
    days?: number[];
    isCustom?: boolean;
    rating?: number;
    reviewCount?: number;
    reviews?: Array<{ author: string; text: string }>;
    subCategory?: PlaceSubCategory;
    verifiedSource?: string;
    sourceLink?: string;
    dataOrigin?: string;
    bilingual?: PlaceBilingualFields;
}

export interface RouteLeg {
    fromId: string;
    toId: string;
    distanceKm: number;
    durationMin: number;
    mode: 'walk' | 'bike' | 'metro' | 'taxi' | 'hsr';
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
    windSpeedKmh?: number;
    humidityPct?: number;
    wmoCode?: number;
    hourly?: HourlyWeatherPoint[];
}

export interface CityWeatherReport {
    city: string;
    currentTempC?: number;
    currentCondition?: string;
    currentIcon?: string;
    currentHumidityPct?: number;
    currentWindKmh?: number;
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
    startTime?: string;
    endTime?: string;
    durationMin?: number;
    bufferMin?: number;
    place: string;
    localName?: string;
    city?: string;
    category?: PlaceCategory;
    placeId?: string;
    area?: string;
    address?: string;
    addressEn?: string;
    addressVi?: string;
    addressLocal?: string;
    googlePlaceId?: string;
    openHours?: string;
    lastEntry?: string;
    bookingRule?: string;
    crowdTips?: string;
    signatureItems?: string[];
    imageUrl?: string;
    images?: string[];
    sourceLink?: string;
    dataOrigin?: string;
    verifiedSource?: string;
    travelNote?: string;
    dishOrActivity?: string;
    estimatedCostVnd?: number;
    costNote?: string;
    transport?: string;
    distanceKm?: number;
    lat?: number;
    lng?: number;
    detail: string;
    tip: string;
    bilingual?: PlaceBilingualFields;
}

export interface ItineraryDay {
    day: number;
    date: string;
    title: string;
    city?: string;
    lunarLabel?: string;
    holidayAdvisory?: string;
    totalDistanceKm?: number;
    estimatedDayCostVnd?: number;
    blocks: ItineraryBlock[];
}
