import { currentLang, escapeHtml, formatLocalizedPlaceName, t } from '../../../../core';
import type { HotelOption, TripPlan } from '../../../../core';
import { renderHotelsSection, type HotelFilterState } from '../../../hotel';
import {
    DEFAULT_TRAIN_FILTER,
    formatTransportShortLabel,
    getSelectedLegTransport,
    renderFlightsSection,
    type FlightFilterState,
    type FlightLegTab,
    type PriceDisplayMode,
    type TrainFilterState,
    type TransportModeId
} from '../../../transport';

export type StaySubTab = 'flights' | 'hotels';

export interface StayTabViewOptions {
    subTab: StaySubTab;
    flightFilter: FlightFilterState;
    trainFilter?: TrainFilterState;
    activeTransportMode?: TransportModeId;
    focusedTrainId?: string | null;
    expandedFlightId: string | null;
    flightPage: number;
    isFlightsLoading: boolean;
    hotelFilter: HotelFilterState;
    activePhotoByHotel: Record<string, number>;
    hotelPage: number;
    isHotelsLoading: boolean;
    focusedHotelId: string | null;
    shouldShowHotelMap: boolean;
    isSplitCollapsed?: boolean;
    activeArea?: string;
    priceMode: PriceDisplayMode;
    activeFlightLeg: FlightLegTab;
    regionHotels?: HotelOption[];
    outOfBoundsSelected?: HotelOption[];
}

const DEFAULT_HOTEL_FILTER: HotelFilterState = { star: 'all', propType: 'all', quick: 'all', sort: 'recommended' };
const DEFAULT_FLIGHT_FILTER: FlightFilterState = { sort: 'best', stops: 'all', airline: 'all', timeWindow: 'all' };

export function renderMissingPrereqNote(plan: TripPlan, tab: 'hotels' | 'map' | 'days'): string {
    const hasOut = Boolean(getSelectedLegTransport(plan, 'outbound'));
    const hasRetList = (Array.isArray(plan.returnFlights) && plan.returnFlights.length > 0)
        || (Array.isArray(plan.returnTrains) && plan.returnTrains.length > 0);
    const hasRet = !hasRetList || Boolean(getSelectedLegTransport(plan, 'return'));
    const isMissingFlight = !hasOut || !hasRet;
    const isMissingHotel = !(plan.hotels || []).some(h => h.selected);

    if (tab === 'hotels') {
        if (!isMissingFlight) return '';
        return `
        <div class="tp-step-note-banner" role="status">
            <span>ℹ️ ${escapeHtml(t('note.missingFlight'))}</span>
            <button type="button" class="btn btn-sm tp-note-jump-btn" data-next-tab="flights">${escapeHtml(t('note.goStep1'))}</button>
        </div>`;
    }
    if (!isMissingFlight && !isMissingHotel) return '';
    const msgKey = isMissingFlight && isMissingHotel ? 'note.missingBoth' : (isMissingFlight ? 'note.missingFlight' : 'note.missingHotel');
    return `
    <div class="tp-step-note-banner" role="status">
        <span>ℹ️ ${escapeHtml(t(msgKey))}</span>
        <div class="tp-note-actions">
            ${isMissingFlight ? `<button type="button" class="btn btn-sm tp-note-jump-btn" data-next-tab="flights">${escapeHtml(t('note.goStep1'))}</button>` : ''}
            ${isMissingHotel ? `<button type="button" class="btn btn-sm tp-note-jump-btn" data-next-tab="hotels">${escapeHtml(t('note.goStep2'))}</button>` : ''}
        </div>
    </div>`;
}

export function renderFlightsStep(plan: TripPlan, opts: Partial<StayTabViewOptions> = {}): string {
    const chosenOut = getSelectedLegTransport(plan, 'outbound');
    const chosenRet = getSelectedLegTransport(plan, 'return');
    const pickedParts: string[] = [];
    if (chosenOut) pickedParts.push(`${t('flight.departingLeg')}: ${formatTransportShortLabel(chosenOut)}`);
    if (chosenRet) pickedParts.push(`${t('flight.returnLeg')}: ${formatTransportShortLabel(chosenRet)}`);
    return `
    <div class="tp-tab-stack">
        ${renderFlightsSection(
            plan,
            opts.flightFilter || DEFAULT_FLIGHT_FILTER,
            {
                expandedFlightId: opts.expandedFlightId ?? null,
                flightPage: opts.flightPage || 1,
                isFlightsLoading: Boolean(opts.isFlightsLoading),
                priceMode: opts.priceMode || 'group',
                activeLeg: opts.activeFlightLeg || 'outbound',
                activeTransportMode: opts.activeTransportMode || 'flight',
                trainFilter: opts.trainFilter || DEFAULT_TRAIN_FILTER,
                focusedTrainId: opts.focusedTrainId ?? null
            }
        )}
        <div class="tp-step-footer-cta">
            <span class="tp-muted tp-stay-picked">
                ${pickedParts.length > 0 ? escapeHtml(pickedParts.join(' · ')) : escapeHtml(t('flight.unselected'))}
            </span>
            <button type="button" class="btn btn-accent btn-sm" data-next-tab="hotels">
                ${escapeHtml(t('stay.btnNextHotels'))}
            </button>
        </div>
    </div>`;
}

export function renderHotelsStep(plan: TripPlan, opts: Partial<StayTabViewOptions> = {}): string {
    const lang = currentLang();
    const chosenHotels = plan.hotels.filter(h => h.selected);
    const pickedText = chosenHotels.length > 0
        ? chosenHotels.map(h => formatLocalizedPlaceName(h.name, lang, h.bilingual?.name)).join(', ')
        : t('flight.unselected');
    return `
    <div class="tp-tab-stack">
        ${renderMissingPrereqNote(plan, 'hotels')}
        ${renderHotelsSection(
            plan,
            opts.hotelFilter || DEFAULT_HOTEL_FILTER,
            {
                activePhotoByHotel: opts.activePhotoByHotel || {},
                hotelPage: opts.hotelPage || 1,
                isHotelsLoading: Boolean(opts.isHotelsLoading),
                focusedHotelId: opts.focusedHotelId ?? null,
                shouldShowHotelMap: Boolean(opts.shouldShowHotelMap),
                isSplitCollapsed: Boolean(opts.isSplitCollapsed),
                activeArea: opts.activeArea || '',
                priceMode: opts.priceMode || 'group',
                regionHotels: opts.regionHotels,
                outOfBoundsSelected: opts.outOfBoundsSelected || []
            }
        )}
        <div class="tp-step-footer-cta">
            <span class="tp-muted tp-stay-picked">${escapeHtml(pickedText)}</span>
            <button type="button" class="btn btn-accent btn-sm" data-next-tab="food">
                ${escapeHtml(t('stay.btnNextFood'))}
            </button>
        </div>
    </div>`;
}
