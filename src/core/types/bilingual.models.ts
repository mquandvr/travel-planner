export interface BilingualMap<T = string> {
    vi?: T;
    en?: T;
}

export type LocalizedText = string | BilingualMap<string>;
export type LocalizedList = string[] | BilingualMap<string[]> | Array<LocalizedText>;

export type BilingualCollectionKey = 'hotels' | 'dining' | 'attractions' | 'reviews';
export type ReviewCategoryKey = 'hotels' | 'dining' | 'attractions';

export interface BilingualBaseRecord {
    id: string;
    destinationKey: string;
    updatedAt: string;
}

export interface BilingualHotelRecord extends BilingualBaseRecord {
    name: BilingualMap<string>;
    area: BilingualMap<string>;
    address: BilingualMap<string>;
    description: BilingualMap<string>;
    amenities: BilingualMap<string[]>;
    stars: string;
    rating: number;
    estimatedNightlyVnd: number;
    imageUrl: string;
    images?: string[];
    lat: number;
    lng: number;
    freeCancellation: boolean;
    breakfastIncluded: boolean;
    hasPool: boolean;
    nearBeach: boolean;
    hasBidet: boolean;
    propertyType: string;
    verifiedSource?: string;
}

export interface BilingualDiningRecord extends BilingualBaseRecord {
    name: BilingualMap<string>;
    area: BilingualMap<string>;
    address: BilingualMap<string>;
    description: BilingualMap<string>;
    specialty: BilingualMap<string>;
    tags: BilingualMap<string[]>;
    priceVnd: number;
    openHours: string;
    imageUrl?: string;
    images?: string[];
    lat: number;
    lng: number;
    recommendedPeriod: 'morning' | 'lunch' | 'afternoon' | 'evening';
    subCategory?: string;
    verifiedSource?: string;
    transportHint?: BilingualMap<string>;
}

export interface BilingualAttractionRecord extends BilingualBaseRecord {
    name: BilingualMap<string>;
    area: BilingualMap<string>;
    address: BilingualMap<string>;
    description: BilingualMap<string>;
    tags: BilingualMap<string[]>;
    priceVnd: number;
    openHours: string;
    durationMin: number;
    imageUrl?: string;
    images?: string[];
    lat: number;
    lng: number;
    recommendedPeriod: 'morning' | 'lunch' | 'afternoon' | 'evening';
    subCategory?: string;
    verifiedSource?: string;
    transportHint?: BilingualMap<string>;
}

export interface BilingualReviewRecord extends BilingualBaseRecord {
    category: ReviewCategoryKey;
    targetId: string;
    author: string;
    travelerType?: string;
    rating: number;
    date: string;
    comment: BilingualMap<string>;
}

export interface BilingualCatalogData {
    destinationKey: string;
    hotels: BilingualHotelRecord[];
    dining: BilingualDiningRecord[];
    attractions: BilingualAttractionRecord[];
    reviews: BilingualReviewRecord[];
}

export interface BilingualAssertResult {
    isOk: boolean;
    env: 'test' | 'production';
    destinationKey: string;
    collectionNames: Record<BilingualCollectionKey, string>;
    counts: Record<BilingualCollectionKey, number>;
    hasUniqueIds: boolean;
    isUpsertUpdatedAtValid: boolean;
    missingBilingual: Array<{ collection: BilingualCollectionKey; id: string; fields: string[] }>;
    isFallbackValid: boolean;
    errors: string[];
}
