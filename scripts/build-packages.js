#!/usr/bin/env node
/**
 * Baut die Chrome- und Firefox-Pakete aus einer Quelle.
 *
 * Aufruf: node scripts/build-packages.js
 * Ausgabe: dist/chrome und dist/firefox
 *
 * Das Repo-Manifest bleibt das Chrome-Paket. Firefox erhält dasselbe Produkt
 * mit Sidebar, Event-Page und Gecko-Angaben. Chrome-Schlüssel gehören nicht
 * ins Firefox-Paket.
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');

// Stabile Gecko-Id, E-Mail-ähnlich und keine echte Mailadresse.
const FIREFOX_ADDON_ID = 'proxmux-manager@proxmux.devops-geek';

const RUNTIME_PATHS = [
  'background.js',
  'popup',
  'options',
  'lib',
  '_locales',
  'store/proxmux_logo.png',
  'store/proxmux_icon_16.png',
  'store/proxmux_icon_48.png',
  'store/proxmux_icon_128.png',
  'LICENSE',
  'PRIVACY.md'
];

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function writeJson(filePath, value) {
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`);
}

function copyPath(relativePath, targetRoot) {
  const source = path.join(ROOT, relativePath);
  const target = path.join(targetRoot, relativePath);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.cpSync(source, target, { recursive: true });
}

function chromeManifest(sourceManifest) {
  const manifest = structuredClone(sourceManifest);
  delete manifest.browser_specific_settings;
  delete manifest.sidebar_action;
  return manifest;
}

function firefoxManifest(sourceManifest) {
  const manifest = structuredClone(sourceManifest);
  manifest.permissions = (manifest.permissions || []).filter((permission) => (
    permission !== 'sidePanel' && permission !== 'system.display'
  ));
  delete manifest.side_panel;
  const squareIcon = {
    16: 'store/proxmux_icon_16.png',
    48: 'store/proxmux_icon_48.png',
    128: 'store/proxmux_icon_128.png'
  };
  manifest.icons = squareIcon;
  manifest.action = {
    ...(manifest.action || {}),
    default_icon: squareIcon
  };
  manifest.sidebar_action = {
    default_panel: 'popup/popup.html',
    default_title: '__MSG_extName__',
    default_icon: squareIcon,
    open_at_install: false
  };
  manifest.background = {
    scripts: ['background.js'],
    type: 'module'
  };
  manifest.browser_specific_settings = {
    gecko: {
      id: FIREFOX_ADDON_ID,
      strict_min_version: '140.0',
      data_collection_permissions: {
        required: ['authenticationInfo', 'websiteContent']
      }
    }
  };
  return manifest;
}

function buildPackage(name, manifest) {
  const targetRoot = path.join(DIST, name);
  fs.rmSync(targetRoot, { recursive: true, force: true });
  fs.mkdirSync(targetRoot, { recursive: true });
  for (const relativePath of RUNTIME_PATHS) {
    copyPath(relativePath, targetRoot);
  }
  writeJson(path.join(targetRoot, 'manifest.json'), manifest);
}

function main() {
  const sourceManifest = readJson(path.join(ROOT, 'manifest.json'));
  fs.mkdirSync(DIST, { recursive: true });
  buildPackage('chrome', chromeManifest(sourceManifest));
  buildPackage('firefox', firefoxManifest(sourceManifest));
  console.log('Pakete geschrieben: dist/chrome und dist/firefox');
}

main();
