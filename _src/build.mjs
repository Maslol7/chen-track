import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
const root = path.dirname(new URL(import.meta.url).pathname);
// 1. the audio-to-notes wrapper and the model file (needs `npm i` once)
if (fs.existsSync(root + '/node_modules/@spotify/basic-pitch')) {
  fs.mkdirSync(root + '/dist', { recursive: true });
  execSync('npx esbuild src/bp/entry.js --bundle --format=iife --alias:@tensorflow/tfjs=./src/bp/tf-shim.js --alias:@tonejs/midi=./src/bp/empty-shim.js --outfile=dist/bp.js --log-level=warning', { cwd: root, stdio: 'inherit' });
  const mj = fs.readFileSync(root + '/node_modules/@spotify/basic-pitch/model/model.json', 'utf8');
  const mw = fs.readFileSync(root + '/node_modules/@spotify/basic-pitch/model/group1-shard1of1.bin');
  fs.writeFileSync(root + '/dist/bp-model.js', '/* basic-pitch model from @spotify/basic-pitch 1.0.1 (Apache-2.0): graph (model.json) and weights (group1-shard1of1.bin, base64). */\nwindow.BP_MODEL = { json: ' + JSON.stringify(JSON.parse(mj)) + ', weights: "' + mw.toString('base64') + '" };\n');
}
// 2. the sampled drum kit (CC0, see src/drums/README.md)
{
  const s = {};
  for (const f of fs.readdirSync(root + '/src/drums').filter((x) => x.endsWith('.wav')).sort()) s[f.replace('.wav', '')] = fs.readFileSync(root + '/src/drums/' + f).toString('base64');
  fs.writeFileSync(root + '/dist/drums.js', '/* Drum kit "x0xproc1" by Fugue State Audio, from the Stargate DAW sample pack (github.com/stargatedaw/stargate-sample-pack). CC0 1.0, public domain. 16-bit mono WAV files as base64. */\nwindow.DRUM_KIT = ' + JSON.stringify({ name: 'x0xproc1', s }) + ';\n');
}
// 3. the app
const css = fs.readFileSync(root + '/src/app.css', 'utf8');
const js = fs.readdirSync(root + '/src/js').filter((f) => f.endsWith('.js')).sort()
  .map((f) => '/* ' + f + ' */\n' + fs.readFileSync(root + '/src/js/' + f, 'utf8').replace(/^'use strict';\n/, '').replace(/\nif \(typeof module[^\n]*\n/, '\n')).join('\n');
const tpl = fs.readFileSync(root + '/src/index.html', 'utf8');
const VERSION = process.argv[2] || '1';
const pwa = '<link rel="icon" href="icon-192.png">\n<link rel="manifest" href="manifest.webmanifest">\n<link rel="apple-touch-icon" href="icon-180.png">\n<meta name="apple-mobile-web-app-capable" content="yes">\n<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">\n<meta name="apple-mobile-web-app-title" content="הטראק">';
// the cloud database (see src/cloud.json and src/js/45-cloud.js). CLOUD_URL in the environment wins.
const CLOUD = process.env.CLOUD_URL != null ? process.env.CLOUD_URL : (fs.existsSync(root + '/src/cloud.json') ? JSON.parse(fs.readFileSync(root + '/src/cloud.json', 'utf8')).url || '' : '');
const make = (p) => tpl.replace('<!--PWA-->', p).replace('/*CSS*/', () => css).replace('/*JS*/', () => "'use strict';\nconst APP_VERSION = '" + VERSION + "';\nconst BUILD_CLOUD = " + JSON.stringify(CLOUD) + ";\n" + js);
for (const d of ['site', 'preview']) fs.mkdirSync(root + '/dist/' + d, { recursive: true });
fs.writeFileSync(root + '/dist/site/index.html', make(pwa));
fs.writeFileSync(root + '/dist/preview/index.html', make('<link rel="icon" href="data:,">'));
for (const d of ['site', 'preview']) for (const f of ['bp.js', 'bp-model.js', 'drums.js']) fs.copyFileSync(root + '/dist/' + f, root + '/dist/' + d + '/' + f);
fs.copyFileSync(root + '/node_modules/@tensorflow/tfjs/dist/tf.es2017.min.js', root + '/dist/site/tf.es2017.min.js');
fs.writeFileSync(root + '/dist/site/manifest.webmanifest', JSON.stringify({
  name: 'הטראק של חן', short_name: 'הטראק', lang: 'he', dir: 'rtl', start_url: './', scope: './', display: 'standalone',
  background_color: '#15131c', theme_color: '#15131c',
  icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' }],
}, null, 1));
fs.writeFileSync(root + '/dist/site/sw.js', `/* offline copy of the app. New versions arrive on the next open. */
const C = 'chen-house-${VERSION}';
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(C).then((c) => c.addAll(['./', 'drums.js', 'bp.js', 'bp-model.js', 'tf.es2017.min.js', 'manifest.webmanifest', 'icon-192.png']).catch(() => {}))); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== C).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(C).then(async (c) => {
    const hit = await c.match(e.request);
    const net = fetch(e.request).then((r) => { if (r && r.ok) c.put(e.request, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});
`);
for (const f of ['icon-180.png', 'icon-192.png', 'icon-512.png']) if (fs.existsSync(root + '/src/' + f)) fs.copyFileSync(root + '/src/' + f, root + '/dist/site/' + f);
console.log('built', (fs.statSync(root + '/dist/site/index.html').size / 1024).toFixed(0) + ' KB index.html');
