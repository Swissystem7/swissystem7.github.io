// Set one app's real Play App Signing SHA-256 fingerprint and rebuild
// the domain's assetlinks file — the one command for the Play sitting:
//
//   npm run set-fingerprint -- --app trainerhub --sha AA:BB:...:99
//
// What it does, in order:
//   1. validates the fingerprint format (32 colon-separated hex bytes)
//      and the app name against apps/assetlinks.config.json — bad input
//      is an error and NOTHING is written;
//   2. writes the fingerprint into that app's config entry (replacing
//      an existing one is allowed and reported);
//   3. runs the generator (tools/build-assetlinks.js), which writes
//      .well-known/assetlinks.json from every complete entry;
//   4. runs the live preflight (tools/play-preflight.js) and prints it;
//   5. prints what changed and the git commands that publish it —
//      it never runs git itself.
// Options: --config <path> and --out <path> redirect the config and the
// generated file (tests/offline); --no-preflight skips the live check.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const DEFAULT_CONFIG = path.join(ROOT, 'apps', 'assetlinks.config.json');
const DEFAULT_OUT = path.join(ROOT, '.well-known', 'assetlinks.json');
const FINGERPRINT_RE = /^([0-9A-Fa-f]{2}:){31}[0-9A-Fa-f]{2}$/;

function validateFingerprint(raw) {
  const fp = typeof raw === 'string' ? raw.trim() : '';
  if (FINGERPRINT_RE.test(fp)) return fp.toUpperCase();
  const parts = fp ? fp.split(':') : [];
  const hint = parts.length !== 32
    ? 'got ' + parts.length + ' colon-separated part(s)'
    : 'some parts are not two hex digits';
  throw new Error('fingerprint malformed: expected 32 colon-separated hex bytes (AA:BB:...), ' + hint + ': ' + JSON.stringify(raw));
}

// Pure: returns { cfg, entry, oldValue } or throws. cfg is a new object.
function applyFingerprint(cfg, app, sha) {
  if (!cfg || !Array.isArray(cfg.apps)) throw new Error('config "apps" must be an array');
  const entry = cfg.apps.find((a) => a && a.app === app);
  if (!entry) {
    throw new Error('unknown app ' + JSON.stringify(app) + ' — the config knows: ' +
      cfg.apps.map((a) => a && a.app).filter(Boolean).join(', '));
  }
  const next = JSON.parse(JSON.stringify(cfg));
  const target = next.apps.find((a) => a.app === app);
  const oldValue = target.sha256Fingerprint || '';
  target.sha256Fingerprint = sha;
  return { cfg: next, entry: target, oldValue };
}

function parseArgs(argv) {
  const out = { app: null, sha: null, config: DEFAULT_CONFIG, out: DEFAULT_OUT, preflight: true };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--app') out.app = argv[++i];
    else if (a === '--sha') out.sha = argv[++i];
    else if (a === '--config') out.config = argv[++i];
    else if (a === '--out') out.out = argv[++i];
    else if (a === '--no-preflight') out.preflight = false;
    else throw new Error('unknown argument: ' + a);
  }
  if (!out.app) throw new Error('missing --app <name>');
  if (!out.sha) throw new Error('missing --sha <AA:BB:...>');
  return out;
}

function main(argv) {
  let args;
  try {
    args = parseArgs(argv || process.argv.slice(2));
  } catch (err) {
    console.error('set-fingerprint: ' + err.message);
    process.exitCode = 1;
    return;
  }
  let sha;
  try {
    sha = validateFingerprint(args.sha);
  } catch (err) {
    console.error('set-fingerprint: ' + err.message);
    console.error('set-fingerprint: nothing written.');
    process.exitCode = 1;
    return;
  }
  let cfg;
  try {
    cfg = JSON.parse(fs.readFileSync(args.config, 'utf8'));
  } catch (err) {
    console.error('set-fingerprint: cannot read config ' + args.config + ' (' + err.message + ')');
    process.exitCode = 1;
    return;
  }
  let applied;
  try {
    applied = applyFingerprint(cfg, args.app, sha);
  } catch (err) {
    console.error('set-fingerprint: ' + err.message);
    console.error('set-fingerprint: nothing written.');
    process.exitCode = 1;
    return;
  }
  // Validate the whole updated set with the generator's own rules BEFORE
  // writing anything, so a bad state never reaches the config file.
  const { buildStatements } = require('./build-assetlinks.js');
  let built;
  try {
    built = buildStatements(applied.cfg.apps);
  } catch (err) {
    console.error('set-fingerprint: the updated config does not validate: ' + err.message);
    console.error('set-fingerprint: nothing written.');
    process.exitCode = 1;
    return;
  }
  fs.writeFileSync(args.config, JSON.stringify(applied.cfg) + '\n');
  console.log('config: ' + args.app + ' (' + applied.entry.packageName + ') fingerprint ' +
    (applied.oldValue ? 'REPLACED (was ' + applied.oldValue + ')' : 'set (was pending)') + ' -> ' + sha);
  // Run the real generator. With a redirected config it receives the
  // updated apps through its own env override; --out is passed through.
  const env = { ...process.env };
  if (args.config !== DEFAULT_CONFIG) env.ASSETLINKS_APPS_JSON = JSON.stringify(applied.cfg.apps);
  const gen = spawnSync(process.execPath, [path.join(__dirname, 'build-assetlinks.js'), '--out', args.out], { env, encoding: 'utf8' });
  if (gen.stdout) process.stdout.write(gen.stdout);
  if (gen.stderr) process.stderr.write(gen.stderr);
  if (!fs.existsSync(args.out)) {
    console.error('set-fingerprint: the generator wrote no file — see its output above.');
    process.exitCode = 1;
    return;
  }
  console.log('generated: ' + args.out + ' now carries ' + built.statements.length + ' app(s)' +
    (built.pending.length ? '; still pending: ' + built.pending.join(', ') : '; no app is pending'));
  if (args.preflight) {
    console.log('--- live preflight ---');
    const pre = spawnSync(process.execPath, [path.join(__dirname, 'play-preflight.js')], { encoding: 'utf8' });
    if (pre.stdout) process.stdout.write(pre.stdout);
    if (pre.stderr) process.stderr.write(pre.stderr);
    console.log('preflight exit: ' + pre.status + (pre.status === 0 ? ' (all apps OK)' : ' (see the FAIL lines above)'));
  }
  console.log('--- to publish, run (not run for you) ---');
  console.log('git add apps/assetlinks.config.json .well-known/assetlinks.json');
  console.log('git commit -m "play: set ' + args.app + ' assetlinks fingerprint (Play App Signing)"');
  console.log('git push');
}

if (require.main === module) main();

module.exports = { validateFingerprint, applyFingerprint, parseArgs, FINGERPRINT_RE };
