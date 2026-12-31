'use strict';

// Fixture tests only — temp configs and a redirected --out, and the
// live preflight is skipped (--no-preflight). The shipped config is
// never touched.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const { validateFingerprint, applyFingerprint } = require('../tools/set-fingerprint.js');

const FP_A = Array.from({ length: 32 }, (_, i) => i.toString(16).padStart(2, '0')).join(':').toUpperCase();
const FP_B = Array.from({ length: 32 }, () => 'FF').join(':');

function fixtureConfig() {
  return {
    _note: 'fixture',
    apps: [
      { app: 'trainerhub', packageName: 'com.swissystem.trainerhub', sha256Fingerprint: '' },
      { app: 'melodymath', packageName: 'com.swissystem.melodymath', sha256Fingerprint: '' }
    ]
  };
}

function runCli(extraArgs) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'set-fp-'));
  const config = path.join(dir, 'config.json');
  const out = path.join(dir, 'assetlinks.json');
  fs.writeFileSync(config, JSON.stringify(fixtureConfig()) + '\n');
  const cli = path.join(__dirname, '..', 'tools', 'set-fingerprint.js');
  const run = (args) => execFileSync(process.execPath, [cli, '--config', config, '--out', out, '--no-preflight', ...args], { encoding: 'utf8' });
  return { dir, config, out, run };
}

test('validateFingerprint accepts 32 hex bytes and normalizes to uppercase', () => {
  assert.equal(validateFingerprint(FP_A.toLowerCase()), FP_A);
  assert.equal(validateFingerprint('  ' + FP_A + ' '), FP_A);
});

test('validateFingerprint rejects malformed values with a precise reason', () => {
  assert.throws(() => validateFingerprint('AA:BB'), /32 colon-separated/);
  assert.throws(() => validateFingerprint(FP_A.replace(/:/g, '')), /colon-separated/);
  assert.throws(() => validateFingerprint(FP_A.replace('00', 'GG')), /hex/);
  assert.throws(() => validateFingerprint(''), /colon-separated/);
});

test('applyFingerprint sets, reports replacement, and refuses unknown apps', () => {
  const once = applyFingerprint(fixtureConfig(), 'trainerhub', FP_A);
  assert.equal(once.entry.sha256Fingerprint, FP_A);
  assert.equal(once.oldValue, '');
  const twice = applyFingerprint(once.cfg, 'trainerhub', FP_B);
  assert.equal(twice.oldValue, FP_A);
  assert.equal(twice.entry.sha256Fingerprint, FP_B);
  assert.throws(() => applyFingerprint(fixtureConfig(), 'nope', FP_A), /unknown app "nope".*trainerhub, melodymath/);
});

test('CLI: a valid fingerprint updates the config and generates the file', () => {
  const { config, out, run } = runCli();
  const stdout = run(['--app', 'trainerhub', '--sha', FP_A.toLowerCase()]);
  const cfg = JSON.parse(fs.readFileSync(config, 'utf8'));
  assert.equal(cfg.apps[0].sha256Fingerprint, FP_A);
  assert.equal(cfg.apps[1].sha256Fingerprint, '');
  const served = JSON.parse(fs.readFileSync(out, 'utf8'));
  assert.equal(served.length, 1);
  assert.equal(served[0].target.package_name, 'com.swissystem.trainerhub');
  assert.deepEqual(served[0].target.sha256_cert_fingerprints, [FP_A]);
  assert.match(stdout, /trainerhub.*fingerprint set/);
  assert.match(stdout, /still pending: melodymath/);
  assert.match(stdout, /git add apps\/assetlinks\.config\.json/);
});

test('CLI: replacing an existing fingerprint is reported as REPLACED', () => {
  const { run } = runCli();
  run(['--app', 'trainerhub', '--sha', FP_A]);
  const stdout = run(['--app', 'trainerhub', '--sha', FP_B]);
  assert.match(stdout, /REPLACED \(was /);
});

test('CLI: malformed fingerprint and unknown app fail and write nothing', () => {
  const { config, out, run } = runCli();
  const before = fs.readFileSync(config, 'utf8');
  assert.throws(() => run(['--app', 'trainerhub', '--sha', 'AA:BB']));
  assert.throws(() => run(['--app', 'ghost', '--sha', FP_A]));
  assert.equal(fs.readFileSync(config, 'utf8'), before);
  assert.equal(fs.existsSync(out), false);
});
