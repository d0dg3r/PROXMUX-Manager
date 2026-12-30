import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';
import { Buffer } from 'buffer';

const modulePath = path.resolve(
  path.dirname(new URL(import.meta.url).pathname),
  '../lib/theme-preset.js'
);
const moduleSource = fs.readFileSync(modulePath, 'utf8');
const moduleUrl = `data:text/javascript;base64,${Buffer.from(moduleSource, 'utf8').toString('base64')}`;
const mod = await import(moduleUrl);

const {
  THEME_PRESET_DEFAULT,
  THEME_PRESETS,
  normalizeThemePreset,
  applyThemePresetToDocument
} = mod;

test('normalizes known and unknown theme presets safely', async () => {
  expect(THEME_PRESET_DEFAULT).toBe('precision');
  expect(THEME_PRESETS).toEqual(['precision', 'brass', 'classic']);
  expect(normalizeThemePreset('BRASS')).toBe('brass');
  expect(normalizeThemePreset(' classic ')).toBe('classic');
  expect(normalizeThemePreset('unknown')).toBe('precision');
  expect(normalizeThemePreset('', 'brass')).toBe('brass');
});

test('applies normalized theme preset onto document root and body', async () => {
  const fakeDoc = {
    documentElement: { dataset: {} },
    body: { dataset: {} }
  };
  const applied = applyThemePresetToDocument(fakeDoc, 'Classic');
  expect(applied).toBe('classic');
  expect(fakeDoc.documentElement.dataset.themePreset).toBe('classic');
  expect(fakeDoc.body.dataset.themePreset).toBe('classic');
});
