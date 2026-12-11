// Full flow of version 2 on the site build: stage 1 to stage 4 with a fake microphone.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const shots = path.join(__dirname, 'shots');
fs.mkdirSync(shots, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const ok = (name, cond, extra) => { if (!cond) fails++; console.log((cond ? 'ok   ' : 'FAIL ') + name + (extra != null ? '  ' + extra : '')); };
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required',
    '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-audio-capture=' + path.join(__dirname, 'piano.wav') + '%noloop'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'he-IL', acceptDownloads: true });
  const p = await ctx.newPage();
  const errs = [];
  p.on('console', (m) => { if (m.type() === 'error' && !/favicon/.test(m.text())) { errs.push(m.text()); console.log('[console.error]', m.text().slice(0, 300)); } });
  p.on('pageerror', (e) => { errs.push(String(e)); console.log('[pageerror]', String(e.stack || e).slice(0, 700)); });
  const ev = (f, a) => p.evaluate(f, a);
  const shot = (n) => p.screenshot({ path: shots + '/' + n + '.png' });
  const lessons = async (ids) => { for (const id of ids) { await p.click('[data-tab="learn"]'); await p.click(`[data-a="openLesson"][data-id="${id}"]`); await sleep(120); if (id !== 'finish') { await p.click('[data-a="playLesson"]'); await sleep(500); ok('lesson ' + id + ' plays', await ev(() => AE.playing())); } await p.click('[data-a="lessonDone"]'); await sleep(80); if (await p.locator('[data-a="closeLesson"]').count()) await p.click('[data-a="closeLesson"]'); } };
  const tick = async (id) => { await p.click('[data-tab="plan"]'); await p.click(`[data-a="task"][data-id="${id}"]`); await sleep(100); };
  const pd = async (sel, hold) => { const el = p.locator(sel).first(); await el.dispatchEvent('pointerdown', { pointerId: 7, bubbles: true, cancelable: true }); await sleep(hold || 120); await el.dispatchEvent('pointerup', { pointerId: 7, bubbles: true }); };

  await p.goto('http://localhost:8766/dist/site/index.html');
  await p.waitForSelector('.part'); await sleep(700);
  ok('tests never touch the real database', (await ev(() => CLOUD_URL)) === '' && (await ev(() => CL.st.on)) === null);
  await shot('v2-01-home');
  ok('starts at stage 1', (await ev(() => PJ.stage)) === 1);
  await p.click('[data-a="playPartHome"]'); await sleep(1200);
  ok('example plays', await ev(() => AE.playing()));
  await p.click('[data-a="playPartHome"]');

  // ---- stage 1: record, notes ----
  await p.click('.part .name'); await sleep(300);
  ok('stage 1 hides stage 2 tools', (await p.locator('[data-a="mode"],[data-a="bassPat"],[data-a="with"],[data-a="fx"]').count()) === 0);
  await p.click('[data-a="rec"]'); await sleep(12500); await p.click('[data-a="rec"]'); await sleep(1000);
  ok('take saved', (await ev(() => PJ.parts[0].takes.length)) === 1);
  ok('detection starts by itself', await ev(() => !!(S.busy || DET.q.length)));
  // a second tap while the take loads must not stop it
  const tk = await ev(() => PJ.parts[0].takes[0].id);
  await ev((id) => { ACT.playTake({ dataset: { id } }); ACT.playTake({ dataset: { id } }); }, tk); await sleep(400);
  ok('take plays after recording, double tap safe', await ev((id) => isPlaying('take', id), tk));
  await ev(() => AE.stop());
  await p.waitForFunction(() => !S.busy && !DET.q.length && PJ.parts[0].notes.raw, null, { timeout: 240000 });
  const info = await ev(() => { const n = PJ.parts[0].notes; return { n: n.list.length, bpm: n.fit.bpm, avg: n.fit.avg, bars: n.bars }; });
  ok('notes from the take', info.n > 55 && Math.abs(info.bpm - 100) < 0.6 && Math.abs(info.avg - 100) < 1 && info.bars === 4, JSON.stringify(info));
  // explanations: a "?" opens one, and the Learn tab has all of them
  const nq = await p.locator('#screenIn .hq').count();
  await p.locator('#screenIn .hq[data-k="tempo"]').click(); await sleep(150);
  ok('explanation opens', nq >= 4 && (await p.locator('#modal').innerText()).includes('BPM הוא מספר הפעמות'), nq + ' buttons on the element screen');
  await p.click('#modal [data-a="closeModal"]'); await sleep(100);
  ok('version shown', (await p.locator('#screenIn').innerText()).length > 0 && (await ev(() => document.body.innerText.includes('גרסה ' + APP_VERSION))));
  ok('no message link without a cloud', (await p.locator('[data-a="fbOpen"]').count()) === 0);
  // the tempo: hers or the song's
  ok('tempo card', (await p.locator('[data-a="songBpm"]').count()) >= 2 && (await p.locator('#notesCard').innerText()).includes('ניגנת בערך'));
  await p.click('[data-a="songBpm"][data-v="100"]'); await sleep(100);
  ok('song tempo set to hers', (await ev(() => PJ.bpm)) === 100);
  await p.click('[data-a="songBpm"][data-v="124"]'); await sleep(100);
  // transposition
  await p.click('[data-a="more"][data-k="tr"]'); await sleep(100);
  const p0 = await ev(() => PJ.parts[0].notes.list.map((q) => q.p).join(','));
  await p.click('[data-a="trans"][data-d="1"]'); await sleep(100);
  const p1 = await ev(() => PJ.parts[0].notes.list.map((q) => q.p - 1).join(','));
  ok('transpose up a semitone', p1 === p0 && (await ev(() => PJ.parts[0].notes.tr)) === 1);
  await p.click('[data-a="trans"][data-d="-1"]'); await sleep(100);
  ok('back to the original', (await ev(() => PJ.parts[0].notes.list.map((q) => q.p).join(','))) === p0 && !(await ev(() => PJ.parts[0].notes.tr)));
  await p.click('[data-a="more"][data-k="tr"]'); await sleep(100);
  // notes alone, without the beat
  await p.click('[data-a="solo"]'); await sleep(100);
  await p.click('[data-a="playPart"]'); await sleep(500);
  ok('notes alone: no drums', await ev(() => { const L = AE.live(); return !!(S.solo && L && L.tl.segs[0].kick === 0 && L.tl.segs[0].hat === 0); }));
  await p.click('[data-a="playPart"]'); await p.click('[data-a="solo"]'); await sleep(100);
  // loop doubling, with undo
  const b0 = await ev(() => PJ.parts[0].notes.bars), nl0 = await ev(() => PJ.parts[0].notes.list.filter((q) => q.b < PJ.parts[0].notes.bars * 4).length);
  await p.click('[data-a="dupLoop"]'); await sleep(100);
  ok('loop doubled', await ev(([b, n]) => PJ.parts[0].notes.bars === b * 2 && PJ.parts[0].notes.list.length === n * 2, [b0, nl0]));
  await p.click('[data-a="undo"]'); await sleep(100);
  ok('undo the doubling', await ev((b) => PJ.parts[0].notes.bars === b, b0));
  ok('the month starts at the first take', await ev(() => PJ.started > 0 && daysLeft() === 30));
  await ev(() => document.querySelector('#roll').scrollIntoView({ block: 'center' })); await sleep(200);
  const box = await p.locator('#rollCv').boundingBox();
  const n0 = await ev(() => PJ.parts[0].notes.list.length);
  await p.touchscreen.tap(box.x + 8, box.y + box.height - 30); await sleep(150);
  ok('tap adds a note', (await ev(() => PJ.parts[0].notes.list.length)) === n0 + 1);
  await p.click('[data-a="note"][data-k="up"]'); await p.click('[data-a="noteDone"]');
  await p.click('[data-a="undo"]'); await p.click('[data-a="undo"]'); await sleep(100);
  ok('undo restores the notes', (await ev(() => PJ.parts[0].notes.list.length)) === n0);
  await p.click('[data-a="closePart"]');
  await lessons(['beat', 'grid', 'sound']);
  ok('still stage 1 before the manual task', (await ev(() => PJ.stage)) === 1);
  await tick('s13');
  ok('stage 2 opens', (await ev(() => PJ.stage)) === 2);
  await p.click('[data-tab="parts"]'); await sleep(200);
  await shot('v2-02-stage2');

  // ---- stage 2: bass, chord buttons, keyboard, play together ----
  await p.click('.part .name'); await sleep(300);
  ok('stage 2 tools are there', (await p.locator('[data-a="mode"]').count()) === 3 && (await p.locator('[data-a="bassPat"]').count()) === 3);
  await p.click('[data-a="bassPat"][data-k="oct"]');
  ok('bass pattern set', await ev(() => PJ.parts[0].bass.pat === 'oct' && bassOf(PJ.parts[0]).some((n) => n.p > 44)));
  await p.click('[data-a="editBass"]'); await sleep(200);
  await shot('v2-03-bass-roll');
  const bb = await p.locator('#rollCv').boundingBox();
  await p.touchscreen.tap(bb.x + 40, bb.y + 20); await sleep(150);
  ok('bass edit makes her own bass line', await ev(() => !!PJ.parts[0].bass.custom));
  await p.click('[data-a="noteDone"]').catch(() => {});
  await ev(() => document.querySelectorAll('.step')[2].scrollIntoView()); await sleep(100);
  await p.click('[data-a="bassAuto"]');
  ok('back to a pattern', await ev(() => !PJ.parts[0].bass.custom));
  // chord buttons with loop recording
  await p.click('[data-a="layer"][data-l="notes"]');
  await p.click('[data-a="mode"][data-m="pads"]'); await sleep(150);
  const pads = await p.locator('.pad').count();
  ok('chord buttons from her chords', pads >= 2, pads + ' buttons: ' + (await ev(() => S._chords.map((c) => c.name).join(' '))));
  await p.click('[data-a="clearNotes"]');
  await p.click('[data-a="recLoop"]'); await sleep(900);
  ok('loop recording runs', await ev(() => AE.playing() && S.recLoop));
  for (let i = 0; i < 4; i++) { await pd('.pad >> nth=' + (i % pads), 150); await sleep(380); }
  await sleep(300);
  const rec = await ev(() => ({ n: PJ.parts[0].notes.list.length, grid: PJ.parts[0].notes.list.every((q) => Math.abs(q.b * 4 - Math.round(q.b * 4)) < 1e-6), steps: Array.from(new Set(PJ.parts[0].notes.list.map((q) => q.b))).length }));
  ok('pad hits are written on the grid', rec.n >= 6 && rec.grid && rec.steps >= 3, JSON.stringify(rec));
  await ev(() => document.querySelector('#roll').scrollIntoView({ block: 'start' })); await sleep(150);
  await shot('v2-04-pads');
  await p.click('[data-a="mode"][data-m="keys"]'); await sleep(150);
  const before = await ev(() => PJ.parts[0].notes.list.length);
  await pd('.wk >> nth=4', 200); await sleep(300); await pd('.bk >> nth=1', 100); await sleep(400);
  ok('keyboard notes are written', (await ev(() => PJ.parts[0].notes.list.length)) >= before + 2);
  await ev(() => document.querySelector('#kb').scrollIntoView({ block: 'center' })); await sleep(150);
  await shot('v2-05-keys');
  await p.click('[data-a="playPart"] >> nth=0'); await sleep(200);
  ok('stop clears recording mode', await ev(() => !AE.playing() && !S.recLoop));
  await p.click('[data-a="closePart"]');
  // a melody played on the screen only
  await p.click('[data-a="addPart"][data-name="מלודיה"]'); await sleep(200);
  await p.click('[data-a="playHere"]'); await sleep(200);
  ok('melody element starts with the keyboard', await ev(() => S.mode === 'keys' && PJ.parts[3].role === 'melody'));
  await p.click('[data-a="recLoop"]'); await sleep(700);
  for (const k of [0, 2, 4, 6]) { await pd('.wk >> nth=' + k, 140); await sleep(330); }
  await sleep(300);
  ok('melody has notes', (await ev(() => PJ.parts[3].notes.list.length)) >= 3, String(await ev(() => PJ.parts[3].notes.list.length)));
  await p.click('[data-a="playPart"] >> nth=0'); await sleep(150);
  await ev(() => document.querySelectorAll('.step')[2].scrollIntoView()); await sleep(100);
  await p.click('[data-a="with"] >> nth=0'); await sleep(100);
  await p.click('.card [data-a="playPart"].pri'); await sleep(900);
  ok('two elements play together', await ev(() => AE.live() && AE.live().tl.segs[0].layers.length === 2));
  await shot('v2-06-house');
  await p.click('.card [data-a="playPart"].pri');
  await p.click('[data-a="closePart"]');
  await lessons(['bass', 'side', 'layers']);
  await tick('s24');
  ok('stage 3 opens', (await ev(() => PJ.stage)) === 3, 'stage ' + (await ev(() => PJ.stage)) + ' open tasks: ' + (await ev(() => PLAN[1].filter((t) => !taskDone(t)).map((t) => t.id).join(','))));

  // ---- stage 3: structure ----
  await p.click('[data-tab="song"]'); await sleep(200);
  await p.click('[data-a="openSec"] >> nth=0'); await sleep(150);
  const mel = await ev(() => PJ.parts[3].id);
  await p.click(`[data-a="secPart"][data-p="${mel}"]`);
  await p.click('[data-a="secGrad"]'); await p.click('[data-a="secEnd"][data-k="fill"]'); await p.click('[data-a="secEnd"][data-k="riser"]');
  const sec = await ev(() => { const s = PJ.song[0]; return { parts: s.parts.length, grad: s.grad, end: s.end }; });
  ok('section has two elements, gradual entry and transitions', sec.parts === 2 && sec.grad && sec.end.fill && sec.end.riser, JSON.stringify(sec));
  await ev(() => window.scrollTo(0, 0)); await sleep(150);
  await p.screenshot({ path: shots + '/v2-07-song.png', fullPage: true });
  await p.click('[data-a="playSong"][data-from="0"] >> nth=0'); await sleep(1500);
  ok('song plays with two layers in the intro', await ev(() => AE.playing() && AE.live().tl.segs[0].layers.length === 2));
  await p.click('[data-a="playSong"][data-from="0"] >> nth=0');
  await lessons(['filter', 'build', 'trans']);
  await tick('s34');
  ok('stage 4 opens', (await ev(() => PJ.stage)) === 4, 'open: ' + (await ev(() => PLAN[2].filter((t) => !taskDone(t)).map((t) => t.id).join(','))));

  // ---- stage 4: effects, mix, export ----
  await p.click('[data-tab="parts"]'); await p.click('.part .name >> nth=3'); await sleep(200);
  await ev(() => document.querySelectorAll('.step')[2].scrollIntoView()); await sleep(100);
  await p.click('[data-a="fx"][data-k="del"]');
  ok('delay on the melody', await ev(() => PJ.parts[3].fx.del === 1));
  await p.click('[data-a="closePart"]');
  await p.click('[data-tab="song"]'); await sleep(200);
  ok('mix card is there', (await p.locator('.mixrow').count()) >= 4);
  await ev(() => { const el = document.querySelector('[data-i="mixv"][data-k="drums"]'); el.value = 0.6; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); });
  await p.click('[data-a="kit"][data-k="deep"]'); await p.click('[data-a="bsound"][data-k="organ"]');
  ok('mix settings saved', await ev(() => PJ.mix.drums === 0.6 && PJ.mix.kit === 'deep' && PJ.mix.bsound === 'organ' && PJ.mix.touched === 1));
  await ev(() => document.querySelector('.mixrow').scrollIntoView({ block: 'start' })); await sleep(150);
  await shot('v2-08-mix');
  await p.click('[data-a="more"][data-k="midi"]');
  const [d1] = await Promise.all([p.waitForEvent('download'), p.click('[data-a="expMidi"]')]);
  await d1.saveAs(path.join(shots, 'v2-song.mid'));
  const t0 = Date.now();
  await p.click('[data-a="expWav"]');
  await p.waitForSelector('a[download]', { timeout: 420000 });
  const [d2] = await Promise.all([p.waitForEvent('download', { timeout: 30000 }), p.click('a[download]')]);
  await d2.saveAs(path.join(shots, 'v2-song.wav'));
  ok('wav export', fs.statSync(path.join(shots, 'v2-song.wav')).size > 20e6, ((Date.now() - t0) / 1000).toFixed(0) + ' s render, ' + d2.suggestedFilename());
  await lessons(['fx', 'mix', 'finish']);
  await p.click('[data-tab="plan"]'); await sleep(200);
  await p.screenshot({ path: shots + '/v2-09-plan.png', fullPage: true });
  await p.click('[data-tab="learn"]'); await sleep(200);
  await p.screenshot({ path: shots + '/v2-10-learn.png', fullPage: true });
  await sleep(500);
  await p.reload(); await p.waitForSelector('.part'); await sleep(400);
  const st = await ev(async () => ({ stage: PJ.stage, parts: PJ.parts.length, hot: JSON.stringify(PJ).includes('_hot'), audio: !!(await takePCM(PJ.parts[0].takes[0].id)), les: Object.keys(PJ.lessons).length }));
  ok('everything survives a reload', st.stage === 4 && st.parts === 4 && st.audio && st.les === 12 && !st.hot, JSON.stringify(st));
  await shot('v2-11-home-end');

  // ---- a project saved by version 1 opens in version 2 ----
  await ev(async () => {
    const v1 = { v: 1, name: 'ישן', bpm: 122, created: Date.now() - 5 * 864e5, deadline: '2027-01-04', plan: { t11: true }, lessons: { beat: true, daw: true },
      parts: [{ id: 'a', name: 'הוק', takes: [], chosen: null, sound: 'stab', oct: 0, n: 0, notes: { list: exampleNotes(), bars: 2 }, mix: { kick: 1, hat: 1, clap: 1, bass: 1, side: 1, cut: 1 } }],
      song: [{ id: 's1', type: 'intro', bars: 8, part: 'a', sound: null, kick: 1, hat: 1, clap: 0, bass: 0 }, { id: 's2', type: 'break', bars: 8, part: 'a', sound: 'pad', kick: 0, hat: 0, clap: 0, bass: 0 }] };
    await DB.set('kv', 'project', v1);
  });
  await p.reload(); await p.waitForSelector('.part'); await sleep(300);
  const mg = await ev(() => ({ v: PJ.v, dl: PJ.deadline, stage: PJ.stage, parts0: PJ.song[0].parts, soft: PJ.song[1].soft, role: PJ.parts[0].role, mix: !!PJ.mix }));
  ok('version 1 project is migrated', mg.v === 4 && mg.dl === '2027-01-04' && mg.stage === 1 && mg.parts0[0] === 'a' && mg.soft === true && mg.role === 'chords' && mg.mix, JSON.stringify(mg));
  await p.click('[data-a="playPartHome"]'); await sleep(600);
  ok('migrated project plays', await ev(() => AE.playing()));
  console.log('ERRORS:', errs.length, 'FAILS:', fails);
  await b.close();
  process.exit(errs.length || fails ? 1 : 0);
})().catch((e) => { console.error('TEST FAILED', e); process.exit(1); });
