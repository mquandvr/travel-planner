import {
    buildAmapUrl,
    buildAppleMapsUrl,
    buildGeoUri,
    buildGoogleMapsUrl,
    buildPlaceMapLinks,
    isChinaDestination,
    type PlaceAddressInput,
    type PlaceMapLinks
} from '../place-address-service';

export type MapLinksInput = PlaceAddressInput;
export type MapLinks = PlaceMapLinks;

export {
    buildAmapUrl,
    buildAppleMapsUrl,
    buildGeoUri,
    buildGoogleMapsUrl,
    isChinaDestination
};

export function buildMapLinks(input: MapLinksInput): MapLinks {
    return buildPlaceMapLinks(input);
}

export const buildMultiMapLinks = buildPlaceMapLinks;
