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

test('the committed assetlinks.json carries only configured, real fingerprints — nothing invented', () => {
  // Owner's rule: the public portfolio master must not carry an
  // assetlinks.json with an invented or empty value. Real fingerprints
  // exist since the first uploads (synced with the live file on
  // 2027-01-02), so the invariant now runs the other way: the committed
  // file exists, and every statement in it matches a config entry's
  // package and fingerprint exactly — nothing served that the config
  // does not hold, and no fingerprint the config invented.
  const p = path.join(root, '.well-known', 'assetlinks.json');
  assert.equal(fs.existsSync(p), true, 'fingerprints are configured — the generated file must be committed');
  const cfg = JSON.parse(fs.readFileSync(path.join(root, 'apps', 'assetlinks.config.json'), 'utf8'));
  const byPackage = new Map(cfg.apps.map((a) => [a.packageName, a.sha256Fingerprint]));
  const served = JSON.parse(fs.readFileSync(p, 'utf8'));
  assert.ok(served.length > 0);
  served.forEach((s) => {
    assert.ok(byPackage.has(s.target.package_name), s.target.package_name + ' is served but not configured');
    assert.equal(s.target.sha256_cert_fingerprints.length, 1);
    assert.equal(s.target.sha256_cert_fingerprints[0], byPackage.get(s.target.package_name),
      s.target.package_name + ': served fingerprint differs from the config');
  });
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

test('the shipped config holds exactly the decided apps: twelve live, parkwiz pending', () => {
  const cfg = JSON.parse(fs.readFileSync(path.join(root, 'apps', 'assetlinks.config.json'), 'utf8'));
  assert.deepEqual(cfg.apps.map((a) => [a.app, a.packageName]), [
    ['albumscan', 'com.swissystem.albumscan'],
    ['concertboard', 'com.swissystem.concertboard'],
    ['ecoexchange', 'com.swissystem.ecoexchange'],
    ['kinectlearn', 'com.swissystem.kinectlearn'],
    ['melodymath', 'com.swissystem.melodymath'],
    ['parkwiz', 'com.swissystem.parkwiz'],
    ['partymatcher', 'com.swissystem.partymatcher'],
    ['peered', 'com.swissystem.peered'],
    ['reservistgapguide', 'com.swissystem.reservistgapguide'],
    ['scoutai', 'com.swissystem.scoutai'],
    ['shiramiram', 'com.swissystem.shiramiram'],
    ['studentjobs', 'com.swissystem.studentjobs'],
    ['trainerhub', 'com.swissystem.trainerhub']
  ]);
  // Synced with the live file on 2027-01-02: the twelve live packages
  // carry the shared upload-key fingerprint exactly as served. Parkwiz
  // is decided — its package is fixed in its own twa-manifest — but has
  // no fingerprint yet, so it stays pending and is never emitted.
  const { statements, pending } = buildStatements(cfg.apps);
  assert.equal(statements.length, 12);
  assert.deepEqual(pending, ['parkwiz']);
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

// GATE — config and served file must agree exactly. Every app that HAS
// a real fingerprint in apps/assetlinks.config.json is live in the
// served file with that same fingerprint; every PENDING app (empty
// fingerprint — parkwiz, until its first upload) is absent from the
// served file; and the served file holds nothing the config does not.
// Do not weaken it to make it pass; add the real fingerprint, or record
// the app as pending and keep it out of the file.
test('GATE: every configured app is live in the served assetlinks.json', () => {
  const cfg = JSON.parse(fs.readFileSync(path.join(root, 'apps', 'assetlinks.config.json'), 'utf8'));
  const servedPath = path.join(root, '.well-known', 'assetlinks.json');
  assert.equal(fs.existsSync(servedPath), true,
    'fingerprints are configured but .well-known/assetlinks.json was not generated — run tools/build-assetlinks.js');
  const served = JSON.parse(fs.readFileSync(servedPath, 'utf8'));
  const servedByPkg = new Map(served.map((s) => [s.target.package_name, s.target.sha256_cert_fingerprints]));
  cfg.apps.forEach((entry) => {
    if (entry.sha256Fingerprint) {
      assert.ok(servedByPkg.has(entry.packageName),
        entry.app + ' is configured but missing from the served file — regenerate with tools/build-assetlinks.js');
      assert.deepEqual(servedByPkg.get(entry.packageName), [entry.sha256Fingerprint],
        entry.app + ': served fingerprint differs from the config — regenerate with tools/build-assetlinks.js');
    } else {
      assert.ok(!servedByPkg.has(entry.packageName),
        entry.app + ' is pending (no fingerprint) but appears in the served file — a fingerprint was invented or the file is stale');
    }
  });
  assert.equal(served.length, cfg.apps.filter((a) => a.sha256Fingerprint).length,
    'the served file holds statements beyond the configured, fingerprinted apps');
});
