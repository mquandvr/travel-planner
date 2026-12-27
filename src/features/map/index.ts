import { importWithChunkRecovery } from '../../common';

export * from '../../common/formatters/map-links.helper';
export * from './domain/map-tile-bounds.helper';
export * from './domain/map-smart-tiles.helper';
export * from './ui/map-offline-ui.helper';
export * from './ui/trip-map.renderer';
export * from './ui/trip-map.element';

export type MapTileCacheModule = typeof import('./infrastructure/map-tile-cache.service');

let _tileCachePromise: Promise<MapTileCacheModule> | null = null;

export function loadMapTileCache(
    loader: () => Promise<MapTileCacheModule> = () => import('./infrastructure/map-tile-cache.service')
): Promise<MapTileCacheModule> {
    if (!_tileCachePromise) {
        _tileCachePromise = importWithChunkRecovery(
            'map-tile-cache.service',
            loader
        ).catch(err => {
            _tileCachePromise = null;
            throw err;
        });
    }
    return _tileCachePromise;
}
