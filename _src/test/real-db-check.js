// One run against the real Firebase database (not the stand-in): a phone starts to back up by itself, records a short take,
// gets notes, sends a message; a second phone restores with the code; the pull tool reads it back.
// Then the test folders are deleted from the database.
//   node test/real-db-check.js            (needs test/serve.js on 8766 and dist/site built with src/cloud.json)
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const { execFileSync } = require('child_process');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const DB = JSON.parse(fs.readFileSync(path.join(__dirname, '../src/cloud.json'), 'utf8')).url;
let fails = 0, code = '', codeB = '';
const ok = (name, cond, extra) => { if (!cond) fails++; console.log((cond ? 'ok   ' : 'FAIL ') + name + (extra != null ? '  ' + extra : '')); };

(async () => {
  const px = process.env.HTTPS_PROXY || process.env.https_proxy;
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', proxy: px ? { server: px, bypass: 'localhost,127.0.0.1' } : undefined,
    args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream',
      '--use-file-for-fake-audio-capture=' + path.join(__dirname, 'piano.wav') + '%noloop'] });
  const phone = async () => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'he-IL', ignoreHTTPSErrors: true });
    await ctx.addInitScript(() => localStorage.setItem('cloud-test-url', 'real'));
    const p = await ctx.newPage();
    p.errs = [];
    p.on('pageerror', (e) => p.errs.push(String(e)));
    p.on('requestfailed', (r) => { if (r.url().includes('firebasedatabase')) p.errs.push('REQFAIL ' + r.method() + ' ' + r.url().split('/chen-house/')[1] + ' ' + (r.failure() || {}).errorText); });
    await p.goto('http://localhost:8766/dist/site/index.html');
    await p.waitForSelector('.part'); await sleep(400);
    return p;
  };
  try {
    const p = await phone(), ev = (f) => p.evaluate(f);
    ok('the build points at the real database', (await ev(() => CLOUD_URL)) === DB, DB);
    await p.click('[data-tab="parts"]'); await sleep(300);
    code = await ev(() => CL.st.code);
    await p.waitForFunction(() => CL.st.last > 0 || CL.st.err, null, { timeout: 20000 });
    ok('first sync to Firebase', !(await ev(() => CL.st.err)) && (await ev(() => CL.st.last)) > 0, (await ev(() => CL.st.err)) || code);
    await p.click('.part .name'); await sleep(300);
    await p.click('[data-a="rec"]'); await sleep(12500); await p.click('[data-a="rec"]'); await sleep(800);
    await p.waitForFunction(() => !S.busy && !DET.q.length && PJ.parts[0].notes.raw, null, { timeout: 240000 });
    await p.click('#screenIn [data-a="fbOpen"]'); await sleep(150);
    await p.fill('#fbText', 'בדיקה מול Firebase');
    await p.click('[data-a="fbSend"]'); await sleep(200);
    await ev(() => cloudSync());
    await p.waitForFunction(() => !CL.busy && CL.st.sent[PJ.parts[0].takes[0].id], null, { timeout: 90000 });
    ok('take, song and log sent', !(await ev(() => CL.st.err)), await ev(() => JSON.stringify({ sent: Object.keys(CL.st.sent).length, q: CL.q.length, err: CL.st.err })));
    ok('no errors on phone A', p.errs.length === 0, p.errs.join(' | ').slice(0, 400));

    const q = await phone();
    await q.click('[data-tab="parts"]'); await sleep(300);
    codeB = await q.evaluate(() => CL.st.code);
    await q.click('[data-a="settings"]'); await q.click('[data-a="clRestore"]');
    await q.fill('[data-i="clCode"]', code);
    await q.click('[data-a="cloudRestore"]'); await q.click('[data-a="cloudRestore"]');
    await q.waitForFunction(() => S.modal === null, null, { timeout: 90000 }); await sleep(300);
    const r = await q.evaluate(async () => { const p0 = PJ.parts[0], ab = await DB.get('audio', p0.takes[0].id); return { n: p0.notes.list.length, bytes: ab ? ab.byteLength : 0 }; });
    const n = await ev(() => PJ.parts[0].notes.list.length);
    ok('restore from Firebase on a second phone', r.n === n && r.bytes > 400000, JSON.stringify(r));
    ok('no errors on phone B', q.errs.length === 0, q.errs.join(' | ').slice(0, 400));

    const out = '/tmp/real-pull';
    fs.rmSync(out, { recursive: true, force: true });
    console.log(execFileSync('node', [path.join(__dirname, '../tools/cloud.mjs'), 'pull', DB, code, out]).toString().trim());
    const rep = execFileSync('node', [path.join(__dirname, '../tools/cloud.mjs'), 'report', out]).toString();
    ok('pull and report from Firebase', /detected \d+, now \d+/.test(rep) && rep.includes('בדיקה מול Firebase'), (rep.match(/detected.*/) || [''])[0]);
  } catch (e) { fails++; console.log('CRASH', e.message.slice(0, 500)); }
  await b.close(); // first, so a page going to the background cannot write the folders back
  for (const c of [code, codeB].filter(Boolean)) {
    execFileSync('curl', ['-sS', '-X', 'DELETE', DB + '/chen-house/' + c + '.json']);
    const left = execFileSync('curl', ['-sS', DB + '/chen-house/' + c + '.json']).toString().trim();
    ok('test folder ' + c.slice(0, 4) + ' deleted from the database', left === 'null', left.slice(0, 60));
  }
  console.log(fails ? 'FAILS: ' + fails : 'FAILS: 0');
  process.exit(fails ? 1 : 0);
})();
