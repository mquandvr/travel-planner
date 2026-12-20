import type { FlightOption, LangCode, TripPlan } from '../../../core';

export type TransportModeId = 'flight' | 'train' | 'bus';
export type TransportLeg = 'outbound' | 'return';

export interface TransportFilterOption {
    value: string;
    label: string;
    count?: number;
}

export interface TransportFilterFieldConfig {
    key: string;
    labelKey: string;
    kind: 'chips' | 'select' | 'multi' | 'toggle';
    options: TransportFilterOption[];
}

export interface TransportFilterConfig {
    sortOptions: Array<{ key: 'best' | 'cheapest'; labelKey: string; hintKey?: string }>;
    fields: TransportFilterFieldConfig[];
}

export interface TransportSearchCriteria {
    origin: string;
    destination: string;
    departDate: string;
    returnDate: string;
    adults: number;
    children: number;
    cabin?: string;
    directOnly?: boolean;
    timeWindow?: string;
    lang: LangCode;
}

export interface TransportSearchResult<T = FlightOption> {
    outbound: T[];
    returnLeg: T[];
}

export interface TransportSelection<T = FlightOption> {
    outbound: T | null;
    returnLeg: T | null;
}

export interface TransportRenderContext {
    plan: TripPlan;
    priceMode: 'group' | 'perPerson';
    expandedId: string | null;
    isSelected: boolean;
    displayPriceVnd: number;
    legDateLabel: string;
    legOrigLabel: string;
    legDestLabel: string;
    legUnitKey: string;
    googleUrl: string;
    tripComUrl: string;
}

export interface TransportStrategy<T = FlightOption> {
    readonly id: TransportModeId;
    readonly icon: string;
    readonly labelKey: string;
    readonly available: boolean;
    readonly badgeKey?: string;
    getFiltersConfig(items: T[], state: { stops?: string; timeWindow?: string; airlines?: string[]; cabin?: string }): TransportFilterConfig;
    search(criteria: TransportSearchCriteria): TransportSearchResult<T>;
    renderCard(item: T, leg: TransportLeg, ctx: TransportRenderContext): string;
    formatSummary(selection: TransportSelection<T>, lang: LangCode): string;
}

const _registry = new Map<TransportModeId, TransportStrategy<FlightOption>>();

export const TransportRegistry = {
    register<T = FlightOption>(strategy: TransportStrategy<T>): void {
        _registry.set(strategy.id, strategy as unknown as TransportStrategy<FlightOption>);
    },
    get<T = FlightOption>(id: TransportModeId): TransportStrategy<T> | undefined {
        return _registry.get(id) as unknown as TransportStrategy<T> | undefined;
    },
    list(): TransportStrategy<FlightOption>[] {
        return [..._registry.values()];
    },
    getDefault(): TransportStrategy<FlightOption> | undefined {
        return _registry.get('flight') ?? [..._registry.values()].find(s => s.available);
    }
};
