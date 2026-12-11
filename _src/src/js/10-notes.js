'use strict';
/* Pure note logic: clean-up of transcribed notes, tempo fit, grid, timeline events, MIDI.
   No DOM and no audio here, so it runs in node tests too. */
const NT = {};

NT.NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
NT.HE = ['דו', 'דו#', 'רה', 'רה#', 'מי', 'פה', 'פה#', 'סול', 'סול#', 'לה', 'לה#', 'סי'];
NT.name = (p) => NT.NAMES[((p % 12) + 12) % 12] + (Math.floor(p / 12) - 1);
NT.heName = (p) => NT.HE[((p % 12) + 12) % 12];

/* Section types of a house track and what plays in each by default. */
NT.TYPES = {
  intro: { name: 'Intro', he: 'פתיחה', kick: 1, hat: 1, clap: 0, bass: 0, filt: 'closed', side: 1, rev: 0.16 },
  build: { name: 'Build', he: 'בנייה', kick: 0, hat: 0, clap: 0, bass: 0, filt: 'rise', roll: 1, riser: 1, side: 0, rev: 0.26 },
  drop: { name: 'Drop', he: 'שיא', kick: 1, hat: 1, clap: 1, bass: 1, filt: 'open', side: 1, crash: 1, rev: 0.12 },
  break: { name: 'Breakdown', he: 'הפוגה', kick: 0, hat: 0, clap: 0, bass: 0, filt: 'open', side: 0, rev: 0.42 },
  outro: { name: 'Outro', he: 'סיום', kick: 1, hat: 1, clap: 0, bass: 0, filt: 'fall', side: 1, rev: 0.16 },
};

/* raw: [{t,d,p,a}] from the model. sens 0..1: higher keeps more notes. */
NT.filterRaw = function (raw, sens) {
  if (!raw || !raw.length) return [];
  const s = sens == null ? 0.5 : sens;
  const amps = raw.map((n) => n.a).sort((x, y) => x - y);
  const ref = amps[Math.min(amps.length - 1, Math.floor(amps.length * 0.85))];
  const thr = ref * (0.95 - 0.6 * s);
  let out = raw.filter((n) => n.a >= thr && n.d >= 0.09).map((n) => ({ t: n.t, d: n.d, p: n.p, a: n.a }));
  out.sort((x, y) => x.t - y.t || x.p - y.p);
  // a weak copy an octave (or another harmonic) above a note that starts with it is an overtone
  if (s < 0.8) {
    const H = [12, 19, 24, 28, 31];
    out = out.filter((n) => !out.some((m) => m !== n && H.indexOf(n.p - m.p) >= 0 && Math.abs(n.t - m.t) < 0.06 && n.a < 0.8 * m.a));
  }
  // a weak re-trigger of the same key right after the note is one note
  const last = {};
  const res = [];
  for (const n of out) {
    const pr = last[n.p];
    if (pr && n.t - (pr.t + pr.d) < 0.03 && n.a < 0.7 * pr.a) { pr.d = n.t + n.d - pr.t; continue; }
    last[n.p] = n; res.push(n);
  }
  return res;
};

NT.onsets = function (notes) {
  const on = [];
  for (const n of notes.slice().sort((x, y) => x.t - y.t)) {
    const l = on[on.length - 1];
    if (l && n.t - l.t0 < 0.035) { l.t = (l.t * l.w + n.t * n.a) / (l.w + n.a); l.w += n.a; }
    else on.push({ t: n.t, t0: n.t, w: n.a });
  }
  return on;
};

/* Finds the tempo she played and where its grid sits.
   hint: the track BPM. People play a house hook near that tempo, so it breaks ties between x2 and /2. */
NT.estimateTempo = function (notes, hint) {
  const on = NT.onsets(notes);
  const h = hint || 120;
  if (on.length < 4) return { bpm: h, off: on.length ? on[0].t : 0, conf: 0 };
  const W = on.reduce((s, o) => s + o.w, 0);
  const score = (bpm) => {
    const T = 15 / bpm; let re = 0, im = 0;
    for (const o of on) { const a = (2 * Math.PI * o.t) / T; re += o.w * Math.cos(a); im += o.w * Math.sin(a); }
    return { r: Math.sqrt(re * re + im * im) / W, ph: Math.atan2(im, re), T };
  };
  const prior = (bpm) => { const x = Math.log2(bpm / h) / 0.45; return Math.exp(-0.5 * x * x); };
  // how well the rhythm repeats after `lag` seconds (1 = the same onsets again)
  let W2 = 0; for (const o of on) W2 += o.w * o.w;
  const ac = (lag) => {
    let s = 0;
    for (let i = 0; i < on.length; i++) for (let j = i + 1; j < on.length; j++) {
      const d = on[j].t - on[i].t - lag;
      if (d > 0.15) break;
      if (d > -0.15) s += on[i].w * on[j].w * Math.exp((-d * d) / (2 * 0.035 * 0.035));
    }
    return Math.min(1, s / W2);
  };
  // a played rhythm that fits a grid at one tempo also fits at 3/2 of it. A riff repeats
  // every bar or two, so prefer the tempo whose bar matches the repeat.
  const rs = [];
  for (let b = 60; b <= 180.001; b += 0.1) rs.push({ bpm: b, r: score(b).r });
  const rmax = Math.max.apply(null, rs.map((x) => x.r));
  let cands = [];
  for (let i = 1; i < rs.length - 1; i++) if (rs[i].r >= rs[i - 1].r && rs[i].r > rs[i + 1].r && rs[i].r > 0.5 * rmax) cands.push(rs[i]);
  if (!cands.length) cands = [rs.reduce((a, x) => (x.r > a.r ? x : a), rs[0])];
  cands.sort((x, y) => y.r - x.r); cands = cands.slice(0, 14);
  let fine = null;
  for (const c of cands) {
    let bb = c;
    for (let b = c.bpm - 0.12; b <= c.bpm + 0.12; b += 0.01) { const r = score(b).r; if (r > bb.r) bb = { bpm: b, r }; }
    const rep = Math.max(ac(240 / bb.bpm), ac(480 / bb.bpm));
    const v = bb.r * (0.35 + 0.65 * prior(bb.bpm)) * (0.4 + 0.6 * rep);
    if (!fine || v > fine.v) fine = { v, bpm: bb.bpm };
  }
  const s = score(fine.bpm);
  let ph = (s.ph / (2 * Math.PI)) * s.T; // a grid line sits at ph + k*T
  const k = Math.round((on[0].t - ph) / s.T);
  return { bpm: Math.round(fine.bpm * 10) / 10, off: ph + k * s.T, conf: s.r };
};

/* A tempo that follows her. People who play freely speed up and slow down a little, so one fixed
   tempo drifts off the grid after a few bars. This tracks the beat through the take: at each attack
   it moves the beat a little toward the nearest 1/16 (stronger attacks more) and adjusts the tempo
   (at most 8% from the one found for the whole take). Returns a function: seconds -> beats.
   Tuned on her first real take (6 to 11 Dec 2026: a two-hand phrase with grace notes, about 102 BPM)
   and on synthetic takes with 3 to 5% tempo changes. */
NT.follow = function (notes, fit) {
  const P0 = 60 / fit.bpm, on = NT.onsets(notes);
  const fixed = (t) => (t - fit.off) / P0;
  if (on.length < 4) return fixed;
  const ws = on.map((o) => o.w).sort((a, b) => a - b), wm = ws[Math.floor(ws.length / 2)] || 1;
  let ta = fit.off, ka = 0, P = P0;
  const knots = [[ta, ka]];
  for (const o of on) {
    if (o.t < ta) continue;
    const x = ka + (o.t - ta) / P, k = Math.round(x * 4) / 4, d = x - k, el = Math.max(0.25, x - ka);
    const trust = 0.3 * Math.min(1, o.w / wm);
    P = Math.min(P0 * 1.08, Math.max(P0 * 0.92, P * (1 + (0.35 * trust * d) / el)));
    ta = o.t; ka = k + (1 - trust) * d;
    knots.push([ta, ka]);
  }
  const last = knots[knots.length - 1], Pend = P;
  const map = (t) => {
    if (t <= knots[0][0]) return fixed(t);
    for (let i = 1; i < knots.length; i++) if (t <= knots[i][0]) { const a = knots[i - 1], b = knots[i]; return b[0] > a[0] ? a[1] + ((t - a[0]) / (b[0] - a[0])) * (b[1] - a[1]) : b[1]; }
    return last[1] + (t - last[0]) / Pend;
  };
  // the tempo she held on average, for the screen
  map.bpm = last[1] > 2 ? Math.round((60 * last[1]) / (last[0] - knots[0][0]) * 10) / 10 : fit.bpm;
  return map;
};
/* The notes on the grid, with the tempo that follows. wrap: loop length in beats (notes before 0 go to the end). */
NT.grid = function (notes, fit, wrap) { return NT.toGrid(notes, fit.bpm, fit.off, true, wrap, NT.follow(notes, fit)); };

/* Seconds to beats on a 1/16 grid. Returns [{b,l,p,v}] (beat, length in beats, midi pitch, 0..1).
   map: seconds -> beats (from NT.follow); without it, one fixed tempo. */
NT.toGrid = function (notes, bpm, off, quant, wrap, map) {
  if (!notes.length) return [];
  const spb = 60 / bpm;
  const amax = Math.max.apply(null, notes.map((n) => n.a)) || 1;
  const q = quant === false ? null : 0.25;
  const out = {};
  for (const n of notes) {
    let b = map ? map(n.t) : (n.t - off) / spb, l = map ? map(n.t + n.d) - b : n.d / spb;
    if (q) { b = Math.round(b / q) * q; l = Math.max(q, Math.round(l / q) * q); }
    if (b < -0.01) { if (!wrap) continue; while (b < -0.01) b += wrap; }
    b = Math.max(0, b);
    const key = n.p + '@' + b.toFixed(3);
    const v = Math.max(0.45, Math.min(1, n.a / amax));
    if (!out[key] || out[key].l < l) out[key] = { b, l, p: n.p, v: Math.round(v * 100) / 100 };
  }
  const list = Object.keys(out).map((k) => out[k]).sort((x, y) => x.b - y.b || x.p - y.p);
  NT.fixOverlaps(list);
  return list;
};

NT.fixOverlaps = function (list) {
  const byP = {};
  for (const n of list) {
    const pr = byP[n.p];
    if (pr && pr.b + pr.l > n.b) pr.l = Math.max(0.25, n.b - pr.b);
    byP[n.p] = n;
  }
};

/* Loop length in bars (1, 2, 4, 8 or 16). A phrase often ends with one note on the first beat after it:
   that note is its ending, not a reason to double the loop. Her first take (4 bars and one beat)
   got 8 bars before, and half the loop was drums alone. */
NT.loopBars = function (list) {
  let end = 0;
  for (const n of list) end = Math.max(end, n.b + 0.25);
  for (const c of [1, 2, 4, 8, 16]) if (end <= c * 4 + 1) return c;
  return 16;
};

/* Semitones to move notes in key `from` so they use the notes of key `to` (same key, or its relative
   major or minor). Between -6 and +5, the smaller move. */
NT.keyShift = function (from, to) {
  const maj = (k) => (k.minor ? k.pc + 3 : k.pc) % 12;
  let d = (((maj(to) - maj(from)) % 12) + 12) % 12;
  if (d > 5) d -= 12;
  return d;
};

/* Bass follows the lowest note of each half bar. Returns one midi pitch (A1..G#2) or null per half bar. */
NT.roots = function (list, bars) {
  const n = bars * 2, out = [];
  for (let w = 0; w < n; w++) {
    const a = w * 2, b = a + 2; let low = null;
    for (const x of list) {
      const ov = Math.min(b, x.b + x.l) - Math.max(a, x.b);
      if (ov >= 0.25 && (low == null || x.p < low)) low = x.p;
    }
    out.push(low);
  }
  let prev = null;
  for (let i = n - 1; i >= 0; i--) if (out[i] != null) { prev = out[i]; break; }
  for (let i = 0; i < n; i++) { if (out[i] == null) out[i] = prev; else prev = out[i]; }
  return out.map((p) => { if (p == null) return null; let r = (p % 12) + 36; if (r > 44) r -= 12; return r; });
};

/* ---- bass ---- */
NT.BASS = {
  off: { name: 'בין המכות', he: 'הבס מנגן בין מכות ה-kick. הדפוס הקלאסי של האוס.' },
  oct: { name: 'קופץ', he: 'הבס קופץ אוקטבה למעלה בכל פעם שנייה. נותן תנועה.' },
  long: { name: 'ארוך', he: 'צליל בס ארוך לכל אקורד. ה-sidechain גורם לו לפעום.' },
};
/* A bass line for one loop, written out as notes, from the lowest note of each half bar. */
NT.bassLine = function (notes, bars, pat) {
  const roots = NT.roots(notes || [], bars), out = [];
  for (let w = 0; w < roots.length; w++) {
    const r = roots[w], b0 = w * 2;
    if (r == null) continue;
    if (pat === 'long') out.push({ b: b0, l: 1.75, p: r, v: 0.85 });
    else if (pat === 'oct') { out.push({ b: b0 + 0.5, l: 0.4, p: r, v: 0.9 }); out.push({ b: b0 + 1.5, l: 0.4, p: r + 12, v: 0.72 }); }
    else { out.push({ b: b0 + 0.5, l: 0.42, p: r, v: 0.9 }); out.push({ b: b0 + 1.5, l: 0.42, p: r, v: 0.9 }); }
  }
  return out;
};

/* ---- chords and key ---- */
NT.QUAL = (() => {
  const t = {}, add = (iv, name, pri) => { t[iv.slice().sort((a, b) => a - b).join(',')] = { name, pri }; };
  add([0, 4, 7], '', 9); add([0, 3, 7], 'm', 9); add([0, 4, 7, 11], 'maj7', 8); add([0, 3, 7, 10], 'm7', 8); add([0, 4, 7, 10], '7', 8);
  add([0, 3, 6], 'dim', 6); add([0, 4, 8], 'aug', 5); add([0, 2, 7], 'sus2', 6); add([0, 5, 7], 'sus4', 6);
  add([0, 4, 7, 9], '6', 5); add([0, 3, 7, 9], 'm6', 5); add([0, 3, 6, 10], 'm7b5', 5); add([0, 3, 6, 9], 'dim7', 4);
  add([0, 2, 4, 7], 'add9', 6); add([0, 2, 3, 7], 'm(add9)', 6); add([0, 2, 4, 7, 10], '9', 6); add([0, 2, 3, 7, 10], 'm9', 6); add([0, 2, 4, 7, 11], 'maj9', 6);
  add([0, 4, 10], '7', 4); add([0, 3, 10], 'm7', 4); add([0, 4, 11], 'maj7', 4); add([0, 7], '5', 3); add([0, 4], '', 2); add([0, 3], 'm', 2);
  return t;
})();
/* Name of a chord from its midi pitches: "Am7", "F/A". Unknown shapes get the bass note and "*". */
NT.chordName = function (pitches) {
  if (!pitches || !pitches.length) return '';
  const pcs = Array.from(new Set(pitches.map((p) => ((p % 12) + 12) % 12)));
  const bass = ((Math.min.apply(null, pitches) % 12) + 12) % 12;
  if (pcs.length === 1) return NT.NAMES[pcs[0]];
  let best = null;
  for (const root of pcs) {
    const q = NT.QUAL[pcs.map((p) => (p - root + 12) % 12).sort((a, b) => a - b).join(',')];
    if (!q) continue;
    const sc = q.pri + (root === bass ? 3 : 0);
    if (!best || sc > best.sc) best = { sc, root, q };
  }
  if (!best) return NT.NAMES[bass] + '*';
  return NT.NAMES[best.root] + best.q.name + (best.root !== bass ? '/' + NT.NAMES[bass] : '');
};
/* Notes that start on the same 1/16 step, as chords in order of first use. */
NT.chordsAt = function (list, bars) {
  const by = {};
  for (const n of list || []) { if (bars && n.b >= bars * 4) continue; const s = Math.round(n.b * 4); (by[s] = by[s] || []).push(n.p); }
  return Object.keys(by).map(Number).sort((a, b) => a - b).map((s) => ({ s, ps: Array.from(new Set(by[s])).sort((a, b) => a - b) }));
};
/* A chord she played, cleaned up: a melody note on top of a chord is dropped until the rest has a name. */
NT.cleanChord = function (ps) {
  let cur = ps.slice().sort((a, b) => a - b);
  while (cur.length >= 3) {
    const name = NT.chordName(cur);
    if (name.indexOf('*') < 0) return { ps: cur, name };
    cur = cur.slice(0, -1);
  }
  return null;
};
/* The chords of the track for the chord buttons: full chords with a name, one button per chord. */
NT.chords = function (lists, max) {
  const seen = {}, out = [];
  for (const L of lists) for (const c of NT.chordsAt(L.list, L.bars)) {
    const ch = c.ps.length >= 3 ? NT.cleanChord(c.ps) : null;
    if (!ch || seen[ch.name]) continue;
    seen[ch.name] = 1; out.push(ch);
    if (out.length >= (max || 8)) return out;
  }
  return out;
};
/* The key of the notes (Krumhansl profiles), minus the share of notes outside the key's scale
   (minor with its raised 7th too). Long held notes count as one beat, so a bass pedal does not decide alone.
   Her first take (E, D#, C, B, A over an E pedal) came out E major with the profiles alone. Null when there is too little to tell. */
NT.key = function (notes) {
  if (!notes || notes.length < 6) return null;
  const h = new Array(12).fill(0), SC = [[0, 2, 4, 5, 7, 9, 11], [0, 2, 3, 5, 7, 8, 10, 11]];
  let tot = 0;
  for (const n of notes) { const w = Math.max(0.25, Math.min(1, n.l || 0.25)); h[((n.p % 12) + 12) % 12] += w; tot += w; }
  const MAJ = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88], MIN = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
  const corr = (prof, rot) => {
    let mx = 0, my = 0;
    for (let i = 0; i < 12; i++) { mx += h[i]; my += prof[i]; }
    mx /= 12; my /= 12;
    let a = 0, b = 0, c = 0;
    for (let i = 0; i < 12; i++) { const x = h[(i + rot) % 12] - mx, y = prof[i] - my; a += x * y; b += x * x; c += y * y; }
    return a / Math.sqrt(b * c || 1);
  };
  let best = null;
  for (let r = 0; r < 12; r++) for (const minor of [0, 1]) {
    let out = 0;
    for (let i = 0; i < 12; i++) if (SC[minor].indexOf(i) < 0) out += h[(i + r) % 12];
    const v = corr(minor ? MIN : MAJ, r) - out / tot;
    if (!best || v > best.v) best = { v, pc: r, minor };
  }
  const steps = best.minor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11];
  return { pc: best.pc, minor: !!best.minor, scale: steps.map((x) => (x + best.pc) % 12),
    name: NT.NAMES[best.pc] + (best.minor ? 'm' : ''), he: NT.HE[best.pc] + (best.minor ? ' מינור' : ' מז\'ור') };
};

/* ---- timeline ----
   tl: {bpm, loop, segs:[seg]}
   seg: {type, bars, layers:[{id, notes, loopBars, sound, oct, vol, rev, del, role, mute}],
         bassNotes, bassBars, kick, hat, clap, bass, side, filt, rev, grad, end:{fill, nokick, riser}}
   Short form for one layer: {notes, loopBars, sound, oct} in place of layers. */
NT.prep = function (tl) {
  let st = 0;
  for (const seg of tl.segs) {
    const T = NT.TYPES[seg.type] || {};
    for (const k of ['filt', 'side', 'rev', 'roll', 'riser', 'crash']) if (seg[k] == null) seg[k] = T[k] || 0;
    seg.steps = seg.bars * 16; seg.start = st; st += seg.steps;
    NT.prepSeg(seg);
  }
  tl.total = st;
  return tl;
};
NT.index = function (notes, bars) {
  const by = {};
  for (const n of notes || []) {
    if (n.b >= bars * 4) continue;
    const s = Math.floor(n.b * 4 + 1e-6);
    (by[s] = by[s] || []).push(n);
  }
  return by;
};
NT.prepSeg = function (seg) {
  if (!seg.layers) seg.layers = seg.notes ? [{ id: seg.partId || 'music', notes: seg.notes, loopBars: seg.loopBars || 1, sound: seg.sound, oct: seg.oct || 0 }] : [];
  for (const L of seg.layers) { L.loopBars = L.loopBars || 1; L.loopSteps = L.loopBars * 16; L.byStep = NT.index(L.notes, L.loopBars); }
  if (seg.bassNotes == null) {
    const src = seg.layers.find((L) => L.role !== 'melody' && L.notes && L.notes.length);
    if (src) { seg.bassNotes = NT.bassLine(src.notes, src.loopBars, seg.bassPat || 'off'); seg.bassBars = src.loopBars; }
  }
  seg.bassBars = seg.bassBars || 1; seg.bassSteps = seg.bassBars * 16;
  seg.bassBy = NT.index(seg.bassNotes, seg.bassBars);
};

/* What sounds at one 1/16 step of the timeline. Shared by the player, the WAV render and the MIDI export. */
NT.stepEvents = function (tl, pos) {
  let seg = tl.segs[0];
  for (const s of tl.segs) if (pos >= s.start && pos < s.start + s.steps) { seg = s; break; }
  const ls = pos - seg.start, inBar = ls % 16, frac = ls / seg.steps, left = (seg.steps - ls) / 4;
  const E = seg.end || {}, lastBar = seg.bars > 1 && ls >= seg.steps - 16, ev = [];
  let kick = seg.kick, hat = seg.hat, clap = seg.clap, bass = seg.bass;
  if (seg.grad) { // layers come in one by one (or leave, in an outro)
    if (seg.type === 'outro') { if (frac >= 0.5) { bass = 0; clap = 0; } if (frac >= 0.75) hat = 0; }
    else { if (frac < 0.25) hat = 0; if (frac < 0.5) { clap = 0; bass = 0; } }
  }
  if (E.nokick && lastBar) { kick = 0; bass = 0; }
  if (seg.crash && ls === 0 && tl.segs.length > 1) ev.push({ k: 'crash', v: 0.5 });
  if (kick && inBar % 4 === 0) ev.push({ k: 'kick', v: 1 });
  else if (seg.click && inBar % 4 === 0) ev.push({ k: 'hatc', v: inBar === 0 ? 0.7 : 0.4 });
  if (clap && (inBar === 4 || inBar === 12)) ev.push({ k: 'clap', v: 0.8 });
  if (hat) {
    const full = seg.type === 'drop' || hat > 1;
    if (inBar % 4 === 2) ev.push({ k: full ? 'hato' : 'hatc', v: full ? 0.55 : 0.5 });
    else if (full && inBar % 2 === 1) ev.push({ k: 'hats', v: 0.2 });
  }
  if (seg.roll) {
    const every = frac < 0.5 ? 4 : frac < 0.75 ? 2 : 1;
    if (ls % every === 0) ev.push({ k: 'snare', v: 0.3 + 0.6 * frac });
  }
  if (E.fill && lastBar && inBar >= 8 && (inBar % 2 === 0 || inBar >= 12)) ev.push({ k: 'snare', v: 0.4 + 0.06 * (inBar - 8) });
  if (inBar === 0) {
    if (seg.riser) ev.push({ k: 'riser', bar: ls / 16, bars: seg.bars });
    else if (E.riser) { const n = Math.min(2, seg.bars), bar = ls / 16 - (seg.bars - n); if (bar >= 0) ev.push({ k: 'riser', bar, bars: n }); }
  }
  for (let li = 0; li < seg.layers.length; li++) {
    const L = seg.layers[li], here = !L.mute && L.byStep[ls % L.loopSteps];
    if (here) for (const n of here) ev.push({ k: 'note', li, n, p: n.p + 12 * (L.oct || 0), l: Math.min(n.l, left), v: n.v == null ? 0.8 : n.v, o: n.b * 4 - Math.floor(n.b * 4 + 1e-6) });
  }
  if (bass) {
    const here = seg.bassBy[ls % seg.bassSteps];
    if (here) for (const n of here) ev.push({ k: 'bass', n, p: n.p, l: Math.min(n.l, left), v: n.v == null ? 0.9 : n.v, o: n.b * 4 - Math.floor(n.b * 4 + 1e-6) });
  }
  return { seg, ls, frac, ev, kick: !!kick };
};

NT.cutoff = function (seg, frac, manual) {
  switch (seg.filt) {
    case 'closed': return 850;
    case 'rise': return 320 * Math.pow(44, frac);
    case 'fall': return 14000 * Math.pow(1 / 24, frac);
    case 'man': return manual || 18000;
    default: return 18000;
  }
};

/* ---- MIDI file (format 1, 480 ticks per beat) ---- */
NT.midi = function (tl, trackNames) {
  const PPQ = 480, step = PPQ / 4;
  const vlq = (n) => { const b = [n & 127]; while ((n >>= 7)) b.unshift((n & 127) | 128); return b; };
  const str = (s) => Array.from(new TextEncoder().encode(s));
  const track = (name, evs) => {
    evs.sort((x, y) => x.t - y.t || x.o - y.o);
    let d = [0, 0xff, 0x03].concat(vlq(str(name).length), str(name)), last = 0;
    for (const e of evs) { d = d.concat(vlq(Math.max(0, Math.round(e.t - last))), e.d); last = Math.max(last, Math.round(e.t)); }
    d = d.concat([0, 0xff, 0x2f, 0]);
    const n = d.length;
    return [0x4d, 0x54, 0x72, 0x6b, (n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].concat(d);
  };
  const us = Math.round(60000000 / tl.bpm);
  const tempo = track('Tempo', [
    { t: 0, o: 0, d: [0xff, 0x51, 3, (us >> 16) & 255, (us >> 8) & 255, us & 255] },
    { t: 0, o: 1, d: [0xff, 0x58, 4, 4, 2, 24, 8] },
  ]);
  const music = {}, bass = [], drums = [];
  const DR = { kick: 36, snare: 38, clap: 39, hatc: 42, hats: 42, hato: 46, crash: 49 };
  const add = (arr, ch, t, len, p, v) => {
    const vel = Math.max(1, Math.min(127, Math.round(v * 110)));
    arr.push({ t, o: 1, d: [0x90 | ch, p, vel] }); arr.push({ t: t + len, o: 0, d: [0x80 | ch, p, 0] });
  };
  for (let pos = 0; pos < tl.total; pos++) {
    const r = NT.stepEvents(tl, pos), t = pos * step;
    for (const e of r.ev) {
      if (e.k === 'note') {
        const id = r.seg.layers[e.li].id || 'music';
        add((music[id] = music[id] || []), 0, t + e.o * step, Math.max(30, e.l * PPQ - 10), Math.max(0, Math.min(127, e.p)), e.v);
      } else if (e.k === 'bass') add(bass, 1, t + e.o * step, Math.max(30, e.l * PPQ - 10), e.p, e.v);
      else if (DR[e.k]) add(drums, 9, t, 60, DR[e.k], e.v);
    }
  }
  const tracks = [tempo];
  for (const id of Object.keys(music)) tracks.push(track((trackNames && trackNames[id]) || 'Music', music[id]));
  if (bass.length) tracks.push(track('Bass', bass));
  if (drums.length) tracks.push(track('Drums', drums));
  const head = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, 0, tracks.length, (PPQ >> 8) & 255, PPQ & 255];
  let all = head;
  for (const t of tracks) all = all.concat(t);
  return new Uint8Array(all);
};

if (typeof module !== 'undefined') module.exports = NT;
