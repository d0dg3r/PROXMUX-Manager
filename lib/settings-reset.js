import { saveClustersState } from './cluster-store.js';
import { UI_SCALE_DEFAULT } from './ui-scale.js';
import { AUTO_REFRESH_DEFAULT } from './auto-refresh.js';
import { THEME_PRESET_DEFAULT } from './theme-preset.js';

export const FACTORY_DEFAULT_DISPLAY_SETTINGS = {
    uptime: true,
    ip: true,
    os: true,
    vmid: true,
    tags: true
};

export const FACTORY_DEFAULT_GLOBAL_SETTINGS = {
    theme: 'auto',
    themePreset: THEME_PRESET_DEFAULT,
    uiScale: UI_SCALE_DEFAULT,
    consoleTabMode: 'duplicate',
    communityScriptsCacheTtlHours: 12,
    defaultScriptNode: '',
    sshDefaultUser: '',
    sshDefaultKeyPath: '',
    sshSelectedDefaultKeyId: '',
    sshKeyCatalog: [],
    sshUserOverrides: {},
    sshHostOverrides: {},
    sshHostDefaults: {
        ServerAliveInterval: '30',
        ServerAliveCountMax: '3'
    },
    sshExportFormat: 'openssh',
    defaultActionClickMode: 'sidepanel',
    scriptsPanelCollapsed: true,
    displaySettings: FACTORY_DEFAULT_DISPLAY_SETTINGS,
    expandDetailsByDefault: false,
    favoriteResourceIds: [],
    autoRefreshIntervalSeconds: AUTO_REFRESH_DEFAULT,
    skipPowerConfirmations: false,
    groupByNode: false,
    showClusterDashboard: false
};

export async function resetToFactoryDefaults() {
    // Factory-Reset lässt kein Skeleton stehen: ohne URL und Token beginnt das Onboarding.
    const persistedClusters = await saveClustersState({}, null);
    const activeClusterId = persistedClusters.activeClusterId;
    const activeClusterTabId = activeClusterId;

    const storagePayload = {
        activeClusterId,
        activeClusterTabId,
        proxmoxUrl: '',
        apiUser: '',
        apiTokenId: '',
        apiSecret: '',
        apiToken: '',
        failoverUrls: [],
        theme: FACTORY_DEFAULT_GLOBAL_SETTINGS.theme,
        themePreset: FACTORY_DEFAULT_GLOBAL_SETTINGS.themePreset,
        uiScale: FACTORY_DEFAULT_GLOBAL_SETTINGS.uiScale,
        displaySettings: { ...FACTORY_DEFAULT_DISPLAY_SETTINGS },
        consoleTabMode: FACTORY_DEFAULT_GLOBAL_SETTINGS.consoleTabMode,
        communityScriptsCacheTtlHours: FACTORY_DEFAULT_GLOBAL_SETTINGS.communityScriptsCacheTtlHours,
        defaultScriptNode: FACTORY_DEFAULT_GLOBAL_SETTINGS.defaultScriptNode,
        sshDefaultUser: FACTORY_DEFAULT_GLOBAL_SETTINGS.sshDefaultUser,
        sshDefaultKeyPath: FACTORY_DEFAULT_GLOBAL_SETTINGS.sshDefaultKeyPath,
        sshSelectedDefaultKeyId: FACTORY_DEFAULT_GLOBAL_SETTINGS.sshSelectedDefaultKeyId,
        sshKeyCatalog: [...FACTORY_DEFAULT_GLOBAL_SETTINGS.sshKeyCatalog],
        sshUserOverrides: { ...FACTORY_DEFAULT_GLOBAL_SETTINGS.sshUserOverrides },
        sshHostOverrides: { ...FACTORY_DEFAULT_GLOBAL_SETTINGS.sshHostOverrides },
        sshHostDefaults: { ...FACTORY_DEFAULT_GLOBAL_SETTINGS.sshHostDefaults },
        sshExportFormat: FACTORY_DEFAULT_GLOBAL_SETTINGS.sshExportFormat,
        defaultActionClickMode: FACTORY_DEFAULT_GLOBAL_SETTINGS.defaultActionClickMode,
        scriptsPanelCollapsed: FACTORY_DEFAULT_GLOBAL_SETTINGS.scriptsPanelCollapsed,
        expandDetailsByDefault: FACTORY_DEFAULT_GLOBAL_SETTINGS.expandDetailsByDefault,
        favoriteResourceIds: [...FACTORY_DEFAULT_GLOBAL_SETTINGS.favoriteResourceIds],
        autoRefreshIntervalSeconds: FACTORY_DEFAULT_GLOBAL_SETTINGS.autoRefreshIntervalSeconds,
        skipPowerConfirmations: FACTORY_DEFAULT_GLOBAL_SETTINGS.skipPowerConfirmations,
        groupByNode: FACTORY_DEFAULT_GLOBAL_SETTINGS.groupByNode,
        showClusterDashboard: FACTORY_DEFAULT_GLOBAL_SETTINGS.showClusterDashboard
    };

    await chrome.storage.local.set(storagePayload);
    await chrome.storage.local.remove([
        'lastBrowserWindowId',
        'floatingWindowId',
        'floatingWindowGeometry',
        'settingsViewOpen',
        'selectedScriptSlug',
        'settingsMigrationVersion',
        'communityScriptsCatalogCacheV1',
        'communityScriptsDetailsCacheV1',
        'communityScriptsGuideCacheV1'
    ]);

    return {
        clusters: persistedClusters.clusters,
        activeClusterId,
        activeClusterTabId,
        cluster: null,
        storagePayload
    };
}
