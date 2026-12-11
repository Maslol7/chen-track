'use strict';
/* Actions and start-up. */
const curPart = () => (S.part ? partById(S.part) : null);
const secById = (id) => PJ.song.find((s) => s.id === id);
const stopSong = () => { if (isPlaying('song', 'song')) AE.stop(); };

function playPartLoop(part) {
  if (isPlaying('part', part.id)) { AE.stop(); return; }
  const rec = S.recLoop;
  AE.play(partTL(part, soloOver()), { man: { cut: cutHz(part.mix.cut) }, onPos: rollPos, onStop: playStopped });
  S.play = { kind: 'part', id: part.id }; S.recLoop = rec;
  render();
}
let takeLoading = null;
async function playTake(id) {
  if (takeLoading === id) return; // still loading: a second tap would only stop it
  if (isPlaying('take', id)) { AE.stop(); return; }
  takeLoading = id;
  try {
    await AE.wake();
    const a = await takePCM(id);
    if (!a) { toast('ההקלטה לא נמצאה במכשיר'); return; }
    AE.playPCM(a.pcm, a.sr, playStopped);
    S.play = { kind: 'take', id };
    track('playTake', { id, ctx: AE.ctx().state });
    render();
  } finally { takeLoading = null; }
}
function playLesson(id) {
  if (isPlaying('lesson', id)) { AE.stop(); return; }
  const r = lessonTL(id);
  if (!r) return;
  lessonPos.last = null;
  AE.play(r.tl, { man: { cut: r.cut }, onPos: lessonPos, onStop: playStopped });
  AE.setMix(lessonMix(id));
  S.play = { kind: 'lesson', id };
  render();
}
function replay() {
  const pl = S.play;
  if (!pl) return;
  AE.stop();
  if (pl.kind === 'part') { const p = partById(pl.id); if (p) playPartLoop(p); }
  else if (pl.kind === 'song') playSong(0);
  else if (pl.kind === 'lesson') playLesson(pl.id);
}
/* Note detection in the background. It starts by itself after a take is saved (or a take gets the star),
   unless she already edited the notes: those are replaced only when she asks. */
function autoDetect(p) {
  const n = p.notes;
  if (!p.chosen || (n && n.edited && !n.example)) return;
  if (n && n.raw && n.take === p.chosen) return;
  detect(p);
}
function detect(p) {
  if (!p || !p.chosen || (S.busy && S.busy.id === p.id) || DET.q.includes(p.id)) return;
  DET.q.push(p.id); render(); detNext();
}
async function detNext() {
  if (S.busy || !DET.q.length) return;
  const p = partById(DET.q.shift());
  if (!p || !p.chosen) { detNext(); return; }
  const take = p.chosen, t0 = Date.now();
  S.busy = { id: p.id, p: 0, stage: 'load' };
  if (S.part === p.id) S.sel = null;
  render();
  try {
    await transcribe(p, (v, stage) => {
      if (!S.busy) return;
      S.busy.p = v; S.busy.stage = stage;
      const b = $('#busyBar'), m = $('#busyMsg');
      if (b) b.style.width = Math.round(v * 100) + '%';
      if (m) m.textContent = stage === 'load' ? 'טוען את מזהה התווים…' : 'מזהה תווים… ' + Math.round(v * 100) + '%';
    }, take);
    if (S.part === p.id) { S.fitOK = false; S.layer = 'notes'; }
    S.undo = S.undo.filter((u) => u.id !== p.id); // undo steps of the old notes do not apply
    p.bass.custom = null;
    const n = p.notes;
    track('tr', { p: p.id, take, ms: Date.now() - t0, raw: n.raw.length, n: n.list.length, bpm: n.fit && n.fit.bpm, avg: n.fit && n.fit.avg, conf: n.fit && +(+n.fit.conf).toFixed(2), bars: n.bars });
    const where = S.part === p.id ? '' : ' של ' + p.name;
    toast(n.list.length ? 'התווים' + where + ' מוכנים. עכשיו אפשר לשמוע אותם בהאוס.' : 'לא זוהו תווים' + where + '. נסי להעלות את "כמה תווים".', 3600);
  } catch (err) {
    console.error(err);
    track('trErr', { p: p.id, ms: Date.now() - t0, m: String(err && err.message).slice(0, 160) });
    toast(err && err.message === 'load' ? 'מזהה התווים לא נטען. בדקי את החיבור לרשת ונסי שוב.' : 'הזיהוי נכשל. נסי טייק קצר יותר.', 4000);
  }
  S.busy = null; save(); render();
  if (isPlaying('part', p.id)) replay(); // she was listening: go on with the new notes
  if (p.chosen && p.chosen !== take) autoDetect(p); // she starred another take meanwhile
  detNext();
}
function openPart(id) {
  AE.stop();
  S.part = id; S.sel = null; S.fitOK = false; S.pendingFit = null; S.micErr = ''; S.zoom = false;
  S.layer = 'notes'; S.mode = 'edit'; S.undo = []; S.recLoop = false; S.kbOct = null; S.more = {};
  render(); $('#screen').scrollTop = 0;
}
function toNotes() { const c = $('#notesCard'); if (c && c.scrollIntoView) c.scrollIntoView({ block: 'start' }); }

const ACT = {
  tab(el) { AE.stop(); S.tab = el.dataset.tab; S.openSec = null; render(); window.scrollTo(0, 0); },
  go(el) {
    const g = el.dataset.go, real = PJ.parts.find(realNotes) || PJ.parts.find(hasNotes) || PJ.parts[0], empty = PJ.parts.find((p) => !realNotes(p));
    if (g === 'song' || g === 'learn' || g === 'plan') { AE.stop(); S.tab = g; S.openSec = null; render(); window.scrollTo(0, 0); }
    else if (g === 'first') openPart((empty || PJ.parts[0]).id);
    else if (g === 'empty') { if (empty) openPart(empty.id); else toast('הוסיפי אלמנט חדש בתחתית המסך'); }
    else if (real) openPart(real.id);
  },
  stageUp() { if ((PJ.stage || 1) < 4) { PJ.stage = (PJ.stage || 1) + 1; S.stageUp = PJ.stage; save(); S.tab = 'parts'; render(); window.scrollTo(0, 0); } },
  stageSeen() { S.stageUp = null; render(); },
  allTools() { PJ.stage = 4; S.stageUp = null; save(); S.modal = null; render(); toast('כל הכלים פתוחים'); },
  settings() { S.modal = 'settings'; render(); },
  closeModal() { S.modal = null; render(); },
  bpm(el) { PJ.bpm = clamp(PJ.bpm + +el.dataset.d, 80, 140); save(); const pl = S.play; render(); if (pl) replay(); },
  backup() { doBackup(); },
  reset(el, e, prev) {
    if (prev !== 'reset') { S.del = 'reset'; render(); return; }
    AE.stop(); PJ = defaultProject(); AE.setMix(PJ.mix); save(); S.modal = null; S.part = null; S.stageUp = null; S.tab = 'parts'; render(); toast('שיר חדש');
  },

  open(el) { openPart(el.dataset.id); },
  closePart() { if (REC.active()) finishRec(REC.stop()); AE.stop(); S.part = null; S.sel = null; S.pendingFit = null; S.undo = []; render(); },
  delPart(el, e, prev) {
    const p = curPart();
    if (prev !== 'part') { S.del = 'part'; render(); return; }
    AE.stop();
    p.takes.forEach((t) => DB.del('audio', t.id));
    PJ.parts.splice(PJ.parts.indexOf(p), 1);
    PJ.song.forEach((s) => { s.parts = (s.parts || []).filter((id) => id !== p.id); });
    PJ.parts.forEach((q) => { q.with = (q.with || []).filter((id) => id !== p.id); });
    S.part = null; save(); render();
  },
  addPart(el) {
    const nm = el.dataset.name, mel = nm === 'מלודיה';
    const p = newPart(nm === 'אחר' ? 'אלמנט ' + (PJ.parts.length + 1) : nm, mel ? 'pluck' : nm === 'ברייקדאון' ? 'pad' : 'stab', mel ? 'melody' : 'chords');
    PJ.parts.push(p); save(); openPart(p.id);
  },
  playPartHome(el) {
    const p = partById(el.dataset.id);
    if (hasNotes(p)) playPartLoop(p); else playTake(p.chosen || p.takes[0].id);
  },
  quickRec(el) {
    openPart(el.dataset.id);
    if (!PREVIEW && REC.supported()) startRec(curPart());
  },
  rec() {
    const p = curPart();
    if (REC.active()) finishRec(REC.stop()); else startRec(p);
  },
  playTake(el) { playTake(el.dataset.id); },
  star(el) { const p = curPart(); p.chosen = p.chosen === el.dataset.id ? null : el.dataset.id; save(); render(); if (p.chosen) autoDetect(p); },
  solo() { S.solo = !S.solo; refreshLive(); render(); },
  dupLoop() {
    const p = curPart(), n = p.notes, L = n.bars * 4;
    if (n.bars >= 16) return;
    pushUndo(p);
    const keep = n.list.filter((q) => q.b < L);
    n.list = keep.concat(keep.map((q) => Object.assign({}, q, { b: q.b + L }))).map((q) => { const c = Object.assign({}, q); delete c._hot; return c; });
    if (p.bass.custom) { const kb = p.bass.custom.filter((q) => q.b < L); p.bass.custom = kb.concat(kb.map((q) => Object.assign({}, q, { b: q.b + L }))); }
    n.bars *= 2; n.edited = true; delete n.example; S.sel = null;
    save(); refreshLive(); render(); toast('הלופ הוכפל ל-' + n.bars + ' תיבות. אפשר לשנות את החזרה השנייה.', 3200);
  },
  help(el) { S.helpK = el.dataset.k; S.modal = 'help'; track('help', { k: S.helpK }); render(); },
  helpAll() { S.helpK = '_all'; S.modal = 'help'; render(); }, // in a window, so she stays where she was
  songBpm(el) { PJ.bpm = clamp(+el.dataset.v, 80, 140); save(); const pl = S.play; render(); if (pl) replay(); },
  trans(el) { const p = curPart(); transposePart(p, +el.dataset.d); save(); refreshLive(); render(); },
  delTake(el, e, prev) {
    const p = curPart(), id = el.dataset.id;
    if (prev !== id) { S.del = id; render(); return; }
    if (isPlaying('take', id)) AE.stop();
    p.takes = p.takes.filter((t) => t.id !== id);
    if (p.chosen === id) p.chosen = null;
    DB.del('audio', id); save(); render();
  },
  transcribe(el, e, prev) {
    const p = curPart();
    if (!p) return;
    if (p.notes && p.notes.edited && !p.notes.example && prev !== 'tr') { S.del = 'tr'; render(); return; }
    detect(p);
  },
  playHere() { const p = curPart(); p.notes = { list: [], bars: 2, played: true }; S.mode = 'keys'; S.layer = 'notes'; save(); render(); toNotes(); },
  mode(el) { S.mode = el.dataset.m; S.sel = null; if (S.mode === 'edit') S.recLoop = false; refreshLive(); render(); },
  layer(el) { S.layer = el.dataset.l; S.sel = null; S.kbOct = null; if (S.layer === 'bass' && S.mode === 'pads') S.mode = 'edit'; render(); },
  recLoop() {
    const p = curPart();
    if (!p || !hasGrid(p)) return;
    S.recLoop = !S.recLoop;
    if (S.recLoop && !isPlaying('part', p.id)) playPartLoop(p); else { refreshLive(); render(); }
  },
  undo() { undo(); },
  clearNotes() { const p = curPart(); if (!p || !hasGrid(p)) return; pushUndo(p); editList(p).length = 0; touched(p); S.sel = null; save(); refreshLive(); render(); },
  kbOct(el) { const p = curPart(), cur = kbStart(p, onBass(p)) / 12 - 1; S.kbOct = clamp(cur + +el.dataset.d, 0, 6); render(); },
  rollTap(el, e) { const p = curPart(); if (p && hasGrid(p)) rollTap(p, e); },
  playPart() { const p = curPart(); if (p && hasGrid(p)) playPartLoop(p); },
  zoom() { S.zoom = !S.zoom; render(); },
  more(el) { const k = el.dataset.k; S.more[k] = !S.more[k]; render(); },
  bars(el) { const p = curPart(); p.notes.bars = +el.dataset.b; S.sel = null; save(); refreshLive(); render(); },
  fitBpm(el) { fitChange(curPart(), (n) => { n.fit.bpm = clamp(Math.round((n.fit.bpm + +el.dataset.d) * 10) / 10, 40, 240); }); },
  fitMul(el) { fitChange(curPart(), (n) => { n.fit.bpm = clamp(Math.round(n.fit.bpm * +el.dataset.m * 10) / 10, 40, 240); }); },
  fitOff(el) { fitChange(curPart(), (n) => { n.fit.off -= (+el.dataset.d * 15) / n.fit.bpm; }); },
  fitAuto() { const p = curPart(); if (p.notes.edited && !S.fitOK) { S.pendingFit = (n) => { n.fit = null; }; render(); return; } rebuildNotes(p, true); S.sel = null; S.undo = []; save(); refreshLive(); render(); },
  fitYes() { const fn = S.pendingFit, p = curPart(); S.pendingFit = null; S.fitOK = true; if (fn && p) fitChange(p, fn); else render(); },
  fitNo() { S.pendingFit = null; render(); },
  sound(el) { const p = curPart(); p.sound = el.dataset.k; save(); refreshLive(); render(); if (!AE.playing()) AE.ping(p.sound, 60 + 12 * (p.oct || 0)); },
  mix(el) { const p = curPart(), k = el.dataset.k; p.mix[k] = p.mix[k] ? 0 : 1; S.tip = k; save(); refreshLive(); render(); },
  oct(el) { const p = curPart(); p.oct = clamp((p.oct || 0) + +el.dataset.d, -2, 2); save(); refreshLive(); render(); },
  bassPat(el) { const p = curPart(); p.bass.pat = el.dataset.k; p.bass.touched = 1; save(); refreshLive(); render(); },
  bassAuto() { const p = curPart(); p.bass.custom = null; S.sel = null; save(); refreshLive(); render(); },
  editBass() { S.layer = 'bass'; if (S.mode === 'pads') S.mode = 'edit'; S.sel = null; S.kbOct = null; render(); toNotes(); },
  with(el) {
    const p = curPart(), id = el.dataset.id, i = (p.with = p.with || []).indexOf(id);
    if (i >= 0) p.with.splice(i, 1); else p.with.push(id);
    save(); refreshLive(); render();
  },
  role(el) { const p = curPart(); p.role = el.dataset.r; if (p.role === 'melody') S.layer = 'notes'; save(); refreshLive(); render(); },
  fx(el) { const p = curPart(), k = el.dataset.k; p.fx[k] = p.fx[k] ? 0 : 1; save(); refreshLive(); render(); },
  note(el) { const p = curPart(); if (p) noteEdit(p, el.dataset.k); },
  noteDone() { S.sel = null; renderNoteBar(); const p = curPart(); if (p) drawRoll(p); },

  playSong(el) { if (isPlaying('song', 'song') && el.dataset.from === '0' && !el.dataset.sec) { AE.stop(); return; } playSong(+el.dataset.from); save(); },
  openSec(el) { S.openSec = S.openSec === el.dataset.id ? null : el.dataset.id; S.endTip = null; render(); },
  secType(el) { const s = secById(el.dataset.id), T = NT.TYPES[el.dataset.k]; s.type = el.dataset.k; s.kick = T.kick; s.hat = T.hat; s.clap = T.clap; s.bass = T.bass; save(); refreshLive(); render(); },
  secBars(el) { secById(el.dataset.id).bars = +el.dataset.b; save(); stopSong(); render(); },
  secLayer(el) { const s = secById(el.dataset.id), k = el.dataset.k; s[k] = s[k] ? 0 : 1; save(); refreshLive(); render(); },
  secPart(el) {
    const s = secById(el.dataset.id), id = el.dataset.p, i = (s.parts = s.parts || []).indexOf(id);
    if (i >= 0) s.parts.splice(i, 1); else s.parts.push(id);
    save(); refreshLive(); render();
  },
  secSoft(el) { const s = secById(el.dataset.id); s.soft = !s.soft; save(); refreshLive(); render(); },
  secGrad(el) { const s = secById(el.dataset.id); s.grad = !s.grad; save(); refreshLive(); render(); },
  secEnd(el) { const s = secById(el.dataset.id), k = el.dataset.k; s.end = s.end || {}; s.end[k] = s.end[k] ? 0 : 1; S.endTip = k; save(); refreshLive(); render(); },
  secMove(el) { const i = PJ.song.indexOf(secById(el.dataset.id)), j = i + +el.dataset.d; if (j < 0 || j >= PJ.song.length) return; const t = PJ.song[i]; PJ.song[i] = PJ.song[j]; PJ.song[j] = t; save(); stopSong(); render(); },
  secDup(el) { const s = secById(el.dataset.id), c = JSON.parse(JSON.stringify(s)); c.id = uid(); PJ.song.splice(PJ.song.indexOf(s) + 1, 0, c); save(); stopSong(); render(); },
  secDel(el, e, prev) {
    const id = el.dataset.id;
    if (PJ.song.length < 2) return;
    if (prev !== id) { S.del = id; render(); return; }
    PJ.song = PJ.song.filter((s) => s.id !== id); save(); stopSong(); render();
  },
  secAdd() { const s = newSec('drop', 16, PJ.parts[0] ? [PJ.parts[0].id] : []); PJ.song.push(s); S.openSec = s.id; save(); stopSong(); render(); },
  kit(el) { PJ.mix.kit = el.dataset.k; PJ.mix.touched = 1; save(); render(); },
  bsound(el) { PJ.mix.bsound = el.dataset.k; PJ.mix.touched = 1; save(); render(); },
  expMidi() { expMidi(); },
  expWav() { expWav(); },
  shareFile() { shareFile(); },
  expClose() { expClose(); render(); },

  openLesson(el) { AE.stop(); const l = lessonById(el.dataset.id); S.lesson = l.id; S.ld = Object.assign({}, l.d); render(); $('#screen').scrollTop = 0; },
  closeLesson() { AE.stop(); S.lesson = null; render(); },
  playLesson(el) { playLesson(el.dataset.id); },
  ld(el) { const k = el.dataset.k; if (el.dataset.v) S.ld[k] = el.dataset.v; else S.ld[k] = S.ld[k] ? 0 : 1; refreshLive(); if (S.play && S.play.kind === 'lesson') AE.setMix(lessonMix(S.play.id)); render(); },
  lessonDone(el) {
    AE.stop();
    PJ.lessons[el.dataset.id] = true; save();
    const i = LESSONS.findIndex((l) => l.id === el.dataset.id), nx = LESSONS[i + 1];
    if (nx && nx.st <= (PJ.stage || 1)) { S.lesson = nx.id; S.ld = Object.assign({}, nx.d); }
    else { S.lesson = null; toast(nx ? 'שיעורי השלב הזה הושלמו' : 'כל השיעורים הושלמו'); }
    render(); $('#screen').scrollTop = 0;
  },
  task(el) { const id = el.dataset.id; PJ.plan[id] = !PJ.plan[id]; save(); render(); },

  cloudYes() {
    CL.st.on = true; CL.st.offAt = 0; if (!CL.st.code) CL.st.code = newCode(); stSave();
    CL.ver++; track('cloudOn', { v: APP_VERSION }); cloudSync();
    render(); toast('הגיבוי בענן פעיל');
  },
  cloudOff() { track('cloudOff'); cloudSync().then(() => { CL.st.on = false; CL.st.offAt = Date.now(); stSave(); render(); }); toast('הגיבוי בענן כבוי'); },
  async cloudNow() { toast('מגבה…'); await cloudSync(); toast(CL.st.err ? 'הגיבוי לא הצליח. בדקי את החיבור לרשת.' : 'גובה', 2200); },
  clRestore() { S.clRestore = !S.clRestore; render(); },
  async cloudRestore(el, e, prev) {
    if (cleanCode(S.clCode).length < 20) { toast('צריך את כל הקוד (24 תווים)'); return; }
    if (prev !== 'clr') { S.del = 'clr'; render(); return; }
    toast('משחזר מהענן…', 20000);
    try {
      const pj = await cloudRestore(S.clCode);
      AE.stop(); PJ = migrate(pj); AE.setMix(PJ.mix); CL.sentVer = CL.ver; save();
      S.modal = null; S.part = null; S.clRestore = false; S.clCode = ''; S.tab = 'parts'; render();
      track('restore', { takes: Object.keys(CL.st.sent).length });
      toast('השיר שוחזר מהענן');
    } catch (err) {
      toast(err.message === 'empty' ? 'לא נמצא שיר עם הקוד הזה' : 'השחזור נכשל. בדקי את הקוד ואת החיבור לרשת.', 4000);
    }
  },
  fbOpen() { S.modal = 'fb'; render(); const t = $('#fbText'); if (t) t.focus(); },
  fbSend() {
    const t = ($('#fbText') || {}).value;
    if (!t || !t.trim()) { toast('כתבי כמה מילים על מה שקרה'); return; }
    if (!cloudOn()) { toast('הגיבוי בענן כבוי, ולכן ההודעה לא נשלחה. אפשר להפעיל אותו כאן למעלה.', 4500); return; }
    track('msg', { text: t.trim().slice(0, 2000), ctx: fbContext() });
    cloudSync(); S.modal = null; render(); toast('נשלח. תודה!');
  },
};
const INP = {
  clCode(el) { S.clCode = el.value; },
  cut(el) { const p = curPart(); p.mix.cut = +el.value; const L = AE.live(); if (L && isPlaying('part', p.id)) L.man.cut = cutHz(p.mix.cut); },
  lcut(el) { S.ld.cut = +el.value; const L = AE.live(); if (L && S.play && S.play.kind === 'lesson') L.man.cut = cutHz(S.ld.cut); },
  vol(el) { const p = curPart(); p.vol = +el.value; refreshLive(); },
  mixv(el) { PJ.mix[el.dataset.k] = +el.value; PJ.mix.touched = 1; },
  pvol(el) { const p = partById(el.dataset.id); if (p) { p.vol = +el.value; PJ.mix.touched = 1; refreshLive(); } },
};
const CHG = {
  partName(el) { const p = curPart(); p.name = el.value.trim() || p.name; save(); },
  takeNote(el) { const p = curPart(), t = p.takes.find((x) => x.id === el.dataset.id); if (t) { t.note = el.value; save(); } },
  async importTake(el) {
    const f = el.files && el.files[0], p = curPart();
    if (!f || !p) return;
    toast('קורא את הקובץ…');
    track('file', { type: f.type, kb: Math.round(f.size / 1024) });
    try { const a = await AU.decodeFile(f); const t = await addTake(p, a.pcm, a.sr); if (t) toast('טייק ' + t.n + ' נשמר'); }
    catch (e) { track('fileErr', { type: f.type, m: String(e && e.message).slice(0, 120) }); toast('לא הצלחתי לקרוא את הקובץ. נסי קובץ m4a, mp3 או wav.', 4000); }
    render();
  },
  sens(el) { const v = +el.value; fitChange(curPart(), (n) => { n.sens = v; }); },
  saveEnd() { save(); },
  setName(el) { PJ.name = el.value.trim() || PJ.name; save(); $('#title').textContent = PJ.name; },
  setDl(el) { if (el.value) { PJ.deadline = el.value; PJ.dlSet = 1; save(); render(); } },
  restore(el) { const f = el.files && el.files[0]; if (f) doRestore(f); },
};

async function init() {
  await DB.open();
  const saved = await DB.get('kv', 'project');
  PJ = migrate(saved || defaultProject());
  if (PJ._refit) {
    for (const p of PJ.parts) if (p.notes && p.notes.raw && p.notes.fit && !p.notes.edited) rebuildNotes(p, true);
    delete PJ._refit; save();
  }
  AE.setMix(PJ.mix);
  await cloudInit();
  stageCheck();
  render();
  setTimeout(() => { for (const p of PJ.parts) autoDetect(p); }, 2500);
  const seenV = await DB.get('kv', 'seenV');
  if (saved && seenV !== APP_VERSION) toast('האפליקציה עודכנה לגרסה ' + APP_VERSION, 3500);
  if (seenV !== APP_VERSION) DB.set('kv', 'seenV', APP_VERSION);
  document.addEventListener('click', (e) => {
    if (e.target.id === 'modal') { S.modal = null; S.del = null; render(); return; }
    const el = e.target.closest('[data-a]');
    if (!el || el.disabled) return;
    const fn = ACT[el.dataset.a];
    if (!fn) return;
    const prev = S.del; S.del = null;
    trackAct(el);
    fn(el, e, prev);
    if (prev && !S.del) render(); // a pending delete was cancelled by another action
  });
  document.addEventListener('input', (e) => { const el = e.target.closest('[data-i]'); if (el && INP[el.dataset.i]) { INP[el.dataset.i](el, e); if (el.dataset.i !== 'clCode') trackInput(el.dataset.i, el); } });
  document.addEventListener('change', (e) => {
    const el = e.target.closest('[data-c]');
    if (!el || !CHG[el.dataset.c]) return;
    if (el.type === 'text' || el.type === 'date') track('c', { n: el.dataset.c, v: String(el.value).slice(0, 60) });
    CHG[el.dataset.c](el, e);
  });
  // chord buttons and keyboard keys: sound on touch, not on release
  document.addEventListener('pointerdown', surfDown, { passive: false });
  document.addEventListener('pointerup', surfUp);
  // the phone lets sound start only after a touch has ended, so wake the audio on the first one
  document.addEventListener('pointerup', () => { AE.wake(); }, { passive: true });
  document.addEventListener('pointercancel', surfUp);
  document.addEventListener('contextmenu', (e) => { if (e.target.closest && e.target.closest('[data-pad],[data-key]')) e.preventDefault(); });
  let rz = 0;
  window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(drawAll, 150); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && !REC.active()) AE.stop(); });
  if (!PREVIEW && 'serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
}
init();
