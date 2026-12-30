// Browserunterschiede für Chrome und Firefox aus einer Quelle.
// Firefox erkennt sich an runtime.getBrowserInfo. Chrome behält das Origin-Muster mit Port.

export function isFirefoxRuntime(runtimeRoot = globalThis) {
    return typeof runtimeRoot?.browser?.runtime?.getBrowserInfo === 'function';
}

export function hostPermissionPattern(url, options = {}) {
    const parsed = new URL(url);
    const firefox = Object.prototype.hasOwnProperty.call(options, 'firefox')
        ? Boolean(options.firefox)
        : isFirefoxRuntime();
    if (firefox) {
        return `${parsed.protocol}//${parsed.hostname}/*`;
    }
    return `${parsed.origin}/*`;
}

export function sideSurfaceName(firefox = isFirefoxRuntime()) {
    return firefox ? 'Firefox-Sidebar' : 'Side Panel';
}
