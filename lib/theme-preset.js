/**
 * Normalisiert und wendet visuelle Stil-Presets unabhängig von Light/Dark an.
 * Alle Presets funktionieren orthogonal zum Hell/Dunkel-Modus (`theme`).
 */

export const THEME_PRESET_DEFAULT = 'precision';
export const THEME_PRESETS = ['precision', 'brass', 'classic'];

export function normalizeThemePreset(value, fallback = THEME_PRESET_DEFAULT) {
    const normalizedFallback = THEME_PRESETS.includes(fallback)
        ? fallback
        : THEME_PRESET_DEFAULT;
    const raw = String(value || '').trim().toLowerCase();
    return THEME_PRESETS.includes(raw) ? raw : normalizedFallback;
}

export function applyThemePresetToDocument(doc, preset) {
    const normalized = normalizeThemePreset(preset);
    if (doc?.documentElement) {
        doc.documentElement.dataset.themePreset = normalized;
    }
    if (doc?.body) {
        doc.body.dataset.themePreset = normalized;
    }
    return normalized;
}
