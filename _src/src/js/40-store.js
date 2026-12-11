'use strict';
/* Storage on the device (IndexedDB), the project model and the timelines built from it. */
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mmss = (s) => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
/* a page inside Claude cannot use the microphone or save files */
const PREVIEW = (() => { try { if (window.self !== window.top) return true; } catch (e) { return true; } return /claude|anthropic/i.test(location.hostname); })();

const DB = (() => {
  let db = null;
  const mem = { kv: {}, audio: {} };
  function open() {
    return new Promise((res) => {
      let done = false;
      const fin = (v) => { if (!done) { done = true; res(v); } };
      try {
        const r = indexedDB.open('chen-house-v1', 1);
        r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('audio'); };
        r.onsuccess = () => { db = r.result; fin(true); };
        r.onerror = () => fin(false); r.onblocked = () => fin(false);
        setTimeout(() => fin(false), 2500);
      } catch (e) { fin(false); }
    });
  }
  function run(store, mode, fn) {
    return new Promise((res) => {
      try {
        const tx = db.transaction(store, mode), rq = fn(tx.objectStore(store));
        tx.oncomplete = () => res(rq ? rq.result : undefined);
        tx.onerror = tx.onabort = () => res(undefined);
      } catch (e) { res(undefined); }
    });
  }
  return {
    open,
    get: (st, k) => (db ? run(st, 'readonly', (s) => s.get(k)) : Promise.resolve(mem[st][k])),
    set: (st, k, v) => { mem[st][k] = v; return db ? run(st, 'readwrite', (s) => s.put(v, k)) : Promise.resolve(); },
    del: (st, k) => { delete mem[st][k]; return db ? run(st, 'readwrite', (s) => s.delete(k)) : Promise.resolve(); },
    ok: () => !!db,
  };
})();

let PJ = null; // the project
let saveT = 0;
function save() {
  if (typeof stageCheck === 'function') stageCheck();
  cloudDirty();
  clearTimeout(saveT);
  // keys that start with _ are working marks, not data
  saveT = setTimeout(() => { try { DB.set('kv', 'project', JSON.parse(JSON.stringify(PJ, (k, v) => (k[0] === '_' ? undefined : v)))); } catch (e) {} }, 250);
}

/* A short original riff so the app makes sound before the first recording. */
function exampleNotes() {
  const A = [57, 60, 64, 67], F = [53, 57, 60, 64], G = [55, 59, 62, 67];
  const hits = [[0, A, 0.5], [0.75, A, 0.25], [1.5, A, 0.5], [2.5, A, 0.25], [3.25, A, 0.5],
    [4, F, 0.5], [4.75, F, 0.25], [5.5, F, 0.5], [6.5, G, 0.25], [7.25, G, 0.5]];
  const list = [];
  for (const h of hits) for (const p of h[1]) list.push({ b: h[0], l: h[2], p, v: 0.8 });
  return list;
}
/* A short original melody for the lessons, until she has her own. */
function exampleMelody() {
  return [[0.5, 76, 0.5], [1.5, 72, 0.25], [2, 74, 0.5], [3.25, 72, 0.5], [4.5, 72, 0.5], [5.5, 69, 0.25], [6, 71, 0.5], [7, 74, 0.75]].map((n) => ({ b: n[0], p: n[1], l: n[2], v: 0.8 }));
}
const MIX0 = { drums: 0.8, bass: 0.8, loud: 0.3, kit: 'x0x', bsound: 'saw' };
function newPart(name, sound, role) {
  return { id: uid(), name, role: role || 'chords', takes: [], chosen: null, sound: sound || 'stab', oct: 0, notes: null, n: 0,
    bass: { pat: 'off', custom: null }, vol: 0.8, fx: { rev: 0, del: 0 }, with: [],
    mix: { kick: 1, hat: 1, clap: 1, bass: 1, side: 1, cut: 1 } };
}
function newSec(type, bars, parts, soft) {
  const T = NT.TYPES[type];
  return { id: uid(), type, bars, parts: parts || [], soft: !!soft, kick: T.kick, hat: T.hat, clap: T.clap, bass: T.bass, grad: false, end: {} };
}
function defaultProject() {
  const hook = newPart('הוק', 'stab'), intro = newPart('פתיחה', 'pad'), chorus = newPart('פזמון', 'house');
  hook.notes = { list: exampleNotes(), bars: 2, example: true };
  const d = new Date(Date.now() + 30 * 864e5), h = [hook.id];
  return {
    v: 4, name: 'הטראק של חן', bpm: 124, created: Date.now(), stage: 1,
    deadline: d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'),
    parts: [hook, intro, chorus],
    song: [newSec('intro', 16, h), newSec('build', 8, h), newSec('drop', 16, h), newSec('break', 16, h, true),
      newSec('build', 8, h), newSec('drop', 16, h), newSec('outro', 16, h)],
    mix: Object.assign({}, MIX0), plan: {}, lessons: {},
  };
}
/* brings a project saved by an older version up to date */
function ymd(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function autoDeadline(pj) { if (!pj.dlSet) pj.deadline = ymd(new Date((pj.started || Date.now()) + 30 * 864e5)); }
function migrate(pj) {
  pj.plan = pj.plan || {}; pj.lessons = pj.lessons || {};
  pj.mix = Object.assign({}, MIX0, pj.mix || {});
  if (pj.mix.kit === 'clean' && !pj.mix.touched && (pj.v || 1) < 3) pj.mix.kit = 'x0x'; // the sampled kit came in version 3
  const ids = {};
  for (const p of pj.parts) ids[p.id] = 1;
  for (const p of pj.parts) {
    p.role = p.role || (/מלודיה|melody/i.test(p.name) ? 'melody' : 'chords');
    p.bass = p.bass || { pat: 'off', custom: null };
    if (p.vol == null) p.vol = 0.8;
    p.fx = p.fx || { rev: 0, del: 0 };
    p.with = (p.with || []).filter((id) => ids[id] && id !== p.id);
    p.mix = Object.assign({ kick: 1, hat: 1, clap: 1, bass: 1, side: 1, cut: 1 }, p.mix || {});
  }
  for (const s of pj.song) {
    if (!s.parts) { s.parts = s.part ? [s.part] : []; s.soft = s.sound === 'pad'; delete s.part; delete s.sound; }
    s.parts = s.parts.filter((id) => ids[id]);
    s.end = s.end || {}; s.grad = !!s.grad;
  }
  if (!pj.stage) pj.stage = 1;
  // the month starts at the first take, unless she set the date herself (before v4: a date other than 30 days after creation)
  if ((pj.v || 1) < 4 && pj.deadline && pj.created && pj.deadline !== ymd(new Date(pj.created + 30 * 864e5))) pj.dlSet = 1;
  if (!pj.started) { const at = pj.parts.flatMap((p) => p.takes.map((t) => t.at)).filter(Boolean); if (at.length) pj.started = Math.min.apply(null, at); }
  autoDeadline(pj);
  // version 4 of the project (app 7): notes follow her tempo and the loop length changed; rebuild notes she did not edit
  if ((pj.v || 1) < 4) pj._refit = true;
  pj.v = 4;
  return pj;
}
const partById = (id) => PJ.parts.find((p) => p.id === id) || null;
const hasNotes = (p) => !!(p && p.notes && p.notes.list && p.notes.list.length);
const hasGrid = (p) => !!(p && p.notes && p.notes.list);
const realNotes = (p) => hasNotes(p) && !p.notes.example;
const cutHz = (x) => (x >= 0.995 ? 18000 : 220 * Math.pow(80, x));
const stageOK = (n) => (PJ.stage || 1) >= n;

/* the bass line that belongs to an element: her own edit, or one of the patterns */
function bassOf(part) {
  if (!hasNotes(part)) return [];
  return (part.bass && part.bass.custom) || NT.bassLine(part.notes.list, part.notes.bars, (part.bass && part.bass.pat) || 'off');
}
function layerOf(p, soft) {
  return { id: p.id, notes: p.notes.list, loopBars: p.notes.bars, sound: soft && p.role !== 'melody' ? 'pad' : p.sound, oct: p.oct || 0,
    vol: p.vol, rev: p.fx && p.fx.rev, del: p.fx && p.fx.del, role: p.role };
}
/* one element in a loop, with the elements she chose to hear along with it */
function partSeg(part, over) {
  const m = part.mix, mates = (part.with || []).map(partById).filter((q) => q && q.id !== part.id && hasNotes(q));
  const ls = (hasNotes(part) ? [part] : []).concat(mates).map((q) => layerOf(q));
  const bp = [part].concat(mates).find((q) => q.role !== 'melody' && hasNotes(q));
  const bars = Math.max.apply(null, [hasGrid(part) ? part.notes.bars : 1].concat(ls.map((L) => L.loopBars)));
  return Object.assign({ type: 'drop', bars, layers: ls, bassNotes: bp ? bassOf(bp) : [], bassBars: bp ? bp.notes.bars : 1,
    kick: m.kick, hat: m.hat ? 2 : 0, clap: m.clap, bass: m.bass, side: m.side, filt: 'man', crash: 0, rev: 0.14,
    click: !!(typeof S !== 'undefined' && S.recLoop && !m.kick) }, over || {});
}
function partTL(part, over) { return { bpm: PJ.bpm, loop: true, segs: [partSeg(part, over)] }; }
function songTL() {
  return { bpm: PJ.bpm, loop: false, segs: PJ.song.map((sec) => {
    const ps = (sec.parts || []).map(partById).filter(hasNotes), bp = ps.find((q) => q.role !== 'melody');
    return { type: sec.type, bars: sec.bars, layers: ps.map((q) => layerOf(q, sec.soft)), bassNotes: bp ? bassOf(bp) : [], bassBars: bp ? bp.notes.bars : 1,
      kick: sec.kick, hat: sec.hat, clap: sec.clap, bass: sec.bass, grad: sec.grad, end: sec.end || {}, secId: sec.id };
  }) };
}
function songLen() {
  const bars = PJ.song.reduce((s, x) => s + x.bars, 0);
  return { bars, sec: (bars * 4 * 60) / PJ.bpm };
}
/* the chords she has played, for the chord buttons, and the key of the track */
function songChords() {
  return NT.chords(PJ.parts.filter((p) => p.role !== 'melody' && hasNotes(p)).map((p) => ({ list: p.notes.list, bars: p.notes.bars })), 8);
}
function songKey() {
  let all = [];
  const src = PJ.parts.some(realNotes) ? PJ.parts.filter(realNotes) : PJ.parts.filter(hasNotes);
  for (const p of src) all = all.concat(p.notes.list.filter((n) => n.b < p.notes.bars * 4));
  return NT.key(all);
}

/* ---- from a recorded take to notes ---- */
/* three scripts, loaded on first use: TensorFlow.js, the model, and the small wrapper */
const TF_URL = PREVIEW ? 'https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@3.21.0/dist/tf.es2017.min.js' : 'tf.es2017.min.js';
let bpLoad = null;
function loadScript(src) {
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = src; s.onload = () => res(); s.onerror = () => { s.remove(); rej(new Error('load')); };
    document.head.appendChild(s);
  });
}
function loadBP() {
  if (window.BPLib) return Promise.resolve();
  if (!bpLoad) bpLoad = (async () => {
    if (!window.tf) await loadScript(TF_URL);
    if (!window.BP_MODEL) await loadScript('bp-model.js');
    await loadScript('bp.js');
  })().catch(() => { bpLoad = null; throw new Error('load'); });
  return bpLoad;
}
function rebuildNotes(part, refit) {
  const n = part.notes;
  const f = NT.filterRaw(n.raw, n.sens);
  if (refit || !n.fit) n.fit = NT.estimateTempo(f, PJ.bpm);
  if (refit || !n.bars) n.bars = NT.loopBars(NT.grid(f, n.fit));
  // notes pushed before the start wrap to the end of the loop
  n.list = NT.grid(f, n.fit, n.bars * 4);
  if (n.tr) for (const q of n.list) q.p = Math.max(21, Math.min(108, q.p + n.tr)); // her transposition stays
  n.fit.avg = NT.follow(f, n.fit).bpm; // the tempo she held on average
  n.edited = false;
  delete n.example;
}
/* move an element up or down in semitones: its notes, its own bass line, and the notes rebuilt later */
function transposePart(p, d) {
  if (!d || !hasNotes(p)) return;
  const mv = (q) => { q.p = Math.max(21, Math.min(108, q.p + d)); };
  p.notes.list.forEach(mv);
  if (p.bass && p.bass.custom) p.bass.custom.forEach(mv);
  p.notes.tr = (p.notes.tr || 0) + d;
}
async function takePCM(id) {
  const ab = await DB.get('audio', id);
  return ab ? AU.unwav(ab) : null;
}
/* note detection runs in the background, one element at a time */
const DET = { q: [] };
async function transcribe(part, onProg, takeId) {
  const id = takeId || part.chosen;
  const a = await takePCM(id);
  if (!a) throw new Error('noaudio');
  onProg(0, 'load');
  await loadBP();
  const x = AU.to22k(a.pcm.subarray(0, Math.min(a.pcm.length, a.sr * 90)), a.sr);
  const raw = await window.BPLib.transcribe(x, (p) => onProg(p, 'run'));
  part.notes = { raw: raw.map((n) => ({ t: +n.t.toFixed(3), d: +n.d.toFixed(3), p: n.p, a: +n.a.toFixed(3) })), sens: 0.5, take: id };
  rebuildNotes(part, true);
  save();
}

/* ---- saving a file to the phone ---- */
function saveFile(name, data, type) {
  const blob = data instanceof Blob ? data : new Blob([data], { type: type || 'application/octet-stream' });
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 4000);
}
/* plain Latin names: some DAWs and phones mangle others */
const fileName = (ext) => ((PJ.name || '').replace(/[^A-Za-z0-9 _-]/g, '').trim().replace(/\s+/g, '-') || 'house-track') + '-' + PJ.bpm + 'bpm.' + ext;
