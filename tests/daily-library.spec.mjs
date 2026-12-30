import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';
import { Buffer } from 'buffer';

async function importLib(relativePath) {
  const modulePath = path.resolve(path.dirname(new URL(import.meta.url).pathname), relativePath);
  const moduleSource = fs.readFileSync(modulePath, 'utf8');
  const moduleUrl = `data:text/javascript;base64,${Buffer.from(moduleSource, 'utf8').toString('base64')}`;
  return import(moduleUrl);
}

const apiMod = await importLib('../lib/proxmox-api.js');
const scriptsMod = await importLib('../lib/community-scripts.js');
const sshMod = await importLib('../lib/ssh-config-export.js');

const { ProxmoxAPI, categorizeConnectionError } = apiMod;
const { normalizeGitHubTree } = scriptsMod;
const { isLinuxResource, collectSshExportTargets } = sshMod;

test('categorizes certificate and TLS failures separately', () => {
  expect(categorizeConnectionError(new Error('certificate verify failed'))).toBe('selfsigned');
  expect(categorizeConnectionError(new Error('SSL handshake failed'))).toBe('tls');
  expect(categorizeConnectionError(new Error('TLS alert'))).toBe('tls');
});

test('console URL and session check use the failover host', async () => {
  const api = new ProxmoxAPI('https://pve-primary.test:8006', 'user@pve!t=secret', ['https://pve-failover.test:8006']);
  api.currentUrl = 'https://pve-failover.test:8006';

  expect(api.getConsoleUrl('pve1', 'qemu', 101, 'web')).toContain('https://pve-failover.test:8006/');
  expect(api.getConsoleUrl('pve1', 'node', null, 'pve1')).toContain('https://pve-failover.test:8006/');

  const seen = [];
  const previousChrome = globalThis.chrome;
  const previousFetch = globalThis.fetch;
  globalThis.chrome = {
    cookies: {
      get: async ({ url }) => {
        seen.push(url);
        return null;
      },
      getAll: async () => []
    }
  };
  globalThis.fetch = async (url) => {
    seen.push(String(url));
    return { status: 401, json: async () => ({}) };
  };

  try {
    await api.checkSession();
  } finally {
    globalThis.chrome = previousChrome;
    globalThis.fetch = previousFetch;
  }

  const failoverAt = seen.findIndex((url) => String(url).includes('pve-failover.test'));
  const primaryAt = seen.findIndex((url) => String(url).includes('pve-primary.test'));
  expect(failoverAt).toBeGreaterThanOrEqual(0);
  if (primaryAt !== -1) expect(failoverAt).toBeLessThan(primaryAt);
});

test('SPICE is offered only for qxl or spice displays', async () => {
  const api = new ProxmoxAPI('https://example.test', 'user@pve!t=secret');
  api.getVMConfig = async () => ({ vga: 'virtio' });
  expect(await api.isSpiceEnabled('pve1', 'qemu', 100)).toBe(false);

  api.getVMConfig = async () => ({ vga: 'virtio-vga' });
  expect(await api.isSpiceEnabled('pve1', 'qemu', 100)).toBe(false);

  api.getVMConfig = async () => ({ vga: 'std' });
  expect(await api.isSpiceEnabled('pve1', 'qemu', 100)).toBe(false);

  api.getVMConfig = async () => ({ vga: 'qxl' });
  expect(await api.isSpiceEnabled('pve1', 'qemu', 100)).toBe(true);

  api.getVMConfig = async () => ({ vga: 'type=spice,memory=32' });
  expect(await api.isSpiceEnabled('pve1', 'qemu', 100)).toBe(true);
});

test('LXC details read a non-eth0 address and rootfs plus mount disks', async () => {
  const api = new ProxmoxAPI('https://example.test', 'user@pve!t=secret');
  api.fetch = async (endpoint) => {
    if (endpoint.endsWith('/config')) {
      return {
        ostype: 'debian',
        rootfs: 'local-lvm:vm-110-disk-0,size=8G',
        mp0: 'local:110/vm-110-disk-1,size=2G'
      };
    }
    if (endpoint.endsWith('/status/current')) {
      return { disk: 1024, status: 'running' };
    }
    if (endpoint.endsWith('/interfaces')) {
      return [
        { name: 'lo', inet: '127.0.0.1/8' },
        { name: 'eth1', inet: '10.20.30.40/24' }
      ];
    }
    throw new Error(`unexpected endpoint ${endpoint}`);
  };

  const details = await api.getResourceDetails({
    type: 'lxc',
    node: 'pve1',
    vmid: 110,
    status: 'running',
    maxdisk: 8 * 1024 * 1024 * 1024
  });

  expect(details.ip).toBe('10.20.30.40');
  expect(details.disks.map((disk) => disk.name)).toEqual(expect.arrayContaining(['ROOTFS', 'MP0']));
});

test('colliding script names keep a public guide slug', () => {
  const parsed = normalizeGitHubTree([
    { type: 'blob', path: 'ct/docker.sh' },
    { type: 'blob', path: 'vm/docker.sh' }
  ]);
  const container = parsed.find((item) => item.scriptPath === 'ct/docker.sh');
  const vm = parsed.find((item) => item.scriptPath === 'vm/docker.sh');
  expect(container.slug).not.toBe(vm.slug);
  expect(container.guideSlug || container.slug).toBe('docker');
  expect(vm.guideSlug).toBe('docker');
});

test('Linux detection accepts Proxmox l26 and rejects unrelated l-prefixes', () => {
  expect(isLinuxResource('qemu', 'l26')).toBe(true);
  expect(isLinuxResource('qemu', 'Linux 2.6+')).toBe(true);
  expect(isLinuxResource('qemu', 'legacy-appliance')).toBe(false);
  expect(isLinuxResource('lxc', '')).toBe(true);
});

test('SSH export includes an LXC whose address is not on eth0', async () => {
  const clusters = {
    lab: {
      id: 'lab',
      name: 'Lab',
      proxmoxUrl: 'https://pve-lab.test:8006',
      apiToken: 'user@pve!t=secret',
      isEnabled: true
    }
  };

  const api = new ProxmoxAPI('https://pve-lab.test:8006', 'user@pve!t=secret');
  api.getResources = async () => ([
    { type: 'lxc', vmid: 110, name: 'dns', node: 'pve1', status: 'running', maxdisk: 8 }
  ]);
  api.fetch = async (endpoint) => {
    if (endpoint.endsWith('/config')) {
      return { ostype: 'debian', rootfs: 'local-lvm:vm-110-disk-0,size=8G' };
    }
    if (endpoint.endsWith('/status/current')) {
      return { disk: 1, status: 'running' };
    }
    if (endpoint.endsWith('/interfaces')) {
      return [{ name: 'eth1', inet: '10.20.30.40/24' }];
    }
    throw new Error(`unexpected endpoint ${endpoint}`);
  };

  const { targets } = await collectSshExportTargets(clusters, () => api);

  expect(targets).toHaveLength(1);
  expect(targets[0].ip).toBe('10.20.30.40');
});

const backupMod = await importLib('../lib/backup-jobs.js');
const { resolveManualBackupPlan, jobCoversGuest } = backupMod;

test('disabled backup jobs stay visible to callers but do not cover a guest', () => {
  const guest = { vmid: 201, node: 'pve-prod-01' };
  const disabled = { id: 'old-job', enabled: 0, vmid: '201', node: 'pve-prod-01', storage: 'other-store', mode: 'stop' };
  expect(jobCoversGuest(disabled, guest)).toBe(false);
  expect(resolveManualBackupPlan([disabled], guest)).toEqual({ kind: 'choose-storage', mode: 'snapshot' });
});

test('one covering backup job supplies storage and mode', () => {
  const guest = { vmid: 201, node: 'pve-prod-01' };
  const job = { id: 'daily-web', enabled: 1, vmid: '201', node: 'pve-prod-01', storage: 'backup-store', mode: 'snapshot' };
  expect(resolveManualBackupPlan([job], guest)).toMatchObject({
    kind: 'single',
    storage: 'backup-store',
    mode: 'snapshot'
  });
});

test('several covering backup jobs require a choice', () => {
  const guest = { vmid: 201, node: 'pve-prod-01' };
  const jobs = [
    { id: 'daily-web', enabled: 1, vmid: '201', storage: 'backup-store', mode: 'snapshot' },
    { id: 'nightly', enabled: 1, all: 1, storage: 'other-store', mode: 'stop' }
  ];
  expect(resolveManualBackupPlan(jobs, guest).kind).toBe('choose-job');
  expect(resolveManualBackupPlan(jobs, guest, { jobId: 'nightly' })).toMatchObject({
    kind: 'single',
    storage: 'other-store',
    mode: 'stop'
  });
});

test('floating window restores remembered size and stays on a screen', async () => {
  const created = [];
  const store = {
    floatingWindowGeometry: { width: 980, height: 700, left: 8000, top: 8000 }
  };
  globalThis.chrome = {
    runtime: { getURL: (relative) => `chrome-extension://proxmux/${relative}` },
    storage: {
      local: {
        get: async (keys) => {
          const list = Array.isArray(keys) ? keys : [keys];
          return list.reduce((acc, key) => ({ ...acc, [key]: store[key] }), {});
        },
        set: async (values) => Object.assign(store, values),
        remove: async (key) => { delete store[key]; }
      }
    },
    windows: {
      get: async () => { throw new Error('missing'); },
      update: async () => ({}),
      create: async (opts) => {
        created.push(opts);
        return { id: 9, ...opts };
      },
      getLastFocused: async () => ({ id: 1, left: 0, top: 0, width: 1400, height: 900 })
    },
    tabs: { query: async () => [] },
    system: {
      display: {
        getInfo: async () => ([{ isPrimary: true, bounds: { left: 0, top: 0, width: 1920, height: 1080 } }])
      }
    }
  };

  const launcher = await importLib('../lib/window-launcher.js');
  await launcher.openOrFocusFloatingWindow();
  expect(created).toHaveLength(1);
  expect(created[0].width).toBe(980);
  expect(created[0].height).toBe(700);
  expect(created[0].left).toBeGreaterThanOrEqual(0);
  expect(created[0].left).toBeLessThan(1920);
  expect(created[0].top).toBeGreaterThanOrEqual(0);
  expect(created[0].top).toBeLessThan(1080);
  expect(created[0].focused).toBe(true);
  expect(created[0].type).toBe('popup');
});

test('floating window remembers a moved position when bounds events are missing', async () => {
  const created = [];
  const store = {
    floatingWindowGeometry: { width: 900, height: 700, left: 80, top: 60 }
  };
  let liveWindow = null;
  const focusListeners = [];
  globalThis.chrome = {
    runtime: { getURL: (relative) => `chrome-extension://proxmux/${relative}` },
    storage: {
      local: {
        get: async (keys) => {
          const list = Array.isArray(keys) ? keys : [keys];
          return list.reduce((acc, key) => ({ ...acc, [key]: store[key] }), {});
        },
        set: async (values) => Object.assign(store, values),
        remove: async (key) => { delete store[key]; }
      }
    },
    windows: {
      get: async (windowId) => {
        if (!liveWindow || liveWindow.id !== windowId) throw new Error('missing');
        return liveWindow;
      },
      update: async () => ({}),
      create: async (opts) => {
        created.push(opts);
        liveWindow = {
          id: 9,
          ...opts,
          tabs: [{ url: opts.url }]
        };
        return liveWindow;
      },
      getLastFocused: async () => ({ id: 1, left: 0, top: 0, width: 1400, height: 900 }),
      onFocusChanged: {
        addListener: (listener) => focusListeners.push(listener)
      }
    },
    tabs: { query: async () => [] }
  };

  const launcher = await importLib('../lib/window-launcher.js');
  launcher.startFloatingWindowGeometryWatch();
  await launcher.openOrFocusFloatingWindow();
  liveWindow = {
    ...liveWindow,
    left: 240,
    top: 160,
    width: 1040,
    height: 760
  };
  focusListeners.forEach((listener) => listener(9));
  await new Promise((resolve) => setTimeout(resolve, 30));

  expect(store.floatingWindowGeometry).toMatchObject({
    left: 240,
    top: 160,
    width: 1040,
    height: 760
  });

  liveWindow = null;
  delete store.floatingWindowId;
  await launcher.openOrFocusFloatingWindow();
  expect(created).toHaveLength(2);
  expect(created[1].left).toBe(240);
  expect(created[1].top).toBe(160);
  expect(created[1].width).toBe(1040);
  expect(created[1].height).toBe(760);
  launcher.stopFloatingWindowGeometryWatch?.();
});

test('forward migration writes missing defaults and keeps existing clusters', async () => {
  const storage = {
    clusters: {
      production: {
        id: 'production',
        name: 'Production',
        proxmoxUrl: 'https://pve-prod-01.lan:8006',
        apiToken: 'api-admin@pve!full-access=production-secret'
      }
    },
    apiToken: 'api-admin@pve!full-access=production-secret',
    theme: 'dark'
  };
  globalThis.chrome = {
    storage: {
      local: {
        get: async (keys) => {
          if (!keys) return { ...storage };
          const list = Array.isArray(keys) ? keys : [keys];
          return list.reduce((acc, key) => ({ ...acc, [key]: storage[key] }), {});
        },
        set: async (values) => {
          Object.assign(storage, values || {});
        }
      }
    }
  };

  const migration = await importLib('../lib/settings-migration.js');
  const result = await migration.migrateSettingsForward();
  expect(result.ok).toBe(true);
  expect(storage.sshExportFormat).toBe('openssh');
  expect(storage.clusters.production.apiToken).toContain('production-secret');
  expect(storage.theme).toBe('dark');
});

test('failed forward migration deletes nothing', async () => {
  const storage = {
    clusters: {
      production: {
        id: 'production',
        proxmoxUrl: 'https://pve-prod-01.lan:8006',
        apiToken: 'kept-token'
      }
    },
    apiToken: 'kept-token'
  };
  globalThis.chrome = {
    storage: {
      local: {
        get: async () => ({ ...storage }),
        set: async () => {
          throw new Error('storage write failed');
        },
        remove: async (keys) => {
          const list = Array.isArray(keys) ? keys : [keys];
          list.forEach((key) => delete storage[key]);
        }
      }
    }
  };

  const migration = await importLib('../lib/settings-migration.js');
  const result = await migration.migrateSettingsForward();
  expect(result.ok).toBe(false);
  expect(storage.clusters.production.apiToken).toBe('kept-token');
  expect(storage.apiToken).toBe('kept-token');
});

test('firefox host pattern covers port 8006 without putting the port in the pattern', async () => {
  const runtime = await importLib('../lib/browser-runtime.js');
  expect(runtime.hostPermissionPattern('https://pve.example:8006', { firefox: true })).toBe('https://pve.example/*');
  expect(runtime.hostPermissionPattern('https://pve.example:8006', { firefox: false })).toBe('https://pve.example:8006/*');
});

test('firefox session proof rejects a cookie when the ticket request fails', async () => {
  const previousChrome = globalThis.chrome;
  const previousBrowser = globalThis.browser;
  const previousFetch = globalThis.fetch;
  globalThis.browser = {
    runtime: { getBrowserInfo: async () => ({ name: 'Firefox' }) }
  };
  globalThis.chrome = {
    cookies: {
      get: async () => ({ name: 'PVEAuthCookie', value: 'stale-ticket' }),
      getAll: async () => ([{ name: 'PVEAuthCookie', value: 'stale-ticket' }])
    }
  };
  globalThis.fetch = async () => ({ status: 401, json: async () => ({}) });

  try {
    const api = new ProxmoxAPI('https://pve.example:8006', 'user@pve!t=secret');
    expect(await api.checkSession()).toBe(false);
  } finally {
    globalThis.chrome = previousChrome;
    globalThis.browser = previousBrowser;
    globalThis.fetch = previousFetch;
  }
});

