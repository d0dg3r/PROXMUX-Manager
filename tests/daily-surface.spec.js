const { test, expect } = require('@playwright/test');
const path = require('path');
const fs = require('fs');
const http = require('http');

const projectRoot = path.resolve(__dirname, '..');

function cluster(id, name, host) {
  return {
    id,
    name,
    proxmoxUrl: `https://${host}:8006`,
    apiUser: 'api-admin@pve',
    apiTokenId: 'full-access',
    apiSecret: `${id}-secret`,
    apiToken: `api-admin@pve!full-access=${id}-secret`,
    failoverUrls: [],
    isEnabled: true
  };
}

test.describe('PROXMUX daily surface regressions', () => {
  let staticServer;
  let staticBaseUrl;

  test.beforeAll(async () => {
    staticServer = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      const safePath = path.normalize(urlPath).replace(/^(\.\.[/\\])+/, '');
      let filePath = path.resolve(projectRoot, `.${safePath}`);
      if (!filePath.startsWith(projectRoot)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.writeHead(404);
        res.end('Not Found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      const mime = {
        '.html': 'text/html; charset=utf-8',
        '.js': 'text/javascript; charset=utf-8',
        '.css': 'text/css; charset=utf-8',
        '.json': 'application/json; charset=utf-8',
        '.png': 'image/png',
        '.svg': 'image/svg+xml'
      }[ext] || 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': mime });
      res.end(fs.readFileSync(filePath));
    });
    await new Promise((resolve) => staticServer.listen(0, '127.0.0.1', resolve));
    staticBaseUrl = `http://127.0.0.1:${staticServer.address().port}`;
  });

  test.afterAll(async () => {
    if (!staticServer) return;
    await new Promise((resolve) => staticServer.close(resolve));
  });

  async function openPopup(page, fixture) {
    await page.addInitScript((input) => {
      const stored = sessionStorage.getItem('proxmux-daily-storage');
      const storage = stored ? JSON.parse(stored) : { ...input.storage };
      const persist = () => sessionStorage.setItem('proxmux-daily-storage', JSON.stringify(storage));
      persist();

      const resolveGet = (keys) => {
        if (!keys) return { ...storage };
        if (Array.isArray(keys)) return keys.reduce((acc, key) => ({ ...acc, [key]: storage[key] }), {});
        if (typeof keys === 'string') return { [keys]: storage[keys] };
        return Object.keys(keys).reduce((acc, key) => ({ ...acc, [key]: storage[key] ?? keys[key] }), {});
      };

      window.__openedTabs = [];
      window.__vzdumpCalls = [];
      window.__permissionChecks = [];
      window.__downloadOpens = [];
      window.__downloadListeners = [];
      window.__closed = false;
      window.__removedWindows = [];
      const originalClose = window.close.bind(window);
      window.close = () => {
        window.__closed = true;
      };

      const chromeMock = {
        runtime: {
          lastError: null,
          getURL: (relative = '') => `${window.location.origin}/${String(relative).replace(/^\/+/, '')}`
        },
        i18n: { getMessage: () => '' },
        storage: {
          local: {
            get: async (keys) => resolveGet(keys),
            set: async (values) => {
              Object.assign(storage, values || {});
              persist();
            },
            remove: async (keys) => {
              const list = Array.isArray(keys) ? keys : [keys];
              list.forEach((key) => delete storage[key]);
              persist();
            }
          }
        },
        permissions: {
          contains: (permissions, cb) => {
            window.__permissionChecks.push(permissions);
            cb(true);
          },
          request: (permissions, cb) => {
            window.__permissionChecks.push(permissions);
            cb(true);
          }
        },
        windows: {
          getCurrent: async () => input.windowInfo || { id: 1, type: 'normal' },
          get: async (id) => ({ id, type: 'normal', tabs: [] }),
          update: async (id, info) => ({ id, ...info }),
          create: async () => ({ id: 2, type: 'popup' }),
          remove: async (id) => {
            window.__removedWindows.push(id);
          }
        },
        sidePanel: { open: async () => {} },
        tabs: {
          create: async (opts) => {
            window.__openedTabs.push(opts);
            return { id: 10 + window.__openedTabs.length, url: opts?.url };
          },
          update: async () => ({ id: 10 }),
          query: async () => [],
          get: async (id) => ({ id, status: 'complete' }),
          onUpdated: { addListener: () => {}, removeListener: () => {} }
        },
        scripting: { executeScript: async () => [{ result: true }] },
        downloads: {
          download: (_options, cb) => {
            cb?.(1);
            window.__downloadListeners.forEach((listener) => listener({ id: 1, state: { current: 'complete' } }));
          },
          open: async (downloadId) => {
            window.__downloadOpens.push(downloadId);
          },
          onChanged: {
            addListener: (listener) => window.__downloadListeners.push(listener),
            removeListener: (listener) => {
              window.__downloadListeners = window.__downloadListeners.filter((item) => item !== listener);
            }
          }
        },
        cookies: {
          get: async () => (input.sessionOk ? { name: 'PVEAuthCookie', value: 'ticket' } : null),
          getAll: async () => []
        }
      };

      const json = (data, status = 200) => new Response(JSON.stringify(data), {
        status,
        headers: { 'content-type': 'application/json' }
      });

      const realFetch = window.fetch.bind(window);
      window.fetch = async (request, init = {}) => {
        const requestUrl = typeof request === 'string' ? request : request?.url;
        if (!requestUrl) return realFetch(request, init);

        if (input.failHosts?.some((host) => requestUrl.includes(host))) {
          throw new TypeError('Failed to fetch: certificate verify failed');
        }

        const host = Object.keys(input.resourcesByHost || {}).find((name) => requestUrl.includes(name));
        if (requestUrl.includes('/api2/json/version')) {
          return json({ data: { version: '8.2.4' } });
        }
        if (requestUrl.includes('/api2/json/cluster/resources') && host) {
          return json({ data: input.resourcesByHost[host] });
        }
        if (/\/api2\/json\/nodes\/[^/]+\/status(?:\?|$)/.test(requestUrl)) {
          return json({ data: { pveversion: input.nodePveVersion || 'pve-manager/9.1.1/deadbeef' } });
        }
        if (requestUrl.includes('/api2/json/cluster/backup')) {
          return json({ data: input.backupJobs || [] });
        }
        if (requestUrl.includes('/api2/json/cluster/tasks')) {
          return json({ data: input.clusterTasks || [] });
        }
        if (requestUrl.includes('/vzdump')) {
          window.__vzdumpCalls = window.__vzdumpCalls || [];
          const rawBody = init.body;
          const body = rawBody && typeof rawBody.toString === 'function' && typeof rawBody !== 'string'
            ? rawBody.toString()
            : String(rawBody || '');
          window.__vzdumpCalls.push({ url: requestUrl, body });
          input.clusterTasks = [
            ...(input.clusterTasks || []),
            { type: 'vzdump', id: '201', node: 'pve-prod-01', status: 'OK', starttime: 1700000200, endtime: 1700000300 }
          ];
          return json({ data: 'UPID:pve-prod-01:00000001:vzdump' });
        }
        if (requestUrl.includes('/api2/json/access/ticket')) {
          return json({ data: input.sessionOk ? { username: 'root@pam' } : {} }, input.sessionOk ? 200 : 401);
        }
        if (requestUrl.includes('/spiceproxy')) {
          return json({ data: { type: 'spice', host: 'pve-prod-01.lan', 'tls-port': 61000 } });
        }
        if (requestUrl.includes('/config')) {
          return json({ data: input.config || { ostype: 'l26', scsi0: 'local-lvm:vm-201-disk-0,size=32G' } });
        }
        if (requestUrl.includes('/status/current')) {
          return json({
            data: {
              status: 'running',
              disk: 4 * 1024 * 1024 * 1024,
              diskread: 2048,
              diskwrite: 1024,
              netin: 4096,
              netout: 1024
            }
          });
        }
        if (requestUrl.includes('/agent/network-get-interfaces')) {
          return json({
            data: {
              result: [
                {
                  name: 'eth0',
                  'ip-addresses': [{ 'ip-address-type': 'ipv4', 'ip-address': input.guestIp || '10.0.0.21' }]
                }
              ]
            }
          });
        }
        if (requestUrl.includes('/interfaces')) {
          return json({ data: [{ name: 'eth1', inet: `${input.guestIp || '10.0.0.21'}/24` }] });
        }
        if (requestUrl.includes('/api2/json/')) {
          return json({ data: {} });
        }
        if (requestUrl.includes('api.github.com/repos/community-scripts/ProxmoxVE/git/trees/main')) {
          return json({ tree: input.scriptTree || [] });
        }
        if (requestUrl.includes('community-scripts.org/scripts/')) {
          window.__guideUrls = window.__guideUrls || [];
          window.__guideUrls.push(requestUrl);
          const slug = decodeURIComponent(requestUrl.split('/scripts/')[1] || '').split(/[?#]/)[0];
          const pageHtml = input.scriptPages?.[slug];
          return new Response(pageHtml || '<html><body><h1>Guide</h1></body></html>', {
            status: 200,
            headers: { 'content-type': 'text/html' }
          });
        }
        return realFetch(request, init);
      };

      window.chrome = chromeMock;
      globalThis.chrome = chromeMock;
      if (input.firefox) {
        const browserMock = {
          ...chromeMock,
          runtime: {
            ...chromeMock.runtime,
            getBrowserInfo: async () => ({ name: 'Firefox', version: '162.0' })
          },
          sidebarAction: { open: async () => { window.__sidebarOpened = true; } }
        };
        window.browser = browserMock;
        globalThis.browser = browserMock;
      }
      void originalClose;
    }, fixture);

    const pagePath = fixture.pagePath || '/popup/popup.html';
    await page.goto(`${staticBaseUrl}${pagePath}${fixture.view ? `?view=${fixture.view}` : ''}`);
  }

  const production = cluster('production', 'Production', 'pve-prod-01.lan');
  const lab = cluster('lab', 'Lab', 'pve-lab-01.lan');

  function baseStorage(overrides = {}) {
    return {
      theme: 'dark',
      displaySettings: { uptime: true, ip: true, os: true, vmid: true, tags: true },
      scriptsPanelCollapsed: true,
      activeClusterTabId: 'production',
      activeClusterId: 'production',
      clusters: { production },
      communityScriptsCatalogCacheV1: {
        source: 'fixture',
        updatedAt: Date.now(),
        schemaVersion: 2,
        scripts: []
      },
      ...overrides
    };
  }

  const runningGuest = {
    type: 'qemu',
    vmid: 201,
    name: 'prod-web-01',
    node: 'pve-prod-01',
    status: 'running',
    uptime: 100,
    cpu: 0.2,
    mem: 1,
    maxmem: 2,
    disk: 4,
    maxdisk: 8,
    diskread: 2048,
    diskwrite: 1024,
    netin: 4096,
    netout: 1024
  };

  test('node rows show the PVE version before uptime', async ({ page }) => {
    await openPopup(page, {
      storage: baseStorage({ displaySettings: { uptime: true, ip: true, os: false, vmid: true, tags: true } }),
      resourcesByHost: {
        'pve-prod-01.lan': [
          { type: 'node', node: 'pve-prod-01', status: 'online', uptime: 100, cpu: 0.1, mem: 1, maxmem: 2, disk: 1, maxdisk: 2 },
          runningGuest
        ]
      }
    });

    const node = page.locator('[data-id="node-production-pve-prod-01"]');
    await expect(node.locator('.node-version')).toBeVisible();
    await expect(node.locator('.node-version')).toHaveText('PVE 9.1.1');
    await expect(node.locator('.uptime')).toHaveText('1m');
    const order = await node.locator('.resource-subtitle').evaluate((subtitle) => (
      [...subtitle.children]
        .filter((child) => !child.classList.contains('hidden'))
        .map((child) => child.className)
    ));
    expect(order.findIndex((name) => name.includes('node-version'))).toBeLessThan(
      order.findIndex((name) => name.includes('uptime'))
    );
    await expect(page.locator('[data-id="vm-production-201"] .node-version')).toBeHidden();
  });

  test('status dots sit on the host name and the script store sits above search', async ({ page }) => {
    await openPopup(page, {
      storage: baseStorage(),
      resourcesByHost: {
        'pve-prod-01.lan': [
          { type: 'node', node: 'pve-prod-01', status: 'online', uptime: 100, cpu: 0.1, mem: 1, maxmem: 2, disk: 1, maxdisk: 2 },
          runningGuest
        ]
      }
    });

    const node = page.locator('[data-id="node-production-pve-prod-01"]');
    const nameBox = await node.locator('.name').boundingBox();
    const dotBox = await node.locator('.status-indicator').boundingBox();
    expect(nameBox && dotBox).toBeTruthy();
    const nameCenter = (nameBox?.y || 0) + (nameBox?.height || 0) / 2;
    const dotCenter = (dotBox?.y || 0) + (dotBox?.height || 0) / 2;
    expect(Math.abs(nameCenter - dotCenter)).toBeLessThanOrEqual(2);

    const storeBox = await page.locator('.scripts-panel').boundingBox();
    const searchBox = await page.locator('#search-input').boundingBox();
    expect(storeBox && searchBox).toBeTruthy();
    expect((storeBox?.y || 0) + (storeBox?.height || 0)).toBeLessThanOrEqual((searchBox?.y || 0) + 1);
  });

  test('paused guests stay visible under the default filters', async ({ page }) => {
    await openPopup(page, {
      storage: baseStorage(),
      resourcesByHost: {
        'pve-prod-01.lan': [
          { type: 'node', node: 'pve-prod-01', status: 'online', cpu: 0.1, mem: 1, maxmem: 2, disk: 1, maxdisk: 2 },
          { ...runningGuest, vmid: 202, name: 'paused-db', status: 'paused' }
        ]
      }
    });

    const paused = page.locator('[data-id="vm-production-202"]');
    await expect(paused).toBeVisible();
    await paused.locator('.item-main').click();
    await expect(paused.locator('.b-resume')).toBeVisible();
  });

  test('expanded details survive search and filter re-render', async ({ page }) => {
    await openPopup(page, {
      storage: baseStorage(),
      guestIp: '10.0.0.21',
      resourcesByHost: {
        'pve-prod-01.lan': [
          { type: 'node', node: 'pve-prod-01', status: 'online', cpu: 0.1, mem: 1, maxmem: 2, disk: 1, maxdisk: 2 },
          runningGuest
        ]
      }
    });

    const row = page.locator('[data-id="vm-production-201"]');
    await row.locator('.item-main').click();
    await expect(row.locator('.tag.ip')).toHaveText('10.0.0.21');

    await page.fill('#search-input', 'prod-web');
    await expect(row).toBeVisible();
    await expect(row.locator('.tag.ip')).toHaveText('10.0.0.21');
  });

  test('search finds a guest by IP after details are known', async ({ page }) => {
    await openPopup(page, {
      storage: baseStorage(),
      guestIp: '10.0.0.21',
      resourcesByHost: {
        'pve-prod-01.lan': [
          { type: 'node', node: 'pve-prod-01', status: 'online', cpu: 0.1, mem: 1, maxmem: 2, disk: 1, maxdisk: 2 },
          runningGuest,
          { ...runningGuest, vmid: 203, name: 'other-guest' }
        ]
      }
    });

    const row = page.locator('[data-id="vm-production-201"]');
    await row.locator('.item-main').click();
    await expect(row.locator('.tag.ip')).toHaveText('10.0.0.21');
    await page.fill('#search-input', '10.0.0.21');
    await expect(page.locator('[data-id="vm-production-201"]')).toBeVisible();
    await expect(page.locator('[data-id="vm-production-203"]')).toHaveCount(0);
  });

  test('single-cluster TLS failure shows the connection overlay', async ({ page }) => {
    await openPopup(page, {
      storage: baseStorage(),
      failHosts: ['pve-prod-01.lan'],
      resourcesByHost: { 'pve-prod-01.lan': [] }
    });

    await expect(page.locator('#loading')).toBeVisible();
    await expect(page.locator('#retry-btn')).toBeVisible();
    await expect(page.locator('#loading')).toContainText(/certificate|TLS|Connection Failed|Verbindung/i);
  });

  test('skeleton without URL and token opens onboarding', async ({ page }) => {
    await openPopup(page, {
      storage: baseStorage({
        clusters: {
          cluster: {
            id: 'cluster',
            name: 'Cluster',
            proxmoxUrl: '',
            apiUser: 'api-admin@pve',
            apiTokenId: 'full-access',
            apiSecret: '',
            apiToken: '',
            failoverUrls: [],
            isEnabled: true
          }
        },
        activeClusterId: 'cluster',
        activeClusterTabId: 'cluster'
      }),
      resourcesByHost: {}
    });

    await expect(page.locator('#no-auth')).toBeVisible();
  });

  test('factory reset returns to onboarding and clears caches', async ({ page }) => {
    await openPopup(page, {
      storage: baseStorage({
        communityScriptsCatalogCacheV1: {
          source: 'fixture',
          updatedAt: Date.now(),
          schemaVersion: 2,
          scripts: [{ slug: 'docker', name: 'Docker', type: 'ct', installUrl: 'https://example.test/docker.sh' }]
        },
        communityScriptsDetailsCacheV1: { docker: { slug: 'docker' } },
        communityScriptsGuideCacheV1: { docker: { slug: 'docker' } },
        floatingWindowId: 44
      }),
      resourcesByHost: {
        'pve-prod-01.lan': [
          { type: 'node', node: 'pve-prod-01', status: 'online', cpu: 0.1, mem: 1, maxmem: 2, disk: 1, maxdisk: 2 }
        ]
      }
    });

    await expect(page.locator('[data-id="node-production-pve-prod-01"]')).toBeVisible();
    await page.click('#display-settings-btn');
    await page.click('#inline-reset-settings-btn');
    await page.click('#inline-reset-settings-btn');
    await expect(page.locator('#no-auth')).toBeVisible();

    await page.reload();
    await expect(page.locator('#no-auth')).toBeVisible();

    const leftover = await page.evaluate(() => JSON.parse(sessionStorage.getItem('proxmux-daily-storage') || '{}'));
    expect(leftover.communityScriptsCatalogCacheV1).toBeUndefined();
    expect(leftover.communityScriptsDetailsCacheV1).toBeUndefined();
    expect(leftover.communityScriptsGuideCacheV1).toBeUndefined();
    expect(leftover.floatingWindowId).toBeUndefined();
    const clusters = leftover.clusters || {};
    const configured = Object.values(clusters).some((entry) => entry?.proxmoxUrl && entry?.apiToken);
    expect(configured).toBeFalsy();
  });

  test('dismissing the session banner keeps other missing logins visible', async ({ page }) => {
    await openPopup(page, {
      sessionOk: false,
      storage: baseStorage({
        activeClusterTabId: '__all__',
        clusters: { production, lab }
      }),
      resourcesByHost: {
        'pve-prod-01.lan': [
          { type: 'node', node: 'pve-prod-01', status: 'online', cpu: 0.1, mem: 1, maxmem: 2, disk: 1, maxdisk: 2 }
        ],
        'pve-lab-01.lan': [
          { type: 'node', node: 'pve-lab-01', status: 'online', cpu: 0.1, mem: 1, maxmem: 2, disk: 1, maxdisk: 2 }
        ]
      }
    });

    await expect(page.locator('#session-banner')).toBeVisible();
    await expect(page.locator('#session-banner-host')).toContainText('pve-prod-01.lan');
    await expect(page.locator('#session-banner-host')).toContainText('pve-lab-01.lan');
    await page.click('#session-banner-dismiss');
    await expect(page.locator('#session-banner')).toBeVisible();
    const hostText = await page.locator('#session-banner-host').textContent();
    expect(hostText.includes('pve-prod-01.lan') && hostText.includes('pve-lab-01.lan')).toBeFalsy();
    expect(hostText.includes('pve-prod-01.lan') || hostText.includes('pve-lab-01.lan')).toBeTruthy();
  });

  test('dashboard storage counts QEMU disk usage', async ({ page }) => {
    await openPopup(page, {
      storage: baseStorage({ showClusterDashboard: true }),
      resourcesByHost: {
        'pve-prod-01.lan': [
          { type: 'node', node: 'pve-prod-01', status: 'online', cpu: 0.1, mem: 1, maxmem: 2, maxcpu: 4 },
          { ...runningGuest, disk: 50, maxdisk: 100 }
        ]
      }
    });

    await expect(page.locator('#cluster-dashboard')).toBeVisible();
    await expect(page.locator('#cluster-dashboard')).toContainText('50');
  });

  test('IO counters are not labeled as a per-second rate', async ({ page }) => {
    await openPopup(page, {
      storage: baseStorage(),
      resourcesByHost: {
        'pve-prod-01.lan': [
          { type: 'node', node: 'pve-prod-01', status: 'online', cpu: 0.1, mem: 1, maxmem: 2 },
          runningGuest
        ]
      }
    });

    const row = page.locator('[data-id="vm-production-201"]');
    await row.locator('.item-main').click();
    await expect(row.locator('.io-disk-value')).toBeVisible();
    await expect(row.locator('.io-disk-value')).not.toContainText('/s');
    await expect(row.locator('.io-net-value')).not.toContainText('/s');
  });

  test('assisted install opens the shell on the chosen cluster node', async ({ page, context }) => {
    // Assisted Install schreibt den Befehl zuerst in die Zwischenablage.
    // Ohne diese Freigabe bricht der Klick ab, bevor die Shell des gewählten Clusters öffnet.
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await openPopup(page, {
      sessionOk: true,
      storage: baseStorage({
        activeClusterTabId: '__all__',
        activeClusterId: 'production',
        scriptsPanelCollapsed: false,
        clusters: { production, lab },
        communityScriptsCatalogCacheV1: {
          source: 'fixture',
          updatedAt: Date.now(),
          schemaVersion: 2,
          scripts: [{
            slug: 'docker',
            name: 'Docker',
            type: 'ct',
            uiType: 'ct',
            description: 'Docker',
            installUrl: 'https://raw.githubusercontent.com/community-scripts/ProxmoxVE/main/ct/docker.sh',
            scriptPath: 'ct/docker.sh'
          }]
        }
      }),
      resourcesByHost: {
        'pve-prod-01.lan': [
          { type: 'node', node: 'pve-prod-01', status: 'online', cpu: 0.1, mem: 1, maxmem: 2 }
        ],
        'pve-lab-01.lan': [
          { type: 'node', node: 'pve-lab-01', status: 'online', cpu: 0.1, mem: 1, maxmem: 2 }
        ]
      }
    });

    await expect(page.locator('#script-docker')).toBeVisible();
    await page.click('#script-docker');
    const labNodeValue = await page.locator('#scripts-node-select option', { hasText: 'pve-lab-01' }).getAttribute('value');
    await page.selectOption('#scripts-node-select', labNodeValue);
    await page.click('#scripts-install-btn');
    await expect.poll(async () => page.evaluate(() => window.__openedTabs.map((tab) => tab.url).join(' '))).toContain('pve-lab-01.lan');
  });

  test('guide page uses the public script slug after a name collision', async ({ page }) => {
    await openPopup(page, {
      storage: baseStorage({
        scriptsPanelCollapsed: false,
        communityScriptsCatalogCacheV1: {
          source: 'fixture',
          updatedAt: Date.now(),
          schemaVersion: 2,
          scripts: [
            {
              slug: 'docker',
              guideSlug: 'docker',
              name: 'Docker',
              type: 'ct',
              uiType: 'ct',
              installUrl: 'https://raw.githubusercontent.com/community-scripts/ProxmoxVE/main/ct/docker.sh',
              scriptPath: 'ct/docker.sh'
            },
            {
              slug: 'docker-vm',
              guideSlug: 'docker',
              name: 'Docker',
              type: 'vm',
              uiType: 'vm',
              installUrl: 'https://raw.githubusercontent.com/community-scripts/ProxmoxVE/main/vm/docker.sh',
              scriptPath: 'vm/docker.sh'
            }
          ]
        }
      }),
      resourcesByHost: {
        'pve-prod-01.lan': [
          { type: 'node', node: 'pve-prod-01', status: 'online', cpu: 0.1, mem: 1, maxmem: 2 }
        ]
      }
    });

    await page.click('#script-docker-vm');
    await expect.poll(async () => page.evaluate(() => (window.__guideUrls || []).join(' '))).toContain('/scripts/docker');
    const urls = await page.evaluate(() => window.__guideUrls || []);
    expect(urls.some((url) => url.includes('/scripts/docker-vm'))).toBeFalsy();
  });

  test('side panel row shows cpu, ram and disk and omits id, node and ip', async ({ page }) => {
    await openPopup(page, {
      storage: baseStorage(),
      guestIp: '10.0.0.21',
      resourcesByHost: {
        'pve-prod-01.lan': [
          { type: 'node', node: 'pve-prod-01', status: 'online', cpu: 0.1, mem: 1, maxmem: 2, disk: 1, maxdisk: 2 },
          runningGuest
        ]
      }
    });

    const row = page.locator('[data-id="vm-production-201"] .item-main');
    await expect(row).toBeVisible();
    await expect(row).toContainText('prod-web-01');
    await expect(row).toContainText('QEMU');
    await expect(row.locator('.row-cpu-value')).toHaveText('20%');
    await expect(row.locator('.row-mem-value')).toHaveText('50%');
    await expect(row.locator('.row-disk-value')).toHaveText('50%');
    await expect(row.locator('.subtitle-vmid')).toBeHidden();
    await expect(row.locator('.subtitle-node')).toBeHidden();
    await row.click();
    await expect(row.locator('.tag.ip')).toBeHidden();
  });

  test('floating window row shows id, node and ip together with cpu, ram and disk', async ({ page }) => {
    await openPopup(page, {
      view: 'floating',
      storage: baseStorage(),
      guestIp: '10.0.0.21',
      resourcesByHost: {
        'pve-prod-01.lan': [
          { type: 'node', node: 'pve-prod-01', status: 'online', cpu: 0.1, mem: 1, maxmem: 2, disk: 1, maxdisk: 2 },
          runningGuest
        ]
      }
    });

    const item = page.locator('[data-id="vm-production-201"]');
    const row = item.locator('.item-main');
    await expect(row.locator('.row-cpu-value')).toHaveText('20%');
    await expect(row.locator('.row-mem-value')).toHaveText('50%');
    await expect(row.locator('.row-disk-value')).toHaveText('50%');
    await expect(row.locator('.subtitle-vmid')).toBeVisible();
    await expect(row.locator('.subtitle-vmid')).toContainText('201');
    await expect(row.locator('.subtitle-node')).toBeVisible();
    await expect(row.locator('.subtitle-node')).toContainText('pve-prod-01');
    await row.click();
    await expect(row.locator('.tag.ip')).toBeVisible();
    await expect(row.locator('.tag.ip')).toContainText('10.0.0.21');
  });

  test('script store lists the whole catalog and filters tools', async ({ page }) => {
    const scripts = Array.from({ length: 181 }, (_, index) => {
      const n = String(index + 1).padStart(3, '0');
      return {
        slug: `catalog-${n}`,
        name: `Catalog ${n}`,
        type: 'ct',
        uiType: 'ct',
        description: `Catalog ${n}`,
        installUrl: `https://raw.githubusercontent.com/community-scripts/ProxmoxVE/main/ct/catalog-${n}.sh`,
        scriptPath: `ct/catalog-${n}.sh`
      };
    });
    scripts.push({
      slug: 'post-install',
      name: 'Post Install',
      type: 'addon',
      uiType: 'addon',
      toolsGroup: 'pve',
      description: 'Post install',
      installUrl: 'https://raw.githubusercontent.com/community-scripts/ProxmoxVE/main/tools/pve/post-install.sh',
      scriptPath: 'tools/pve/post-install.sh'
    });

    await openPopup(page, {
      storage: baseStorage({
        scriptsPanelCollapsed: false,
        communityScriptsCatalogCacheV1: {
          source: 'fixture',
          updatedAt: Date.now(),
          schemaVersion: 2,
          scripts
        }
      }),
      resourcesByHost: {
        'pve-prod-01.lan': [
          { type: 'node', node: 'pve-prod-01', status: 'online', cpu: 0.1, mem: 1, maxmem: 2 }
        ]
      }
    });

    await expect(page.locator('#script-catalog-181')).toBeVisible();
    await page.fill('#scripts-search-input', 'catalog-181.sh');
    await expect(page.locator('#script-catalog-181')).toBeVisible();
    await expect(page.locator('#script-catalog-001')).toHaveCount(0);

    await page.fill('#scripts-search-input', '');
    await page.click('.scripts-type-pill[data-script-type="tools"]');
    await expect(page.locator('#script-post-install')).toBeVisible();
    await expect(page.locator('#script-catalog-001')).toHaveCount(0);
  });

  test('script store locks assisted install until a script is opened', async ({ page }) => {
    await openPopup(page, {
      storage: baseStorage({
        scriptsPanelCollapsed: false,
        communityScriptsCatalogCacheV1: {
          source: 'fixture',
          updatedAt: Date.now(),
          schemaVersion: 2,
          scripts: [{
            slug: 'docker',
            guideSlug: 'docker',
            name: 'Docker',
            type: 'ct',
            installUrl: 'https://raw.githubusercontent.com/community-scripts/ProxmoxVE/main/ct/docker.sh',
            scriptPath: 'ct/docker.sh'
          }]
        }
      }),
      resourcesByHost: {
        'pve-prod-01.lan': [
          { type: 'node', node: 'pve-prod-01', status: 'online', cpu: 0.1, mem: 1, maxmem: 2 }
        ]
      }
    });

    await expect(page.locator('#scripts-stage')).toBeVisible();
    await expect(page.locator('#scripts-stage')).toContainText('No script selected');
    await expect(page.locator('#scripts-install-btn')).toBeDisabled();
    await expect(page.locator('#scripts-list input[type="checkbox"]')).toHaveCount(0);
    await expect(page.locator('#scripts-list .script-guide-btn')).toHaveCount(0);
    await expect(page.locator('#script-docker')).toContainText('docker.sh');
    await expect(page.locator('#script-docker')).toContainText('CT');
  });

  test('opening a script shows tree command and hides start credentials until revealed', async ({ page }) => {
    await openPopup(page, {
      storage: baseStorage({
        scriptsPanelCollapsed: false,
        communityScriptsCatalogCacheV1: {
          source: 'fixture',
          updatedAt: Date.now(),
          schemaVersion: 2,
          scripts: [
            {
              slug: 'docker',
              guideSlug: 'docker',
              name: 'Docker',
              type: 'ct',
              installUrl: 'https://raw.githubusercontent.com/community-scripts/ProxmoxVE/main/ct/docker.sh',
              scriptPath: 'ct/docker.sh'
            },
            {
              slug: 'nginx',
              guideSlug: 'nginx',
              name: 'Nginx',
              type: 'ct',
              installUrl: 'https://raw.githubusercontent.com/community-scripts/ProxmoxVE/main/ct/nginx.sh',
              scriptPath: 'ct/nginx.sh'
            }
          ]
        }
      }),
      scriptPages: {
        docker: '<html><body><h1>Docker</h1><p>ct/docker.sh</p><h2>About</h2><p>Docker verwaltet Container.</p><h2>Notes</h2><p>Website command stays unused.</p><dt>Category</dt><dd><a href="/categories?category=containers">Containers</a></dd><span data-slot="badge">Container</span><span data-slot="badge">x86-64 · ARM64</span><img class="script-logo" src="https://cdn.example/docker.webp"><script type="application/json">{"website":"https://www.docker.com/","screenshots":[{"url":"https://cdn.example/docker-shot.png"}],"install_methods":[{"resources":{"cpu":2,"hdd":4,"os":"Debian","ram":2048,"version":"13"}}]}</script><span data-default-user>admin</span><span data-default-passwd>stage-secret</span><p>Website command: bash -c "$(curl -fsSL https://example.invalid/other.sh)"</p></body></html>'
      },
      resourcesByHost: {
        'pve-prod-01.lan': [
          { type: 'node', node: 'pve-prod-01', status: 'online', cpu: 0.1, mem: 1, maxmem: 2 }
        ]
      }
    });

    await page.click('#script-docker');
    await expect(page.locator('#scripts-stage')).toContainText('Docker');
    await expect(page.locator('#scripts-stage')).toContainText('Docker verwaltet Container.');
    await expect(page.locator('#scripts-stage')).toContainText('Containers');
    await expect(page.locator('#scripts-stage')).toContainText('Debian 13');
    await expect(page.locator('#scripts-stage')).toContainText('CPU 2');
    await expect(page.locator('#scripts-stage')).toContainText('https://www.docker.com/');
    await expect(page.locator('#scripts-stage img.scripts-stage-logo')).toHaveAttribute('src', 'https://cdn.example/docker.webp');
    await expect(page.locator('#scripts-stage .scripts-stage-shots img')).toHaveAttribute('src', 'https://cdn.example/docker-shot.png');
    await expect(page.locator('#scripts-stage')).toContainText('ct/docker.sh');
    await expect(page.locator('#scripts-stage')).toContainText('https://raw.githubusercontent.com/community-scripts/ProxmoxVE/main/ct/docker.sh');
    await expect(page.locator('#scripts-stage')).not.toContainText('example.invalid');
    await expect(page.locator('#scripts-list')).not.toContainText('stage-secret');
    await expect(page.locator('#scripts-stage')).not.toContainText('stage-secret');
    await expect(page.locator('#scripts-install-btn')).toBeEnabled();
    await expect(page.locator('#scripts-credentials-reveal')).toBeVisible();
    await page.click('#scripts-credentials-reveal');
    await expect(page.locator('#scripts-stage')).toContainText('stage-secret');

    await page.click('#script-nginx');
    await expect(page.locator('#scripts-stage')).toContainText('ct/nginx.sh');
    await expect(page.locator('#scripts-stage')).not.toContainText('ct/docker.sh');

    await page.click('#scripts-stage-close');
    await expect(page.locator('#scripts-stage')).toContainText('No script selected');
    await expect(page.locator('#scripts-install-btn')).toBeDisabled();
  });

  test('a script page that does not match the tree file does not invent details', async ({ page }) => {
    await openPopup(page, {
      storage: baseStorage({
        scriptsPanelCollapsed: false,
        communityScriptsCatalogCacheV1: {
          source: 'fixture',
          updatedAt: Date.now(),
          schemaVersion: 2,
          scripts: [{
            slug: 'docker',
            guideSlug: 'docker',
            name: 'Docker',
            type: 'ct',
            installUrl: 'https://raw.githubusercontent.com/community-scripts/ProxmoxVE/main/ct/docker.sh',
            scriptPath: 'ct/docker.sh'
          }]
        }
      }),
      scriptPages: {
        docker: '<html><body><h1>Foreign App</h1><p>Unrelated page.</p><span data-default-passwd>foreign-secret</span></body></html>'
      },
      resourcesByHost: {
        'pve-prod-01.lan': [
          { type: 'node', node: 'pve-prod-01', status: 'online', cpu: 0.1, mem: 1, maxmem: 2 }
        ]
      }
    });

    await page.click('#script-docker');
    await expect(page.locator('#scripts-stage')).toContainText('ct/docker.sh');
    await expect(page.locator('#scripts-stage')).toContainText('Details are missing');
    await expect(page.locator('#scripts-stage')).not.toContainText('foreign-secret');
    await expect(page.locator('#scripts-stage')).not.toContainText('Foreign App');
  });

  test('start credentials stay hidden when the about section has no later heading', async ({ page }) => {
    await openPopup(page, {
      storage: baseStorage({
        scriptsPanelCollapsed: false,
        communityScriptsCatalogCacheV1: {
          source: 'fixture',
          updatedAt: Date.now(),
          schemaVersion: 2,
          scripts: [{
            slug: 'docker',
            guideSlug: 'docker',
            name: 'Docker',
            type: 'ct',
            installUrl: 'https://raw.githubusercontent.com/community-scripts/ProxmoxVE/main/ct/docker.sh',
            scriptPath: 'ct/docker.sh'
          }]
        }
      }),
      scriptPages: {
        docker: '<html><body><h1>Docker</h1><p>ct/docker.sh</p><h2>About</h2><p>Docker runs containers on the host.</p><dt>Category</dt><dd><a href="/categories">Containers</a></dd><span data-slot="badge">Container</span><span data-default-user>root</span><span data-default-passwd>page-secret</span></body></html>'
      },
      resourcesByHost: {
        'pve-prod-01.lan': [
          { type: 'node', node: 'pve-prod-01', status: 'online', cpu: 0.1, mem: 1, maxmem: 2 }
        ]
      }
    });

    await page.click('#script-docker');
    await expect(page.locator('#scripts-stage')).toContainText('Docker runs containers on the host.');
    await expect(page.locator('#scripts-stage')).not.toContainText('page-secret');
    await expect(page.locator('#scripts-list')).not.toContainText('page-secret');
    await page.click('#scripts-credentials-reveal');
    await expect(page.locator('#scripts-stage')).toContainText('page-secret');
  });

  test('a filter that hides the open script clears the detail stage', async ({ page }) => {
    await openPopup(page, {
      storage: baseStorage({
        scriptsPanelCollapsed: false,
        communityScriptsCatalogCacheV1: {
          source: 'fixture',
          updatedAt: Date.now(),
          schemaVersion: 2,
          scripts: [
            {
              slug: 'docker',
              guideSlug: 'docker',
              name: 'Docker',
              type: 'ct',
              installUrl: 'https://raw.githubusercontent.com/community-scripts/ProxmoxVE/main/ct/docker.sh',
              scriptPath: 'ct/docker.sh'
            },
            {
              slug: 'nginx',
              guideSlug: 'nginx',
              name: 'Nginx',
              type: 'ct',
              installUrl: 'https://raw.githubusercontent.com/community-scripts/ProxmoxVE/main/ct/nginx.sh',
              scriptPath: 'ct/nginx.sh'
            }
          ]
        }
      }),
      resourcesByHost: {
        'pve-prod-01.lan': [
          { type: 'node', node: 'pve-prod-01', status: 'online', cpu: 0.1, mem: 1, maxmem: 2 }
        ]
      }
    });

    await page.click('#script-docker');
    await expect(page.locator('#scripts-stage')).toContainText('ct/docker.sh');
    await page.fill('#scripts-search-input', 'nginx');
    await expect(page.locator('#script-docker')).toHaveCount(0);
    await expect(page.locator('#scripts-stage')).toContainText('No script selected');
    await expect(page.locator('#scripts-install-btn')).toBeDisabled();
  });

  test('gear is named settings and tasks stay visible without the dashboard', async ({ page }) => {
    await openPopup(page, {
      storage: baseStorage({ showClusterDashboard: false }),
      clusterTasks: [{ type: 'vzdump', id: '201', node: 'pve-prod-01', status: 'OK', starttime: 1700000000, endtime: 1700000100 }],
      resourcesByHost: {
        'pve-prod-01.lan': [
          { type: 'node', node: 'pve-prod-01', status: 'online', cpu: 0.1, mem: 1, maxmem: 2 },
          runningGuest
        ]
      }
    });

    await expect(page.locator('#display-settings-btn')).toHaveAttribute('title', 'Settings');
    await expect(page.locator('#cluster-dashboard')).toBeHidden();
    await expect(page.locator('#cluster-tasks-panel')).toBeVisible();
    await expect(page.locator('#cluster-tasks-list')).toBeHidden();
    await expect(page.locator('#cluster-tasks-panel')).toContainText('Production');
    await page.click('#cluster-tasks-toggle');
    await expect(page.locator('#cluster-tasks-list')).toBeVisible();
    await expect(page.locator('#cluster-tasks-panel')).toContainText('vzdump');
  });

  test('ssh export format survives leaving settings', async ({ page }) => {
    await openPopup(page, {
      storage: baseStorage(),
      resourcesByHost: {
        'pve-prod-01.lan': [
          { type: 'node', node: 'pve-prod-01', status: 'online', cpu: 0.1, mem: 1, maxmem: 2 }
        ]
      }
    });

    await page.click('#display-settings-btn');
    await page.click('[data-inline-settings-subtab="extras"]');
    await page.selectOption('#inline-ssh-export-format', 'csv');
    await page.click('#display-settings-btn');
    await page.reload();
    await page.click('#display-settings-btn');
    await page.click('[data-inline-settings-subtab="extras"]');
    await expect(page.locator('#inline-ssh-export-format')).toHaveValue('csv');
  });

  test('manual backup asks for the guest and starts only after confirmation', async ({ page }) => {
    await openPopup(page, {
      storage: baseStorage({ skipPowerConfirmations: true }),
      backupJobs: [
        {
          id: 'daily-web',
          schedule: 'daily',
          storage: 'backup-store',
          mode: 'snapshot',
          enabled: 1,
          vmid: '201',
          node: 'pve-prod-01'
        },
        {
          id: 'old-job',
          schedule: 'weekly',
          storage: 'other-store',
          mode: 'stop',
          enabled: 0,
          vmid: '201'
        }
      ],
      resourcesByHost: {
        'pve-prod-01.lan': [
          { type: 'node', node: 'pve-prod-01', status: 'online', cpu: 0.1, mem: 1, maxmem: 2 },
          runningGuest,
          { type: 'storage', storage: 'backup-store', node: 'pve-prod-01', content: 'backup', disk: 1, maxdisk: 2, status: 'available' }
        ]
      }
    });

    const jobs = page.locator('#backup-jobs-list');
    await expect(jobs).toBeHidden();
    await page.click('#backup-jobs-toggle');
    await expect(jobs).toBeVisible();
    await expect(jobs).toContainText('daily');
    await expect(jobs).toContainText('backup-store');
    await expect(jobs).toContainText('201');
    await expect(jobs).toContainText('old-job');

    const row = page.locator('[data-id="vm-production-201"]');
    await row.locator('.item-main').click();
    await row.locator('.backup-guest-btn').click();
    await expect(page.locator('#backup-confirm')).toBeVisible();
    await expect(page.locator('#backup-confirm')).toContainText('prod-web-01');
    await page.click('#backup-confirm-cancel');
    await expect.poll(async () => page.evaluate(() => window.__vzdumpCalls.length)).toBe(0);

    await row.locator('.backup-guest-btn').click();
    await page.click('#backup-confirm-start');
    await expect.poll(async () => page.evaluate(() => window.__vzdumpCalls.map((call) => call.url + ' ' + call.body).join(' '))).toContain('backup-store');
    const started = await page.evaluate(() => window.__vzdumpCalls[0]);
    expect(started.url).toContain('/nodes/pve-prod-01/vzdump');
    expect(String(started.body)).toContain('vmid=201');
    expect(String(started.body)).toContain('mode=snapshot');
    await page.click('#cluster-tasks-toggle');
    await expect(page.locator('#cluster-tasks-panel')).toContainText('vzdump');
  });

  test('a guest without a covering job must choose storage and a disabled job does not supply it', async ({ page }) => {
    await openPopup(page, {
      storage: baseStorage(),
      backupJobs: [
        {
          id: 'old-job',
          schedule: 'weekly',
          storage: 'other-store',
          mode: 'stop',
          enabled: 0,
          vmid: '201',
          node: 'pve-prod-01'
        }
      ],
      resourcesByHost: {
        'pve-prod-01.lan': [
          { type: 'node', node: 'pve-prod-01', status: 'online', cpu: 0.1, mem: 1, maxmem: 2 },
          runningGuest,
          { type: 'storage', storage: 'backup-store', node: 'pve-prod-01', content: 'backup', disk: 1, maxdisk: 2, status: 'available' }
        ]
      }
    });

    await page.click('#backup-jobs-toggle');
    await expect(page.locator('#backup-jobs-list')).toContainText('old-job');
    const row = page.locator('[data-id="vm-production-201"]');
    await row.locator('.item-main').click();
    await row.locator('.backup-guest-btn').click();
    await expect(page.locator('#backup-confirm-storage-wrap')).toBeVisible();
    await page.selectOption('#backup-confirm-storage', 'backup-store');
    await page.click('#backup-confirm-start');
    await expect.poll(async () => page.evaluate(() => window.__vzdumpCalls.length)).toBe(1);
    const started = await page.evaluate(() => window.__vzdumpCalls[0]);
    expect(String(started.body)).toContain('storage=backup-store');
    expect(String(started.body)).toContain('mode=snapshot');
    expect(String(started.body)).not.toContain('other-store');
  });

  test('console open does not show a debug status line', async ({ page }) => {
    await openPopup(page, {
      sessionOk: true,
      storage: baseStorage(),
      resourcesByHost: {
        'pve-prod-01.lan': [
          { type: 'node', node: 'pve-prod-01', status: 'online', cpu: 0.1, mem: 1, maxmem: 2 }
        ]
      }
    });

    await page.locator('[data-id="node-production-pve-prod-01"]').locator('.item-main').click();
    await page.locator('[data-id="node-production-pve-prod-01"]').getByRole('button', { name: 'Shell' }).click();
    await expect(page.locator('#debug-status')).toHaveCount(0);
  });

  test('settings backup tab is named Settings-Backup and help describes the script store sources', async ({ page }) => {
    await openPopup(page, {
      storage: baseStorage(),
      resourcesByHost: {
        'pve-prod-01.lan': [
          { type: 'node', node: 'pve-prod-01', status: 'online', cpu: 0.1, mem: 1, maxmem: 2 }
        ]
      }
    });

    await page.click('#display-settings-btn');
    await expect(page.locator('[data-inline-settings-subtab="backup"]')).toHaveText('Settings-Backup');
    await expect(page.locator('body')).not.toContainText('Backup & Restore');
    await page.click('[data-inline-settings-subtab="help"]');
    await expect(page.locator('[data-inline-settings-panel="help"]')).toContainText('GitHub');
    await expect(page.locator('[data-inline-settings-panel="help"]')).toContainText('community-scripts.org');
  });

  test('open settings stay open after reload', async ({ page }) => {
    await openPopup(page, {
      storage: baseStorage(),
      resourcesByHost: {
        'pve-prod-01.lan': [
          { type: 'node', node: 'pve-prod-01', status: 'online', cpu: 0.1, mem: 1, maxmem: 2 }
        ]
      }
    });

    await page.click('#display-settings-btn');
    await expect(page.locator('#inline-settings-view')).toBeVisible();
    await page.reload();
    await expect(page.locator('#inline-settings-view')).toBeVisible();
  });

  test('options page shows onboarding without a configured cluster', async ({ page }) => {
    await openPopup(page, {
      pagePath: '/options/options.html',
      storage: baseStorage({
        clusters: {},
        activeClusterId: null,
        activeClusterTabId: null
      }),
      resourcesByHost: {}
    });

    await expect(page.locator('#no-auth')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Configure' })).toBeVisible();
    const box = await page.locator('#no-auth').boundingBox();
    const viewport = page.viewportSize();
    expect((box?.y || 0) + (box?.height || 0)).toBeGreaterThan((viewport?.height || 0) - 32);
  });

  test('options ssh export format survives leaving settings', async ({ page }) => {
    await openPopup(page, {
      pagePath: '/options/options.html',
      storage: baseStorage(),
      resourcesByHost: {
        'pve-prod-01.lan': [
          { type: 'node', node: 'pve-prod-01', status: 'online', cpu: 0.1, mem: 1, maxmem: 2 }
        ]
      }
    });

    await page.click('[data-tab="extras"]');
    await page.selectOption('#ssh-export-format', 'csv');
    await page.click('#close-settings-btn');
    await page.reload();
    await page.click('[data-tab="extras"]');
    await expect(page.locator('#ssh-export-format')).toHaveValue('csv');
  });

  test('options page keeps save, test and reset on every settings tab', async ({ page }) => {
    await openPopup(page, {
      pagePath: '/options/options.html',
      storage: baseStorage(),
      resourcesByHost: {}
    });

    for (const tab of ['general', 'extras', 'help', 'about']) {
      await page.click(`[data-tab="${tab}"]`);
      await expect(page.locator('#save-settings-btn')).toBeVisible();
      await expect(page.locator('#test-connection-btn')).toBeVisible();
      await expect(page.locator('#reset-settings-btn')).toBeVisible();
    }
  });

  test('test connection does not save cluster credentials', async ({ page }) => {
    await openPopup(page, {
      storage: baseStorage(),
      resourcesByHost: {
        'pve-prod-01.lan': [
          { type: 'node', node: 'pve-prod-01', status: 'online', cpu: 0.1, mem: 1, maxmem: 2 }
        ],
        'pve-lab-01.lan': [
          { type: 'node', node: 'pve-lab-01', status: 'online', cpu: 0.1, mem: 1, maxmem: 2 }
        ]
      }
    });

    await page.click('#display-settings-btn');
    await page.fill('#inline-proxmox-url', 'https://pve-lab-01.lan:8006');
    await page.click('#inline-test-connection-btn');
    await expect(page.locator('#inline-settings-status')).toContainText(/Connection successful|Version/i);
    const stored = await page.evaluate(() => JSON.parse(sessionStorage.getItem('proxmux-daily-storage') || '{}'));
    expect(stored.clusters.production.proxmoxUrl).toBe('https://pve-prod-01.lan:8006');
  });

  test('failed first save stays in onboarding and keeps the entered values', async ({ page }) => {
    await openPopup(page, {
      storage: baseStorage({
        clusters: {},
        activeClusterId: null,
        activeClusterTabId: null
      }),
      failHosts: ['pve-new-01.lan'],
      resourcesByHost: {}
    });

    await expect(page.locator('#no-auth')).toBeVisible();
    await page.click('#open-settings-overlay');
    await page.fill('#inline-proxmox-url', 'https://pve-new-01.lan:8006');
    await page.fill('#inline-api-user', 'api-admin@pve');
    await page.fill('#inline-api-tokenid', 'full-access');
    await page.fill('#inline-api-secret', 'new-secret');
    await page.click('#inline-save-settings-btn');
    await expect(page.locator('#inline-settings-view')).toBeVisible();
    await expect(page.locator('#inline-proxmox-url')).toHaveValue('https://pve-new-01.lan:8006');
    await expect(page.locator('#inline-api-secret')).toHaveValue('new-secret');
    const stored = await page.evaluate(() => JSON.parse(sessionStorage.getItem('proxmux-daily-storage') || '{}'));
    const configured = Object.values(stored.clusters || {}).some((entry) => entry?.proxmoxUrl && entry?.apiToken);
    expect(configured).toBeFalsy();
  });

  test('successful first save configures the first cluster', async ({ page }) => {
    await openPopup(page, {
      storage: baseStorage({
        clusters: {},
        activeClusterId: null,
        activeClusterTabId: null
      }),
      resourcesByHost: {
        'pve-new-01.lan': [
          { type: 'node', node: 'pve-new-01', status: 'online', cpu: 0.1, mem: 1, maxmem: 2 }
        ]
      }
    });

    await page.click('#open-settings-overlay');
    await page.fill('#inline-proxmox-url', 'https://pve-new-01.lan:8006');
    await page.fill('#inline-api-user', 'api-admin@pve');
    await page.fill('#inline-api-tokenid', 'full-access');
    await page.fill('#inline-api-secret', 'new-secret');
    await page.click('#inline-save-settings-btn');
    await expect(page.locator('#no-auth')).toBeHidden();
    await expect(page.locator('[data-id^="node-"]')).toBeVisible();
  });

  test('later save stores credentials even when the cluster is unreachable', async ({ page }) => {
    await openPopup(page, {
      storage: baseStorage(),
      failHosts: ['pve-prod-01.lan'],
      resourcesByHost: { 'pve-prod-01.lan': [] }
    });

    await page.click('#display-settings-btn');
    await page.fill('#inline-api-secret', 'rotated-secret');
    await page.click('#inline-save-settings-btn');
    await expect.poll(async () => {
      const stored = await page.evaluate(() => JSON.parse(sessionStorage.getItem('proxmux-daily-storage') || '{}'));
      return stored.clusters?.production?.apiSecret;
    }).toBe('rotated-secret');
    await expect(page.locator('#no-auth')).toBeHidden();
  });

  test('successful settings import leaves onboarding', async ({ page }) => {
    await openPopup(page, {
      storage: baseStorage(),
      resourcesByHost: {
        'pve-prod-01.lan': [
          { type: 'node', node: 'pve-prod-01', status: 'online', cpu: 0.1, mem: 1, maxmem: 2 }
        ]
      }
    });

    const backupJson = await page.evaluate(async () => {
      const mod = await import(`${window.location.origin}/lib/settings-backup.js`);
      const result = await mod.createEncryptedSettingsBackup('backup-pass', 'backup-pass');
      return JSON.stringify(result.encrypted);
    });

    await page.click('#display-settings-btn');
    await page.click('#inline-reset-settings-btn');
    await page.click('#inline-reset-settings-btn');
    await expect(page.locator('#no-auth')).toBeVisible();
    await page.click('#open-import-overlay');
    await page.setInputFiles('#inline-import-file', {
      name: 'proxmux-settings.secure.json',
      mimeType: 'application/json',
      buffer: Buffer.from(backupJson)
    });
    await page.fill('#inline-import-password', 'backup-pass');
    await page.click('#inline-import-settings-btn');
    await expect(page.locator('#no-auth')).toBeHidden();
    await expect(page.locator('[data-id="node-production-pve-prod-01"]')).toBeVisible();
  });

  test('failed settings import stays in onboarding with the error', async ({ page }) => {
    await openPopup(page, {
      storage: baseStorage({
        clusters: {},
        activeClusterId: null,
        activeClusterTabId: null
      }),
      resourcesByHost: {}
    });

    await page.click('#open-import-overlay');
    await page.setInputFiles('#inline-import-file', {
      name: 'broken.secure.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{"not":"a backup"}')
    });
    await page.fill('#inline-import-password', 'wrong-pass');
    await page.click('#inline-import-settings-btn');
    await expect(page.locator('#inline-settings-status')).toContainText(/Import failed/i);
    await page.click('#display-settings-btn');
    await expect(page.locator('#no-auth')).toBeVisible();
  });

  test('invalid ssh fields keep settings open', async ({ page }) => {
    await openPopup(page, {
      storage: baseStorage(),
      resourcesByHost: {
        'pve-prod-01.lan': [
          { type: 'node', node: 'pve-prod-01', status: 'online', cpu: 0.1, mem: 1, maxmem: 2 }
        ]
      }
    });

    await page.click('#display-settings-btn');
    await page.click('[data-inline-settings-subtab="extras"]');
    await page.click('#inline-add-ssh-key-catalog-btn');
    const paths = page.locator('.inline-ssh-key-catalog-path-input');
    await paths.nth(0).fill('~/.ssh/id_ed25519');
    await paths.nth(1).fill('~/.ssh/id_ed25519');
    await page.click('#display-settings-btn');
    await expect(page.locator('#inline-settings-view')).toBeVisible();
    await expect(page.locator('#inline-settings-status')).toContainText(/Duplicate SSH key path/i);
  });

  test('leaving settings without save discards unsaved cluster fields', async ({ page }) => {
    await openPopup(page, {
      storage: baseStorage(),
      resourcesByHost: {
        'pve-prod-01.lan': [
          { type: 'node', node: 'pve-prod-01', status: 'online', cpu: 0.1, mem: 1, maxmem: 2 }
        ]
      }
    });

    await page.click('#display-settings-btn');
    await page.fill('#inline-proxmox-url', 'https://changed.example:8006');
    await page.click('#display-settings-btn');
    await page.click('#display-settings-btn');
    await expect(page.locator('#inline-proxmox-url')).toHaveValue('https://pve-prod-01.lan:8006');
  });

  test('theme saves immediately from settings', async ({ page }) => {
    await openPopup(page, {
      storage: baseStorage({ theme: 'dark' }),
      resourcesByHost: {
        'pve-prod-01.lan': [
          { type: 'node', node: 'pve-prod-01', status: 'online', cpu: 0.1, mem: 1, maxmem: 2 }
        ]
      }
    });

    await page.click('#display-settings-btn');
    await page.selectOption('#inline-theme-select', 'light');
    await expect.poll(async () => {
      const stored = await page.evaluate(() => JSON.parse(sessionStorage.getItem('proxmux-daily-storage') || '{}'));
      return stored.theme;
    }).toBe('light');
  });

  test('inline settings save script cache and default node', async ({ page }) => {
    await openPopup(page, {
      storage: baseStorage(),
      resourcesByHost: {
        'pve-prod-01.lan': [
          { type: 'node', node: 'pve-prod-01', status: 'online', cpu: 0.1, mem: 1, maxmem: 2 }
        ]
      }
    });

    await page.click('#display-settings-btn');
    await page.fill('#inline-scripts-cache-ttl', '24');
    await page.fill('#inline-default-script-node', 'pve-prod-01');
    await page.click('#inline-save-settings-btn');
    await expect.poll(async () => {
      const stored = await page.evaluate(() => JSON.parse(sessionStorage.getItem('proxmux-daily-storage') || '{}'));
      return `${stored.communityScriptsCacheTtlHours}:${stored.defaultScriptNode}`;
    }).toBe('24:pve-prod-01');
  });

  test('script selection survives reload and a cluster change', async ({ page }) => {
    await openPopup(page, {
      storage: baseStorage({
        scriptsPanelCollapsed: false,
        clusters: { production, lab },
        communityScriptsCatalogCacheV1: {
          source: 'fixture',
          updatedAt: Date.now(),
          schemaVersion: 2,
          scripts: [{
            slug: 'docker',
            guideSlug: 'docker',
            name: 'Docker',
            type: 'ct',
            installUrl: 'https://raw.githubusercontent.com/community-scripts/ProxmoxVE/main/ct/docker.sh',
            scriptPath: 'ct/docker.sh'
          }]
        }
      }),
      resourcesByHost: {
        'pve-prod-01.lan': [
          { type: 'node', node: 'pve-prod-01', status: 'online', cpu: 0.1, mem: 1, maxmem: 2 }
        ],
        'pve-lab-01.lan': [
          { type: 'node', node: 'pve-lab-01', status: 'online', cpu: 0.1, mem: 1, maxmem: 2 }
        ]
      }
    });

    await page.click('#script-docker');
    await expect(page.locator('#scripts-stage')).toContainText('ct/docker.sh');
    await page.click('[data-cluster-tab="lab"]');
    await expect(page.locator('#script-docker')).toHaveAttribute('aria-current', 'true');
    await page.reload();
    await expect(page.locator('#script-docker')).toHaveAttribute('aria-current', 'true');
    await expect(page.locator('#scripts-stage')).toContainText('ct/docker.sh');
  });

  test('legacy single-cluster credentials keep working', async ({ page }) => {
    await openPopup(page, {
      storage: {
        theme: 'dark',
        displaySettings: { uptime: true, ip: true, os: true, vmid: true, tags: true },
        scriptsPanelCollapsed: true,
        proxmoxUrl: 'https://pve-prod-01.lan:8006',
        apiUser: 'api-admin@pve',
        apiTokenId: 'full-access',
        apiSecret: 'production-secret',
        apiToken: 'api-admin@pve!full-access=production-secret',
        communityScriptsCatalogCacheV1: {
          source: 'fixture',
          updatedAt: Date.now(),
          schemaVersion: 2,
          scripts: []
        }
      },
      resourcesByHost: {
        'pve-prod-01.lan': [
          { type: 'node', node: 'pve-prod-01', status: 'online', cpu: 0.1, mem: 1, maxmem: 2 }
        ]
      }
    });

    await expect(page.locator('#no-auth')).toBeHidden();
    await expect(page.locator('[data-id^="node-"]')).toBeVisible();
  });

  test('opening the floating window from the side panel does not close the browser window', async ({ page }) => {
    await openPopup(page, {
      windowInfo: { id: 7, type: 'normal' },
      storage: baseStorage(),
      resourcesByHost: {
        'pve-prod-01.lan': [
          { type: 'node', node: 'pve-prod-01', status: 'online', cpu: 0.1, mem: 1, maxmem: 2 }
        ]
      }
    });

    await expect(page.locator('[data-id="node-production-pve-prod-01"]')).toBeVisible();
    await page.click('#floating-btn');
    await expect.poll(async () => page.evaluate(() => window.__closed)).toBeFalsy();
  });

  test('settings import restores cluster settings and drops window ids and script cache', async ({ page }) => {
    await openPopup(page, {
      storage: baseStorage({
        floatingWindowId: 7,
        communityScriptsCatalogCacheV1: {
          source: 'firefox',
          updatedAt: Date.now(),
          schemaVersion: 2,
          scripts: [{ slug: 'firefox-cache' }]
        }
      }),
      resourcesByHost: { 'pve-prod-01.lan': [] }
    });

    const imported = await page.evaluate(async () => {
      const cryptoMod = await import(`${window.location.origin}/lib/settings-crypto.js`);
      const backup = await import(`${window.location.origin}/lib/settings-backup.js`);
      const encrypted = await cryptoMod.encryptSettingsPayload({
        settings: {
          clusters: {
            production: {
              id: 'production',
              name: 'Production',
              proxmoxUrl: 'https://pve-prod-01.lan:8006',
              apiUser: 'api-admin@pve',
              apiTokenId: 'full-access',
              apiSecret: 'production-secret',
              apiToken: 'api-admin@pve!full-access=production-secret',
              failoverUrls: [],
              isEnabled: true
            }
          },
          activeClusterId: 'production',
          lastBrowserWindowId: 99,
          floatingWindowId: 44,
          communityScriptsCatalogCacheV1: { scripts: [{ slug: 'chrome-cache' }] },
          defaultActionClickMode: 'sidepanel'
        }
      }, 'backup-pass');
      await backup.importEncryptedSettingsFromText(JSON.stringify(encrypted), 'backup-pass');
      return JSON.parse(sessionStorage.getItem('proxmux-daily-storage') || '{}');
    });

    expect(imported.clusters.production.proxmoxUrl).toBe('https://pve-prod-01.lan:8006');
    expect(imported.defaultActionClickMode).toBe('sidepanel');
    expect(imported.lastBrowserWindowId).toBeUndefined();
    expect(imported.floatingWindowId).toBe(7);
    expect(imported.communityScriptsCatalogCacheV1.scripts[0].slug).toBe('firefox-cache');
  });

  test('firefox settings name the firefox-sidebar and request a host pattern without a port', async ({ page }) => {
    await openPopup(page, {
      firefox: true,
      storage: baseStorage(),
      resourcesByHost: { 'pve-prod-01.lan': [] }
    });

    await page.click('#display-settings-btn');
    await expect(page.locator('#inline-default-action-click-mode')).toContainText('Firefox-Sidebar');
    await expect(page.locator('#inline-default-action-click-mode')).not.toContainText('Side Panel');
    await page.click('#inline-test-connection-btn');

    await expect.poll(async () => page.evaluate(() => (
      window.__permissionChecks.flatMap((entry) => entry.origins || [])
    ))).toContain('https://pve-prod-01.lan/*');
    const patterns = await page.evaluate(() => window.__permissionChecks.flatMap((entry) => entry.origins || []));
    expect(patterns.some((pattern) => pattern.includes(':8006'))).toBeFalsy();

    await openPopup(page, {
      firefox: true,
      pagePath: '/options/options.html',
      storage: baseStorage(),
      resourcesByHost: { 'pve-prod-01.lan': [] }
    });
    await expect(page.locator('#default-action-click-mode')).toContainText('Firefox-Sidebar');
    await expect(page.locator('#default-action-click-mode')).not.toContainText('Side Panel');
  });

  test('firefox spice download stays saved until open is clicked', async ({ page }) => {
    await openPopup(page, {
      firefox: true,
      sessionOk: true,
      config: { vga: 'qxl', ostype: 'l26' },
      storage: baseStorage({ expandDetailsByDefault: true }),
      resourcesByHost: {
        'pve-prod-01.lan': [
          { type: 'node', node: 'pve-prod-01', status: 'online', cpu: 0.1, mem: 1, maxmem: 2 },
          runningGuest
        ]
      }
    });

    const row = page.locator('[data-id="vm-production-201"]');
    await expect(row.locator('.spice')).toBeVisible();
    await row.locator('.spice').click();
    await expect(page.locator('#spice-open-btn')).toBeVisible();
    expect(await page.evaluate(() => window.__downloadOpens)).toEqual([]);
    await page.click('#spice-open-btn');
    expect(await page.evaluate(() => window.__downloadOpens)).toEqual([1]);
  });

  test('chrome spice download still opens the viewer without an extra click', async ({ page }) => {
    await openPopup(page, {
      sessionOk: true,
      config: { vga: 'qxl', ostype: 'l26' },
      storage: baseStorage({ expandDetailsByDefault: true }),
      resourcesByHost: {
        'pve-prod-01.lan': [
          { type: 'node', node: 'pve-prod-01', status: 'online', cpu: 0.1, mem: 1, maxmem: 2 },
          runningGuest
        ]
      }
    });

    const row = page.locator('[data-id="vm-production-201"]');
    await expect(row.locator('.spice')).toBeVisible();
    await row.locator('.spice').click();
    await expect.poll(async () => page.evaluate(() => window.__downloadOpens)).toEqual([1]);
    await expect(page.locator('#spice-open-btn')).toHaveCount(0);
  });

  test('opened script store fills the surface and hides the resource list', async ({ page }) => {
    await openPopup(page, {
      storage: baseStorage({
        scriptsPanelCollapsed: false,
        communityScriptsCatalogCacheV1: {
          source: 'fixture',
          updatedAt: Date.now(),
          schemaVersion: 2,
          scripts: [{
            slug: 'docker',
            name: 'Docker',
            type: 'ct',
            uiType: 'ct',
            description: 'Docker',
            installUrl: 'https://raw.githubusercontent.com/community-scripts/ProxmoxVE/main/ct/docker.sh',
            scriptPath: 'ct/docker.sh'
          }]
        }
      }),
      resourcesByHost: {
        'pve-prod-01.lan': [
          { type: 'node', node: 'pve-prod-01', status: 'online', cpu: 0.1, mem: 1, maxmem: 2 },
          runningGuest
        ]
      }
    });

    await expect(page.locator('#scripts-stage')).toBeVisible();
    await expect(page.locator('#scripts-search-input')).toBeVisible();
    await expect(page.locator('#scripts-type-filters')).toBeVisible();
    await expect(page.locator('#resource-list')).toBeHidden();
    const stage = await page.locator('.scripts-store').boundingBox();
    const viewport = page.viewportSize();
    expect((stage?.y || 0) + (stage?.height || 0)).toBeGreaterThan((viewport?.height || 0) - 72);
    expect(stage?.height || 0).toBeGreaterThan(240);

    await page.click('#scripts-toggle-btn');
    await expect(page.locator('#resource-list')).toBeVisible();
    await expect(page.locator('[data-id="vm-production-201"]')).toBeVisible();
  });

  test('opened script store fills the floating window and keeps search and filters', async ({ page }) => {
    await openPopup(page, {
      view: 'floating',
      storage: baseStorage({
        scriptsPanelCollapsed: false,
        communityScriptsCatalogCacheV1: {
          source: 'fixture',
          updatedAt: Date.now(),
          schemaVersion: 2,
          scripts: [{
            slug: 'docker',
            name: 'Docker',
            type: 'ct',
            uiType: 'ct',
            description: 'Docker',
            installUrl: 'https://raw.githubusercontent.com/community-scripts/ProxmoxVE/main/ct/docker.sh',
            scriptPath: 'ct/docker.sh'
          }]
        }
      }),
      resourcesByHost: {
        'pve-prod-01.lan': [
          { type: 'node', node: 'pve-prod-01', status: 'online', cpu: 0.1, mem: 1, maxmem: 2 },
          runningGuest
        ]
      }
    });

    await expect(page.locator('body')).toHaveClass(/view-floating/);
    await expect(page.locator('#scripts-stage')).toBeVisible();
    await expect(page.locator('#resource-list')).toBeHidden();
    await expect(page.locator('#scripts-search-input')).toBeVisible();
    await expect(page.locator('#scripts-type-filters')).toBeVisible();
    const floatingStage = await page.locator('.scripts-store').boundingBox();
    const floatingViewport = page.viewportSize();
    expect((floatingStage?.y || 0) + (floatingStage?.height || 0)).toBeGreaterThan((floatingViewport?.height || 0) - 72);
    expect(floatingStage?.height || 0).toBeGreaterThan(240);
  });

  test('onboarding fills the surface until a cluster is configured', async ({ page }) => {
    await openPopup(page, {
      storage: baseStorage({
        clusters: {},
        activeClusterId: null,
        activeClusterTabId: null
      }),
      resourcesByHost: {}
    });

    await expect(page.locator('#no-auth')).toBeVisible();
    await expect(page.locator('#resource-list')).toBeHidden();
    await expect(page.locator('#open-settings-overlay')).toBeVisible();
    await expect(page.locator('#open-token-help-overlay')).toBeVisible();
    await expect(page.locator('#open-import-overlay')).toBeVisible();
    const box = await page.locator('#no-auth').boundingBox();
    expect(box?.height || 0).toBeGreaterThan(280);
  });

  test('onboarding fills the floating window until a cluster is configured', async ({ page }) => {
    await openPopup(page, {
      view: 'floating',
      storage: baseStorage({
        clusters: {},
        activeClusterId: null,
        activeClusterTabId: null
      }),
      resourcesByHost: {}
    });

    await expect(page.locator('body')).toHaveClass(/view-floating/);
    await expect(page.locator('#no-auth')).toBeVisible();
    await expect(page.locator('#resource-list')).toBeHidden();
    const floatingBox = await page.locator('#no-auth').boundingBox();
    expect(floatingBox?.height || 0).toBeGreaterThan(280);
  });

  test('settings stay as dense as the zeilenkonsole', async ({ page }) => {
    await openPopup(page, {
      storage: baseStorage(),
      resourcesByHost: {
        'pve-prod-01.lan': [
          { type: 'node', node: 'pve-prod-01', status: 'online', cpu: 0.1, mem: 1, maxmem: 2 }
        ]
      }
    });

    await page.click('#display-settings-btn');
    const inline = await page.locator('.inline-settings-card').evaluate((el) => {
      const style = getComputedStyle(el);
      return { radius: parseFloat(style.borderRadius) || 0, shadow: style.boxShadow };
    });
    expect(inline.radius).toBeLessThanOrEqual(8);
    expect(inline.shadow).not.toBe('');
  });

  test('floating window settings stay as dense as the zeilenkonsole', async ({ page }) => {
    await openPopup(page, {
      view: 'floating',
      storage: baseStorage({ settingsViewOpen: true }),
      resourcesByHost: {
        'pve-prod-01.lan': [
          { type: 'node', node: 'pve-prod-01', status: 'online', cpu: 0.1, mem: 1, maxmem: 2 }
        ]
      }
    });

    await expect(page.locator('body')).toHaveClass(/view-floating/);
    await expect(page.locator('#inline-settings-view')).toBeVisible();
    const floatingInline = await page.locator('.inline-settings-card').evaluate((el) => {
      const style = getComputedStyle(el);
      return { radius: parseFloat(style.borderRadius) || 0, shadow: style.boxShadow };
    });
    expect(floatingInline.radius).toBeLessThanOrEqual(8);
    expect(floatingInline.shadow).not.toBe('');
  });

  test('options settings stay as dense as the zeilenkonsole', async ({ page }) => {
    await openPopup(page, {
      pagePath: '/options/options.html',
      storage: baseStorage(),
      resourcesByHost: {}
    });

    await expect(page.getByRole('heading', { name: 'Script Store' })).toBeVisible();
    const optionsCard = await page.locator('.card').first().evaluate((el) => {
      const style = getComputedStyle(el);
      return {
        radius: parseFloat(style.borderRadius) || 0,
        shadow: style.boxShadow,
        padding: parseFloat(style.paddingTop) || 0
      };
    });
    expect(optionsCard.radius).toBeLessThanOrEqual(8);
    expect(optionsCard.shadow).not.toBe('');
    expect(optionsCard.padding).toBeLessThanOrEqual(16);
  });

  test('visual style presets switch live and persist immediately', async ({ page }) => {
    await openPopup(page, {
      storage: baseStorage({ theme: 'dark' }),
      resourcesByHost: {
        'pve-prod-01.lan': [
          { type: 'node', node: 'pve-prod-01', status: 'online', cpu: 0.75, mem: 9, maxmem: 10, disk: 2, maxdisk: 10 }
        ]
      }
    });

    await expect(page.locator('html')).toHaveAttribute('data-theme-preset', 'precision');
    const row = page.locator('[data-id="node-production-pve-prod-01"]');
    await expect(row.locator('.row-meter[data-meter="cpu"]')).toHaveAttribute('data-load', 'warn');
    await expect(row.locator('.row-meter[data-meter="mem"]')).toHaveAttribute('data-load', 'danger');
    await expect(row.locator('.row-meter[data-meter="disk"]')).toHaveAttribute('data-load', 'normal');

    await page.click('#display-settings-btn');
    await page.click('#inline-theme-preset-picker [data-theme-preset-option="brass"]');
    await expect(page.locator('html')).toHaveAttribute('data-theme-preset', 'brass');
    await expect.poll(async () => {
      const stored = await page.evaluate(() => JSON.parse(sessionStorage.getItem('proxmux-daily-storage') || '{}'));
      return stored.themePreset;
    }).toBe('brass');
  });
});
