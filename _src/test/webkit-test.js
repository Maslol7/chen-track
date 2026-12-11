// The main things in WebKit, the engine of Safari on the iPhone (Playwright's WebKit on Linux: same engine,
// not the iPhone itself). No microphone here, so the take is an imported file.
//   node test/webkit-test.js   (needs test/serve.js on 8766 and test/rtdb-mock.js on 8767)
const { webkit } = require('playwright');
const path = require('path');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const ok = (name, cond, extra) => { if (!cond) fails++; console.log((cond ? 'ok   ' : 'FAIL ') + name + (extra != null ? '  ' + extra : '')); };
(async () => {
  await fetch('http://localhost:8767/__reset');
  const b = await webkit.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, locale: 'he-IL', acceptDownloads: true });
  await ctx.addInitScript(() => localStorage.setItem('cloud-test-url', 'http://localhost:8767'));
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
  const ev = (f, a) => p.evaluate(f, a);
  await p.goto('http://localhost:8766/dist/site/index.html'); await p.waitForSelector('.part');
  ok('opens', /^\d+$/.test(await ev(() => APP_VERSION)));
  await p.click('[data-tab="parts"]'); await sleep(200);
  await p.click('.part .name'); await sleep(300);
  await p.setInputFiles('#screen input[data-c="importTake"]', path.join(__dirname, 'piano.wav'));
  await p.waitForFunction(() => PJ.parts[0].takes.length === 1, null, { timeout: 20000 });
  const t0 = Date.now();
  await p.waitForFunction(() => !S.busy && !DET.q.length && PJ.parts[0].notes.raw, null, { timeout: 600000 });
  const n = await ev(() => ({ n: PJ.parts[0].notes.list.length, bpm: PJ.parts[0].notes.fit.bpm, bars: PJ.parts[0].notes.bars, be: tf.getBackend() }));
  ok('detection by itself', n.n > 55 && Math.abs(n.bpm - 100) < 1 && n.bars === 4, JSON.stringify(n) + ' in ' + Math.round((Date.now() - t0) / 1000) + ' s');
  await p.click('[data-a="playTake"]'); await sleep(500);
  ok('take plays', await ev(() => !!AE.pcmPlaying()));
  await p.click('[data-a="playTake"]'); await sleep(200);
  await p.click('[data-a="solo"]'); await p.locator('[data-a="playPart"]').first().click(); await sleep(600);
  ok('loop plays, notes alone', await ev(() => AE.playing() && AE.live().tl.segs[0].kick === 0));
  await p.locator('[data-a="playPart"]').first().click(); await p.click('[data-a="solo"]');
  await p.click('[data-a="more"][data-k="tr"]'); await p.click('[data-a="trans"][data-d="1"]'); await sleep(100);
  ok('transpose', (await ev(() => PJ.parts[0].notes.tr)) === 1);
  await p.click('[data-a="trans"][data-d="-1"]');
  await p.locator('#screenIn .hq[data-k="tempo"]').click(); await sleep(150);
  ok('explanation', (await p.locator('#modal').innerText()).includes('BPM'));
  await p.click('#modal [data-a="closeModal"]');
  await p.click('[data-a="closePart"]'); await sleep(200);
  // export
  await ev(() => { PJ.stage = 4; PJ.song = PJ.song.slice(0, 1); PJ.song[0].bars = 4; save(); });
  await p.click('[data-tab="song"]'); await sleep(200);
  await p.click('[data-a="expWav"]');
  await p.waitForSelector('a[download]', { timeout: 180000 });
  const [d] = await Promise.all([p.waitForEvent('download', { timeout: 30000 }), p.click('a[download]')]);
  ok('export download', /house-track-\d+bpm\.wav/.test(d.suggestedFilename()), d.suggestedFilename());
  await p.click('[data-a="expClose"]');
  // cloud
  await p.click('[data-a="settings"]'); await sleep(150);
  await p.click('[data-a="cloudNow"]');
  await p.waitForFunction(() => !CL.busy && CL.st.last > 0 && CL.st.sent[PJ.parts[0].takes[0].id], null, { timeout: 60000 });
  ok('cloud backup (cross-origin PUT from WebKit)', !(await ev(() => CL.st.err)), await ev(() => CL.st.err));
  ok('no page errors', errs.length === 0, errs.join(' | ').slice(0, 300));
  await p.screenshot({ path: path.join(__dirname, 'shots/webkit-settings.png') });
  await b.close();
  console.log(fails ? 'FAILS: ' + fails : 'FAILS: 0'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('CRASH', e.message.split('\n').slice(0, 3).join(' ')); process.exit(1); });
