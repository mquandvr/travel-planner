import { currentLang, t } from '../../../../core';
import {
    ensureImportProgressElement, hydrateNotebookImport, validateAndSanitizeNotebookJson
} from '../../../notebook-bridge';
import { geocodeDestinationWithNominatim } from '../../infrastructure/osm-destination.service';
import { showToast } from '../../../notifications';
import type { ItineraryViewElement } from '../itinerary-view.element';

export async function runNotebookBackgroundImport(view: ItineraryViewElement): Promise<void> {
    if (!view._plan || view._isNotebookHydrating) return;
    const report = validateAndSanitizeNotebookJson(view._notebookJsonText, view._notebookScope);
    view._notebookValidation = report;
    if (!report.isValid || !report.bundle) {
        view.renderView('#tp-nb-json-input');
        return;
    }

    const startPlanId = view._plan.id;
    const bundle = report.bundle;
    const totalCount = report.counts.totalValid;
    const importMode = view._notebookImportMode;
    const progressDefault = view._notebookProgressDefault;
    const destinationLabel = view._plan.request.destination || '';
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;

    view._notebookHydrateCtrl = ctrl;
    view._isNotebookHydrating = true;
    view._notebookJsonText = '';
    view._notebookValidation = null;
    view._notebookProgress = null;
    view._isNotebookOpen = false;

    const dialogElement = view.querySelector<HTMLDialogElement>('#tp-notebook-bridge-dialog');
    if (dialogElement?.open) dialogElement.close();
    view.renderView();

    const progressElement = ensureImportProgressElement();
    progressElement.startSession({
        totalCount,
        destinationLabel,
        defaultMode: progressDefault,
        onCancel: () => {
            if (view._notebookHydrateCtrl === ctrl) {
                ctrl?.abort();
                view._notebookHydrateCtrl = null;
                view._isNotebookHydrating = false;
            }
        }
    });

    try {
        const fallbackCenter = view.resolveDestinationCoords();
        const result = await hydrateNotebookImport(
            view._plan,
            bundle,
            {
                mode: importMode,
                lang: currentLang(),
                signal: ctrl?.signal,
                onProgress: prog => {
                    view._notebookProgress = prog;
                    progressElement.updateProgress(prog);
                }
            },
            {
                fallbackCenter: { lat: fallbackCenter.lat, lng: fallbackCenter.lng },
                geocodeFn: async (query, signal) => {
                    const hit = await geocodeDestinationWithNominatim(query, { lang: currentLang(), signal });
                    return hit ? { lat: hit.lat, lng: hit.lng } : null;
                },
                resolveHotelImageFn: async (input, signal) => {
                    const { resolveHotelImageFromWikimedia } = await import('../../../hotel/infrastructure/hotel-wikimedia-image.helper');
                    const res = await resolveHotelImageFromWikimedia(input, { signal });
                    return res?.urls || [];
                }
            }
        );

        if (!view._plan || view._plan.id !== startPlanId || ctrl?.signal.aborted) {
            if (ctrl?.signal.aborted) showToast(t('nb.progCancelled'), 'info');
            return;
        }

        view._hotelCache.resetForDestination(view._hotelDestKey || fallbackCenter.key, result.plan.hotels || []);
        view._plan = result.plan;
        view.recomputeRoutes();
        view._plan = view.recalcFlightHotelBudget(view._plan);
        const importedDays = result.summary.addedItineraryDays || 0;
        view.persistPlan(view._plan);
        if (importedDays > 0) {
            if (view._viewMode === 'timeline') {
                view._activeTab = 'days';
                view._activeDay = 0;
            }
            view._isMobileMapMode = false;
            view.dispatchEvent(new CustomEvent('tp:open-timeline-view', { bubbles: true, detail: { activeDay: 0 } }));
        }

        const summary = result.summary;
        const transportTotal = summary.addedFlights + summary.addedReturnFlights + summary.addedTrains + summary.addedReturnTrains;
        const daysSuffix = importedDays > 0 ? `, ${importedDays} ${t('nb.unitItineraryDays')}` : '';
        const countLabel = importMode === 'fill_missing'
            ? `${summary.mergedCount} ${t('nb.unitSkipped').replace('bỏ qua', 'cập nhật').replace('skipped', 'updated')}`
            : `${transportTotal} ${t('nb.unitFlights')}, ${summary.addedHotels} ${t('nb.unitHotels')}, ${summary.addedFoods} ${t('nb.unitFoods')}, ${summary.addedActivities} ${t('nb.unitActivities')}${daysSuffix}`;
        const hasPartial = summary.storeFailures.length > 0;
        const toastMsg = hasPartial ? t('nb.toastImportPartial') : `${t('nb.toastImported')}: ${countLabel}`;
        progressElement.completeSession(toastMsg, hasPartial);
        showToast(toastMsg, hasPartial ? 'warn' : 'success');
        view.renderView();
        view.invalidateVisibleMaps();
    } catch {
        if (!ctrl?.signal.aborted) {
            progressElement.cancelSession(t('nb.valErrorTitle'));
            showToast(t('nb.valErrorTitle'), 'error');
        }
    } finally {
        if (view._notebookHydrateCtrl === ctrl) {
            view._notebookHydrateCtrl = null;
            view._isNotebookHydrating = false;
        }
    }
}
