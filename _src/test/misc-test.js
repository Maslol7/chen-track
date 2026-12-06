const { chromium } = require('playwright');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'he-IL', acceptDownloads: true });
  const p = await ctx.newPage();
  p.on('response', (r) => { if (r.status() >= 400) console.log('HTTP', r.status(), r.url()); });
  p.on('pageerror', (e) => console.log('[pageerror]', String(e.stack || e).slice(0, 500)));
  await p.goto('http://localhost:8766/dist/site/index.html');
  await p.waitForSelector('.part');
  console.log("fileName:", await p.evaluate(() => fileName("mid")));
  await p.click('[data-tab="song"]');
  await p.click('[data-a="more"][data-k="midi"]');
  const [d] = await Promise.all([p.waitForEvent('download'), p.click('[data-a="expMidi"]')]);
  console.log('suggested:', d.suggestedFilename());
  // timing accuracy of the scheduler: measure kick times against the grid
  const drift = await p.evaluate(async () => {
    const tl = partTL(PJ.parts[0]);
    AE.play(tl, {});
    await new Promise((r) => setTimeout(r, 2500));
    const L = AE.live(); const c = AE.ctx();
    const exp = (c.currentTime - L.t0) / L.sd; const out = { next: L.next, exp: exp.toFixed(1), state: c.state };
    AE.stop(); return out;
  });
  console.log('scheduler:', JSON.stringify(drift));
  await b.close();
})();
