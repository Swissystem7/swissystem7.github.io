'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const root = path.join(__dirname, '..');
const { buildStatements, loadApps } = require('../tools/build-assetlinks.js');

// Synthetic fixtures only — format-valid, not any real app's values.
const FP_A = '00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD:EE:FF';
const FP_B = 'FF:EE:DD:CC:BB:AA:99:88:77:66:55:44:33:22:11:00:FF:EE:DD:CC:BB:AA:99:88:77:66:55:44:33:22:11:00';

test('no live assetlinks.json is committed while fingerprints are missing', () => {
  // Owner's rule: the public portfolio master must not carry an
  // assetlinks.json with an invented or empty value. Until the first
  // real fingerprint exists, the correct live state is 404 — no file.
  const p = path.join(root, '.well-known', 'assetlinks.json');
  assert.equal(fs.existsSync(p), false);
  const cfg = JSON.parse(fs.readFileSync(path.join(root, 'apps', 'assetlinks.config.json'), 'utf8'));
  const th = cfg.apps.find((a) => a.app === 'trainerhub');
  assert.ok(th, 'trainerhub entry must exist in the config');
  assert.equal(th.packageName, 'com.swissystem.trainerhub');
  assert.equal(th.sha256Fingerprint, '', 'fingerprint stays empty until the real one exists');
});

test('malformed configs fail: bad fingerprint, bad package, duplicate package', () => {
  assert.throws(() => buildStatements([{ app: 'x', packageName: 'com.example.x', sha256Fingerprint: 'ZZ:11' }]), /malformed/);
  assert.throws(() => buildStatements([{ app: 'x', packageName: 'Not A Package', sha256Fingerprint: FP_A }]), /packageName/);
  assert.throws(() => buildStatements([
    { app: 'a', packageName: 'com.example.dup', sha256Fingerprint: FP_A },
    { app: 'b', packageName: 'com.example.dup', sha256Fingerprint: FP_B }
  ]), /duplicate/);
  assert.throws(() => buildStatements([{ app: 'x', sha256Fingerprint: FP_A }]), /packageName/);
});

test('valid config builds one statement per app, fingerprints uppercased', () => {
  const { statements, pending } = buildStatements([
    { app: 'a', packageName: 'com.example.a', sha256Fingerprint: FP_A.toLowerCase() },
    { app: 'b', packageName: 'com.example.b', sha256Fingerprint: FP_B }
  ]);
  assert.deepEqual(pending, []);
  assert.equal(statements.length, 2);
  assert.deepEqual(statements[0].relation, ['delegate_permission/common.handle_all_urls']);
  assert.equal(statements[0].target.namespace, 'android_app');
  assert.equal(statements[0].target.package_name, 'com.example.a');
  assert.deepEqual(statements[0].target.sha256_cert_fingerprints, [FP_A]);
  assert.equal(statements[1].target.package_name, 'com.example.b');
});

test('an entry with an empty fingerprint is pending: excluded, never emitted', () => {
  const { statements, pending } = buildStatements([
    { app: 'ready', packageName: 'com.example.ready', sha256Fingerprint: FP_A },
    { app: 'waiting', packageName: 'com.example.waiting', sha256Fingerprint: '' }
  ]);
  assert.deepEqual(pending, ['waiting']);
  assert.equal(statements.length, 1);
  assert.equal(statements[0].target.package_name, 'com.example.ready');
});

test('the shipped config holds exactly the decided apps, all pending, and builds zero statements', () => {
  const cfg = JSON.parse(fs.readFileSync(path.join(root, 'apps', 'assetlinks.config.json'), 'utf8'));
  assert.deepEqual(cfg.apps.map((a) => [a.app, a.packageName]), [
    ['trainerhub', 'com.swissystem.trainerhub'],
    ['melodymath', 'com.swissystem.melodymath'],
    ['shiramiram', 'com.swissystem.shiramiram'],
    ['scoutai', 'com.swissystem.scoutai'],
    ['parkwiz', 'com.swissystem.parkwiz']
  ]);
  // The config itself is valid — it parses and validates; what keeps the
  // gate red is only that no real fingerprint exists yet. All five
  // package names are the owner's (the shiramiram and scoutai names were
  // approved on 2026-12-31; parkwiz follows the same com.swissystem.*
  // convention, proposed in his wave-2 instruction that day).
  const { statements, pending } = buildStatements(cfg.apps);
  assert.deepEqual(statements, []);
  assert.deepEqual(pending, ['trainerhub', 'melodymath', 'shiramiram', 'scoutai', 'parkwiz']);
});

test('env source: ASSETLINKS_APPS_JSON overrides the config file', () => {
  const apps = loadApps({ ASSETLINKS_APPS_JSON: JSON.stringify([{ app: 'e', packageName: 'com.example.e', sha256Fingerprint: FP_A }]) });
  assert.equal(apps.length, 1);
  assert.equal(apps[0].packageName, 'com.example.e');
});

test('the generator CLI writes nothing on a malformed config', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'assetlinks-root-'));
  const out = path.join(dir, 'assetlinks.json');
  process.env.ASSETLINKS_APPS_JSON = JSON.stringify([{ app: 'x', packageName: 'bad', sha256Fingerprint: FP_A }]);
  try {
    const { execFileSync } = require('child_process');
    assert.throws(() => execFileSync(process.execPath, [path.join(root, 'tools', 'build-assetlinks.js'), '--out', out], { stdio: 'pipe' }));
    assert.equal(fs.existsSync(out), false);
  } finally {
    delete process.env.ASSETLINKS_APPS_JSON;
  }
});

test('the CLI creates no file when no entry has a fingerprint, and creates it when one does', () => {
  const { execFileSync } = require('child_process');
  const script = path.join(root, 'tools', 'build-assetlinks.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'assetlinks-gen-'));
  const out = path.join(dir, 'assetlinks.json');
  // Pending-only config -> non-zero exit, no file.
  process.env.ASSETLINKS_APPS_JSON = JSON.stringify([
    { app: 'waiting', packageName: 'com.example.waiting', sha256Fingerprint: '' }
  ]);
  try {
    assert.throws(() => execFileSync(process.execPath, [script, '--out', out], { stdio: 'pipe' }));
    assert.equal(fs.existsSync(out), false);
    // Complete config -> file created with the statement.
    process.env.ASSETLINKS_APPS_JSON = JSON.stringify([
      { app: 'ready', packageName: 'com.example.ready', sha256Fingerprint: FP_A }
    ]);
    execFileSync(process.execPath, [script, '--out', out], { stdio: 'pipe' });
    const written = JSON.parse(fs.readFileSync(out, 'utf8'));
    assert.equal(written.length, 1);
    assert.equal(written[0].target.package_name, 'com.example.ready');
    assert.deepEqual(written[0].target.sha256_cert_fingerprints, [FP_A]);
  } finally {
    delete process.env.ASSETLINKS_APPS_JSON;
  }
});

// GATE — intentionally red until real fingerprints exist. The moment every
// configured app has its real Play app-signing SHA-256 in
// apps/assetlinks.config.json and the file is regenerated, this turns
// green. Do not weaken it to make it pass; add the real fingerprint.
test('GATE: every configured app is live in the served assetlinks.json', () => {
  const cfg = JSON.parse(fs.readFileSync(path.join(root, 'apps', 'assetlinks.config.json'), 'utf8'));
  const servedPath = path.join(root, '.well-known', 'assetlinks.json');
  cfg.apps.forEach((entry) => {
    assert.ok(entry.sha256Fingerprint && entry.sha256Fingerprint.length > 0,
      entry.app + ' (' + entry.packageName + ') has no fingerprint yet — pending Play App Signing');
  });
  assert.equal(fs.existsSync(servedPath), true,
    'fingerprints are configured but .well-known/assetlinks.json was not generated — run tools/build-assetlinks.js');
  const served = JSON.parse(fs.readFileSync(servedPath, 'utf8'));
  const servedPkgs = served.map((s) => s.target.package_name);
  cfg.apps.forEach((entry) => {
    assert.ok(servedPkgs.includes(entry.packageName),
      entry.app + ' is configured but missing from the served file — regenerate with tools/build-assetlinks.js');
  });
});
