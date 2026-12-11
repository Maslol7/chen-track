'use strict';
/* Backup to the cloud and a record of use, so the app can be checked and improved from afar.
   On by default from v6: at the first open each phone makes its own code and starts to back up.
   Settings shows that it is on and can turn it off; a phone that was turned off stays off.
   Data goes to a Firebase Realtime Database through its REST API, into one folder per phone:
   chen-house/<code>. The code is long and random. The database rules let only someone who
   knows the code read or write there, and nobody can list the codes.

   chen-house/<code>/
     info              device and app version
     project           the song now: { t, v, json }  (json = the project as a string)
     snap/<day>        the song at the end of each day, same shape
     takes/<id>        one recording: part, number, length, sample rate, chunks
     audio/<id>/<i>    the recording as WAV at 22050 Hz (what the note model hears), base64 in parts
     log/<key>         a batch of use events, as a JSON string: [[time, type, data], ...]   */
const CLOUD_URL = (() => {
  if (PREVIEW) return '';
  const real = typeof BUILD_CLOUD === 'string' ? BUILD_CLOUD.replace(/\/+$/, '') : '';
  // on a test server: the stand-in database, the real one only when asked ('real'), else no cloud,
  // so tests never write into her database
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) { let u = ''; try { u = localStorage.getItem('cloud-test-url') || ''; } catch (e) {} return u === 'real' ? real : u; }
  return real;
})();
const CL = {
  st: { on: null, code: '', sent: {}, last: 0, first: 0, err: '', offAt: 0 }, // on: null = new phone; offAt: she turned it off
  q: [], recent: [], hits: null, ver: 1, sentVer: 0, busy: null, timer: 0, at: 0, inp: {},
};
const cloudReady = () => !!CLOUD_URL && DB.ok();
const cloudOn = () => cloudReady() && CL.st.on === true && !!CL.st.code;
const standalone = () => !!((window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone);
function dayKey(t) { const d = new Date(t || Date.now()); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function newCode() {
  const A = 'abcdefghjkmnpqrstuvwxyz23456789', r = new Uint8Array(24);
  crypto.getRandomValues(r);
  return Array.from(r, (x) => A[x % A.length]).join('');
}
const cleanCode = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
function stSave() { DB.set('kv', 'cloud', JSON.parse(JSON.stringify(CL.st))); }

async function cloudInit() {
  if (!cloudReady()) return;
  const st = await DB.get('kv', 'cloud');
  if (st) Object.assign(CL.st, st);
  // on by default. "לא עכשיו" on the v5 card was not a choice to turn it off; "לכבות" in settings (offAt) is.
  const turnOn = () => { CL.st.on = true; if (!CL.st.code) CL.st.code = newCode(); stSave(); };
  if (CL.st.on === false && !CL.st.offAt) turnOn();
  else if (CL.st.on === null) {
    document.addEventListener('pointerdown', () => { if (CL.st.on !== null) return; turnOn(); track('open', openInfo()); cloudSoon(3000); }, { once: true, capture: true });
  }
  const q = await DB.get('kv', 'logq');
  if (Array.isArray(q)) CL.q = q.concat(CL.q);
  // events that were sent before the app closed can still be in the saved queue: drop them
  CL.q = CL.q.filter((e) => e[0] > (CL.st.sentTo || 0));
  window.addEventListener('error', (e) => track('err', { m: String(e.message).slice(0, 200), s: String(e.filename || '').split('/').pop() + ':' + e.lineno }));
  window.addEventListener('unhandledrejection', (e) => track('err', { m: String(e.reason && (e.reason.message || e.reason)).slice(0, 200), s: 'promise' }));
  window.addEventListener('online', () => cloudSync());
  document.addEventListener('visibilitychange', () => { track('vis', document.hidden ? 0 : 1); if (document.hidden) cloudSync(true); else cloudSoon(3000); });
  track('open', openInfo());
  cloudSoon(4000);
}
const openInfo = () => ({ v: APP_VERSION, app: standalone() ? 1 : 0, w: innerWidth, h: innerHeight, ua: navigator.userAgent.slice(0, 160) });

/* ---- the record of use ---- */
let qT = 0;
function track(type, data) {
  if (!cloudOn()) return;
  const e = [Date.now(), type, data == null ? 0 : data];
  CL.q.push(e); CL.recent.push(e);
  if (CL.recent.length > 25) CL.recent.shift();
  if (CL.q.length > 4000) CL.q.splice(0, CL.q.length - 4000); // long time offline: keep the newest
  clearTimeout(qT); qT = setTimeout(() => DB.set('kv', 'logq', CL.q.slice()), 1500);
  cloudSoon(30000);
}
/* every button: its action name and its data-* values */
const NO_LOG = { rollTap: 1 }; // logged with more detail where it happens
function trackAct(el) {
  if (!cloudOn() || NO_LOG[el.dataset.a]) return;
  const d = { n: el.dataset.a };
  for (const k in el.dataset) if (k !== 'a') d[k] = String(el.dataset[k]).slice(0, 30);
  track('a', d);
}
/* sliders: only the value where she stopped */
function trackInput(name, el) {
  if (!cloudOn()) return;
  const id = el.dataset.k || el.dataset.id || '', k = name + id;
  clearTimeout(CL.inp[k]);
  CL.inp[k] = setTimeout(() => track('i', { n: name, k: id, v: +el.value }), 1200);
}
/* chord buttons and keyboard keys: a count, not every touch */
function trackHit(kind) { if (!cloudOn()) return; const h = CL.hits || (CL.hits = {}); h[kind] = (h[kind] || 0) + 1; cloudSoon(30000); }
function cloudDirty() { if (!cloudOn()) return; CL.ver++; cloudSoon(20000); }
function cloudSoon(ms) {
  if (!cloudOn()) return;
  const at = Date.now() + ms;
  if (CL.timer && CL.at <= at) return; // an earlier run is already set
  clearTimeout(CL.timer); CL.at = at;
  CL.timer = setTimeout(() => { CL.timer = 0; cloudSync(); }, ms);
}

/* ---- talking to the database ---- */
async function rt(method, path, body, keep, code) {
  const r = await fetch(CLOUD_URL + '/chen-house/' + (code || CL.st.code) + path + '.json', { method, body: body === undefined ? undefined : JSON.stringify(body), keepalive: !!keep, cache: 'no-store' });
  if (!r.ok) throw new Error('http ' + r.status);
  return method === 'GET' ? r.json() : null;
}
/* one run sends what is new. `leaving`: the page is going to the background, so send only small things */
function cloudSync(leaving) {
  if (!cloudOn()) return Promise.resolve();
  if (CL.busy) return CL.busy;
  clearTimeout(CL.timer); CL.timer = 0;
  CL.busy = (async () => {
    try {
      if (navigator.onLine === false) throw new Error('offline');
      if (CL.hits) { const h = CL.hits; CL.hits = null; track('hits', h); }
      if (CL.q.length) {
        const n = CL.q.length, s = JSON.stringify(CL.q.slice(0, n));
        await rt('PUT', '/log/' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6), s, leaving && s.length < 60000);
        CL.st.sentTo = CL.q[n - 1][0]; stSave();
        CL.q.splice(0, n); DB.set('kv', 'logq', CL.q.slice());
      }
      if (CL.ver !== CL.sentVer) {
        const v = CL.ver, json = JSON.stringify(PJ, (k, x) => (k[0] === '_' ? undefined : x)), doc = { t: Date.now(), v: APP_VERSION, json };
        const small = leaving && json.length < 30000;
        await rt('PUT', '/project', doc, small);
        await rt('PUT', '/snap/' + dayKey(), doc, small);
        CL.sentVer = v;
      }
      if (!leaving) {
        for (const p of PJ.parts) for (const t of p.takes) {
          if (CL.st.sent[t.id]) continue;
          await sendTake(p, t);
          CL.st.sent[t.id] = 1; stSave();
        }
      }
      if (!CL.st.first) CL.st.first = Date.now();
      // enough to tell the phones apart in the Firebase console: model, song, stage, takes
      await rt('PATCH', '/info', { v: APP_VERSION, first: CL.st.first, seen: Date.now(), app: standalone() ? 1 : 0, ua: navigator.userAgent.slice(0, 160),
        song: PJ.name, stage: PJ.stage || 1, takes: PJ.parts.reduce((s, p) => s + p.takes.length, 0) }, leaving);
      CL.st.last = Date.now(); CL.st.err = '';
    } catch (e) {
      CL.st.err = String((e && e.message) || e).slice(0, 80);
      if (!leaving) cloudSoon(90000);
    }
    stSave(); CL.busy = null;
    const el = $('#clStatus'); if (el) el.innerHTML = cloudStatus();
  })();
  return CL.busy;
}
async function sendTake(p, t) {
  const ab = await DB.get('audio', t.id);
  if (!ab) return;
  const a = AU.unwav(ab), wav = new Uint8Array(AU.wav([AU.to22k(a.pcm, a.sr)], 22050)), CH = 393216; // 384 KB of WAV, 512 KB as text
  let i = 0;
  for (let o = 0; o < wav.length; o += CH, i++) await rt('PUT', '/audio/' + t.id + '/' + i, b64(wav.subarray(o, o + CH)));
  // the description goes last: when it is there, the recording is complete
  await rt('PUT', '/takes/' + t.id, { part: p.id, name: p.name, n: t.n, at: t.at, dur: +(+t.dur).toFixed(2), sr: 22050, chunks: i, bytes: wav.length });
}
/* a new phone, or the home screen icon after work in the browser: bring the song and its recordings back */
async function cloudRestore(code) {
  code = cleanCode(code);
  if (code.length < 20) throw new Error('code');
  const doc = await rt('GET', '/project', undefined, false, code);
  if (!doc || !doc.json) throw new Error('empty');
  const pj = JSON.parse(doc.json), meta = (await rt('GET', '/takes', undefined, false, code)) || {}, sent = {};
  for (const p of pj.parts || []) for (const t of p.takes || []) {
    const m = meta[t.id];
    if (!m) continue;
    const ch = await rt('GET', '/audio/' + t.id, undefined, false, code);
    const parts = Array.isArray(ch) ? ch : Object.keys(ch || {}).sort((a, b) => a - b).map((k) => ch[k]);
    if (parts.length !== m.chunks) continue;
    const bufs = parts.map((s) => new Uint8Array(unb64(s))), out = new Uint8Array(bufs.reduce((a, b) => a + b.length, 0));
    let o = 0;
    for (const b of bufs) { out.set(b, o); o += b.length; }
    await DB.set('audio', t.id, out.buffer);
    sent[t.id] = 1;
  }
  Object.assign(CL.st, { on: true, code, sent, last: Date.now(), err: '' });
  if (!CL.st.first) CL.st.first = Date.now();
  stSave();
  return pj;
}

/* ---- screens ---- */
function cloudStatus() {
  if (!cloudOn()) return 'כבוי. השיר וההקלטות נשמרים רק בטלפון הזה.';
  const t = CL.st.last ? new Date(CL.st.last) : null;
  return 'פעיל. ' + (t ? 'גיבוי אחרון: ' + (dayKey(t) === dayKey() ? 'היום' : t.toLocaleDateString('he-IL')) + ' ב-' + t.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' }) + '.' : 'עוד לא גובה.') +
    (CL.st.err ? ' <span style="color:var(--bad)">הגיבוי האחרון לא הצליח (אין רשת?). ינסה שוב לבד.</span>' : '');
}
function vCloud() {
  if (!cloudReady()) return '';
  let h = '<div><div class="lab">גיבוי בענן ' + hl('cloud') + '</div><p class="sub" id="clStatus">' + cloudStatus() + '</p>';
  if (cloudOn()) {
    h += '<div class="row wrap" style="margin-top:8px"><button class="btn sm" data-a="cloudNow">לגבות עכשיו</button><button class="btn sm" data-a="cloudOff">לכבות</button></div>' +
      '<p class="sub" style="margin-top:8px">קוד הגיבוי, לשחזור בטלפון אחר: <b class="ltr" style="user-select:all;-webkit-user-select:all;letter-spacing:.04em;white-space:nowrap">' + esc(CL.st.code.replace(/(.{4})(?=.)/g, '$1 ')) + '</b></p>';
  } else h += '<button class="btn sm" data-a="cloudYes" style="margin-top:8px">להפעיל גיבוי בענן</button>';
  h += '<button class="more" data-a="clRestore" aria-expanded="' + !!S.clRestore + '" style="margin-top:6px">' + ic(S.clRestore ? 'up' : 'down') + 'לשחזר מהענן</button>';
  if (S.clRestore) {
    h += '<p class="sub">בטלפון חדש, או באייקון במסך הבית אחרי עבודה בדפדפן: מקלידים את קוד הגיבוי מהמכשיר הקודם.</p>' +
      '<input type="text" class="ltr" data-i="clCode" value="' + esc(S.clCode || '') + '" placeholder="קוד הגיבוי" autocomplete="off" autocapitalize="off" spellcheck="false" style="margin:6px 0">' +
      '<button class="btn sm" data-a="cloudRestore">' + (S.del === 'clr' ? 'בטוח? השיר שבמכשיר הזה יוחלף. לחיצה נוספת מאשרת' : 'לשחזר') + '</button>';
  }
  return h + '</div>';
}
/* on every screen: a way to write a request, a question or a problem in her own words */
function fbLink() {
  if (PREVIEW || !cloudReady()) return '';
  return '<button class="more" data-a="fbOpen" style="align-self:center;margin:14px auto 4px;display:flex">בקשה, שאלה או משהו שלא עבד? לכתוב לנו</button>';
}
function vFeedback() {
  return '<div class="box" role="dialog" aria-label="בקשה או שאלה"><div class="row sp"><span class="h2">בקשה, שאלה או בעיה</span><button class="ib sm" data-a="closeModal" aria-label="סגירה">' + ic('x') + '</button></div>' +
    '<p class="sub">לכתוב בחופשיות: מה רצית לעשות, מה חסר, מה לא ברור, מה לא עבד. ההודעה נשמרת יחד עם המסך שבו את נמצאת, ואנחנו עוברים עליה ומשפרים.</p>' +
    (cloudOn() ? '' : '<p class="warn">הגיבוי בענן כבוי, אז ההודעה לא תגיע. <button class="btn sm" data-a="cloudYes">להפעיל גיבוי בענן</button></p>') +
    '<textarea id="fbText" rows="5" maxlength="2000" style="background:var(--raise);border:1px solid var(--line);border-radius:12px;padding:10px 12px;width:100%;resize:vertical"></textarea>' +
    '<button class="btn pri" data-a="fbSend">לשלוח</button></div>';
}
function fbContext() {
  const p = S.part && partById(S.part);
  return { tab: S.tab, part: S.part, name: p ? p.name : '', take: p ? p.chosen : null, lesson: S.lesson, mode: S.mode, layer: S.layer, stage: PJ.stage, v: APP_VERSION, recent: CL.recent.slice(-15) };
}
