#!/usr/bin/env node
/**
 * Prüft das Firefox-Paket auf einer angegebenen Firefox-Binary.
 *
 * Aufruf:
 *   node scripts/check-firefox-runtime.js /usr/bin/firefox
 *   node scripts/check-firefox-runtime.js /usr/bin/firefox-esr
 *
 * Die Prüfung lädt das gebaute Paket temporär und prüft Oberfläche,
 * Options-Seite, portloses Host-Muster gegen Port 8006, Session-Nachweis,
 * Assisted Install, SPICE-Öffnen, Firefox-Sidebar und Floating-Window-Lage.
 * Der lokale HTTPS-Host spricht die Proxmox-Pfade, die diese Wege brauchen.
 */

const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const https = require('https');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const FIREFOX_BIN = process.argv[2];
const ADDON_ID = 'proxmux-manager@proxmux.devops-geek';
const HOST = 'https://127.0.0.1:8006';
const INSTALL_COMMAND = 'bash -c "$(curl -fsSL https://raw.githubusercontent.com/community-scripts/ProxmoxVE/main/ct/docker.sh)"';

if (!FIREFOX_BIN) {
  console.error('Firefox-Binary fehlt.');
  process.exit(2);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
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

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { encoding: 'utf8', ...options });
  if (result.status !== 0) {
    throw new Error(result.stderr || result.stdout || `${command} fehlgeschlagen`);
  }
  return result;
}

async function focusWindowWithUrl(driverPort, sessionId, fragment) {
  const handles = await request(driverPort, 'GET', `/session/${sessionId}/window/handles`);
  for (const handle of handles.value || []) {
    try {
      await request(driverPort, 'POST', `/session/${sessionId}/window`, { handle });
      const current = await request(driverPort, 'GET', `/session/${sessionId}/url`);
      if (!fragment || String(current.value || '').includes(fragment)) return true;
    } catch (_error) {
      // Geschlossene Floating Windows bleiben kurz als Handle stehen.
    }
  }
  return false;
}

async function openExtensionPage(driverPort, sessionId, url) {
  await request(driverPort, 'POST', `/session/${sessionId}/moz/context`, { context: 'chrome' });
  await request(driverPort, 'POST', `/session/${sessionId}/execute/sync`, {
    script: `
      const url = arguments[0];
      const win = Services.wm.getMostRecentWindow('navigator:browser');
      win.focus();
      const principal = Services.scriptSecurityManager.getSystemPrincipal();
      win.gBrowser.selectedBrowser.loadURI(Services.io.newURI(url), { triggeringPrincipal: principal });
      return url;
    `,
    args: [url]
  });
  await sleep(800);
  await request(driverPort, 'POST', `/session/${sessionId}/moz/context`, { context: 'content' });
  const marker = url.replace(/^moz-extension:\/\/[^/]+/, '');
  for (let attempt = 0; attempt < 12; attempt += 1) {
    if (await focusWindowWithUrl(driverPort, sessionId, marker)) return;
    await sleep(250);
  }
}

async function readFirefoxSidebar(driverPort, sessionId) {
  await request(driverPort, 'POST', `/session/${sessionId}/moz/context`, { context: 'chrome' });
  const state = await request(driverPort, 'POST', `/session/${sessionId}/execute/sync`, {
    script: `
      const win = Services.wm.getMostRecentWindow('navigator:browser');
      const controller = win.SidebarController || win.SidebarUI || null;
      const box = win.document.getElementById('sidebar-box');
      const panelBrowser = controller && controller.browser
        ? controller.browser
        : win.document.getElementById('sidebar');
      let extensionURI = '';
      let title = '';
      let text = '';
      let nestedError = '';
      try {
        const panelWindow = panelBrowser && panelBrowser.contentWindow;
        const inner = panelWindow && panelWindow.document
          ? panelWindow.document.getElementById('webext-panels-browser')
          : null;
        extensionURI = inner && inner.currentURI ? inner.currentURI.spec : '';
        const doc = inner && inner.contentDocument;
        title = doc && doc.title ? doc.title : '';
        text = doc && doc.body ? doc.body.innerText.slice(0, 180) : '';
        var documentReady = Boolean(doc && doc.body);
      } catch (error) {
        nestedError = String(error);
      }
      return {
        open: Boolean(controller && controller.isOpen),
        command: controller && controller.currentID ? controller.currentID : '',
        boxHidden: box ? box.hidden : null,
        panelURI: panelBrowser && panelBrowser.currentURI ? panelBrowser.currentURI.spec : '',
        extensionURI,
        title,
        text,
        documentReady: typeof documentReady === 'boolean' ? documentReady : false,
        nestedError,
        controller: controller ? (win.SidebarController ? 'SidebarController' : 'SidebarUI') : ''
      };
    `,
    args: []
  });
  await request(driverPort, 'POST', `/session/${sessionId}/moz/context`, { context: 'content' });
  return state.value || {};
}

async function clickCss(driverPort, sessionId, selector) {
  const found = await request(driverPort, 'POST', `/session/${sessionId}/element`, {
    using: 'css selector',
    value: selector
  });
  const elementId = found.value['element-6066-11e4-a52e-4f735466cecf'] || found.value.ELEMENT;
  if (!elementId) throw new Error(`Element fehlt: ${selector}`);
  await request(driverPort, 'POST', `/session/${sessionId}/element/${elementId}/click`, {});
}

async function clickChromeCss(driverPort, sessionId, selector) {
  await request(driverPort, 'POST', `/session/${sessionId}/moz/context`, { context: 'chrome' });
  await clickCss(driverPort, sessionId, selector);
  await request(driverPort, 'POST', `/session/${sessionId}/moz/context`, { context: 'content' });
}

function readUuid(profileDir) {
  const prefsPath = path.join(profileDir, 'prefs.js');
  if (!fs.existsSync(prefsPath)) return null;
  const prefs = fs.readFileSync(prefsPath, 'utf8');
  const match = prefs.match(/extensions\.webextensions\.uuids",\s*"(\{.*?\})"/);
  if (!match) return null;
  const uuids = JSON.parse(match[1].replace(/\\"/g, '"'));
  return uuids[ADDON_ID] || null;
}

function viewerRunning() {
  const probe = spawnSync('pgrep', ['-af', 'remote-viewer|virt-viewer'], { encoding: 'utf8' });
  return probe.status === 0 && Boolean(probe.stdout.trim());
}

function stopViewers() {
  spawnSync('pkill', ['-f', 'remote-viewer|virt-viewer'], { encoding: 'utf8' });
}

function issueCertificates(workDir) {
  const caKey = path.join(workDir, 'ca.key');
  const caCert = path.join(workDir, 'ca.pem');
  const keyPath = path.join(workDir, 'key.pem');
  const csrPath = path.join(workDir, 'req.pem');
  const certPath = path.join(workDir, 'cert.pem');
  const extPath = path.join(workDir, 'san.cnf');
  fs.writeFileSync(extPath, 'subjectAltName=IP:127.0.0.1\nbasicConstraints=CA:FALSE\n');
  run('openssl', [
    'req', '-x509', '-newkey', 'rsa:2048', '-nodes',
    '-keyout', caKey, '-out', caCert, '-days', '1',
    '-subj', '/CN=PROXMUX Firefox Check CA',
    '-addext', 'basicConstraints=CA:TRUE'
  ]);
  run('openssl', [
    'req', '-newkey', 'rsa:2048', '-nodes',
    '-keyout', keyPath, '-out', csrPath, '-subj', '/CN=127.0.0.1'
  ]);
  run('openssl', [
    'x509', '-req', '-in', csrPath, '-CA', caCert, '-CAkey', caKey,
    '-CAcreateserial', '-out', certPath, '-days', '1', '-extfile', extPath
  ]);
  return { caCert, keyPath, certPath };
}

function prepareProfile(profileDir, caCert) {
  fs.mkdirSync(profileDir, { recursive: true });
  run('certutil', ['-N', '--empty-password', '-d', `sql:${profileDir}`]);
  run('certutil', ['-A', '-n', 'proxmux-firefox-check-ca', '-t', 'C,,', '-i', caCert, '-d', `sql:${profileDir}`]);
}

function startHost(keyPath, certPath) {
  const server = https.createServer({
    key: fs.readFileSync(keyPath),
    cert: fs.readFileSync(certPath)
  }, (req, res) => {
    const url = new URL(req.url || '/', HOST);
    const cookie = String(req.headers.cookie || '');
    const signedIn = /(?:^|;\s*)PVEAuthCookie=good(?:;|$)/.test(cookie);

    if (url.pathname === '/' && url.searchParams.get('console') === 'shell') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(`<!DOCTYPE html><html><body>
        <div class="xterm"><div class="xterm-screen"><div class="xterm-rows">root@pve-check-01:~# </div></div>
        <textarea class="xterm-helper-textarea"></textarea></div>
        <script>
          const input = document.querySelector('textarea');
          const rows = document.querySelector('.xterm-rows');
          const show = () => { rows.textContent = 'root@pve-check-01:~# ' + input.value; };
          input.addEventListener('input', show);
          input.addEventListener('paste', () => setTimeout(show, 0));
        </script>
      </body></html>`);
      return;
    }

    if (url.pathname === '/login') {
      res.writeHead(200, {
        'content-type': 'text/plain',
        'set-cookie': 'PVEAuthCookie=good; Path=/; Secure; SameSite=None'
      });
      res.end('signed-in');
      return;
    }

    if (url.pathname === '/') {
      res.writeHead(200, { 'content-type': 'text/plain' });
      res.end('proxmux-host-check');
      return;
    }

    if (url.pathname === '/api2/json/access/ticket') {
      if (!signedIn) {
        res.writeHead(401, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ data: null }));
        return;
      }
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ data: { username: 'root@pam' } }));
      return;
    }

    const send = (data) => {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ data }));
    };

    if (url.pathname === '/api2/json/version') return send({ version: '8.3.2' });
    if (url.pathname === '/api2/json/cluster/resources') {
      return send([
        {
          type: 'node', node: 'pve-check-01', status: 'online', uptime: 1000,
          cpu: 0.1, mem: 1, maxmem: 2, disk: 1, maxdisk: 2
        },
        {
          type: 'qemu', vmid: 201, name: 'check-web-01', node: 'pve-check-01', status: 'running',
          uptime: 100, cpu: 0.2, mem: 1, maxmem: 2, disk: 1, maxdisk: 2
        }
      ]);
    }
    if (url.pathname === '/api2/json/cluster/backup') return send([]);
    if (url.pathname === '/api2/json/cluster/tasks') return send([]);
    if (url.pathname.endsWith('/config')) return send({ vga: 'qxl' });
    if (url.pathname.endsWith('/status/current')) return send({ status: 'running', uptime: 100 });
    if (url.pathname.endsWith('/spiceproxy')) {
      return send({
        type: 'spice',
        host: '127.0.0.1',
        password: 'spice-secret',
        'proxy': HOST,
        'tls-port': 61000
      });
    }
    if (url.pathname.startsWith('/api2/json/')) return send({});

    res.writeHead(404);
    res.end('missing');
  });

  return new Promise((resolve) => {
    server.listen(8006, '127.0.0.1', () => resolve(server));
  });
}

async function main() {
  const version = spawnSync(FIREFOX_BIN, ['--version'], { encoding: 'utf8' });
  console.log(`[check] ${version.stdout.trim()}`);

  const build = spawnSync(process.execPath, [path.join(ROOT, 'scripts/build-packages.js')], {
    cwd: ROOT,
    encoding: 'utf8'
  });
  if (build.status !== 0) {
    throw new Error(build.stderr || build.stdout || 'Paketbau fehlgeschlagen');
  }

  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'proxmux-firefox-'));
  const zipPath = path.join(workDir, 'proxmux-firefox.zip');
  run('zip', ['-qr', zipPath, '.'], { cwd: path.join(ROOT, 'dist/firefox') });

  const certs = issueCertificates(workDir);
  const profileDir = path.join(workDir, 'profile');
  prepareProfile(profileDir, certs.caCert);
  const downloadDir = path.join(workDir, 'downloads');
  fs.mkdirSync(downloadDir);

  const tlsServer = await startHost(certs.keyPath, certs.certPath);

  const driverPort = 4700 + Math.floor(Math.random() * 200);
  const headless = process.env.CHECK_FIREFOX_HEADLESS === '1';
  const driver = spawn('geckodriver', ['--port', String(driverPort), '--binary', FIREFOX_BIN], {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, MOZ_REMOTE_ALLOW_SYSTEM_ACCESS: '1' }
  });
  let driverLog = '';
  driver.stdout.on('data', (chunk) => { driverLog += chunk; });
  driver.stderr.on('data', (chunk) => { driverLog += chunk; });

  let sessionId = null;
  const results = [];
  const record = (name, ok, detail) => {
    results.push({ name, ok, detail });
    console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  };

  try {
    for (let attempt = 0; attempt < 40; attempt += 1) {
      try {
        await request(driverPort, 'GET', '/status');
        break;
      } catch (_error) {
        await sleep(250);
      }
    }

    const firefoxArgs = ['-profile', profileDir];
    if (headless) firefoxArgs.push('-headless');
    const session = await request(driverPort, 'POST', '/session', {
      capabilities: {
        alwaysMatch: {
          browserName: 'firefox',
          'moz:firefoxOptions': {
            binary: FIREFOX_BIN,
            args: firefoxArgs,
            prefs: {
              'xpinstall.signatures.required': false,
              'extensions.autoDisableScopes': 0,
              'browser.download.folderList': 2,
              'browser.download.dir': downloadDir,
              'browser.download.useDownloadDir': true,
              'browser.helperApps.neverAsk.saveToDisk': 'application/x-virt-viewer'
            }
          }
        }
      }
    });
    sessionId = session.value.sessionId;
    record('session', Boolean(sessionId), profileDir);

    await request(driverPort, 'POST', `/session/${sessionId}/timeouts`, {
      script: 30000,
      implicit: 0,
      pageLoad: 30000
    });

    const installed = await request(driverPort, 'POST', `/session/${sessionId}/moz/addon/install`, {
      path: zipPath,
      temporary: true
    });
    record('addon-install', installed.value === ADDON_ID, String(installed.value));

    let uuid = null;
    for (let attempt = 0; attempt < 20 && !uuid; attempt += 1) {
      uuid = readUuid(profileDir);
      if (!uuid) await sleep(250);
    }
    record('addon-uuid', Boolean(uuid), uuid || 'UUID nicht in prefs.js');
    if (!uuid) throw new Error('Add-on-UUID fehlt');

    const popupUrl = `moz-extension://${uuid}/popup/popup.html`;
    await openExtensionPage(driverPort, sessionId, popupUrl);
    await sleep(1500);
    const popupState = await request(driverPort, 'POST', `/session/${sessionId}/execute/sync`, {
      script: `
        const onboarding = document.getElementById('no-auth');
        const title = document.querySelector('.branded-title');
        return {
          href: location.href,
          title: title ? title.textContent.trim() : '',
          onboardingVisible: Boolean(onboarding && !onboarding.classList.contains('hidden')),
          firefox: typeof browser?.runtime?.getBrowserInfo === 'function'
        };
      `,
      args: []
    });
    const popup = popupState.value || {};
    record('surface-page', popup.href === popupUrl && popup.title.includes('PROXMUX'), JSON.stringify(popup));
    record('onboarding', popup.onboardingVisible === true, JSON.stringify(popup));

    const settingsState = await request(driverPort, 'POST', `/session/${sessionId}/execute/sync`, {
      script: `
        document.getElementById('display-settings-btn')?.click();
        const select = document.getElementById('inline-default-action-click-mode');
        return select ? select.textContent : '';
      `,
      args: []
    });
    const settingsText = String(settingsState.value || '');
    record(
      'firefox-sidebar-name',
      settingsText.includes('Firefox-Sidebar') && !settingsText.includes('Side Panel'),
      settingsText.replace(/\s+/g, ' ').trim()
    );

    const hostCheck = await request(driverPort, 'POST', `/session/${sessionId}/execute/async`, {
      script: `
        const done = arguments[arguments.length - 1];
        (async () => {
          const pattern = 'https://127.0.0.1/*';
          const portUrl = 'https://127.0.0.1:8006/';
          const contained = await browser.permissions.contains({ origins: [pattern] });
          let fetchResult = 'not-run';
          let body = '';
          try {
            const response = await fetch(portUrl, { method: 'GET' });
            body = await response.text();
            fetchResult = 'status-' + response.status;
          } catch (error) {
            fetchResult = String(error && error.message ? error.message : error);
          }
          done({ contained, fetchResult, body, pattern, portUrl });
        })().catch((error) => done({ error: String(error) }));
      `,
      args: []
    });
    const host = hostCheck.value || {};
    record(
      'host-8006',
      host.contained === true && host.fetchResult === 'status-200' && host.body === 'proxmux-host-check',
      JSON.stringify(host)
    );

    const sessionProof = await request(driverPort, 'POST', `/session/${sessionId}/execute/async`, {
      script: `
        const done = arguments[arguments.length - 1];
        (async () => {
          const mod = await import(browser.runtime.getURL('lib/proxmox-api.js'));
          const api = new mod.ProxmoxAPI('https://127.0.0.1:8006', 'check@pve!t=secret');
          const before = await api.checkSession();
          await browser.cookies.set({
            url: 'https://127.0.0.1:8006/',
            name: 'PVEAuthCookie',
            value: 'stale',
            secure: true,
            sameSite: 'no_restriction'
          });
          const cookie = await browser.cookies.get({ url: 'https://127.0.0.1:8006/', name: 'PVEAuthCookie' });
          const stale = await api.checkSession();
          done({ before, stale, cookie: cookie ? cookie.value : null });
        })().catch((error) => done({ error: String(error) }));
      `,
      args: []
    });
    const proof = sessionProof.value || {};
    record(
      'session-stale-cookie',
      proof.before === false && proof.stale === false && proof.cookie === 'stale',
      JSON.stringify(proof)
    );

    await openExtensionPage(driverPort, sessionId, `${HOST}/login`);
    await sleep(500);
    await openExtensionPage(driverPort, sessionId, 'about:blank');
    await openExtensionPage(driverPort, sessionId, popupUrl);
    await sleep(800);
    const signedIn = await request(driverPort, 'POST', `/session/${sessionId}/execute/async`, {
      script: `
        const done = arguments[arguments.length - 1];
        (async () => {
          const mod = await import(browser.runtime.getURL('lib/proxmox-api.js'));
          const api = new mod.ProxmoxAPI('https://127.0.0.1:8006', 'check@pve!t=secret');
          const cookie = await browser.cookies.get({ url: 'https://127.0.0.1:8006/', name: 'PVEAuthCookie' });
          done({ session: await api.checkSession(), cookie: cookie ? cookie.value : null });
        })().catch((error) => done({ error: String(error) }));
      `,
      args: []
    });
    const signed = signedIn.value || {};
    record('session-proof', signed.session === true && signed.cookie === 'good', JSON.stringify(signed));

    const geometry = await request(driverPort, 'POST', `/session/${sessionId}/execute/async`, {
      script: `
        const done = arguments[arguments.length - 1];
        (async () => {
          const launcher = await import(browser.runtime.getURL('lib/window-launcher.js'));
          const opened = await launcher.openOrFocusFloatingWindow();
          await browser.windows.update(opened.windowId, { left: 180, top: 120, width: 980, height: 720, state: 'normal' });
          await new Promise((resolve) => setTimeout(resolve, 1600));
          const stored = await browser.storage.local.get(['floatingWindowGeometry', 'floatingWindowId']);
          const live = await browser.windows.get(opened.windowId);
          done({ opened, stored, live: { left: live.left, top: live.top, width: live.width, height: live.height } });
        })().catch((error) => done({ error: String(error && error.message ? error.message : error) }));
      `,
      args: []
    });
    const geo = geometry.value || {};
    const remembered = geo.stored?.floatingWindowGeometry || {};
    await request(driverPort, 'POST', `/session/${sessionId}/moz/context`, { context: 'chrome' });
    await request(driverPort, 'POST', `/session/${sessionId}/execute/sync`, {
      script: `
        const windows = Services.wm.getEnumerator('navigator:browser');
        while (windows.hasMoreElements()) {
          const win = windows.getNext();
          const href = win.gBrowser?.selectedBrowser?.currentURI?.spec || '';
          if (href.includes('view=floating')) {
            win.moveTo(180, 120);
            win.resizeTo(980, 720);
            return href;
          }
        }
        return '';
      `,
      args: []
    });
    await request(driverPort, 'POST', `/session/${sessionId}/moz/context`, { context: 'content' });
    await sleep(1600);
    const moved = await request(driverPort, 'POST', `/session/${sessionId}/execute/async`, {
      script: `
        const done = arguments[arguments.length - 1];
        (async () => {
          const stored = await browser.storage.local.get(['floatingWindowGeometry', 'floatingWindowId']);
          const live = await browser.windows.get(stored.floatingWindowId);
          done({ stored, live: { left: live.left, top: live.top, width: live.width, height: live.height } });
        })().catch((error) => done({ error: String(error) }));
      `,
      args: []
    });
    const movedGeo = moved.value || {};
    const movedRemembered = movedGeo.stored?.floatingWindowGeometry || {};
    const movedAway = movedGeo.live?.left !== geo.live?.left || movedGeo.live?.top !== geo.live?.top
      || movedGeo.live?.width !== geo.live?.width || movedGeo.live?.height !== geo.live?.height;
    record(
      'floating-geometry',
      movedAway
        && movedRemembered.left === movedGeo.live?.left
        && movedRemembered.top === movedGeo.live?.top
        && movedRemembered.width === movedGeo.live?.width
        && movedRemembered.height === movedGeo.live?.height,
      JSON.stringify({ before: geo, after: movedGeo, movedAway })
    );

    await request(driverPort, 'POST', `/session/${sessionId}/execute/async`, {
      script: `
        const done = arguments[arguments.length - 1];
        (async () => {
          await browser.storage.local.set({
            theme: 'dark',
            settingsViewOpen: false,
            scriptsPanelCollapsed: false,
            activeClusterTabId: 'lab',
            activeClusterId: 'lab',
            selectedScriptSlug: 'docker',
            clusters: {
              lab: {
                id: 'lab',
                name: 'Lab',
                proxmoxUrl: 'https://127.0.0.1:8006',
                apiUser: 'check@pve',
                apiTokenId: 't',
                apiSecret: 'secret',
                apiToken: 'check@pve!t=secret',
                failoverUrls: [],
                isEnabled: true
              }
            },
            communityScriptsCatalogCacheV1: {
              source: 'fixture',
              updatedAt: Date.now(),
              schemaVersion: 2,
              scripts: [{
                slug: 'docker',
                guideSlug: 'docker',
                name: 'Docker',
                description: 'Docker script.',
                type: 'ct',
                installUrl: 'https://raw.githubusercontent.com/community-scripts/ProxmoxVE/main/ct/docker.sh',
                scriptPath: 'ct/docker.sh'
              }]
            }
          });
          done(true);
        })().catch((error) => done(String(error)));
      `,
      args: []
    });

    await request(driverPort, 'POST', `/session/${sessionId}/execute/async`, {
      script: `
        const done = arguments[arguments.length - 1];
        browser.tabs.getCurrent().then((tab) => browser.tabs.update(tab.id, { url: arguments[0] })).then(() => done(true)).catch((error) => done(String(error)));
      `,
      args: [`${popupUrl}?reload=cluster`]
    });
    await sleep(1500);
    let listState = { value: {} };
    for (let attempt = 0; attempt < 20; attempt += 1) {
      listState = await request(driverPort, 'POST', `/session/${sessionId}/execute/async`, {
        script: `
          const done = arguments[arguments.length - 1];
          (async () => {
            const stored = await browser.storage.local.get(['clusters', 'selectedScriptSlug', 'activeClusterId']);
            const clusterApi = await import(browser.runtime.getURL('lib/cluster-store.js'));
            const state = await clusterApi.getClustersState();
            done({
              href: location.href,
              rows: document.querySelectorAll('.resource-item').length,
              installDisabled: document.getElementById('scripts-install-btn')?.disabled ?? null,
              names: [...document.querySelectorAll('.resource-item .name')].map((node) => node.textContent),
              onboarding: Boolean(document.getElementById('no-auth') && !document.getElementById('no-auth').classList.contains('hidden')),
              error: document.getElementById('loading-overlay')?.innerText?.slice(0, 240) || '',
              clusters: stored.clusters || {},
              state,
              slug: stored.selectedScriptSlug || '',
              body: document.body ? document.body.innerText.slice(0, 220) : ''
            });
          })().catch((error) => done({ error: String(error) }));
        `,
        args: []
      });
      if ((listState.value?.rows || 0) >= 2) break;
      await sleep(400);
    }
    record('cluster-list', (listState.value?.rows || 0) >= 2, JSON.stringify(listState.value));

    await request(driverPort, 'POST', `/session/${sessionId}/execute/sync`, {
      script: `
        const panel = document.getElementById('inline-settings-view');
        if (panel && !panel.classList.contains('hidden')) {
          document.getElementById('display-settings-btn')?.click();
        }
        const button = document.getElementById('scripts-install-btn');
        button?.scrollIntoView({ block: 'center' });
        return {
          settingsHidden: Boolean(panel?.classList.contains('hidden')),
          enabled: Boolean(button && !button.disabled)
        };
      `,
      args: []
    });
    await sleep(300);
    await clickCss(driverPort, sessionId, '#scripts-install-btn');
    await sleep(7000);
    const pasteState = await request(driverPort, 'POST', `/session/${sessionId}/execute/async`, {
      script: `
        const done = arguments[arguments.length - 1];
        (async () => {
          const tabs = await browser.tabs.query({});
          const shell = tabs.find((tab) => String(tab.url || '').includes('console=shell'));
          done({
            feedback: document.getElementById('scripts-feedback')?.textContent || '',
            shellUrl: shell ? shell.url : null,
            tabId: shell ? shell.id : null
          });
        })().catch((error) => done({ error: String(error) }));
      `,
      args: []
    });
    const paste = pasteState.value || {};
    let pastedText = '';
    if (paste.tabId) {
      const screen = await request(driverPort, 'POST', `/session/${sessionId}/execute/async`, {
        script: `
          const done = arguments[arguments.length - 1];
          (async () => {
            const result = await browser.scripting.executeScript({
              target: { tabId: arguments[0] },
              func: () => ({
                input: document.querySelector('textarea.xterm-helper-textarea')?.value || '',
                rows: document.querySelector('.xterm-rows')?.textContent || ''
              })
            });
            done(result?.[0]?.result || {});
          })().catch((error) => done({ error: String(error) }));
        `,
        args: [paste.tabId]
      });
      pastedText = `${screen.value?.input || ''} ${screen.value?.rows || ''}`;
    }
    const pasteVisible = pastedText.includes('community-scripts/ProxmoxVE/main/ct/docker.sh');
    const pasteFallback = /paste manually|manually|Paste/i.test(paste.feedback || '');
    record(
      'assisted-install-paste',
      Boolean(paste.shellUrl) && pasteVisible,
      JSON.stringify({ paste, pastedText, expected: INSTALL_COMMAND, pasteVisible, pasteFallback })
    );
    if (paste.shellUrl) {
      const injectProbe = await request(driverPort, 'POST', `/session/${sessionId}/execute/async`, {
        script: `
          const done = arguments[arguments.length - 1];
          (async () => {
            const tabs = await browser.tabs.query({});
            const shell = tabs.find((tab) => String(tab.url || '').includes('console=shell'));
            if (!shell) return done({ error: 'shell missing' });
            try {
              const result = await browser.scripting.executeScript({
                target: { tabId: shell.id },
                func: () => ({
                  href: location.href,
                  hasInput: Boolean(document.querySelector('textarea.xterm-helper-textarea')),
                  rows: document.querySelector('.xterm-rows')?.textContent || ''
                })
              });
              done({ ok: true, result: result?.[0]?.result || null });
            } catch (error) {
              done({ ok: false, error: String(error && error.message ? error.message : error) });
            }
          })().catch((error) => done({ error: String(error) }));
        `,
        args: []
      });
      paste.injectProbe = injectProbe.value;
    }
    record(
      'assisted-install-paste-probe',
      Boolean(paste.injectProbe?.ok),
      JSON.stringify(paste.injectProbe || {})
    );

    await openExtensionPage(driverPort, sessionId, `${popupUrl}?reload=spice`);
    await sleep(1800);
    await request(driverPort, 'POST', `/session/${sessionId}/execute/sync`, {
      script: `
        // Der offene Script Store blendet die Zeilen aus. SPICE braucht die sichtbare Gastzeile.
        const body = document.getElementById('scripts-body');
        if (body && !body.classList.contains('hidden')) {
          document.getElementById('scripts-toggle-btn')?.click();
        }
        const guest = [...document.querySelectorAll('.resource-item')].find((item) => (item.querySelector('.name')?.textContent || '').includes('check-web-01'));
        guest?.querySelector('.item-main')?.click();
        return Boolean(guest);
      `,
      args: []
    });
    await sleep(1200);
    stopViewers();
    await clickCss(driverPort, sessionId, '.resource-item .spice:not(.hidden)');
    let openReady = false;
    for (let attempt = 0; attempt < 20 && !openReady; attempt += 1) {
      const openState = await request(driverPort, 'POST', `/session/${sessionId}/execute/sync`, {
        script: `return Boolean(document.getElementById('spice-open-btn'));`,
        args: []
      });
      openReady = openState.value === true;
      if (!openReady) await sleep(250);
    }
    record('spice-open-button', openReady, openReady ? 'Öffnen sichtbar' : 'Öffnen fehlt');
    if (openReady) {
      await clickCss(driverPort, sessionId, '#spice-open-btn');
      let started = false;
      for (let attempt = 0; attempt < 20 && !started; attempt += 1) {
        started = viewerRunning();
        if (!started) await sleep(250);
      }
      const saved = fs.readdirSync(downloadDir).some((name) => name.endsWith('.vv'));
      record('spice-open-viewer', started && saved, JSON.stringify({ started, saved, files: fs.readdirSync(downloadDir) }));
      stopViewers();
    }

    await request(driverPort, 'POST', `/session/${sessionId}/execute/async`, {
      script: `
        const done = arguments[arguments.length - 1];
        (async () => {
          const stored = await browser.storage.local.get(['floatingWindowId']);
          if (Number.isInteger(stored.floatingWindowId)) {
            try { await browser.windows.remove(stored.floatingWindowId); } catch (_error) {}
          }
          done(true);
        })().catch((error) => done(String(error)));
      `,
      args: []
    });
    await focusWindowWithUrl(driverPort, sessionId, '');
    await request(driverPort, 'POST', `/session/${sessionId}/moz/context`, { context: 'chrome' });
    await request(driverPort, 'POST', `/session/${sessionId}/execute/sync`, {
      script: `
        const win = Services.wm.getMostRecentWindow('navigator:browser');
        win.focus();
        return win.gBrowser.selectedBrowser.currentURI.spec;
      `,
      args: []
    });
    await request(driverPort, 'POST', `/session/${sessionId}/moz/context`, { context: 'content' });
    await openExtensionPage(driverPort, sessionId, `${popupUrl}?reload=sidebar`);
    await sleep(1500);
    const sidebarButton = await request(driverPort, 'POST', `/session/${sessionId}/execute/sync`, {
      script: `
        return {
          href: location.href,
          hasButton: Boolean(document.getElementById('sidepanel-btn')),
          text: document.body ? document.body.innerText.slice(0, 120) : ''
        };
      `,
      args: []
    });
    record(
      'sidebar-button',
      sidebarButton.value?.hasButton === true && String(sidebarButton.value?.href || '').includes('reload=sidebar'),
      JSON.stringify(sidebarButton.value)
    );
    await clickCss(driverPort, sessionId, '#sidepanel-btn');
    const sidebarClick = await request(driverPort, 'POST', `/session/${sessionId}/execute/sync`, {
      script: `return document.getElementById('sidepanel-btn')?.dataset?.openError || '';`,
      args: []
    });
    record('sidebar-click', !sidebarClick.value, sidebarClick.value || 'kein Fehler am Sidebar-Knopf');
    let sidebar = {};
    for (let attempt = 0; attempt < 16; attempt += 1) {
      sidebar = await readFirefoxSidebar(driverPort, sessionId);
      if (sidebar.open && String(sidebar.extensionURI || '').includes('/popup/popup.html')) break;
      await sleep(250);
    }
    let sidebarContexts = { value: { supported: false, contexts: [] } };
    let sidebarContext = null;
    for (let attempt = 0; attempt < 16 && !sidebarContext; attempt += 1) {
      sidebarContexts = await request(driverPort, 'POST', `/session/${sessionId}/execute/async`, {
        script: `
          const done = arguments[arguments.length - 1];
          (async () => {
            if (typeof browser.runtime.getContexts !== 'function') {
              done({ supported: false, contexts: [] });
              return;
            }
            const contexts = await browser.runtime.getContexts({});
            done({
              supported: true,
              contexts: contexts.map((item) => ({
                type: item.contextType,
                url: item.documentUrl || ''
              }))
            });
          })().catch((error) => done({ error: String(error), contexts: [] }));
        `,
        args: []
      });
      sidebarContext = (sidebarContexts.value?.contexts || []).find((item) => item.type === 'SIDE_PANEL' && String(item.url || '').includes('/popup/popup.html')) || null;
      if (!sidebarContext) await sleep(250);
    }
    record(
      'firefox-sidebar',
      sidebar.open === true
        && String(sidebar.extensionURI || '').startsWith('moz-extension://')
        && String(sidebar.extensionURI || '').includes('/popup/popup.html')
        && sidebarContext?.type === 'SIDE_PANEL'
        && (String(sidebar.text || '').includes('PROXMUX') || sidebar.documentReady !== true),
      JSON.stringify({ sidebar, contexts: sidebarContexts.value, sidebarContext: sidebarContext || null })
    );

    await request(driverPort, 'POST', `/session/${sessionId}/moz/context`, { context: 'chrome' });
    const hidden = await request(driverPort, 'POST', `/session/${sessionId}/execute/sync`, {
      script: `
        const win = Services.wm.getMostRecentWindow('navigator:browser');
        const controller = win.SidebarController || win.SidebarUI;
        if (controller && controller.isOpen) controller.hide();
        return Boolean(controller && controller.isOpen);
      `,
      args: []
    });
    const toolbarButton = await request(driverPort, 'POST', `/session/${sessionId}/execute/sync`, {
      script: `
        const win = Services.wm.getMostRecentWindow('navigator:browser');
        const nodes = [...win.document.querySelectorAll('[data-extensionid], [widget-id], toolbarbutton, .unified-extensions-item')];
        const match = nodes.find((node) => {
          const id = [
            node.id,
            node.getAttribute('data-extensionid'),
            node.getAttribute('widget-id'),
            node.getAttribute('tooltiptext'),
            node.getAttribute('label')
          ].join(' ');
          return /proxmux/i.test(id);
        });
        if (!match) {
          return { missing: true, sample: nodes.slice(0, 8).map((node) => node.id || node.getAttribute('widget-id') || node.tagName) };
        }
        const rect = match.getBoundingClientRect();
        return {
          id: match.id || '',
          widget: match.getAttribute('widget-id') || '',
          extension: match.getAttribute('data-extensionid') || '',
          label: match.getAttribute('label') || match.getAttribute('tooltiptext') || '',
          hidden: match.hidden === true || match.getAttribute('hidden') === 'true',
          width: rect.width,
          height: rect.height
        };
      `,
      args: []
    });
    record(
      'toolbar-button',
      Boolean(toolbarButton.value && !toolbarButton.value.missing),
      JSON.stringify(toolbarButton.value)
    );
    if (toolbarButton.value && toolbarButton.value.width > 0 && toolbarButton.value.height > 0) {
      await clickChromeCss(driverPort, sessionId, `#${toolbarButton.value.id}`);
    } else {
      await clickChromeCss(driverPort, sessionId, '#unified-extensions-button');
      const actionSelector = `#${toolbarButton.value.id} .unified-extensions-item-action-button`;
      let menuButton = null;
      for (let attempt = 0; attempt < 16 && !(menuButton && menuButton.width > 0); attempt += 1) {
        await request(driverPort, 'POST', `/session/${sessionId}/moz/context`, { context: 'chrome' });
        const measured = await request(driverPort, 'POST', `/session/${sessionId}/execute/sync`, {
          script: `
            const win = Services.wm.getMostRecentWindow('navigator:browser');
            const widget = win.document.getElementById(arguments[0]);
            const button = widget && widget.querySelector('.unified-extensions-item-action-button');
            const panel = win.document.getElementById('unified-extensions-panel');
            const rect = button ? button.getBoundingClientRect() : { width: 0, height: 0 };
            return {
              width: rect.width,
              height: rect.height,
              panelState: panel ? panel.state || '' : 'missing',
              hasAction: Boolean(button)
            };
          `,
          args: [toolbarButton.value.id]
        });
        menuButton = measured.value;
        if (!(menuButton && menuButton.width > 0)) await sleep(250);
      }
      const menuReady = Boolean(menuButton && menuButton.width > 0 && menuButton.height > 0);
      record('toolbar-menu', menuReady, JSON.stringify(menuButton));
      if (menuReady) await clickChromeCss(driverPort, sessionId, actionSelector);
    }
    let toolbarSidebar = {};
    for (let attempt = 0; attempt < 16; attempt += 1) {
      toolbarSidebar = await readFirefoxSidebar(driverPort, sessionId);
      if (toolbarSidebar.open && String(toolbarSidebar.extensionURI || '').includes('/popup/popup.html')) break;
      await sleep(250);
    }
    let toolbarContexts = { value: [] };
    let toolbarSidePanel = null;
    for (let attempt = 0; attempt < 16 && !toolbarSidePanel; attempt += 1) {
      toolbarContexts = await request(driverPort, 'POST', `/session/${sessionId}/execute/async`, {
        script: `
          const done = arguments[arguments.length - 1];
          browser.runtime.getContexts({}).then((contexts) => {
            done(contexts.map((item) => ({ type: item.contextType, url: item.documentUrl || '' })));
          }).catch((error) => done({ error: String(error) }));
        `,
        args: []
      });
      toolbarSidePanel = (Array.isArray(toolbarContexts.value) ? toolbarContexts.value : [])
        .find((item) => item.type === 'SIDE_PANEL' && String(item.url || '').includes('/popup/popup.html')) || null;
      if (!toolbarSidePanel) await sleep(250);
    }
    record(
      'toolbar-sidebar',
      toolbarSidebar.open === true
        && String(toolbarSidebar.extensionURI || '').includes('/popup/popup.html')
        && Boolean(toolbarSidePanel),
      JSON.stringify({ toolbarSidebar, toolbarSidePanel: toolbarSidePanel || null, contexts: toolbarContexts.value })
    );

    // Der Wechsel zur Firefox-Sidebar darf ein schon offenes Floating Window nicht schliessen.
    await request(driverPort, 'POST', `/session/${sessionId}/moz/context`, { context: 'chrome' });
    await request(driverPort, 'POST', `/session/${sessionId}/execute/sync`, {
      script: `
        const win = Services.wm.getMostRecentWindow('navigator:browser');
        const controller = win.SidebarController || win.SidebarUI;
        if (controller && controller.isOpen) controller.hide();
        return true;
      `,
      args: []
    });
    await request(driverPort, 'POST', `/session/${sessionId}/moz/context`, { context: 'content' });
    await openExtensionPage(driverPort, sessionId, `${popupUrl}?reload=floating-stay`);
    await sleep(800);
    const openedFloating = await request(driverPort, 'POST', `/session/${sessionId}/execute/async`, {
      script: `
        const done = arguments[arguments.length - 1];
        (async () => {
          const launcher = await import(browser.runtime.getURL('lib/window-launcher.js'));
          done(await launcher.openOrFocusFloatingWindow());
        })().catch((error) => done({ error: String(error && error.message ? error.message : error) }));
      `,
      args: []
    });
    await sleep(800);
    await focusWindowWithUrl(driverPort, sessionId, 'reload=floating-stay');
    await clickCss(driverPort, sessionId, '#sidepanel-btn');
    await sleep(600);
    const stay = await request(driverPort, 'POST', `/session/${sessionId}/execute/async`, {
      script: `
        const done = arguments[arguments.length - 1];
        (async () => {
          const tabs = await browser.tabs.query({});
          const floating = tabs.find((tab) => String(tab.url || '').includes('view=floating'));
          done({ floatingUrl: floating ? floating.url : '' });
        })().catch((error) => done({ error: String(error) }));
      `,
      args: []
    });
    const staySidebar = await readFirefoxSidebar(driverPort, sessionId);
    record(
      'floating-stays-open',
      Boolean(openedFloating.value && openedFloating.value.windowId)
        && String(stay.value?.floatingUrl || '').includes('view=floating')
        && staySidebar.open === true,
      JSON.stringify({ opened: openedFloating.value, stay: stay.value, sidebarOpen: staySidebar.open === true })
    );

    const optionsUrl = `moz-extension://${uuid}/options/options.html`;
    await openExtensionPage(driverPort, sessionId, `${popupUrl}?reload=options`);
    await sleep(800);
    await request(driverPort, 'POST', `/session/${sessionId}/execute/async`, {
      script: `
        const done = arguments[arguments.length - 1];
        browser.tabs.create({ url: arguments[0], active: true }).then(() => done(true)).catch((error) => done(String(error)));
      `,
      args: [optionsUrl]
    });
    await sleep(1200);
    const handles = await request(driverPort, 'GET', `/session/${sessionId}/window/handles`);
    for (const handle of handles.value || []) {
      await request(driverPort, 'POST', `/session/${sessionId}/window`, { handle });
      const current = await request(driverPort, 'GET', `/session/${sessionId}/url`);
      if (String(current.value || '').includes('/options/options.html')) break;
    }
    const optionsState = await request(driverPort, 'POST', `/session/${sessionId}/execute/sync`, {
      script: `
        return {
          href: location.href,
          title: document.title,
          body: document.body ? document.body.innerText.slice(0, 180) : ''
        };
      `,
      args: []
    });
    const options = optionsState.value || {};
    record('options-page', options.href === optionsUrl, JSON.stringify(options));
  } catch (error) {
    record('runtime', false, `${error.message}\n${driverLog.slice(-800)}`);
  } finally {
    stopViewers();
    if (sessionId) {
      try { await request(driverPort, 'DELETE', `/session/${sessionId}`); } catch (_error) {}
    }
    driver.kill('SIGTERM');
    tlsServer.close();
    fs.rmSync(workDir, { recursive: true, force: true });
  }

  if (results.some((item) => !item.ok)) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
