// Random use: taps on any visible button, moves sliders, records, imports, plays, edits, for many steps.
// After every step it checks that there is no page error and that the project still makes sense.
//   node test/monkey-test.js [steps] [seed] [chromium|webkit]
const pw = require('playwright');
const path = require('path');
const STEPS = +(process.argv[2] || 300), SEED = +(process.argv[3] || 7), ENGINE = process.argv[4] || 'chromium';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let seed = SEED;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const pick = (a) => a[Math.floor(rnd() * a.length)];
// never: start over, restore files, cloud restore, export (slow), backup download
const SKIP = new Set(['reset', 'cloudRestore', 'backup', 'expWav', 'shareFile', 'expMidi', 'cloudOff', 'clRestore']);

(async () => {
  const opts = ENGINE === 'webkit' ? {} : { executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required',
    '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-audio-capture=' + path.join(__dirname, 'piano.wav') + '%noloop'] };
  const b = await pw[ENGINE].launch(opts);
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, locale: 'he-IL', acceptDownloads: true });
  await ctx.addInitScript((u) => localStorage.setItem('cloud-test-url', u), 'http://localhost:8767');
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e.stack || e).slice(0, 400)));
  p.on('dialog', (d) => d.dismiss());
  await p.goto('http://localhost:8766/dist/site/index.html'); await p.waitForSelector('.part');
  const check = () => p.evaluate(() => {
    const bad = [];
    const num = (x) => typeof x === 'number' && isFinite(x);
    if (!(PJ.bpm >= 80 && PJ.bpm <= 140)) bad.push('bpm ' + PJ.bpm);
    if (!(PJ.stage >= 1 && PJ.stage <= 4)) bad.push('stage ' + PJ.stage);
    if (!/^\d{4}-\d\d-\d\d$/.test(PJ.deadline)) bad.push('deadline ' + PJ.deadline);
    for (const q of PJ.parts) {
      if (q.chosen && !q.takes.some((t) => t.id === q.chosen)) bad.push(q.name + ': star on a missing take');
      const n = q.notes;
      if (n) {
        if (n.list && ![1, 2, 4, 8, 16].includes(n.bars)) bad.push(q.name + ': bars ' + n.bars);
        for (const x of n.list || []) if (!(num(x.b) && x.b >= 0 && num(x.l) && x.l > 0 && Number.isInteger(x.p) && x.p >= 0 && x.p <= 127)) { bad.push(q.name + ': bad note ' + JSON.stringify(x)); break; }
        if (n.fit && !(num(n.fit.bpm) && num(n.fit.off))) bad.push(q.name + ': bad fit');
      }
      if (!(q.vol > 0 && q.vol <= 2)) bad.push(q.name + ': vol ' + q.vol);
      for (const x of (q.bass && q.bass.custom) || []) if (!(num(x.b) && num(x.l) && Number.isInteger(x.p))) { bad.push(q.name + ': bad bass note'); break; }
    }
    for (const s of PJ.song) { if (!(s.bars > 0)) bad.push('section bars ' + s.bars); for (const id of s.parts) if (!PJ.parts.some((q) => q.id === id)) bad.push('section has a missing element'); }
    if (/NaN|Infinity/.test(JSON.stringify(PJ, (k, v) => (typeof v === 'number' && !isFinite(v) ? 'NaN' : v)))) bad.push('NaN in project');
    if (S.part && !PJ.parts.some((q) => q.id === S.part)) bad.push('screen of a missing element');
    return bad;
  });
  const log = [];
  for (let i = 0; i < STEPS; i++) {
    let act = '';
    try {
      const r = rnd();
      if (r < 0.78) {
        // a visible button with an action (in the top layer: modal, then screen, then page)
        const els = await p.evaluate(() => {
          const top = !document.querySelector('#modal').hidden ? '#modal' : !document.querySelector('#screen').hidden ? '#screen' : 'body';
          const out = [];
          document.querySelectorAll(top + ' [data-a]').forEach((el, k) => {
            const rc = el.getBoundingClientRect();
            if (rc.width > 4 && rc.height > 4 && !el.disabled && el.tagName !== 'CANVAS') out.push({ k, a: el.dataset.a, top });
          });
          return out;
        });
        const cand = els.filter((e) => !SKIP.has(e.a));
        if (!cand.length) continue;
        const e = pick(cand);
        act = 'tap ' + e.a;
        await p.evaluate(({ k, top }) => { const el = document.querySelectorAll(top + ' [data-a]')[k]; el.scrollIntoView({ block: 'center' }); }, e);
        await p.evaluate(({ k, top }) => document.querySelectorAll(top + ' [data-a]')[k].click(), e);
        if (e.a === 'rec') await sleep(rnd() < 0.5 ? 2500 : 300);
      } else if (r < 0.86) {
        // a slider
        const n = await p.evaluate(() => [...document.querySelectorAll('input[type=range]')].filter((x) => x.getBoundingClientRect().width > 0).length);
        if (!n) continue;
        const k = Math.floor(rnd() * n), v = rnd();
        act = 'slider ' + k;
        await p.evaluate(([k, v]) => { const x = [...document.querySelectorAll('input[type=range]')].filter((y) => y.getBoundingClientRect().width > 0)[k]; x.value = +x.min + (x.max - x.min) * v; x.dispatchEvent(new Event('input', { bubbles: true })); x.dispatchEvent(new Event('change', { bubbles: true })); }, [k, v]);
      } else if (r < 0.92) {
        // a tap in the piano roll
        const box = await p.locator('#rollCv').boundingBox().catch(() => null);
        if (!box) continue;
        act = 'roll tap';
        await p.evaluate(() => document.querySelector('#rollCv').scrollIntoView({ block: 'center' }));
        const bb = await p.locator('#rollCv').boundingBox();
        await p.mouse.click(bb.x + rnd() * Math.min(bb.width, 380), bb.y + rnd() * bb.height);
      } else if (r < 0.95) {
        // a chord button or a key
        const has = await p.locator('#screen .pad, #screen [data-key]').count();
        if (!has) continue;
        act = 'play a pad/key';
        const el = p.locator('#screen .pad, #screen [data-key]').nth(Math.floor(rnd() * has));
        await el.dispatchEvent('pointerdown', { pointerId: 3, bubbles: true, cancelable: true }); await sleep(60); await el.dispatchEvent('pointerup', { pointerId: 3, bubbles: true });
      } else if (r < 0.97) {
        act = 'import a file';
        const inp = p.locator('#screen input[data-c="importTake"]');
        if (await inp.count()) await inp.setInputFiles(path.join(__dirname, 'piano.wav'));
      } else if (r < 0.985) {
        act = 'background and back';
        await p.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
        await sleep(1700);
        await p.evaluate(() => { Object.defineProperty(document, 'hidden', { value: false, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
      } else {
        act = 'reload';
        await p.reload(); await p.waitForSelector('.part');
      }
      await sleep(60 + rnd() * 150);
    } catch (e) { log.push(i + ' ' + act + ' threw: ' + String(e.message).split('\n')[0]); }
    const bad = await check().catch((e) => ['check failed: ' + e.message]);
    log.push(i + ' ' + act);
    if (errs.length || bad.length) {
      console.log('STOP at step', i, act, '\n  errors:', errs.join('\n  '), '\n  bad:', bad.join(' | '));
      console.log('last steps:\n  ' + log.slice(-12).join('\n  '));
      await p.screenshot({ path: path.join(__dirname, 'shots/monkey-fail.png') });
      await b.close(); process.exit(1);
    }
  }
  // let the detection queue finish, then check again
  await p.waitForFunction(() => !S.busy && !DET.q.length, null, { timeout: 300000 }).catch(() => log.push('detection did not finish'));
  const bad = await check();
  const sum = await p.evaluate(() => ({ stage: PJ.stage, parts: PJ.parts.map((q) => q.name + ':' + q.takes.length + 't/' + ((q.notes && q.notes.list) || []).length + 'n/' + ((q.notes && q.notes.bars) || 0) + 'b'), song: PJ.song.length }));
  console.log(ENGINE, 'seed', SEED, 'steps', STEPS, 'errors', errs.length, 'bad', bad.length ? bad.join(' | ') : 0, JSON.stringify(sum));
  const thrown = log.filter((l) => /threw/.test(l));
  if (thrown.length) console.log('steps that threw in the test (not the app):', thrown.slice(0, 5).join(' / '));
  await b.close();
  process.exit(errs.length || bad.length ? 1 : 0);
})();
