/**
 * Backup-Jobs: deckende Jobs und Startplan für den manuellen Gast-Backup.
 *
 * Ein aktiver Job deckt den Gast, wenn VMID-Auswahl bzw. all/pool und der
 * Node-Bereich passen. Deaktivierte Jobs bleiben sichtbar, liefern aber
 * weder Storage noch Modus.
 */

function isEnabled(job) {
    return job?.enabled !== 0 && job?.enabled !== false && job?.enabled !== '0';
}

function parseIdList(value) {
    return String(value || '')
        .split(/[,\s]+/)
        .map((part) => part.trim())
        .filter(Boolean);
}

export function jobCoversGuest(job, guest) {
    if (!job || !guest || !isEnabled(job)) return false;
    if (job.node && guest.node && String(job.node) !== String(guest.node)) return false;

    const vmid = String(guest.vmid || '');
    if (!vmid) return false;
    if (parseIdList(job.exclude).includes(vmid)) return false;

    if (job.all === 1 || job.all === true || job.all === '1') return true;
    if (job.pool) return Boolean(guest.pool) && String(job.pool) === String(guest.pool);
    return parseIdList(job.vmid).includes(vmid);
}

export function coveringBackupJobs(jobs, guest) {
    return (Array.isArray(jobs) ? jobs : []).filter((job) => jobCoversGuest(job, guest));
}

export function resolveManualBackupPlan(jobs, guest, chosen = {}) {
    const covering = coveringBackupJobs(jobs, guest);
    if (covering.length === 1) {
        return {
            kind: 'single',
            storage: covering[0].storage || '',
            mode: covering[0].mode || 'snapshot',
            job: covering[0]
        };
    }
    if (covering.length > 1) {
        const selected = covering.find((job) => String(job.id) === String(chosen.jobId || ''));
        if (!selected) {
            return { kind: 'choose-job', jobs: covering };
        }
        return {
            kind: 'single',
            storage: selected.storage || '',
            mode: selected.mode || 'snapshot',
            job: selected
        };
    }
    const storage = String(chosen.storage || '').trim();
    if (!storage) {
        return { kind: 'choose-storage', mode: 'snapshot' };
    }
    return { kind: 'single', storage, mode: 'snapshot' };
}
