#!/usr/bin/env node
/**
 * Erzeugt die fünf Firefox-Listing-Screenshots aus der echten Firefox-Oberfläche.
 *
 * Aufruf:
 *   node store/generate_firefox_screenshots.js
 *   node store/generate_firefox_screenshots.js /usr/bin/firefox
 *
 * Die Aufnahme lädt das Firefox-Paket, öffnet die Firefox-Sidebar und zeigt
 * dieselben Flächen wie die Chrome-Bilder. Light und Dark stehen nebeneinander.
 * Chrome-Bilder werden nicht übernommen. Die lokalen Demo-Hosts gelten nur
 * während der Aufnahme und werden danach aus /etc/hosts entfernt.
 */

const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const https = require('https');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const STORE = __dirname;
const FIREFOX_BIN = process.argv[2] || '/usr/bin/firefox';
const ADDON_ID = 'proxmux-manager@proxmux.devops-geek';
const HOSTS_MARK = 'proxmux-firefox-screenshots';
const HALF = { width: 640, height: 800 };

const SCENES = [
  { id: 'zeilenkonsole', output: 'firefox_screenshot_01_zeilenkonsole_1280x800.png', surface: 'sidebar' },
  { id: 'guest_backup_jobs', output: 'firefox_screenshot_02_guest_backup_jobs_1280x800.png', surface: 'sidebar' },
  { id: 'script_store', output: 'firefox_screenshot_03_script_store_1280x800.png', surface: 'sidebar' },
  { id: 'onboarding', output: 'firefox_screenshot_04_onboarding_1280x800.png', surface: 'sidebar' },
  { id: 'floating_window', output: 'firefox_screenshot_05_floating_window_1280x800.png', surface: 'floating' }
];

const CLUSTERS = [
  { id: 'production', name: 'Production', host: 'pve-prod-01.lan', ip: '127.0.0.1', node: 'pve-prod-01', vmid: 201 },
  { id: 'staging', name: 'Staging', host: 'pve-staging-01.lan', ip: '127.0.0.2', node: 'pve-staging-01', vmid: 301 },
  { id: 'homelab', name: 'Homelab', host: 'pve-homelab-01.lan', ip: '127.0.0.3', node: 'pve-homelab-01', vmid: 401 }
];

const SCRIPT_STORE_SCRIPTS = [
  { slug: 'bookstack', guideSlug: 'bookstack', name: 'BookStack', description: 'BookStack script.', type: 'ct', installUrl: 'https://raw.githubusercontent.com/community-scripts/ProxmoxVE/main/ct/bookstack.sh', scriptPath: 'ct/bookstack.sh' },
  { slug: 'docker', guideSlug: 'docker', name: 'Docker', description: 'Docker script.', type: 'ct', installUrl: 'https://raw.githubusercontent.com/community-scripts/ProxmoxVE/main/ct/docker.sh', scriptPath: 'ct/docker.sh' },
  { slug: 'nginx', guideSlug: 'nginx', name: 'Nginx', description: 'Nginx script.', type: 'ct', installUrl: 'https://raw.githubusercontent.com/community-scripts/ProxmoxVE/main/ct/nginx.sh', scriptPath: 'ct/nginx.sh' },
  { slug: 'debian', guideSlug: 'debian', name: 'Debian', description: 'Debian VM script.', type: 'vm', installUrl: 'https://raw.githubusercontent.com/community-scripts/ProxmoxVE/main/vm/debian.sh', scriptPath: 'vm/debian.sh' },
  { slug: 'post-install', guideSlug: 'post-install', name: 'Post Install', description: 'Post install tool.', type: 'addon', toolsGroup: 'pve', installUrl: 'https://raw.githubusercontent.com/community-scripts/ProxmoxVE/main/tools/pve/post-install.sh', scriptPath: 'tools/pve/post-install.sh' }
];

const FRAME_SCRIPT = `
  const page = () => content.wrappedJSObject;
  const doc = () => content.document;
  addMessageListener('ProxMux:Cmd', async (message) => {
    const cmd = message.data || {};
    const reply = (payload) => sendAsyncMessage('ProxMux:Reply', { id: cmd.id, ...payload });
    try {
      if (cmd.op === 'state') {
        const onboarding = doc().getElementById('no-auth');
        const stage = doc().getElementById('scripts-stage');
        const jobs = doc().getElementById('backup-jobs-list');
        reply({
          ok: true,
          href: String(content.location.href),
          title: doc().title || '',
          theme: doc().body ? doc().body.className : '',
          onboarding: Boolean(onboarding && !onboarding.classList.contains('hidden')),
          rows: doc().querySelectorAll('.resource-item').length,
          expanded: Boolean(doc().querySelector('[data-id="vm-production-201"].expanded')),
          jobsVisible: (() => {
            const jobs = doc().getElementById('backup-jobs-panel');
            // Die Sidebar ist höher als 800px. Der spätere Ausschnitt holt die Backup-Jobs aus dem Rohbild.
            return Boolean(jobs && !jobs.classList.contains('hidden') && jobs.getBoundingClientRect().height > 20);
          })(),
          scrollTop: doc().getElementById('main-view-content')?.scrollTop || 0,
          stage: stage ? String(stage.textContent || '') : '',
          jobs: jobs ? String(jobs.textContent || '') : '',
          text: doc().body ? String(doc().body.innerText || '').slice(0, 400) : ''
        });
        return;
      }
      if (cmd.op === 'seed') {
        const api = page().browser || page().chrome;
        await api.storage.local.set(cmd.storage || {});
        reply({ ok: true });
        return;
      }
      if (cmd.op === 'reload') {
        content.location.replace(cmd.url);
        reply({ ok: true });
        return;
      }
      if (cmd.op === 'prepare') {
        const panel = doc().getElementById('collapsible-filters');
        const toggle = doc().getElementById('filter-toggle-btn');
        if (panel && !panel.classList.contains('collapsed')) panel.classList.add('collapsed');
        if (toggle) toggle.classList.remove('active');
        const settings = doc().getElementById('inline-settings-view');
        if (settings && !settings.classList.contains('hidden')) {
          doc().getElementById('display-settings-btn')?.click();
        }
        const main = doc().getElementById('main-view-content');
        if (main) main.scrollTop = 0;
        reply({ ok: true });
        return;
      }
      if (cmd.op === 'guest') {
        doc().getElementById('session-banner')?.classList.add('hidden');
        doc().querySelector('.session-banner')?.classList.add('hidden');
        const item = doc().querySelector('[data-id="vm-production-201"]');
        const main = item && item.querySelector('.item-main');
        // Ein zweiter Klick würde die Zeile wieder zuklappen.
        if (item && main && !item.classList.contains('expanded')) main.click();
        reply({
          ok: Boolean(item && item.classList.contains('expanded')),
          className: item ? item.className : ''
        });
        return;
      }
      if (cmd.op === 'scroll-guest') {
        const pageDoc = page().document || doc();
        const main = pageDoc.getElementById('main-view-content');
        const jobs = pageDoc.getElementById('backup-jobs-panel');
        if (main && jobs) {
          // Der Ausschnitt ist kürzer als die offene Sidebar. Backup-Jobs müssen nach oben rücken.
          const before = jobs.getBoundingClientRect().top;
          if (main.scrollHeight > main.clientHeight + 8) {
            main.scrollTop = Math.max(0, jobs.offsetTop - 220);
          } else if (before > 620) {
            main.scrollTop = Math.max(0, jobs.offsetTop - 220);
          }
          if (main.scrollTop === 0 && before > 560) {
            pageDoc.documentElement.scrollTop = before - 360;
            page().scrollTo(0, before - 360);
          }
        }
        reply({
          ok: Boolean(jobs),
          scrollTop: main ? main.scrollTop : 0,
          jobsTop: jobs ? jobs.getBoundingClientRect().top : 0,
          scrollHeight: main ? main.scrollHeight : 0,
          clientHeight: main ? main.clientHeight : 0
        });
        return;
      }
      if (cmd.op === 'close-floating') {
        const api = page().browser || page().chrome;
        const stored = await api.storage.local.get(['floatingWindowId']);
        if (Number.isInteger(stored.floatingWindowId)) {
          try { await api.windows.remove(stored.floatingWindowId); } catch (_error) {}
        }
        reply({ ok: true });
        return;
      }
      if (cmd.op === 'script') {
        const row = doc().getElementById('script-bookstack');
        if (row && row.getAttribute('aria-current') !== 'true') {
          row.click();
        }
        // Der Klick baut die Leiste neu. Der alte Knopf bleibt danach abgetrennt.
        const current = doc().getElementById('script-bookstack');
        reply({ ok: Boolean(current && current.getAttribute('aria-current') === 'true') });
        return;
      }
      if (cmd.op === 'script-images') {
        const images = Array.from(doc().querySelectorAll('#scripts-stage img'));
        reply({
          ok: true,
          count: images.length,
          pending: images.filter((img) => !img.complete).length,
          broken: images.filter((img) => img.complete && img.naturalWidth === 0).length
        });
        return;
      }
      if (cmd.op === 'scroll-script') {
        doc().getElementById('session-banner')?.classList.add('hidden');
        doc().querySelector('.session-banner')?.classList.add('hidden');
        // Die Listing-Hälfte ist 800px hoch. Die Sidebar ist höher, der Store füllt sie.
        // Für den Ausschnitt bekommt die Fläche die Listing-Höhe, damit Assisted Install sichtbar bleibt.
        doc().documentElement.style.height = '800px';
        doc().body.style.height = '800px';
        doc().body.style.maxHeight = '800px';
        const stage = doc().getElementById('scripts-stage');
        const reveal = doc().getElementById('scripts-credentials-reveal');
        if (stage && reveal) {
          const stageRect = stage.getBoundingClientRect();
          const revealRect = reveal.getBoundingClientRect();
          if (revealRect.bottom > stageRect.bottom - 8) {
            stage.scrollTop += revealRect.bottom - stageRect.bottom + 16;
          }
        }
        reply({
          ok: Boolean(reveal),
          bodyHeight: Math.round(doc().body.getBoundingClientRect().height),
          installBottom: Math.round(doc().getElementById('scripts-install-btn')?.getBoundingClientRect().bottom || 0)
        });
        return;
      }
      if (cmd.op === 'floating') {
        doc().getElementById('floating-btn')?.click();
        reply({ ok: Boolean(doc().getElementById('floating-btn')) });
        return;
      }
      if (cmd.op === 'size-floating') {
        const api = page().browser || page().chrome;
        const stored = await api.storage.local.get(['floatingWindowId']);
        if (!Number.isInteger(stored.floatingWindowId)) {
          reply({ ok: false, error: 'floating-id-missing' });
          return;
        }
        // Die Listing-Hälfte ist 640x800. Das echte Floating Window dafür auf diese Grösse bringen.
        const updated = await api.windows.update(stored.floatingWindowId, {
          width: 640,
          height: 800,
          focused: true
        });
        reply({
          ok: true,
          width: updated && updated.width,
          height: updated && updated.height
        });
        return;
      }
      reply({ ok: false, error: 'unknown-op' });
    } catch (error) {
      reply({ ok: false, error: String(error && error.message ? error.message : error) });
    }
  });
`;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { encoding: 'utf8', ...options });
  if (result.status !== 0) {
    throw new Error(result.stderr || result.stdout || `${command} fehlgeschlagen`);
  }
  return result;
}

async function request(port, method, urlPath, body) {
  const payload = body ? JSON.stringify(body) : null;
  const response = await fetch(`http://127.0.0.1:${port}${urlPath}`, {
    method,
    headers: payload ? { 'content-type': 'application/json' } : undefined,
    body: payload
  });
  const text = await response.text();
  let parsed = null;
  try { parsed = JSON.parse(text); } catch (_error) { parsed = { raw: text }; }
  if (!response.ok) {
    throw new Error(`${method} ${urlPath} -> ${response.status} ${text}`);
  }
  return parsed;
}

function machineMap(clusterId) {
  return {
    production: { vm: 'prod-web-01', lxc: 'prod-monitoring', tags: { vm: 'web;critical', lxc: 'monitoring;ops' } },
    staging: { vm: 'staging-api-01', lxc: 'staging-ci-runner', tags: { vm: 'api;qa', lxc: 'ci;runner' } },
    homelab: { vm: 'homelab-media', lxc: 'homelab-automation', tags: { vm: 'media;personal', lxc: 'automation;iot' } }
  }[clusterId];
}

function buildResources(cluster) {
  const selected = machineMap(cluster.id);
  return [
    {
      type: 'node', node: cluster.node, status: 'online', uptime: 5284000,
      cpu: 0.12, mem: 7980566528, maxmem: 34359738368, disk: 42890129408, maxdisk: 137438953472
    },
    {
      type: 'qemu', vmid: cluster.vmid, name: selected.vm, node: cluster.node, status: 'running',
      uptime: 842100, cpu: 0.36, mem: 3422552064, maxmem: 8589934592, disk: 41022971904, maxdisk: 68719476736,
      tags: selected.tags.vm
    },
    {
      type: 'lxc', vmid: cluster.vmid + 1, name: selected.lxc, node: cluster.node, status: 'running',
      uptime: 194700, cpu: 0.08, mem: 560988160, maxmem: 2147483648, disk: 5920745472, maxdisk: 10737418240,
      tags: selected.tags.lxc
    }
  ];
}

function clusterByHost(hostHeader) {
  const host = String(hostHeader || '').split(':')[0];
  return CLUSTERS.find((cluster) => cluster.host === host) || null;
}

function startClusterHost(cluster, keyPath, certPath) {
  const resources = buildResources(cluster);
  const server = https.createServer({
    key: fs.readFileSync(keyPath),
    cert: fs.readFileSync(certPath)
  }, (req, res) => {
    const url = new URL(req.url || '/', `https://${cluster.host}:8006`);
    const send = (data) => {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ data }));
    };
    if (url.pathname === '/api2/json/version') return send({ version: '8.3.2' });
    if (url.pathname === '/api2/json/cluster/resources') return send(resources);
    if (url.pathname === '/api2/json/cluster/backup') {
      return send([
        { id: 'daily-web', schedule: 'daily', storage: 'backup-store', mode: 'snapshot', enabled: 1, vmid: '201', node: 'pve-prod-01' },
        { id: 'weekly-all', schedule: 'weekly', storage: 'backup-store', mode: 'snapshot', enabled: 1, all: 1 },
        { id: 'old-job', schedule: 'monthly', storage: 'other-store', mode: 'stop', enabled: 0, vmid: '202' }
      ]);
    }
    if (url.pathname === '/api2/json/cluster/tasks') return send([]);
    if (url.pathname === `/api2/json/nodes/${cluster.node}/status`) {
      return send({
        pveversion: 'pve-manager/8.3.2/abc',
        cpu: 0.14,
        memory: { used: 7980566528, total: 34359738368 }
      });
    }
    if (url.pathname === `/api2/json/nodes/${cluster.node}/network`) {
      return send([{ type: 'bridge', iface: 'vmbr0', address: `10.20.${cluster.vmid % 100}.10`, active: 1 }]);
    }
    if (url.pathname.includes('/rrddata')) return send([{ netin: 1200, netout: 900, diskread: 500, diskwrite: 200 }]);
    const configMatch = url.pathname.match(/\/(qemu|lxc)\/(\d+)\/config$/);
    if (configMatch) {
      const [, type, vmid] = configMatch;
      if (type === 'qemu') return send({ ostype: 'l26', vga: 'qxl', scsi0: `local-lvm:vm-${vmid}-disk-0,size=64G` });
      return send({ ostype: 'debian', rootfs: `local-lvm:subvol-${vmid}-disk-0,size=10G` });
    }
    const statusMatch = url.pathname.match(/\/(qemu|lxc)\/(\d+)\/status\/current$/);
    if (statusMatch) {
      const guest = resources.find((item) => String(item.vmid) === statusMatch[2]) || resources[1];
      return send({
        status: 'running',
        cpu: guest.cpu,
        mem: guest.mem,
        maxmem: guest.maxmem,
        uptime: guest.uptime,
        disk: guest.disk,
        netin: 782100,
        netout: 340100,
        diskread: 602300,
        diskwrite: 182000
      });
    }
    if (url.pathname.endsWith('/snapshot')) return send([]);
    const lxcIf = url.pathname.match(/\/lxc\/(\d+)\/interfaces$/);
    if (lxcIf) return send([{ name: 'eth0', inet: `10.20.${cluster.vmid % 100}.31/24` }]);
    if (url.pathname.includes('/agent/network-get-interfaces')) {
      return send({
        result: [{ name: 'eth0', 'ip-addresses': [{ 'ip-address-type': 'ipv4', 'ip-address': `10.20.${cluster.vmid % 100}.21` }] }]
      });
    }
    if (url.pathname.startsWith('/api2/json/')) return send({});
    res.writeHead(404);
    res.end('missing');
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(8006, cluster.ip, () => resolve(server));
  });
}

function issueCertificates(workDir) {
  const caKey = path.join(workDir, 'ca.key');
  const caCert = path.join(workDir, 'ca.pem');
  const keyPath = path.join(workDir, 'key.pem');
  const csrPath = path.join(workDir, 'req.pem');
  const certPath = path.join(workDir, 'cert.pem');
  const extPath = path.join(workDir, 'san.cnf');
  const sans = CLUSTERS.map((cluster) => `DNS:${cluster.host}`).concat(CLUSTERS.map((cluster) => `IP:${cluster.ip}`));
  fs.writeFileSync(extPath, `subjectAltName=${sans.join(',')}\nbasicConstraints=CA:FALSE\n`);
  run('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', caKey, '-out', caCert, '-days', '1', '-subj', '/CN=PROXMUX Firefox Screenshot CA', '-addext', 'basicConstraints=CA:TRUE']);
  run('openssl', ['req', '-newkey', 'rsa:2048', '-nodes', '-keyout', keyPath, '-out', csrPath, '-subj', '/CN=pve-prod-01.lan']);
  run('openssl', ['x509', '-req', '-in', csrPath, '-CA', caCert, '-CAkey', caKey, '-CAcreateserial', '-out', certPath, '-days', '1', '-extfile', extPath]);
  return { caCert, keyPath, certPath };
}

function prepareProfile(profileDir, caCert) {
  fs.mkdirSync(profileDir, { recursive: true });
  run('certutil', ['-N', '--empty-password', '-d', `sql:${profileDir}`]);
  run('certutil', ['-A', '-n', 'proxmux-firefox-screenshot-ca', '-t', 'C,,', '-i', caCert, '-d', `sql:${profileDir}`]);
}

function ensureHyprlandEnv() {
  if (process.env.HYPRLAND_INSTANCE_SIGNATURE) return;
  const runtime = `/run/user/${process.getuid()}/hypr`;
  if (!fs.existsSync(runtime)) return;
  const signature = fs.readdirSync(runtime).find((name) => !name.startsWith('.'));
  if (signature) process.env.HYPRLAND_INSTANCE_SIGNATURE = signature;
}

function resizeFirefoxWindow(height) {
  ensureHyprlandEnv();
  const listed = spawnSync('hyprctl', ['clients', '-j'], { encoding: 'utf8' });
  if (listed.status !== 0) return false;
  const clients = JSON.parse(listed.stdout || '[]');
  const client = clients.find((item) => item.class === 'firefox' && /Mozilla Firefox/.test(item.title || ''));
  if (!client) return false;
  spawnSync('hyprctl', ['dispatch', 'setfloating', `address:${client.address}`], { encoding: 'utf8' });
  const resized = spawnSync('hyprctl', ['dispatch', 'resizewindowpixel', `exact 1180 ${height},address:${client.address}`], { encoding: 'utf8' });
  return resized.status === 0;
}

function readUuid(profileDir) {
  const prefsPath = path.join(profileDir, 'prefs.js');
  if (!fs.existsSync(prefsPath)) return null;
  const prefs = fs.readFileSync(prefsPath, 'utf8');
  const match = prefs.match(/extensions\.webextensions\.uuids",\s*"(\{.*?\})"/);
  if (!match) return null;
  return JSON.parse(match[1].replace(/\\"/g, '"'))[ADDON_ID] || null;
}

function installDemoHosts() {
  const original = fs.readFileSync('/etc/hosts', 'utf8');
  if (original.includes(HOSTS_MARK)) {
    throw new Error('Demo-Hosts aus einem früheren Lauf stehen noch in /etc/hosts.');
  }
  const block = [
    '',
    `# ${HOSTS_MARK}`,
    ...CLUSTERS.map((cluster) => `${cluster.ip} ${cluster.host}`),
    `# ${HOSTS_MARK}-end`,
    ''
  ].join('\n');
  run('sudo', ['tee', '-a', '/etc/hosts'], { input: block });
  return original;
}

function restoreDemoHosts(original) {
  if (typeof original !== 'string') return;
  run('sudo', ['tee', '/etc/hosts'], { input: original, stdio: ['pipe', 'ignore', 'pipe'] });
}

function seedStorage(sceneId, theme) {
  if (sceneId === 'onboarding') {
    return {
      theme,
      displaySettings: { uptime: true, ip: true, os: true, vmid: true, tags: true },
      consoleTabMode: 'duplicate',
      defaultActionClickMode: 'sidepanel',
      scriptsPanelCollapsed: true,
      settingsViewOpen: false,
      activeClusterTabId: '__all__',
      clusters: {},
      activeClusterId: null
    };
  }
  const clusters = {};
  CLUSTERS.forEach((cluster) => {
    clusters[cluster.id] = {
      id: cluster.id,
      name: cluster.name,
      proxmoxUrl: `https://${cluster.host}:8006`,
      apiUser: 'api-admin@pve',
      apiTokenId: 'full-access',
      apiSecret: 'screenshot-secret',
      apiToken: 'api-admin@pve!full-access=screenshot-secret',
      failoverUrls: [],
      isEnabled: true
    };
  });
  return {
    theme,
    displaySettings: { uptime: true, ip: true, os: true, vmid: true, tags: true },
    consoleTabMode: 'duplicate',
    defaultActionClickMode: 'sidepanel',
    scriptsPanelCollapsed: sceneId !== 'script_store',
    settingsViewOpen: false,
    activeClusterTabId: sceneId === 'zeilenkonsole' || sceneId === 'floating_window' ? '__all__' : 'production',
    clusters,
    activeClusterId: 'production',
    communityScriptsCatalogCacheV1: {
      source: 'fixture',
      updatedAt: Date.now(),
      schemaVersion: 2,
      scripts: SCRIPT_STORE_SCRIPTS
    },
    ...(sceneId === 'floating_window' ? {
      floatingWindowGeometry: { width: 640, height: 800, left: 48, top: 48 }
    } : {})
  };
}

const FIND_SIDEBAR_WINDOW = `
  const findSidebarWindow = () => {
    const wins = Services.wm.getEnumerator('navigator:browser');
    let fallback = null;
    while (wins.hasMoreElements()) {
      const win = wins.getNext();
      if (!fallback) fallback = win;
      const box = win.document.getElementById('sidebar-box');
      // Das Floating Window ist ebenfalls ein Browserfenster. Die Sidebar liegt nur im Hauptfenster.
      if (win.SidebarController && (win.SidebarController.isOpen || (box && !box.hidden))) return win;
    }
    return fallback || Services.wm.getMostRecentWindow('navigator:browser');
  };
`;

async function chrome(driverPort, sessionId, script, args = []) {
  await request(driverPort, 'POST', `/session/${sessionId}/moz/context`, { context: 'chrome' });
  const result = await request(driverPort, 'POST', `/session/${sessionId}/execute/sync`, { script, args });
  return result.value;
}

async function chromeAsync(driverPort, sessionId, script, args = []) {
  await request(driverPort, 'POST', `/session/${sessionId}/moz/context`, { context: 'chrome' });
  const result = await request(driverPort, 'POST', `/session/${sessionId}/execute/async`, { script, args });
  return result.value;
}

async function clickChrome(driverPort, sessionId, selector) {
  await request(driverPort, 'POST', `/session/${sessionId}/moz/context`, { context: 'chrome' });
  const found = await request(driverPort, 'POST', `/session/${sessionId}/element`, { using: 'css selector', value: selector });
  const elementId = found.value['element-6066-11e4-a52e-4f735466cecf'] || found.value.ELEMENT;
  if (!elementId) throw new Error(`Element fehlt: ${selector}`);
  await request(driverPort, 'POST', `/session/${sessionId}/element/${elementId}/click`, {});
}

async function openSidebar(driverPort, sessionId) {
  await focusMainBrowserWindow(driverPort, sessionId);
  await chrome(driverPort, sessionId, `
    ${FIND_SIDEBAR_WINDOW}
    const win = findSidebarWindow();
    win.focus();
    // Die Sidebar soll in den 800px-Ausschnitt passen, ohne die Fläche zu stauchen.
    win.resizeTo(1180, 900);
    return true;
  `);
  resizeFirefoxWindow(900);
  await chrome(driverPort, sessionId, `
    ${FIND_SIDEBAR_WINDOW}
    const win = findSidebarWindow();
    win.focus();
    const box = win.document.getElementById('sidebar-box');
    if (box) {
      box.style.width = '640px';
      box.style.maxWidth = 'none';
    }
    return Boolean(win.SidebarController && win.SidebarController.isOpen);
  `);
  const already = await chrome(driverPort, sessionId, `
    ${FIND_SIDEBAR_WINDOW}
    const win = findSidebarWindow();
    return Boolean(win.SidebarController && win.SidebarController.isOpen);
  `);
  if (!already) {
    await clickChrome(driverPort, sessionId, '#unified-extensions-button');
    await sleep(400);
    await clickChrome(driverPort, sessionId, '#proxmux-manager_proxmux_devops-geek-browser-action .unified-extensions-item-action-button');
  }
  for (let attempt = 0; attempt < 20; attempt += 1) {
    resizeFirefoxWindow(900);
    const open = await chrome(driverPort, sessionId, `
      ${FIND_SIDEBAR_WINDOW}
      const win = findSidebarWindow();
      const box = win.document.getElementById('sidebar-box');
      if (box) {
        box.style.width = '640px';
        box.style.maxWidth = 'none';
      }
      const inner = win.SidebarController && win.SidebarController.browser
        ? win.SidebarController.browser.contentWindow.document.getElementById('webext-panels-browser')
        : null;
      return {
        open: Boolean(win.SidebarController && win.SidebarController.isOpen),
        uri: inner && inner.currentURI ? inner.currentURI.spec : '',
        width: box ? box.getBoundingClientRect().width : 0,
        height: box ? box.getBoundingClientRect().height : 0
      };
    `);
    if (open.open && String(open.uri).includes('/popup/popup.html') && open.width >= 600 && open.height >= 800) {
      console.log(`[firefox-shots] sidebar ${Math.round(open.width)}x${Math.round(open.height)}`);
      return open;
    }
    await sleep(250);
  }
  throw new Error('Firefox-Sidebar ist nicht bereit.');
}

let loadedSidebarHref = '';

async function sidebarCommand(driverPort, sessionId, command) {
  const href = await chrome(driverPort, sessionId, `
    ${FIND_SIDEBAR_WINDOW}
    const win = findSidebarWindow();
    const panel = win && win.SidebarController && win.SidebarController.browser;
    const inner = panel && panel.contentWindow && panel.contentWindow.document
      ? panel.contentWindow.document.getElementById('webext-panels-browser')
      : null;
    return inner && inner.currentURI ? inner.currentURI.spec : '';
  `);
  // Das Frame-Skript nur einmal pro Sidebar-Dokument laden. Sonst bleibt jeder alte Listener aktiv.
  const loadScript = Boolean(href) && href !== loadedSidebarHref;
  const result = await chromeAsync(driverPort, sessionId, `
    const done = arguments[arguments.length - 1];
    const command = arguments[0];
    const source = arguments[1];
    const loadScript = arguments[2];
    ${FIND_SIDEBAR_WINDOW}
    const win = findSidebarWindow();
    const panel = win && win.SidebarController && win.SidebarController.browser;
    const inner = panel && panel.contentWindow && panel.contentWindow.document
      ? panel.contentWindow.document.getElementById('webext-panels-browser')
      : null;
    if (!inner) return done({ ok: false, error: 'sidebar-browser-missing' });
    const mm = inner.messageManager;
    const id = String(Date.now()) + '-' + Math.random();
    const listener = {
      receiveMessage(message) {
        if (!message.data || message.data.id !== id) return;
        mm.removeMessageListener('ProxMux:Reply', listener);
        done(message.data);
      }
    };
    mm.addMessageListener('ProxMux:Reply', listener);
    if (loadScript) mm.loadFrameScript('data:application/javascript,' + encodeURIComponent(source), false);
    mm.sendAsyncMessage('ProxMux:Cmd', { ...command, id });
    setTimeout(() => done({ ok: false, error: 'sidebar-timeout' }), 8000);
  `, [command, FRAME_SCRIPT, loadScript]);
  if (loadScript && result && result.ok === true) loadedSidebarHref = href;
  if (command.op === 'reload') loadedSidebarHref = '';
  if (!result || result.ok !== true) {
    throw new Error(`Sidebar-Befehl ${command.op} fehlgeschlagen: ${JSON.stringify(result)}`);
  }
  return result;
}

async function waitForSidebar(driverPort, sessionId, predicate, label) {
  let last = null;
  for (let attempt = 0; attempt < 30; attempt += 1) {
    last = await sidebarCommand(driverPort, sessionId, { op: 'state' });
    if (predicate(last)) return last;
    await sleep(300);
  }
  throw new Error(`${label} nicht erreicht: ${JSON.stringify(last)}`);
}

async function applyThemeChrome(driverPort, sessionId, theme) {
  await chrome(driverPort, sessionId, `
    const dark = arguments[0] === 'dark';
    Services.prefs.setIntPref('ui.systemUsesDarkTheme', dark ? 1 : 0);
    Services.prefs.setIntPref('layout.css.prefers-color-scheme.content-override', dark ? 0 : 1);
    return dark;
  `, [theme]);
  await sleep(300);
}

async function showScene(driverPort, sessionId, popupUrl, sceneId, theme) {
  await applyThemeChrome(driverPort, sessionId, theme);
  await sidebarCommand(driverPort, sessionId, { op: 'seed', storage: seedStorage(sceneId, theme) });
  await sidebarCommand(driverPort, sessionId, { op: 'reload', url: `${popupUrl}?shot=${sceneId}-${theme}-${Date.now()}` });
  await sleep(700);
  if (sceneId === 'onboarding') {
    await waitForSidebar(driverPort, sessionId, (state) => state.onboarding && /Welcome to PROXMUX/.test(state.text), 'Onboarding');
    await sidebarCommand(driverPort, sessionId, { op: 'prepare' });
    return;
  }
  if (sceneId === 'script_store') {
    // Der geöffnete Store blendet die Liste aus. Die Zeilen bleiben im DOM, die Szene wartet auf den Store.
    await waitForSidebar(driverPort, sessionId, (state) => !state.onboarding && /bookstack\.sh/.test(state.text), 'Script Store');
  } else {
    const minimumRows = sceneId === 'zeilenkonsole' || sceneId === 'floating_window' ? 6 : 3;
    await waitForSidebar(driverPort, sessionId, (state) => state.rows >= minimumRows && !state.onboarding, 'Ressourcenliste');
  }
  await sidebarCommand(driverPort, sessionId, { op: 'prepare' });
  if (sceneId === 'guest_backup_jobs') {
    let expanded = false;
    for (let attempt = 0; attempt < 6 && !expanded; attempt += 1) {
      await sidebarCommand(driverPort, sessionId, { op: 'guest' });
      try {
        await waitForSidebar(driverPort, sessionId, (state) => state.expanded && /daily-web/.test(state.jobs), 'Backup-Jobs');
        expanded = true;
      } catch (error) {
        if (attempt === 5) throw error;
        await sleep(300);
      }
    }
    const scrolled = await sidebarCommand(driverPort, sessionId, { op: 'scroll-guest' });
    console.log(`[firefox-shots] guest-scroll ${JSON.stringify(scrolled)}`);
    await waitForSidebar(driverPort, sessionId, (state) => state.jobsVisible && /daily-web/.test(state.jobs), 'Backup-Jobs im Ausschnitt');
    await sleep(250);
  }
  if (sceneId === 'script_store') {
    await waitForSidebar(driverPort, sessionId, (state) => /bookstack\.sh/.test(state.text), 'Script Store');
    await sidebarCommand(driverPort, sessionId, { op: 'script' });
    const stage = await waitForSidebar(
      driverPort,
      sessionId,
      (state) => state.stage.includes('ct/bookstack.sh') && /Start credentials/.test(state.stage) && /•{4,}/.test(state.stage),
      'Script-Details'
    );
    if (!/Reveal|Hide/.test(stage.stage)) {
      throw new Error('Startzugänge sind nicht verdeckt.');
    }
    let images = null;
    for (let attempt = 0; attempt < 20; attempt += 1) {
      images = await sidebarCommand(driverPort, sessionId, { op: 'script-images' });
      if (images.count > 0 && images.pending === 0 && images.broken === 0) break;
      await sleep(250);
    }
    if (!images || images.count < 1 || images.pending || images.broken) {
      throw new Error(`Script-Bilder nicht geladen: ${JSON.stringify(images)}`);
    }
    await sidebarCommand(driverPort, sessionId, { op: 'scroll-script' });
    await sleep(250);
  }
}

async function screenshotSidebar(driverPort, sessionId, filePath) {
  await request(driverPort, 'POST', `/session/${sessionId}/moz/context`, { context: 'chrome' });
  const box = await request(driverPort, 'POST', `/session/${sessionId}/element`, { using: 'css selector', value: '#sidebar-box' });
  const boxId = box.value['element-6066-11e4-a52e-4f735466cecf'] || box.value.ELEMENT;
  const shot = await request(driverPort, 'GET', `/session/${sessionId}/element/${boxId}/screenshot`);
  fs.writeFileSync(filePath, Buffer.from(shot.value, 'base64'));
}

async function focusWindowWithUrl(driverPort, sessionId, fragment) {
  const handles = await request(driverPort, 'GET', `/session/${sessionId}/window/handles`);
  for (const handle of handles.value || []) {
    try {
      await request(driverPort, 'POST', `/session/${sessionId}/window`, { handle });
      const current = await request(driverPort, 'GET', `/session/${sessionId}/url`);
      if (String(current.value || '').includes(fragment)) return true;
    } catch (_error) {
      // Geschlossene Fenster bleiben kurz als Handle stehen.
    }
  }
  return false;
}

async function focusMainBrowserWindow(driverPort, sessionId) {
  await request(driverPort, 'POST', `/session/${sessionId}/moz/context`, { context: 'content' });
  const handles = await request(driverPort, 'GET', `/session/${sessionId}/window/handles`);
  for (const handle of handles.value || []) {
    try {
      await request(driverPort, 'POST', `/session/${sessionId}/window`, { handle });
      const current = await request(driverPort, 'GET', `/session/${sessionId}/url`);
      const href = String(current.value || '');
      if (!href.includes('view=floating') && !href.startsWith('moz-extension://')) return true;
    } catch (_error) {
      // Geschlossene Fenster bleiben kurz als Handle stehen.
    }
  }
  return false;
}

async function closeFloatingWindow(driverPort, sessionId) {
  for (let pass = 0; pass < 8; pass += 1) {
    await request(driverPort, 'POST', `/session/${sessionId}/moz/context`, { context: 'content' });
    const handles = await request(driverPort, 'GET', `/session/${sessionId}/window/handles`);
    let closed = 0;
    for (const handle of handles.value || []) {
      try {
        await request(driverPort, 'POST', `/session/${sessionId}/window`, { handle });
        const current = await request(driverPort, 'GET', `/session/${sessionId}/url`);
        if (!String(current.value || '').includes('view=floating')) continue;
        await request(driverPort, 'POST', `/session/${sessionId}/execute/sync`, {
          script: 'window.close(); return true;',
          args: []
        });
        closed += 1;
      } catch (_error) {
        // Das Fenster kann sich beim Schliessen sofort entziehen.
      }
    }
    if (!closed) break;
    await sleep(250);
  }
  await focusMainBrowserWindow(driverPort, sessionId);
}

async function readFloatingState(driverPort, sessionId) {
  await request(driverPort, 'POST', `/session/${sessionId}/moz/context`, { context: 'content' });
  const current = await request(driverPort, 'GET', `/session/${sessionId}/url`);
  if (!String(current.value || '').includes('view=floating')) return null;
  const state = await request(driverPort, 'POST', `/session/${sessionId}/execute/sync`, {
    script: `return {
      href: location.href,
      title: document.title || '',
      ready: document.readyState,
      theme: document.body ? document.body.className : '',
      rows: document.querySelectorAll('.resource-item').length,
      html: document.documentElement ? String(document.documentElement.outerHTML || '').slice(0, 180) : '',
      text: document.body ? String(document.body.innerText || '').slice(0, 240) : ''
    };`,
    args: []
  });
  return state.value || null;
}

async function waitForFloating(driverPort, sessionId, theme) {
  const themeClass = theme === 'dark' ? 'dark-theme' : 'light-theme';
  let last = null;
  for (let attempt = 0; attempt < 24; attempt += 1) {
    await request(driverPort, 'POST', `/session/${sessionId}/moz/context`, { context: 'content' });
    const handles = await request(driverPort, 'GET', `/session/${sessionId}/window/handles`);
    for (const handle of handles.value || []) {
      try {
        await request(driverPort, 'POST', `/session/${sessionId}/window`, { handle });
        const current = await request(driverPort, 'GET', `/session/${sessionId}/url`);
        if (!String(current.value || '').includes('view=floating')) continue;
        last = await readFloatingState(driverPort, sessionId);
        if (last && String(last.theme || '').includes(themeClass) && last.rows >= 6) return last;
      } catch (_error) {
        // Ein noch ladendes Floating Window wird im nächsten Durchgang erneut gelesen.
      }
    }
    if (attempt === 8 && last && String(last.href || '').includes('view=floating')) {
      await request(driverPort, 'POST', `/session/${sessionId}/execute/sync`, {
        script: 'location.reload(); return true;',
        args: []
      });
      await sleep(700);
    }
    await sleep(250);
  }
  throw new Error(`Floating Window ${theme} nicht bereit: ${JSON.stringify(last)}`);
}

async function screenshotFloating(driverPort, sessionId, filePath) {
  await request(driverPort, 'POST', `/session/${sessionId}/moz/context`, { context: 'content' });
  const current = await request(driverPort, 'GET', `/session/${sessionId}/url`);
  if (!String(current.value || '').includes('view=floating')) {
    const focused = await focusWindowWithUrl(driverPort, sessionId, 'view=floating');
    if (!focused) throw new Error('Floating Window fehlt.');
  }
  try {
    await request(driverPort, 'POST', `/session/${sessionId}/window/rect`, { width: 640, height: 800 });
  } catch (_error) {
    // Wayland kann die Lage verweigern; die Aufnahme wird danach auf 640x800 gebracht.
  }
  await sleep(400);
  const shot = await request(driverPort, 'GET', `/session/${sessionId}/screenshot`);
  fs.writeFileSync(filePath, Buffer.from(shot.value, 'base64'));
}

function contentBottom(imagePath) {
  const probe = spawnSync('python3', ['-c', `
from PIL import Image
im = Image.open(${JSON.stringify(imagePath)}).convert('RGB')
w, h = im.size
bg = im.getpixel((8, h - 8))
bottom = h - 1
for y in range(h - 1, 80, -1):
    if any(im.getpixel((x, y)) != bg for x in range(0, w, 6)):
        bottom = y
        break
print(bottom)
`], { encoding: 'utf8' });
  if (probe.status !== 0) throw new Error(probe.stderr || 'Inhaltsende nicht lesbar');
  return Number(probe.stdout.trim());
}

function normalizeHalf(inputPath, outputPath, { cropOnly = false, keepBottomCrop = false } = {}) {
  const rawHeight = Number(run('magick', ['identify', '-format', '%h', inputPath]).stdout.trim());
  if (keepBottomCrop && rawHeight > HALF.height) {
    // Voller Breite: Firefox-Kopf behalten und den Ausschnitt bis zu den Backup-Jobs legen.
    const header = 78;
    const bottom = Math.min(rawHeight - 1, contentBottom(inputPath) + 16);
    const bodyHeight = HALF.height - header;
    const bodyTop = Math.max(header, bottom - bodyHeight + 1);
    const headerPath = `${outputPath}.header.png`;
    const bodyPath = `${outputPath}.body.png`;
    run('magick', [inputPath, '-crop', `${HALF.width}x${header}+0+0`, '+repage', headerPath]);
    run('magick', [inputPath, '-crop', `${HALF.width}x${bodyHeight}+0+${bodyTop}`, '+repage', bodyPath]);
    run('magick', [headerPath, bodyPath, '-append', '+repage', outputPath]);
    fs.unlinkSync(headerPath);
    fs.unlinkSync(bodyPath);
  } else if (cropOnly) {
    const rawWidth = Number(run('magick', ['identify', '-format', '%w', inputPath]).stdout.trim());
    if (rawWidth > HALF.width + 40) {
      // Bleibt das Floating Window breit, die ganze Fläche auf 640 bringen statt nur links zu beschneiden.
      run('magick', [
        inputPath,
        '-resize', `${HALF.width}x`,
        '-background', '#0f111a',
        '-gravity', 'north',
        '-extent', `${HALF.width}x${HALF.height}`,
        '+repage',
        outputPath
      ]);
    } else {
      run('magick', [
        inputPath,
        '-gravity', 'northwest',
        '-crop', `${HALF.width}x${HALF.height}+0+0`,
        '+repage',
        '-background', '#0f111a',
        '-extent', `${HALF.width}x${HALF.height}`,
        outputPath
      ]);
    }
  } else {
    // Breite zuerst auf 640 bringen, danach den oberen Ausschnitt 640x800 behalten.
    run('magick', [
      inputPath,
      '-resize', `${HALF.width}x`,
      '-background', '#0f111a',
      '-gravity', 'north',
      '-extent', `${HALF.width}x${HALF.height}`,
      outputPath
    ]);
  }
  const info = run('magick', ['identify', '-format', '%w %h', outputPath]).stdout.trim();
  if (info !== `${HALF.width} ${HALF.height}`) {
    throw new Error(`${outputPath} hat Mass ${info}`);
  }
}

function compose(lightPath, darkPath, outputPath) {
  run('magick', [lightPath, darkPath, '+append', outputPath]);
  const info = run('magick', ['identify', '-format', '%w %h', outputPath]).stdout.trim();
  if (info !== '1280 800') throw new Error(`${outputPath} hat Mass ${info}`);
}

async function main() {
  const version = spawnSync(FIREFOX_BIN, ['--version'], { encoding: 'utf8' });
  if (version.status !== 0) throw new Error(`Firefox fehlt: ${FIREFOX_BIN}`);
  console.log(`[firefox-shots] ${version.stdout.trim()}`);

  run(process.execPath, [path.join(ROOT, 'scripts/build-packages.js')], { cwd: ROOT });

  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'proxmux-firefox-shots-'));
  const zipPath = path.join(workDir, 'proxmux-firefox.zip');
  run('zip', ['-qr', zipPath, '.'], { cwd: path.join(ROOT, 'dist/firefox') });
  const certs = issueCertificates(workDir);
  const profileDir = path.join(workDir, 'profile');
  prepareProfile(profileDir, certs.caCert);

  let originalHosts = null;
  const servers = [];
  let driver = null;
  let sessionId = null;
  const driverPort = 4900 + Math.floor(Math.random() * 200);

  try {
    originalHosts = installDemoHosts();
    for (const cluster of CLUSTERS) {
      servers.push(await startClusterHost(cluster, certs.keyPath, certs.certPath));
    }

    driver = spawn('geckodriver', ['--port', String(driverPort), '--binary', FIREFOX_BIN], {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, MOZ_REMOTE_ALLOW_SYSTEM_ACCESS: '1', MOZ_ENABLE_WAYLAND: '1' }
    });
    for (let attempt = 0; attempt < 40; attempt += 1) {
      try {
        await request(driverPort, 'GET', '/status');
        break;
      } catch (_error) {
        await sleep(250);
      }
    }

    const session = await request(driverPort, 'POST', '/session', {
      capabilities: {
        alwaysMatch: {
          browserName: 'firefox',
          'moz:firefoxOptions': {
            binary: FIREFOX_BIN,
            args: ['-profile', profileDir],
            prefs: {
              'xpinstall.signatures.required': false,
              'extensions.autoDisableScopes': 0,
              'intl.locale.requested': 'en-US',
              'browser.shell.checkDefaultBrowser': false
            }
          }
        }
      }
    });
    sessionId = session.value.sessionId;
    await request(driverPort, 'POST', `/session/${sessionId}/timeouts`, { script: 30000, pageLoad: 30000 });
    await request(driverPort, 'POST', `/session/${sessionId}/window/rect`, { width: 1280, height: 980 }).catch(() => {});

    const installed = await request(driverPort, 'POST', `/session/${sessionId}/moz/addon/install`, { path: zipPath, temporary: true });
    if (installed.value !== ADDON_ID) throw new Error(`Add-on nicht geladen: ${installed.value}`);

    let uuid = null;
    for (let attempt = 0; attempt < 20 && !uuid; attempt += 1) {
      uuid = readUuid(profileDir);
      if (!uuid) await sleep(250);
    }
    if (!uuid) throw new Error('Add-on-UUID fehlt');
    const popupUrl = `moz-extension://${uuid}/popup/popup.html`;

    await openSidebar(driverPort, sessionId);
    console.log('[firefox-shots] Sidebar offen');

    for (const scene of SCENES) {
      const halves = {};
      for (const theme of ['light', 'dark']) {
        await openSidebar(driverPort, sessionId);
        await showScene(driverPort, sessionId, popupUrl, scene.id, theme);
        const raw = path.join(workDir, `${scene.id}-${theme}-raw.png`);
        const half = path.join(workDir, `${scene.id}-${theme}.png`);
        if (scene.surface === 'floating') {
          await closeFloatingWindow(driverPort, sessionId);
          await openSidebar(driverPort, sessionId);
          await sidebarCommand(driverPort, sessionId, { op: 'floating' });
          await sleep(800);
          let sized = null;
          for (let attempt = 0; attempt < 12 && !sized; attempt += 1) {
            try {
              sized = await sidebarCommand(driverPort, sessionId, { op: 'size-floating' });
            } catch (error) {
              if (attempt === 11) console.log(`[firefox-shots] floating-size übersprungen: ${error.message}`);
              await sleep(250);
            }
          }
          if (sized) console.log(`[firefox-shots] floating-size ${JSON.stringify(sized)}`);
          await waitForFloating(driverPort, sessionId, theme);
          await screenshotFloating(driverPort, sessionId, raw);
          const rawSize = run('magick', ['identify', '-format', '%wx%h', raw]).stdout.trim();
          console.log(`[firefox-shots] floating-raw ${theme} ${rawSize}`);
          await closeFloatingWindow(driverPort, sessionId);
        } else {
          await screenshotSidebar(driverPort, sessionId, raw);
        }
        normalizeHalf(raw, half, {
          cropOnly: scene.surface === 'floating',
          keepBottomCrop: scene.id === 'guest_backup_jobs' || scene.id === 'script_store'
        });
        halves[theme] = half;
        console.log(`[firefox-shots] ${scene.id} ${theme}`);
      }
      const output = path.join(STORE, scene.output);
      compose(halves.light, halves.dark, output);
      console.log(`[firefox-shots] gespeichert ${scene.output}`);
    }
  } finally {
    if (sessionId) {
      try { await request(driverPort, 'DELETE', `/session/${sessionId}`); } catch (_error) {}
    }
    if (driver) driver.kill('SIGTERM');
    for (const server of servers) server.close();
    restoreDemoHosts(originalHosts);
  }
}

main().catch((error) => {
  console.error(error && error.stack ? error.stack : error);
  process.exit(1);
});
