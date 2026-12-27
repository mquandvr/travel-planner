import {
    currentLang,
    extractLocalizedOsmName,
    formatHotelFallbackAddress,
    formatLocalizedLocationText,
    formatLocalizedPlaceName,
    formatNominatimReverseAddress,
    formatOverpassAddress,
    formatPlaceTitle,
    hasNonLatinScript,
    hasStreetAddress,
    inferDestinationCountry,
    isSyntheticZoneLabel,
    sanitizeAddressText,
    sanitizeAreaText,
    transliterateCjkSegment,
    type FormattedOsmAddress,
    type HotelAddressFallbackInput,
    type LangCode
} from '../../core';
import { getCopyableEnglishAddress, getDisplayAddress } from '../place-address-service';

export {
    extractLocalizedOsmName,
    formatHotelFallbackAddress,
    formatLocalizedLocationText,
    formatLocalizedPlaceName,
    formatNominatimReverseAddress,
    formatOverpassAddress,
    formatPlaceTitle,
    hasNonLatinScript,
    hasStreetAddress,
    inferDestinationCountry,
    isSyntheticZoneLabel,
    sanitizeAddressText,
    sanitizeAreaText,
    transliterateCjkSegment,
    type FormattedOsmAddress,
    type HotelAddressFallbackInput
};

export interface FullAddressInput {
    address?: string;
    addressEn?: string;
    addressVi?: string;
    addressLocal?: string;
    area?: string;
    district?: string;
    name?: string;
    destination?: string;
    lang?: LangCode;
}

export function formatFullAddress(input: FullAddressInput): string {
    return getDisplayAddress(input, input.lang ?? currentLang());
}

export function buildCopyAddressText(name: string, address?: string, destination?: string): string {
    return getCopyableEnglishAddress({ name, address, destination });
}
