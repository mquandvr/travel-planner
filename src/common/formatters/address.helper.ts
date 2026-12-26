import {
    formatHotelFallbackAddress,
    formatNominatimReverseAddress,
    formatOverpassAddress,
    formatPlaceTitle,
    hasStreetAddress,
    inferDestinationCountry,
    isSyntheticZoneLabel,
    sanitizeAddressText,
    sanitizeAreaText,
    type FormattedOsmAddress,
    type HotelAddressFallbackInput
} from '../../core';

export {
    formatHotelFallbackAddress,
    formatNominatimReverseAddress,
    formatOverpassAddress,
    formatPlaceTitle,
    hasStreetAddress,
    inferDestinationCountry,
    isSyntheticZoneLabel,
    sanitizeAddressText,
    sanitizeAreaText,
    type FormattedOsmAddress,
    type HotelAddressFallbackInput
};

export interface FullAddressInput {
    address?: string;
    area?: string;
    name?: string;
    destination?: string;
}

export function formatFullAddress(input: FullAddressInput): string {
    const dest = String(input.destination || '').trim();
    const cleaned = sanitizeAddressText(input.address || input.area, dest);
    if (cleaned) return cleaned;
    const name = String(input.name || '').trim();
    if (name && dest) return `${name}, ${dest}`;
    return name || dest;
}

export function buildCopyAddressText(name: string, address?: string): string {
    const n = String(name || '').trim();
    const a = String(address || '').trim();
    if (!n || !a) return a || n;
    return a.toLowerCase().startsWith(n.toLowerCase()) ? a : `${n} - ${a}`;
}
