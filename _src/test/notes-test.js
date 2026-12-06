const NT = require('../src/js/10-notes.js');
const fs = require('fs');
const raw = JSON.parse(fs.readFileSync(__dirname + '/raw.json'));
const truth = JSON.parse(fs.readFileSync(__dirname + '/piano.json'));
for (const sens of [0.2, 0.5, 0.8]) {
  const f = NT.filterRaw(raw, sens);
  console.log('sens', sens, 'kept', f.length, 'of', raw.length);
}
const f = NT.filterRaw(raw, 0.5);
const fit = NT.estimateTempo(f, 124);
console.log('fit', fit, 'true bpm', truth.bpm, 'true off', truth.lead);
const g = NT.toGrid(f, fit.bpm, fit.off);
console.log('grid notes', g.length, 'bars', NT.loopBars(g));
// compare with truth on the grid
const tg = truth.notes.map((n) => ({ b: Math.round((n.t / (60 / truth.bpm)) * 4) / 4, p: n.p }));
let hit = 0; for (const t of tg) if (g.some((n) => n.p === t.p && Math.abs(n.b - t.b) < 0.01)) hit++;
console.log('truth notes on the right step:', hit, '/', tg.length, 'extra', g.length - hit);
console.log('roots', NT.roots(g, 4).map(NT.name).join(' '));
// other hints must give the same tempo
for (const h of [90, 110, 128]) console.log('hint', h, NT.estimateTempo(f, h).bpm);
// timeline + midi
const tl = NT.prep({ bpm: 124, segs: [
  { type: 'intro', bars: 8, notes: g, loopBars: 4, partId: 'a', kick: 1, hat: 1 },
  { type: 'build', bars: 4, notes: g, loopBars: 4, partId: 'a' },
  { type: 'drop', bars: 8, notes: g, loopBars: 4, partId: 'a', kick: 1, hat: 1, clap: 1, bass: 1 },
] });
console.log('total steps', tl.total);
const kinds = {}; for (let s = 0; s < tl.total; s++) for (const e of NT.stepEvents(tl, s).ev) kinds[e.k] = (kinds[e.k] || 0) + 1;
console.log(kinds);
const bytes = NT.midi(tl, { a: 'Hook' });
fs.writeFileSync(__dirname + '/out.mid', bytes);
const { Midi } = require('@tonejs/midi');
const m = new Midi(bytes);
console.log('midi bpm', m.header.tempos[0].bpm.toFixed(1), 'tracks', m.tracks.map((t) => `${t.name}:${t.notes.length}`).join(' | '), 'dur', m.duration.toFixed(1));
