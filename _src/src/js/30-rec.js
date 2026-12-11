'use strict';
/* Audio helpers (WAV, resample, trim) and microphone recording. */
const AU = {};

AU.wav = function (chs, sr) {
  const n = chs[0].length, nc = chs.length, ab = new ArrayBuffer(44 + n * 2 * nc), v = new DataView(ab);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2 * nc, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, nc, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 2 * nc, true);
  v.setUint16(32, 2 * nc, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2 * nc, true);
  let o = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < nc; c++) {
    const s = Math.max(-1, Math.min(1, chs[c][i]));
    v.setInt16(o, s < 0 ? s * 32768 : s * 32767, true); o += 2;
  }
  return ab;
};
/* reads back the mono 16-bit WAV this app writes */
AU.unwav = function (ab) {
  const v = new DataView(ab), sr = v.getUint32(24, true), n = (ab.byteLength - 44) >> 1, pcm = new Float32Array(n);
  for (let i = 0; i < n; i++) pcm[i] = v.getInt16(44 + i * 2, true) / 32768;
  return { pcm, sr };
};
AU.peaks = function (pcm, n) {
  const out = [], step = Math.max(1, Math.floor(pcm.length / n));
  for (let i = 0; i < n; i++) {
    let m = 0;
    for (let j = i * step, e = Math.min(pcm.length, j + step); j < e; j += 4) { const a = Math.abs(pcm[j]); if (a > m) m = a; }
    out.push(Math.round(m * 100) / 100);
  }
  return out;
};
/* cuts silence around the playing and brings the level up */
AU.tidy = function (pcm, sr) {
  let mx = 0;
  for (let i = 0; i < pcm.length; i++) { const a = Math.abs(pcm[i]); if (a > mx) mx = a; }
  if (mx < 0.003) return { pcm, quiet: true };
  const thr = Math.max(0.004, mx * 0.06);
  let a = 0, b = pcm.length - 1;
  while (a < pcm.length && Math.abs(pcm[a]) < thr) a++;
  while (b > a && Math.abs(pcm[b]) < thr) b--;
  a = Math.max(0, a - Math.floor(sr * 0.15)); b = Math.min(pcm.length, b + Math.floor(sr * 0.9));
  const out = pcm.slice(a, b), k = 0.9 / mx;
  for (let i = 0; i < out.length; i++) out[i] *= k;
  return { pcm: out, quiet: false };
};
/* to the 22050 Hz mono the note model expects */
AU.to22k = function (pcm, sr) {
  const target = 22050;
  if (sr === target) return pcm;
  const ratio = sr / target, taps = 33, fc = 0.5 / ratio * 0.92, h = new Float32Array(taps);
  let sum = 0;
  for (let i = 0; i < taps; i++) {
    const m = i - (taps - 1) / 2, s = m === 0 ? 2 * fc : Math.sin(2 * Math.PI * fc * m) / (Math.PI * m);
    h[i] = s * (0.54 - 0.46 * Math.cos((2 * Math.PI * i) / (taps - 1))); sum += h[i];
  }
  for (let i = 0; i < taps; i++) h[i] /= sum;
  const n = Math.floor(pcm.length / ratio), out = new Float32Array(n), half = (taps - 1) / 2;
  for (let i = 0; i < n; i++) {
    const c = Math.round(i * ratio); let acc = 0;
    for (let k = 0; k < taps; k++) { const j = c + k - half; if (j >= 0 && j < pcm.length) acc += pcm[j] * h[k]; }
    out[i] = acc;
  }
  return out;
};
AU.decodeFile = async function (file) {
  const c = await AE.wake(), ab = await file.arrayBuffer();
  const b = await new Promise((res, rej) => { const p = c.decodeAudioData(ab, res, rej); if (p && p.catch) p.catch(rej); });
  const n = Math.min(b.length, Math.floor(b.sampleRate * 240)), pcm = new Float32Array(n);
  for (let ch = 0; ch < b.numberOfChannels; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < n; i++) pcm[i] += d[i] / b.numberOfChannels; }
  return { pcm, sr: b.sampleRate };
};

const REC = (() => {
  let stream = null, src = null, node = null, sink = null, chunks = [], len = 0, sr = 0, onLevel = null, active = false, wl = null, rc = null, tapURL = null;
  const MAX = 240; // seconds

  function push(f) {
    if (!active) return;
    chunks.push(f); len += f.length;
    if (onLevel) { let m = 0; for (let i = 0; i < f.length; i += 8) { const a = Math.abs(f[i]); if (a > m) m = a; } onLevel(m, len / sr); }
    if (len / sr > MAX) stop(true);
  }
  function supported() { return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia); }

  /* The recording has its own audio context, made fresh for each take and closed at the end.
     The playback context is closed before and after, so an iPhone plays the take on the speaker again. */
  async function start(levelCb) {
    if (active) return;
    AE.reset();
    AE.session('play-and-record');
    const AC = window.AudioContext || window.webkitAudioContext;
    const c = (rc = new AC()); // made inside the tap, so the phone lets it run
    try { c.resume(); } catch (e) {}
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } });
    } catch (e) { closeRc(); AE.session('playback'); throw e; }
    if (c.state !== 'running') { try { await c.resume(); } catch (e) {} }
    src = c.createMediaStreamSource(stream);
    sink = c.createGain(); sink.gain.value = 0; sink.connect(c.destination);
    chunks = []; len = 0; sr = c.sampleRate; onLevel = levelCb; active = true;
    try {
      if (!c.audioWorklet) throw new Error('no worklet');
      if (!tapURL) {
        const code = 'class RecTap extends AudioWorkletProcessor{process(i){const c=i[0]&&i[0][0];if(c)this.port.postMessage(c.slice(0));return true}}registerProcessor("rec-tap",RecTap)';
        tapURL = URL.createObjectURL(new Blob([code], { type: 'application/javascript' }));
      }
      await c.audioWorklet.addModule(tapURL); // once for each new context
      node = new AudioWorkletNode(c, 'rec-tap', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1 });
      node.port.onmessage = (e) => push(e.data);
    } catch (e) {
      node = c.createScriptProcessor(4096, 1, 1);
      node.onaudioprocess = (ev) => push(new Float32Array(ev.inputBuffer.getChannelData(0)));
    }
    src.connect(node); node.connect(sink);
    try { if (navigator.wakeLock) wl = await navigator.wakeLock.request('screen'); } catch (e) {}
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}
  }

  function closeRc() { if (rc) { try { rc.close(); } catch (e) {} } rc = null; }
  let done = null;
  function stop(auto) {
    if (!active) return null;
    active = false;
    try { src.disconnect(); node.disconnect(); sink.disconnect(); } catch (e) {}
    try { if (node.port) node.port.onmessage = null; else node.onaudioprocess = null; } catch (e) {}
    try { stream.getTracks().forEach((t) => t.stop()); } catch (e) {}
    try { if (wl) wl.release(); } catch (e) {}
    wl = null; stream = src = node = sink = null;
    closeRc();
    AE.session('playback');
    AE.reset();
    const pcm = new Float32Array(len); let o = 0;
    for (const f of chunks) { pcm.set(f, o); o += f.length; }
    chunks = [];
    const out = { pcm, sr }, d = done;
    done = null;
    if (auto === true && d) d(out);
    return out;
  }
  return { start, stop, supported, active: () => active, onAutoStop: (fn) => { done = fn; } };
})();
