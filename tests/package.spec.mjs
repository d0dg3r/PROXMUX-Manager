import { test, expect } from '@playwright/test';
import { spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

function readManifest(packageName) {
  const manifestPath = path.join(root, 'dist', packageName, 'manifest.json');
  expect(fs.existsSync(manifestPath), `${packageName} package manifest is missing`).toBeTruthy();
  return JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
}

function patternHasPort(pattern) {
  return /:\d+/.test(String(pattern || ''));
}

test('chrome and firefox install packages come from one source and stay browser-specific', () => {
  const build = spawnSync(process.execPath, ['scripts/build-packages.js'], {
    cwd: root,
    encoding: 'utf8'
  });
  expect(build.status, `${build.stdout}\n${build.stderr}`).toBe(0);

  const chrome = readManifest('chrome');
  const firefox = readManifest('firefox');

  expect(chrome.version).toBe(firefox.version);
  expect(chrome.name).toBe(firefox.name);
  expect(chrome.options_page).toBe('options/options.html');
  expect(firefox.options_page).toBe('options/options.html');
  expect(chrome.options_ui).toBeUndefined();
  expect(firefox.options_ui).toBeUndefined();

  expect(chrome.permissions).toEqual(expect.arrayContaining([
    'storage',
    'tabs',
    'scripting',
    'downloads',
    'downloads.open',
    'sidePanel',
    'cookies'
  ]));
  expect(chrome.side_panel).toEqual({ default_path: 'popup/popup.html' });
  expect(chrome.background).toEqual({ service_worker: 'background.js', type: 'module' });
  expect(chrome.host_permissions).toEqual(['https://*/*']);
  expect(chrome.browser_specific_settings).toBeUndefined();
  expect(chrome.sidebar_action).toBeUndefined();
  expect(chrome.action?.default_popup).toBeUndefined();

  expect(firefox.permissions).toEqual(expect.arrayContaining([
    'storage',
    'tabs',
    'scripting',
    'downloads',
    'downloads.open',
    'cookies'
  ]));
  expect(firefox.permissions).not.toContain('sidePanel');
  expect(firefox.side_panel).toBeUndefined();
  expect(firefox.background?.service_worker).toBeUndefined();
  expect(firefox.background?.scripts).toEqual(['background.js']);
  expect(firefox.background?.type).toBe('module');
  expect(firefox.sidebar_action?.default_panel).toBe('popup/popup.html');
  expect(firefox.sidebar_action?.open_at_install).toBe(false);
  expect(firefox.icons).toEqual({
    16: 'store/proxmux_icon_16.png',
    48: 'store/proxmux_icon_48.png',
    128: 'store/proxmux_icon_128.png'
  });
  expect(firefox.action?.default_popup).toBeUndefined();
  expect(firefox.browser_specific_settings?.gecko?.id).toBe('proxmux-manager@proxmux.devops-geek');
  expect(firefox.browser_specific_settings?.gecko?.strict_min_version).toBe('140.0');
  expect(firefox.browser_specific_settings?.gecko_android).toBeUndefined();
  expect(firefox.browser_specific_settings?.gecko?.data_collection_permissions?.required).toEqual([
    'authenticationInfo',
    'websiteContent'
  ]);
  expect(firefox.host_permissions).toEqual(['https://*/*']);
  expect(firefox.host_permissions.some(patternHasPort)).toBeFalsy();
  expect(firefox.optional_host_permissions).toBeUndefined();

  for (const packageName of ['chrome', 'firefox']) {
    const packageRoot = path.join(root, 'dist', packageName);
    expect(fs.existsSync(path.join(packageRoot, 'popup/popup.html'))).toBeTruthy();
    expect(fs.existsSync(path.join(packageRoot, 'background.js'))).toBeTruthy();
    expect(fs.existsSync(path.join(packageRoot, 'options/options.html'))).toBeTruthy();
  }
});
