import { ProxmoxAPI, categorizeConnectionError, buildFailoverUrlList, formatPveVersion } from '../lib/proxmox-api.js';
import { getCommunityScriptsCatalog, getCommunityScriptDetails, getCommunityScriptGuide, loadScriptStorePage } from '../lib/community-scripts.js';
import { buildInstallCommandForScript, buildInstallCommandForScripts } from '../lib/install-command.js';
import {
    createEncryptedSettingsBackup,
    downloadEncryptedBackupFile,
    importEncryptedSettingsFromText,
    filterFavoriteIdsByExistingResources
} from '../lib/settings-backup.js';
import { openOrFocusFloatingWindow, rememberFloatingWindowGeometry } from '../lib/window-launcher.js';
import {
    ALL_CLUSTERS_TAB_ID,
    buildClusterPayload,
    createClusterSkeleton,
    getClusterList,
    getClustersState,
    removeClusterAndResolve,
    resolveActiveClusterId,
    saveClustersState
} from '../lib/cluster-store.js';
import { FACTORY_DEFAULT_DISPLAY_SETTINGS, resetToFactoryDefaults } from '../lib/settings-reset.js';
import { migrateSettingsForward } from '../lib/settings-migration.js';
import { hostPermissionPattern, isFirefoxRuntime } from '../lib/browser-runtime.js';
import { resolveManualBackupPlan } from '../lib/backup-jobs.js';
import {
    buildMergedSshKeyCatalog,
    buildSshExportFilename,
    buildSshExportText,
    collectSshExportTargets,
    findSshKeyById,
    findSshKeyIdByPath,
    getSshExportMimeType,
    normalizeSshExportFormat,
    normalizeSshKeyCatalog,
    normalizeSshHostDefaults,
    normalizeSshHostOverrides,
    normalizeSshKeyPath,
    normalizeSshUser,
    parseSshHostDefaultsText,
    stringifySshHostDefaults
} from '../lib/ssh-config-export.js';
import {
    getUiScalePresetId,
    normalizeUiScale,
    resolveUiScalePresetValue,
    toUiScaleFactor,
    UI_SCALE_DEFAULT
} from '../lib/ui-scale.js';
import {
    AUTO_REFRESH_DEFAULT,
    AUTO_REFRESH_ALLOWED,
    isAutoRefreshEnabled,
    normalizeAutoRefreshSeconds
} from '../lib/auto-refresh.js';
import {
    applyThemePresetToDocument,
    normalizeThemePreset,
    THEME_PRESET_DEFAULT
} from '../lib/theme-preset.js';

const LAST_BROWSER_WINDOW_ID_KEY = 'lastBrowserWindowId';
const FAVORITES_TAB_ID = '__favorites__';
const CLUSTER_COLOR_TOKENS = ['c0', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7'];

function hashClusterId(value) {
    const input = String(value || '');
    let hash = 0;
    for (let index = 0; index < input.length; index += 1) {
        hash = ((hash << 5) - hash) + input.charCodeAt(index);
        hash |= 0;
    }
    return Math.abs(hash);
}

function getClusterColorToken(clusterId) {
    if (!clusterId) return CLUSTER_COLOR_TOKENS[0];
    const idx = hashClusterId(clusterId) % CLUSTER_COLOR_TOKENS.length;
    return CLUSTER_COLOR_TOKENS[idx];
}

// Safely escape text for insertion into innerHTML to prevent XSS.
function escapeHtml(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

document.addEventListener('DOMContentLoaded', async () => {
    const resourceList = document.getElementById('resource-list');
    const loadingOverlay = document.getElementById('loading');
    const noAuthOverlay = document.getElementById('no-auth');
    const sidepanelBtn = document.getElementById('sidepanel-btn');
    const floatingBtn = document.getElementById('floating-btn');
    const closeWindowBtn = document.getElementById('close-window-btn');
    const refreshBtn = document.getElementById('refresh-btn');
    const themeToggleBtn = document.getElementById('theme-toggle-btn');
    const themeIcon = document.getElementById('theme-icon');
    const openSettingsOverlayBtn = document.getElementById('open-settings-overlay');
    const openTokenHelpOverlayBtn = document.getElementById('open-token-help-overlay');
    const openImportOverlayBtn = document.getElementById('open-import-overlay');
    const mainViewContent = document.getElementById('main-view-content');
    const inlineSettingsView = document.getElementById('inline-settings-view');
    const searchContainer = document.querySelector('.search-container');
    const clusterTabs = document.getElementById('cluster-tabs');
    const clusterFetchBanner = document.getElementById('cluster-fetch-banner');
    const sessionBanner = document.getElementById('session-banner');
    const sessionBannerHostEl = document.getElementById('session-banner-host');
    const sessionBannerLoginBtn = document.getElementById('session-banner-login');
    const sessionBannerDismissBtn = document.getElementById('session-banner-dismiss');
    const sessionBannerTextEl = sessionBanner?.querySelector('.session-banner-text') || null;
    const inlineProxmoxUrlInput = document.getElementById('inline-proxmox-url');
    const inlineClusterSelect = document.getElementById('inline-cluster-select');
    const inlineClusterNameInput = document.getElementById('inline-cluster-name');
    const inlineAddClusterBtn = document.getElementById('inline-add-cluster-btn');
    const inlineRemoveClusterBtn = document.getElementById('inline-remove-cluster-btn');
    const inlineApiUserInput = document.getElementById('inline-api-user');
    const inlineApiTokenIdInput = document.getElementById('inline-api-tokenid');
    const inlineApiSecretInput = document.getElementById('inline-api-secret');
    const inlineThemeSelect = document.getElementById('inline-theme-select');
    const inlineThemePresetButtons = Array.from(document.querySelectorAll('#inline-theme-preset-picker [data-theme-preset-option]'));
    const inlineUiScalePresetSelect = document.getElementById('inline-ui-scale-preset');
    const inlineUiScaleSlider = document.getElementById('inline-ui-scale-slider');
    const inlineUiScaleValue = document.getElementById('inline-ui-scale-value');
    const inlineTabModeSelect = document.getElementById('inline-tab-mode-select');
    const inlineDefaultActionClickModeSelect = document.getElementById('inline-default-action-click-mode');
    const inlineScriptsCacheTtlInput = document.getElementById('inline-scripts-cache-ttl');
    const inlineDefaultScriptNodeInput = document.getElementById('inline-default-script-node');
    const inlineSshDefaultUserInput = document.getElementById('inline-ssh-default-user');
    const inlineSshDefaultKeySelect = document.getElementById('inline-ssh-default-key-select');
    const inlineSshHostOverridesList = document.getElementById('inline-ssh-host-overrides-list');
    const inlineAddSshHostOverrideBtn = document.getElementById('inline-add-ssh-host-override-btn');
    const inlineSshKeyCatalogList = document.getElementById('inline-ssh-key-catalog-list');
    const inlineAddSshKeyCatalogBtn = document.getElementById('inline-add-ssh-key-catalog-btn');
    const inlineSshHostDefaultsInput = document.getElementById('inline-ssh-host-defaults');
    const inlineSshExportFormatSelect = document.getElementById('inline-ssh-export-format');
    const inlineExportSshConfigBtn = document.getElementById('inline-export-ssh-config-btn');
    const inlineCopySshConfigBtn = document.getElementById('inline-copy-ssh-config-btn');
    const inlineToggleSecretBtn = document.getElementById('inline-toggle-secret');
    const inlineEyeIcon = document.getElementById('inline-eye-icon');
    const inlineSaveSettingsBtn = document.getElementById('inline-save-settings-btn');
    const inlineTestConnectionBtn = document.getElementById('inline-test-connection-btn');
    const inlineResetSettingsBtn = document.getElementById('inline-reset-settings-btn');
    const inlineExportPasswordInput = document.getElementById('inline-export-password');
    const inlineExportPasswordConfirmInput = document.getElementById('inline-export-password-confirm');
    const inlineExportSettingsBtn = document.getElementById('inline-export-settings-btn');
    const inlineImportFileInput = document.getElementById('inline-import-file');
    const inlineImportPasswordInput = document.getElementById('inline-import-password');
    const inlineImportSettingsBtn = document.getElementById('inline-import-settings-btn');
    const inlineBackupExportBlock = document.getElementById('inline-backup-export-block');
    const inlineSettingsSubtabButtons = document.querySelectorAll('[data-inline-settings-subtab]');
    const inlineSettingsSubtabPanels = document.querySelectorAll('[data-inline-settings-panel]');
    const inlineSettingsActions = document.querySelector('.inline-settings-actions');
    const inlineSettingsStatus = document.getElementById('inline-settings-status');
    const inlineAboutEasterEggBtn = document.getElementById('inline-about-easter-egg-btn');
    const inlineAboutLegacyWrap = document.getElementById('inline-about-legacy-wrap');
    const inlineNoConfigQuickstart = document.getElementById('inline-no-config-quickstart');
    const inlineHelpOpenClusterSettingsBtn = document.getElementById('inline-help-open-cluster-settings');
    const inlineHelpOpenBackupSettingsBtn = document.getElementById('inline-help-open-backup-settings');
    const template = document.getElementById('resource-item-template');
    const currentView = new URLSearchParams(window.location.search).get('view') || 'none';
    // Side Panel ist die schmale Standardfläche. Nur das Floating Window zeigt ID, Node und IP in der Zeile.
    document.body.classList.toggle('view-floating', currentView === 'floating');
    if (currentView === 'floating') {
        const persistFloatingGeometry = async () => {
            try {
                const currentWindow = await chrome.windows.getCurrent();
                await rememberFloatingWindowGeometry(currentWindow);
            } catch (_error) {
                // Ohne Fensterlage bleibt der zuletzt gemerkte Stand.
            }
        };
        window.addEventListener('resize', () => { persistFloatingGeometry(); });
        window.addEventListener('pagehide', () => { persistFloatingGeometry(); });
        persistFloatingGeometry();
    }
    let startupWindowType = 'unknown';
    let startupWindowId = null;
    try {
        const startupWindow = await chrome.windows.getCurrent();
        startupWindowType = startupWindow?.type || 'unknown';
        startupWindowId = startupWindow?.id ?? null;
    } catch (_error) {
        // Keep defaults for debug logging.
    }
    if (startupWindowType === 'popup' && closeWindowBtn) {
        closeWindowBtn.classList.remove('hidden');
    }
    closeWindowBtn?.addEventListener('click', () => {
        window.close();
    });

    // i18n Initialization
    function initI18n() {
        document.querySelectorAll('[data-i18n]').forEach(el => {
            const key = el.getAttribute('data-i18n');
            const translation = chrome.i18n.getMessage(key);
            if (translation) el.textContent = translation;
        });
        document.querySelectorAll('[data-i18n-title]').forEach(el => {
            const key = el.getAttribute('data-i18n-title');
            const translation = chrome.i18n.getMessage(key);
            if (translation) el.title = translation;
        });
        document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
            const key = el.getAttribute('data-i18n-placeholder');
            const translation = chrome.i18n.getMessage(key);
            if (translation) el.placeholder = translation;
        });
        document.querySelectorAll('[data-i18n-aria-label]').forEach(el => {
            const key = el.getAttribute('data-i18n-aria-label');
            const translation = chrome.i18n.getMessage(key);
            if (translation) el.setAttribute('aria-label', translation);
        });
    }

    function applyFirefoxSurfaceNames() {
        if (!isFirefoxRuntime()) return;
        const option = inlineDefaultActionClickModeSelect?.querySelector('option[value="sidepanel"]');
        if (option) {
            option.textContent = chrome.i18n.getMessage('clickModeFirefoxSidebar') || 'Open Firefox-Sidebar';
        }
        const help = document.querySelector('[data-i18n="defaultActionClickModeHelp"]');
        if (help) {
            help.textContent = chrome.i18n.getMessage('defaultActionClickModeHelpFirefox')
                || 'Choose whether clicking the extension icon opens Firefox-Sidebar or floating window.';
        }
        if (sidepanelBtn) {
            sidepanelBtn.title = chrome.i18n.getMessage('openFirefoxSidebar') || 'Open Firefox-Sidebar';
        }
    }

    initI18n();
    applyFirefoxSurfaceNames();

    // Theme Management
    function applyTheme(theme) {
        document.body.classList.remove('light-theme', 'dark-theme');
        if (theme === 'light') {
            document.body.classList.add('light-theme');
            updateThemeIcon('light');
        } else if (theme === 'dark') {
            document.body.classList.add('dark-theme');
            updateThemeIcon('dark');
        } else {
            // Auto: check system preference
            const isDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
            updateThemeIcon(isDark ? 'dark' : 'light');
        }
    }

    function applyThemePreset(preset) {
        const normalized = applyThemePresetToDocument(document, preset);
        inlineThemePresetButtons.forEach((button) => {
            const isSelected = button.dataset.themePresetOption === normalized;
            button.classList.toggle('active', isSelected);
            button.setAttribute('aria-pressed', String(isSelected));
        });
        return normalized;
    }

    function applyUiScale(scaleValue) {
        const normalized = normalizeUiScale(scaleValue, UI_SCALE_DEFAULT);
        document.documentElement.style.setProperty('--ui-scale', toUiScaleFactor(normalized));
        if (inlineUiScaleValue) {
            inlineUiScaleValue.textContent = `${normalized}%`;
        }
        return normalized;
    }

    function syncInlineUiScaleControls(scaleValue) {
        const normalized = applyUiScale(scaleValue);
        if (inlineUiScaleSlider) {
            inlineUiScaleSlider.value = String(normalized);
        }
        if (inlineUiScalePresetSelect) {
            inlineUiScalePresetSelect.value = getUiScalePresetId(normalized);
        }
        return normalized;
    }

    function updateThemeIcon(theme) {
        if (!themeIcon) return;
        // Icon represents the TARGET theme (Action)
        if (theme === 'dark') {
            // In dark theme, show Sun to switch to light
            themeIcon.innerHTML = '<path fill="currentColor" d="M12,7c-2.76,0-5,2.24-5,5s2.24,5,5,5s5-2.24,5-5S14.76,7,12,7L12,7z M2,13l2,0c0.55,0,1-0.45,1-1s-0.45-1-1-1l-2,0 c-0.55,0-1,0.45-1,1S1.45,13,2,13z M20,13l2,0c0.55,0,1-0.45,1-1s-0.45-1-1-1l-2,0c-0.55,0-1,0.45-1,1S19.45,13,20,13z M11,2l0,2 c0,0.55,0.45,1,1,1s1-0.45,1-1l0-2c0-0.55-0.45-1-1-1S11,1.45,11,2z M11,20l0,2c0,0.55,0.45,1,1,1s1-0.45,1-1l0-2 c0-0.55-0.45-1-1-1S11,19.45,11,20z M5.99,4.58c-0.39-0.39-1.03-0.39-1.41,0c-0.39,0.39-0.39,1.03,0,1.41l1.06,1.06 c0.39,0.39,1.03,0.39,1.41,0s0.39-1.03,0-1.41L5.99,4.58z M18.36,16.95c-0.39-0.39-1.03-0.39-1.41,0c-0.39,0.39-0.39,1.03,0,1.41 l1.06,1.06c0.39,0.39,1.03,0.39,1.41,0c0.39-0.39,0.39-1.03,0-1.41L18.36,16.95z M5.99,19.42c0.39,0.39,1.03,0.39,1.41,0 c0.39-0.39,0.39-1.03,0-1.41l-1.06-1.06c-0.39-0.39-1.03-0.39-1.41,0s-0.39,1.03,0,1.41L5.99,19.42z M18.36,7.05 c0.39,0.39,1.03,0.39,1.41,0c0.39-0.39,0.39-1.03,0-1.41l-1.06-1.06c-0.39-0.39-1.03-0.39-1.41,0s-0.39,1.03,0,1.41L18.36,7.05z"/>';
        } else {
            // In light theme, show Moon to switch to dark
            themeIcon.innerHTML = '<path fill="currentColor" d="M9,2c-1.05,0-2.05,0.16-3,0.46c4.06,1.27,7,5.06,7,9.54s-2.94,8.27-7,9.54C6.95,21.84,7.95,22,9,22c5.52,0,10-4.48,10-10S14.52,2,9,2z"/>';
        }
    }

    let allResources = [];
    let settings = {};
    let api = null;
    let clusters = {};
    let activeClusterId = null;
    let activeClusterTabId = ALL_CLUSTERS_TAB_ID;
    const apiClients = new Map();
    const resourcesByClusterId = new Map();
    const clusterLoadErrors = new Map();
    let pendingSessionLoginUrl = '';
    const dismissedSessionBannerUrls = new Set();
    let lastSessionBannerLoginUrl = '';
    let sessionBannerCheckToken = 0;
    const pendingStatusOverrides = new Map();
    const detailsFetchedKeys = new Set();
    const detailsCache = new Map();
    const DETAIL_FETCH_CONCURRENCY = 4;
    let detailFetchInFlight = 0;
    const detailFetchQueue = [];

    function runNextDetailFetch() {
        if (detailFetchInFlight >= DETAIL_FETCH_CONCURRENCY) return;
        const next = detailFetchQueue.shift();
        if (!next) return;
        detailFetchInFlight += 1;
        next().finally(() => {
            detailFetchInFlight -= 1;
            runNextDetailFetch();
        });
    }

    function scheduleDetailFetch(taskFactory) {
        return new Promise((resolve, reject) => {
            const wrappedTask = async () => {
                try {
                    const value = await taskFactory();
                    resolve(value);
                } catch (error) {
                    reject(error);
                }
            };
            detailFetchQueue.push(wrappedTask);
            runNextDetailFetch();
        });
    }
    const tagFiltersContainer = document.getElementById('tag-filters');
    const tagFiltersSection = tagFiltersContainer?.closest('.filter-section-tags');
    const DEFAULT_TYPE_FILTERS = ['node', 'qemu', 'lxc'];
    const DEFAULT_STATUS_FILTERS = ['running', 'stopped'];
    let activeFilters = {
        types: [...DEFAULT_TYPE_FILTERS],
        statuses: [...DEFAULT_STATUS_FILTERS],
        tag: null
    };
    const searchInput = document.getElementById('search-input');
    const searchClearBtn = document.getElementById('search-clear-btn');
    const filterPills = document.querySelectorAll('.filter-pill');
    const filterToggleBtn = document.getElementById('filter-toggle-btn');
    const displaySettingsBtn = document.getElementById('display-settings-btn');
    const collapsibleFilters = document.getElementById('collapsible-filters');
    const displaySettingsMenu = document.getElementById('display-settings-menu');
    const expandDetailsDefaultCheckbox = document.getElementById('expand-details-default');
    const showClusterDashboardCheckbox = document.getElementById('show-cluster-dashboard');
    const groupByNodeCheckbox = document.getElementById('group-by-node');
    const skipPowerConfirmationsCheckbox = document.getElementById('skip-power-confirmations');
    const autoRefreshSelect = document.getElementById('auto-refresh-select');
    const clusterDashboard = document.getElementById('cluster-dashboard');
    const clusterTasksPanel = document.getElementById('cluster-tasks-panel');
    const clusterTasksList = document.getElementById('cluster-tasks-list');
    const clusterTasksRefreshBtn = document.getElementById('cluster-tasks-refresh');
    const clusterTasksCluster = document.getElementById('cluster-tasks-cluster');
    const clusterTasksToggle = document.getElementById('cluster-tasks-toggle');
    const clusterTasksCount = document.getElementById('cluster-tasks-count');
    const backupJobsPanel = document.getElementById('backup-jobs-panel');
    const backupJobsList = document.getElementById('backup-jobs-list');
    const backupJobsToggle = document.getElementById('backup-jobs-toggle');
    const backupJobsCount = document.getElementById('backup-jobs-count');
    const backupConfirm = document.getElementById('backup-confirm');
    const backupConfirmText = document.getElementById('backup-confirm-text');
    const backupConfirmJobWrap = document.getElementById('backup-confirm-job-wrap');
    const backupConfirmJob = document.getElementById('backup-confirm-job');
    const backupConfirmStorageWrap = document.getElementById('backup-confirm-storage-wrap');
    const backupConfirmStorage = document.getElementById('backup-confirm-storage');
    const backupConfirmCancel = document.getElementById('backup-confirm-cancel');
    const backupConfirmStart = document.getElementById('backup-confirm-start');
    const scriptsPanel = document.querySelector('.scripts-panel');
    const scriptsBody = document.getElementById('scripts-body');
    const scriptsToggleBtn = document.getElementById('scripts-toggle-btn');
    const scriptsRefreshBtn = document.getElementById('scripts-refresh-btn');
    const scriptsSearchInput = document.getElementById('scripts-search-input');
    const scriptsSearchClearBtn = document.getElementById('scripts-search-clear-btn');
    const scriptsNodeSelect = document.getElementById('scripts-node-select');
    const scriptsTypeFilters = document.getElementById('scripts-type-filters');
    const scriptsList = document.getElementById('scripts-list');
    const scriptsStage = document.getElementById('scripts-stage');
    const scriptsInstallBtn = document.getElementById('scripts-install-btn');
    const scriptsFeedback = document.getElementById('scripts-feedback');
    const scriptsGuideModal = document.getElementById('scripts-guide-modal');
    const scriptsGuideTitle = document.getElementById('scripts-guide-title');
    const scriptsGuideBody = document.getElementById('scripts-guide-body');
    const scriptsGuideClose = document.getElementById('scripts-guide-close');
    const scriptsGuideOpenPage = document.getElementById('scripts-guide-open-page');
    function normalizeActiveFilters(input) {
        const fallback = {
            types: [...DEFAULT_TYPE_FILTERS],
            statuses: [...DEFAULT_STATUS_FILTERS],
            tag: null
        };
        if (!input || typeof input !== 'object') return fallback;

        const allowedTypes = new Set(DEFAULT_TYPE_FILTERS);
        const allowedStatuses = new Set(DEFAULT_STATUS_FILTERS);

        let types = Array.isArray(input.types) ? input.types : null;
        let statuses = Array.isArray(input.statuses) ? input.statuses : null;

        // Backward compatibility for legacy single-value shape.
        if (!types && typeof input.type === 'string') {
            types = input.type === 'all' ? [...DEFAULT_TYPE_FILTERS] : [input.type];
        }
        if (!statuses && typeof input.status === 'string') {
            statuses = input.status === 'all' ? [...DEFAULT_STATUS_FILTERS] : [input.status];
        }

        const normalizedTypes = (types || [...DEFAULT_TYPE_FILTERS]).filter((value, idx, arr) =>
            allowedTypes.has(value) && arr.indexOf(value) === idx
        );
        const normalizedStatuses = (statuses || [...DEFAULT_STATUS_FILTERS]).filter((value, idx, arr) =>
            allowedStatuses.has(value) && arr.indexOf(value) === idx
        );

        return {
            types: normalizedTypes,
            statuses: normalizedStatuses,
            tag: typeof input.tag === 'string' && input.tag.trim() ? input.tag : null
        };
    }

    function syncFilterPillsFromState() {
        filterPills.forEach((pill) => {
            const type = pill.getAttribute('data-filter-type');
            const status = pill.getAttribute('data-filter-status');
            if (type) {
                pill.classList.toggle('active', activeFilters.types.includes(type));
                return;
            }
            if (status) {
                pill.classList.toggle('active', activeFilters.statuses.includes(status));
            }
        });
    }


    let displaySettings = {
        uptime: true,
        ip: true,
        os: true,
        vmid: true,
        tags: true
    };
    const DEFAULT_DISPLAY_SETTINGS = {
        uptime: true,
        ip: true,
        os: true,
        vmid: true,
        tags: true
    };
    const DEFAULT_SETTINGS = {
        apiUser: 'api-admin@pve',
        apiTokenId: 'full-access',
        theme: 'auto',
        themePreset: THEME_PRESET_DEFAULT,
        uiScale: UI_SCALE_DEFAULT,
        consoleTabMode: 'duplicate',
        sshDefaultUser: '',
        sshDefaultKeyPath: '',
        sshSelectedDefaultKeyId: '',
        sshKeyCatalog: [],
        sshHostOverrides: {},
        sshHostDefaults: {
            ServerAliveInterval: '30',
            ServerAliveCountMax: '3'
        },
        defaultActionClickMode: 'sidepanel',
        communityScriptsCacheTtlHours: 12,
        defaultScriptNode: '',
        autoRefreshIntervalSeconds: AUTO_REFRESH_DEFAULT,
        skipPowerConfirmations: false,
        groupByNode: false,
        showClusterDashboard: false,
        sshExportFormat: 'openssh'
    };
    
    let currentExpandedId = null;
    let expandDetailsByDefault = false;
    let favoriteResourceIds = new Set();
    let scriptsCatalog = [];
    let selectedScriptSlugs = new Set();
    let scriptDetailsCache = new Map();
    let pendingInlineClusterRemovalId = null;
    let pendingInlineResetConfirmation = false;
    let pendingInlineRemoveConfirmTimer = null;
    let pendingInlineResetConfirmTimer = null;
    const DESTRUCTIVE_CONFIRM_TIMEOUT_MS = 4000;
    let selectedScriptType = 'all';
    let currentGuidePageUrl = '';
    const activePasteFlows = new Set();
    let inlineImportOnlyNoConfigMode = false;
    let inlineNoConfigHelpMode = false;
    let isInlineImportingSettings = false;
    let inlineSshAliasOptions = [];
    let inlineMergedSshKeyCatalog = [];
    let autoRefreshIntervalSeconds = AUTO_REFRESH_DEFAULT;
    let autoRefreshTimer = null;
    let isAutoRefreshInFlight = false;
    let skipPowerConfirmations = false;
    let groupByNodeEnabled = false;
    let showClusterDashboardEnabled = false;
    let clusterTasksLoading = false;
    let backupJobsCache = [];
    let pendingBackup = null;
    const pendingPowerConfirmations = new Map();
    const POWER_CONFIRM_TIMEOUT_MS = 4000;
    // Firefox braucht länger, bis die neue Node-Shell das xterm-Feld zeigt.
    const AUTO_PASTE_TIMEOUT_MS = isFirefoxRuntime() ? 6000 : 1500;
    const NEW_TAB_READY_TIMEOUT_MS = isFirefoxRuntime() ? 4000 : 650;
    const NEW_TAB_SETTLE_DELAY_MS = 250;

    function setInlineSettingsStatus(message, level = 'info') {
        inlineSettingsStatus.textContent = message || '';
        if (level === 'error') {
            inlineSettingsStatus.style.color = 'var(--error)';
        } else if (level === 'success') {
            inlineSettingsStatus.style.color = 'var(--success)';
        } else {
            inlineSettingsStatus.style.color = 'var(--text-secondary)';
        }
    }

    function mergeHostOverridesWithLegacy(hostOverrides, userOverrides) {
        const merged = { ...normalizeSshHostOverrides(hostOverrides) };
        const legacy = (userOverrides && typeof userOverrides === 'object' && !Array.isArray(userOverrides))
            ? userOverrides
            : {};
        Object.entries(legacy).forEach(([alias, user]) => {
            const aliasKey = String(alias || '').trim();
            const normalizedUser = normalizeSshUser(user);
            if (!aliasKey || !normalizedUser) return;
            merged[aliasKey] = { ...(merged[aliasKey] || {}), user: normalizedUser };
        });
        return merged;
    }

    function collectInlineLegacyKeyPaths(defaultKeyPath, hostOverrides) {
        const paths = [];
        const normalizedDefaultPath = normalizeSshKeyPath(defaultKeyPath);
        if (normalizedDefaultPath) paths.push(normalizedDefaultPath);
        Object.values(normalizeSshHostOverrides(hostOverrides)).forEach((override) => {
            const normalizedPath = normalizeSshKeyPath(override?.keyPath);
            if (normalizedPath) paths.push(normalizedPath);
        });
        return paths;
    }

    function rebuildInlineMergedSshKeyCatalog(manualCatalog = [], legacyPaths = []) {
        inlineMergedSshKeyCatalog = buildMergedSshKeyCatalog(normalizeSshKeyCatalog(manualCatalog), legacyPaths);
        return inlineMergedSshKeyCatalog;
    }

    function buildInlineKeyOptionLabel(entry) {
        return `${entry.label} (${entry.path})`;
    }

    function buildInlineManualKeyId(pathValue) {
        const normalized = normalizeSshKeyPath(pathValue)
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '');
        return normalized ? `manual-${normalized}` : 'manual-key';
    }

    function buildInlineSshKeySelect(selectedKeyId = '') {
        const select = document.createElement('select');
        select.className = 'inline-form-control inline-ssh-override-key-select';
        const placeholder = document.createElement('option');
        placeholder.value = '';
        placeholder.textContent = 'Use global/default';
        select.appendChild(placeholder);
        inlineMergedSshKeyCatalog.forEach((entry) => {
            const option = document.createElement('option');
            option.value = entry.id;
            option.textContent = buildInlineKeyOptionLabel(entry);
            select.appendChild(option);
        });
        select.value = selectedKeyId || '';
        return select;
    }

    function renderInlineDefaultSshKeySelect(selectedKeyId = '') {
        if (!inlineSshDefaultKeySelect) return;
        inlineSshDefaultKeySelect.innerHTML = '';
        const placeholder = document.createElement('option');
        placeholder.value = '';
        placeholder.textContent = 'None';
        inlineSshDefaultKeySelect.appendChild(placeholder);
        inlineMergedSshKeyCatalog.forEach((entry) => {
            const option = document.createElement('option');
            option.value = entry.id;
            option.textContent = buildInlineKeyOptionLabel(entry);
            inlineSshDefaultKeySelect.appendChild(option);
        });
        inlineSshDefaultKeySelect.value = selectedKeyId || '';
    }

    function createInlineSshKeyCatalogRow(entry = {}) {
        if (!inlineSshKeyCatalogList) return;
        const row = document.createElement('div');
        row.className = 'inline-ssh-key-catalog-row';
        const labelInput = document.createElement('input');
        labelInput.type = 'text';
        labelInput.className = 'inline-form-control inline-ssh-key-catalog-label-input';
        labelInput.placeholder = 'My key';
        labelInput.value = String(entry.label || '').trim();
        const pathInput = document.createElement('input');
        pathInput.type = 'text';
        pathInput.className = 'inline-form-control inline-ssh-key-catalog-path-input';
        pathInput.placeholder = '~/.ssh/id_ed25519';
        pathInput.value = normalizeSshKeyPath(entry.path || '');
        const removeBtn = document.createElement('button');
        removeBtn.type = 'button';
        removeBtn.className = 'inline-action-btn secondary';
        removeBtn.textContent = 'Remove';
        removeBtn.addEventListener('click', () => {
            row.remove();
            refreshInlineSshKeySelectors();
        });
        labelInput.addEventListener('input', refreshInlineSshKeySelectors);
        pathInput.addEventListener('input', refreshInlineSshKeySelectors);
        row.append(labelInput, pathInput, removeBtn);
        inlineSshKeyCatalogList.appendChild(row);
    }

    function readInlineManualSshKeyCatalogFromRows() {
        const rows = inlineSshKeyCatalogList?.querySelectorAll('.inline-ssh-key-catalog-row') || [];
        const entries = [];
        const seenPaths = new Set();
        rows.forEach((row, index) => {
            const label = String(row.querySelector('.inline-ssh-key-catalog-label-input')?.value || '').trim();
            const path = normalizeSshKeyPath(row.querySelector('.inline-ssh-key-catalog-path-input')?.value || '');
            if (!path) return;
            const normalizedPath = path.toLowerCase();
            if (seenPaths.has(normalizedPath)) {
                throw new Error(`Duplicate SSH key path in catalog: ${path}`);
            }
            seenPaths.add(normalizedPath);
            entries.push({
                id: buildInlineManualKeyId(path) || `manual-key-${index + 1}`,
                label: label || path,
                path,
                source: 'manual'
            });
        });
        return normalizeSshKeyCatalog(entries);
    }

    function renderInlineManualSshKeyCatalog(catalog = []) {
        if (!inlineSshKeyCatalogList) return;
        inlineSshKeyCatalogList.innerHTML = '';
        normalizeSshKeyCatalog(catalog).forEach((entry) => createInlineSshKeyCatalogRow(entry));
        if (!inlineSshKeyCatalogList.childElementCount) {
            createInlineSshKeyCatalogRow({});
        }
    }

    function buildInlineAliasSelect(selectedAlias = '') {
        const select = document.createElement('select');
        select.className = 'inline-form-control inline-ssh-override-alias-select';
        const placeholder = document.createElement('option');
        placeholder.value = '';
        placeholder.textContent = 'Select host alias';
        select.appendChild(placeholder);
        const options = Array.from(new Set([...(inlineSshAliasOptions || []), selectedAlias].filter(Boolean)))
            .sort((a, b) => a.localeCompare(b));
        options.forEach((alias) => {
            const option = document.createElement('option');
            option.value = alias;
            option.textContent = alias;
            select.appendChild(option);
        });
        select.value = selectedAlias || '';
        return select;
    }

    function createInlineSshOverrideRow(override = {}) {
        if (!inlineSshHostOverridesList) return;
        const row = document.createElement('div');
        row.className = 'inline-ssh-override-row';

        const aliasSelect = buildInlineAliasSelect(String(override.alias || '').trim());

        const userInput = document.createElement('input');
        userInput.type = 'text';
        userInput.className = 'inline-form-control inline-ssh-override-user-input';
        userInput.placeholder = 'ubuntu';
        userInput.value = normalizeSshUser(override.user || '');

        const selectedKeyId = String(
            override.keyId || findSshKeyIdByPath(inlineMergedSshKeyCatalog, override.keyPath) || ''
        ).trim();
        const keySelect = buildInlineSshKeySelect(selectedKeyId);

        const removeBtn = document.createElement('button');
        removeBtn.type = 'button';
        removeBtn.className = 'inline-action-btn secondary';
        removeBtn.textContent = 'Remove';
        removeBtn.addEventListener('click', () => row.remove());

        row.append(aliasSelect, userInput, keySelect, removeBtn);
        inlineSshHostOverridesList.appendChild(row);
    }

    function readInlineHostOverridesFromRows() {
        const next = {};
        const rows = inlineSshHostOverridesList?.querySelectorAll('.inline-ssh-override-row') || [];
        rows.forEach((row) => {
            const alias = String(row.querySelector('.inline-ssh-override-alias-select')?.value || '').trim();
            const user = normalizeSshUser(row.querySelector('.inline-ssh-override-user-input')?.value || '');
            const keyId = String(row.querySelector('.inline-ssh-override-key-select')?.value || '').trim();
            const keyPath = normalizeSshKeyPath(findSshKeyById(inlineMergedSshKeyCatalog, keyId)?.path || '');
            if (!alias || (!user && !keyPath && !keyId)) return;
            const entry = {};
            if (user) entry.user = user;
            if (keyId) entry.keyId = keyId;
            if (keyPath) entry.keyPath = keyPath;
            next[alias] = entry;
        });
        return next;
    }

    function renderInlineSshOverrides(overrides = {}) {
        if (!inlineSshHostOverridesList) return;
        inlineSshHostOverridesList.innerHTML = '';
        const entries = Object.entries(normalizeSshHostOverrides(overrides))
            .sort(([a], [b]) => a.localeCompare(b));
        entries.forEach(([alias, value]) => {
            createInlineSshOverrideRow({
                alias,
                user: value.user,
                keyPath: value.keyPath,
                keyId: value.keyId
            });
        });
        if (!entries.length) {
            createInlineSshOverrideRow({});
        }
    }

    async function refreshInlineSshAliasOptions() {
        try {
            const { targets } = await collectSshExportTargets(clusters, (cluster) => (
                new ProxmoxAPI(cluster.proxmoxUrl, cluster.apiToken, cluster.failoverUrls || [])
            ));
            const discovered = (Array.isArray(targets) ? targets : []).map((target) => target.alias);
            const existingRows = inlineSshHostOverridesList?.querySelectorAll('.inline-ssh-override-row') || [];
            const selectedAliases = Array.from(existingRows)
                .map((row) => String(row.querySelector('.inline-ssh-override-alias-select')?.value || '').trim())
                .filter(Boolean);
            inlineSshAliasOptions = Array.from(new Set([...discovered, ...selectedAliases])).sort((a, b) => a.localeCompare(b));
            existingRows.forEach((row) => {
                const currentAlias = String(row.querySelector('.inline-ssh-override-alias-select')?.value || '').trim();
                const nextSelect = buildInlineAliasSelect(currentAlias);
                const oldSelect = row.querySelector('.inline-ssh-override-alias-select');
                if (oldSelect) {
                    row.replaceChild(nextSelect, oldSelect);
                }
            });
        } catch (_error) {
            // Keep current options on fetch failure.
        }
    }

    function refreshInlineSshKeySelectors() {
        const selectedDefaultKeyId = String(inlineSshDefaultKeySelect?.value || '').trim();
        const selectedOverrideKeyIds = Array.from(inlineSshHostOverridesList?.querySelectorAll('.inline-ssh-override-row') || [])
            .map((row) => String(row.querySelector('.inline-ssh-override-key-select')?.value || '').trim());
        let manualCatalog = [];
        try {
            manualCatalog = readInlineManualSshKeyCatalogFromRows();
        } catch (_error) {
            manualCatalog = normalizeSshKeyCatalog([]);
        }
        rebuildInlineMergedSshKeyCatalog(manualCatalog, []);
        renderInlineDefaultSshKeySelect(selectedDefaultKeyId);
        const rows = inlineSshHostOverridesList?.querySelectorAll('.inline-ssh-override-row') || [];
        rows.forEach((row, index) => {
            const currentKeyId = selectedOverrideKeyIds[index] || '';
            const nextSelect = buildInlineSshKeySelect(currentKeyId);
            const oldSelect = row.querySelector('.inline-ssh-override-key-select');
            if (oldSelect) {
                row.replaceChild(nextSelect, oldSelect);
            }
        });
    }

    function getInlineSshSettingsFromInputs() {
        const sshDefaultUser = normalizeSshUser(inlineSshDefaultUserInput?.value || '');
        const sshKeyCatalog = readInlineManualSshKeyCatalogFromRows();
        const sshSelectedDefaultKeyId = String(inlineSshDefaultKeySelect?.value || '').trim();
        rebuildInlineMergedSshKeyCatalog(sshKeyCatalog, []);
        const sshDefaultKeyPath = normalizeSshKeyPath(
            findSshKeyById(inlineMergedSshKeyCatalog, sshSelectedDefaultKeyId)?.path || ''
        );
        const sshHostOverrides = normalizeSshHostOverrides(readInlineHostOverridesFromRows());
        const sshUserOverrides = {};
        Object.entries(sshHostOverrides).forEach(([alias, override]) => {
            if (!override?.user) return;
            sshUserOverrides[alias] = override.user;
        });
        const sshHostDefaults = normalizeSshHostDefaults(
            parseSshHostDefaultsText(inlineSshHostDefaultsInput?.value || '')
        );
        return {
            sshDefaultUser,
            sshDefaultKeyPath,
            sshSelectedDefaultKeyId,
            sshKeyCatalog,
            sshHostOverrides,
            sshUserOverrides,
            sshHostDefaults
        };
    }

    async function downloadTextFile(content, filename, mimeType = 'text/plain;charset=utf-8') {
        const blob = new Blob([content], { type: mimeType });
        const url = URL.createObjectURL(blob);
        try {
            await new Promise((resolve, reject) => {
                chrome.downloads.download(
                    { url, filename, saveAs: true, conflictAction: 'uniquify' },
                    (downloadId) => {
                        if (chrome.runtime.lastError) {
                            reject(new Error(chrome.runtime.lastError.message));
                            return;
                        }
                        if (!downloadId) {
                            reject(new Error('Download failed.'));
                            return;
                        }
                        resolve(downloadId);
                    }
                );
            });
        } finally {
            setTimeout(() => URL.revokeObjectURL(url), 1500);
        }
    }

    function getSshExportFormatLabel(format) {
        if (format === 'putty') return 'PuTTY registry file';
        if (format === 'csv') return 'SSH host CSV';
        return 'SSH config';
    }

    async function buildInlineSshConfig() {
        const { targets, errors } = await collectSshExportTargets(clusters, (cluster) => (
            new ProxmoxAPI(cluster.proxmoxUrl, cluster.apiToken, cluster.failoverUrls || [])
        ));
        if (!targets.length) {
            throw new Error('No Linux hosts with detected IP were found for SSH export.');
        }
        const sshSettings = getInlineSshSettingsFromInputs();
        const exportFormat = normalizeSshExportFormat(inlineSshExportFormatSelect?.value || 'openssh');
        const text = buildSshExportText(targets, exportFormat, {
            defaultUser: sshSettings.sshDefaultUser,
            defaultKeyPath: sshSettings.sshDefaultKeyPath,
            selectedDefaultKeyId: sshSettings.sshSelectedDefaultKeyId,
            keyCatalog: sshSettings.sshKeyCatalog,
            hostOverrides: sshSettings.sshHostOverrides,
            userOverrides: sshSettings.sshUserOverrides,
            hostDefaults: sshSettings.sshHostDefaults
        });
        return {
            text,
            targetCount: targets.length,
            errorCount: errors.length,
            exportFormat,
            filename: buildSshExportFilename(exportFormat),
            mimeType: getSshExportMimeType(exportFormat),
            ...sshSettings
        };
    }

    function attachClearButtonsToInputs(inputIds) {
        const updateCallbacks = [];
        inputIds.forEach((id) => {
            const input = document.getElementById(id);
            if (!input) return;

            const wrapper = document.createElement('div');
            wrapper.className = 'input-with-clear';
            input.parentNode.insertBefore(wrapper, input);
            wrapper.appendChild(input);

            const clearBtn = document.createElement('button');
            clearBtn.type = 'button';
            clearBtn.className = 'input-clear-btn hidden';
            clearBtn.title = 'Clear field';
            clearBtn.setAttribute('aria-label', 'Clear field');
            clearBtn.innerHTML = '<svg viewBox="0 0 24 24" width="12" height="12"><path fill="currentColor" d="M18.3,5.71L12,12L5.71,5.71L4.29,7.12L10.59,13.41L4.29,19.71L5.71,21.12L12,14.83L18.3,21.12L19.71,19.71L13.41,13.41L19.71,7.12L18.3,5.71Z"/></svg>';
            wrapper.appendChild(clearBtn);
            input.classList.add('has-clear-control');

            const updateClearState = () => {
                clearBtn.classList.toggle('hidden', !input.value);
            };
            updateClearState();
            input.addEventListener('input', updateClearState);
            clearBtn.addEventListener('click', () => {
                input.value = '';
                input.dispatchEvent(new Event('input', { bubbles: true }));
                input.focus();
            });
            updateCallbacks.push(updateClearState);
        });
        return () => updateCallbacks.forEach((fn) => fn());
    }
    const updateInlineInputClearButtons = attachClearButtonsToInputs([
        'inline-cluster-name',
        'inline-proxmox-url',
        'inline-api-user',
        'inline-api-tokenid',
        'inline-ssh-default-user',
        'inline-ssh-host-defaults',
        'inline-export-password',
        'inline-export-password-confirm',
        'inline-import-password'
    ]);

    function syncOnboardingSurface() {
        const active = !hasConfiguredCluster();
        document.body.classList.toggle('onboarding-active', active);
        if (active) document.body.classList.remove('scripts-store-open');
    }

    function syncScriptsStoreSurface() {
        const open = Boolean(
            hasConfiguredCluster() &&
            scriptsPanel &&
            !scriptsPanel.classList.contains('hidden') &&
            scriptsBody &&
            !scriptsBody.classList.contains('hidden') &&
            !document.body.classList.contains('settings-view-active') &&
            !document.body.classList.contains('onboarding-active')
        );
        document.body.classList.toggle('scripts-store-open', open);
    }

    function setInlineViewMode(isSettingsView) {
        document.body.classList.toggle('settings-view-active', isSettingsView);
        inlineSettingsView.classList.toggle('hidden', !isSettingsView);
        mainViewContent.classList.toggle('hidden', isSettingsView);
        chrome.storage.local.set({ settingsViewOpen: Boolean(isSettingsView) }).catch(() => {});
        updateClusterTabsVisibility();
        syncOnboardingSurface();
        syncScriptsStoreSurface();
        if (!isSettingsView) {
            setInlineSettingsStatus('');
            scheduleAutoRefresh();
        } else {
            clearAutoRefreshTimer();
        }
    }

    function updateClusterTabsVisibility() {
        if (!clusterTabs) return;
        const hasClusters = getEnabledClusters().length > 0;
        const hasConfigured = hasConfiguredCluster();
        const isSettingsActive = document.body.classList.contains('settings-view-active');
        clusterTabs.classList.toggle('hidden', !hasClusters || !hasConfigured || isSettingsActive);
    }

    function setActiveInlineSettingsSubtab(tab) {
        const targetTab = ['cluster', 'backup', 'extras', 'help', 'about'].includes(tab) ? tab : 'cluster';
        inlineSettingsSubtabButtons.forEach((btn) => {
            btn.classList.toggle('active', btn.dataset.inlineSettingsSubtab === targetTab);
        });
        inlineSettingsSubtabPanels.forEach((panel) => {
            panel.classList.toggle('active', panel.dataset.inlineSettingsPanel === targetTab);
        });
        if (targetTab === 'extras') {
            refreshInlineSshKeySelectors();
            refreshInlineSshAliasOptions();
        }
        inlineSettingsActions?.classList.remove('hidden');
        const showQuickstart = Boolean(
            inlineNoConfigQuickstart &&
            targetTab === 'help' &&
            inlineNoConfigHelpMode &&
            !hasConfiguredCluster()
        );
        inlineNoConfigQuickstart?.classList.toggle('hidden', !showQuickstart);
    }

    function resetAboutEasterEgg() {
        inlineAboutLegacyWrap?.classList.remove('hidden');
        if (inlineAboutEasterEggBtn) {
            inlineAboutEasterEggBtn.textContent = chrome.i18n.getMessage('aboutHideEasterEgg') || 'Hide classic UI';
        }
    }

    function normalizeAndValidateHttpsUrl(input) {
        const raw = (input || '').trim();
        if (!raw) {
            return { ok: false, error: 'Please enter a Proxmox URL.' };
        }

        const withScheme = /^[a-zA-Z][a-zA-Z\d+\-.]*:\/\//.test(raw) ? raw : `https://${raw}`;
        let parsed;
        try {
            parsed = new URL(withScheme);
        } catch (_error) {
            return { ok: false, error: 'Invalid URL. Example: https://proxmox.example.com or https://proxmox.example.com:8006' };
        }

        if (parsed.protocol !== 'https:') {
            return { ok: false, error: 'Please use an HTTPS URL (Proxmox default).' };
        }

        return { ok: true, url: parsed.href.replace(/\/$/, ''), originPattern: hostPermissionPattern(parsed.href) };
    }

    function containsPermission(permissions) {
        return new Promise((resolve, reject) => {
            chrome.permissions.contains(permissions, (granted) => {
                if (chrome.runtime.lastError) {
                    reject(new Error(chrome.runtime.lastError.message));
                    return;
                }
                resolve(granted);
            });
        });
    }

    function requestPermission(permissions) {
        return new Promise((resolve, reject) => {
            chrome.permissions.request(permissions, (granted) => {
                if (chrome.runtime.lastError) {
                    reject(new Error(chrome.runtime.lastError.message));
                    return;
                }
                resolve(granted);
            });
        });
    }

    async function ensureHostPermission(originPattern) {
        const permissions = { origins: [originPattern] };
        const alreadyGranted = await containsPermission(permissions);
        if (alreadyGranted) return true;
        return requestPermission(permissions);
    }

    async function probeClusterConnection(url, token, originPattern) {
        const permissionGranted = await ensureHostPermission(originPattern);
        if (!permissionGranted) {
            throw new Error(`Host permission denied for ${originPattern}`);
        }
        const probe = new ProxmoxAPI(url, token);
        return probe.fetch('/version');
    }

    function describeConnectionError(error) {
        const message = error?.message || 'Unknown error';
        const lower = message.toLowerCase();

        if (lower.includes('permission denied')) {
            return `${message}. Please allow site access when prompted.`;
        }
        if (lower.includes('https url')) {
            return message;
        }
        if (
            lower.includes('failed to fetch') ||
            lower.includes('networkerror') ||
            lower.includes('network request')
        ) {
            return 'Network request blocked or unreachable. Open the Proxmox URL in Chrome once, trust/accept the certificate, then retry.';
        }
        if (lower.includes('timeout')) {
            return `${message}. Check VPN/LAN reachability and firewall rules.`;
        }
        return message;
    }

    function getEnabledClusters() {
        return getClusterList(clusters);
    }

    function hasConfiguredCluster() {
        return getEnabledClusters().some((cluster) => Boolean(cluster.proxmoxUrl && cluster.apiToken));
    }

    function updateInlineImportOnlyVisibility() {
        const shouldShowImportOnly = inlineImportOnlyNoConfigMode && !hasConfiguredCluster();
        inlineBackupExportBlock?.classList.toggle('hidden', shouldShowImportOnly);
        inlineSaveSettingsBtn?.classList.toggle('hidden', shouldShowImportOnly);
        inlineTestConnectionBtn?.classList.toggle('hidden', shouldShowImportOnly);
        inlineResetSettingsBtn?.classList.remove('hidden');
        inlineSettingsActions?.classList.toggle('import-only-mode', shouldShowImportOnly);
    }

    function getCurrentScopeId() {
        if (activeClusterTabId === ALL_CLUSTERS_TAB_ID) return ALL_CLUSTERS_TAB_ID;
        if (activeClusterTabId === FAVORITES_TAB_ID) return FAVORITES_TAB_ID;
        return activeClusterTabId || activeClusterId || 'none';
    }

    function getScopedUiKey(baseKey) {
        return `${baseKey}:${getCurrentScopeId()}`;
    }

    function readScopedUiValue(baseKey, fallback = '') {
        const value = localStorage.getItem(getScopedUiKey(baseKey));
        return value ?? fallback;
    }

    function writeScopedUiValue(baseKey, value) {
        localStorage.setItem(getScopedUiKey(baseKey), value);
    }

    function removeScopedUiValue(baseKey) {
        localStorage.removeItem(getScopedUiKey(baseKey));
    }

    function clearAllScopedUiValues() {
        ['lastSearchQuery', 'lastFilters', 'lastActiveResource'].forEach((baseKey) => {
            const scopedPrefix = `${baseKey}:`;
            const keysToRemove = [];
            for (let index = 0; index < localStorage.length; index += 1) {
                const key = localStorage.key(index);
                if (!key) continue;
                if (key === baseKey || key.startsWith(scopedPrefix)) {
                    keysToRemove.push(key);
                }
            }
            keysToRemove.forEach((key) => localStorage.removeItem(key));
        });
    }

    function getClusterForEditing() {
        if (activeClusterTabId !== ALL_CLUSTERS_TAB_ID && clusters[activeClusterTabId]) {
            return clusters[activeClusterTabId];
        }
        return clusters[activeClusterId] || null;
    }

    function renderInlineClusterSelect() {
        if (!inlineClusterSelect) return;
        const enabledClusters = getEnabledClusters();
        inlineClusterSelect.innerHTML = '';
        enabledClusters.forEach((cluster) => {
            const option = document.createElement('option');
            option.value = cluster.id;
            option.textContent = cluster.name;
            option.title = cluster.name;
            inlineClusterSelect.appendChild(option);
        });
        const editableCluster = getClusterForEditing();
        if (editableCluster?.id) {
            inlineClusterSelect.value = editableCluster.id;
        }
        if (inlineRemoveClusterBtn) {
            inlineRemoveClusterBtn.disabled = enabledClusters.length <= 1;
        }
    }

    function resetInlineRemoveClusterConfirmation() {
        pendingInlineClusterRemovalId = null;
        if (pendingInlineRemoveConfirmTimer) {
            clearTimeout(pendingInlineRemoveConfirmTimer);
            pendingInlineRemoveConfirmTimer = null;
        }
        if (inlineRemoveClusterBtn) {
            inlineRemoveClusterBtn.textContent = 'Remove Cluster';
        }
    }

    function resetInlineResetConfirmation() {
        pendingInlineResetConfirmation = false;
        if (pendingInlineResetConfirmTimer) {
            clearTimeout(pendingInlineResetConfirmTimer);
            pendingInlineResetConfirmTimer = null;
        }
        if (inlineResetSettingsBtn) {
            inlineResetSettingsBtn.textContent = chrome.i18n.getMessage('resetSettings') || 'Reset Settings';
        }
    }

    function populateInlineSettingsFields() {
        const editableCluster = getClusterForEditing();
        inlineClusterNameInput.value = editableCluster?.name || '';
        inlineProxmoxUrlInput.value = editableCluster?.proxmoxUrl || '';
        inlineApiUserInput.value = editableCluster?.apiUser || DEFAULT_SETTINGS.apiUser;
        inlineApiTokenIdInput.value = editableCluster?.apiTokenId || DEFAULT_SETTINGS.apiTokenId;
        inlineApiSecretInput.value = editableCluster?.apiSecret || '';
        inlineThemeSelect.value = settings.theme || 'auto';
        applyThemePreset(settings.themePreset || DEFAULT_SETTINGS.themePreset);
        syncInlineUiScaleControls(settings.uiScale ?? DEFAULT_SETTINGS.uiScale);
        inlineTabModeSelect.value = settings.consoleTabMode || 'duplicate';
        inlineSshDefaultUserInput.value = normalizeSshUser(settings.sshDefaultUser || DEFAULT_SETTINGS.sshDefaultUser);
        const mergedOverrides = mergeHostOverridesWithLegacy(settings.sshHostOverrides, settings.sshUserOverrides);
        const legacyPaths = collectInlineLegacyKeyPaths(settings.sshDefaultKeyPath, mergedOverrides);
        rebuildInlineMergedSshKeyCatalog(settings.sshKeyCatalog || DEFAULT_SETTINGS.sshKeyCatalog, legacyPaths);
        renderInlineManualSshKeyCatalog(settings.sshKeyCatalog || DEFAULT_SETTINGS.sshKeyCatalog);
        const selectedDefaultKeyId = String(settings.sshSelectedDefaultKeyId || '').trim()
            || findSshKeyIdByPath(inlineMergedSshKeyCatalog, settings.sshDefaultKeyPath || '');
        renderInlineDefaultSshKeySelect(selectedDefaultKeyId);
        renderInlineSshOverrides(mergedOverrides);
        inlineSshHostDefaultsInput.value = stringifySshHostDefaults(settings.sshHostDefaults || DEFAULT_SETTINGS.sshHostDefaults);
        inlineDefaultActionClickModeSelect.value = ['sidepanel', 'floating'].includes(settings.defaultActionClickMode)
            ? settings.defaultActionClickMode
            : 'sidepanel';
        if (inlineScriptsCacheTtlInput) {
            inlineScriptsCacheTtlInput.value = String(settings.communityScriptsCacheTtlHours || DEFAULT_SETTINGS.communityScriptsCacheTtlHours);
        }
        if (inlineDefaultScriptNodeInput) {
            inlineDefaultScriptNodeInput.value = settings.defaultScriptNode || '';
        }
        if (inlineSshExportFormatSelect) {
            inlineSshExportFormatSelect.value = normalizeSshExportFormat(settings.sshExportFormat || 'openssh');
        }
        renderInlineClusterSelect();
        updateInlineInputClearButtons();
        updateInlineImportOnlyVisibility();
        refreshInlineSshAliasOptions();
    }

    function openInlineSettingsView(trigger, options = {}) {
        const scriptsPanel = document.querySelector('.scripts-panel');
        const scriptsInsideMain = Boolean(scriptsPanel && mainViewContent && mainViewContent.contains(scriptsPanel));
        inlineImportOnlyNoConfigMode = Boolean(options.importOnlyWhenNoConfig && options.targetSubtab === 'backup');
        inlineNoConfigHelpMode = Boolean(options.onboardingNoConfigHelp && options.targetSubtab === 'help');
        resetAboutEasterEgg();
        populateInlineSettingsFields();
        setActiveInlineSettingsSubtab(
            options.targetSubtab === 'backup' || options.targetSubtab === 'extras' || options.targetSubtab === 'help' || options.targetSubtab === 'about'
                ? options.targetSubtab
                : 'cluster'
        );
        updateInlineImportOnlyVisibility();
        setInlineViewMode(true);
    }

    async function persistInlineSshSettings() {
        const sshSettings = getInlineSshSettingsFromInputs();
        const sshExportFormat = normalizeSshExportFormat(inlineSshExportFormatSelect?.value || 'openssh');
        await chrome.storage.local.set({ ...sshSettings, sshExportFormat });
        settings = { ...settings, ...sshSettings, sshExportFormat };
    }

    async function closeInlineSettingsView() {
        const settingsOpen = inlineSettingsView && !inlineSettingsView.classList.contains('hidden');
        if (settingsOpen) {
            try {
                await persistInlineSshSettings();
            } catch (error) {
                setInlineSettingsStatus(error.message || 'SSH settings are invalid.', 'error');
                return;
            }
        }
        inlineImportOnlyNoConfigMode = false;
        inlineNoConfigHelpMode = false;
        updateInlineImportOnlyVisibility();
        resetAboutEasterEgg();
        resetInlineResetConfirmation();
        setInlineViewMode(false);
    }

    const updateSearchClearState = () => {
        searchClearBtn.classList.toggle('hidden', !searchInput.value.trim());
    };

    const resetSearch = () => {
        if (!searchInput.value) return;
        searchInput.value = '';
        writeScopedUiValue('lastSearchQuery', '');
        updateSearchClearState();
        filterAndRender();
        searchInput.focus();
    };

    searchInput.addEventListener('input', () => {
        writeScopedUiValue('lastSearchQuery', searchInput.value);
        updateSearchClearState();
        filterAndRender();
    });

    searchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            e.preventDefault();
            resetSearch();
        }
    });

    searchClearBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        resetSearch();
    });

    filterPills.forEach(pill => {
        pill.addEventListener('click', () => {
            const type = pill.getAttribute('data-filter-type');
            const status = pill.getAttribute('data-filter-status');

            if (type) {
                if (activeFilters.types.includes(type)) {
                    activeFilters.types = activeFilters.types.filter((value) => value !== type);
                } else {
                    activeFilters.types = [...activeFilters.types, type];
                }
            } else if (status) {
                if (activeFilters.statuses.includes(status)) {
                    activeFilters.statuses = activeFilters.statuses.filter((value) => value !== status);
                } else {
                    activeFilters.statuses = [...activeFilters.statuses, status];
                }
            }

            syncFilterPillsFromState();
            writeScopedUiValue('lastFilters', JSON.stringify(activeFilters));
            filterAndRender();
        });
    });
    
    sidepanelBtn.addEventListener('click', async () => {
        const currentView = new URLSearchParams(window.location.search).get('view');
        // Firefox verliert die Nutzeraktion nach dem ersten await. Die Sidebar muss sofort öffnen.
        const firefoxSidebarOpen = isFirefoxRuntime() && chrome.sidebarAction?.open
            ? chrome.sidebarAction.open()
            : null;
        const currentWindow = await chrome.windows.getCurrent();
        let targetWindowId = currentWindow?.id ?? null;
        if (currentWindow?.type === 'popup') {
            const storedWindow = await chrome.storage.local.get([LAST_BROWSER_WINDOW_ID_KEY]);
            const candidateId = storedWindow[LAST_BROWSER_WINDOW_ID_KEY];
            if (Number.isInteger(candidateId)) {
                targetWindowId = candidateId;
            }
        } else if (Number.isInteger(currentWindow?.id)) {
            await chrome.storage.local.set({ [LAST_BROWSER_WINDOW_ID_KEY]: currentWindow.id });
        }
        try {
            if (firefoxSidebarOpen) {
                await firefoxSidebarOpen;
            } else {
                await chrome.sidePanel.open({ windowId: targetWindowId });
            }
        } catch (error) {
            sidepanelBtn.dataset.openError = String(error && error.message ? error.message : error);
        }
        // Side Panel und Floating Window bleiben offen; nur ein klassisches Popup schliesst.
        const openedFromPopup = currentView === 'popup' || currentWindow?.type === 'popup';
        if (openedFromPopup && currentView !== 'floating') {
            window.close();
        }
    });
    floatingBtn.addEventListener('click', async () => {
        const currentView = new URLSearchParams(window.location.search).get('view');
        const currentWindow = await chrome.windows.getCurrent();
        if (currentWindow?.type === 'normal' && Number.isInteger(currentWindow?.id)) {
            await chrome.storage.local.set({ [LAST_BROWSER_WINDOW_ID_KEY]: currentWindow.id });
        }
        await openOrFocusFloatingWindow();
        if (currentView === 'popup') {
            window.close();
        }
    });
    openSettingsOverlayBtn.addEventListener('click', () => {
        resetInlineResetConfirmation();
        openInlineSettingsView('overlay_settings_button', { targetSubtab: 'cluster' });
    });
    openTokenHelpOverlayBtn?.addEventListener('click', () => {
        resetInlineResetConfirmation();
        openInlineSettingsView('overlay_token_help_button', { targetSubtab: 'help', onboardingNoConfigHelp: true });
    });
    openImportOverlayBtn?.addEventListener('click', () => {
        resetInlineResetConfirmation();
        openInlineSettingsView('overlay_import_button', { targetSubtab: 'backup', importOnlyWhenNoConfig: true });
    });
    inlineHelpOpenClusterSettingsBtn?.addEventListener('click', () => {
        setActiveInlineSettingsSubtab('cluster');
        inlineProxmoxUrlInput?.focus();
    });
    inlineHelpOpenBackupSettingsBtn?.addEventListener('click', () => {
        setActiveInlineSettingsSubtab('backup');
    });
    refreshBtn.addEventListener('click', () => {
        removeScopedUiValue('lastActiveResource');
        currentExpandedId = null;
        fetchAndRender();
    });

    themeToggleBtn.addEventListener('click', async () => {
        const result = await chrome.storage.local.get(['theme']);
        const currentTheme = result.theme || 'auto';
        let newTheme;
        
        if (currentTheme === 'dark') {
            newTheme = 'light';
        } else if (currentTheme === 'light') {
            newTheme = 'dark';
        } else {
            // If currently auto, switch to dark unless system is already dark
            const isDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
            newTheme = isDark ? 'light' : 'dark';
        }
        
        applyTheme(newTheme);
        await chrome.storage.local.set({ theme: newTheme });
    });

    filterToggleBtn.addEventListener('click', () => {
        collapsibleFilters.classList.toggle('collapsed');
        filterToggleBtn.classList.toggle('active', !collapsibleFilters.classList.contains('collapsed'));
    });
    filterToggleBtn.classList.toggle('active', !collapsibleFilters.classList.contains('collapsed'));

    displaySettingsBtn.addEventListener('click', () => {
        const isSettingsViewOpen = !inlineSettingsView.classList.contains('hidden');
        if (isSettingsViewOpen) {
            void closeInlineSettingsView();
            return;
        }
        openInlineSettingsView('display_settings_gear');
    });

    document.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape') return;
        const isSettingsViewOpen = !inlineSettingsView.classList.contains('hidden');
        if (!isSettingsViewOpen) return;
        event.preventDefault();
        void closeInlineSettingsView();
    });

    inlineToggleSecretBtn.addEventListener('click', () => {
        const isPassword = inlineApiSecretInput.type === 'password';
        inlineApiSecretInput.type = isPassword ? 'text' : 'password';
        inlineEyeIcon.innerHTML = isPassword
            ? '<path fill="currentColor" d="M12,17.5C14.33,17.5 16.31,16.04 17.11,14H1.5L9,14H15.11C14.31,16.04 12.33,17.5 12,17.5M12,5C7,5 2.73,8.11 1,12.5C2.73,16.89 7,20 12,20C17,20 21.27,16.89 23,12.5C21.27,8.11 17,5 12,5M12,18.5C9.67,18.5 7.69,17.04 6.89,15H17.11C16.31,17.04 14.33,18.5 12,18.5Z"/>'
            : '<path fill="currentColor" d="M12,9A3,3 0 0,0 9,12A3,3 0 0,0 12,15A3,3 0 0,0 15,12A3,3 0 0,0 12,9M12,17A5,5 0 0,1 7,12A5,5 0 0,1 12,7A5,5 0 0,1 17,12A5,5 0 0,1 12,17M12,4.5C7,4.5 2.73,7.61 1,12C2.73,16.39 7,19.5 12,19.5C17,19.5 21.27,16.39 23,12C21.27,7.61 17,4.5 12,4.5Z"/>';
    });

    inlineThemeSelect.addEventListener('change', async () => {
        applyTheme(inlineThemeSelect.value);
        settings = { ...settings, theme: inlineThemeSelect.value };
        await chrome.storage.local.set({ theme: inlineThemeSelect.value });
    });

    inlineThemePresetButtons.forEach((button) => {
        button.addEventListener('click', async () => {
            const nextPreset = applyThemePreset(button.dataset.themePresetOption);
            settings = { ...settings, themePreset: nextPreset };
            await chrome.storage.local.set({ themePreset: nextPreset });
        });
    });

    inlineUiScalePresetSelect?.addEventListener('change', async () => {
        if (inlineUiScalePresetSelect.value === 'custom') return;
        const nextScale = resolveUiScalePresetValue(
            inlineUiScalePresetSelect.value,
            settings.uiScale ?? DEFAULT_SETTINGS.uiScale
        );
        const normalized = syncInlineUiScaleControls(nextScale);
        settings = { ...settings, uiScale: normalized };
        await chrome.storage.local.set({ uiScale: normalized });
    });

    inlineUiScaleSlider?.addEventListener('input', async () => {
        const normalized = syncInlineUiScaleControls(inlineUiScaleSlider.value);
        settings = { ...settings, uiScale: normalized };
        await chrome.storage.local.set({ uiScale: normalized });
    });

    if (chrome?.storage?.onChanged?.addListener) {
        chrome.storage.onChanged.addListener((changes, areaName) => {
            if (areaName !== 'local') return;
            if (Object.prototype.hasOwnProperty.call(changes, 'uiScale')) {
                const nextScale = changes.uiScale?.newValue;
                const normalized = syncInlineUiScaleControls(nextScale ?? DEFAULT_SETTINGS.uiScale);
                settings = { ...settings, uiScale: normalized };
            }
            if (Object.prototype.hasOwnProperty.call(changes, 'themePreset')) {
                const nextPreset = applyThemePreset(changes.themePreset?.newValue ?? DEFAULT_SETTINGS.themePreset);
                settings = { ...settings, themePreset: nextPreset };
            }
            if (Object.prototype.hasOwnProperty.call(changes, 'theme')) {
                const nextTheme = changes.theme?.newValue || DEFAULT_SETTINGS.theme;
                applyTheme(nextTheme);
                if (inlineThemeSelect) inlineThemeSelect.value = nextTheme;
                settings = { ...settings, theme: nextTheme };
            }
        });
    }

    inlineSettingsSubtabButtons.forEach((button) => {
        button.addEventListener('click', () => {
            if (button.dataset.inlineSettingsSubtab !== 'backup') {
                inlineImportOnlyNoConfigMode = false;
            }
            if (button.dataset.inlineSettingsSubtab !== 'about') {
                resetAboutEasterEgg();
            }
            resetInlineResetConfirmation();
            setActiveInlineSettingsSubtab(button.dataset.inlineSettingsSubtab);
            updateInlineImportOnlyVisibility();
        });
    });

    inlineAboutEasterEggBtn?.addEventListener('click', () => {
        const willReveal = inlineAboutLegacyWrap?.classList.contains('hidden');
        inlineAboutLegacyWrap?.classList.toggle('hidden', !willReveal);
        inlineAboutEasterEggBtn.textContent = willReveal
            ? (chrome.i18n.getMessage('aboutHideEasterEgg') || 'Hide classic UI')
            : (chrome.i18n.getMessage('aboutRevealEasterEgg') || 'Reveal classic UI');
    });

    inlineExportSettingsBtn?.addEventListener('click', async () => {
        resetInlineResetConfirmation();
        try {
            const result = await createEncryptedSettingsBackup(
                inlineExportPasswordInput.value || '',
                inlineExportPasswordConfirmInput.value || ''
            );
            await downloadEncryptedBackupFile(result.encrypted, result.filename);
            inlineExportPasswordInput.value = '';
            inlineExportPasswordConfirmInput.value = '';
            updateInlineInputClearButtons();
            setInlineSettingsStatus('Encrypted settings exported successfully.', 'success');
        } catch (error) {
            setInlineSettingsStatus(`Export failed: ${error.message || 'Unknown error.'}`, 'error');
        }
    });

    inlineExportSshConfigBtn?.addEventListener('click', async () => {
        resetInlineResetConfirmation();
        setInlineSettingsStatus('Building SSH config...', 'info');
        try {
            const {
                text,
                targetCount,
                errorCount,
                sshDefaultUser,
                sshDefaultKeyPath,
                sshSelectedDefaultKeyId,
                sshKeyCatalog,
                sshHostOverrides,
                sshUserOverrides,
                sshHostDefaults,
                exportFormat,
                filename,
                mimeType
            } = await buildInlineSshConfig();
            await chrome.storage.local.set({
                sshDefaultUser,
                sshDefaultKeyPath,
                sshSelectedDefaultKeyId,
                sshKeyCatalog,
                sshHostOverrides,
                sshUserOverrides,
                sshHostDefaults,
                sshExportFormat: exportFormat
            });
            settings = {
                ...settings,
                sshDefaultUser,
                sshDefaultKeyPath,
                sshSelectedDefaultKeyId,
                sshKeyCatalog,
                sshHostOverrides,
                sshUserOverrides,
                sshHostDefaults,
                sshExportFormat: exportFormat
            };
            await downloadTextFile(text, filename, mimeType);
            const formatLabel = getSshExportFormatLabel(exportFormat);
            setInlineSettingsStatus(
                errorCount > 0
                    ? `${formatLabel} downloaded (${targetCount} hosts, ${errorCount} cluster errors).`
                    : `${formatLabel} downloaded (${targetCount} hosts).`,
                'success'
            );
        } catch (error) {
            setInlineSettingsStatus(`SSH export failed: ${error.message || 'Unknown error.'}`, 'error');
        }
    });

    inlineCopySshConfigBtn?.addEventListener('click', async () => {
        resetInlineResetConfirmation();
        setInlineSettingsStatus('Building SSH config...', 'info');
        try {
            const {
                text,
                targetCount,
                errorCount,
                sshDefaultUser,
                sshDefaultKeyPath,
                sshSelectedDefaultKeyId,
                sshKeyCatalog,
                sshHostOverrides,
                sshUserOverrides,
                sshHostDefaults,
                exportFormat
            } = await buildInlineSshConfig();
            await chrome.storage.local.set({
                sshDefaultUser,
                sshDefaultKeyPath,
                sshSelectedDefaultKeyId,
                sshKeyCatalog,
                sshHostOverrides,
                sshUserOverrides,
                sshHostDefaults,
                sshExportFormat: exportFormat
            });
            settings = {
                ...settings,
                sshDefaultUser,
                sshDefaultKeyPath,
                sshSelectedDefaultKeyId,
                sshKeyCatalog,
                sshHostOverrides,
                sshUserOverrides,
                sshHostDefaults,
                sshExportFormat: exportFormat
            };
            await navigator.clipboard.writeText(text);
            const formatLabel = getSshExportFormatLabel(exportFormat);
            setInlineSettingsStatus(
                errorCount > 0
                    ? `${formatLabel} copied (${targetCount} hosts, ${errorCount} cluster errors).`
                    : `${formatLabel} copied (${targetCount} hosts).`,
                'success'
            );
        } catch (error) {
            setInlineSettingsStatus(`SSH copy failed: ${error.message || 'Unknown error.'}`, 'error');
        }
    });

    inlineAddSshHostOverrideBtn?.addEventListener('click', async () => {
        createInlineSshOverrideRow({});
        refreshInlineSshKeySelectors();
        await refreshInlineSshAliasOptions();
    });
    inlineAddSshKeyCatalogBtn?.addEventListener('click', () => {
        createInlineSshKeyCatalogRow({});
        refreshInlineSshKeySelectors();
    });

    async function runInlineImportSettings() {
        if (isInlineImportingSettings) return;
        resetInlineResetConfirmation();
        const selectedFile = inlineImportFileInput.files?.[0];
        if (!selectedFile) {
            setInlineSettingsStatus('Please choose a backup file to import.', 'error');
            return;
        }

        isInlineImportingSettings = true;
        if (inlineImportSettingsBtn) inlineImportSettingsBtn.disabled = true;
        try {
            const rawText = await selectedFile.text();
            await importEncryptedSettingsFromText(rawText, inlineImportPasswordInput.value || '');
            inlineImportPasswordInput.value = '';
            inlineImportFileInput.value = '';
            inlineImportOnlyNoConfigMode = false;
            updateInlineInputClearButtons();
            updateInlineImportOnlyVisibility();
            setInlineSettingsStatus('Encrypted settings imported successfully. Reloading...', 'success');
            await chrome.storage.local.set({ settingsViewOpen: false });
            window.location.reload();
        } catch (error) {
            setInlineSettingsStatus(`Import failed: ${error.message || 'Unknown error.'}`, 'error');
        } finally {
            isInlineImportingSettings = false;
            if (inlineImportSettingsBtn) inlineImportSettingsBtn.disabled = false;
        }
    }

    inlineImportSettingsBtn?.addEventListener('click', async () => {
        await runInlineImportSettings();
    });

    inlineImportPasswordInput?.addEventListener('keydown', async (event) => {
        if (event.key !== 'Enter') return;
        if (!inlineImportFileInput.files?.[0]) return;
        event.preventDefault();
        await runInlineImportSettings();
    });

    inlineClusterSelect?.addEventListener('change', async () => {
        resetInlineResetConfirmation();
        const selectedId = inlineClusterSelect.value;
        if (!selectedId || !clusters[selectedId]) return;
        activeClusterId = selectedId;
        activeClusterTabId = selectedId;
        setActiveClusterContext(activeClusterId);
        await persistClusterContext();
        resetInlineRemoveClusterConfirmation();
        populateInlineSettingsFields();
    });

    inlineClusterNameInput?.addEventListener('change', async () => {
        resetInlineResetConfirmation();
        const current = getClusterForEditing();
        if (!current?.id) return;
        const nextName = inlineClusterNameInput.value.trim() || current.name || 'Cluster';
        clusters = {
            ...clusters,
            [current.id]: buildClusterPayload({ ...current, name: nextName }, clusters, 'Cluster')
        };
        activeClusterId = resolveActiveClusterId(clusters, current.id);
        if (activeClusterTabId !== ALL_CLUSTERS_TAB_ID) {
            activeClusterTabId = activeClusterId || ALL_CLUSTERS_TAB_ID;
        }
        await saveClustersState(clusters, activeClusterId);
        await persistClusterContext();
        renderClusterTabs();
        renderInlineClusterSelect();
    });

    inlineAddClusterBtn?.addEventListener('click', async () => {
        resetInlineResetConfirmation();
        const baseName = `Cluster ${getEnabledClusters().length + 1}`;
        const cluster = createClusterSkeleton(clusters, baseName);
        clusters = { ...clusters, [cluster.id]: cluster };
        activeClusterId = resolveActiveClusterId(clusters, cluster.id);
        activeClusterTabId = activeClusterId || ALL_CLUSTERS_TAB_ID;
        await saveClustersState(clusters, activeClusterId);
        setActiveClusterContext(activeClusterId);
        syncClusterApiClients();
        await persistClusterContext();
        renderClusterTabs();
        resetInlineRemoveClusterConfirmation();
        populateInlineSettingsFields();
        inlineClusterNameInput?.focus();
        setInlineSettingsStatus('Cluster added.', 'success');
    });

    inlineRemoveClusterBtn?.addEventListener('click', async () => {
        resetInlineResetConfirmation();
        const current = getClusterForEditing();
        if (!current?.id) return;
        const enabledClusters = getEnabledClusters();
        if (enabledClusters.length <= 1) {
            setInlineSettingsStatus('At least one cluster is required.', 'error');
            return;
        }
        if (pendingInlineClusterRemovalId !== current.id) {
            pendingInlineClusterRemovalId = current.id;
            if (inlineRemoveClusterBtn) {
                inlineRemoveClusterBtn.textContent = 'Click again to remove';
            }
            setInlineSettingsStatus(`Click "Remove Cluster" again to delete "${current.name}".`, 'info');
            if (pendingInlineRemoveConfirmTimer) clearTimeout(pendingInlineRemoveConfirmTimer);
            pendingInlineRemoveConfirmTimer = setTimeout(() => {
                resetInlineRemoveClusterConfirmation();
            }, DESTRUCTIVE_CONFIRM_TIMEOUT_MS);
            return;
        }
        const removed = removeClusterAndResolve(clusters, current.id, activeClusterId);
        clusters = removed.clusters;
        activeClusterId = removed.activeClusterId;
        activeClusterTabId = activeClusterId || ALL_CLUSTERS_TAB_ID;
        await saveClustersState(clusters, activeClusterId);
        const refreshedState = await getClustersState();
        clusters = refreshedState.clusters;
        activeClusterId = refreshedState.activeClusterId;
        activeClusterTabId = activeClusterId || ALL_CLUSTERS_TAB_ID;
        setActiveClusterContext(activeClusterId);
        syncClusterApiClients();
        await persistClusterContext();
        await setActiveClusterTab(activeClusterTabId);
        resetInlineRemoveClusterConfirmation();
        populateInlineSettingsFields();
        setInlineSettingsStatus('Cluster removed.', 'success');
    });

    async function persistActiveClusterPayload(payload) {
        const editingCluster = getClusterForEditing();
        const updatedCluster = buildClusterPayload({
            ...(editingCluster || {}),
            name: inlineClusterNameInput.value.trim() || editingCluster?.name || 'Cluster',
            proxmoxUrl: payload.proxmoxUrl,
            apiUser: payload.apiUser,
            apiTokenId: payload.apiTokenId,
            apiSecret: payload.apiSecret,
            apiToken: payload.apiToken,
            isEnabled: true
        }, clusters, 'Cluster');
        clusters = {
            ...clusters,
            [updatedCluster.id]: updatedCluster
        };
        activeClusterId = resolveActiveClusterId(clusters, updatedCluster.id);
        if (activeClusterTabId !== ALL_CLUSTERS_TAB_ID || !activeClusterTabId) {
            activeClusterTabId = activeClusterId || ALL_CLUSTERS_TAB_ID;
        }
        await saveClustersState(clusters, activeClusterId);
        await chrome.storage.local.set({
            activeClusterId,
            proxmoxUrl: payload.proxmoxUrl,
            apiUser: payload.apiUser,
            apiTokenId: payload.apiTokenId,
            apiSecret: payload.apiSecret,
            apiToken: payload.apiToken,
            theme: payload.theme,
            themePreset: payload.themePreset,
            uiScale: payload.uiScale,
            consoleTabMode: payload.consoleTabMode,
            sshDefaultUser: payload.sshDefaultUser,
            sshDefaultKeyPath: payload.sshDefaultKeyPath,
            sshSelectedDefaultKeyId: payload.sshSelectedDefaultKeyId,
            sshKeyCatalog: payload.sshKeyCatalog,
            sshHostOverrides: payload.sshHostOverrides,
            sshUserOverrides: payload.sshUserOverrides,
            sshHostDefaults: payload.sshHostDefaults,
            defaultActionClickMode: payload.defaultActionClickMode,
            communityScriptsCacheTtlHours: payload.communityScriptsCacheTtlHours,
            defaultScriptNode: payload.defaultScriptNode
        });
        syncClusterApiClients();
        setActiveClusterContext(activeClusterId);
        renderClusterTabs();
        renderInlineClusterSelect();
    }

    inlineSaveSettingsBtn.addEventListener('click', async () => {
        resetInlineResetConfirmation();
        const normalized = normalizeAndValidateHttpsUrl(inlineProxmoxUrlInput.value);
        const user = inlineApiUserInput.value.trim();
        const tokenId = inlineApiTokenIdInput.value.trim();
        const secret = inlineApiSecretInput.value.trim();
        const previousUrl = settings?.proxmoxUrl || null;
        const previousToken = settings?.apiToken || null;
        let sshDefaultUser = '';
        let sshDefaultKeyPath = '';
        let sshSelectedDefaultKeyId = '';
        let sshKeyCatalog = [];
        let sshHostOverrides = {};
        let sshUserOverrides = {};
        let sshHostDefaults = {};

        try {
            const sshSettings = getInlineSshSettingsFromInputs();
            sshDefaultUser = sshSettings.sshDefaultUser;
            sshDefaultKeyPath = sshSettings.sshDefaultKeyPath;
            sshSelectedDefaultKeyId = sshSettings.sshSelectedDefaultKeyId;
            sshKeyCatalog = sshSettings.sshKeyCatalog;
            sshHostOverrides = sshSettings.sshHostOverrides;
            sshUserOverrides = sshSettings.sshUserOverrides;
            sshHostDefaults = sshSettings.sshHostDefaults;
        } catch (error) {
            setInlineSettingsStatus(`SSH settings error: ${error.message || 'Invalid SSH settings.'}`, 'error');
            return;
        }

        if (!normalized.ok || !user || !tokenId || !secret) {
            setInlineSettingsStatus(normalized.ok ? 'Please fill in all fields.' : normalized.error, 'error');
            return;
        }

        const payload = {
            proxmoxUrl: normalized.url,
            apiUser: user,
            apiTokenId: tokenId,
            apiSecret: secret,
            apiToken: `${user}!${tokenId}=${secret}`,
            theme: inlineThemeSelect.value,
            themePreset: normalizeThemePreset(settings.themePreset, DEFAULT_SETTINGS.themePreset),
            uiScale: normalizeUiScale(inlineUiScaleSlider?.value, DEFAULT_SETTINGS.uiScale),
            consoleTabMode: inlineTabModeSelect.value,
            sshDefaultUser,
            sshDefaultKeyPath,
            sshSelectedDefaultKeyId,
            sshKeyCatalog,
            sshHostOverrides,
            sshUserOverrides,
            sshHostDefaults,
            defaultActionClickMode: inlineDefaultActionClickModeSelect.value === 'floating' ? 'floating' : 'sidepanel',
            communityScriptsCacheTtlHours: Math.max(1, Math.min(168, Number(inlineScriptsCacheTtlInput?.value || 12))),
            defaultScriptNode: inlineDefaultScriptNodeInput?.value.trim() || ''
        };

        const configuringFirstCluster = !hasConfiguredCluster();
        if (configuringFirstCluster) {
            try {
                await probeClusterConnection(payload.proxmoxUrl, payload.apiToken, normalized.originPattern);
            } catch (error) {
                setInlineSettingsStatus(`Connection failed: ${describeConnectionError(error)}`, 'error');
                return;
            }
        }

        await persistActiveClusterPayload(payload);
        settings = { ...settings, ...payload };
        applyTheme(payload.theme);
        applyThemePreset(payload.themePreset);
        applyUiScale(payload.uiScale);
        inlineImportOnlyNoConfigMode = false;
        updateInlineImportOnlyVisibility();
        setInlineSettingsStatus('Settings saved successfully!', 'success');
        noAuthOverlay.classList.add('hidden');
        scriptsPanel?.classList.remove('hidden');
        syncOnboardingSurface();
        syncScriptsStoreSurface();
        if (configuringFirstCluster) {
            await closeInlineSettingsView();
        }
        const connectionChanged = previousUrl !== payload.proxmoxUrl || previousToken !== payload.apiToken;
        if (connectionChanged || configuringFirstCluster) {
            window.location.reload();
            return;
        }
        try {
            await ensureHostPermission(normalized.originPattern);
        } catch (_error) {
            // Permission prompt may be dismissed; save still succeeded.
        }
    });

    inlineTestConnectionBtn.addEventListener('click', async () => {
        resetInlineResetConfirmation();
        const normalized = normalizeAndValidateHttpsUrl(inlineProxmoxUrlInput.value);
        const user = inlineApiUserInput.value.trim();
        const tokenId = inlineApiTokenIdInput.value.trim();
        const secret = inlineApiSecretInput.value.trim();
        let sshDefaultUser = '';
        let sshDefaultKeyPath = '';
        let sshSelectedDefaultKeyId = '';
        let sshKeyCatalog = [];
        let sshHostOverrides = {};
        let sshUserOverrides = {};
        let sshHostDefaults = {};

        try {
            const sshSettings = getInlineSshSettingsFromInputs();
            sshDefaultUser = sshSettings.sshDefaultUser;
            sshDefaultKeyPath = sshSettings.sshDefaultKeyPath;
            sshSelectedDefaultKeyId = sshSettings.sshSelectedDefaultKeyId;
            sshKeyCatalog = sshSettings.sshKeyCatalog;
            sshHostOverrides = sshSettings.sshHostOverrides;
            sshUserOverrides = sshSettings.sshUserOverrides;
            sshHostDefaults = sshSettings.sshHostDefaults;
        } catch (error) {
            setInlineSettingsStatus(`SSH settings error: ${error.message || 'Invalid SSH settings.'}`, 'error');
            return;
        }

        if (!normalized.ok || !user || !tokenId || !secret) {
            setInlineSettingsStatus(normalized.ok ? 'Please fill in all fields to test.' : normalized.error, 'error');
            return;
        }

        setInlineSettingsStatus('Testing connection...', 'info');
        try {
            const permissionGranted = await ensureHostPermission(normalized.originPattern);
            if (!permissionGranted) {
                throw new Error(`Host permission denied for ${normalized.originPattern}`);
            }
            const version = await probeClusterConnection(
                normalized.url,
                `${user}!${tokenId}=${secret}`,
                normalized.originPattern
            );
            setInlineSettingsStatus(`Connection successful! Proxmox Version: ${version.version}`, 'success');
        } catch (error) {
            setInlineSettingsStatus(`Connection failed: ${describeConnectionError(error)}`, 'error');
        }
    });

    inlineResetSettingsBtn.addEventListener('click', async () => {
        if (!pendingInlineResetConfirmation) {
            pendingInlineResetConfirmation = true;
            inlineResetSettingsBtn.textContent = chrome.i18n.getMessage('resetSettingsConfirmAgainLabel') || 'Click again to reset';
            setInlineSettingsStatus(
                chrome.i18n.getMessage('resetSettingsConfirmAgainHint') || 'Click "Reset Settings" again to reset all settings.',
                'info'
            );
            if (pendingInlineResetConfirmTimer) clearTimeout(pendingInlineResetConfirmTimer);
            pendingInlineResetConfirmTimer = setTimeout(() => {
                resetInlineResetConfirmation();
            }, DESTRUCTIVE_CONFIRM_TIMEOUT_MS);
            return;
        }
        resetInlineResetConfirmation();

        const resetResult = await resetToFactoryDefaults();
        clusters = resetResult.clusters;
        activeClusterId = resetResult.activeClusterId;
        activeClusterTabId = resetResult.activeClusterTabId || ALL_CLUSTERS_TAB_ID;
        syncClusterApiClients();
        setActiveClusterContext(activeClusterId);
        await persistClusterContext();
        clearAllScopedUiValues();

        settings = {
            ...settings,
            theme: resetResult.storagePayload.theme,
            themePreset: resetResult.storagePayload.themePreset,
            uiScale: resetResult.storagePayload.uiScale,
            consoleTabMode: resetResult.storagePayload.consoleTabMode,
            defaultActionClickMode: resetResult.storagePayload.defaultActionClickMode,
            communityScriptsCacheTtlHours: resetResult.storagePayload.communityScriptsCacheTtlHours,
            defaultScriptNode: resetResult.storagePayload.defaultScriptNode,
            sshDefaultUser: resetResult.storagePayload.sshDefaultUser,
            sshDefaultKeyPath: resetResult.storagePayload.sshDefaultKeyPath,
            sshSelectedDefaultKeyId: resetResult.storagePayload.sshSelectedDefaultKeyId,
            sshKeyCatalog: resetResult.storagePayload.sshKeyCatalog,
            sshHostOverrides: resetResult.storagePayload.sshHostOverrides,
            sshUserOverrides: resetResult.storagePayload.sshUserOverrides,
            sshHostDefaults: resetResult.storagePayload.sshHostDefaults,
            sshExportFormat: resetResult.storagePayload.sshExportFormat,
            scriptsPanelCollapsed: resetResult.storagePayload.scriptsPanelCollapsed,
            expandDetailsByDefault: resetResult.storagePayload.expandDetailsByDefault,
            favoriteResourceIds: resetResult.storagePayload.favoriteResourceIds,
            autoRefreshIntervalSeconds: resetResult.storagePayload.autoRefreshIntervalSeconds,
            skipPowerConfirmations: resetResult.storagePayload.skipPowerConfirmations,
            groupByNode: resetResult.storagePayload.groupByNode,
            showClusterDashboard: resetResult.storagePayload.showClusterDashboard
        };
        autoRefreshIntervalSeconds = resetResult.storagePayload.autoRefreshIntervalSeconds;
        skipPowerConfirmations = resetResult.storagePayload.skipPowerConfirmations;
        groupByNodeEnabled = resetResult.storagePayload.groupByNode;
        showClusterDashboardEnabled = resetResult.storagePayload.showClusterDashboard;
        clearAutoRefreshTimer();
        clearAllPendingPowerConfirmations();
        displaySettings = { ...FACTORY_DEFAULT_DISPLAY_SETTINGS };
        expandDetailsByDefault = Boolean(resetResult.storagePayload.expandDetailsByDefault);
        favoriteResourceIds = new Set(resetResult.storagePayload.favoriteResourceIds || []);
        activeFilters = {
            types: [...DEFAULT_TYPE_FILTERS],
            statuses: [...DEFAULT_STATUS_FILTERS],
            tag: null
        };
        currentExpandedId = null;
        allResources = [];
        resourcesByClusterId.clear();
        pendingStatusOverrides.clear();

        populateInlineSettingsFields();

        searchInput.value = '';
        updateSearchClearState();
        syncFilterPillsFromState();

        syncDisplaySettingsCheckboxes();
        applyDisplaySettings();
        resourceList.innerHTML = '';
        searchContainer?.classList.add('hidden');
        scriptsPanel?.classList.add('hidden');
        clusterTabs?.classList.add('hidden');
        tagFiltersContainer?.classList.add('hidden');
        tagFiltersSection?.classList.add('hidden');
        noAuthOverlay.classList.remove('hidden');
        loadingOverlay.classList.add('hidden');
        syncOnboardingSurface();
        syncScriptsStoreSurface();
        renderClusterTabs();
        setInlineSettingsStatus(chrome.i18n.getMessage('resetSettingsSuccess') || 'Settings reset to defaults.', 'success');
        await closeInlineSettingsView();
    });

    const DISPLAY_SETTING_KEYS = ['uptime', 'ip', 'os', 'vmid', 'tags'];
    const displaySettingCheckboxes = DISPLAY_SETTING_KEYS.reduce((acc, key) => {
        const element = document.getElementById(`show-${key}`);
        if (element) acc[key] = element;
        return acc;
    }, {});

    async function persistDisplaySettings() {
        await chrome.storage.local.set({ displaySettings });
    }

    async function persistExpandDetailsByDefault() {
        await chrome.storage.local.set({ expandDetailsByDefault });
    }

    function syncDisplaySettingsCheckboxes() {
        DISPLAY_SETTING_KEYS.forEach((setting) => {
            const checkbox = displaySettingCheckboxes[setting];
            if (checkbox) {
                checkbox.checked = Boolean(displaySettings[setting]);
            }
        });
        if (expandDetailsDefaultCheckbox) {
            expandDetailsDefaultCheckbox.checked = expandDetailsByDefault;
        }
        if (showClusterDashboardCheckbox) {
            showClusterDashboardCheckbox.checked = showClusterDashboardEnabled;
        }
        if (groupByNodeCheckbox) {
            groupByNodeCheckbox.checked = groupByNodeEnabled;
        }
        if (skipPowerConfirmationsCheckbox) {
            skipPowerConfirmationsCheckbox.checked = skipPowerConfirmations;
        }
        if (autoRefreshSelect) {
            const allowedValues = new Set(AUTO_REFRESH_ALLOWED.map(String));
            const value = String(autoRefreshIntervalSeconds);
            autoRefreshSelect.value = allowedValues.has(value) ? value : '0';
        }
    }

    // Handle Display Settings Changes
    DISPLAY_SETTING_KEYS.forEach(setting => {
        const checkbox = displaySettingCheckboxes[setting];
        if (!checkbox) return;
        checkbox.addEventListener('change', async () => {
            displaySettings[setting] = checkbox.checked;
            applyDisplaySettings();
            await persistDisplaySettings();
        });
    });

    expandDetailsDefaultCheckbox?.addEventListener('change', async () => {
        expandDetailsByDefault = Boolean(expandDetailsDefaultCheckbox.checked);
        settings.expandDetailsByDefault = expandDetailsByDefault;
        await persistExpandDetailsByDefault();
        filterAndRender();
    });

    showClusterDashboardCheckbox?.addEventListener('change', async () => {
        showClusterDashboardEnabled = Boolean(showClusterDashboardCheckbox.checked);
        settings.showClusterDashboard = showClusterDashboardEnabled;
        await chrome.storage.local.set({ showClusterDashboard: showClusterDashboardEnabled });
        renderClusterDashboard();
    });

    groupByNodeCheckbox?.addEventListener('change', async () => {
        groupByNodeEnabled = Boolean(groupByNodeCheckbox.checked);
        settings.groupByNode = groupByNodeEnabled;
        await chrome.storage.local.set({ groupByNode: groupByNodeEnabled });
        filterAndRender();
    });

    skipPowerConfirmationsCheckbox?.addEventListener('change', async () => {
        skipPowerConfirmations = Boolean(skipPowerConfirmationsCheckbox.checked);
        settings.skipPowerConfirmations = skipPowerConfirmations;
        await chrome.storage.local.set({ skipPowerConfirmations });
        if (skipPowerConfirmations) clearAllPendingPowerConfirmations();
    });

    autoRefreshSelect?.addEventListener('change', async () => {
        const next = normalizeAutoRefreshSeconds(autoRefreshSelect.value, AUTO_REFRESH_DEFAULT);
        autoRefreshIntervalSeconds = next;
        settings.autoRefreshIntervalSeconds = next;
        await chrome.storage.local.set({ autoRefreshIntervalSeconds: next });
        scheduleAutoRefresh();
    });

    function applyDisplaySettings() {
        resourceList.classList.toggle('hide-uptime', !displaySettings.uptime);
        resourceList.classList.toggle('hide-ip', !displaySettings.ip);
        resourceList.classList.toggle('hide-os', !displaySettings.os);
        resourceList.classList.toggle('hide-vmid', !displaySettings.vmid);
        resourceList.classList.toggle('hide-tags', !displaySettings.tags);
    }

    function setScriptsFeedback(message, level = 'info') {
        scriptsFeedback.textContent = message || '';
        if (level === 'error') {
            scriptsFeedback.style.color = 'var(--error)';
        } else if (level === 'success') {
            scriptsFeedback.style.color = 'var(--success)';
        } else {
            scriptsFeedback.style.color = 'var(--text-secondary)';
        }
    }

    function renderScriptNodeOptions(resources) {
        const nodes = resources
            .filter(resource => resource.type === 'node' && resource.node)
            .map(resource => ({
                node: resource.node,
                clusterId: resource.__clusterId || activeClusterId || '',
                clusterName: resource.__clusterName || ''
            }))
            .sort((a, b) => `${a.clusterName} ${a.node}`.localeCompare(`${b.clusterName} ${b.node}`));

        scriptsNodeSelect.innerHTML = '';
        const autoOption = document.createElement('option');
        autoOption.value = '';
        autoOption.textContent = chrome.i18n.getMessage('scriptsNodeAuto') || 'Auto node';
        scriptsNodeSelect.appendChild(autoOption);

        const multiCluster = new Set(nodes.map((entry) => entry.clusterId).filter(Boolean)).size > 1;
        nodes.forEach((entry) => {
            const option = document.createElement('option');
            option.value = `${entry.clusterId}::${entry.node}`;
            option.textContent = multiCluster && entry.clusterName
                ? `${entry.clusterName} / ${entry.node}`
                : entry.node;
            scriptsNodeSelect.appendChild(option);
        });

        const defaultMatch = settings.defaultScriptNode
            ? nodes.find((entry) => entry.node === settings.defaultScriptNode && (!activeClusterId || entry.clusterId === activeClusterId))
                || nodes.find((entry) => entry.node === settings.defaultScriptNode)
            : null;
        scriptsNodeSelect.value = defaultMatch ? `${defaultMatch.clusterId}::${defaultMatch.node}` : '';
    }

    function getFilteredCatalog() {
        const query = scriptsSearchInput.value.toLowerCase().trim();
        return scriptsCatalog.filter(script => {
            const typeMatch = selectedScriptType === 'all'
                ? true
                : selectedScriptType === 'alpine'
                    ? script.uiGroup === 'lxc-alpine'
                    : selectedScriptType === 'tools'
                        ? script.uiType === 'tools-group'
                        : (script.uiType !== 'tools-group' && script.uiType === selectedScriptType);
            if (!typeMatch) return false;
            if (!query) return true;
            const fileName = String(script.scriptPath || '').split('/').pop().toLowerCase();
            const typeLabel = String(script.uiType === 'tools-group' ? 'tools' : (script.uiGroup === 'lxc-alpine' ? 'alpine' : (script.uiType || script.type || ''))).toLowerCase();
            return script.name.toLowerCase().includes(query) ||
                script.slug.toLowerCase().includes(query) ||
                fileName.includes(query) ||
                typeLabel.includes(query) ||
                (script.description || '').toLowerCase().includes(query);
        });
    }

    function normalizeScriptTypeForUi(rawType, toolsGroup) {
        if (toolsGroup) return 'tools-group';
        const value = (rawType || '').toString().trim().toLowerCase();
        if (value === 'ct' || value === 'lxc' || value === 'container') return 'ct';
        if (value === 'vm' || value === 'qemu') return 'vm';
        if (value === 'turnkey') return 'turnkey';
        return 'ct';
    }

    function scriptTypeLabel(type) {
        const keyByType = {
            ct: 'scriptsTypeCt',
            vm: 'scriptsTypeVm',
            turnkey: 'scriptsTypeTurnkey',
            alpine: 'scriptsTypeAlpine',
            tools: 'scriptsTypeTools'
        };
        const message = chrome.i18n.getMessage(keyByType[type] || 'scriptsTypeCt');
        return message || (type || 'ct').toUpperCase();
    }

    function toolsGroupLabel(group) {
        return `TOOLS / ${(group || 'misc').toUpperCase()}`;
    }

    function scriptsGroupLabel(groupKey) {
        if (groupKey === 'lxc-alpine') return 'Alpine-LXC';
        return toolsGroupLabel(groupKey);
    }

    function updateScriptsSearchClearState() {
        if (!scriptsSearchClearBtn) return;
        scriptsSearchClearBtn.classList.toggle('hidden', !scriptsSearchInput.value.trim());
    }

    function resetScriptsSearch() {
        if (!scriptsSearchInput.value) return;
        scriptsSearchInput.value = '';
        updateScriptsSearchClearState();
        renderScriptsList();
        scriptsSearchInput.focus();
    }

    function updateScriptsTypeFilterButtons() {
        if (!scriptsTypeFilters) return;
        scriptsTypeFilters.querySelectorAll('.scripts-type-pill').forEach(button => {
            button.classList.toggle('active', button.dataset.scriptType === selectedScriptType);
        });
    }

    function renderGuideSection(title, content) {
        if (!content) return '';
        return `<section class="scripts-guide-section"><h4>${escapeHtml(title)}</h4><p>${escapeHtml(content)}</p></section>`;
    }

    function renderGuideDetailsSection(title, details) {
        const labelByKey = {
            version: 'Version',
            category: 'Category',
            website: 'Website',
            docs: 'Docs',
            config: 'Config',
            port: 'Port',
            runsIn: 'Runs in',
            updated: 'Updated'
        };
        const entries = Object.entries(details || {}).filter(([, value]) => value);
        if (!entries.length) return '';
        const items = entries
            .map(([key, value]) => {
                const label = labelByKey[key] || key;
                return `<li class="guide-details-item"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></li>`;
            })
            .join('');
        return `<section class="scripts-guide-section"><h4>${escapeHtml(title)}</h4><ul class="guide-details-list">${items}</ul></section>`;
    }

    function renderGuideInstallMethodsSection(title, methods) {
        const rows = Array.isArray(methods) ? methods.filter(method => method && method.name) : [];
        if (!rows.length) return '';
        const cards = rows.map(method => {
            const chips = [
                method.os ? `<span>${escapeHtml(method.os)}</span>` : '',
                method.cpu ? `<span>CPU ${escapeHtml(method.cpu)}</span>` : '',
                method.ram ? `<span>RAM ${escapeHtml(method.ram)}</span>` : '',
                method.hdd ? `<span>HDD ${escapeHtml(method.hdd)}</span>` : ''
            ].filter(Boolean).join('');
            return `<article class="guide-method-card"><h5>${escapeHtml(method.name)}</h5><div class="guide-method-meta">${chips}</div></article>`;
        }).join('');
        return `<section class="scripts-guide-section"><h4>${escapeHtml(title)}</h4><div class="guide-methods">${cards}</div></section>`;
    }

    function closeGuideModal() {
        scriptsGuideModal.classList.add('hidden');
    }

    function openGuideModal() {
        scriptsGuideModal.classList.remove('hidden');
    }

    async function showScriptGuide(script) {
        if (!script) return;
        openGuideModal();
        const fallbackTitle = script.name || script.slug || (chrome.i18n.getMessage('scriptsGuideTitleFallback') || 'Script Guide');
        scriptsGuideTitle.textContent = fallbackTitle;
        scriptsGuideBody.innerHTML = `<p>${chrome.i18n.getMessage('scriptsGuideLoading') || 'Loading guide...'}</p>`;
        const guideSlug = script.guideSlug || script.slug;
        currentGuidePageUrl = `https://community-scripts.org/scripts/${encodeURIComponent(guideSlug)}`;
        scriptsGuideOpenPage.disabled = false;

        try {
            const guide = await getCommunityScriptGuide(guideSlug, { ttlHours: settings.communityScriptsCacheTtlHours || 12 });
            scriptsGuideTitle.textContent = script.name || guide.slug || fallbackTitle;
            currentGuidePageUrl = guide.pageUrl || currentGuidePageUrl;
            const parts = [
                renderGuideSection(chrome.i18n.getMessage('scriptsGuideAboutLabel') || 'About', guide.about),
                renderGuideSection(chrome.i18n.getMessage('scriptsGuideNotesLabel') || 'Notes', guide.notes),
                renderGuideSection(chrome.i18n.getMessage('scriptsGuideInstallLabel') || 'Install', guide.installCommand),
                renderGuideDetailsSection(chrome.i18n.getMessage('scriptsGuideDetailsLabel') || 'Details', guide.details),
                renderGuideInstallMethodsSection(chrome.i18n.getMessage('scriptsGuideInstallMethodsLabel') || 'Install Methods', guide.installMethods)
            ].filter(Boolean);
            if (!parts.length) {
                scriptsGuideBody.innerHTML = `<p>${chrome.i18n.getMessage('scriptsGuideFailed') || 'Guide content is currently unavailable. You can open the full page.'}</p>`;
            } else {
                scriptsGuideBody.innerHTML = parts.join('');
            }
        } catch (_error) {
            scriptsGuideBody.innerHTML = `<p>${chrome.i18n.getMessage('scriptsGuideFailed') || 'Guide content is currently unavailable. You can open the full page.'}</p>`;
        }
    }

    let scriptStageToken = 0;
    let scriptStageRevealed = false;
    let scriptStagePage = null;
    let scriptStagePageSlug = '';

    function syncScriptsInstallButton() {
        if (!scriptsInstallBtn) return;
        scriptsInstallBtn.disabled = selectedScriptSlugs.size === 0;
    }

    const SELECTED_SCRIPT_SLUG_KEY = 'selectedScriptSlug';

    async function persistSelectedScriptSlug() {
        const slug = [...selectedScriptSlugs][0] || '';
        if (slug) {
            await chrome.storage.local.set({ [SELECTED_SCRIPT_SLUG_KEY]: slug });
            return;
        }
        await chrome.storage.local.remove(SELECTED_SCRIPT_SLUG_KEY);
    }

    async function restoreSelectedScriptSlug() {
        if (selectedScriptSlugs.size) return;
        const stored = await chrome.storage.local.get([SELECTED_SCRIPT_SLUG_KEY]);
        const slug = String(stored[SELECTED_SCRIPT_SLUG_KEY] || '').trim();
        if (slug && scriptsCatalog.some((script) => script.slug === slug)) {
            selectedScriptSlugs = new Set([slug]);
        }
    }

    function clearScriptSelection() {
        selectedScriptSlugs = new Set();
        scriptStageRevealed = false;
        scriptStagePage = null;
        scriptStagePageSlug = '';
        syncScriptsInstallButton();
        persistSelectedScriptSlug().catch(() => {});
    }

    function scriptFileName(script) {
        return String(script?.scriptPath || script?.slug || '').split('/').pop() || String(script?.slug || '');
    }

    function scriptRailType(script) {
        if (script?.uiGroup === 'lxc-alpine') return scriptTypeLabel('alpine');
        if (script?.uiType === 'tools-group' || script?.toolsGroup) return scriptTypeLabel('tools');
        return scriptTypeLabel(script?.uiType || script?.type || 'ct');
    }

    function bindScriptStageChrome() {
        scriptsStage.querySelector('#scripts-stage-close')?.addEventListener('click', () => {
            clearScriptSelection();
            renderScriptsList();
        });
        scriptsStage.querySelector('#scripts-credentials-reveal')?.addEventListener('click', () => {
            scriptStageRevealed = !scriptStageRevealed;
            renderScriptStage();
        });
    }

    function renderScriptStageDetails(script, page, command) {
        const fileName = scriptFileName(script);
        const missing = !page?.matched;
        const title = !missing && page.name ? page.name : fileName;
        const credentials = missing ? { user: '', password: '' } : (page.credentials || { user: '', password: '' });
        const secretText = credentials.password
            ? (scriptStageRevealed ? credentials.password : '••••••••')
            : '';
        const badges = missing ? [] : (page.badges || []);
        const resources = missing ? [] : (page.resources || []);
        const screenshots = missing ? [] : (page.screenshots || []);
        const resourceHtml = resources.map((entry) => {
            const bits = [
                entry.os ? `${chrome.i18n.getMessage('scriptsStageOs') || 'OS'} ${entry.os}` : '',
                entry.cpu ? `${chrome.i18n.getMessage('scriptsStageCpu') || 'CPU'} ${entry.cpu}` : '',
                entry.ram ? `${chrome.i18n.getMessage('scriptsStageRam') || 'RAM'} ${entry.ram}` : '',
                entry.disk ? `${chrome.i18n.getMessage('scriptsStageDisk') || 'Disk'} ${entry.disk}` : ''
            ].filter(Boolean);
            return bits.length ? `<p class="scripts-stage-meta">${escapeHtml(bits.join(' · '))}</p>` : '';
        }).join('');
        scriptsStage.innerHTML = `
            <div class="scripts-stage-head">
                <strong>${escapeHtml(title)}</strong>
                <button type="button" id="scripts-stage-close" class="scripts-btn ghost">${chrome.i18n.getMessage('scriptsStageClose') || 'Close'}</button>
            </div>
            <p class="scripts-stage-meta">${escapeHtml(script.scriptPath || fileName)} · ${escapeHtml(scriptRailType(script))}${!missing && page.category ? ` · ${escapeHtml(page.category)}` : ''}</p>
            ${badges.length ? `<div class="scripts-stage-badges">${badges.map((badge) => `<span>${escapeHtml(badge)}</span>`).join('')}</div>` : ''}
            ${missing ? `<p class="scripts-stage-missing">${chrome.i18n.getMessage('scriptsStageMissing') || 'Details are missing. The tree entry stays, and the command comes from the tree.'}</p>` : ''}
            ${!missing && (page.logoUrl || page.about) ? `<div class="scripts-stage-about">${page.logoUrl ? `<img class="scripts-stage-logo" src="${escapeHtml(page.logoUrl)}" alt="">` : ''}${page.about ? `<p>${escapeHtml(page.about)}</p>` : ''}</div>` : ''}
            ${screenshots.length ? `<div class="scripts-stage-shots">${screenshots.map((url) => `<img src="${escapeHtml(url)}" alt="">`).join('')}</div>` : ''}
            ${!missing && page.architecture ? `<p class="scripts-stage-meta">${escapeHtml(chrome.i18n.getMessage('scriptsStageArch') || 'Architecture')} ${escapeHtml(page.architecture)}</p>` : ''}
            ${resourceHtml}
            ${!missing && page.website ? `<p class="scripts-stage-meta">${escapeHtml(chrome.i18n.getMessage('scriptsStageWebsite') || 'Website')} ${escapeHtml(page.website)}</p>` : ''}
            ${!missing && page.updateNote ? `<p class="scripts-stage-meta">${escapeHtml(page.updateNote)}</p>` : ''}
            ${!missing && (credentials.user || credentials.password) ? `<div class="scripts-stage-secret"><span>${escapeHtml(chrome.i18n.getMessage('scriptsStageCredentials') || 'Start credentials')} ${escapeHtml(credentials.user || '')}${credentials.password ? ' / ' : ''}</span>${credentials.password ? `<strong id="scripts-credentials-value">${escapeHtml(secretText)}</strong> <button type="button" id="scripts-credentials-reveal" class="scripts-btn ghost">${scriptStageRevealed ? (chrome.i18n.getMessage('scriptsStageHide') || 'Hide') : (chrome.i18n.getMessage('scriptsStageReveal') || 'Reveal')}</button>` : ''}</div>` : ''}
            ${!missing && !credentials.user && !credentials.password ? `<p class="scripts-stage-meta">${escapeHtml(chrome.i18n.getMessage('scriptsStageNoCredentials') || 'No start credentials on the page.')}</p>` : ''}
            ${script.installUrl ? `<p class="scripts-stage-meta">${escapeHtml(script.installUrl)}</p>` : ''}
            ${command ? `<code class="scripts-stage-command">${escapeHtml(command)}</code>` : ''}
        `;
        bindScriptStageChrome();
    }

    async function renderScriptStage() {
        if (!scriptsStage) return;
        const slug = [...selectedScriptSlugs][0];
        const script = scriptsCatalog.find((entry) => entry.slug === slug);
        syncScriptsInstallButton();
        if (!script) {
            scriptsStage.innerHTML = `<p class="scripts-stage-empty">${chrome.i18n.getMessage('scriptsStageEmpty') || 'No script selected. Assisted Install stays locked.'}</p>`;
            return;
        }

        let command = '';
        try {
            command = buildInstallCommandForScript(script);
        } catch (_error) {
            command = '';
        }

        if (scriptStagePage && scriptStagePageSlug === script.slug) {
            renderScriptStageDetails(script, scriptStagePage, command);
            return;
        }

        const token = ++scriptStageToken;
        const fileName = scriptFileName(script);
        scriptsStage.innerHTML = `
            <div class="scripts-stage-head">
                <strong>${escapeHtml(fileName)}</strong>
                <button type="button" id="scripts-stage-close" class="scripts-btn ghost">${chrome.i18n.getMessage('scriptsStageClose') || 'Close'}</button>
            </div>
            <p class="scripts-stage-meta">${escapeHtml(script.scriptPath || '')} · ${escapeHtml(scriptRailType(script))}</p>
            <p>${chrome.i18n.getMessage('scriptsStageLoading') || 'Loading page...'}</p>
            ${command ? `<code class="scripts-stage-command">${escapeHtml(command)}</code>` : ''}
        `;
        bindScriptStageChrome();

        const page = await loadScriptStorePage(script, { ttlHours: settings.communityScriptsCacheTtlHours || 12 });
        if (token !== scriptStageToken || ![...selectedScriptSlugs].includes(script.slug)) return;
        scriptStagePage = page;
        scriptStagePageSlug = script.slug;
        renderScriptStageDetails(script, page, command);
    }

    function renderScriptsList() {
        const filtered = getFilteredCatalog();
        if (selectedScriptSlugs.size && !filtered.some((script) => selectedScriptSlugs.has(script.slug))) {
            clearScriptSelection();
        }
        scriptsList.innerHTML = '';
        if (!filtered.length) {
            const empty = document.createElement('div');
            empty.className = 'script-row';
            empty.textContent = chrome.i18n.getMessage('scriptsNoResults') || 'No matching scripts.';
            scriptsList.appendChild(empty);
            renderScriptStage();
            return;
        }

        filtered.forEach((script) => {
            const row = document.createElement('button');
            row.type = 'button';
            row.className = 'script-row';
            row.id = `script-${script.slug}`;
            row.setAttribute('aria-current', selectedScriptSlugs.has(script.slug) ? 'true' : 'false');

            const file = document.createElement('span');
            file.className = 'script-file';
            file.textContent = scriptFileName(script);

            const badge = document.createElement('span');
            badge.className = `script-type-badge type-${script.uiGroup === 'lxc-alpine' ? 'alpine' : (script.uiType === 'tools-group' ? 'tools' : script.uiType)}`;
            badge.textContent = scriptRailType(script);

            row.appendChild(file);
            row.appendChild(badge);
            row.addEventListener('click', () => {
                selectedScriptSlugs = new Set([script.slug]);
                scriptStageRevealed = false;
                if (scriptStagePageSlug !== script.slug) {
                    scriptStagePage = null;
                    scriptStagePageSlug = '';
                }
                persistSelectedScriptSlug().catch(() => {});
                renderScriptsList();
            });
            scriptsList.appendChild(row);
        });
        renderScriptStage();
    }

    async function loadScriptsCatalog(forceRefresh = false) {
        setScriptsFeedback(chrome.i18n.getMessage('scriptsLoading') || 'Loading script catalog...');
        try {
            const ttlHours = Number(settings.communityScriptsCacheTtlHours || 12);
            const result = await getCommunityScriptsCatalog({ forceRefresh, ttlHours });
            scriptsCatalog = result.scripts
                .map(script => ({
                    ...script,
                    description: (script.description || '').trim(),
                    toolsGroup: (script.toolsGroup || '').toString().toLowerCase(),
                    uiGroup: (script.uiGroup || '').toString().toLowerCase(),
                    uiType: normalizeScriptTypeForUi(script.type, script.toolsGroup)
                }))
                .sort((a, b) => a.name.localeCompare(b.name));

            await restoreSelectedScriptSlug();
            renderScriptsList();
            if (result.source === 'github') {
                const suffix = chrome.i18n.getMessage('scriptsLoadedGithubSuffix') || 'scripts loaded from GitHub';
                setScriptsFeedback(`${scriptsCatalog.length} ${suffix}`, 'success');
            } else if (result.source === 'cache-fallback') {
                const suffix = chrome.i18n.getMessage('scriptsLoadedCacheFallbackSuffix') || 'scripts loaded from cache (GitHub currently unreachable)';
                setScriptsFeedback(`${scriptsCatalog.length} ${suffix}`, 'info');
            } else {
                const suffix = chrome.i18n.getMessage('scriptsLoadedCacheSuffix') || 'scripts loaded from cache';
                setScriptsFeedback(`${scriptsCatalog.length} ${suffix}`, 'success');
            }
        } catch (error) {
            console.error('Community scripts catalog load failed:', error);
            scriptsCatalog = [];
            renderScriptsList();
            const fallbackText = chrome.i18n.getMessage('scriptsLoadActionHint') ||
                'Could not load scripts catalog. Check internet access to api.github.com/raw.githubusercontent.com and click Refresh.';
            const detail = error?.message ? ` (${error.message})` : '';
            setScriptsFeedback(`${fallbackText}${detail}`, 'error');
        }
    }

    async function getSelectedScriptRecords() {
        const selected = [];
        for (const slug of selectedScriptSlugs) {
            const fromCatalog = scriptsCatalog.find(script => script.slug === slug);
            let details = scriptDetailsCache.get(slug);
            if (!details) {
                try {
                    details = await getCommunityScriptDetails(slug, { ttlHours: settings.communityScriptsCacheTtlHours || 12 });
                    scriptDetailsCache.set(slug, details);
                } catch (error) {
                    console.error(`Failed to load details for ${slug}:`, error);
                }
            }
            selected.push({
                ...fromCatalog,
                ...details
            });
        }
        return selected;
    }

    function getTargetNodeContext() {
        const selected = scriptsNodeSelect.value || '';
        if (selected.includes('::')) {
            const [clusterId, node] = selected.split('::');
            return {
                node,
                clusterId,
                api: apiClients.get(clusterId) || null
            };
        }
        const preferredNode = settings.defaultScriptNode || '';
        const nodeResources = allResources.filter((resource) => resource.type === 'node');
        const match = (preferredNode && nodeResources.find((resource) => resource.node === preferredNode && resource.__clusterId === activeClusterId))
            || (preferredNode && nodeResources.find((resource) => resource.node === preferredNode))
            || nodeResources.find((resource) => resource.__clusterId === activeClusterId)
            || nodeResources[0];
        if (!match) return { node: '', clusterId: activeClusterId, api };
        return {
            node: match.node,
            clusterId: match.__clusterId || activeClusterId,
            api: apiClients.get(match.__clusterId) || api
        };
    }

    function getTargetNodeName() {
        return getTargetNodeContext().node;
    }

    function syncClusterApiClients() {
        apiClients.clear();
        getEnabledClusters().forEach((cluster) => {
            if (!cluster.proxmoxUrl || !cluster.apiToken) return;
            apiClients.set(cluster.id, new ProxmoxAPI(cluster.proxmoxUrl, cluster.apiToken, cluster.failoverUrls || []));
        });
    }

    function setGlobalSettingsFromStore(stored) {
        const savedFavoriteResourceIds = Array.isArray(stored.favoriteResourceIds)
            ? stored.favoriteResourceIds.filter((id) => typeof id === 'string' && id.trim())
            : [];
        const sshDefaultUser = normalizeSshUser(stored.sshDefaultUser || DEFAULT_SETTINGS.sshDefaultUser);
        const sshDefaultKeyPath = normalizeSshKeyPath(stored.sshDefaultKeyPath || DEFAULT_SETTINGS.sshDefaultKeyPath);
        const sshHostOverrides = mergeHostOverridesWithLegacy(
            stored.sshHostOverrides || DEFAULT_SETTINGS.sshHostOverrides,
            stored.sshUserOverrides || {}
        );
        const legacyKeyPaths = collectInlineLegacyKeyPaths(sshDefaultKeyPath, sshHostOverrides);
        const sshKeyCatalog = normalizeSshKeyCatalog(stored.sshKeyCatalog || DEFAULT_SETTINGS.sshKeyCatalog);
        const mergedCatalog = buildMergedSshKeyCatalog(sshKeyCatalog, legacyKeyPaths);
        const sshSelectedDefaultKeyId = String(stored.sshSelectedDefaultKeyId || '').trim()
            || findSshKeyIdByPath(mergedCatalog, sshDefaultKeyPath);
        const sshUserOverrides = {};
        Object.entries(sshHostOverrides).forEach(([alias, override]) => {
            if (!override?.user) return;
            sshUserOverrides[alias] = override.user;
        });
        const sshHostDefaults = normalizeSshHostDefaults(stored.sshHostDefaults || DEFAULT_SETTINGS.sshHostDefaults);
        favoriteResourceIds = new Set(savedFavoriteResourceIds);
        expandDetailsByDefault = Boolean(stored.expandDetailsByDefault);
        settings = {
            ...stored,
            theme: stored.theme || DEFAULT_SETTINGS.theme,
            themePreset: normalizeThemePreset(stored.themePreset, DEFAULT_SETTINGS.themePreset),
            uiScale: normalizeUiScale(stored.uiScale, DEFAULT_SETTINGS.uiScale),
            consoleTabMode: stored.consoleTabMode || DEFAULT_SETTINGS.consoleTabMode,
            sshDefaultUser,
            sshDefaultKeyPath,
            sshSelectedDefaultKeyId,
            sshKeyCatalog,
            sshHostOverrides,
            sshUserOverrides,
            sshHostDefaults,
            sshExportFormat: normalizeSshExportFormat(stored.sshExportFormat || DEFAULT_SETTINGS.sshExportFormat),
            defaultActionClickMode: stored.defaultActionClickMode || DEFAULT_SETTINGS.defaultActionClickMode,
            favoriteResourceIds: savedFavoriteResourceIds,
            expandDetailsByDefault
        };
    }

    function setActiveClusterContext(clusterId) {
        if (clusterId && clusters[clusterId]) {
            activeClusterId = clusterId;
        } else if (!activeClusterId || !clusters[activeClusterId]) {
            activeClusterId = getEnabledClusters()[0]?.id || null;
        }
        const cluster = activeClusterId ? clusters[activeClusterId] : null;
        settings = {
            ...settings,
            proxmoxUrl: cluster?.proxmoxUrl || '',
            apiUser: cluster?.apiUser || DEFAULT_SETTINGS.apiUser,
            apiTokenId: cluster?.apiTokenId || DEFAULT_SETTINGS.apiTokenId,
            apiSecret: cluster?.apiSecret || '',
            apiToken: cluster?.apiToken || '',
            failoverUrls: cluster?.failoverUrls || []
        };
    }

    async function persistClusterContext() {
        await chrome.storage.local.set({
            activeClusterId,
            activeClusterTabId
        });
    }

    function renderClusterTabs() {
        if (!clusterTabs) return;
        const enabledClusters = getEnabledClusters();
        clusterTabs.innerHTML = '';
        if (!enabledClusters.length) {
            updateClusterTabsVisibility();
            return;
        }

        const favoritesTab = document.createElement('button');
        favoritesTab.type = 'button';
        favoritesTab.className = `cluster-tab favorites-tab ${activeClusterTabId === FAVORITES_TAB_ID ? 'active' : ''}`;
        favoritesTab.dataset.clusterTab = FAVORITES_TAB_ID;
        favoritesTab.innerHTML = `
            <span class="cluster-tab-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="12" height="12" focusable="false">
                    <path fill="currentColor" d="M12,17.27L18.18,21L16.54,13.97L22,9.24L14.81,8.63L12,2L9.19,8.63L2,9.24L7.46,13.97L5.82,21L12,17.27Z"/>
                </svg>
            </span>
            <span>Favorites</span>
        `;
        clusterTabs.appendChild(favoritesTab);

        const allTab = document.createElement('button');
        allTab.type = 'button';
        allTab.className = `cluster-tab ${activeClusterTabId === ALL_CLUSTERS_TAB_ID ? 'active' : ''} all-clusters`;
        allTab.dataset.clusterTab = ALL_CLUSTERS_TAB_ID;
        allTab.innerHTML = `
            <span class="cluster-tab-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="12" height="12" focusable="false">
                    <path fill="currentColor" d="M12,2L2,7L12,12L22,7L12,2M2,17L12,22L22,17V12L12,17L2,12V17Z"/>
                </svg>
            </span>
            <span>All Clusters</span>
        `;
        clusterTabs.appendChild(allTab);

        const multiTab = activeClusterTabId === ALL_CLUSTERS_TAB_ID || activeClusterTabId === FAVORITES_TAB_ID;
        if (clusterLoadErrors.size > 0 && multiTab) {
            const hintParts = [];
            clusterLoadErrors.forEach((entry, id) => {
                const name = clusters[id]?.name || id;
                hintParts.push(`${name}: ${entry.message}`);
            });
            allTab.title = hintParts.join('; ');
        } else {
            allTab.removeAttribute('title');
        }

        enabledClusters.forEach((cluster) => {
            const tab = document.createElement('button');
            tab.type = 'button';
            const err = clusterLoadErrors.get(cluster.id);
            tab.className = `cluster-tab ${activeClusterTabId === cluster.id ? 'active' : ''}${err ? ' cluster-tab--load-error' : ''}`;
            tab.dataset.clusterTab = cluster.id;
            tab.dataset.clusterColor = getClusterColorToken(cluster.id);
            tab.title = err ? `${cluster.name}: ${err.message}` : cluster.name;
            const statusDot = document.createElement('span');
            statusDot.className = 'cluster-status-dot';
            const nameSpan = document.createElement('span');
            nameSpan.textContent = cluster.name;
            tab.appendChild(statusDot);
            tab.appendChild(nameSpan);
            clusterTabs.appendChild(tab);
        });
        updateClusterFetchBanner();
        updateClusterTabsVisibility();
    }

    async function setActiveClusterTab(nextTabId) {
        const enabledClusterIds = new Set(getEnabledClusters().map((cluster) => cluster.id));
        const isSpecialTab = nextTabId === ALL_CLUSTERS_TAB_ID || nextTabId === FAVORITES_TAB_ID;
        if (!isSpecialTab && !enabledClusterIds.has(nextTabId)) {
            nextTabId = activeClusterId || ALL_CLUSTERS_TAB_ID;
        }
        clearAllPendingPowerConfirmations();
        activeClusterTabId = nextTabId || ALL_CLUSTERS_TAB_ID;
        if (activeClusterTabId !== ALL_CLUSTERS_TAB_ID && activeClusterTabId !== FAVORITES_TAB_ID) {
            activeClusterId = activeClusterTabId;
        }
        hideSessionBanner();
        setActiveClusterContext(activeClusterId);
        api = activeClusterId ? apiClients.get(activeClusterId) || null : null;
        currentExpandedId = readScopedUiValue('lastActiveResource', '') || null;
        const savedSearch = readScopedUiValue('lastSearchQuery', '');
        searchInput.value = savedSearch;
        updateSearchClearState();
        const savedFilters = readScopedUiValue('lastFilters', '');
        if (savedFilters) {
            try {
                activeFilters = normalizeActiveFilters(JSON.parse(savedFilters));
            } catch (_error) {
                activeFilters = normalizeActiveFilters(null);
            }
        } else {
            activeFilters = normalizeActiveFilters(null);
        }
        syncFilterPillsFromState();
        clusterLoadErrors.clear();
        renderClusterTabs();
        await persistClusterContext();
        await fetchAndRender(true);
        searchInput.focus();
    }

    clusterTabs?.addEventListener('click', async (event) => {
        const tab = event.target.closest('[data-cluster-tab]');
        if (!tab) return;
        const nextTabId = tab.dataset.clusterTab;
        if (!nextTabId || nextTabId === activeClusterTabId) return;
        await setActiveClusterTab(nextTabId);
    });

    // Load saved settings
    const migration = await migrateSettingsForward();
    if (!migration.ok) {
        console.error('Settings migration failed:', migration.error);
    }
    const stored = await chrome.storage.local.get([
        'theme',
        'themePreset',
        'uiScale',
        'displaySettings',
        'consoleTabMode',
        'communityScriptsCacheTtlHours',
        'defaultScriptNode',
        'sshDefaultUser',
        'sshDefaultKeyPath',
        'sshSelectedDefaultKeyId',
        'sshKeyCatalog',
        'sshHostOverrides',
        'sshUserOverrides',
        'sshHostDefaults',
        'sshExportFormat',
        'defaultActionClickMode',
        'scriptsPanelCollapsed',
        'expandDetailsByDefault',
        'favoriteResourceIds',
        'activeClusterTabId',
        'autoRefreshIntervalSeconds',
        'skipPowerConfirmations',
        'groupByNode',
        'showClusterDashboard',
        'settingsViewOpen'
    ]);
    setGlobalSettingsFromStore(stored);
    autoRefreshIntervalSeconds = normalizeAutoRefreshSeconds(stored.autoRefreshIntervalSeconds, AUTO_REFRESH_DEFAULT);
    skipPowerConfirmations = Boolean(stored.skipPowerConfirmations);
    groupByNodeEnabled = Boolean(stored.groupByNode);
    showClusterDashboardEnabled = Boolean(stored.showClusterDashboard);
    const clusterState = await getClustersState();
    clusters = clusterState.clusters;
    activeClusterId = clusterState.activeClusterId;
    activeClusterTabId = stored.activeClusterTabId || activeClusterId || ALL_CLUSTERS_TAB_ID;
    syncClusterApiClients();
    setActiveClusterContext(activeClusterId);
    populateInlineSettingsFields();
    
    if (settings.displaySettings) {
        displaySettings = settings.displaySettings;
    }
    syncDisplaySettingsCheckboxes();
    applyDisplaySettings();
    
    if (settings.theme) {
        applyTheme(settings.theme);
    }
    applyThemePreset(settings.themePreset ?? DEFAULT_SETTINGS.themePreset);
    applyUiScale(settings.uiScale ?? DEFAULT_SETTINGS.uiScale);

    const scriptsPanelCollapsedOnStartup = typeof settings.scriptsPanelCollapsed === 'undefined'
        ? true
        : Boolean(settings.scriptsPanelCollapsed);
    if (typeof settings.scriptsPanelCollapsed === 'undefined') {
        chrome.storage.local.set({ scriptsPanelCollapsed: true }).catch(() => {});
    }
    if (scriptsPanelCollapsedOnStartup) {
        scriptsBody.classList.add('hidden');
        scriptsToggleBtn.textContent = chrome.i18n.getMessage('scriptsShow') || 'Show';
    } else {
        scriptsToggleBtn.textContent = chrome.i18n.getMessage('scriptsToggle') || 'Hide';
    }
    if (!hasConfiguredCluster()) {
        searchContainer?.classList.add('hidden');
        scriptsPanel?.classList.add('hidden');
        clusterTabs?.classList.add('hidden');
        loadingOverlay.classList.add('hidden');
        noAuthOverlay.classList.remove('hidden');
        syncOnboardingSurface();
        syncScriptsStoreSurface();
        if (stored.settingsViewOpen) openInlineSettingsView('restore');
        return;
    }

    searchContainer?.classList.remove('hidden');
    scriptsPanel?.classList.remove('hidden');
    syncOnboardingSurface();
    syncScriptsStoreSurface();
    renderClusterTabs();
    if (stored.settingsViewOpen) openInlineSettingsView('restore');
    await persistClusterContext();
    api = activeClusterId ? apiClients.get(activeClusterId) || null : null;

    const getResourceKey = (res) => {
        const clusterKey = res.__clusterId || activeClusterId || 'single';
        return res.vmid ? `${clusterKey}/${res.node}/${res.type}/${res.vmid}` : `${clusterKey}/node/${res.node}`;
    };

    const getFavoriteResourceId = (res) => {
        const clusterSegment = res.__clusterId || activeClusterId || 'cluster';
        return res.vmid ? `vm-${clusterSegment}-${res.vmid}` : `node-${clusterSegment}-${res.node}`;
    };

    const isFavoriteResource = (res) => favoriteResourceIds.has(getFavoriteResourceId(res));

    async function persistFavoriteResourceIds() {
        await chrome.storage.local.set({
            favoriteResourceIds: Array.from(favoriteResourceIds)
        });
    }

    async function pruneFavoriteResourceIds(resources) {
        const existingIds = resources.map((resource) => getFavoriteResourceId(resource));
        const nextFavoriteIds = filterFavoriteIdsByExistingResources(Array.from(favoriteResourceIds), existingIds);
        if (nextFavoriteIds.length === favoriteResourceIds.size) return;
        favoriteResourceIds = new Set(nextFavoriteIds);
        settings.favoriteResourceIds = nextFavoriteIds;
        await persistFavoriteResourceIds();
    }

    scriptsSearchInput.addEventListener('input', () => {
        updateScriptsSearchClearState();
        renderScriptsList();
    });

    scriptsSearchInput.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
            event.preventDefault();
            resetScriptsSearch();
        }
    });

    scriptsSearchClearBtn?.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        resetScriptsSearch();
    });

    scriptsTypeFilters?.addEventListener('click', (event) => {
        const button = event.target.closest('.scripts-type-pill');
        if (!button) return;
        selectedScriptType = button.dataset.scriptType || 'all';
        updateScriptsTypeFilterButtons();
        renderScriptsList();
    });

    scriptsGuideClose?.addEventListener('click', () => {
        closeGuideModal();
    });

    scriptsGuideOpenPage?.addEventListener('click', () => {
        if (!currentGuidePageUrl) return;
        chrome.tabs.create({ url: currentGuidePageUrl });
    });

    scriptsGuideModal?.addEventListener('click', (event) => {
        if (event.target === scriptsGuideModal) {
            closeGuideModal();
        }
    });

    scriptsRefreshBtn.addEventListener('click', () => {
        loadScriptsCatalog(true);
    });

    scriptsToggleBtn.addEventListener('click', async () => {
        const hidden = scriptsBody.classList.toggle('hidden');
        scriptsToggleBtn.textContent = hidden
            ? (chrome.i18n.getMessage('scriptsShow') || 'Show')
            : (chrome.i18n.getMessage('scriptsToggle') || 'Hide');
        await chrome.storage.local.set({ scriptsPanelCollapsed: hidden });
        syncScriptsStoreSurface();
    });

    scriptsInstallBtn.addEventListener('click', async () => {
        if (!selectedScriptSlugs.size) {
            setScriptsFeedback(chrome.i18n.getMessage('scriptsSelectFirst') || 'Please select at least one script.', 'error');
            return;
        }

        try {
            const selectedScripts = await getSelectedScriptRecords();
            const installable = selectedScripts.filter(script => script && script.installUrl);
            if (!installable.length) {
                setScriptsFeedback(chrome.i18n.getMessage('scriptsNoInstallUrl') || 'No install URLs found for selected scripts.', 'error');
                return;
            }

            const command = buildInstallCommandForScripts(installable);
            await navigator.clipboard.writeText(command);

            const target = getTargetNodeContext();
            if (!target.node || !target.api) {
                setScriptsFeedback(chrome.i18n.getMessage('scriptsNoNode') || 'No node available for shell opening.', 'error');
                return;
            }

            setScriptsFeedback(chrome.i18n.getMessage('scriptsCopiedOpening') || 'Commands copied. Opening shell...', 'success');
            const consoleOpenResult = await openConsole(target.node, 'node', null, target.node, target.api, target.clusterId);
            if (!consoleOpenResult?.tabId) {
                setScriptsFeedback(
                    chrome.i18n.getMessage('scriptsCopiedOpenFailed') || 'Commands copied. Could not detect shell tab. Paste manually.',
                    'info'
                );
                return;
            }

            const autoPasteResult = await tryAutoPasteIntoConsoleTab(consoleOpenResult.tabId, command, {
                wasNewTab: Boolean(consoleOpenResult.wasNewTab)
            });
            if (autoPasteResult.ok) {
                setScriptsFeedback(
                    chrome.i18n.getMessage('scriptsCopiedAutoPasted') || 'Commands copied and auto-pasted into shell.',
                    'success'
                );
            } else {
                setScriptsFeedback(
                    chrome.i18n.getMessage('scriptsCopiedPasteFallback') || 'Commands copied. Shell opened. Paste manually if needed.',
                    'info'
                );
            }
        } catch (error) {
            console.error('Script install action failed:', error);
            setScriptsFeedback(error.message || (chrome.i18n.getMessage('scriptsActionFailed') || 'Script action failed.'), 'error');
        }
    });

    function sameUrlSet(a = [], b = []) {
        if (a.length !== b.length) return false;
        const setA = new Set(a);
        return b.every((u) => setA.has(u));
    }

    async function syncFailoverFromResources() {
        let changed = false;
        for (const cluster of getEnabledClusters()) {
            if (!cluster.proxmoxUrl) continue;
            const res = resourcesByClusterId.get(cluster.id);
            if (!res || res.length === 0) continue;
            const uniqueUrls = buildFailoverUrlList(cluster.proxmoxUrl, res);
            if (!uniqueUrls) continue;
            const prev = Array.isArray(cluster.failoverUrls) ? cluster.failoverUrls.map((u) => u.replace(/\/$/, '')) : [];
            if (sameUrlSet(uniqueUrls, prev)) continue;
            clusters[cluster.id] = { ...clusters[cluster.id], failoverUrls: uniqueUrls };
            changed = true;
        }
        if (changed) {
            await saveClustersState(clusters, activeClusterId);
            syncClusterApiClients();
        }
    }

    function resetLoadingOverlayContent() {
        const connecting = chrome.i18n.getMessage('connecting') || 'Connecting to Proxmox...';
        loadingOverlay.innerHTML = `<div class="spinner"></div><p>${escapeHtml(connecting)}</p>`;
    }

    function dismissLoadingErrorOverlayIfPresent() {
        if (!loadingOverlay.dataset.loadError) return;
        delete loadingOverlay.dataset.loadError;
        resetLoadingOverlayContent();
        loadingOverlay.classList.add('hidden');
    }

    function updateClusterFetchBanner() {
        if (!clusterFetchBanner) return;
        const multi = activeClusterTabId === ALL_CLUSTERS_TAB_ID || activeClusterTabId === FAVORITES_TAB_ID;
        if (!multi || clusterLoadErrors.size === 0) {
            clusterFetchBanner.classList.add('hidden');
            clusterFetchBanner.textContent = '';
            return;
        }
        const label = escapeHtml(chrome.i18n.getMessage('clusterPartialLoadWarning') || 'Some clusters could not be refreshed:');
        const parts = [];
        clusterLoadErrors.forEach((entry, id) => {
            const name = escapeHtml(clusters[id]?.name || id);
            const msg = escapeHtml(entry?.message || '');
            parts.push(`<strong>${name}</strong> — ${msg}`);
        });
        clusterFetchBanner.innerHTML = `<span class="cluster-fetch-banner-label">${label}</span>${parts.join(' ')}`;
        clusterFetchBanner.classList.remove('hidden');
    }

    function getActiveClustersForSessionCheck() {
        const isMultiClusterView = activeClusterTabId === ALL_CLUSTERS_TAB_ID || activeClusterTabId === FAVORITES_TAB_ID;
        if (isMultiClusterView) {
            return getEnabledClusters().filter((cluster) => cluster.proxmoxUrl && cluster.apiToken);
        }
        const single = clusters[activeClusterTabId] || clusters[activeClusterId];
        if (!single || !single.proxmoxUrl || !single.apiToken) return [];
        return [single];
    }

    function hideSessionBanner() {
        if (!sessionBanner) return;
        sessionBanner.classList.add('hidden');
        if (sessionBannerHostEl) {
            sessionBannerHostEl.textContent = '';
            sessionBannerHostEl.classList.add('hidden');
        }
        lastSessionBannerLoginUrl = '';
    }

    async function evaluateSessionBanner() {
        if (!sessionBanner) return;
        const targets = getActiveClustersForSessionCheck();
        if (!targets.length) {
            hideSessionBanner();
            return;
        }
        const token = ++sessionBannerCheckToken;

        const checks = await Promise.all(targets.map(async (cluster) => {
            const client = apiClients.get(cluster.id);
            if (!client) return { cluster, ok: true };
            try {
                const ok = await client.checkSession();
                return { cluster, ok: Boolean(ok) };
            } catch (_error) {
                return { cluster, ok: false };
            }
        }));

        if (token !== sessionBannerCheckToken) return;

        const missing = checks.filter((entry) => !entry.ok);
        const visibleMissing = missing.filter((entry) => {
            const url = (entry.cluster.proxmoxUrl || '').trim().replace(/\/$/, '');
            return url && !dismissedSessionBannerUrls.has(url);
        });
        if (visibleMissing.length === 0) {
            hideSessionBanner();
            return;
        }

        const primaryCluster = visibleMissing[0].cluster;
        const primaryUrl = (primaryCluster.proxmoxUrl || '').trim().replace(/\/$/, '');

        const isMultiClusterView = activeClusterTabId === ALL_CLUSTERS_TAB_ID || activeClusterTabId === FAVORITES_TAB_ID;
        if (sessionBannerTextEl) {
            const textKey = isMultiClusterView && missing.length > 1 ? 'sessionBannerTextMulti' : 'sessionBannerText';
            sessionBannerTextEl.textContent = chrome.i18n.getMessage(textKey)
                || sessionBannerTextEl.textContent;
        }
        if (sessionBannerHostEl) {
            const hosts = visibleMissing.map((entry) => {
                try {
                    return new URL(entry.cluster.proxmoxUrl).hostname;
                } catch (_e) {
                    return entry.cluster.proxmoxUrl || '';
                }
            }).filter(Boolean);
            let line = '';
            if (hosts.length === 1) {
                line = chrome.i18n.getMessage('sessionBannerHost', [hosts[0]]) || `Affected host: ${hosts[0]}`;
            } else if (hosts.length > 1) {
                line = chrome.i18n.getMessage('sessionBannerHosts', [hosts.join(', ')]) || `Affected hosts: ${hosts.join(', ')}`;
            }
            if (line) {
                sessionBannerHostEl.textContent = line;
                sessionBannerHostEl.classList.remove('hidden');
            } else {
                sessionBannerHostEl.textContent = '';
                sessionBannerHostEl.classList.add('hidden');
            }
        }

        lastSessionBannerLoginUrl = primaryUrl;
        sessionBanner.classList.remove('hidden');
    }

    if (sessionBannerLoginBtn) {
        sessionBannerLoginBtn.addEventListener('click', () => {
            const url = (lastSessionBannerLoginUrl || '').trim();
            if (!url) return;
            try {
                chrome.tabs.create({ url });
            } catch (_error) {
                window.open(url, '_blank');
            }
        });
    }
    if (sessionBannerDismissBtn) {
        sessionBannerDismissBtn.addEventListener('click', () => {
            if (lastSessionBannerLoginUrl) {
                dismissedSessionBannerUrls.add(lastSessionBannerLoginUrl);
            }
            evaluateSessionBanner();
        });
    }

    function showConnectionErrorOverlay(error) {
        loadingOverlay.dataset.loadError = '1';
        loadingOverlay.classList.remove('hidden');
        const safeMessage = escapeHtml(error && typeof error.message === 'string' ? error.message : error);
        const title = escapeHtml(chrome.i18n.getMessage('connectionFailed') || 'Connection Failed');
        const retryLabel = escapeHtml(chrome.i18n.getMessage('retry') || 'Retry');
        const kind = categorizeConnectionError(error);
        const kindHintKey = {
            network: 'connectionFailedKindNetwork',
            selfsigned: 'connectionFailedKindSelfSigned',
            tls: 'connectionFailedKindTls',
            auth: 'connectionFailedKindAuth',
            timeout: 'connectionFailedKindTimeout',
            'https-only': 'connectionFailedKindHttpsOnly'
        }[kind] || '';
        const kindHint = kindHintKey ? escapeHtml(chrome.i18n.getMessage(kindHintKey) || '') : '';
        const selfSignedHint = (kind === 'selfsigned' || kind === 'tls' || kind === 'network' || kind === 'unknown')
            ? escapeHtml(chrome.i18n.getMessage('connectionFailedSelfSignedHint') || '')
            : '';
        const proxmoxUrlForLink = (
            clusters[activeClusterTabId]?.proxmoxUrl ||
            clusters[activeClusterId]?.proxmoxUrl ||
            settings.proxmoxUrl ||
            ''
        ).replace(/\/$/, '');
        const openLabel = escapeHtml(chrome.i18n.getMessage('connectionOpenProxmoxBtn') || 'Open Proxmox URL');
        loadingOverlay.innerHTML = `
            <div style="color:var(--error); padding: 20px;">
                <p><strong>${title}</strong></p>
                ${kindHint ? `<p style="font-size: 0.78rem; margin: 6px 0 0;">${kindHint}</p>` : ''}
                <p style="font-size: 0.8rem; margin: 10px 0;">${safeMessage}</p>
                ${selfSignedHint ? `<p class="connection-error-hint">${selfSignedHint}</p>` : ''}
                <div class="connection-error-actions">
                    <button id="retry-btn" class="action-btn">${retryLabel}</button>
                    ${proxmoxUrlForLink ? `<button id="open-proxmox-btn" class="action-btn" data-url="${escapeHtml(proxmoxUrlForLink)}">${openLabel}</button>` : ''}
                </div>
            </div>
        `;
        const retryBtn = document.getElementById('retry-btn');
        if (retryBtn) {
            retryBtn.addEventListener('click', () => {
                delete loadingOverlay.dataset.loadError;
                fetchAndRender(true);
            });
        }
        const openProxmoxBtn = document.getElementById('open-proxmox-btn');
        if (openProxmoxBtn) {
            openProxmoxBtn.addEventListener('click', () => {
                const url = openProxmoxBtn.getAttribute('data-url') || '';
                if (url) chrome.tabs.create({ url });
            });
        }
    }

    const fetchAndRender = async (showLoading = false) => {
        let suppressLoadingHide = false;
        let connectionOverlayShown = false;
        if (showLoading) {
            delete loadingOverlay.dataset.loadError;
            resetLoadingOverlayContent();
            loadingOverlay.classList.remove('hidden');
        }
        // Reset the per-session details cache so a refresh re-fetches OS/IP/disks
        // for whichever rows the user expands; filter-only re-renders still hit
        // the cache because they don't go through fetchAndRender.
        detailsFetchedKeys.clear();
        detailsCache.clear();
        try {
            const enabledClusters = getEnabledClusters();
            const previousByCluster = new Map(resourcesByClusterId);
            const isMultiClusterView = activeClusterTabId === ALL_CLUSTERS_TAB_ID || activeClusterTabId === FAVORITES_TAB_ID;
            clusterLoadErrors.clear();
            if (isMultiClusterView) {
                resourcesByClusterId.clear();
            }

            if (isMultiClusterView) {
                const settled = await Promise.allSettled(enabledClusters.map(async (cluster) => {
                    const client = apiClients.get(cluster.id);
                    if (!client) {
                        return { clusterId: cluster.id, tagged: [] };
                    }
                    const resources = await client.getResources();
                    const tagged = resources.map((resource) => ({
                        ...resource,
                        __clusterId: cluster.id,
                        __clusterName: cluster.name
                    }));
                    await attachNodeVersions(tagged, client);
                    return { clusterId: cluster.id, tagged };
                }));

                settled.forEach((result, index) => {
                    const cluster = enabledClusters[index];
                    if (result.status === 'fulfilled') {
                        const { tagged } = result.value;
                        resourcesByClusterId.set(cluster.id, tagged);
                    } else {
                        const err = result.reason;
                        const message = err && typeof err.message === 'string' ? err.message : String(err);
                        clusterLoadErrors.set(cluster.id, { message });
                        const prev = previousByCluster.get(cluster.id);
                        if (prev && prev.length) {
                            resourcesByClusterId.set(cluster.id, prev);
                        } else {
                            resourcesByClusterId.set(cluster.id, []);
                        }
                    }
                });

                allResources = Array.from(resourcesByClusterId.values()).flat();
            } else {
                const cluster = clusters[activeClusterTabId] || clusters[activeClusterId];
                const clusterId = cluster?.id;
                const client = clusterId ? apiClients.get(clusterId) : null;
                if (!client || !clusterId) {
                    allResources = [];
                } else {
                    try {
                        const resources = await client.getResources();
                        allResources = resources.map((resource) => ({
                            ...resource,
                            __clusterId: clusterId,
                            __clusterName: cluster.name
                        }));
                        await attachNodeVersions(allResources, client);
                        resourcesByClusterId.set(clusterId, allResources);
                        api = client;
                    } catch (err) {
                        const message = err && typeof err.message === 'string' ? err.message : String(err);
                        clusterLoadErrors.set(clusterId, { message });
                        const prev = previousByCluster.get(clusterId);
                        allResources = prev && prev.length ? prev : [];
                        if (prev && prev.length) {
                            resourcesByClusterId.set(clusterId, prev);
                        } else {
                            showConnectionErrorOverlay(err);
                            suppressLoadingHide = true;
                            connectionOverlayShown = true;
                        }
                    }
                }
            }

            // Keep optimistic status changes until cluster/resources catches up.
            allResources.forEach(resource => {
                const key = getResourceKey(resource);
                if (!pendingStatusOverrides.has(key)) return;
                const expectedStatus = pendingStatusOverrides.get(key);
                if (resource.status === expectedStatus) {
                    pendingStatusOverrides.delete(key);
                } else {
                    resource.status = expectedStatus;
                }
            });
            // Only prune stale favorites when we have a full cross-cluster dataset.
            // On single-cluster tabs, pruning would incorrectly drop favorites from other clusters.
            if (activeClusterTabId === ALL_CLUSTERS_TAB_ID || activeClusterTabId === FAVORITES_TAB_ID) {
                await pruneFavoriteResourceIds(allResources);
            }

            const tagFilterSource = activeClusterTabId === FAVORITES_TAB_ID
                ? allResources.filter((resource) => isFavoriteResource(resource))
                : allResources;
            renderClusterTabs();
            renderTagFilters(tagFilterSource);
            filterAndRender();
            renderScriptNodeOptions(allResources);
            await syncFailoverFromResources();
            if (!connectionOverlayShown) {
                dismissLoadingErrorOverlayIfPresent();
            }
            evaluateSessionBanner();
        } catch (error) {
            console.error('Proxmox API Error:', error);
            suppressLoadingHide = true;
            if (showLoading) {
                showConnectionErrorOverlay(error);
            }
        } finally {
            if (showLoading && !suppressLoadingHide) {
                delete loadingOverlay.dataset.loadError;
                resetLoadingOverlayContent();
                loadingOverlay.classList.add('hidden');
            }
            scheduleAutoRefresh();
        }
    };

    const refreshUntilSynced = (attempt = 0) => {
        const delays = [3000, 6000, 12000];
        if (attempt >= delays.length || pendingStatusOverrides.size === 0) return;

        setTimeout(async () => {
            await fetchAndRender();
            if (pendingStatusOverrides.size > 0) {
                refreshUntilSynced(attempt + 1);
            }
        }, delays[attempt]);
    };

    loadScriptsCatalog(false);
    updateScriptsSearchClearState();
    updateScriptsTypeFilterButtons();

    // Initial load
    await setActiveClusterTab(activeClusterTabId || activeClusterId || ALL_CLUSTERS_TAB_ID);
    renderTagFilters(allResources);

    async function renderResources(resources) {
        resourceList.innerHTML = '';
        clearAllPendingPowerConfirmations();
        renderClusterDashboard();
        renderBackupJobsPanel();

        // Sort: Nodes first, then Running VMs, then Stopped VMs
        const sorted = resources.filter(r => ['node', 'qemu', 'lxc'].includes(r.type)).sort((a, b) => {
            if (a.type === 'node' && b.type !== 'node') return -1;
            if (a.type !== 'node' && b.type === 'node') return 1;
            if (a.status === 'running' && b.status !== 'running') return -1;
            if (a.status !== 'running' && b.status === 'running') return 1;
            const nameA = a.name || a.vmid || a.node || '';
            const nameB = b.name || b.vmid || b.node || '';
            return nameA.toString().localeCompare(nameB.toString());
        });

        let renderOrder = sorted;
        let groupHeaderInfoByKey = null;
        if (groupByNodeEnabled) {
            const grouped = applyGroupByNode(sorted);
            renderOrder = grouped.ordered;
            groupHeaderInfoByKey = grouped;
        }

        for (const res of renderOrder) {
            if (groupHeaderInfoByKey) {
                const isNode = res.type === 'node';
                const nodeKey = isNode
                    ? `__node__${res.__clusterId || 'cluster'}::${res.node || res.name || ''}`
                    : `${res.__clusterId || 'cluster'}::${res.node || 'unassigned'}`;
                const bucket = groupHeaderInfoByKey.groupedByKey.get(nodeKey);
                if (bucket && bucket.headerInfo && !bucket.headerRendered) {
                    resourceList.appendChild(renderGroupHeader(bucket.headerInfo));
                    bucket.headerRendered = true;
                }
            }
            const resourceApi = apiClients.get(res.__clusterId) || api;
            const clone = template.content.cloneNode(true);
            const item = clone.querySelector('.resource-item');
            if (!item) {
                continue;
            }
            
            // Set unique ID for persistence
            const resId = getFavoriteResourceId(res);
            item.setAttribute('data-id', resId);
            item.classList.add(`type-${res.type}`);

            const itemMain = item.querySelector('.item-main');
            const indicator = item.querySelector('.status-indicator');
            const nameEl = item.querySelector('.name');
            const nameChipsEl = item.querySelector('.name-chips');
            const subtitleEl = item.querySelector('.resource-subtitle');
            const typeNodeEl = item.querySelector('.type-node');
            const nodeIdEl = item.querySelector('.node-id');
            const uptimeEl = item.querySelector('.uptime');
            const osTag = item.querySelector('.tag.os');
            const nodeVersionEl = item.querySelector('.node-version');
            const ipTag = item.querySelector('.tag.ip');
            const novncBtn = item.querySelector('.novnc');
            const spiceBtn = item.querySelector('.spice');
            const sshBtn = item.querySelector('.ssh');
            const shellBtn = item.querySelector('.shell');
            const userTags = item.querySelector('.user-tags');
            const actionsEl = item.querySelector('.actions');

            // Resource Details Elements
            const cpuBar = item.querySelector('.cpu-bar');
            const cpuValue = item.querySelector('.cpu-value');
            const memBar = item.querySelector('.mem-bar');
            const memValue = item.querySelector('.mem-value');
            const diskBar = item.querySelector('.disk-bar');
            const diskValue = item.querySelector('.disk-value');
            const diskRow = item.querySelector('#disk-row');

            const displayName = (
                res.type === 'node'
                    ? (res.node || res.name || 'Node')
                    : (res.name || res.vmid || res.node || '')
            ).toString();
            const isMixedClusterView = activeClusterTabId === ALL_CLUSTERS_TAB_ID || activeClusterTabId === FAVORITES_TAB_ID;
            if (nameEl) {
                nameEl.textContent = displayName;
            }
            if (nameChipsEl && typeNodeEl.parentElement !== nameChipsEl) {
                nameChipsEl.appendChild(typeNodeEl);
            }
            if (subtitleEl && uptimeEl.parentElement !== subtitleEl) {
                subtitleEl.appendChild(uptimeEl);
            }
            typeNodeEl.textContent = res.type.toUpperCase();
            typeNodeEl.classList.add('subtitle-chip', 'subtitle-type');
            typeNodeEl.classList.add(`subtitle-type-${res.type}`);
            typeNodeEl.classList.remove('hidden');

            const showNodeChip = res.type !== 'node';
            let nodeChipEl = null;
            if (showNodeChip) {
                nodeChipEl = document.createElement('span');
                nodeChipEl.className = 'subtitle-chip subtitle-node';
                const nodeNameEl = document.createElement('span');
                nodeNameEl.className = 'row-node-name';
                nodeNameEl.textContent = res.node;
                nodeChipEl.appendChild(nodeNameEl);
                if (subtitleEl && osTag?.parentElement === subtitleEl) {
                    subtitleEl.insertBefore(nodeChipEl, osTag);
                } else {
                    subtitleEl?.appendChild(nodeChipEl);
                }
            }

            if (isMixedClusterView && res.__clusterName) {
                const clusterBadge = document.createElement('span');
                clusterBadge.className = 'cluster-resource-badge';
                clusterBadge.dataset.clusterColor = getClusterColorToken(res.__clusterId);
                clusterBadge.textContent = res.__clusterName;
                if (nodeChipEl) {
                    nodeChipEl.appendChild(clusterBadge);
                } else {
                    const clusterChip = document.createElement('span');
                    clusterChip.className = 'subtitle-chip subtitle-node';
                    clusterChip.textContent = res.__clusterName;
                    if (subtitleEl && osTag?.parentElement === subtitleEl) {
                        subtitleEl.insertBefore(clusterChip, osTag);
                    } else {
                        subtitleEl?.appendChild(clusterChip);
                    }
                }
            }
            if ((res.type === 'qemu' || res.type === 'lxc') && res.vmid) {
                nodeIdEl.textContent = `ID ${res.vmid}`;
                nodeIdEl.classList.add('subtitle-chip', 'subtitle-vmid');
                nodeIdEl.classList.remove('hidden');
                nameChipsEl?.appendChild(nodeIdEl);
            } else {
                nodeIdEl.textContent = '';
                nodeIdEl.classList.add('hidden');
                nameChipsEl?.appendChild(nodeIdEl);
            }

            if (nodeVersionEl) {
                const nodeVersion = res.type === 'node' ? (res.pveVersion || '') : '';
                nodeVersionEl.textContent = nodeVersion;
                nodeVersionEl.classList.toggle('hidden', !nodeVersion);
                if (subtitleEl && nodeVersionEl.parentElement !== subtitleEl) {
                    subtitleEl.insertBefore(nodeVersionEl, uptimeEl);
                } else if (subtitleEl && uptimeEl && nodeVersionEl.nextElementSibling !== uptimeEl) {
                    subtitleEl.insertBefore(nodeVersionEl, uptimeEl);
                }
            }

            if (res.uptime && (res.status === 'running' || res.status === 'online')) {
                uptimeEl.textContent = formatUptime(res.uptime);
                uptimeEl.classList.remove('tag', 'uptime-meta-tag');
                uptimeEl.classList.add('subtitle-chip');
                if (subtitleEl) {
                    if (nodeVersionEl?.parentElement === subtitleEl) {
                        nodeVersionEl.after(uptimeEl);
                    } else if (osTag?.parentElement === subtitleEl) {
                        osTag.after(uptimeEl);
                    } else {
                        subtitleEl.appendChild(uptimeEl);
                    }
                }
                uptimeEl.classList.remove('hidden');
            } else {
                uptimeEl.textContent = '';
                uptimeEl.classList.add('hidden');
                uptimeEl.classList.remove('tag', 'uptime-meta-tag', 'subtitle-chip');
                if (subtitleEl) {
                    subtitleEl.appendChild(uptimeEl);
                } else {
                    nameChipsEl?.appendChild(uptimeEl);
                }
            }
            
            const isRunning = res.status === 'running' || res.status === 'online';
            const isStopped = res.status === 'stopped';
            const statusClass = isRunning ? 'status-running' : (isStopped ? 'status-stopped' : 'status-unknown');
            const statusLabel = isRunning ? 'running' : (isStopped ? 'stopped' : 'unknown');
            indicator.classList.add(statusClass);
            indicator.setAttribute('title', `Status: ${statusLabel}`);
            indicator.setAttribute('aria-label', `Status ${statusLabel}`);

            if (expandDetailsByDefault || currentExpandedId === resId) {
                item.classList.add('expanded');
            }
            itemMain.addEventListener('click', () => {
                const isExpanded = item.classList.contains('expanded');
                // Close others
                document.querySelectorAll('.resource-item.expanded').forEach(el => {
                    if (el !== item) el.classList.remove('expanded');
                });
                item.classList.toggle('expanded');
                currentExpandedId = item.classList.contains('expanded') ? resId : null;
                if (currentExpandedId) {
                    writeScopedUiValue('lastActiveResource', currentExpandedId);
                } else {
                    removeScopedUiValue('lastActiveResource');
                }
            });

            const favoriteBtn = document.createElement('button');
            favoriteBtn.type = 'button';
            favoriteBtn.className = `action-btn favorite-toggle ${favoriteResourceIds.has(resId) ? 'active' : ''}`;
            favoriteBtn.title = favoriteResourceIds.has(resId) ? 'Remove favorite' : 'Add favorite';
            favoriteBtn.textContent = '★';
            favoriteBtn.addEventListener('click', async (event) => {
                event.stopPropagation();
                if (favoriteResourceIds.has(resId)) {
                    favoriteResourceIds.delete(resId);
                } else {
                    favoriteResourceIds.add(resId);
                }
                settings.favoriteResourceIds = Array.from(favoriteResourceIds);
                await persistFavoriteResourceIds();
                const active = favoriteResourceIds.has(resId);
                favoriteBtn.classList.toggle('active', active);
                favoriteBtn.title = active ? 'Remove favorite' : 'Add favorite';
                if (activeClusterTabId === FAVORITES_TAB_ID && !active) {
                    filterAndRender();
                }
            });
            actionsEl?.append(favoriteBtn);

            // Usage Stats (Initial from cluster/resources)
            updateUsageStats(item, res);

            const renderResourceDetails = (details) => {
                if (!details) return;
                res.__details = details;
                if (details.ip) res.ip = details.ip;
                updateUsageStats(item, res);

                if (details.os && res.type !== 'node') {
                    osTag.textContent = details.os;
                    osTag.classList.remove('hidden');
                }
                if (res.type === 'node' && details.os && nodeVersionEl && !res.pveVersion) {
                    res.pveVersion = details.os;
                    nodeVersionEl.textContent = details.os;
                    nodeVersionEl.classList.remove('hidden');
                }
                if (details.ip) {
                    ipTag.textContent = details.ip;
                    ipTag.classList.remove('hidden');

                    const os = (details.os || '').toLowerCase();
                    const linuxDistros = ['linux', 'debian', 'ubuntu', 'alpine', 'centos', 'fedora', 'arch', 'suse', 'proxmox'];
                    const isLinux = linuxDistros.some(d => os.includes(d)) || os.startsWith('l');

                    if (res.type === 'node' || res.type === 'lxc' || isLinux) {
                        sshBtn.classList.remove('hidden');
                        sshBtn.onclick = (e) => {
                            e.stopPropagation();
                            chrome.tabs.create({ url: `ssh://${details.ip}` });
                        };
                    }
                }

                const disksContainer = item.querySelector('#disks-container');
                if (disksContainer) {
                    disksContainer.innerHTML = '';
                    if (details.disks && details.disks.length > 0) {
                        details.disks.forEach(disk => {
                            const diskRow = document.createElement('div');
                            diskRow.className = 'stat-row';
                            const isVM = res.type === 'qemu';
                            const perc = isVM ? 100 : ((disk.used !== null) ? (disk.used / disk.max * 100).toFixed(1) : 0);
                            const usedText = (disk.used !== null && !isVM) ? `${formatBytes(disk.used)} / ` : '';

                            diskRow.innerHTML = `
                                <span class="stat-label">
                                    <svg class="stat-icon" viewBox="0 0 24 24" width="14" height="14"><path fill="currentColor" d="M6,2H18A2,2 0 0,1 20,4V20A2,2 0 0,1 18,22H6A2,2 0 0,1 4,20V4A2,2 0 0,1 6,2M12,4A1,1 0 0,0 11,5A1,1 0 0,0 12,6A1,1 0 0,0 13,5A1,1 0 0,0 12,4M18,20V4H6V20H18M12,18A3,3 0 0,1 9,15A3,3 0 0,1 12,12A3,3 0 0,1 15,15A3,3 0 0,1 12,18M12,14A1,1 0 0,0 11,15A1,1 0 0,0 12,16A1,1 0 0,0 13,15A1,1 0 0,0 12,14Z"/></svg>
                                    ${disk.name}
                                </span>
                                <div class="progress-container">
                                    <div class="progress-bar disk-bar ${isVM ? 'allocated' : ''}" style="width: ${perc}%"></div>
                                </div>
                                <span class="stat-value">${usedText}${formatBytes(disk.max)}</span>
                            `;
                            disksContainer.appendChild(diskRow);
                        });
                    } else if (res.maxdisk) {
                        const diskRow = document.createElement('div');
                        diskRow.className = 'stat-row';
                        const isVM = res.type === 'qemu';
                        const diskPerc = isVM ? 100 : (res.disk / res.maxdisk * 100).toFixed(1);
                        const usedText = !isVM ? `${formatBytes(res.disk)} / ` : '';

                        diskRow.innerHTML = `
                            <span class="stat-label">
                                <svg class="stat-icon" viewBox="0 0 24 24" width="14" height="14"><path fill="currentColor" d="M6,2H18A2,2 0 0,1 20,4V20A2,2 0 0,1 18,22H6A2,2 0 0,1 4,20V4A2,2 0 0,1 6,2M12,4A1,1 0 0,0 11,5A1,1 0 0,0 12,6A1,1 0 0,0 13,5A1,1 0 0,0 12,4M18,20V4H6V20H18M12,18A3,3 0 0,1 9,15A3,3 0 0,1 12,12A3,3 0 0,1 15,15A3,3 0 0,1 12,18M12,14A1,1 0 0,0 11,15A1,1 0 0,0 12,16A1,1 0 0,0 13,15A1,1 0 0,0 12,14Z"/></svg>
                                DISK
                            </span>
                            <div class="progress-container">
                                <div class="progress-bar disk-bar ${isVM ? 'allocated' : ''}" style="width: ${diskPerc}%"></div>
                            </div>
                            <span class="stat-value">${usedText}${formatBytes(res.maxdisk)}</span>
                        `;
                        disksContainer.appendChild(diskRow);
                    }
                }
            };

            let detailsLoaded = false;
            const ensureDetailsLoaded = () => {
                if (detailsLoaded) return;
                if (!resourceApi) return;
                if (!(res.status === 'running' || res.status === 'online' || res.type === 'node')) return;
                const cacheKey = getResourceKey(res);
                const cachedDetails = detailsCache.get(cacheKey) || res.__details;
                if (cachedDetails) {
                    // Suche und Filter bauen die Zeile neu. Die schon geladenen Details bleiben sichtbar.
                    detailsLoaded = true;
                    renderResourceDetails(cachedDetails);
                    return;
                }
                if (detailsFetchedKeys.has(cacheKey)) {
                    return;
                }
                detailsLoaded = true;
                detailsFetchedKeys.add(cacheKey);
                scheduleDetailFetch(() => resourceApi.getResourceDetails(res))
                    .then((details) => {
                        detailsCache.set(cacheKey, details);
                        renderResourceDetails(details);
                    })
                    .catch((err) => {
                        detailsFetchedKeys.delete(cacheKey);
                        detailsLoaded = false;
                        console.error('Details error:', err);
                    });
            };

            // Eagerly fetch details on first render only when the item is currently
            // expanded (default-expand or restored expansion state). Otherwise we
            // wait for the user to click the row to keep large clusters responsive.
            if (item.classList.contains('expanded')) {
                ensureDetailsLoaded();
            } else {
                const observer = new MutationObserver(() => {
                    if (item.classList.contains('expanded')) {
                        ensureDetailsLoaded();
                        observer.disconnect();
                    }
                });
                observer.observe(item, { attributes: true, attributeFilter: ['class'] });
            }

            const tagsContainer = item.querySelector('.user-tags');
            if (res.tags) {
                tagsContainer.innerHTML = '';
                tagsContainer.classList.remove('hidden');
                // Proxmox tags are semicolon-separated
                res.tags.split(';').forEach(tag => {
                    if (!tag) return;
                    const span = document.createElement('span');
                    span.className = 'tag-pill';
                    span.textContent = tag;
                    tagsContainer.appendChild(span);
                });
            }

            // Power Controls
            const powerControls = item.querySelector('.power-controls');
            const btnStart = powerControls?.querySelector('.b-start');
            const btnShutdown = powerControls?.querySelector('.b-shutdown');
            const btnStop = powerControls?.querySelector('.b-stop');
            const btnReboot = powerControls?.querySelector('.b-reboot');
            const btnPause = powerControls?.querySelector('.b-pause');
            const btnResume = powerControls?.querySelector('.b-resume');
            const powerStatus = powerControls?.querySelector('.power-status');
            const hasPowerControls = Boolean(powerControls && btnStart && btnShutdown && btnStop && btnReboot && powerStatus);

            const updatePowerButtons = () => {
                if (!hasPowerControls) return;
                const status = res.status;
                const type = res.type;
                [btnStart, btnShutdown, btnStop, btnReboot, btnPause, btnResume].forEach(b => b && b.classList.add('hidden'));

                if (type === 'node') {
                    btnShutdown.classList.remove('hidden');
                    btnReboot.classList.remove('hidden');
                } else if (type === 'qemu') {
                    if (status === 'stopped') {
                        btnStart.classList.remove('hidden');
                    } else if (status === 'running') {
                        btnShutdown.classList.remove('hidden');
                        btnStop.classList.remove('hidden');
                        btnReboot.classList.remove('hidden');
                        btnPause?.classList.remove('hidden');
                    } else if (status === 'paused' || status === 'suspended') {
                        btnResume?.classList.remove('hidden');
                        btnStop.classList.remove('hidden');
                    }
                } else {
                    if (status === 'stopped') {
                        btnStart.classList.remove('hidden');
                    } else if (status === 'running') {
                        btnShutdown.classList.remove('hidden');
                        btnStop.classList.remove('hidden');
                        btnReboot.classList.remove('hidden');
                    }
                }
            };

            updatePowerButtons();

            const pollStatus = async (targetStatus, maxAttempts = 20) => {
                if (!hasPowerControls) return;
                let attempts = 0;
                const check = async () => {
                    attempts++;
                    try {
                        let currentStatus;
                        if (res.type === 'node') {
                            const data = await resourceApi.getNodeStatus(res.node);
                            // Proxmox nodes report 'online' when up
                            currentStatus = data.status === 'online' ? 'running' : 'stopped';
                        } else {
                            const data = await resourceApi.getResourceStatus(res.node, res.type, res.vmid);
                            currentStatus = data.status;
                        }

                        if (currentStatus === targetStatus || attempts >= maxAttempts) {
                            // Optimistic Update: update local state immediately if reached
                            if (currentStatus === targetStatus) {
                                const expectedStatus = (res.type === 'node' && targetStatus === 'running') ? 'online' : targetStatus;
                                pendingStatusOverrides.set(getResourceKey(res), expectedStatus);
                                res.status = (res.type === 'node' && targetStatus === 'running') ? 'online' : targetStatus;
                                filterAndRender();
                            }
                            powerStatus.textContent = chrome.i18n.getMessage('finalizing') || 'Finalizing...';
                            setTimeout(() => {
                                fetchAndRender().then(() => refreshUntilSynced());
                            }, 2500); // Wait a bit, then keep refreshing until cluster/resources catches up.
                        } else {
                            powerStatus.textContent = `${chrome.i18n.getMessage('actionSent') || 'Action sent!'} (${attempts}/${maxAttempts})`;
                            setTimeout(check, 2000);
                        }
                    } catch (err) {
                        console.error('Polling failed:', err);
                        fetchAndRender();
                    }
                };
                setTimeout(check, 2000);
            };

            const handleAction = async (action) => {
                if (!hasPowerControls) return;
                powerStatus.classList.remove('hidden');
                powerStatus.textContent = chrome.i18n.getMessage('sendingAction') || 'Sending...';
                [btnStart, btnShutdown, btnStop, btnReboot, btnPause, btnResume].forEach(b => {
                    if (b) b.style.pointerEvents = 'none';
                });

                try {
                    if (res.type === 'node') {
                        await resourceApi.nodeAction(res.node, action);
                    } else {
                        await resourceApi.vmAction(res.node, res.type, res.vmid, action);
                    }
                    powerStatus.textContent = chrome.i18n.getMessage('actionSent') || 'Action sent!';
                    
                    // Store the ID to scroll/expand back to it after reload
                    const clusterSegment = res.__clusterId || activeClusterId || 'cluster';
                    const resId = res.vmid ? `vm-${clusterSegment}-${res.vmid}` : `node-${clusterSegment}-${res.node}`;
                    writeScopedUiValue('lastActiveResource', resId);

                    if (action === 'start' || action === 'resume') {
                        pollStatus('running');
                    } else if (action === 'shutdown' || action === 'stop') {
                        pollStatus('stopped');
                    } else if (action === 'pause') {
                        pollStatus('paused');
                    } else {
                        // Reboot or other: wait fixed time
                        setTimeout(() => fetchAndRender(), 4500);
                    }
                } catch (err) {
                    console.error('Action failed:', err);
                    powerStatus.textContent = 'Error!';
                    setTimeout(() => {
                        powerStatus.classList.add('hidden');
                        [btnStart, btnShutdown, btnStop, btnReboot, btnPause, btnResume].forEach(b => {
                            if (b) b.style.pointerEvents = 'auto';
                        });
                    }, 3000);
                }
            };

            const wrapPowerClick = (button, action) => {
                if (!button) return;
                button.onclick = (event) => {
                    event.stopPropagation();
                    if (requirePowerConfirmation(button, res, action)) return;
                    handleAction(action);
                };
            };

            if (hasPowerControls) {
                wrapPowerClick(btnStart, 'start');
                wrapPowerClick(btnShutdown, 'shutdown');
                wrapPowerClick(btnStop, 'stop');
                wrapPowerClick(btnReboot, 'reboot');
                wrapPowerClick(btnPause, 'pause');
                wrapPowerClick(btnResume, 'resume');
            }

            setupSnapshotsSection(item, res, resourceApi);
            const backupGuestBtn = item.querySelector('.backup-guest-btn');
            const backupGuestActions = item.querySelector('.backup-guest-actions');
            if (backupGuestBtn && (res.type === 'qemu' || res.type === 'lxc')) {
                backupGuestActions?.classList.remove('hidden');
                backupGuestBtn.onclick = (event) => {
                    event.stopPropagation();
                    openBackupConfirm(res, resourceApi);
                };
            } else {
                backupGuestActions?.classList.add('hidden');
            }

            // Console and Spice Logic
            if (res.type === 'node') {
                novncBtn.classList.add('hidden');
                shellBtn.classList.remove('hidden');
                shellBtn.onclick = (e) => {
                    e.stopPropagation();
                    openConsole(res.node, 'node', null, res.node, resourceApi, res.__clusterId);
                };
            } else {
                novncBtn.onclick = (e) => {
                    e.stopPropagation();
                    openConsole(res.node, res.type, res.vmid, res.name, resourceApi, res.__clusterId);
                };

                if (res.type === 'qemu' && res.status === 'running') {
                    resourceApi?.isSpiceEnabled(res.node, res.type, res.vmid).then(enabled => {
                        if (enabled) {
                            spiceBtn.classList.remove('hidden');
                            spiceBtn.onclick = (e) => {
                                e.stopPropagation();
                                downloadSpiceFile(res, resourceApi);
                            };
                        }
                    });
                }
            }

            resourceList.appendChild(item);
        }

        // Persistence: Check if we need to scroll to an item
        if (currentExpandedId) {
            const lastActiveItem = resourceList.querySelector(`[data-id="${currentExpandedId}"]`);
            if (lastActiveItem) {
                setTimeout(() => {
                    lastActiveItem.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }, 100);
            }
        }
    }

    const sessionErrorOverlay = document.getElementById('session-error');
    const loginBtn = document.getElementById('login-btn');
    const closeSessionErrorBtn = document.getElementById('close-session-error');

    loginBtn.addEventListener('click', () => {
        const url = (pendingSessionLoginUrl || settings.proxmoxUrl || '').trim();
        if (url) {
            chrome.tabs.create({ url: url.replace(/\/$/, '') });
        }
        pendingSessionLoginUrl = '';
        const hostEl = document.getElementById('session-error-host');
        if (hostEl) {
            hostEl.textContent = '';
            hostEl.classList.add('hidden');
        }
        sessionErrorOverlay.classList.add('hidden');
    });

    closeSessionErrorBtn.addEventListener('click', () => {
        pendingSessionLoginUrl = '';
        const hostEl = document.getElementById('session-error-host');
        if (hostEl) {
            hostEl.textContent = '';
            hostEl.classList.add('hidden');
        }
        sessionErrorOverlay.classList.add('hidden');
    });

    const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

    async function focusTerminalInput(tabId) {
        try {
            await chrome.scripting.executeScript({
                target: { tabId },
                func: () => {
                    const target = document.querySelector('textarea.xterm-helper-textarea') || document.querySelector('.xterm textarea');
                    const viewport = document.querySelector('.xterm-viewport') || document.querySelector('.xterm-screen') || document.querySelector('.xterm');
                    if (viewport && typeof viewport.click === 'function') viewport.click();
                    if (target) target.focus();
                    return Boolean(target);
                }
            });
            return true;
        } catch (_error) {
            return false;
        }
    }

    async function readTerminalScreenText(tabId) {
        try {
            const result = await chrome.scripting.executeScript({
                target: { tabId },
                func: () => {
                    const screenText = (document.querySelector('.xterm-rows')?.textContent ||
                        document.querySelector('.xterm-screen')?.textContent ||
                        '').trim();
                    return screenText;
                }
            });
            return result?.[0]?.result || '';
        } catch (_error) {
            return '';
        }
    }

    async function waitForTerminalScreenChangeUntil(tabId, beforeText, deadlineMs, intervalMs = 90) {
        while (Date.now() < deadlineMs) {
            await sleep(intervalMs);
            const now = await readTerminalScreenText(tabId);
            if (now && now !== beforeText) {
                return true;
            }
        }
        return false;
    }

    async function waitForTabComplete(tabId, timeoutMs) {
        if (timeoutMs <= 0) return false;
        try {
            const tab = await chrome.tabs.get(tabId);
            if (tab?.status === 'complete') return true;
        } catch (_error) {
            return false;
        }
        return await new Promise(resolve => {
            let settled = false;
            const done = (result) => {
                if (settled) return;
                settled = true;
                chrome.tabs.onUpdated.removeListener(handleUpdate);
                clearTimeout(timeoutId);
                resolve(result);
            };
            const handleUpdate = (updatedTabId, changeInfo) => {
                if (updatedTabId !== tabId) return;
                if (changeInfo.status === 'complete') done(true);
            };
            const timeoutId = setTimeout(() => done(false), timeoutMs);
            chrome.tabs.onUpdated.addListener(handleUpdate);
        });
    }

    async function waitForTerminalReady(tabId, deadlineMs, options = {}) {
        const wasNewTab = Boolean(options.wasNewTab);
        let promptStabilityHits = 0;
        const minPromptStability = wasNewTab ? 2 : 1;

        while (Date.now() < deadlineMs) {
            try {
                const probe = await chrome.scripting.executeScript({
                    target: { tabId },
                    func: () => {
                        const target = document.querySelector('textarea.xterm-helper-textarea') || document.querySelector('.xterm textarea');
                        const shellVisible = Boolean(document.querySelector('.xterm .xterm-screen, .xterm-screen'));
                        const screenText = (document.querySelector('.xterm-rows')?.textContent || document.querySelector('.xterm-screen')?.textContent || '').trim();
                        if (!target) return { ready: false, reason: 'no_terminal_target', screenText };
                        const rect = target.getBoundingClientRect();
                        const visible = rect.width > 0 && rect.height > 0;
                        return {
                            ready: visible || shellVisible,
                            reason: visible || shellVisible ? 'ready' : 'terminal_hidden',
                            screenText
                        };
                    }
                });
                const payload = probe?.[0]?.result || { ready: false, reason: 'probe_no_result' };
                const hasPromptLikeScreen = Boolean(payload.screenText && payload.screenText.length > 0);
                if (hasPromptLikeScreen) {
                    promptStabilityHits += 1;
                } else {
                    promptStabilityHits = 0;
                }
                if (payload.ready && promptStabilityHits >= minPromptStability) {
                    return { ok: true, promptStable: true, screenText: payload.screenText || '' };
                }
            } catch (_error) {
                return { ok: false, reason: 'timeout_or_no_effect' };
            }
            await sleep(wasNewTab ? 120 : 90);
        }
        return { ok: false, reason: 'timeout_or_no_effect' };
    }

    async function performBestEffortPaste(tabId, command, wasNewTab, deadlineMs) {
        const focused = await focusTerminalInput(tabId);
        if (!focused) {
            return { ok: false, reason: 'timeout_or_no_effect' };
        }

        const beforeText = await readTerminalScreenText(tabId);
        let injected;
        try {
            injected = await chrome.scripting.executeScript({
                target: { tabId },
                args: [command],
                func: (pasteText) => {
                    const target = document.querySelector('textarea.xterm-helper-textarea') || document.querySelector('.xterm textarea');
                    const viewport = document.querySelector('.xterm-viewport') || document.querySelector('.xterm-screen') || document.querySelector('.xterm');
                    if (!target) {
                        return { hasTarget: false, wroteIntoInput: false };
                    }

                    if (viewport && typeof viewport.click === 'function') {
                        viewport.click();
                    }
                    target.focus();

                    let wroteIntoInput = false;
                    try {
                        if (typeof DataTransfer !== 'undefined') {
                            const transfer = new DataTransfer();
                            transfer.setData('text/plain', pasteText);
                            const pasteEvent = new ClipboardEvent('paste', {
                                bubbles: true,
                                cancelable: true,
                                clipboardData: transfer
                            });
                            target.dispatchEvent(pasteEvent);
                        }
                    } catch (_error) {
                        // Best-effort only.
                    }

                    try {
                        target.setRangeText(pasteText, target.selectionStart || 0, target.selectionEnd || 0, 'end');
                        target.dispatchEvent(new InputEvent('beforeinput', {
                            bubbles: true,
                            cancelable: true,
                            inputType: 'insertFromPaste',
                            data: pasteText
                        }));
                        target.dispatchEvent(new InputEvent('input', {
                            bubbles: true,
                            inputType: 'insertFromPaste',
                            data: pasteText
                        }));
                        wroteIntoInput = true;
                    } catch (_error) {
                        // Best-effort only.
                    }

                    return { hasTarget: true, wroteIntoInput };
                }
            });
        } catch (_error) {
            return { ok: false, reason: 'timeout_or_no_effect' };
        }

        const payload = injected?.[0]?.result || { hasTarget: false, wroteIntoInput: false };
        if (!payload.hasTarget) {
            return { ok: false, reason: 'timeout_or_no_effect' };
        }
        if (!wasNewTab && payload.wroteIntoInput) {
            return { ok: true, method: 'best_effort_existing_tab_input_injected' };
        }

        const changed = await waitForTerminalScreenChangeUntil(tabId, beforeText, deadlineMs, 85);
        if (changed) {
            return { ok: true, method: 'best_effort_screen_change' };
        }
        if (wasNewTab && payload.wroteIntoInput) {
            return { ok: true, method: 'best_effort_new_tab_plausible' };
        }
        return { ok: false, reason: 'timeout_or_no_effect' };
    }

    async function tryAutoPasteIntoConsoleTab(tabId, command, options = {}) {
        const wasNewTab = Boolean(options.wasNewTab);
        if (activePasteFlows.has(tabId)) {
            return { ok: false, reason: 'timeout_or_no_effect' };
        }
        activePasteFlows.add(tabId);
        try {
            const startedAt = Date.now();
            const deadlineMs = startedAt + AUTO_PASTE_TIMEOUT_MS;
            if (wasNewTab) {
                const tabReadyTimeout = Math.min(NEW_TAB_READY_TIMEOUT_MS, Math.max(0, deadlineMs - Date.now()));
                const pageReady = await waitForTabComplete(tabId, tabReadyTimeout);
                if (!pageReady || Date.now() >= deadlineMs) {
                    return { ok: false, reason: 'timeout_or_no_effect' };
                }
                const terminalReadyDeadlineMs = Math.min(deadlineMs, Date.now() + (isFirefoxRuntime() ? 2500 : 450));
                const terminalReady = await waitForTerminalReady(tabId, terminalReadyDeadlineMs, { wasNewTab });
                if (Date.now() >= deadlineMs) {
                    return { ok: false, reason: 'timeout_or_no_effect' };
                }
            }

            if (wasNewTab) {
                const settleBudget = Math.min(NEW_TAB_SETTLE_DELAY_MS, Math.max(0, deadlineMs - Date.now()));
                if (settleBudget > 0) {
                    await sleep(settleBudget);
                }
            }
            if (Date.now() >= deadlineMs) {
                return { ok: false, reason: 'timeout_or_no_effect' };
            }

            return await performBestEffortPaste(tabId, command, wasNewTab, deadlineMs);
        } finally {
            activePasteFlows.delete(tabId);
        }
    }

    async function openConsole(node, type, vmid, name, apiOverride = null, clusterId = null) {
        const targetApi = apiOverride || api;
        if (!targetApi) return null;
        const clusterUrl = targetApi.currentUrl || (clusterId && clusters[clusterId]?.proxmoxUrl
            ? clusters[clusterId].proxmoxUrl
            : settings.proxmoxUrl);

        try {
            const hasSession = await targetApi.checkSession();

            if (!hasSession) {
                pendingSessionLoginUrl = (clusterUrl || settings.proxmoxUrl || '').trim().replace(/\/$/, '');
                const sessionErrorHost = document.getElementById('session-error-host');
                if (sessionErrorHost) {
                    let hostLine = '';
                    try {
                        const host = pendingSessionLoginUrl ? new URL(pendingSessionLoginUrl).hostname : '';
                        if (host) {
                            hostLine = chrome.i18n.getMessage('sessionLoginHostHint', [host])
                                || `Sign in at this host: ${host}`;
                        }
                    } catch (_e) {
                        hostLine = '';
                    }
                    if (hostLine) {
                        sessionErrorHost.textContent = hostLine;
                        sessionErrorHost.classList.remove('hidden');
                    } else {
                        sessionErrorHost.textContent = '';
                        sessionErrorHost.classList.add('hidden');
                    }
                }
                sessionErrorOverlay.classList.remove('hidden');
                return null;
            }
            
            const url = targetApi.getConsoleUrl(node, type, vmid, name);
            if (!url) return null;

            const tabSettings = await chrome.storage.local.get(['consoleTabMode']);
            const mode = tabSettings.consoleTabMode || 'duplicate';

            if (mode === 'single') {
                // Reuse any existing Proxmox console tab (novnc or xtermjs)
                const tabs = await chrome.tabs.query({ url: `${clusterUrl}/*` });
                const consoleTab = tabs.find(t => {
                    try {
                        const tabUrl = new URL(t.url);
                        const params = tabUrl.searchParams;
                        const hasConsoleParam = params.has('console');
                        const isNovnc = params.get('novnc') === '1';
                        const isXtermjs = params.get('xtermjs') === '1';
                        return hasConsoleParam && (isNovnc || isXtermjs);
                    } catch (e) {
                        // Ignore tabs with URLs that cannot be parsed
                        return false;
                    }
                });
                if (consoleTab) {
                    const updatedTab = await chrome.tabs.update(consoleTab.id, { url, active: true });
                    return { tabId: updatedTab?.id || consoleTab.id || null, wasNewTab: false };
                }
            } else if (mode === 'duplicate') {
                // Focus existing tab for this specific resource
                const tabs = await chrome.tabs.query({ url: `${clusterUrl}/*` });
                const existingTab = tabs.find(t => {
                    try {
                        const tabUrl = new URL(t.url);
                        const params = tabUrl.searchParams;

                        const hasConsoleParam = params.has('console');
                        const isNovnc = params.get('novnc') === '1';
                        const isXtermjs = params.get('xtermjs') === '1';
                        if (!hasConsoleParam || (!isNovnc && !isXtermjs)) {
                            return false;
                        }

                        if (vmid) {
                            // Match exact VMID
                            return params.get('vmid') === String(vmid);
                        }

                        // Node console: match exact node name
                        return params.get('node') === node;
                    } catch (e) {
                        // Ignore tabs with URLs that cannot be parsed
                        return false;
                    }
                });
                if (existingTab) {
                    const updatedTab = await chrome.tabs.update(existingTab.id, { active: true });
                    return { tabId: updatedTab?.id || existingTab.id || null, wasNewTab: false };
                }
            }

            const createdTab = await chrome.tabs.create({ url });
            return { tabId: createdTab?.id || null, wasNewTab: true };
        } catch (e) {
            console.error('[Popup] Failed to open console:', e);
            const url = targetApi.getConsoleUrl(node, type, vmid, name);
            if (url) {
                const fallbackTab = await chrome.tabs.create({ url });
                return { tabId: fallbackTab?.id || null, wasNewTab: true };
            }
            return null;
        }
    }

    async function downloadSpiceFile(res, api) {
        try {
            const spiceData = await api.getSpiceProxy(res.node, res.type, res.vmid);
            let config = "[virt-viewer]\n";
            for (const [key, value] of Object.entries(spiceData)) {
                config += `${key}=${value}\n`;
            }
            
            const blob = new Blob([config], { type: 'application/x-virt-viewer' });
            const url = URL.createObjectURL(blob);
            const filename = `${res.name || res.vmid}.vv`;
            
                    chrome.downloads.download({
                url: url,
                filename: filename,
                conflictAction: 'overwrite',
                saveAs: false
            }, (downloadId) => {
                if (downloadId) {
                    // Firefox öffnet die Datei erst nach dem Klick «Öffnen». Chrome behält den bisherigen Weg.
                    const onDownloadChanged = (delta) => {
                        if (delta.id === downloadId && delta.state && delta.state.current === 'complete') {
                            chrome.downloads.onChanged.removeListener(onDownloadChanged);
                            if (isFirefoxRuntime()) {
                                showSpiceOpenButton(downloadId);
                                return;
                            }
                            chrome.downloads.open(downloadId);
                        }
                    };
                    chrome.downloads.onChanged.addListener(onDownloadChanged);
                }
            });
        } catch (error) {
            const message = `Failed to get SPICE proxy: ${error.message}`;
            setInlineSettingsStatus(message, 'error');
        }
    }

    function showSpiceOpenButton(downloadId) {
        const button = document.createElement('button');
        button.type = 'button';
        button.id = document.getElementById('spice-open-btn') ? `spice-open-btn-${downloadId}` : 'spice-open-btn';
        button.className = 'spice-open-btn';
        button.textContent = chrome.i18n.getMessage('spiceOpenBtn') || 'Open';
        button.addEventListener('click', async () => {
            try {
                await chrome.downloads.open(downloadId);
            } catch (_error) {
                setInlineSettingsStatus(
                    chrome.i18n.getMessage('spiceOpenFailed') || 'Open the saved SPICE file yourself.',
                    'error'
                );
            }
        });
        document.body.appendChild(button);
    }

    function hasAnyActiveFilter() {
        const query = searchInput.value.trim();
        if (query) return true;
        if (activeFilters.tag) return true;
        const allTypesActive = ['node', 'qemu', 'lxc'].every((t) => activeFilters.types.includes(t));
        if (!allTypesActive) return true;
        const allStatusesActive = ['running', 'stopped'].every((s) => activeFilters.statuses.includes(s));
        if (!allStatusesActive) return true;
        return false;
    }

    function clearAllFilters() {
        searchInput.value = '';
        const clearBtn = document.getElementById('search-clear-btn');
        if (clearBtn) clearBtn.classList.add('hidden');
        activeFilters.types = ['node', 'qemu', 'lxc'];
        activeFilters.statuses = ['running', 'stopped'];
        activeFilters.tag = null;
        document.querySelectorAll('.filter-pill').forEach((pill) => pill.classList.add('active'));
        document.querySelectorAll('.tag-filter-pill').forEach((pill) => pill.classList.remove('active'));
        filterAndRender();
    }

    function renderEmptyState(filteredCount) {
        if (filteredCount > 0) return;
        if (!resourceList) return;
        const filtersActive = hasAnyActiveFilter();
        const totalCount = allResources.length;
        const isMultiClusterView = activeClusterTabId === ALL_CLUSTERS_TAB_ID || activeClusterTabId === FAVORITES_TAB_ID;
        const hasErrorOverlay = loadingOverlay && !loadingOverlay.classList.contains('hidden');
        if (hasErrorOverlay) return;

        const hint = document.createElement('div');
        hint.className = 'empty-list-hint';
        const titleEl = document.createElement('div');
        titleEl.className = 'empty-list-hint-title';
        const textEl = document.createElement('div');
        textEl.className = 'empty-list-hint-text';

        if (totalCount > 0 && filtersActive) {
            titleEl.textContent = chrome.i18n.getMessage('emptyListNoMatchesTitle') || 'No resources match your search';
            textEl.textContent = chrome.i18n.getMessage('emptyListNoMatchesText') || 'Try clearing the search or enabling more filters.';
            hint.append(titleEl, textEl);
            const actions = document.createElement('div');
            actions.className = 'empty-list-hint-actions';
            const clearBtn = document.createElement('button');
            clearBtn.type = 'button';
            clearBtn.textContent = chrome.i18n.getMessage('emptyListClearFilters') || 'Clear filters';
            clearBtn.addEventListener('click', clearAllFilters);
            actions.appendChild(clearBtn);
            hint.appendChild(actions);
        } else if (totalCount === 0 && !isMultiClusterView && clusterLoadErrors.size === 0) {
            titleEl.textContent = chrome.i18n.getMessage('emptyListClusterEmptyTitle') || 'Cluster is reachable but has no resources';
            textEl.textContent = chrome.i18n.getMessage('emptyListClusterEmptyText') || 'The Proxmox API answered with an empty list. If this is unexpected, your API token may be missing audit permissions.';
            hint.append(titleEl, textEl);
        } else if (totalCount === 0) {
            titleEl.textContent = chrome.i18n.getMessage('emptyListNotConnectedTitle') || 'No resources to display';
            textEl.textContent = chrome.i18n.getMessage('emptyListNotConnectedText') || 'Check your API token, that the Proxmox host is reachable, and that you have signed in to the cluster at least once in this browser.';
            hint.append(titleEl, textEl);
        } else {
            return;
        }

        resourceList.appendChild(hint);
    }

    function filterAndRender() {
        const query = searchInput.value.toLowerCase().trim();
        
        const filtered = allResources.filter(res => {
            if (activeClusterTabId === FAVORITES_TAB_ID && !isFavoriteResource(res)) return false;

            // 1. Type filter (OR within enabled types)
            if (!activeFilters.types.length || !activeFilters.types.includes(res.type)) {
                return false;
            }

            // 2. Status filter (OR within enabled statuses)
            const normalizedStatus = res?.type === 'node'
                ? (res.status === 'online' ? 'running' : res.status === 'offline' ? 'stopped' : res.status)
                : ((res.status === 'paused' || res.status === 'suspended') ? 'running' : res.status);
            if (!activeFilters.statuses.length || !activeFilters.statuses.includes(normalizedStatus)) {
                return false;
            }

            const name = (res.name || res.vmid || res.node || '').toString().toLowerCase();
            const vmid = (res.vmid || '').toString().toLowerCase();
            const node = (res.node || '').toString().toLowerCase();
            const type = (res.type || '').toString().toLowerCase();
            const ip = (res.ip || '').toString().toLowerCase();
            const tags = (res.tags || '').toString().toLowerCase();
            
            // 3. Tag filter (from clickable pills)
            if (activeFilters.tag && !tags.includes(activeFilters.tag.toLowerCase())) return false;

            // 4. Search query (keyboard input)
            if (!query) return true;

            return name.includes(query) || vmid.includes(query) || node.includes(query) || 
                   type.includes(query) || ip.includes(query) || tags.includes(query);
        });
        renderResources(filtered);
        renderEmptyState(filtered.length);
    }

    function renderTagFilters(resources) {
        const allTags = new Set();
        resources.forEach(res => {
            if (res.tags) {
                res.tags.split(';').forEach(t => {
                    if (t) allTags.add(t);
                });
            }
        });

        if (allTags.size === 0) {
            tagFiltersContainer.classList.add('hidden');
            tagFiltersSection?.classList.add('hidden');
            return;
        }

        tagFiltersContainer.innerHTML = '';
        tagFiltersContainer.classList.remove('hidden');
        tagFiltersSection?.classList.remove('hidden');

        // Sort tags alphabetically
        const sortedTags = Array.from(allTags).sort();

        sortedTags.forEach(tag => {
            const pill = document.createElement('button');
            pill.className = 'tag-filter-pill';
            if (activeFilters.tag === tag) pill.classList.add('active');
            pill.textContent = tag;
            
            pill.addEventListener('click', () => {
                if (activeFilters.tag === tag) {
                    activeFilters.tag = null;
                    pill.classList.remove('active');
                } else {
                    activeFilters.tag = tag;
                    document.querySelectorAll('.tag-filter-pill').forEach(p => p.classList.remove('active'));
                    pill.classList.add('active');
                }
                filterAndRender();
            });
            
            tagFiltersContainer.appendChild(pill);
        });
    }

    function setRowMeterState(container, meterKey, pctNumber, displayText) {
        const meterEl = container.querySelector(`.row-meter[data-meter="${meterKey}"]`);
        const valueEl = container.querySelector(`.row-${meterKey}-value`);
        if (valueEl) valueEl.textContent = displayText;
        if (!meterEl) return;
        const fillEl = meterEl.querySelector('.row-meter-fill');
        if (Number.isFinite(pctNumber)) {
            const clamped = Math.max(0, Math.min(100, pctNumber));
            if (fillEl) fillEl.style.width = `${clamped}%`;
            meterEl.dataset.load = clamped >= 85 ? 'danger' : (clamped >= 70 ? 'warn' : 'normal');
            meterEl.classList.remove('is-empty');
        } else {
            if (fillEl) fillEl.style.width = '0%';
            delete meterEl.dataset.load;
            meterEl.classList.add('is-empty');
        }
    }

    function updateUsageStats(container, res) {
        const cpuBar = container.querySelector('.cpu-bar');
        const cpuValue = container.querySelector('.cpu-value');
        const memBar = container.querySelector('.mem-bar');
        const memValue = container.querySelector('.mem-value');
        const loadRow = container.querySelector('#load-row');
        const loadValue = container.querySelector('.load-value');
        const ioDiskValue = container.querySelector('.io-disk-value');
        const ioNetValue = container.querySelector('.io-net-value');
        const haRow = container.querySelector('#ha-row');
        const haValue = container.querySelector('.ha-value');

        if (!cpuBar || !memBar) return;

        if (res.status === 'running' || res.status === 'online' || res.type === 'node') {
            // CPU
            const cpuRaw = Number(res.cpu || 0) * 100;
            const cpuPerc = cpuRaw.toFixed(1);
            cpuBar.style.width = `${Math.max(0, Math.min(100, cpuRaw))}%`;
            cpuBar.dataset.load = cpuRaw >= 85 ? 'danger' : (cpuRaw >= 70 ? 'warn' : 'normal');
            cpuValue.textContent = `${cpuPerc}%`;

            // RAM
            const memRaw = (res.maxmem > 0) ? (res.mem / res.maxmem * 100) : 0;
            const memPerc = (res.maxmem > 0) ? memRaw.toFixed(1) : 0;
            memBar.style.width = `${Math.max(0, Math.min(100, memRaw))}%`;
            memBar.dataset.load = memRaw >= 85 ? 'danger' : (memRaw >= 70 ? 'warn' : 'normal');
            memValue.textContent = `${formatBytes(res.mem)} / ${formatBytes(res.maxmem)}`;

            const cpuRounded = Math.round(cpuRaw);
            const memRounded = res.maxmem > 0 ? Math.round(memRaw) : NaN;
            const diskRaw = res.maxdisk > 0 ? ((res.disk || 0) / res.maxdisk * 100) : NaN;
            const diskRounded = Number.isFinite(diskRaw) ? Math.round(diskRaw) : NaN;
            setRowMeterState(container, 'cpu', cpuRounded, `${cpuRounded}%`);
            setRowMeterState(container, 'mem', memRounded, Number.isFinite(memRounded) ? `${memRounded}%` : '–');
            setRowMeterState(container, 'disk', diskRounded, Number.isFinite(diskRounded) ? `${diskRounded}%` : '–');

            // IO Stats
            if (ioDiskValue) {
                const read = formatBytes(res.diskread || 0);
                const write = formatBytes(res.diskwrite || 0);
                ioDiskValue.textContent = `R: ${read} W: ${write}`;
            }
            if (ioNetValue) {
                const inNet = formatBytes(res.netin || 0);
                const outNet = formatBytes(res.netout || 0);
                ioNetValue.textContent = `IN: ${inNet} OUT: ${outNet}`;
            }

            // Node specifics
            if (res.type === 'node' && loadRow) {
                loadRow.classList.remove('hidden');
                // Proxmox node status has loadavg array
                if (Array.isArray(res.loadavg)) {
                    loadValue.textContent = res.loadavg.join(', ');
                } else if (res.loadavg) {
                    loadValue.textContent = res.loadavg;
                }
            }

            // HA
            if (res.hastatus && haRow) {
                haRow.classList.remove('hidden');
                haValue.textContent = res.hastatus;
            }
        } else {
            setRowMeterState(container, 'cpu', NaN, '–');
            setRowMeterState(container, 'mem', NaN, '–');
            const diskRaw = res.maxdisk > 0 ? ((res.disk || 0) / res.maxdisk * 100) : NaN;
            const diskRounded = Number.isFinite(diskRaw) ? Math.round(diskRaw) : NaN;
            setRowMeterState(container, 'disk', diskRounded, Number.isFinite(diskRounded) ? `${diskRounded}%` : '–');
        }
    }

    async function attachNodeVersions(resources, client) {
        if (!client || !Array.isArray(resources)) return;
        const nodes = resources.filter((resource) => (
            resource.type === 'node'
            && resource.node
            && (resource.status === 'online' || resource.status === 'running')
        ));
        await Promise.all(nodes.map(async (resource) => {
            try {
                const status = await client.getNodeStatus(resource.node);
                const version = formatPveVersion(status && status.pveversion);
                if (version) resource.pveVersion = version;
            } catch (error) {
                console.error('Node version fetch failed', error);
            }
        }));
    }

    function formatUptime(seconds) {
        if (!seconds) return '';
        const d = Math.floor(seconds / (3600 * 24));
        const h = Math.floor((seconds % (3600 * 24)) / 3600);
        const m = Math.floor((seconds % 3600) / 60);

        const parts = [];
        if (d > 0) parts.push(`${d}d`);
        if (h > 0) parts.push(`${h}h`);
        if (m > 0 || parts.length === 0) parts.push(`${m}m`);
        
        return parts.join(' ');
    }

    function formatBytes(bytes, decimals = 2) {
        if (!+bytes) return '0 B';
        const k = 1024;
        const dm = decimals < 0 ? 0 : decimals;
        const sizes = ['B', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
    }

    function isPopupContextHidden() {
        return document.visibilityState === 'hidden';
    }

    function clearAutoRefreshTimer() {
        if (autoRefreshTimer !== null) {
            clearTimeout(autoRefreshTimer);
            autoRefreshTimer = null;
        }
    }

    function scheduleAutoRefresh() {
        clearAutoRefreshTimer();
        if (!isAutoRefreshEnabled(autoRefreshIntervalSeconds)) return;
        if (document.body.classList.contains('settings-view-active')) return;
        if (!hasConfiguredCluster()) return;
        const intervalMs = autoRefreshIntervalSeconds * 1000;
        autoRefreshTimer = setTimeout(async () => {
            autoRefreshTimer = null;
            if (isAutoRefreshInFlight) {
                scheduleAutoRefresh();
                return;
            }
            if (isPopupContextHidden() || document.body.classList.contains('settings-view-active')) {
                scheduleAutoRefresh();
                return;
            }
            isAutoRefreshInFlight = true;
            try {
                await fetchAndRender();
            } catch (_error) {
                // fetchAndRender already handles its own error UX.
            } finally {
                isAutoRefreshInFlight = false;
                scheduleAutoRefresh();
            }
        }, intervalMs);
    }

    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
            scheduleAutoRefresh();
        } else {
            clearAutoRefreshTimer();
        }
    });

    const POWER_DESTRUCTIVE_ACTIONS = new Set(['stop', 'shutdown', 'reboot', 'pause', 'resume']);

    function getPowerConfirmKey(res, action) {
        return `${getResourceKey(res)}::${action}`;
    }

    function clearAllPendingPowerConfirmations() {
        pendingPowerConfirmations.forEach((entry) => {
            if (entry.timer) clearTimeout(entry.timer);
            if (entry.button) {
                entry.button.classList.remove('confirm-pending');
                if (entry.previousLabel !== undefined) {
                    entry.button.title = entry.previousLabel;
                }
            }
        });
        pendingPowerConfirmations.clear();
    }

    function clearPowerConfirmation(key) {
        const entry = pendingPowerConfirmations.get(key);
        if (!entry) return;
        if (entry.timer) clearTimeout(entry.timer);
        if (entry.button) {
            entry.button.classList.remove('confirm-pending');
            entry.button.title = entry.previousLabel ?? '';
        }
        pendingPowerConfirmations.delete(key);
    }

    function getPowerConfirmLabel(action) {
        const messageId = {
            stop: 'powerConfirmStop',
            shutdown: 'powerConfirmShutdown',
            reboot: 'powerConfirmReboot',
            pause: 'powerConfirmPause',
            resume: 'powerConfirmResume'
        }[action];
        return chrome.i18n.getMessage(messageId) || 'Click again to confirm';
    }

    function requirePowerConfirmation(button, res, action) {
        if (skipPowerConfirmations) return false;
        if (!POWER_DESTRUCTIVE_ACTIONS.has(action)) return false;
        if (!button) return false;
        const key = getPowerConfirmKey(res, action);
        const existing = pendingPowerConfirmations.get(key);
        if (existing) {
            clearPowerConfirmation(key);
            return false;
        }
        const previousLabel = button.title || '';
        button.classList.add('confirm-pending');
        button.title = getPowerConfirmLabel(action);
        const timer = setTimeout(() => clearPowerConfirmation(key), POWER_CONFIRM_TIMEOUT_MS);
        pendingPowerConfirmations.set(key, { timer, button, previousLabel });
        return true;
    }

    function applyGroupByNode(sortedResources) {
        const fragment = document.createDocumentFragment();
        const grouped = new Map();
        const orderedNodes = [];
        sortedResources.forEach((resource, index) => {
            const isNode = resource.type === 'node';
            const nodeKey = isNode
                ? `__node__${resource.__clusterId || 'cluster'}::${resource.node || resource.name || ''}`
                : `${resource.__clusterId || 'cluster'}::${resource.node || 'unassigned'}`;
            if (!grouped.has(nodeKey)) {
                grouped.set(nodeKey, {
                    nodeName: resource.node || resource.name || 'unknown',
                    clusterName: resource.__clusterName || '',
                    children: [],
                    nodeResource: null,
                    firstIndex: index
                });
                orderedNodes.push(nodeKey);
            }
            const bucket = grouped.get(nodeKey);
            if (isNode) {
                bucket.nodeResource = resource;
            } else {
                bucket.children.push(resource);
            }
        });

        const ordered = [];
        orderedNodes.forEach((key) => {
            const bucket = grouped.get(key);
            if (bucket.nodeResource) ordered.push(bucket.nodeResource);
            ordered.push(...bucket.children);
            bucket.headerInfo = {
                nodeName: bucket.nodeName,
                clusterName: bucket.clusterName,
                count: bucket.children.length
            };
        });
        return { ordered, groupedByKey: grouped, orderedNodes };
    }

    function renderGroupHeader(info) {
        const header = document.createElement('div');
        header.className = 'group-header';
        const labelText = chrome.i18n.getMessage('groupNodeHeader') || 'Node';
        const countText = `${info.count} guest${info.count === 1 ? '' : 's'}`;
        const clusterPart = info.clusterName ? ` · ${info.clusterName}` : '';
        header.innerHTML = `
            <span>${escapeHtml(labelText)}</span>
            <span class="group-header-name">${escapeHtml(info.nodeName)}</span>
            <span class="group-header-count">${escapeHtml(countText + clusterPart)}</span>
        `;
        return header;
    }

    function computeClusterDashboardSummary(resources) {
        let cpuTotal = 0;
        let cpuMax = 0;
        let memUsed = 0;
        let memMax = 0;
        let diskUsed = 0;
        let diskMax = 0;
        let nodesOnline = 0;
        let nodesTotal = 0;
        let guestsRunning = 0;
        resources.forEach((res) => {
            if (res.type === 'node') {
                nodesTotal += 1;
                if (res.status === 'online' || res.status === 'running') nodesOnline += 1;
                if (typeof res.maxcpu === 'number' && res.maxcpu > 0) {
                    cpuMax += res.maxcpu;
                    cpuTotal += (typeof res.cpu === 'number' ? res.cpu : 0) * res.maxcpu;
                }
                if (typeof res.maxmem === 'number' && res.maxmem > 0) {
                    memMax += res.maxmem;
                    memUsed += typeof res.mem === 'number' ? res.mem : 0;
                }
            } else if (res.type === 'qemu' || res.type === 'lxc') {
                if (res.status === 'running') guestsRunning += 1;
                if (typeof res.maxdisk === 'number' && res.maxdisk > 0) {
                    diskMax += res.maxdisk;
                    if (typeof res.disk === 'number') {
                        diskUsed += res.disk;
                    }
                }
            } else if (res.type === 'storage') {
                if (typeof res.maxdisk === 'number' && res.maxdisk > 0) {
                    diskMax += res.maxdisk;
                    diskUsed += typeof res.disk === 'number' ? res.disk : 0;
                }
            }
        });
        const cpuPercent = cpuMax > 0 ? Math.min(100, (cpuTotal / cpuMax) * 100) : 0;
        const memPercent = memMax > 0 ? Math.min(100, (memUsed / memMax) * 100) : 0;
        const diskPercent = diskMax > 0 ? Math.min(100, (diskUsed / diskMax) * 100) : 0;
        return {
            cpuPercent,
            memPercent,
            diskPercent,
            memUsed,
            memMax,
            diskUsed,
            diskMax,
            nodesOnline,
            nodesTotal,
            guestsRunning
        };
    }

    function severityClass(percent) {
        if (percent >= 90) return 'danger';
        if (percent >= 70) return 'warn';
        return '';
    }

    function renderClusterDashboard() {
        if (!clusterDashboard) return;
        if (!showClusterDashboardEnabled || !allResources.length) {
            clusterDashboard.classList.add('hidden');
            clusterDashboard.innerHTML = '';
            renderClusterTasksPanel();
            return;
        }
        const summary = computeClusterDashboardSummary(allResources);
        if (!summary.nodesTotal && !summary.guestsRunning) {
            clusterDashboard.classList.add('hidden');
            clusterDashboard.innerHTML = '';
            renderClusterTasksPanel();
            return;
        }
        const cpuLabel = chrome.i18n.getMessage('dashboardCpuLabel') || 'CPU usage';
        const memLabel = chrome.i18n.getMessage('dashboardMemLabel') || 'Memory usage';
        const diskLabel = chrome.i18n.getMessage('dashboardStorageLabel') || 'Storage usage';
        const nodesLabel = chrome.i18n.getMessage('dashboardNodesLabel') || 'Nodes online';
        const guestsLabel = chrome.i18n.getMessage('dashboardGuestsLabel') || 'Guests running';
        clusterDashboard.innerHTML = `
            <div class="cluster-dashboard-tile ${severityClass(summary.cpuPercent)}">
                <span class="cluster-dashboard-tile-label">${escapeHtml(cpuLabel)}</span>
                <span class="cluster-dashboard-tile-value">${summary.cpuPercent.toFixed(1)}%</span>
                <span class="cluster-dashboard-tile-bar"><span style="width:${summary.cpuPercent}%"></span></span>
            </div>
            <div class="cluster-dashboard-tile ${severityClass(summary.memPercent)}">
                <span class="cluster-dashboard-tile-label">${escapeHtml(memLabel)}</span>
                <span class="cluster-dashboard-tile-value">${formatBytes(summary.memUsed)} / ${formatBytes(summary.memMax)}</span>
                <span class="cluster-dashboard-tile-bar"><span style="width:${summary.memPercent}%"></span></span>
            </div>
            <div class="cluster-dashboard-tile ${severityClass(summary.diskPercent)}">
                <span class="cluster-dashboard-tile-label">${escapeHtml(diskLabel)}</span>
                <span class="cluster-dashboard-tile-value">${formatBytes(summary.diskUsed)} / ${formatBytes(summary.diskMax)}</span>
                <span class="cluster-dashboard-tile-bar"><span style="width:${summary.diskPercent}%"></span></span>
            </div>
            <div class="cluster-dashboard-tile">
                <span class="cluster-dashboard-tile-label">${escapeHtml(nodesLabel)}</span>
                <span class="cluster-dashboard-tile-value">${summary.nodesOnline} / ${summary.nodesTotal}</span>
            </div>
            <div class="cluster-dashboard-tile">
                <span class="cluster-dashboard-tile-label">${escapeHtml(guestsLabel)}</span>
                <span class="cluster-dashboard-tile-value">${summary.guestsRunning}</span>
            </div>
        `;
        clusterDashboard.classList.remove('hidden');
        renderClusterTasksPanel();
    }

    function getDashboardTaskApi() {
        // Pick the first available cluster API — task panel is best-effort and a
        // single cluster's archive already gives a useful overview.
        if (api) return api;
        const first = apiClients.values().next();
        return first.done ? null : first.value;
    }

    function describeTask(task) {
        const id = String(task.id || '').trim();
        const node = String(task.node || '').trim();
        const type = String(task.type || '').trim();
        const userRaw = String(task.user || '').trim();
        const user = userRaw ? userRaw.split('@')[0] : '';
        const target = id ? `${type} ${id}` : type;
        return [target, node, user].filter(Boolean).join(' · ');
    }

    function classifyTaskStatus(task) {
        const status = String(task.status || '').toLowerCase();
        if (!task.endtime || status === 'running' || status === '') return 'running';
        if (status === 'ok') return 'ok';
        return 'failed';
    }

    function formatTaskTime(value) {
        const seconds = Number(value);
        if (!Number.isFinite(seconds) || seconds <= 0) return '';
        try {
            return new Date(seconds * 1000).toLocaleTimeString();
        } catch (_error) {
            return '';
        }
    }

    function taskClusterTargets() {
        const multiTab = activeClusterTabId === ALL_CLUSTERS_TAB_ID || activeClusterTabId === FAVORITES_TAB_ID;
        if (!multiTab && activeClusterTabId && clusters[activeClusterTabId]) {
            const cluster = clusters[activeClusterTabId];
            return [{ cluster, api: apiClients.get(cluster.id) || api }];
        }
        return getEnabledClusters().map((cluster) => ({
            cluster,
            api: apiClients.get(cluster.id) || null
        }));
    }


    function setDockOpen(panel, list, toggle, open) {
        if (!panel || !list || !toggle) return;
        panel.classList.toggle('is-collapsed', !open);
        list.hidden = !open;
        toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    }

    function bindDockToggle(panel, list, toggle) {
        toggle?.addEventListener('click', () => {
            const open = toggle.getAttribute('aria-expanded') !== 'true';
            setDockOpen(panel, list, toggle, open);
        });
    }

    bindDockToggle(clusterTasksPanel, clusterTasksList, clusterTasksToggle);
    bindDockToggle(backupJobsPanel, backupJobsList, backupJobsToggle);

    async function renderClusterTasksPanel() {
        if (!clusterTasksPanel || !clusterTasksList) return;
        if (!hasConfiguredCluster()) {
            clusterTasksPanel.classList.add('hidden');
            clusterTasksList.innerHTML = '';
            if (clusterTasksCluster) clusterTasksCluster.textContent = '';
            if (clusterTasksCount) clusterTasksCount.textContent = '';
            return;
        }
        const targets = taskClusterTargets().filter((entry) => entry.api);
        if (!targets.length) {
            clusterTasksPanel.classList.add('hidden');
            clusterTasksList.innerHTML = '';
            if (clusterTasksCount) clusterTasksCount.textContent = '';
            return;
        }
        const clusterLabel = targets.map((entry) => entry.cluster.name).filter(Boolean).join(' · ');
        if (clusterTasksCluster) clusterTasksCluster.textContent = clusterLabel;
        clusterTasksPanel.classList.remove('hidden');
        if (clusterTasksLoading) return;
        clusterTasksLoading = true;
        clusterTasksList.textContent = chrome.i18n.getMessage('tasksLoading') || 'Loading tasks...';
        try {
            const collected = [];
            for (const entry of targets) {
                const tasks = await entry.api.getClusterTasks({ limit: 12 });
                (Array.isArray(tasks) ? tasks : []).forEach((task) => {
                    collected.push({ task, clusterName: entry.cluster.name });
                });
            }
            clusterTasksList.innerHTML = '';
            if (clusterTasksCount) clusterTasksCount.textContent = String(Math.min(collected.length, 12));
            if (!collected.length) {
                clusterTasksList.textContent = chrome.i18n.getMessage('tasksEmpty') || 'No recent tasks.';
                return;
            }
            const sorted = collected.sort((a, b) => Number(b.task.starttime || 0) - Number(a.task.starttime || 0));
            sorted.slice(0, 12).forEach(({ task, clusterName }) => {
                const row = document.createElement('div');
                row.className = 'cluster-task-row';

                const kind = classifyTaskStatus(task);
                const statusEl = document.createElement('span');
                statusEl.className = `cluster-task-status is-${kind}`;
                statusEl.textContent = (
                    chrome.i18n.getMessage(
                        kind === 'ok' ? 'tasksStatusOk' : kind === 'running' ? 'tasksStatusRunning' : 'tasksStatusFailed'
                    ) || kind
                );

                const info = document.createElement('div');
                info.className = 'cluster-task-info';
                const typeEl = document.createElement('span');
                typeEl.className = 'cluster-task-type';
                typeEl.textContent = task.type || 'task';
                const metaEl = document.createElement('span');
                metaEl.className = 'cluster-task-meta';
                metaEl.textContent = [clusterName, describeTask(task)].filter(Boolean).join(' · ');
                info.append(typeEl, metaEl);

                const time = document.createElement('span');
                time.className = 'cluster-task-time';
                time.textContent = formatTaskTime(task.starttime);

                row.append(statusEl, info, time);
                clusterTasksList.appendChild(row);
            });
        } catch (error) {
            clusterTasksList.innerHTML = '';
            if (clusterTasksCount) clusterTasksCount.textContent = '';
            const failed = chrome.i18n.getMessage('tasksLoadFailed') || 'Could not load cluster tasks.';
            const raw = error && error.message ? String(error.message) : '';
            const detail = raw.includes('Permission') || raw.includes('401') || raw.includes('403')
                ? ' The API token cannot read cluster tasks.'
                : '';
            clusterTasksList.textContent = `${failed}${detail}`;
        } finally {
            clusterTasksLoading = false;
        }
    }

    function backupJobEnabled(job) {
        return job?.enabled !== 0 && job?.enabled !== false && job?.enabled !== '0';
    }

    function formatBackupGuests(job) {
        if (job?.all === 1 || job?.all === true || job?.all === '1') return 'all';
        if (job?.pool) return String(job.pool);
        return String(job?.vmid || '')
            .split(',')
            .map((part) => part.trim())
            .filter(Boolean)
            .join(', ');
    }

    async function renderBackupJobsPanel() {
        if (!backupJobsPanel || !backupJobsList) return;
        if (!hasConfiguredCluster()) {
            backupJobsPanel.classList.add('hidden');
            backupJobsList.innerHTML = '';
            backupJobsCache = [];
            if (backupJobsCount) backupJobsCount.textContent = '';
            return;
        }
        const targets = taskClusterTargets().filter((entry) => entry.api?.getBackupJobs);
        if (!targets.length) {
            backupJobsPanel.classList.add('hidden');
            backupJobsList.innerHTML = '';
            backupJobsCache = [];
            if (backupJobsCount) backupJobsCount.textContent = '';
            return;
        }
        backupJobsPanel.classList.remove('hidden');
        try {
            const rows = [];
            for (const entry of targets) {
                const jobs = await entry.api.getBackupJobs();
                (Array.isArray(jobs) ? jobs : []).forEach((job) => {
                    rows.push({ job, cluster: entry.cluster, api: entry.api });
                });
            }
            backupJobsCache = rows;
            backupJobsList.innerHTML = '';
            if (backupJobsCount) backupJobsCount.textContent = String(rows.length);
            if (!rows.length) {
                backupJobsList.textContent = chrome.i18n.getMessage('backupJobsEmpty') || 'No backup jobs.';
                return;
            }
            rows.forEach(({ job, cluster }) => {
                const row = document.createElement('div');
                row.className = 'backup-job-row';
                if (!backupJobEnabled(job)) row.classList.add('is-disabled');
                const enabledLabel = backupJobEnabled(job)
                    ? (chrome.i18n.getMessage('backupJobEnabled') || 'enabled')
                    : (chrome.i18n.getMessage('backupJobDisabled') || 'disabled');
                const title = document.createElement('div');
                title.className = 'backup-job-title';
                title.textContent = job.id || '';
                const meta = document.createElement('div');
                meta.className = 'backup-job-meta';
                meta.textContent = [
                    cluster.name,
                    job.schedule,
                    job.storage,
                    job.mode,
                    enabledLabel
                ].filter(Boolean).join(' · ');
                const guests = document.createElement('div');
                guests.className = 'backup-job-guests';
                guests.textContent = formatBackupGuests(job);
                row.append(title, meta, guests);
                backupJobsList.appendChild(row);
            });
        } catch (error) {
            backupJobsCache = [];
            backupJobsList.innerHTML = '';
            if (backupJobsCount) backupJobsCount.textContent = '';
            backupJobsList.textContent = chrome.i18n.getMessage('backupJobsLoadFailed') || 'Could not load backup jobs.';
        }
    }

    function backupStoragesForGuest(guest) {
        const names = new Set();
        allResources.forEach((resource) => {
            if (resource.type !== 'storage') return;
            if (guest?.node && resource.node && resource.node !== guest.node) return;
            if (guest?.__clusterId && resource.__clusterId && resource.__clusterId !== guest.__clusterId) return;
            const content = String(resource.content || '');
            if (content && !content.split(',').map((part) => part.trim()).includes('backup')) return;
            if (resource.storage) names.add(resource.storage);
        });
        return Array.from(names);
    }

    function closeBackupConfirm() {
        pendingBackup = null;
        backupConfirm?.classList.add('hidden');
        backupConfirmJobWrap?.classList.add('hidden');
        backupConfirmStorageWrap?.classList.add('hidden');
    }

    function openBackupConfirm(guest, resourceApi) {
        if (!backupConfirm || !guest) return;
        const guestName = guest.name || String(guest.vmid || '');
        const jobs = backupJobsCache
            .filter((entry) => !guest.__clusterId || entry.cluster.id === guest.__clusterId)
            .map((entry) => entry.job);
        pendingBackup = { guest, resourceApi, jobs };
        const plan = resolveManualBackupPlan(jobs, guest);
        backupConfirmText.textContent = `Start a backup of ${guestName}?`;
        backupConfirmJobWrap.classList.toggle('hidden', plan.kind !== 'choose-job');
        backupConfirmStorageWrap.classList.toggle('hidden', plan.kind !== 'choose-storage');
        if (plan.kind === 'choose-job' && backupConfirmJob) {
            backupConfirmJob.innerHTML = '';
            plan.jobs.forEach((job) => {
                const option = document.createElement('option');
                option.value = job.id;
                option.textContent = [job.id, job.storage, job.mode].filter(Boolean).join(' · ');
                backupConfirmJob.appendChild(option);
            });
        }
        if (plan.kind === 'choose-storage' && backupConfirmStorage) {
            backupConfirmStorage.innerHTML = '';
            backupStoragesForGuest(guest).forEach((storage) => {
                const option = document.createElement('option');
                option.value = storage;
                option.textContent = storage;
                backupConfirmStorage.appendChild(option);
            });
        }
        backupConfirm.classList.remove('hidden');
    }

    backupConfirmCancel?.addEventListener('click', () => {
        closeBackupConfirm();
    });

    backupConfirmStart?.addEventListener('click', async () => {
        if (!pendingBackup) return;
        const { guest, resourceApi, jobs } = pendingBackup;
        const plan = resolveManualBackupPlan(jobs, guest, {
            jobId: backupConfirmJob?.value,
            storage: backupConfirmStorage?.value
        });
        if (plan.kind !== 'single' || !plan.storage) {
            backupConfirmText.textContent = chrome.i18n.getMessage('backupConfirmNoStorage')
                || 'Choose a backup storage before starting.';
            return;
        }
        try {
            await resourceApi.startGuestBackup(guest.node, {
                vmid: guest.vmid,
                storage: plan.storage,
                mode: plan.mode || 'snapshot'
            });
            closeBackupConfirm();
            await renderClusterTasksPanel();
        } catch (error) {
            backupConfirmText.textContent = `${chrome.i18n.getMessage('backupStartFailed') || 'Backup failed:'} ${error.message || error}`;
        }
    });

    clusterTasksRefreshBtn?.addEventListener('click', () => {
        renderClusterTasksPanel();
    });

    function isValidSnapshotName(name) {
        return /^[A-Za-z][A-Za-z0-9_-]{0,39}$/.test(String(name || ''));
    }

    function formatSnapshotTimestamp(snaptime) {
        const seconds = Number(snaptime);
        if (!Number.isFinite(seconds) || seconds <= 0) return '';
        try {
            return new Date(seconds * 1000).toLocaleString();
        } catch (_error) {
            return '';
        }
    }

    function setSnapshotsFeedback(section, message, level = 'info') {
        const feedback = section.querySelector('.snapshots-feedback');
        if (!feedback) return;
        feedback.textContent = message || '';
        feedback.classList.remove('is-error', 'is-success');
        if (level === 'error') feedback.classList.add('is-error');
        if (level === 'success') feedback.classList.add('is-success');
    }

    async function renderSnapshotsList(section, listEl, res, resourceApi) {
        if (!listEl) return;
        listEl.innerHTML = '';
        const loadingMessage = chrome.i18n.getMessage('snapshotsLoading') || 'Loading snapshots...';
        listEl.textContent = loadingMessage;
        try {
            const snapshots = await resourceApi.getSnapshots(res.node, res.type, res.vmid);
            listEl.innerHTML = '';
            if (!Array.isArray(snapshots) || snapshots.length === 0) {
                listEl.textContent = chrome.i18n.getMessage('snapshotsEmpty') || 'No snapshots yet.';
                return;
            }
            const sorted = [...snapshots].sort((a, b) => {
                if (a.name === 'current') return 1;
                if (b.name === 'current') return -1;
                return Number(b.snaptime || 0) - Number(a.snaptime || 0);
            });
            sorted.forEach((snap) => {
                const row = document.createElement('div');
                row.className = 'snapshot-row';
                if (snap.name === 'current') row.classList.add('is-current');
                const info = document.createElement('div');
                info.className = 'snapshot-info';
                const name = document.createElement('span');
                name.className = 'snapshot-name';
                name.textContent = snap.name === 'current'
                    ? `${snap.name} (${chrome.i18n.getMessage('snapshotsCurrentLabel') || 'current state'})`
                    : snap.name;
                info.appendChild(name);
                const meta = document.createElement('span');
                meta.className = 'snapshot-meta';
                const parts = [];
                const ts = formatSnapshotTimestamp(snap.snaptime);
                if (ts) parts.push(ts);
                if (snap.description) parts.push(snap.description);
                meta.textContent = parts.join(' — ');
                info.appendChild(meta);
                row.appendChild(info);

                if (snap.name !== 'current') {
                    const rollbackBtn = document.createElement('button');
                    rollbackBtn.type = 'button';
                    rollbackBtn.className = 'snapshots-rollback-btn';
                    rollbackBtn.textContent = chrome.i18n.getMessage('snapshotsRollbackBtn') || 'Rollback';
                    let pendingRollback = false;
                    rollbackBtn.addEventListener('click', async (event) => {
                        event.stopPropagation();
                        if (!pendingRollback && !skipPowerConfirmations) {
                            pendingRollback = true;
                            const previousLabel = rollbackBtn.textContent;
                            rollbackBtn.textContent = chrome.i18n.getMessage('snapshotsConfirmRollback') || 'Click again to rollback';
                            rollbackBtn.classList.add('confirm-pending');
                            setTimeout(() => {
                                pendingRollback = false;
                                rollbackBtn.textContent = previousLabel;
                                rollbackBtn.classList.remove('confirm-pending');
                            }, POWER_CONFIRM_TIMEOUT_MS);
                            return;
                        }
                        pendingRollback = false;
                        rollbackBtn.classList.remove('confirm-pending');
                        rollbackBtn.disabled = true;
                        try {
                            await resourceApi.rollbackSnapshot(res.node, res.type, res.vmid, snap.name);
                            setSnapshotsFeedback(section, chrome.i18n.getMessage('snapshotsRollbackSuccess') || 'Rollback queued.', 'success');
                            setTimeout(() => renderSnapshotsList(section, listEl, res, resourceApi), 2500);
                        } catch (error) {
                            setSnapshotsFeedback(section, `${chrome.i18n.getMessage('snapshotsActionFailed') || 'Snapshot action failed:'} ${error.message || error}`, 'error');
                        } finally {
                            rollbackBtn.disabled = false;
                            rollbackBtn.textContent = chrome.i18n.getMessage('snapshotsRollbackBtn') || 'Rollback';
                        }
                    });

                    const deleteBtn = document.createElement('button');
                    deleteBtn.type = 'button';
                    deleteBtn.className = 'snapshots-delete-btn';
                    deleteBtn.textContent = chrome.i18n.getMessage('snapshotsDeleteBtn') || 'Delete';
                    let pendingDelete = false;
                    deleteBtn.addEventListener('click', async (event) => {
                        event.stopPropagation();
                        if (!pendingDelete && !skipPowerConfirmations) {
                            pendingDelete = true;
                            const previousLabel = deleteBtn.textContent;
                            deleteBtn.textContent = chrome.i18n.getMessage('snapshotsConfirmDelete') || 'Click again to delete';
                            deleteBtn.classList.add('confirm-pending');
                            setTimeout(() => {
                                pendingDelete = false;
                                deleteBtn.textContent = previousLabel;
                                deleteBtn.classList.remove('confirm-pending');
                            }, POWER_CONFIRM_TIMEOUT_MS);
                            return;
                        }
                        pendingDelete = false;
                        deleteBtn.classList.remove('confirm-pending');
                        deleteBtn.disabled = true;
                        try {
                            await resourceApi.deleteSnapshot(res.node, res.type, res.vmid, snap.name);
                            setSnapshotsFeedback(section, chrome.i18n.getMessage('snapshotsDeletedSuccess') || 'Snapshot deleted.', 'success');
                            setTimeout(() => renderSnapshotsList(section, listEl, res, resourceApi), 1500);
                        } catch (error) {
                            setSnapshotsFeedback(section, `${chrome.i18n.getMessage('snapshotsActionFailed') || 'Snapshot action failed:'} ${error.message || error}`, 'error');
                        } finally {
                            deleteBtn.disabled = false;
                            deleteBtn.textContent = chrome.i18n.getMessage('snapshotsDeleteBtn') || 'Delete';
                        }
                    });

                    const actions = document.createElement('div');
                    actions.className = 'snapshot-actions';
                    actions.append(rollbackBtn, deleteBtn);
                    row.appendChild(actions);
                } else {
                    row.appendChild(document.createElement('div'));
                }
                listEl.appendChild(row);
            });
        } catch (error) {
            listEl.innerHTML = '';
            listEl.textContent = chrome.i18n.getMessage('snapshotsLoadFailed') || 'Could not load snapshots.';
            setSnapshotsFeedback(section, error.message || String(error), 'error');
        }
    }

    function setupSnapshotsSection(item, res, resourceApi) {
        const section = item.querySelector('.snapshots-section');
        if (!section) return;
        if (!resourceApi || !res || (res.type !== 'qemu' && res.type !== 'lxc') || !res.vmid) {
            section.classList.add('hidden');
            return;
        }
        section.classList.remove('hidden');
        const list = section.querySelector('.snapshots-list');
        const createBtn = section.querySelector('.snapshots-create-btn');
        const form = section.querySelector('.snapshots-create-form');
        const nameInput = section.querySelector('.snapshots-name-input');
        const descInput = section.querySelector('.snapshots-description-input');
        const confirmBtn = section.querySelector('.snapshots-confirm-btn');
        const cancelBtn = section.querySelector('.snapshots-cancel-btn');

        let loaded = false;
        const ensureLoaded = () => {
            if (loaded) return;
            loaded = true;
            renderSnapshotsList(section, list, res, resourceApi);
        };
        // Lazy-load when item is expanded
        if (item.classList.contains('expanded')) {
            ensureLoaded();
        } else {
            const observer = new MutationObserver(() => {
                if (item.classList.contains('expanded')) {
                    ensureLoaded();
                    observer.disconnect();
                }
            });
            observer.observe(item, { attributes: true, attributeFilter: ['class'] });
        }

        createBtn?.addEventListener('click', (event) => {
            event.stopPropagation();
            form?.classList.remove('hidden');
            if (nameInput) {
                nameInput.value = '';
                nameInput.focus();
            }
            if (descInput) descInput.value = '';
            setSnapshotsFeedback(section, '');
        });

        cancelBtn?.addEventListener('click', (event) => {
            event.stopPropagation();
            form?.classList.add('hidden');
            setSnapshotsFeedback(section, '');
        });

        confirmBtn?.addEventListener('click', async (event) => {
            event.stopPropagation();
            const name = String(nameInput?.value || '').trim();
            const description = String(descInput?.value || '').trim();
            if (!isValidSnapshotName(name)) {
                setSnapshotsFeedback(section, chrome.i18n.getMessage('snapshotsCreatePromptInvalid') || 'Invalid snapshot name.', 'error');
                return;
            }
            confirmBtn.disabled = true;
            try {
                await resourceApi.createSnapshot(res.node, res.type, res.vmid, name, description);
                setSnapshotsFeedback(section, chrome.i18n.getMessage('snapshotsCreatedSuccess') || 'Snapshot created.', 'success');
                form?.classList.add('hidden');
                setTimeout(() => renderSnapshotsList(section, list, res, resourceApi), 1500);
            } catch (error) {
                setSnapshotsFeedback(section, `${chrome.i18n.getMessage('snapshotsActionFailed') || 'Snapshot action failed:'} ${error.message || error}`, 'error');
            } finally {
                confirmBtn.disabled = false;
            }
        });
    }
});
