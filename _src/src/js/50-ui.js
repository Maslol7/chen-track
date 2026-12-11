'use strict';
/* UI core: state, icons, render loop, header, settings, home (the stage path and the elements list). */
const S = { tab: 'parts', part: null, lesson: null, play: null, rec: null, busy: null, sel: null, zoom: false,
  openSec: null, modal: null, pendingFit: null, fitOK: false, micErr: '', del: null, ld: null, exp: null,
  layer: 'notes', mode: 'edit', recLoop: false, kbOct: null, undo: [], more: {}, tip: null };

const IC = {
  play: '<path d="M7 4.5v15l13-7.5z"/>', stop: '<rect x="6" y="6" width="12" height="12" rx="2.5"/>', dot: '<circle cx="12" cy="12" r="6"/>',
  mic: '<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  star: '<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  back: '<path d="M9 5l7 7-7 7"/>', fwd: '<path d="M15 5l-7 7 7 7"/>',
  up: '<path d="M6 15l6-6 6 6"/>', down: '<path d="M6 9l6 6 6-6"/>', left: '<path d="M15 5l-7 7 7 7"/>', right: '<path d="M9 5l7 7-7 7"/>',
  file: '<path d="M12 16V4M7 9l5-5 5 5M5 20h14"/>', dl: '<path d="M12 4v12M7 11l5 5 5-5M5 20h14"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', undo: '<path d="M8 7L4 11l4 4M4 11h10a5 5 0 0 1 0 10h-3"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>',
  notes: '<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>',
  map: '<rect x="3" y="10" width="4" height="9" rx="1"/><rect x="10" y="5" width="4" height="14" rx="1"/><rect x="17" y="12" width="4" height="7" rx="1"/>',
  book: '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11"/>',
  cal: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/>',
};
const ic = (n, cls) => '<svg class="ic ' + (cls || '') + '" viewBox="0 0 24 24" aria-hidden="true">' + IC[n] + '</svg>';
const fic = (n) => ic(n, 'fill');
const chip = (on, attrs, label, cls) => '<button class="chip' + (cls ? ' ' + cls : '') + (on ? ' on' : '') + '" ' + attrs + ' aria-pressed="' + !!on + '">' + label + '</button>';

function daysLeft() {
  autoDeadline(PJ); // until the first take, the month has not started
  const d = new Date(PJ.deadline + 'T00:00:00'), n = new Date();
  return Math.round((d - new Date(n.getFullYear(), n.getMonth(), n.getDate())) / 864e5);
}
function toast(msg, ms) {
  let t = $('#toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.textContent = msg; t.style.display = '';
  clearTimeout(toast.t); toast.t = setTimeout(() => { t.style.display = 'none'; }, ms || 2600);
}

function render() {
  $('#title').textContent = PJ.name;
  const dl = daysLeft();
  $('#meta').innerHTML = '<span class="pill ltr"><b>' + PJ.bpm + '</b> BPM</span>' +
    '<span class="pill">' + (dl >= 0 ? 'נשארו <b>' + dl + '</b> ימים' : 'הדדליין עבר') + '</span>';
  $('#view').innerHTML = (S.tab === 'parts' ? vParts() : S.tab === 'song' ? vSong() : S.tab === 'learn' ? vLearn() : vPlan()) + fbLink();
  $$('.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === S.tab));
  const sc = $('#screen'), keep = $('#roll .scroll') ? $('#roll .scroll').scrollLeft : 0;
  const part = S.part && partById(S.part);
  if (part) { sc.hidden = false; $('#screenIn').innerHTML = vPart(part) + fbLink(); }
  else if (S.lesson) { sc.hidden = false; $('#screenIn').innerHTML = vLesson(S.lesson) + fbLink(); }
  else { sc.hidden = true; $('#screenIn').innerHTML = ''; }
  document.body.style.overflow = sc.hidden ? '' : 'hidden';
  $('#modal').innerHTML = S.modal === 'settings' ? vSettings() : S.modal === 'fb' ? vFeedback() : S.modal === 'help' ? vHelp() : '';
  $('#modal').hidden = !S.modal;
  renderNoteBar();
  drawAll();
  if (keep && $('#roll .scroll')) $('#roll .scroll').scrollLeft = keep;
}
function drawAll() {
  $$('canvas[data-thumb]').forEach((c) => { const p = partById(c.dataset.thumb); if (p) drawThumb(c, p); });
  $$('canvas[data-wave]').forEach((c) => drawWave(c));
  const part = S.part && partById(S.part);
  if (part && hasGrid(part)) drawRoll(part);
}

function playStopped() { S.play = null; S.recLoop = false; AE.setMix(PJ.mix); render(); }
function isPlaying(kind, id) { return !!(S.play && S.play.kind === kind && S.play.id === id); }
function refreshLive() {
  const L = AE.live();
  if (!L || !S.play) return;
  if (S.play.kind === 'part') {
    const part = partById(S.play.id);
    if (!part) return;
    L.tl.bpm = PJ.bpm; L.tl.segs = [partSeg(part, soloOver())]; NT.prep(L.tl); L.man.cut = cutHz(part.mix.cut);
  } else if (S.play.kind === 'song') {
    const n = songTL();
    if (n.segs.length === L.tl.segs.length && n.segs.every((s, i) => s.bars === L.tl.segs[i].bars)) { L.tl.segs = n.segs; NT.prep(L.tl); }
  } else if (S.play.kind === 'lesson') {
    const n = lessonTL(S.play.id);
    if (n) { L.tl.segs = n.tl.segs; L.tl.loop = n.tl.loop; NT.prep(L.tl); L.man.cut = n.cut; }
  }
}

/* ---------- home: where she is on the path, and the elements of the track ---------- */
function partStatus(p) {
  let h = '';
  if (p.notes && p.notes.example) h += '<span class="tag acc">דוגמה</span>';
  if (p.takes.length) h += '<span class="tag">' + (p.takes.length === 1 ? 'טייק אחד' : p.takes.length + ' טייקים') + '</span>';
  if (p.chosen) h += '<span class="tag gold">נבחר</span>';
  if (realNotes(p)) h += '<span class="tag mint">תווים</span>';
  if (S.busy && S.busy.id === p.id) h += '<span class="tag acc">מזהה תווים…</span>';
  else if (DET.q.includes(p.id)) h += '<span class="tag">בתור לזיהוי</span>';
  return h;
}
function vPath() {
  const st = PJ.stage || 1, ns = nextTask(), sp = stageProgress(st);
  let h = '<div class="card" style="border-color:var(--accent)"><div class="path" role="list">';
  STAGES.forEach((x, i) => {
    const n = i + 1;
    h += '<div class="pstep' + (n < st ? ' done' : n === st ? ' now' : '') + '" role="listitem"><span class="pn">' + (n < st ? ic('check') : n) + '</span><span class="pl">' + x.t + '</span></div>';
  });
  h += '</div><div class="row sp"><span class="h3">שלב ' + st + ': ' + STAGES[st - 1].t + ' ' + hl('stages') + '</span><span class="sub">' + sp.d + ' מתוך ' + sp.n + '</span></div>';
  if (ns) h += '<p>' + esc(ns.t) + '</p><div class="row wrap"><button class="btn pri grow" data-a="go" data-go="' + esc(ns.go) + '">' + esc(ns.b) + '</button>' + (ns.manual ? '<button class="btn" data-a="task" data-id="' + ns.id + '">' + ic('check') + 'עשיתי את זה</button>' : '') + '</div>';
  else h += '<p>' + (st < 4 ? 'כל המשימות של השלב הזה הושלמו.' : 'כל המשימות הושלמו. השיר מוכן.') + '</p>';
  if (st < 4 && !ns) h += '<button class="btn pri" data-a="stageUp">לפתוח את שלב ' + (st + 1) + ': ' + STAGES[st].t + '</button>';
  h += '</div>';
  if (S.stageUp) {
    const x = STAGES[S.stageUp - 1];
    h += '<div class="card" style="border-color:var(--mint)"><div class="row sp"><span class="h3">נפתח שלב ' + S.stageUp + ': ' + x.t + '</span><button class="ib sm" data-a="stageSeen" aria-label="סגירה">' + ic('x') + '</button></div><p>' + x.d + '</p><p class="sub">כלים חדשים: ' + x.tools + '</p></div>';
  }
  return h;
}
function vParts() {
  let h = vPath();
  for (const p of PJ.parts) {
    const playable = hasNotes(p) || p.takes.length;
    h += '<div class="card part tap" data-a="open" data-id="' + p.id + '"><div class="row sp"><span class="name">' + esc(p.name) + '</span><span class="row wrap" style="gap:6px;justify-content:flex-end">' + partStatus(p) + '</span></div>';
    if (hasNotes(p)) h += '<canvas class="thumb" data-thumb="' + p.id + '"></canvas>';
    else h += '<div class="empty">' + (p.takes.length ? 'יש הקלטות. עוד לא הפכו לתווים.' : 'אין עדיין הקלטה.') + '</div>';
    h += '<div class="row">' +
      (playable ? '<button class="ib mint" data-a="playPartHome" data-id="' + p.id + '" aria-label="נגן">' + fic(isPlaying('part', p.id) || isPlaying('take', p.chosen || (p.takes[0] && p.takes[0].id)) ? 'stop' : 'play') + '</button>' : '') +
      '<button class="btn sm" data-a="quickRec" data-id="' + p.id + '">' + ic('mic') + 'להקליט</button>' +
      '<span class="grow"></span><span class="sub row" style="gap:2px">לפתוח' + ic('fwd') + '</span></div></div>';
  }
  h += '<div class="card"><span class="h3">אלמנט חדש</span><div class="chips">' +
    ['מלודיה', 'אקורדים', 'ברייקדאון', 'אחר'].map((n) => '<button class="chip" data-a="addPart" data-name="' + n + '">' + ic('plus') + ' ' + n + '</button>').join('') + '</div>' +
    (stageOK(2) ? '<p class="sub">בס לא צריך אלמנט משלו. לכל אלמנט של אקורדים יש קו בס בתוכו.</p>' : '') + '</div>';
  const alone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone;
  if (PREVIEW) h += '<p class="hint">זו תצוגה מקדימה בתוך Claude. כאן אין מיקרופון, אז מייבאים קובץ הקלטה במקום להקליט. באתר עצמו ההקלטה בלחיצה אחת.</p>';
  else if (!DB.ok()) h += '<p class="hint">הדפדפן לא מאפשר שמירה כרגע (אולי גלישה פרטית). מה שתקליטי לא יישמר אחרי סגירה.</p>';
  else if (!alone) h += '<p class="hint"><b>כדאי להוסיף למסך הבית</b> (שיתוף, ואז "הוסף למסך הבית"). כך האפליקציה נפתחת במסך מלא וההקלטות נשמרות לאורך זמן.</p>';
  if (!PREVIEW) h += '<p class="sub">אין צליל? בדקי שהטלפון לא על שקט ושהווליום פתוח.</p>';
  h += '<p class="sub ver" style="text-align:center;opacity:.7">גרסה ' + APP_VERSION + '</p>';
  return h;
}
function drawThumb(c, part) {
  const dpr = window.devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight;
  if (!w) return;
  c.width = w * dpr; c.height = h * dpr;
  const x = c.getContext('2d'); x.scale(dpr, dpr);
  const n = part.notes, beats = n.bars * 4, list = n.list.filter((q) => q.b < beats);
  let lo = 127, hi = 0;
  for (const q of list) { lo = Math.min(lo, q.p); hi = Math.max(hi, q.p); }
  const span = Math.max(6, hi - lo + 1);
  x.fillStyle = 'rgba(255,255,255,.06)';
  for (let b = 0; b <= beats; b += 4) x.fillRect((b / beats) * w, 0, 1, h);
  x.fillStyle = n.example ? '#ff7d5c' : '#79dcc6';
  for (const q of list) {
    const y = 4 + (1 - (q.p - lo + 0.5) / span) * (h - 8);
    x.fillRect((q.b / beats) * w, y - 1.5, Math.max(3, (q.l / beats) * w - 1), 3);
  }
}

/* ---------- settings ---------- */
function vSettings() {
  return '<div class="box" role="dialog" aria-label="הגדרות"><div class="row sp"><span class="h2">הגדרות השיר</span><span class="sub ver">גרסה ' + APP_VERSION + '</span><button class="ib sm" data-a="closeModal" aria-label="סגירה">' + ic('x') + '</button></div>' +
    '<div><div class="lab">שם השיר</div><input type="text" id="setName" data-c="setName" value="' + esc(PJ.name) + '" maxlength="40"></div>' +
    '<div><div class="lab">BPM (מהירות). האוס נמצא בדרך כלל בין 118 ל-128. ' + hl('bpmSet') + '</div><div class="stepper"><button class="ib sm" data-a="bpm" data-d="-1" aria-label="פחות">' + ic('left') + '</button><b id="bpmVal">' + PJ.bpm + '</b><button class="ib sm" data-a="bpm" data-d="1" aria-label="יותר">' + ic('right') + '</button></div></div>' +
    '<div><div class="lab">דדליין ' + hl('deadline') + '</div><input type="date" id="setDl" data-c="setDl" value="' + esc(PJ.deadline) + '"></div>' +
    (stageOK(4) ? '' : '<div><button class="btn sm" data-a="allTools">להציג את כל הכלים עכשיו</button><p class="sub" style="margin-top:6px">הכלים נפתחים שלב אחרי שלב. אפשר לדלג ולפתוח את כולם.</p></div>') +
    vCloud() +
    '<p class="sub">' + (DB.ok() ? (cloudOn() ? 'הכול נשמר במכשיר, ועותק בענן. ' : 'הכול נשמר במכשיר הזה. ') + 'גיבוי לקובץ שומר את השיר וההקלטות כקובץ אחד.' : 'השמירה לא פעילה בדפדפן הזה.') + '</p>' +
    (PREVIEW ? '' : '<div class="row wrap">' + hl('backup') + '<button class="btn sm" data-a="backup">' + ic('dl') + 'גיבוי לקובץ</button><label class="btn sm">' + ic('file') + 'שחזור מגיבוי<input type="file" accept=".json,application/json" data-c="restore" hidden></label></div>') +
    '<button class="btn sm" data-a="reset" style="color:var(--bad);border-color:var(--bad)">' + (S.del === 'reset' ? 'בטוח? הכול יימחק. לחיצה נוספת מאשרת' : 'להתחיל שיר חדש מאפס') + '</button></div>';
}
function b64(ab) { const u = new Uint8Array(ab); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); }
function unb64(s) { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u.buffer; }
async function doBackup() {
  const audio = {};
  for (const p of PJ.parts) for (const t of p.takes) { const ab = await DB.get('audio', t.id); if (ab) audio[t.id] = b64(ab); }
  saveFile(fileName('backup.json'), JSON.stringify({ app: 'chen-house', project: PJ, audio }, (k, v) => (k[0] === '_' ? undefined : v)), 'application/json');
}
async function doRestore(file) {
  try {
    const d = JSON.parse(await file.text());
    if (d.app !== 'chen-house' || !d.project || !d.project.parts) throw new Error('bad');
    for (const id of Object.keys(d.audio || {})) await DB.set('audio', id, unb64(d.audio[id]));
    PJ = migrate(d.project); AE.setMix(PJ.mix); save(); S.modal = null; S.part = null; render(); toast('הגיבוי שוחזר');
  } catch (e) { toast('הקובץ אינו גיבוי של האפליקציה'); }
}
