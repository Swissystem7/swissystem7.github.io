// Build /.well-known/assetlinks.json for the whole swissystem7.github.io
// domain from apps/assetlinks.config.json (or ASSETLINKS_APPS_JSON env).
//
// The served file is a JSON array with one Digital Asset Links statement
// per COMPLETE app entry. Rules:
//   - malformed entry (bad package name, bad fingerprint format,
//     duplicate package) -> hard error: exit 1, nothing is written.
//   - entry with an empty fingerprint -> PENDING (the app is decided but
//     Play App Signing has not produced its real SHA-256 yet): excluded,
//     reported by name, exit 1 so the pending state is visible.
//   - if NO entry is complete, the file is NOT created at all. The root
//     site is a public portfolio: no assetlinks.json — not even an empty
//     array — goes live until the first real fingerprint exists. A 404
//     is the correct state until then; an empty or invented file on
//     master would be worse than nothing (owner's rule, 2026-12-31).
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const DEFAULT_CONFIG = path.join(ROOT, 'apps', 'assetlinks.config.json');
const DEFAULT_OUT = path.join(ROOT, '.well-known', 'assetlinks.json');
const FINGERPRINT_RE = /^([0-9A-Fa-f]{2}:){31}[0-9A-Fa-f]{2}$/;
const PACKAGE_RE = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/;

function loadApps(env, configPath) {
  const e = env || process.env;
  if (e.ASSETLINKS_APPS_JSON) {
    const parsed = JSON.parse(e.ASSETLINKS_APPS_JSON);
    if (!Array.isArray(parsed)) throw new Error('ASSETLINKS_APPS_JSON must be a JSON array of app entries');
    return parsed;
  }
  const cfg = JSON.parse(fs.readFileSync(configPath || DEFAULT_CONFIG, 'utf8'));
  if (!Array.isArray(cfg.apps)) throw new Error('config "apps" must be an array');
  return cfg.apps;
}

// Returns { statements, pending } or throws on any malformed entry.
function buildStatements(apps) {
  const statements = [];
  const pending = [];
  const seen = new Set();
  apps.forEach((entry, i) => {
    const label = (entry && entry.app) || ('entry ' + i);
    if (!entry || typeof entry !== 'object') throw new Error(label + ': entry must be an object');
    if (typeof entry.packageName !== 'string' || !PACKAGE_RE.test(entry.packageName || '')) {
      throw new Error(label + ': packageName missing or malformed (reverse-domain form expected)');
    }
    if (seen.has(entry.packageName)) throw new Error(label + ': duplicate packageName ' + entry.packageName);
    seen.add(entry.packageName);
    const fp = typeof entry.sha256Fingerprint === 'string' ? entry.sha256Fingerprint.trim() : '';
    if (!fp) {
      pending.push(label);
      return;
    }
    if (!FINGERPRINT_RE.test(fp)) {
      throw new Error(label + ': sha256Fingerprint malformed (32 colon-separated hex bytes expected)');
    }
    statements.push({
      relation: ['delegate_permission/common.handle_all_urls'],
      target: {
        namespace: 'android_app',
        package_name: entry.packageName,
        sha256_cert_fingerprints: [fp.toUpperCase()]
      }
    });
  });
  return { statements, pending };
}

function main(argv) {
  const args = argv || process.argv.slice(2);
  const out = args.includes('--out') ? args[args.indexOf('--out') + 1] : DEFAULT_OUT;
  let result;
  try {
    result = buildStatements(loadApps());
  } catch (err) {
    console.error('assetlinks: ' + err.message);
    console.error('assetlinks: nothing written.');
    process.exitCode = 1;
    return;
  }
  if (result.statements.length === 0) {
    console.error('assetlinks: no complete app entries — .well-known/assetlinks.json NOT created.');
    if (result.pending.length) {
      console.error('assetlinks: PENDING (no fingerprint yet): ' + result.pending.join(', '));
    }
    process.exitCode = 1;
    return;
  }
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(result.statements, null, 2) + '\n');
  console.log('assetlinks: wrote ' + result.statements.length + ' statement(s) to ' + path.relative(process.cwd(), out));
  if (result.pending.length) {
    console.error('assetlinks: PENDING (no fingerprint yet, excluded): ' + result.pending.join(', '));
    process.exitCode = 1;
  }
}

if (require.main === module) main();

module.exports = { buildStatements, loadApps };
