'use strict';

// Fixture tests only — no network. The live run is `npm run preflight`.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { checkApp, pngSize } = require('../tools/play-preflight.js');

function pngBuffer(width, height) {
  const buf = Buffer.alloc(32);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buf, 0);
  buf.writeUInt32BE(width, 16);
  buf.writeUInt32BE(height, 20);
  return buf;
}

const GOOD_MANIFEST = {
  packageId: 'com.example.app',
  host: 'example.github.io',
  startUrl: '/App/',
  display: 'standalone',
  themeColor: '#111111',
  iconUrl: 'https://example.github.io/App/icon-512.png',
  maskableIconUrl: 'https://example.github.io/App/icon-maskable-512.png'
};

function stubFetch(manifest, overrides) {
  const o = overrides || {};
  return async (url) => {
    if (url.endsWith('twa-manifest.json')) {
      return { status: o.manifestStatus || 200, json: async () => manifest, arrayBuffer: async () => new ArrayBuffer(0) };
    }
    if (url === 'https://' + manifest.host + manifest.startUrl) {
      return { status: o.startStatus || 200, json: async () => ({}), arrayBuffer: async () => new ArrayBuffer(0) };
    }
    if (url.endsWith('.png')) {
      const status = (o.iconStatus && o.iconStatus[url]) || 200;
      const buf = (o.iconBuffers && o.iconBuffers[url]) || pngBuffer(512, 512);
      return { status, json: async () => ({}), arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) };
    }
    return { status: 404, json: async () => ({}), arrayBuffer: async () => new ArrayBuffer(0) };
  };
}

const MANIFEST_URL = 'https://example.github.io/App/twa-manifest.json';

test('pngSize reads IHDR dimensions and rejects non-PNGs', () => {
  assert.deepEqual(pngSize(pngBuffer(512, 512)), { width: 512, height: 512 });
  assert.equal(pngSize(Buffer.from('not a png at all........')), null);
  assert.equal(pngSize(Buffer.alloc(4)), null);
});

test('a valid manifest with live 200s and 512 PNG icons passes', async () => {
  const row = await checkApp('app', 'com.example.app', MANIFEST_URL, stubFetch(GOOD_MANIFEST));
  assert.equal(row.ok, true, JSON.stringify(row.failures));
  assert.deepEqual(row.failures, []);
  assert.equal(row.icons, '2/2 ok');
});

test('package mismatch fails with both values in the message', async () => {
  const row = await checkApp('app', 'com.example.other', MANIFEST_URL, stubFetch(GOOD_MANIFEST));
  assert.equal(row.ok, false);
  assert.ok(row.failures.some((f) => f.includes('package mismatch') && f.includes('com.example.app') && f.includes('com.example.other')), JSON.stringify(row.failures));
});

test('startUrl 404 fails with the URL and status in the message', async () => {
  const row = await checkApp('app', 'com.example.app', MANIFEST_URL, stubFetch(GOOD_MANIFEST, { startStatus: 404 }));
  assert.equal(row.ok, false);
  assert.ok(row.failures.some((f) => f.includes('startUrl') && f.includes('404')), JSON.stringify(row.failures));
});

test('a missing icon fails; a small icon fails with its size', async () => {
  const missing = await checkApp('app', 'com.example.app', MANIFEST_URL, stubFetch(GOOD_MANIFEST, {
    iconStatus: { 'https://example.github.io/App/icon-512.png': 404 }
  }));
  assert.equal(missing.ok, false);
  assert.ok(missing.failures.some((f) => f.includes('icon') && f.includes('404')), JSON.stringify(missing.failures));

  const small = await checkApp('app', 'com.example.app', MANIFEST_URL, stubFetch(GOOD_MANIFEST, {
    iconBuffers: { 'https://example.github.io/App/icon-maskable-512.png': pngBuffer(192, 192) }
  }));
  assert.equal(small.ok, false);
  assert.ok(small.failures.some((f) => f.includes('192x192')), JSON.stringify(small.failures));
});

test('wrong display and missing themeColor fail precisely', async () => {
  const bad = { ...GOOD_MANIFEST, display: 'browser' };
  delete bad.themeColor;
  const row = await checkApp('app', 'com.example.app', MANIFEST_URL, stubFetch(bad));
  assert.equal(row.ok, false);
  assert.ok(row.failures.some((f) => f.includes('display is "browser"')), JSON.stringify(row.failures));
  assert.ok(row.failures.some((f) => f.includes('themeColor is missing')), JSON.stringify(row.failures));
});

test('an app missing from the config fails even if its manifest is fine', async () => {
  const row = await checkApp('ghost', undefined, MANIFEST_URL, stubFetch(GOOD_MANIFEST));
  assert.equal(row.ok, false);
  assert.ok(row.failures.some((f) => f.includes('missing from apps/assetlinks.config.json')), JSON.stringify(row.failures));
});

test('the shipped manifest table covers exactly the four known apps', () => {
  const { MANIFEST_URLS } = require('../tools/play-preflight.js');
  assert.deepEqual(Object.keys(MANIFEST_URLS).sort(), ['melodymath', 'parkwiz', 'scoutai', 'shiramiram', 'trainerhub']);
});
