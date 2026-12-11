'use strict';
/* Sound engine: house drums, bass, synth sounds, a channel per layer, sidechain, filter,
   reverb, delay and a master limiter. One code path for live playback and the offline WAV render. */
const AE = (() => {
  let ctx = null, P = null, timer = 0, raf = 0, buf = null, prev = null;
  const cache = {};
  let onStop = null;
  let MIX = { drums: 0.8, bass: 0.8, loud: 0.3, kit: 'x0x', bsound: 'saw' };
  // Bus levels: the music (her notes) against the drums. Each sound's lvl above is set so that all sounds sit
  // about the same distance under the drums (loudest 10% of 50 ms windows, without normalizing): about 4 to 5 dB
  // with the example hook and about 9 dB with her first take (11 Dec 2026). Before, her take with Stab was 27 dB under.
  const LV = { music: 0.8, musicNoKick: 1.12, drum: 0.56 };

  const SOUNDS = {
    stab: { name: 'Stab', he: 'מכה קצרה וחדה, הסאונד הקלאסי של אקורדים בהאוס', lvl: 1.6, att: 0.003, dec: 0.2, sus: 0, rel: 0.08, len: 0.3, q: 1.6,
      lp: [5600, 520, 0.11], osc: [['sawtooth', 0, -9, 0.5], ['sawtooth', 0, 9, 0.5], ['square', -12, 0, 0.22]] },
    house: { name: 'House piano', he: 'פסנתר בהיר וקצבי, כמו בהאוס של שנות ה-90', lvl: 0.78, att: 0.003, dec: 0.7, sus: 0.05, rel: 0.16, q: 0.8,
      lp: [7000, 1300, 0.22], osc: [['sawtooth', 0, 0, 0.5], ['square', 0, 4, 0.25], ['sine', 12, 0, 0.3]] },
    keys: { name: 'Keys', he: 'פסנתר חשמלי רך, מתאים ל-deep house', lvl: 0.5, att: 0.003, dec: 0.9, sus: 0.12, rel: 0.2, q: 0.5,
      lp: [6000, 2600, 0.5], osc: [['sine', 0, 0, 0.9], ['sine', 12, 3, 0.12]], fm: [[1, 1.6, 0.35], [14, 0.5, 0.05]] },
    pad: { name: 'Pad', he: 'צליל ארוך ורך שממלא את הרקע', lvl: 0.42, att: 0.22, dec: 0.5, sus: 0.85, rel: 0.7, min: 0.45, q: 0.6,
      lp: [1300, 1900, 0.5], osc: [['sawtooth', 0, -12, 0.45], ['sawtooth', 0, 12, 0.45], ['sine', -12, 0, 0.4]] },
    pluck: { name: 'Pluck', he: 'צליל קצר ועגול, טוב למלודיה', lvl: 1.84, att: 0.002, dec: 0.15, sus: 0, rel: 0.06, len: 0.25, q: 2,
      lp: [4400, 380, 0.08], osc: [['square', 0, 0, 0.45], ['sawtooth', 0, 6, 0.4]] },
    organ: { name: 'Organ', he: 'אורגן עמוק, הרבה שירי האוס בנויים עליו', lvl: 0.38, att: 0.004, dec: 0.25, sus: 0.7, rel: 0.07, q: 0.6,
      lp: [5200, 5200, 0.2], osc: [['sine', 0, 0, 0.8], ['sine', 12, 0, 0.5], ['sine', 19, 0, 0.28], ['triangle', 24, 0, 0.1]] },
    piano: { name: 'פסנתר', he: 'קרוב למה שניגנת', lvl: 0.5, att: 0.004, dec: 1.1, sus: 0, rel: 0.22, q: 0.6,
      lp: [4600, 1500, 0.4], osc: [['triangle', 0, 0, 0.9], ['sine', 12, 0, 0.3], ['sine', 24, 0, 0.08]] },
  };
  const BASS = {
    saw: { name: 'Saw', he: 'בס חד עם נוכחות, הסטנדרט של האוס' },
    sub: { name: 'Sub', he: 'בס עמוק ועגול שמרגישים יותר משומעים' },
    organ: { name: 'Organ', he: 'בס אורגן קופצני, כמו בהאוס הקלאסי' },
  };
  const KITS = {
    x0x: { name: 'מכונת תופים', he: 'סמפלים של מכונת תופים קלאסית: kick קצר וחד, hats בהירים' },
    clean: { name: 'סינתטי', he: 'תופים שהאפליקציה מייצרת בעצמה, נקיים ורכים יותר' },
    deep: { name: 'עמוק', he: 'kick נמוך וארוך, shaker במקום hats' },
  };

  function getCtx() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC({ latencyHint: 'interactive' });
      session('playback');
    }
    return ctx;
  }
  // iPhone: 'playback' ignores the silent switch; the microphone needs 'play-and-record'
  function session(type) { try { if (navigator.audioSession) navigator.audioSession.type = type; } catch (e) {} }
  async function wake() {
    let c = getCtx();
    if (c.state !== 'running') { try { await c.resume(); } catch (e) {} }
    // iPhone: after the background or the microphone a context can stay 'interrupted'. A new one works.
    if (c.state !== 'running' && !P && !buf) { reset(); c = getCtx(); try { await c.resume(); } catch (e) {} }
    return c;
  }
  /* Close the playback context; the next sound makes a new one. After the microphone, an iPhone can keep
     the old context on the quiet earpiece route or silent, so recording ends with this. */
  function reset() {
    stop();
    if (ctx) { try { ctx.close(); } catch (e) {} }
    ctx = null; prev = null;
  }
  // back from the background: an iPhone context can look 'running' and stay silent, so start fresh
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { hiddenAt = Date.now(); return; }
    if (ctx && !P && !buf && Date.now() - hiddenAt > 1500) reset();
  });
  function kick0() { const c = getCtx(); if (c.state !== 'running') { try { c.resume(); } catch (e) {} } return c; }

  /* buffers made once per sample rate: reverb tail, white noise, metallic noise for hats */
  function made(c, name, fn) { const k = name + c.sampleRate; return cache[k] || (cache[k] = fn(c)); }
  function rng(seed) { return () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1; }
  const impulse = (c) => made(c, 'ir', () => {
    const n = Math.floor(c.sampleRate * 2.3), b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch), r = rng(1234567 + ch * 7919); let lp = 0;
      for (let i = 0; i < n; i++) {
        const x = i / n, k = 0.9 - 0.75 * x; // the tail gets darker as it fades
        lp += k * (r() - lp);
        d[i] = (i < c.sampleRate * 0.012 ? 0 : lp) * Math.pow(1 - x, 2.8) * 0.6;
      }
    }
    return b;
  });
  const noise = (c) => made(c, 'nz', () => {
    const n = c.sampleRate, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0), r = rng(424242);
    for (let i = 0; i < n; i++) d[i] = r();
    return b;
  });
  // six square waves at ratios that do not fit a harmonic series: the classic drum machine cymbal source
  const metal = (c) => made(c, 'mt', () => {
    const n = c.sampleRate, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0), F = [205.3, 304.4, 369.6, 522.7, 540, 800];
    for (let i = 0; i < n; i++) { let s = 0; for (const f of F) s += ((i * f * 2.1) / c.sampleRate) % 1 < 0.5 ? 1 : -1; d[i] = s / 6; }
    return b;
  });
  /* a recorded drum hit from drums.js (window.DRUM_KIT), or null when the kit in use is a synthesized one */
  function samp(c, name) {
    const K = window.DRUM_KIT;
    if (MIX.kit !== 'x0x' || !K || !K.s || !K.s[name]) return null;
    return made(c, 'sm' + name, () => {
      const w = AU.unwav(unb64(K.s[name])), b = c.createBuffer(1, w.pcm.length, w.sr);
      b.getChannelData(0).set(w.pcm);
      return b;
    });
  }
  function hit(g, b, t, v) {
    const s = g.ctx.createBufferSource(), a = g.ctx.createGain();
    s.buffer = b; a.gain.value = v; s.connect(a); a.connect(g.drum); s.start(t);
  }
  function curve(amount) {
    const n = 1024, a = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; a[i] = Math.tanh(x * amount) / Math.tanh(amount); }
    return a;
  }

  function makeGraph(c, bpm) {
    const g = { ctx: c, ch: {} }, spb = 60 / (bpm || 124);
    // master: sum, loudness drive, soft clip, limiter
    g.out = c.createGain();
    g.drive = c.createGain(); g.drive.gain.value = 1.3;
    // the shaper sees half the level, so peaks up to twice full scale bend softly and do not clip hard
    g.pre = c.createGain(); g.pre.gain.value = 0.5;
    g.clip = c.createWaveShaper(); g.clip.curve = curve(1.8);
    g.comp = c.createDynamicsCompressor();
    g.comp.threshold.value = -3; g.comp.knee.value = 4; g.comp.ratio.value = 12; g.comp.attack.value = 0.003; g.comp.release.value = 0.11;
    g.out.connect(g.drive); g.drive.connect(g.pre); g.pre.connect(g.clip); g.clip.connect(g.comp); g.comp.connect(c.destination);
    // drums, with a little saturation for punch
    g.drum = c.createGain(); g.drum.gain.value = 0.56;
    g.drumSat = c.createWaveShaper(); g.drumSat.curve = curve(1.5);
    g.drum.connect(g.drumSat); g.drumSat.connect(g.out);
    // music: channels -> section filter -> stereo width -> sidechain
    g.music = c.createGain(); g.music.gain.value = 0.5;
    g.filt = c.createBiquadFilter(); g.filt.type = 'lowpass'; g.filt.frequency.value = 18000; g.filt.Q.value = 0.9;
    g.duck = c.createGain();
    g.music.connect(g.filt); g.filt.connect(g.duck); g.duck.connect(g.out);
    if (c.createStereoPanner) {
      for (const w of [[0.011, 0.55, -0.85], [0.017, 0.4, 0.85]]) {
        const d = c.createDelay(0.05), lfo = c.createOscillator(), lg = c.createGain(), pan = c.createStereoPanner(), wg = c.createGain();
        d.delayTime.value = w[0]; lfo.frequency.value = w[1]; lg.gain.value = 0.0022; pan.pan.value = w[2]; wg.gain.value = 0.3;
        lfo.connect(lg); lg.connect(d.delayTime); lfo.start(0);
        g.filt.connect(d); d.connect(pan); pan.connect(wg); wg.connect(g.duck);
      }
    }
    // reverb and a tempo delay, both fed by sends
    g.revIn = c.createGain();
    g.rev = c.createConvolver(); g.rev.buffer = impulse(c);
    g.revIn.connect(g.rev); g.rev.connect(g.duck);
    g.revSend = c.createGain(); g.revSend.gain.value = 0.14;
    g.filt.connect(g.revSend); g.revSend.connect(g.revIn);
    g.delIn = c.createGain();
    const dhp = c.createBiquadFilter(), del = c.createDelay(1.5), fb = c.createGain(), flp = c.createBiquadFilter(), dout = c.createGain();
    dhp.type = 'highpass'; dhp.frequency.value = 350; del.delayTime.value = Math.min(1.4, spb * 0.75);
    flp.type = 'lowpass'; flp.frequency.value = 3200; fb.gain.value = 0.38; dout.gain.value = 0.8;
    g.delIn.connect(dhp); dhp.connect(del); del.connect(flp); flp.connect(fb); fb.connect(del); del.connect(dout); dout.connect(g.duck);
    // bass
    g.bass = c.createGain(); g.bass.gain.value = 0.5;
    g.bassSat = c.createWaveShaper(); g.bassSat.curve = curve(1.6);
    g.bassDuck = c.createGain();
    g.bass.connect(g.bassSat); g.bassSat.connect(g.bassDuck); g.bassDuck.connect(g.out);
    g.noise = noise(c); g.metal = metal(c);
    return g;
  }
  /* one channel per layer: volume, low cut, sends */
  function chan(g, id) {
    if (g.ch[id]) return g.ch[id];
    const c = g.ctx, ch = { in: c.createGain(), hp: c.createBiquadFilter(), rs: c.createGain(), ds: c.createGain() };
    ch.in.gain.value = 0.8; ch.hp.type = 'highpass'; ch.hp.frequency.value = 130; ch.hp.Q.value = 0.6; ch.rs.gain.value = 0; ch.ds.gain.value = 0;
    ch.in.connect(ch.hp); ch.hp.connect(g.music); ch.hp.connect(ch.rs); ch.rs.connect(g.revIn); ch.hp.connect(ch.ds); ch.ds.connect(g.delIn);
    return (g.ch[id] = ch);
  }
  function setChan(g, L, t) {
    const ch = chan(g, L.id), set = (p, v, tc) => (t == null ? (p.value = v) : p.setTargetAtTime(v, t, tc));
    set(ch.in.gain, L.vol == null ? 0.8 : L.vol * 1.0, 0.03);
    set(ch.hp.frequency, L.nocut ? 20 : 130, 0.05);
    set(ch.rs.gain, L.rev ? 0.4 : 0, 0.06);
    set(ch.ds.gain, L.del ? 0.32 : 0, 0.06);
    return ch;
  }

  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

  /* dur null = held until the returned function is called */
  function vNote(g, dest, snd, t, dur, midi, vel) {
    const S = SOUNDS[snd] || SOUNDS.stab, c = g.ctx, f = hz(midi), held = dur == null;
    let hold = held ? 0 : S.len ? Math.min(dur, S.len) : dur;
    if (!held) { if (S.min) hold = Math.max(hold, S.min); hold = Math.max(hold, S.att + 0.03); }
    const end = t + hold, stopAt = end + S.rel * 1.7 + 0.05, peak = vel * S.lvl;
    const amp = c.createGain(), lp = c.createBiquadFilter(), oscs = [];
    lp.type = 'lowpass'; lp.Q.value = S.q || 0.8;
    const k = Math.min(2.2, Math.max(0.6, f / 261));
    lp.frequency.setValueAtTime(Math.min(16000, S.lp[0] * k), t);
    lp.frequency.setTargetAtTime(Math.min(16000, S.lp[1] * k), t + 0.005, S.lp[2]);
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(peak, t + S.att);
    amp.gain.setTargetAtTime(peak * S.sus, t + S.att, S.dec / 3);
    if (!held) amp.gain.setTargetAtTime(0, end, S.rel / 3);
    S.osc.forEach((o, i) => {
      const os = c.createOscillator(), og = c.createGain();
      os.type = o[0]; os.frequency.value = f * Math.pow(2, o[1] / 12); os.detune.value = o[2]; og.gain.value = o[3];
      // each oscillator starts a little later (0 to 3 ms, fixed per note): all of them starting in phase
      // made a sharp spike at every chord that the master limiter answered by turning everything down
      const off = i ? (((midi * 37 + i * 101) % 17) / 17) * 0.003 : 0;
      os.connect(og); og.connect(lp); os.start(t + off); if (!held) os.stop(stopAt);
      oscs.push(os);
    });
    if (S.fm && oscs[0]) { // a second oscillator bends the pitch of the first very fast: bell-like electric piano
      for (const m of S.fm) {
        const mo = c.createOscillator(), mg = c.createGain();
        mo.frequency.value = f * m[0];
        mg.gain.setValueAtTime(f * m[1] * (0.5 + vel * 0.6), t); mg.gain.setTargetAtTime(f * m[1] * 0.12, t, m[2]);
        mo.connect(mg); mg.connect(oscs[0].frequency); mo.start(t); if (!held) mo.stop(stopAt);
        oscs.push(mo);
      }
    }
    lp.connect(amp); amp.connect(dest);
    if (!held) return null;
    return (when) => {
      const e = Math.max(when || c.currentTime, t + S.att + 0.02);
      amp.gain.setTargetAtTime(0, e, S.rel / 3);
      for (const os of oscs) { try { os.stop(e + S.rel * 1.7 + 0.05); } catch (x) {} }
    };
  }

  function vBass(g, t, dur, midi, vel, kind) {
    const c = g.ctx, f = hz(midi), amp = c.createGain(), lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    let oscs, tail = dur * 0.2;
    if (kind === 'sub') { lp.Q.value = 0.7; lp.frequency.setValueAtTime(420, t); oscs = [['sine', 1, 0.85], ['triangle', 1, 0.14]]; }
    else if (kind === 'organ') { lp.Q.value = 0.7; lp.frequency.setValueAtTime(1400, t); lp.frequency.setTargetAtTime(600, t, 0.05); oscs = [['sine', 1, 0.6], ['sine', 2, 0.3], ['sine', 3, 0.14], ['square', 1, 0.05]]; tail = 0.03; }
    else { lp.Q.value = 2.2; lp.frequency.setValueAtTime(1000, t); lp.frequency.setTargetAtTime(240, t + 0.005, 0.07); oscs = [['sawtooth', 1, 0.36], ['sine', 1, 0.6]]; }
    amp.gain.setValueAtTime(0, t); amp.gain.linearRampToValueAtTime(vel, t + 0.006);
    amp.gain.setTargetAtTime(0, t + dur * 0.65, tail);
    for (const o of oscs) {
      const os = c.createOscillator(), og = c.createGain();
      os.type = o[0]; os.frequency.value = f * o[1]; og.gain.value = o[2];
      os.connect(og); og.connect(lp); os.start(t); os.stop(t + dur * 2 + 0.15);
    }
    lp.connect(amp); amp.connect(g.bass);
  }

  /* a burst of filtered noise (white or metallic) into the drum bus */
  function nz(g, t, dur, type, freq, q, src) {
    const c = g.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), a = c.createGain();
    s.buffer = src || g.noise; s.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q || 0.7;
    s.connect(f); f.connect(a); a.connect(g.drum);
    s.start(t, ((t * 7.31) % 1) * 0.5); s.stop(t + dur + 0.05);
    return { a, f };
  }
  function vKick(g, t, v) {
    const sm = samp(g.ctx, 'kick');
    if (sm) return hit(g, sm, t, v);
    const c = g.ctx, deep = MIX.kit === 'deep', o = c.createOscillator(), a = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(deep ? 150 : 195, t); o.frequency.exponentialRampToValueAtTime(deep ? 43 : 50, t + (deep ? 0.14 : 0.085));
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(v, t + 0.002);
    a.gain.setTargetAtTime(0, t + (deep ? 0.05 : 0.03), deep ? 0.095 : 0.07); // the body fades from the start, like a real kick
    o.connect(a); a.connect(g.drum); o.start(t); o.stop(t + 0.7);
    const n = nz(g, t, 0.02, 'highpass', deep ? 1800 : 3200);
    n.a.gain.setValueAtTime((deep ? 0.12 : 0.3) * v, t); n.a.gain.exponentialRampToValueAtTime(0.001, t + 0.014);
    const k = c.createOscillator(), ka = c.createGain(); // the beater
    k.type = 'triangle'; k.frequency.setValueAtTime(900, t); k.frequency.exponentialRampToValueAtTime(180, t + 0.012);
    ka.gain.setValueAtTime((deep ? 0.15 : 0.35) * v, t); ka.gain.exponentialRampToValueAtTime(0.001, t + 0.02);
    k.connect(ka); ka.connect(g.drum); k.start(t); k.stop(t + 0.03);
  }
  function vClap(g, t, v) {
    const sm = samp(g.ctx, 'clap');
    if (sm) return hit(g, sm, t, v * 0.8);
    const n = nz(g, t, 0.28, 'bandpass', 1250, 0.9), p = n.a.gain;
    p.setValueAtTime(0, t);
    for (let i = 0; i < 3; i++) { p.setValueAtTime(v * 0.9, t + i * 0.011); p.exponentialRampToValueAtTime(v * 0.18, t + i * 0.011 + 0.009); }
    p.setValueAtTime(v * 0.9, t + 0.033); p.exponentialRampToValueAtTime(0.001, t + 0.22);
    const s = nz(g, t + 0.03, 0.06, 'bandpass', 2900, 1.4);
    s.a.gain.setValueAtTime(v * 0.45, t + 0.03); s.a.gain.exponentialRampToValueAtTime(0.001, t + 0.085);
  }
  function vHat(g, t, v, open) {
    const sm = samp(g.ctx, open ? 'hato' : 'hatc');
    if (sm) return hit(g, sm, t, v * (open ? 0.6 : 0.65));
    const d = open ? 0.26 : 0.045, n = nz(g, t, d + 0.02, 'highpass', open ? 6800 : 7600, 0.9, g.metal);
    n.a.gain.setValueAtTime(v * 0.75, t); n.a.gain.exponentialRampToValueAtTime(0.001, t + d);
    const air = nz(g, t, d * 0.6 + 0.02, 'highpass', 9000);
    air.a.gain.setValueAtTime(v * 0.18, t); air.a.gain.exponentialRampToValueAtTime(0.001, t + d * 0.6);
  }
  // the quiet in-between sixteenths: a closed hat, or a shaker in the deep kit
  function vSoft(g, t, v) {
    if (MIX.kit !== 'deep') return vHat(g, t, v, false);
    const n = nz(g, t, 0.09, 'bandpass', 6200, 1.3);
    n.a.gain.setValueAtTime(0, t); n.a.gain.linearRampToValueAtTime(v * 0.9, t + 0.014); n.a.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
  }
  function vSnare(g, t, v) {
    const sm = samp(g.ctx, 'snare');
    if (sm) return hit(g, sm, t, v * 0.7);
    const c = g.ctx, n = nz(g, t, 0.16, 'highpass', 1700);
    n.a.gain.setValueAtTime(v * 0.5, t); n.a.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    for (const f of [185, 330]) {
      const o = c.createOscillator(), a = c.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(f * 1.25, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.03);
      a.gain.setValueAtTime(v * 0.3, t); a.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
      o.connect(a); a.connect(g.drum); o.start(t); o.stop(t + 0.13);
    }
  }
  function vCrash(g, t, v) {
    const c = g.ctx, sm = samp(c, 'crash');
    if (sm) hit(g, sm, t, v * 0.9);
    else {
      const n = nz(g, t, 1.8, 'highpass', 4800, 0.7, g.metal);
      n.a.gain.setValueAtTime(v * 0.55, t); n.a.gain.exponentialRampToValueAtTime(0.001, t + 1.7);
      const w = nz(g, t, 1.2, 'highpass', 6500);
      w.a.gain.setValueAtTime(v * 0.3, t); w.a.gain.exponentialRampToValueAtTime(0.001, t + 1.1);
    }
    const o = c.createOscillator(), a = c.createGain(); // a low thump under the crash
    o.type = 'sine'; o.frequency.setValueAtTime(85, t); o.frequency.exponentialRampToValueAtTime(36, t + 0.5);
    a.gain.setValueAtTime(v * 0.9, t); a.gain.exponentialRampToValueAtTime(0.001, t + 0.7);
    o.connect(a); a.connect(g.drum); o.start(t); o.stop(t + 0.75);
  }
  // one bar of the rising noise that leads into a drop
  function vRiser(g, t, dur, p0, p1) {
    const n = nz(g, t, dur, 'bandpass', 500, 1.6), f = (p) => 380 * Math.pow(22, p), l = (p) => 0.03 + 0.26 * p * p;
    n.f.frequency.setValueAtTime(f(p0), t); n.f.frequency.exponentialRampToValueAtTime(f(p1), t + dur);
    n.a.gain.setValueAtTime(0, t); n.a.gain.linearRampToValueAtTime(l(p0), t + 0.012);
    n.a.gain.linearRampToValueAtTime(l(p1), t + dur - 0.012); n.a.gain.linearRampToValueAtTime(0, t + dur);
  }
  // sidechain: everything but the drums dips on the kick and swells back
  function duck(g, t, spb, depth) {
    for (const p of [g.duck.gain, g.bassDuck.gain]) {
      p.setTargetAtTime(depth, Math.max(0, t - 0.004), 0.004);
      p.setTargetAtTime(1, t + 0.03, spb * 0.2);
    }
  }

  function levels(g, seg, t) {
    const set = (p, v, tc) => (t == null ? (p.value = v) : p.setTargetAtTime(v, t, tc));
    set(g.revSend.gain, seg.rev == null ? 0.14 : seg.rev, 0.05);
    set(g.music.gain, seg.kick ? LV.music : LV.musicNoKick, 0.04); // without a kick the music can sit louder
    set(g.drum.gain, LV.drum * (MIX.drums / 0.8), 0.04);
    set(g.bass.gain, 0.5 * (MIX.bass / 0.8), 0.04);
    set(g.drive.gain, 1 + 1.1 * MIX.loud, 0.05);
    for (const L of seg.layers) setChan(g, L, t);
  }
  function scheduleStep(g, tl, pos, t, man) {
    const spb = 60 / tl.bpm, sd = spb / 4, r = NT.stepEvents(tl, pos), seg = r.seg, now = g.live ? g.ctx.currentTime : -1;
    g.filt.frequency.setTargetAtTime(NT.cutoff(seg, r.frac, man && man.cut), t, 0.03);
    if (r.ls % 4 === 0) {
      levels(g, seg, t);
      if (!seg.side || !r.kick) { g.duck.gain.setTargetAtTime(1, t, 0.03); g.bassDuck.gain.setTargetAtTime(1, t, 0.03); }
    }
    for (const e of r.ev) {
      if (e.n && e.n._hot > now && now >= 0) continue; // she just played this note by hand; do not sound it twice
      switch (e.k) {
        case 'kick': vKick(g, t, e.v); if (seg.side) duck(g, t, spb, 0.25); break;
        case 'clap': vClap(g, t, e.v); break;
        case 'hatc': vHat(g, t, e.v, false); break;
        case 'hats': vSoft(g, t, e.v); break;
        case 'hato': vHat(g, t, e.v, true); break;
        case 'snare': vSnare(g, t, e.v); break;
        case 'crash': vCrash(g, t, e.v); break;
        case 'riser': vRiser(g, t, spb * 4, e.bar / e.bars, (e.bar + 1) / e.bars); break;
        case 'note': { const L = seg.layers[e.li]; vNote(g, chan(g, L.id).in, L.sound, t + e.o * sd, e.l * spb, e.p, e.v); break; }
        case 'bass': vBass(g, t + e.o * sd, e.l * spb, e.p, e.v, MIX.bsound); break;
      }
    }
  }
  function prime(g, tl, pos, man) {
    const r = NT.stepEvents(tl, pos);
    g.filt.frequency.value = NT.cutoff(r.seg, r.frac, man && man.cut);
    levels(g, r.seg, null);
  }

  function tick() {
    if (!P) return;
    const c = ctx, tl = P.tl;
    while (P && P.t0 + (P.next - P.base) * P.sd < c.currentTime + 0.22) {
      if (!tl.loop && P.next >= tl.total) {
        const left = P.t0 + (tl.total - P.base) * P.sd - c.currentTime;
        clearInterval(timer); timer = 0;
        const me = P;
        setTimeout(() => { if (P === me) stop(); }, Math.max(0, left) * 1000 + 900);
        return;
      }
      scheduleStep(P.g, tl, P.next % tl.total, Math.max(c.currentTime, P.t0 + (P.next - P.base) * P.sd), P.man);
      P.next++;
    }
  }
  function posNow() { return (ctx.currentTime - P.t0) / P.sd + P.base; }
  function frame() {
    if (!P) return;
    const pos = posNow();
    if (P.onPos && pos >= P.base) P.onPos(P.tl.loop ? pos % P.tl.total : Math.min(pos, P.tl.total), P.tl);
    raf = requestAnimationFrame(frame);
  }

  /* opt: {from (step), man:{cut}, onPos(step, tl), onStop()} */
  function play(tl, opt) {
    stop();
    opt = opt || {};
    const c = kick0();
    NT.prep(tl);
    const g = makeGraph(c, tl.bpm), from = opt.from || 0;
    g.live = true;
    prime(g, tl, from, opt.man);
    P = { tl, g, sd: 60 / tl.bpm / 4, t0: c.currentTime + 0.1, next: from, base: from, man: opt.man || {}, onPos: opt.onPos };
    onStop = opt.onStop || null;
    tick();
    timer = setInterval(tick, 30);
    raf = requestAnimationFrame(frame);
  }
  function kill(g) {
    try {
      g.out.gain.setTargetAtTime(0, g.ctx.currentTime, 0.012);
      setTimeout(() => { try { g.comp.disconnect(); } catch (e) {} }, 250);
    } catch (e) {}
  }
  function stop() {
    if (timer) { clearInterval(timer); timer = 0; }
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    const cb = onStop; onStop = null;
    if (P) { kill(P.g); P = null; }
    if (buf) { try { buf.s.onended = null; buf.s.stop(); } catch (e) {} buf = null; }
    if (cb) cb();
  }

  /* plays a recorded take as it is */
  function playPCM(pcm, sr, cb) {
    stop();
    const c = kick0();
    const b = c.createBuffer(1, pcm.length, sr);
    b.getChannelData(0).set(pcm);
    const s = c.createBufferSource(), gn = c.createGain();
    s.buffer = b; gn.gain.value = 0.95; s.connect(gn); gn.connect(c.destination);
    onStop = cb || null;
    buf = { s, t0: c.currentTime, dur: b.duration };
    s.onended = () => { if (buf && buf.s === s) stop(); };
    s.start();
  }

  /* notes played by hand: through the running loop's mix when there is one */
  function handGraph() {
    if (P) return P.g;
    const c = kick0();
    if (!prev || prev.ctx !== c) { prev = makeGraph(c, 124); prev.revSend.gain.value = 0.1; prev.drive.gain.value = 1.6; }
    return prev;
  }
  function ping(snd, midi, len, bass) {
    const g = handGraph(), t = g.ctx.currentTime + 0.005;
    if (bass) vBass(g, t, len || 0.3, midi, 0.9, MIX.bsound);
    else vNote(g, chan(g, '_hand').in, snd, t, len || 0.35, midi, 0.85);
  }
  /* returns a function that releases the note */
  function noteOn(id, snd, midi, vel, bass) {
    const g = handGraph(), t = g.ctx.currentTime + 0.003;
    if (bass) { vBass(g, t, 0.3, midi, vel || 0.9, MIX.bsound); return () => {}; }
    return vNote(g, chan(g, id || '_hand').in, snd, t, null, midi, vel || 0.85);
  }
  /* where the loop is now, in 1/16 steps, moved back by the time sound needs to reach her ears */
  function pos() {
    if (!P) return null;
    const lat = (ctx.outputLatency || 0) + (ctx.baseLatency || 0) + 0.015;
    const p = posNow() - lat / P.sd;
    return { step: ((p % P.tl.total) + P.tl.total) % P.tl.total, time: ctx.currentTime };
  }

  /* offline render of a whole timeline to stereo PCM, 8 bars at a time */
  async function render(tl, onProg, raw) { // raw: no normalizing (for level measurements)
    NT.prep(tl);
    const OC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const sr = 44100, sd = 60 / tl.bpm / 4, tail = 3, total = tl.total, CH = 128;
    const n = Math.ceil((total * sd + tail) * sr), L = new Float32Array(n), R = new Float32Array(n);
    for (let a = 0; a < total; a += CH) {
      const b = Math.min(total, a + CH), oc = new OC(2, Math.ceil(((b - a) * sd + tail) * sr), sr), g = makeGraph(oc, tl.bpm);
      prime(g, tl, a, {});
      for (let s = a; s < b; s++) scheduleStep(g, tl, s, 0.02 + (s - a) * sd, {});
      const out = await new Promise((res, rej) => {
        oc.oncomplete = (e) => res(e.renderedBuffer);
        const p = oc.startRendering(); if (p && p.then) p.then(res, rej);
      });
      const off = Math.round(a * sd * sr), l = out.getChannelData(0), r = out.getChannelData(1);
      for (let i = 0; i < l.length && off + i < n; i++) { L[off + i] += l[i]; R[off + i] += r[i]; }
      if (onProg) onProg(b / total);
      await new Promise((res) => setTimeout(res, 0));
    }
    // The parts went through the master limiter one by one, so where two parts overlap (a held note or a
    // reverb tail over the start of the next part) the sum can go over full scale. A soft knee catches those
    // few samples; otherwise they would set the normalizing and make the whole file quieter.
    if (!raw) {
      const T = 0.9, kn = (x) => { const a = Math.abs(x); return a <= T ? x : Math.sign(x) * (T + (1 - T) * Math.tanh((a - T) / (1 - T))); };
      for (let i = 0; i < n; i++) { L[i] = kn(L[i]); R[i] = kn(R[i]); }
    }
    let mx = 0;
    for (let i = 0; i < n; i++) { const v = Math.max(Math.abs(L[i]), Math.abs(R[i])); if (v > mx) mx = v; }
    const k = raw ? 1 : mx > 0 ? 0.94 / mx : 1;
    for (let i = 0; i < n; i++) { L[i] *= k; R[i] *= k; }
    return { ch: [L, R], sr };
  }

  return {
    SOUNDS, BASS, KITS, LV, ctx: getCtx, wake, reset, session, play, stop, playPCM, ping, noteOn, pos, render,
    setMix: (m) => { MIX = m; },
    playing: () => !!P, pcmPlaying: () => !!buf,
    live: () => P,
  };
})();
