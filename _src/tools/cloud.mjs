#!/usr/bin/env node
// Look at what one phone sent to the cloud database: recordings, the song, her edits, and how she uses the app.
//
//   node tools/cloud.mjs pull <database URL> <code> <folder>   download (recordings only once) into <folder>
//   node tools/cloud.mjs report <folder>                         print the report
//
// <folder> after a pull: info.json, project.json, takes.json, takes/<id>.wav (22050 Hz mono),
// snap/<day>.json, log.jsonl (one event per line: [time, type, data]), and report.txt after a report.
// Uses curl, so it works the same on a Mac and in a cloud session behind a proxy.
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { createRequire } from 'module';

process.env.TZ = process.env.TZ || 'Asia/Jerusalem';
const here = path.dirname(new URL(import.meta.url).pathname);
const NT = createRequire(import.meta.url)(path.join(here, '../src/js/10-notes.js'));
const [cmd, ...args] = process.argv.slice(2);

function getJSON(url) {
  const out = execFileSync('curl', ['-sS', '-f', '--max-time', '120', url], { maxBuffer: 1 << 30 });
  return JSON.parse(out.toString('utf8'));
}
const listOf = (x) => (Array.isArray(x) ? x : Object.keys(x || {}).sort((a, b) => a - b).map((k) => x[k]));

function pull(base, code, dir) {
  base = base.replace(/\/+$/, '') + '/chen-house/' + code;
  fs.mkdirSync(path.join(dir, 'takes'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'snap'), { recursive: true });
  const info = getJSON(base + '/info.json');
  if (!info) throw new Error('nothing in the database under this code');
  fs.writeFileSync(path.join(dir, 'info.json'), JSON.stringify(info, null, 1));
  const doc = getJSON(base + '/project.json');
  if (doc && doc.json) fs.writeFileSync(path.join(dir, 'project.json'), JSON.stringify(Object.assign({ _savedAt: doc.t, _app: doc.v }, JSON.parse(doc.json)), null, 1));
  const snaps = getJSON(base + '/snap.json?shallow=true') || {};
  for (const day of Object.keys(snaps)) {
    const f = path.join(dir, 'snap', day + '.json');
    if (fs.existsSync(f) && day < dayKey(Date.now() - 864e5)) continue; // old days do not change
    const s = getJSON(base + '/snap/' + day + '.json');
    if (s && s.json) fs.writeFileSync(f, JSON.stringify(JSON.parse(s.json), null, 1));
  }
  const takes = getJSON(base + '/takes.json') || {};
  fs.writeFileSync(path.join(dir, 'takes.json'), JSON.stringify(takes, null, 1));
  let got = 0;
  for (const [id, m] of Object.entries(takes)) {
    const f = path.join(dir, 'takes', id + '.wav');
    if (fs.existsSync(f) && fs.statSync(f).size === m.bytes) continue;
    const chunks = listOf(getJSON(base + '/audio/' + id + '.json'));
    fs.writeFileSync(f, Buffer.concat(chunks.map((s) => Buffer.from(s, 'base64'))));
    got++;
  }
  const log = getJSON(base + '/log.json') || {};
  const ev = [];
  for (const k of Object.keys(log).sort()) { try { ev.push(...JSON.parse(log[k])); } catch (e) {} }
  ev.sort((a, b) => a[0] - b[0]);
  // a batch can be sent twice when the app closes in the middle of a send: keep each event once
  const seen = new Set();
  for (let i = ev.length - 1; i >= 0; i--) { const k = JSON.stringify(ev[i]); if (seen.has(k)) ev.splice(i, 1); else seen.add(k); }
  fs.writeFileSync(path.join(dir, 'log.jsonl'), ev.map((e) => JSON.stringify(e)).join('\n') + '\n');
  fs.writeFileSync(path.join(dir, 'pulled.txt'), new Date().toISOString() + '\n');
  console.log(`pulled: ${Object.keys(takes).length} recordings (${got} new), ${ev.length} events, ${Object.keys(snaps).length} days of song snapshots`);
}

function dayKey(t) { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
const hm = (t) => new Date(t).toTimeString().slice(0, 5);
const when = (t) => dayKey(t) + ' ' + hm(t);

/* how the notes she has now differ from what the note model found */
function compare(det, fin) {
  const used = new Set(), out = { det: det.length, fin: fin.length, kept: 0, len: 0, oct: 0, pitch: 0, time: 0 };
  const take = (q, test) => { for (let i = 0; i < det.length; i++) if (!used.has(i) && test(det[i], q)) { used.add(i); return det[i]; } return null; };
  const rest = [];
  for (const q of fin) { const d = take(q, (a, b) => a.p === b.p && Math.abs(a.b - b.b) < 0.01); if (d) { out.kept++; if (Math.abs(d.l - q.l) > 0.01) out.len++; } else rest.push(q); }
  const rest2 = [];
  for (const q of rest) {
    if (take(q, (a, b) => a.p === b.p && Math.abs(a.b - b.b) <= 0.5)) out.time++;
    else if (take(q, (a, b) => Math.abs(a.p - b.p) === 12 && Math.abs(a.b - b.b) <= 0.25)) out.oct++;
    else if (take(q, (a, b) => Math.abs(a.p - b.p) <= 2 && Math.abs(a.b - b.b) <= 0.25)) out.pitch++;
    else rest2.push(q);
  }
  out.added = rest2.length;
  out.deleted = det.length - used.size;
  out.deletedNotes = det.filter((d, i) => !used.has(i)).map((d) => NT.name(d.p) + '@' + d.b);
  out.addedNotes = rest2.map((q) => NT.name(q.p) + '@' + q.b);
  return out;
}

function report(dir) {
  const rd = (f, d) => (fs.existsSync(path.join(dir, f)) ? JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) : d);
  const pj = rd('project.json', null), info = rd('info.json', {}), takes = rd('takes.json', {});
  const ev = fs.existsSync(path.join(dir, 'log.jsonl')) ? fs.readFileSync(path.join(dir, 'log.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
  const L = [], P = (s) => L.push(s == null ? '' : s);
  const parts = pj ? Object.fromEntries(pj.parts.map((p) => [p.id, p])) : {};
  const pn = (id) => (parts[id] ? parts[id].name : id);

  P(`# Report ${new Date().toISOString().slice(0, 16)} (times in ${process.env.TZ})`);
  P(`App ${info.v || '?'}, first sync ${info.first ? when(info.first) : '?'}, last seen ${info.seen ? when(info.seen) : '?'}, home screen icon: ${info.app ? 'yes' : 'no'}`);
  P(`Device: ${info.ua || '?'}`);
  if (pj) P(`Song "${pj.name}", ${pj.bpm} BPM, stage ${pj.stage || 1}, deadline ${pj.deadline || '?'}, saved ${pj._savedAt ? when(pj._savedAt) : '?'}`);

  // days and time
  P(); P('## Days (active minutes = gaps under 5 min between events)');
  const days = {};
  for (let i = 0; i < ev.length; i++) {
    const d = (days[dayKey(ev[i][0])] = days[dayKey(ev[i][0])] || { min: 0, acts: 0, opens: 0, first: ev[i][0], last: 0 });
    const gap = i ? ev[i][0] - ev[i - 1][0] : 0;
    if (i && gap < 300000 && dayKey(ev[i - 1][0]) === dayKey(ev[i][0])) d.min += gap / 60000;
    if (ev[i][1] === 'a') d.acts++;
    if (ev[i][1] === 'open') d.opens++;
    d.last = ev[i][0];
  }
  for (const [k, d] of Object.entries(days)) P(`${k}  ${hm(d.first)}-${hm(d.last)}  ${Math.round(d.min)} min  ${d.acts} taps  ${d.opens} opens`);

  // what she uses
  const cnt = {}, add = (k, n) => (cnt[k] = (cnt[k] || 0) + (n || 1));
  for (const [, t, d] of ev) {
    if (t === 'a') add(d.n + (d.tab ? ':' + d.tab : d.k ? ':' + d.k : d.go ? ':' + d.go : ''));
    else if (t === 'ed') add('roll:' + d.k + (d.bass ? ':bass' : ''));
    else if (t === 'i') add('slider:' + d.n + (d.k ? ':' + d.k : ''));
    else if (t === 'hits') for (const k in d) add('touch:' + k, d[k]);
    else if (t !== 'vis') add('event:' + t);
  }
  P(); P('## Use (count)');
  P(Object.entries(cnt).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', '));

  // stages and lessons
  if (pj) {
    P(); P('## Stages, lessons, tasks');
    for (const [t, , d] of ev.filter((e) => e[1] === 'a' && /^(stageUp|allTools|lessonDone|task)$/.test(e[2].n))) P(`${when(t)}  ${d.n}${d.id ? ' ' + d.id : ''}`);
    P(`Lessons done: ${Object.keys(pj.lessons || {}).filter((k) => pj.lessons[k]).join(', ') || 'none'}`);
    P(`Tasks ticked by hand: ${Object.keys(pj.plan || {}).filter((k) => pj.plan[k]).join(', ') || 'none'}`);
  }

  // recordings and note detection
  P(); P('## Elements and recordings');
  if (pj) for (const p of pj.parts) {
    const n = p.notes || {};
    P(`- ${p.name} (${p.role || 'chords'}, sound ${p.sound}): ${p.takes.length} takes [${p.takes.map((t) => t.n + ':' + (+t.dur).toFixed(0) + 's' + (t.id === p.chosen ? '*' : '') + (takes[t.id] ? '' : ' (not in cloud)') + (t.note ? ' "' + t.note + '"' : '')).join(', ')}]` +
      `, notes ${n.example ? 'example' : n.list ? n.list.length : 0}${n.edited ? ' (edited)' : ''}${n.played ? ' (played on screen)' : ''}, bars ${n.bars || '?'}` +
      (n.fit ? `, played at ${(+n.fit.bpm).toFixed(1)} BPM (conf ${(+n.fit.conf).toFixed(2)}), "how many notes" ${n.sens}` : '') +
      (p.bass && p.bass.custom ? `, own bass line ${p.bass.custom.length} notes` : p.bass ? `, bass pattern ${p.bass.pat}` : ''));
  }
  P(); P('## Note detection runs');
  for (const [t, , d] of ev.filter((e) => e[1] === 'tr' || e[1] === 'trErr')) P(`${when(t)}  ${pn(d.p)}  ${d.m ? 'FAILED ' + d.m : `${d.raw} raw -> ${d.n} notes, ${d.bpm} BPM conf ${d.conf}, ${d.bars} bars`}  ${(d.ms / 1000).toFixed(1)} s`);

  P(); P('## Her edits against the detection (detection rebuilt from the saved raw notes)');
  if (pj) for (const p of pj.parts) {
    const n = p.notes || {};
    if (!n.raw || !n.fit || !n.list) continue;
    const det = NT.grid(NT.filterRaw(n.raw, n.sens), n.fit, n.bars * 4);
    if (n.tr) for (const q of det) q.p += n.tr; // her transposition is not an edit
    const c = compare(det, n.list);
    P(`- ${p.name} (take ${n.take}): detected ${c.det}, now ${c.fin}. Kept ${c.kept} (${c.len} with another length), moved in time ${c.time}, octave fixed ${c.oct}, pitch fixed ${c.pitch}, deleted ${c.deleted}, added ${c.added}.`);
    if (c.det) P(`  precision ${(c.kept / c.det).toFixed(2)} (detected notes she kept as they were), recall ${c.fin ? (c.kept / c.fin).toFixed(2) : '-'} (her notes the model found as they are)`);
    if (c.deletedNotes.length) P(`  deleted: ${c.deletedNotes.slice(0, 40).join(' ')}`);
    if (c.addedNotes.length) P(`  added: ${c.addedNotes.slice(0, 40).join(' ')}`);
    const eds = ev.filter((e) => (e[1] === 'ed' && e[2].p === p.id) || (e[1] === 'a' && e[2].n === 'note'));
    if (eds.length) P(`  edit events: ${eds.length}, from ${when(eds[0][0])} to ${when(eds[eds.length - 1][0])}`);
  }

  // problems and messages
  const probs = ev.filter((e) => /Err$|^err$/.test(e[1]));
  P(); P(`## Problems (${probs.length})`);
  const g = {};
  for (const [t, ty, d] of probs) { const k = ty + ': ' + (d.m || d.n || JSON.stringify(d)) + (d.s ? ' @' + d.s : ''); (g[k] = g[k] || []).push(t); }
  for (const [k, ts] of Object.entries(g)) P(`${ts.length}x  ${k}  (last ${when(ts[ts.length - 1])})`);
  P(); P('## Messages from her');
  for (const [t, , d] of ev.filter((e) => e[1] === 'msg')) {
    const c = d.ctx || {};
    P(`${when(t)}  "${d.text}"`);
    P(`  screen: tab ${c.tab}${c.name ? ', element ' + c.name : ''}${c.lesson ? ', lesson ' + c.lesson : ''}, mode ${c.mode}/${c.layer}, stage ${c.stage}, app ${c.v}`);
    if (c.recent) P(`  just before: ${c.recent.map((e) => e[1] === 'a' ? e[2].n + (e[2].k ? ':' + e[2].k : '') : e[1]).join(' > ')}`);
  }
  P(); P('## Exports');
  for (const [t, , d] of ev.filter((e) => e[1] === 'exp')) P(`${when(t)}  WAV ${d.mb} MB, ${d.sec} s`);

  const txt = L.join('\n') + '\n';
  fs.writeFileSync(path.join(dir, 'report.txt'), txt);
  process.stdout.write(txt);
}

if (cmd === 'pull' && args.length === 3) pull(...args);
else if (cmd === 'report' && args.length === 1) report(args[0]);
else { console.log('usage:\n  node tools/cloud.mjs pull <database URL> <code> <folder>\n  node tools/cloud.mjs report <folder>'); process.exit(1); }
