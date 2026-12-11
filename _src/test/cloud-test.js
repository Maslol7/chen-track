// Cloud backup and record of use, against the local database stand-in (test/rtdb-mock.js on port 8767,
// a different origin, so the browser does real cross-origin requests as with Firebase).
// Phone A: backup starts by itself; records, gets notes, edits, plays chord buttons, sends a message, exports.
// Phone B: has its own code; turned off it stays off after a reload; then brings back phone A's song with A's code.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const { execFileSync } = require('child_process');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const DBURL = 'http://localhost:8767';
let fails = 0;
const ok = (name, cond, extra) => { if (!cond) fails++; console.log((cond ? 'ok   ' : 'FAIL ') + name + (extra != null ? '  ' + extra : '')); };
const dump = async () => (await fetch(DBURL + '/__dump')).json();

(async () => {
  await fetch(DBURL + '/__reset');
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required',
    '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-audio-capture=' + path.join(__dirname, 'piano.wav') + '%noloop'] });
  const phone = async () => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'he-IL', acceptDownloads: true });
    await ctx.addInitScript((u) => localStorage.setItem('cloud-test-url', u), DBURL);
    const p = await ctx.newPage();
    p.errs = [];
    p.on('console', (m) => { if (m.type() === 'error' && !/favicon/.test(m.text())) { p.errs.push(m.text()); console.log('[console.error]', m.text().slice(0, 300)); } });
    p.on('pageerror', (e) => { p.errs.push(String(e)); console.log('[pageerror]', String(e.stack || e).slice(0, 700)); });
    await p.goto('http://localhost:8766/dist/site/index.html');
    await p.waitForSelector('.part'); await sleep(500);
    return p;
  };

  // ---- phone A ----
  const p = await phone(), ev = (f, a) => p.evaluate(f, a);
  await sleep(1500);
  ok('nothing before the first tap (a robot that opens the page leaves no folder)', (await ev(() => CL.st.on)) === null && JSON.stringify(await dump()) === '{}');
  await p.click('[data-tab="parts"]'); await sleep(300);
  ok('on after the first tap, no question on the home screen', (await ev(() => CL.st.on)) === true && (await p.locator('[data-a="cloudYes"]').count()) === 0);
  const code = await ev(() => CL.st.code);
  ok('own code of 24 characters', /^[a-z0-9]{24}$/.test(code), code);
  await p.waitForFunction(() => CL.st.last > 0, null, { timeout: 15000 });
  let db = await dump();
  const f0 = db['chen-house'] && db['chen-house'][code];
  ok('first sync by itself: project, day snapshot, info, log', !!(f0 && f0.project && f0.info && f0.log && f0.snap));
  ok('info tells the phones apart', f0 && f0.info.song === 'הטראק של חן' && f0.info.stage === 1 && f0.info.takes === 0 && /Chrome/.test(f0.info.ua), f0 && JSON.stringify(f0.info).slice(0, 120));

  await p.click('.part .name'); await sleep(300);
  await p.click('[data-a="rec"]'); await sleep(12500); await p.click('[data-a="rec"]'); await sleep(1000);
  await p.waitForFunction(() => !S.busy && !DET.q.length && PJ.parts[0].notes.raw, null, { timeout: 240000 });
  const n0 = await ev(() => PJ.parts[0].notes.list.length);
  await ev(() => document.querySelector('#roll').scrollIntoView({ block: 'center' })); await sleep(200);
  const box = await p.locator('#rollCv').boundingBox();
  await p.touchscreen.tap(box.x + 8, box.y + box.height - 30); await sleep(150);   // adds a note
  await p.click('[data-a="note"][data-k="up"]'); await p.click('[data-a="note"][data-k="long"]'); await p.click('[data-a="noteDone"]');
  // delete one detected note through the editor: select it, then the trash button
  await ev(() => { const p0 = PJ.parts[0], q = p0.notes.list.find((x) => x.b >= 2); S.sel = q; renderNoteBar(); });
  await p.click('[data-a="note"][data-k="del"]'); await sleep(100);
  ok('edits made', (await ev(() => PJ.parts[0].notes.list.length)) === n0 && (await ev(() => PJ.parts[0].notes.edited)));
  // chord buttons (stage 2 tools): count touches
  await ev(() => { PJ.stage = 4; save(); render(); });
  await p.click('[data-a="mode"][data-m="pads"]'); await sleep(150);
  for (let i = 0; i < 3; i++) { const el = p.locator('.pad').first(); await el.dispatchEvent('pointerdown', { pointerId: 7, bubbles: true, cancelable: true }); await sleep(80); await el.dispatchEvent('pointerup', { pointerId: 7, bubbles: true }); }
  // a slider
  await p.click('[data-a="more"][data-k="tone"]'); await sleep(100);
  await ev(() => { const el = $('#cut'); el.value = 0.4; el.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(1400);
  // a message from the element screen
  await p.click('#screenIn [data-a="fbOpen"]'); await sleep(150);
  ok('message box opens over the element screen', await p.locator('#fbText').isVisible());
  await p.fill('#fbText', 'התו השלישי יצא אוקטבה גבוה מדי');
  await p.screenshot({ path: path.join(__dirname, 'shots/cloud-02-message.png') });
  await p.click('[data-a="fbSend"]'); await sleep(300);
  await p.click('[data-a="closePart"]');
  // export (stage 4)
  await p.click('[data-tab="song"]'); await sleep(200);
  await ev(() => { PJ.song = PJ.song.slice(0, 1); PJ.song[0].bars = 4; save(); render(); });
  await p.click('[data-a="expWav"]');
  await p.waitForSelector('a[download]', { timeout: 120000 });
  await p.click('[data-a="expClose"]');
  // settings: status and code
  await p.click('[data-a="settings"]'); await sleep(200);
  await p.click('[data-a="cloudNow"]');
  await p.waitForFunction(() => !CL.busy && CL.st.sent[PJ.parts[0].takes[0].id], null, { timeout: 60000 });
  await sleep(300);
  ok('settings show the code', (await p.locator('#modal').innerText()).replace(/ /g, '').includes(code));
  await p.screenshot({ path: path.join(__dirname, 'shots/cloud-03-settings.png') });
  ok('no page errors on phone A', p.errs.length === 0, p.errs.join(' | ').slice(0, 300));

  db = (await dump())['chen-house'][code];
  const pj = JSON.parse(db.project.json), take = pj.parts[0].takes[0], meta = db.takes[take.id];
  ok('project in the cloud has her edited notes', pj.parts[0].notes.edited && pj.parts[0].notes.list.length === n0 && pj.parts[0].notes.raw.length > 50);
  const wav = Buffer.concat(Object.keys(db.audio[take.id]).sort((a, c) => a - c).map((k) => Buffer.from(db.audio[take.id][k], 'base64')));
  ok('recording in the cloud: complete WAV at 22050 Hz', meta && meta.sr === 22050 && wav.length === meta.bytes && wav.readUInt32LE(24) === 22050 && Math.abs((wav.length - 44) / 2 / 22050 - take.dur) < 0.05, meta && (meta.chunks + ' parts, ' + meta.bytes + ' bytes, ' + take.dur.toFixed(1) + ' s'));
  const log = Object.keys(db.log).sort().flatMap((k) => JSON.parse(db.log[k]));
  const types = {}; for (const e of log) types[e[1]] = (types[e[1]] || 0) + 1;
  const acts = log.filter((e) => e[1] === 'a').map((e) => e[2].n);
  ok('log: start, actions, take, detection, roll edit, touches, slider, message, export', ['open', 'a', 'take', 'tr', 'ed', 'hits', 'i', 'msg', 'exp'].every((t) => types[t]), JSON.stringify(types));
  ok('log: the buttons she pressed', ['rec', 'note', 'mode', 'fbSend', 'expWav'].every((n) => acts.includes(n)));
  const msg = log.find((e) => e[1] === 'msg')[2];
  ok('message has its screen', msg.text.includes('אוקטבה') && msg.ctx.part === pj.parts[0].id && msg.ctx.recent.length > 3);
  const tr = log.find((e) => e[1] === 'tr')[2];
  ok('detection event', tr.n > 50 && Math.abs(tr.bpm - 100) < 1 && tr.ms > 0, JSON.stringify(tr));

  // ---- phone B: own code, off stays off, then restore with phone A's code ----
  const q = await phone(), evq = (f, a) => q.evaluate(f, a);
  await q.click('[data-tab="parts"]'); await sleep(300);
  const codeB = await evq(() => CL.st.code);
  ok('second phone: its own code', /^[a-z0-9]{24}$/.test(codeB) && codeB !== code);
  await q.waitForFunction(() => CL.st.last > 0, null, { timeout: 15000 });
  await evq(() => { CL.st.on = false; CL.st.offAt = 0; stSave(); }); await sleep(300);   // what "לא עכשיו" on the v5 card left
  await q.reload(); await q.waitForSelector('.part'); await sleep(500);
  ok('v5 "not now" becomes on, same code', (await evq(() => CL.st.on)) === true && (await evq(() => CL.st.code)) === codeB);
  await q.click('[data-a="settings"]'); await sleep(150);
  await q.click('[data-a="cloudOff"]'); await sleep(1200);
  await q.reload(); await q.waitForSelector('.part'); await sleep(500);
  ok('turned off: stays off after a reload', (await evq(() => CL.st.on)) === false && (await evq(() => CL.st.code)) === codeB);
  await evq(() => track('a', { n: 'test' }));
  ok('off: nothing recorded', (await evq(() => CL.q.length)) === 0);
  await q.click('[data-a="settings"]'); await sleep(150);
  await q.click('[data-a="clRestore"]'); await sleep(100);
  await q.fill('[data-i="clCode"]', code.slice(0, 8) + ' ' + code.slice(8).toUpperCase());
  await q.click('[data-a="cloudRestore"]'); await sleep(100);
  ok('restore asks to confirm', (await q.locator('[data-a="cloudRestore"]').innerText()).includes('בטוח'));
  await q.screenshot({ path: path.join(__dirname, 'shots/cloud-04-restore.png') });
  await q.click('[data-a="cloudRestore"]');
  await q.waitForFunction(() => S.modal === null, null, { timeout: 60000 }); await sleep(300);
  const r = await evq(async () => { const p0 = PJ.parts[0], ab = await DB.get('audio', p0.takes[0].id); return { n: p0.notes.list.length, takes: p0.takes.length, bytes: ab ? ab.byteLength : 0, on: CL.st.on, code: CL.st.code }; });
  ok('restored: notes, takes, recording, same code, backup on', r.n === n0 && r.takes === 1 && r.bytes === meta.bytes && r.on === true && r.code === code, JSON.stringify(r));
  await q.click('.part .name'); await sleep(300);
  await q.click('[data-a="playTake"]'); await sleep(600);
  ok('restored recording plays', await evq(() => isPlaying('take', PJ.parts[0].takes[0].id)));
  ok('no page errors on phone B', q.errs.length === 0, q.errs.join(' | ').slice(0, 300));

  // ---- the tool that reads it ----
  const out = path.join(__dirname, 'shots/cloud-pull');
  fs.rmSync(out, { recursive: true, force: true });
  const pulled = execFileSync('node', [path.join(__dirname, '../tools/cloud.mjs'), 'pull', DBURL, code, out]).toString();
  const rep = execFileSync('node', [path.join(__dirname, '../tools/cloud.mjs'), 'report', out]).toString();
  console.log(pulled.trim());
  ok('pull: recording file', fs.existsSync(path.join(out, 'takes', take.id + '.wav')) && fs.statSync(path.join(out, 'takes', take.id + '.wav')).size === meta.bytes);
  ok('report: edits against the detection', /precision [01]\.\d\d/.test(rep) && /deleted 1, added 1/.test(rep) && /octave fixed|pitch fixed/.test(rep), (rep.match(/- .*detected.*\n.*precision.*/) || [''])[0].replace(/\n/g, ' / '));
  ok('report: the message', rep.includes('אוקטבה'));
  console.log('\n' + rep.split('\n').slice(0, 60).join('\n'));

  // ---- off ----
  await p.click('[data-a="cloudOff"]'); await sleep(1500);
  ok('off: nothing more is recorded', (await ev(() => { track('a', { n: 'x' }); return CL.st.on === false && CL.q.length === 0; })));
  await b.close();
  console.log(fails ? 'FAILS: ' + fails : 'FAILS: 0');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('CRASH', e); process.exit(1); });
