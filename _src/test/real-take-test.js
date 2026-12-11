// Her first real project (pulled from the cloud), opened by this version: notes rebuilt on the new grid,
// loop length, the month counter, the tempo card, key matching, and the level of her notes against the drums.
// Her data is not in the repo (the repo is public):  CHEN_FIXTURE=<project.json from tools/cloud.mjs pull> node test/real-take-test.js
const { chromium } = require('playwright');
const fs = require('fs');
const file = process.env.CHEN_FIXTURE;
if (!file || !fs.existsSync(file)) { console.log('skipped: set CHEN_FIXTURE to a pulled project.json'); process.exit(0); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const ok = (name, cond, extra) => { if (!cond) fails++; console.log((cond ? 'ok   ' : 'FAIL ') + name + (extra != null ? '  ' + extra : '')); };
(async () => {
  const pj = JSON.parse(fs.readFileSync(file, 'utf8'));
  delete pj._savedAt; delete pj._app;
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'he-IL' })).newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
  const ev = (f, a) => p.evaluate(f, a);
  await p.goto('http://localhost:8766/dist/site/index.html'); await p.waitForSelector('.part');
  await ev(async (pj) => { await DB.set('kv', 'project', pj); await DB.set('kv', 'seenV', '6'); }, pj);
  await p.reload(); await p.waitForSelector('.part'); await sleep(400);
  const r = await ev(() => { const n = PJ.parts[0].notes; return { v: PJ.v, bars: n.bars, avg: n.fit.avg, e2: n.list.filter((q) => q.p === 40).map((q) => q.b), started: PJ.started, dl: PJ.deadline, days: daysLeft() }; });
  ok('rebuilt on the new grid: 4 bars', r.v === 4 && r.bars === 4, JSON.stringify({ bars: r.bars, avg: r.avg }));
  ok('her left hand sits on the beats', r.e2.filter((b) => b < 16).every((b, i) => b === i), r.e2.join(' '));
  ok('tempo she held is about 102', Math.abs(r.avg - 102) < 1.5);
  ok('the month counts from her first take', r.dl === new Date(r.started + 30 * 864e5).toISOString().slice(0, 10) || r.days >= 29, r.dl + ' ' + r.days + ' days');
  ok('update notice', await ev(() => (document.querySelector('#toast') || {}).textContent || '').then((t) => /עודכנה לגרסה/.test(t)));
  // a second element in G minor: matching the hook (E minor) to it moves +3
  await ev(() => { const h = PJ.parts[0], q = PJ.parts[1]; q.notes = { list: h.notes.list.map((x) => Object.assign({}, x, { p: x.p + 3 })), bars: 4, edited: true }; save(); });
  await p.click('.part .name'); await sleep(300);
  ok('tempo card says 102', (await p.locator('#notesCard').innerText()).includes('102'));
  await p.click('[data-a="more"][data-k="tr"]'); await sleep(150);
  const txt = await p.locator('#notesCard').innerText();
  ok('key of the hook and of the other element', /Em/.test(txt) && /Gm/.test(txt), (txt.match(/הסולם של האלמנט[^.]*/) || [''])[0]);
  ok('match button: +3', (await p.locator('[data-a="trans"][data-d="3"]').count()) === 1);
  await p.click('[data-a="trans"][data-d="3"]'); await sleep(150);
  ok('after matching: same key', (await p.locator('#notesCard').innerText()).includes('כבר באותו סולם'));
  await p.screenshot({ path: __dirname + '/shots/real-01-element.png', fullPage: false });
  await ev(() => document.querySelector('#notesCard').scrollIntoView()); await sleep(100);
  await p.screenshot({ path: __dirname + '/shots/real-02-notes.png' });
  await p.click('[data-a="trans"][data-d="-3"]'); await sleep(100);
  // levels: her notes against the drums, loudest 10% of 50 ms windows
  const lv = await ev(async () => {
    const part = PJ.parts[0], stat = (o) => { const ch = o.ch[0], w = Math.floor(o.sr * 0.05), v = []; for (let i = 0; i + w <= ch.length; i += w) { let s = 0; for (let j = i; j < i + w; j++) s += ch[j] * ch[j]; v.push(10 * Math.log10(s / w + 1e-12)); } v.sort((a, b) => a - b); return v[Math.floor(0.9 * (v.length - 1))]; };
    const keep = PJ.mix, vol = part.vol, out = {};
    AE.setMix(Object.assign({}, keep, { bass: 0 })); part.vol = 0; out.drums = stat(await AE.render(partTL(part), null, true));
    part.vol = vol; AE.setMix(Object.assign({}, keep, { drums: 0, bass: 0 })); out.notes = stat(await AE.render(partTL(part), null, true));
    AE.setMix(keep); return out;
  });
  ok('her notes about 10 dB under the drums (v6: 27 dB)', lv.drums - lv.notes < 11, 'drums ' + lv.drums.toFixed(1) + ' notes ' + lv.notes.toFixed(1));
  ok('no page errors', errs.length === 0, errs.join(' | '));
  await b.close();
  console.log(fails ? 'FAILS: ' + fails : 'FAILS: 0'); process.exit(fails ? 1 : 0);
})();
