export const SETTINGS_MIGRATION_VERSION = 1;

export async function migrateSettingsForward() {
    try {
        const stored = await chrome.storage.local.get([
            'settingsMigrationVersion',
            'sshExportFormat',
            'clusters',
            'apiToken',
            'theme'
        ]);
        if (Number(stored.settingsMigrationVersion) >= SETTINGS_MIGRATION_VERSION) {
            return { ok: true, migrated: false };
        }

        const payload = { settingsMigrationVersion: SETTINGS_MIGRATION_VERSION };
        if (!stored.sshExportFormat) {
            payload.sshExportFormat = 'openssh';
        }
        await chrome.storage.local.set(payload);
        return { ok: true, migrated: true };
    } catch (error) {
        return {
            ok: false,
            migrated: false,
            error: error?.message || 'Migration failed.'
        };
    }
}
