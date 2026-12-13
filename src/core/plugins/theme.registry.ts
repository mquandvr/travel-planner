import type { ThemeManifest } from '../types/models';

const _themes = new Map<string, ThemeManifest>();

export const ThemeRegistry = {
    register(manifest: ThemeManifest): void {
        _themes.set(manifest.id, manifest);
    },
    list(): ThemeManifest[] {
        return Array.from(_themes.values());
    },
    get(id: string): ThemeManifest | undefined {
        return _themes.get(id);
    }
};
