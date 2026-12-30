const FLOATING_WINDOW_ID_KEY = 'floatingWindowId';
const FLOATING_WINDOW_GEOMETRY_KEY = 'floatingWindowGeometry';
const FLOATING_VIEW = 'floating';
const POPUP_VIEW = 'popup';
const DEFAULT_FLOATING_WIDTH = 1200;
const DEFAULT_FLOATING_HEIGHT = 860;

export function resolveToolbarClickAction({ clickMode, canOpenSidePanel, windowId }) {
    if (clickMode === 'floating') {
        return { kind: 'floating' };
    }
    if (canOpenSidePanel && Number.isInteger(windowId)) {
        return { kind: 'sidepanel', windowId };
    }
    return { kind: 'floating-fallback' };
}

function getPopupViewUrl(view) {
    return chrome.runtime.getURL(`popup/popup.html?view=${encodeURIComponent(view)}`);
}

function isFloatingViewUrl(url) {
    return typeof url === 'string' && url.startsWith(getPopupViewUrl(FLOATING_VIEW));
}

function isValidFloatingWindow(windowInfo) {
    if (!windowInfo || !Array.isArray(windowInfo.tabs)) return false;
    return windowInfo.tabs.some(tab => isFloatingViewUrl(tab.url));
}

async function getStoredFloatingWindowId() {
    const result = await chrome.storage.local.get([FLOATING_WINDOW_ID_KEY]);
    return Number.isInteger(result[FLOATING_WINDOW_ID_KEY]) ? result[FLOATING_WINDOW_ID_KEY] : null;
}

async function setStoredFloatingWindowId(windowId) {
    await chrome.storage.local.set({ [FLOATING_WINDOW_ID_KEY]: windowId });
}

async function clearStoredFloatingWindowId() {
    await chrome.storage.local.remove(FLOATING_WINDOW_ID_KEY);
}

async function getWindowById(windowId) {
    try {
        return await chrome.windows.get(windowId, { populate: true });
    } catch (_error) {
        return null;
    }
}

async function findFloatingWindowFromTabs() {
    const floatingTabs = await chrome.tabs.query({ url: `${getPopupViewUrl(FLOATING_VIEW)}*` });
    if (!floatingTabs.length) return null;
    const tab = floatingTabs[0];
    if (!Number.isInteger(tab.windowId)) return null;
    const windowInfo = await getWindowById(tab.windowId);
    if (!isValidFloatingWindow(windowInfo)) return null;
    return windowInfo;
}

function rectVisibleOnDisplays(geometry, displays) {
    if (!geometry || !Number.isFinite(geometry.left) || !Number.isFinite(geometry.top)) return false;
    const width = Number(geometry.width) || DEFAULT_FLOATING_WIDTH;
    const height = Number(geometry.height) || DEFAULT_FLOATING_HEIGHT;
    return displays.some((display) => {
        const bounds = display?.bounds || display;
        if (!bounds) return false;
        return geometry.left < bounds.left + bounds.width
            && geometry.left + width > bounds.left
            && geometry.top < bounds.top + bounds.height
            && geometry.top + height > bounds.top;
    });
}

async function readDisplays() {
    if (chrome.system?.display?.getInfo) {
        try {
            const displays = await chrome.system.display.getInfo();
            if (Array.isArray(displays) && displays.length) return displays;
        } catch (_error) {
            // Ohne Display-API bleibt das zuletzt fokussierte Fenster der Bildschirmersatz.
        }
    }
    if (chrome.windows?.getLastFocused) {
        try {
            const focused = await chrome.windows.getLastFocused();
            if (focused && Number.isFinite(focused.left)) {
                return [{
                    isPrimary: true,
                    bounds: {
                        left: focused.left || 0,
                        top: focused.top || 0,
                        width: focused.width || 1920,
                        height: focused.height || 1080
                    }
                }];
            }
        } catch (_error) {
            return [];
        }
    }
    return [];
}

async function resolveFloatingCreateOptions(options = {}) {
    const stored = await chrome.storage.local.get([FLOATING_WINDOW_GEOMETRY_KEY]);
    const geometry = stored[FLOATING_WINDOW_GEOMETRY_KEY] || {};
    const width = Number(options.width || geometry.width) || DEFAULT_FLOATING_WIDTH;
    const height = Number(options.height || geometry.height) || DEFAULT_FLOATING_HEIGHT;
    const createOptions = {
        url: getPopupViewUrl(FLOATING_VIEW),
        type: 'popup',
        focused: true,
        width,
        height
    };
    const displays = await readDisplays();
    if (rectVisibleOnDisplays({ ...geometry, width, height }, displays)) {
        createOptions.left = Math.round(geometry.left);
        createOptions.top = Math.round(geometry.top);
        return createOptions;
    }
    const screen = displays.find((display) => display.isPrimary) || displays[0];
    if (screen?.bounds) {
        createOptions.left = Math.round(screen.bounds.left + 40);
        createOptions.top = Math.round(screen.bounds.top + 40);
    }
    return createOptions;
}

export async function rememberFloatingWindowGeometry(windowInfo) {
    if (!windowInfo || !Number.isFinite(windowInfo.width) || !Number.isFinite(windowInfo.height)) return;
    await chrome.storage.local.set({
        [FLOATING_WINDOW_GEOMETRY_KEY]: {
            width: windowInfo.width,
            height: windowInfo.height,
            left: windowInfo.left,
            top: windowInfo.top
        }
    });
}

let geometryWatchStarted = false;
let geometryPollId = null;

async function persistFloatingWindowIfOpen(windowInfo = null) {
    const storedId = await getStoredFloatingWindowId();
    if (storedId === null) return;
    const current = windowInfo && windowInfo.id === storedId
        ? windowInfo
        : await getWindowById(storedId);
    if (!current || current.id !== storedId) return;
    if (!Number.isFinite(current.width) || !Number.isFinite(current.height)) return;
    await rememberFloatingWindowGeometry(current);
}

export function startFloatingWindowGeometryWatch() {
    if (geometryWatchStarted || !chrome.windows) return;
    geometryWatchStarted = true;

    if (chrome.windows.onBoundsChanged?.addListener) {
        chrome.windows.onBoundsChanged.addListener((windowInfo) => {
            persistFloatingWindowIfOpen(windowInfo).catch(() => {});
        });
        return;
    }

    // Firefox kennt onBoundsChanged nicht. Lage deshalb bei Fokuswechsel und während das Fenster offen ist merken.
    chrome.windows.onFocusChanged?.addListener(() => {
        persistFloatingWindowIfOpen().catch(() => {});
    });
    geometryPollId = setInterval(() => {
        persistFloatingWindowIfOpen().catch(() => {});
    }, 1000);
}

export function stopFloatingWindowGeometryWatch() {
    if (geometryPollId !== null) {
        clearInterval(geometryPollId);
        geometryPollId = null;
    }
    geometryWatchStarted = false;
}

export async function openOrFocusFloatingWindow(options = {}) {
    const storedWindowId = await getStoredFloatingWindowId();
    if (storedWindowId !== null) {
        const storedWindow = await getWindowById(storedWindowId);
        if (isValidFloatingWindow(storedWindow)) {
            await chrome.windows.update(storedWindowId, { focused: true });
            return { reused: true, windowId: storedWindowId };
        }
        await clearStoredFloatingWindowId();
    }

    const discoveredWindow = await findFloatingWindowFromTabs();
    if (discoveredWindow) {
        await setStoredFloatingWindowId(discoveredWindow.id);
        await chrome.windows.update(discoveredWindow.id, { focused: true });
        return { reused: true, windowId: discoveredWindow.id };
    }

    const createdWindow = await chrome.windows.create(await resolveFloatingCreateOptions(options));
    if (Number.isInteger(createdWindow?.id)) {
        await setStoredFloatingWindowId(createdWindow.id);
        await rememberFloatingWindowGeometry(createdWindow);
    }

    return { reused: false, windowId: createdWindow?.id ?? null };
}

export function attachFloatingWindowLifecycle() {
    if (typeof chrome === 'undefined' || !chrome.windows?.onRemoved?.addListener) return;
    chrome.windows.onRemoved.addListener(async (windowId) => {
        const storedWindowId = await getStoredFloatingWindowId();
        if (storedWindowId === windowId) {
            await clearStoredFloatingWindowId();
        }
    });
}

export async function openClassicPopupPageAsTab(windowId = null) {
    const createOptions = {
        url: getPopupViewUrl(POPUP_VIEW),
        active: true
    };
    if (Number.isInteger(windowId)) {
        createOptions.windowId = windowId;
    }

    const tab = await chrome.tabs.create(createOptions);
    return tab;
}
