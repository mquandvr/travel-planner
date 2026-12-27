import {
    buildAmapUrl,
    buildAppleMapsUrl,
    buildGeoUri,
    buildGoogleMapsHotelUrl,
    buildGoogleMapsUrl,
    buildPlaceMapLinks,
    isChinaDestination,
    type PlaceAddressInput,
    type PlaceMapLinks
} from '../place-address-service';
import type { HotelStayContext } from './deep-links.helper';

export type MapLinksInput = PlaceAddressInput;
export type MapLinks = PlaceMapLinks;

export {
    buildAmapUrl,
    buildAppleMapsUrl,
    buildGeoUri,
    buildGoogleMapsHotelUrl,
    buildGoogleMapsUrl,
    isChinaDestination
};

export function buildMapLinks(input: MapLinksInput, stay?: HotelStayContext | null): MapLinks {
    return buildPlaceMapLinks(input, stay);
}

export const buildMultiMapLinks = buildPlaceMapLinks;
