'use strict';
/* The structure of the track: sections in order, what plays in each, transitions, the mix, export. */
const END_TIP = {
  fill: 'Fill: תוף מתגלגל בחצי התיבה האחרונה. מסמן שמשהו עומד להשתנות.',
  nokick: 'תיבה בלי kick: ה-kick והבס יוצאים לתיבה אחת, והחזרה שלהם מרגישה חזקה יותר.',
  riser: 'Riser: רעש שעולה בשתי התיבות האחרונות ומושך אל החלק הבא.',
};
function vSong() {
  const L = songLen(), pl = isPlaying('song', 'song'), st3 = stageOK(3);
  let h = '<div class="card"><div class="row"><button class="ib pri" style="width:64px;height:64px" data-a="playSong" data-from="0" aria-label="' + (pl ? 'עצירה' : 'ניגון מההתחלה') + '">' + fic(pl ? 'stop' : 'play') + '</button>' +
    '<div class="grow"><div class="h2">מבנה השיר</div><div class="sub">' + L.bars + ' תיבות · <span class="ltr">' + mmss(L.sec) + '</span> דקות</div></div></div>' +
    '<div class="strip" id="strip">' + PJ.song.map((s, i) => '<button class="t-' + s.type + '" style="flex:' + s.bars + '" data-a="playSong" data-from="' + i + '" data-sec="' + s.id + '" aria-label="ניגון מ-' + NT.TYPES[s.type].name + '">' + (s.bars >= 8 ? NT.TYPES[s.type].name.replace('Breakdown', 'Break') : '') + '</button>').join('') + '</div>' +
    '<p class="sub">לחיצה על חלק בפס מנגנת ממנו. שינוי בשיר קורה כמעט תמיד אחרי 8 או 16 תיבות.</p></div>';
  PJ.song.forEach((s, i) => {
    const T = NT.TYPES[s.type], ps = (s.parts || []).map(partById).filter(Boolean), open = S.openSec === s.id, E = s.end || {};
    h += '<div class="sec" data-sec="' + s.id + '"><button class="hd" data-a="openSec" data-id="' + s.id + '" aria-expanded="' + open + '"><span class="dot t-' + s.type + '"></span><span class="nm ltr">' + T.name + '</span><span class="sub grow">' + T.he + ' · ' + s.bars + ' תיבות' + (ps.length ? ' · ' + ps.map((p) => esc(p.name)).join(' + ') : '') + '</span>' + ic(open ? 'up' : 'down') + '</button>';
    if (open) {
      const out = s.type === 'outro';
      h += '<div class="bd"><div><div class="lab">סוג החלק ' + hl('sections') + '</div><div class="chips">' + Object.keys(NT.TYPES).map((k) => chip(s.type === k, 'data-a="secType" data-id="' + s.id + '" data-k="' + k + '"', NT.TYPES[k].name, 'acc ltr')).join('') + '</div><p class="sub" style="margin-top:6px">' + SEC_TIP[s.type] + '</p></div>' +
        '<div><div class="lab">אורך בתיבות</div><div class="chips">' + [4, 8, 16, 32].map((b) => chip(s.bars === b, 'data-a="secBars" data-id="' + s.id + '" data-b="' + b + '"', b)).join('') + '</div></div>' +
        '<div><div class="lab">מה מתנגן (אפשר כמה יחד)</div><div class="chips">' + PJ.parts.map((p) => chip((s.parts || []).indexOf(p.id) >= 0, 'data-a="secPart" data-id="' + s.id + '" data-p="' + p.id + '"', esc(p.name) + (hasNotes(p) ? '' : ' (אין תווים)'))).join('') + '</div>' +
        '<div class="chips" style="margin-top:8px">' + chip(s.soft, 'data-a="secSoft" data-id="' + s.id + '"', 'אקורדים בסאונד רך (Pad)') + '</div></div>' +
        '<div><div class="lab">שכבות ' + hl('secLayers') + '</div><div class="chips">' + [['kick', 'Kick'], ['hat', 'Hats'], ['clap', 'Clap'], ['bass', 'בס']].map((x) => chip(s[x[0]], 'data-a="secLayer" data-id="' + s.id + '" data-k="' + x[0] + '"', x[1])).join('') + '</div></div>';
      if (st3) {
        h += '<div><div class="lab">איך החלק מתפתח ' + hl('grad') + '</div><div class="chips">' + chip(s.grad, 'data-a="secGrad" data-id="' + s.id + '"', out ? 'יציאה הדרגתית' : 'כניסה הדרגתית') + '</div><p class="sub" style="margin-top:6px">' +
          (out ? 'השכבות יוצאות אחת אחת: קודם בס ו-clap, אחר כך hats, וה-kick נשאר עד הסוף.' : 'השכבות נכנסות אחת אחת: קודם kick, ברבע החלק hats, בחצי clap ובס. כך החלק נבנה במקום להתחיל מלא.') + '</p></div>' +
          '<div><div class="lab">מעבר בסוף החלק ' + hl('end') + '</div><div class="chips">' + chip(E.fill, 'data-a="secEnd" data-id="' + s.id + '" data-k="fill"', 'Fill') + chip(E.nokick, 'data-a="secEnd" data-id="' + s.id + '" data-k="nokick"', 'תיבה בלי kick') + chip(E.riser, 'data-a="secEnd" data-id="' + s.id + '" data-k="riser"', 'Riser') + '</div>' +
          '<p class="sub" style="margin-top:6px">' + (END_TIP[S.endTip] || 'מעבר מכין את האוזן לשינוי. אפשר לשלב כמה.') + '</p></div>';
      }
      h += '<div class="row wrap"><button class="btn sm mint" data-a="playSong" data-from="' + i + '">' + fic('play') + 'לנגן מכאן</button>' +
        '<button class="ib sm" data-a="secMove" data-id="' + s.id + '" data-d="-1" aria-label="להקדים"' + (i === 0 ? ' disabled' : '') + '>' + ic('up') + '</button>' +
        '<button class="ib sm" data-a="secMove" data-id="' + s.id + '" data-d="1" aria-label="לאחר"' + (i === PJ.song.length - 1 ? ' disabled' : '') + '>' + ic('down') + '</button>' +
        '<button class="btn sm" data-a="secDup" data-id="' + s.id + '">לשכפל</button>' +
        '<button class="ib sm' + (S.del === s.id ? ' bad' : '') + '" data-a="secDel" data-id="' + s.id + '" aria-label="מחיקת החלק">' + ic('trash') + '</button></div></div>';
    }
    h += '</div>';
  });
  h += '<button class="btn" data-a="secAdd">' + ic('plus') + 'חלק נוסף</button>';
  if (!st3) h += '<p class="hint">' + ic('lock') + ' כניסה הדרגתית ומעברים בין חלקים נפתחים בשלב 3.</p>';
  if (stageOK(4)) h += vMix();
  else h += '<p class="hint">' + ic('lock') + ' המיקס (ווליום לכל שכבה, סוג התופים, עוצמה) נפתח בשלב 4.</p>';
  h += '<div class="card"><div class="row"><span class="h3">לקחת את השיר החוצה</span>' + hl('export') + '</div>';
  if (PREVIEW) h += '<p class="sub">ייצוא קבצים (השיר כקובץ WAV, ו-MIDI ל-DAW) עובד באתר עצמו, לא בתצוגה המקדימה.</p>';
  else {
    const R = S.exp && S.exp.ready, busy = S.exp && !R;
    if (R) {
      // the file is ready: she taps to share or save, so the phone sees a real tap and allows it
      h += '<div class="hint"><b>הקובץ מוכן</b> (<span class="ltr">' + R.mb + ' MB</span>). אפשר לייצא שוב בכל שלב, למשל כדי להשוות גרסאות.</div><div class="row wrap">' +
        (canShareFiles() ? '<button class="btn pri" data-a="shareFile">' + ic('file') + 'לשתף או לשמור</button>' : '') +
        '<a class="btn' + (canShareFiles() ? '' : ' pri') + '" href="' + R.url + '" download="' + esc(R.name) + '">' + ic('dl') + 'להוריד</a>' +
        '<button class="btn" data-a="expClose">סגירה</button></div>';
    } else {
      h += '<button class="btn pri" data-a="expWav"' + (busy ? ' disabled' : '') + '>' + ic('dl') + (busy ? 'מכין את הקובץ…' : 'לייצא את השיר (WAV)') + '</button>' +
        (busy ? '<div class="bar acc"><i id="expBar" style="width:' + Math.round(S.exp.p * 100) + '%"></i></div>' : '');
    }
    h += '<p class="sub">קובץ של מה ששומעים כאן, לשיתוף או להאזנה במקום אחר. הייצוא פתוח בכל שלב, לא רק בסוף.</p>' +
      '<button class="more" data-a="more" data-k="midi" aria-expanded="' + !!S.more.midi + '">' + ic(S.more.midi ? 'up' : 'down') + 'להמשיך ב-DAW</button>';
    if (S.more.midi) h += '<div class="row"><button class="btn sm" data-a="expMidi">' + ic('dl') + 'MIDI ל-DAW</button>' + hl('midi') + '</div><p class="sub">התווים של כל אלמנט, הבס והתופים בערוצים נפרדים, לפתיחה ב-Ableton, Logic או GarageBand. לא חובה: אפשר לסיים את השיר כאן.</p>';
  }
  h += '</div>';
  return h;
}
function vMix() {
  const m = PJ.mix, sl = (label, attrs, v, min, max) => '<div class="mixrow"><label>' + label + '</label><input type="range" min="' + min + '" max="' + max + '" step="0.01" value="' + v + '" ' + attrs + ' data-c="saveEnd" aria-label="' + label + '"></div>';
  let h = '<div class="card"><div class="row"><span class="h2">מיקס</span>' + hl('mix') + '</div><p class="sub">מיקס הוא האיזון בין השכבות. נגני את השיר והזיזי תוך כדי. כלל אצבע: ה-kick והבס הכי חזקים, ואחריהם האלמנט הראשי.</p>' +
    sl('תופים', 'data-i="mixv" data-k="drums"', m.drums, 0.3, 1.2) + sl('בס', 'data-i="mixv" data-k="bass"', m.bass, 0.3, 1.2);
  for (const p of PJ.parts.filter(hasNotes)) h += sl(esc(p.name), 'data-i="pvol" data-id="' + p.id + '"', p.vol, 0.2, 1.2);
  h += '<div><div class="lab">סוג התופים ' + hl('kit') + '</div><div class="chips">' + Object.keys(AE.KITS).map((k) => chip(m.kit === k, 'data-a="kit" data-k="' + k + '"', AE.KITS[k].name)).join('') + '</div><p class="sub" style="margin-top:6px">' + AE.KITS[m.kit].he + '</p></div>' +
    '<div><div class="lab">סאונד הבס ' + hl('bsound') + '</div><div class="chips">' + Object.keys(AE.BASS).map((k) => chip(m.bsound === k, 'data-a="bsound" data-k="' + k + '"', AE.BASS[k].name, 'ltr')).join('') + '</div><p class="sub" style="margin-top:6px">' + AE.BASS[m.bsound].he + '</p></div>' +
    sl('עוצמה כללית', 'data-i="mixv" data-k="loud"', m.loud, 0, 1) +
    '<p class="sub">' + hl('loud') + ' העוצמה הכללית עובדת עם limiter: מגביל שמרים את השיר בלי לתת לו לעוות. גבוה מדי, והשיר נשמע לחוץ ושטוח.</p>' +
    '<p class="sub">חיתוך בסים פועל לבד: מכל מה שאינו kick או בס מוסרים הצלילים הנמוכים, כדי שלא יתנגשו בהם.</p></div>';
  return h;
}
const SEC_TIP = {
  intro: 'פתיחה שקטה: kick ו-hats, והאלמנט מאחורי פילטר סגור. נותנת לדיג\'יי זמן להתחבר.',
  build: 'בנייה: ה-kick יוצא, תוף מתגלגל ורעש עולה, הפילטר נפתח. מכינה את השיא.',
  drop: 'השיא: כל השכבות יחד. כאן ההוק.',
  break: 'הפוגה: בלי תופים. מקום לנשום ולהציג אקורדים ומלודיה.',
  outro: 'סיום: חוזרים ל-kick ו-hats, והפילטר נסגר בהדרגה.',
};
function songPos(step, tl) {
  let cur = null;
  for (const s of tl.segs) if (step >= s.start && step < s.start + s.steps) { cur = s.secId; break; }
  if (songPos.last !== cur) {
    songPos.last = cur;
    $$('[data-sec]').forEach((el) => el.classList.toggle('cur', el.dataset.sec === cur));
  }
}
function playSong(fromIdx) {
  const tl = songTL();
  NT.prep(tl);
  const from = tl.segs[fromIdx] ? tl.segs[fromIdx].start : 0;
  songPos.last = null;
  AE.play(tl, { from, onPos: songPos, onStop: playStopped });
  S.play = { kind: 'song', id: 'song' };
  PJ.heard = (PJ.heard || 0) + 1;
  render();
}
function expMidi() {
  const tl = NT.prep(songTL()), names = {};
  const EN = { 'הוק': 'Hook', 'פתיחה': 'Intro', 'פזמון': 'Chorus', 'מלודיה': 'Melody', 'ברייקדאון': 'Breakdown', 'אקורדים': 'Chords' };
  // Latin track names: not every DAW reads Hebrew in a MIDI file
  PJ.parts.forEach((p, i) => { names[p.id] = EN[p.name] || (/^[\x20-\x7e]+$/.test(p.name) ? p.name : 'Element ' + (i + 1)); });
  saveFile(fileName('mid'), NT.midi(tl, names), 'audio/midi');
  toast('קובץ ה-MIDI נשמר. גוררים אותו ל-DAW.');
}
let shareOK = null;
function canShareFiles() {
  if (shareOK == null) { try { shareOK = !!(navigator.canShare && navigator.canShare({ files: [new File(['x'], 'a.wav', { type: 'audio/wav' })] })); } catch (e) { shareOK = false; } }
  return shareOK;
}
function expClose() { if (S.exp && S.exp.ready) { try { URL.revokeObjectURL(S.exp.ready.url); } catch (e) {} } S.exp = null; }
/* Rendering takes a while, and a phone only lets a page save or share a file right after a tap.
   So the render ends with a "ready" card, and the tap on it does the saving. */
async function expWav() {
  if (S.exp && !S.exp.ready) return;
  expClose();
  AE.stop();
  S.exp = { p: 0 }; render();
  try {
    const out = await AE.render(songTL(), (p) => { if (S.exp) S.exp.p = p; const b = $('#expBar'); if (b) b.style.width = Math.round(p * 100) + '%'; });
    const blob = new Blob([AU.wav(out.ch, out.sr)], { type: 'audio/wav' });
    S.exp = { ready: { blob, url: URL.createObjectURL(blob), name: fileName('wav'), mb: Math.max(1, Math.round(blob.size / 1048576)) } };
    PJ.exported = (PJ.exported || 0) + 1; save();
    track('exp', { mb: S.exp.ready.mb, sec: Math.round(out.ch[0].length / out.sr) });
  } catch (e) { S.exp = null; track('expErr', { m: String(e && e.message).slice(0, 120) }); toast('הכנת הקובץ נכשלה. נסי שיר קצר יותר.'); }
  render();
}
async function shareFile() {
  const r = S.exp && S.exp.ready;
  if (!r) return;
  try { await navigator.share({ files: [new File([r.blob], r.name, { type: 'audio/wav' })], title: PJ.name }); }
  catch (e) { if (!e || e.name !== 'AbortError') toast('השיתוף לא הצליח. אפשר ללחוץ "להוריד".', 3500); }
}
