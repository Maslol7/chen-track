// Renders a short version of the song with several mix settings and prints loudness per section.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const p = await (await b.newContext()).newPage();
  p.on('pageerror', (e) => console.log('[pageerror]', String(e.stack || e).slice(0, 400)));
  await p.goto('http://localhost:8766/dist/site/index.html');
  await p.waitForSelector('.part');
  const res = await p.evaluate(async () => {
    const out = [];
    PJ.song.forEach((s) => { s.bars = 4; });
    const mel = newPart('m', 'pluck', 'melody'); mel.notes = { list: exampleMelody(), bars: 2 }; PJ.parts.push(mel);
    PJ.song[2].parts.push(mel.id); PJ.song[5].parts.push(mel.id);
    for (const v of [{ n: 'x0x samples', m: {} }, { n: 'synth clean', m: { kit: 'clean' } }, { n: 'loud max', m: { loud: 1 } }, { n: 'loud min', m: { loud: 0 } }, { n: 'deep+organ', m: { kit: 'deep', bsound: 'organ' } }, { n: 'sub bass', m: { bsound: 'sub' } }]) {
      PJ.mix = Object.assign({ drums: 0.8, bass: 0.8, loud: 0.4, kit: 'x0x', bsound: 'saw' }, v.m); AE.setMix(PJ.mix);
      const r = await AE.render(songTL()), L = r.ch[0], R = r.ch[1], sr = r.sr, bar = (4 * 60) / PJ.bpm, row = { n: v.n };
      let t = 0;
      for (const s of PJ.song) {
        const a = Math.floor(t * sr), e = Math.floor((t + s.bars * bar) * sr); let q = 0, sd = 0, pk = 0;
        for (let i = a; i < e; i++) { q += L[i] * L[i]; const d = (L[i] - R[i]) / 2; sd += d * d; pk = Math.max(pk, Math.abs(L[i])); }
        row[s.type + (row[s.type] != null ? '2' : '')] = (10 * Math.log10(q / (e - a) + 1e-12)).toFixed(1) + ' (side ' + (10 * Math.log10(sd / (e - a) + 1e-12)).toFixed(0) + ')';
        t += s.bars * bar;
      }
      out.push(row);
    }
    return out;
  });
  for (const r of res) console.log(JSON.stringify(r));
  await b.close();
})();
