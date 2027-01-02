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

test('the committed assetlinks.json carries no invented or empty fingerprint', () => {
  // Owner's rule: the public portfolio master must not carry an
  // assetlinks.json with an invented or empty value. Real fingerprints
  // exist now (the config was synced with the served file on
  // 2027-01-02), so the file is committed — and every value in it must
  // be a real, non-empty fingerprint that the config itself holds.
  const p = path.join(root, '.well-known', 'assetlinks.json');
  assert.equal(fs.existsSync(p), true, 'real fingerprints exist — the generated file must be committed');
  const cfg = JSON.parse(fs.readFileSync(path.join(root, 'apps', 'assetlinks.config.json'), 'utf8'));
  const byPackage = new Map(cfg.apps.map((a) => [a.packageName, a.sha256Fingerprint]));
  const served = JSON.parse(fs.readFileSync(p, 'utf8'));
  assert.ok(served.length > 0);
  served.forEach((s) => {
    assert.equal(s.target.sha256_cert_fingerprints.length, 1);
    const fp = s.target.sha256_cert_fingerprints[0];
    assert.ok(fp && fp.length > 0, s.target.package_name + ': empty fingerprint in the served file');
    assert.equal(fp, byPackage.get(s.target.package_name),
      s.target.package_name + ': served fingerprint is not the configured one — invented or stale');
  });
  const th = cfg.apps.find((a) => a.app === 'trainerhub');
  assert.ok(th, 'trainerhub entry must exist in the config');
  assert.equal(th.packageName, 'com.swissystem.trainerhub');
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

test('the shipped config holds exactly the live apps, all complete, and builds twelve statements', () => {
  const cfg = JSON.parse(fs.readFileSync(path.join(root, 'apps', 'assetlinks.config.json'), 'utf8'));
  assert.deepEqual(cfg.apps.map((a) => [a.app, a.packageName]), [
    ['albumscan', 'com.swissystem.albumscan'],
    ['concertboard', 'com.swissystem.concertboard'],
    ['ecoexchange', 'com.swissystem.ecoexchange'],
    ['kinectlearn', 'com.swissystem.kinectlearn'],
    ['melodymath', 'com.swissystem.melodymath'],
    ['partymatcher', 'com.swissystem.partymatcher'],
    ['peered', 'com.swissystem.peered'],
    ['reservistgapguide', 'com.swissystem.reservistgapguide'],
    ['scoutai', 'com.swissystem.scoutai'],
    ['shiramiram', 'com.swissystem.shiramiram'],
    ['studentjobs', 'com.swissystem.studentjobs'],
    ['trainerhub', 'com.swissystem.trainerhub']
  ]);
  // Synced with the served file on 2027-01-02: the config had lagged
  // behind reality (five entries, all pending, while the served file
  // already carried twelve live packages). All twelve entries are
  // complete, so nothing is pending and the gate can be green. An app
  // joins this config only when its real fingerprint exists — parkwiz,
  // whose package is decided but which has no AAB or fingerprint yet,
  // is therefore not here; it returns when the real value exists.
  const { statements, pending } = buildStatements(cfg.apps);
  assert.equal(statements.length, 12);
  assert.deepEqual(pending, []);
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
