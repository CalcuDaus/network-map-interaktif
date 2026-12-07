/**
 * NetMap Build Script
 * 1. Bundles & minifies application JS (without base64 GLB blob!) for ultra-fast mobile/HTTP load.
 * 2. Keeps local offline/file:// fallback bundles (js/map/builtin-glb-data.js & assets/vendor/glb-offline-bundle.js)
 *    synchronized when assets/models/*.glb change, while Docker excludes both via .dockerignore.
 */

import fs from 'node:fs';
import path from 'node:path';
import * as esbuild from 'esbuild';

const ROOT = process.cwd();
const MODELS_DIR = path.join(ROOT, 'assets', 'models');
const SRC_GLB_DATA = path.join(ROOT, 'js', 'map', 'builtin-glb-data.js');
const OUT_OFFLINE_GLB = path.join(ROOT, 'assets', 'vendor', 'glb-offline-bundle.js');
const OUT_BUNDLE = path.join(ROOT, 'js', 'bundle.js');

function getLatestModelMtimeMs() {
  if (!fs.existsSync(MODELS_DIR)) return 0;
  let maxMtime = 0;
  for (const name of fs.readdirSync(MODELS_DIR)) {
    if (!name.endsWith('.glb')) continue;
    const st = fs.statSync(path.join(MODELS_DIR, name));
    if (st.mtimeMs > maxMtime) maxMtime = st.mtimeMs;
  }
  return maxMtime;
}

function regenerateOfflineGlbBundlesFromModels() {
  if (!fs.existsSync(MODELS_DIR)) return;
  const files = fs.readdirSync(MODELS_DIR).filter((f) => f.endsWith('.glb')).sort();
  const entries = files.map((file) => {
    const b64 = fs.readFileSync(path.join(MODELS_DIR, file)).toString('base64');
    return `"assets/models/${file}":"data:model/gltf-binary;base64,${b64}"`;
  });
  const body = `{${entries.join(',')}}`;
  const esmOut = `export const BUILTIN_GLB_BASE64 = ${body};\nif (typeof globalThis !== 'undefined') { globalThis.__NETMAP_BUILTIN_GLB_BASE64__ = BUILTIN_GLB_BASE64; }\n`;
  const classicOut = `var BUILTIN_GLB_BASE64 = ${body};\nif (typeof globalThis !== 'undefined') { globalThis.__NETMAP_BUILTIN_GLB_BASE64__ = BUILTIN_GLB_BASE64; }\n`;

  fs.mkdirSync(path.dirname(SRC_GLB_DATA), { recursive: true });
  fs.mkdirSync(path.dirname(OUT_OFFLINE_GLB), { recursive: true });
  fs.writeFileSync(SRC_GLB_DATA, esmOut, 'utf8');
  fs.writeFileSync(OUT_OFFLINE_GLB, classicOut, 'utf8');
  const mb = (Buffer.byteLength(classicOut, 'utf8') / (1024 * 1024)).toFixed(2);
  console.log(`[build] Synced offline file:// GLB bundles (${files.length} models, ${mb} MB each)`);
}

async function ensureBuiltinGlbExportsGlobal() {
  const forceSync = process.argv.includes('--sync-glb');
  const latestModelMs = getLatestModelMtimeMs();
  const srcExists = fs.existsSync(SRC_GLB_DATA);
  const outExists = fs.existsSync(OUT_OFFLINE_GLB);

  if (forceSync || (srcExists && latestModelMs > fs.statSync(SRC_GLB_DATA).mtimeMs + 500)) {
    regenerateOfflineGlbBundlesFromModels();
    return;
  }
  if (!srcExists) return;

  const stat = fs.statSync(SRC_GLB_DATA);
  let needsSync = !outExists || fs.statSync(OUT_OFFLINE_GLB).mtimeMs < stat.mtimeMs || fs.statSync(OUT_OFFLINE_GLB).size <= 1000;

  let latest = null;
  if (needsSync) {
    latest = fs.readFileSync(SRC_GLB_DATA, 'utf8');
    if (!latest.includes('__NETMAP_BUILTIN_GLB_BASE64__')) {
      latest = `${latest.trimEnd()}\nif (typeof globalThis !== 'undefined') { globalThis.__NETMAP_BUILTIN_GLB_BASE64__ = BUILTIN_GLB_BASE64; }\n`;
      fs.writeFileSync(SRC_GLB_DATA, latest, 'utf8');
    }
    const offlineScript = latest
      .replace(/^export\s+const\s+BUILTIN_GLB_BASE64\s*=/m, 'var BUILTIN_GLB_BASE64 =');
    fs.mkdirSync(path.dirname(OUT_OFFLINE_GLB), { recursive: true });
    fs.writeFileSync(OUT_OFFLINE_GLB, offlineScript, 'utf8');
    console.log(`[build] Updated offline fallback bundle: ${path.relative(ROOT, OUT_OFFLINE_GLB)}`);
  }
}

async function main() {
  const t0 = Date.now();
  await ensureBuiltinGlbExportsGlobal();

  await esbuild.build({
    entryPoints: [path.join(ROOT, 'js', 'app.js')],
    bundle: true,
    format: 'iife',
    outfile: OUT_BUNDLE,
    minify: true,
    legalComments: 'none',
    logLevel: 'info'
  });

  const bundleSizeMb = (fs.statSync(OUT_BUNDLE).size / (1024 * 1024)).toFixed(2);
  console.log(`[build] Wrote ${path.relative(ROOT, OUT_BUNDLE)} (${bundleSizeMb} MB) in ${Date.now() - t0} ms`);
}

main().catch((err) => {
  console.error('[build] Failed:', err);
  process.exit(1);
});
