// Generates a piano-like WAV with known notes. usage: node gen.js out.wav bpm [lead silence s]
const fs = require('fs');
const out = process.argv[2] || 'piano.wav';
const bpm = parseFloat(process.argv[3] || '100');
const lead = parseFloat(process.argv[4] || '0.7');
const sr = 44100;
const beat = 60 / bpm;
// chords: Am F C G, one bar each, stabs on a syncopated pattern + a small top melody
const chords = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
const hits = [0, 1.5, 2.5, 3.5]; // in beats within bar
const mel = [[0, 76], [1, 72], [2, 74], [3, 72]]; // beat, pitch (same each bar, transposed loosely)
const notes = [];
chords.forEach((ch, bar) => {
  hits.forEach((h) => ch.forEach((p) => notes.push({ t: (bar * 4 + h) * beat, d: beat * 0.45, p })));
  mel.forEach(([b, p]) => notes.push({ t: (bar * 4 + b + 0.5) * beat, d: beat * 0.4, p: p + (bar % 2 ? -2 : 0) }));
});
const total = lead + 16 * beat + 1.5;
const buf = new Float32Array(Math.ceil(total * sr));
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
for (const n of notes) {
  const f0 = 440 * Math.pow(2, (n.p - 69) / 12);
  const jitter = (rnd() - 0.5) * 0.024; // human timing, +-12ms
  const s0 = Math.floor((lead + n.t + jitter) * sr);
  const len = Math.floor((n.d + 0.6) * sr);
  const vel = 0.5 + rnd() * 0.3;
  for (let k = 1; k <= 10; k++) {
    const fk = f0 * k * Math.sqrt(1 + 0.0004 * k * k);
    if (fk > sr / 2.2) break;
    const amp = vel * 0.22 / Math.pow(k, 1.15);
    const dec = 1.6 + 0.9 * k;
    for (let i = 0; i < len && s0 + i < buf.length; i++) {
      const tt = i / sr;
      const att = Math.min(1, tt / 0.004);
      const rel = tt > n.d ? Math.exp(-(tt - n.d) * 14) : 1;
      buf[s0 + i] += amp * att * rel * Math.exp(-tt * dec) * Math.sin(2 * Math.PI * fk * tt);
    }
  }
}
let mx = 0; for (const v of buf) mx = Math.max(mx, Math.abs(v));
const pcm = Buffer.alloc(44 + buf.length * 2);
pcm.write('RIFF', 0); pcm.writeUInt32LE(36 + buf.length * 2, 4); pcm.write('WAVEfmt ', 8);
pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(1, 22); pcm.writeUInt32LE(sr, 24);
pcm.writeUInt32LE(sr * 2, 28); pcm.writeUInt16LE(2, 32); pcm.writeUInt16LE(16, 34); pcm.write('data', 36);
pcm.writeUInt32LE(buf.length * 2, 40);
for (let i = 0; i < buf.length; i++) pcm.writeInt16LE(Math.round((buf[i] / mx) * 0.8 * 32767), 44 + i * 2);
fs.writeFileSync(out, pcm);
fs.writeFileSync(out.replace(/\.wav$/, '.json'), JSON.stringify({ bpm, lead, notes }));
console.log('wrote', out, total.toFixed(2) + 's', notes.length, 'notes');
