// Cross-app Play preflight — read-only. For every app on this domain it
// checks that the values in the app's TWA manifest match what is actually
// served live, before anyone builds an AAB and uploads a broken TWA to
// Play (white screen, or a browser bar because verification failed).
//
//   npm run preflight
//
// Per app (manifest locations in MANIFEST_URLS below; package names from
// apps/assetlinks.config.json):
//   1. the TWA manifest is fetched live and must parse;
//   2. manifest.packageId must equal the config's packageName — the
//      classic mismatch;
//   3. https://<host><startUrl> must return 200;
//   4. iconUrl and maskableIconUrl must return 200 and be PNGs of at
//      least 512x512 (Bubblewrap rasterizes the launcher icon from
//      these; a missing or small icon fails or degrades the build);
//   5. display must be "standalone" and themeColor must be present.
// An app that has a manifest but no config entry (or the reverse) is a
// failure too. Exit code 1 if anything fails. The tool changes nothing.
const fs = require('node:fs');
const path = require('node:path');

const CONFIG_PATH = path.join(__dirname, '..', 'apps', 'assetlinks.config.json');
const MANIFEST_URLS = {
  trainerhub: 'https://swissystem7.github.io/TrainerHub/twa-manifest.json',
  melodymath: 'https://swissystem7.github.io/MelodyMath/android/twa-manifest.json',
  shiramiram: 'https://swissystem7.github.io/ShirAmiram/twa-manifest.json',
  scoutai: 'https://swissystem7.github.io/ScoutAI/android/twa-manifest.json',
  parkwiz: 'https://swissystem7.github.io/ParkWiz/twa-manifest.json'
};

function pngSize(buf) {
  if (!buf || buf.length < 24) return null;
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  for (let i = 0; i < 8; i++) if (buf[i] !== sig[i]) return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

async function checkApp(app, configPackage, manifestUrl, fetchImpl) {
  const failures = [];
  const row = { app, packageName: configPackage || '(not in config)', startUrl: '-', icons: '-', ok: false };
  if (!configPackage) failures.push('missing from apps/assetlinks.config.json');
  if (!manifestUrl) {
    failures.push('no manifest location known for this app');
    row.failures = failures;
    return row;
  }
  let manifest;
  try {
    const res = await fetchImpl(manifestUrl);
    if (res.status !== 200) {
      failures.push('manifest fetch failed: ' + manifestUrl + ' returned ' + res.status);
      row.failures = failures;
      return row;
    }
    manifest = await res.json();
  } catch (err) {
    failures.push('manifest fetch failed: ' + manifestUrl + ' (' + err.message + ')');
    row.failures = failures;
    return row;
  }
  if (configPackage && manifest.packageId !== configPackage) {
    failures.push('package mismatch: manifest packageId ' + JSON.stringify(manifest.packageId) +
      ' != config packageName ' + JSON.stringify(configPackage));
  }
  row.packageName = configPackage || manifest.packageId || row.packageName;
  // startUrl must answer 200 on the real host.
  const startUrl = 'https://' + manifest.host + manifest.startUrl;
  row.startUrl = manifest.startUrl || '-';
  try {
    const res = await fetchImpl(startUrl);
    if (res.status !== 200) failures.push('startUrl ' + startUrl + ' returned ' + res.status);
  } catch (err) {
    failures.push('startUrl ' + startUrl + ' unreachable (' + err.message + ')');
  }
  // Icons must answer 200 and be PNGs of at least 512x512.
  const iconUrls = [manifest.iconUrl, manifest.maskableIconUrl].filter(Boolean);
  let iconsOk = 0;
  for (const url of iconUrls) {
    try {
      const res = await fetchImpl(url);
      if (res.status !== 200) {
        failures.push('icon ' + url + ' returned ' + res.status);
        continue;
      }
      const buf = Buffer.from(await res.arrayBuffer());
      const size = pngSize(buf);
      if (!size) {
        failures.push('icon ' + url + ' is not a PNG');
        continue;
      }
      if (size.width < 512 || size.height < 512) {
        failures.push('icon ' + url + ' is ' + size.width + 'x' + size.height + ', below 512x512');
        continue;
      }
      iconsOk++;
    } catch (err) {
      failures.push('icon ' + url + ' unreachable (' + err.message + ')');
    }
  }
  row.icons = iconsOk + '/' + iconUrls.length + ' ok';
  if (manifest.display !== 'standalone') {
    failures.push('display is ' + JSON.stringify(manifest.display) + ', expected "standalone"');
  }
  if (!manifest.themeColor) failures.push('themeColor is missing');
  row.ok = failures.length === 0;
  row.failures = failures;
  return row;
}

async function runPreflight(options) {
  const opts = options || {};
  const fetchImpl = opts.fetchImpl || fetch;
  const cfg = JSON.parse(fs.readFileSync(opts.configPath || CONFIG_PATH, 'utf8'));
  const byApp = new Map(cfg.apps.map((a) => [a.app, a.packageName]));
  const manifestUrls = opts.manifestUrls || MANIFEST_URLS;
  const names = [...new Set([...Object.keys(manifestUrls), ...byApp.keys()])];
  const rows = [];
  for (const app of names) {
    rows.push(await checkApp(app, byApp.get(app), manifestUrls[app], fetchImpl));
  }
  return rows;
}

function formatTable(rows) {
  const head = ['App', 'Package', 'Start URL', 'Icons', 'Status'];
  const body = rows.map((r) => [r.app, r.packageName, r.startUrl, r.icons, r.ok ? 'OK' : 'FAIL']);
  const widths = head.map((h, i) => Math.max(h.length, ...body.map((r) => r[i].length)));
  const line = (cells) => cells.map((c, i) => c.padEnd(widths[i])).join('  ').trimEnd();
  const out = [line(head), line(widths.map((w) => '-'.repeat(w))), ...body.map(line)];
  rows.forEach((r) => {
    (r.failures || []).forEach((f) => out.push('  FAIL ' + r.app + ': ' + f));
  });
  return out.join('\n');
}

async function main() {
  const rows = await runPreflight();
  console.log(formatTable(rows));
  if (rows.some((r) => !r.ok)) process.exitCode = 1;
}

if (require.main === module) {
  main().catch((err) => {
    console.error('preflight: ' + err.message);
    process.exitCode = 1;
  });
}

module.exports = { runPreflight, checkApp, pngSize, formatTable, MANIFEST_URLS };
