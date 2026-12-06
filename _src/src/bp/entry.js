/* Audio to notes. Wraps Spotify's basic-pitch model (Apache-2.0).
   Needs window.tf (TensorFlow.js 3.21) and window.BP_MODEL (the model, see bp-model.js). */
import * as tf from '@tensorflow/tfjs';
import { BasicPitch } from '@spotify/basic-pitch/esm/inference.js';
import { outputToNotesPoly, noteFramesToTime } from '@spotify/basic-pitch/esm/toMidi.js';

let bp = null;
function b64ToBuffer(s) {
  const bin = atob(s), u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u.buffer;
}
async function getBP() {
  if (bp) return bp;
  try { await tf.ready(); } catch (e) {}
  const M = window.BP_MODEL, specs = [];
  for (const g of M.json.weightsManifest) for (const w of g.weights) specs.push(w);
  const handler = tf.io.fromMemory({
    modelTopology: M.json.modelTopology, weightSpecs: specs, weightData: b64ToBuffer(M.weights),
    format: M.json.format, generatedBy: M.json.generatedBy, convertedBy: M.json.convertedBy,
  });
  bp = new BasicPitch(tf.loadGraphModel(handler));
  await bp.model;
  return bp;
}

// pcm: Float32Array, mono, 22050 Hz. Returns [{t, d, p, a}] (start s, length s, midi pitch, 0..1)
async function transcribe(pcm, onProgress, opts) {
  const o = Object.assign({ onset: 0.5, frame: 0.3, minLen: 7 }, opts || {});
  const b = await getBP();
  const frames = [], onsets = [];
  tf.engine().startScope();
  try {
    await b.evaluateModel(pcm, (f, on) => {
      for (const r of f) frames.push(r);
      for (const r of on) onsets.push(r);
    }, (p) => { if (onProgress) onProgress(p); });
  } finally {
    tf.engine().endScope();
  }
  const ev = noteFramesToTime(outputToNotesPoly(frames, onsets, o.onset, o.frame, o.minLen, true, null, null, true));
  return ev.map((n) => ({ t: n.startTimeSeconds, d: n.durationSeconds, p: n.pitchMidi, a: n.amplitude }))
    .sort((x, y) => x.t - y.t || x.p - y.p);
}

window.BPLib = { transcribe, backend: () => tf.getBackend() };
