import { copyToClipboard, importWithChunkRecovery } from '../../../../common';
import { currentLang, t } from '../../../../core';
import { buildGoogleSheetsTsv, buildGoogleSheetXlsx, exportPlanToMarkdown } from '../../domain/itinerary-export';
import { syncHotelSelectionFromPlaces } from '../../domain/hotel-place-sync.helper';
import { serializeSingleTripExport } from '../../../trip-history';
import { showToast } from '../../../notifications';
import type { ItineraryViewElement, TripToolAction } from '../itinerary-view.element';

export function applyPlaceDaysUpdate(
    view: ItineraryViewElement,
    placeId: string,
    nextDays: number[],
    focusSelector: string
): void {
    if (!view._plan) return;
    const places = view.getPlaces();
    const target = places.find(p => p.id === placeId);
    if (!target) return;
    const isNextSelected = nextDays.length > 0;
    const nextPlaces = places.map(p => (p.id === placeId
        ? { ...p, selected: isNextSelected, day: nextDays[0] || p.day || 1, days: nextDays }
        : p));
    const stayNights = Math.max(1, (view._plan.request.days || 2) - 1);
    const stayRooms = Math.max(1, view._plan.request.hotelRooms || 1);
    const nextHotels = syncHotelSelectionFromPlaces(view._plan.hotels, target, isNextSelected, stayNights, stayRooms);
    if (nextHotels !== view._plan.hotels) view._hotelCache.syncFromPlanHotels(nextHotels);
    if (!isNextSelected && view._focusedPlaceId === target.id) view._focusedPlaceId = null;
    view.syncPlacesAndItinerary(nextPlaces, undefined, nextHotels);
    view.renderView(focusSelector);
    if (isNextSelected) void view.enrichPlaceAddress(placeId);
}

function triggerBlobDownload(blob: Blob, filename: string, revokeDelayMs = 1000): void {
    const url = URL.createObjectURL(blob);
    const downloadAnchorElement = document.createElement('a');
    downloadAnchorElement.href = url;
    downloadAnchorElement.download = filename;
    downloadAnchorElement.click();
    setTimeout(() => URL.revokeObjectURL(url), revokeDelayMs);
}

async function enrichSelectedHotelsBeforeVisaExport(view: ItineraryViewElement): Promise<boolean> {
    if (!view._plan) return false;
    const picked = view._plan.hotels.filter(h => h.selected);
    for (const h of picked.slice(0, 2)) await view.enrichHotelAddress(h.id);
    return Boolean(view._plan);
}

export async function executeTripToolAction(
    view: ItineraryViewElement,
    action: TripToolAction
): Promise<void> {
    if (!view._plan) return;
    if (action === 'trip-edit') {
        view._isEditingTripBar = !view._isEditingTripBar;
        view.renderView();
        view.invalidateVisibleMaps();
        if (view._isEditingTripBar) {
            requestAnimationFrame(() => {
                view.querySelector<HTMLElement>('.tp-hero-card')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            });
        }
        return;
    }
    if (action === 'trip-save') {
        view.saveCurrentPlan();
        return;
    }
    if (action === 'trip-copy-md') {
        await copyToClipboard(exportPlanToMarkdown(view._plan), {
            successMsg: t('toast.copiedMd'),
            errorMsg: t('toast.copyFailed')
        });
        return;
    }
    if (action === 'trip-visa-pdf' || action === 'trip-visa-docx') {
        try {
            if (!(await enrichSelectedHotelsBeforeVisaExport(view)) || !view._plan) return;
            const visaMod = await importWithChunkRecovery('visa-export.lazy', () => import('../visa-export.lazy'));
            if (action === 'trip-visa-pdf') visaMod.openVisaPdfPreview(view._plan);
            else visaMod.downloadVisaDocx(view._plan);
        } catch {
            showToast(t('visa.toastExportFailed'), 'error');
        }
        return;
    }
    if (action === 'trip-offline-pkg') {
        showToast(t('io.offlinePackSaving'), 'info');
        try {
            const { downloadTripOfflinePackage } = await importWithChunkRecovery(
                'offline-package.service',
                () => import('../../../../services/offline-package.service')
            );
            const summary = await downloadTripOfflinePackage(view._plan);
            showToast(
                `${t('io.offlinePackSaved')} (${summary.imageCount} img, ${summary.tileCount} tiles, ${summary.routeStopCount} stops)`,
                'success'
            );
        } catch {
            showToast(t('io.offlinePackFailed'), 'error');
        }
        return;
    }
    if (action === 'trip-gsheet') {
        const bytes = buildGoogleSheetXlsx(view._plan, currentLang());
        const blob = new Blob([bytes.buffer as ArrayBuffer], {
            type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        });
        triggerBlobDownload(blob, `du-hi-${view._plan.request.departDate || 'sheet'}.xlsx`);
        const tsv = buildGoogleSheetsTsv(view._plan, currentLang());
        void copyToClipboard(tsv);
        window.open('https://sheets.new', '_blank', 'noopener,noreferrer');
        showToast(t('toast.openedGSheets'), 'success');
        return;
    }
    if (action === 'trip-export-json') {
        const json = serializeSingleTripExport(view._plan);
        const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
        triggerBlobDownload(blob, `trip-${view._plan.request.departDate || 'plan'}.json`);
        showToast(t('toast.exportedJson'), 'success');
        return;
    }
    if (action === 'trip-print') window.print();
}
