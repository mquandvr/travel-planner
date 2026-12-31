import type { BilingualMap } from './bilingual.models';

export interface FlightBilingualFields {
    badge?: BilingualMap<string>;
    reason?: BilingualMap<string>;
    stops?: BilingualMap<string>;
    cabin?: BilingualMap<string>;
}

export interface HotelBilingualFields {
    name?: BilingualMap<string>;
    area?: BilingualMap<string>;
    address?: BilingualMap<string>;
    reason?: BilingualMap<string>;
    amenities?: BilingualMap<string[]>;
}

export type TransportOptionMode = 'flight' | 'train';
export type TrainServiceType = 'regular' | 'high-speed';
export type TrainSeatClass = 'soft_seat' | 'berth_6' | 'berth_4_vip' | 'business_hsr';

export interface FlightOption {
    id: string;
    mode?: TransportOptionMode;
    leg?: 'outbound' | 'return';
    airline: string;
    airlineCode?: string;
    flightNumber?: string;
    aircraft?: string;
    originAirport?: string;
    destinationAirport?: string;
    trainType?: TrainServiceType;
    trainCode?: string;
    departureStation?: string;
    arrivalStation?: string;
    departureStationLat?: number;
    departureStationLng?: number;
    stationLat?: number;
    stationLng?: number;
    seatClass?: TrainSeatClass | string;
    maxSpeedKmh?: number;
    amenities?: string[];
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
    verifiedSource?: string;
    bilingual?: FlightBilingualFields;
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
    localName?: string;
    city?: string;
    stayNights?: number;
    checkInDay?: number;
    stars: string;
    area: string;
    address?: string;
    addressEn?: string;
    addressVi?: string;
    addressLocal?: string;
    googlePlaceId?: string;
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
    verifiedSource?: string;
    bilingual?: HotelBilingualFields;
}
