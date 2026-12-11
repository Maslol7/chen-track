'use strict';
/* The element screen: 1. record and choose a take, 2. the notes (fix them, or play them on the screen),
   3. hear it as house. Tools open stage by stage. */
const TIP = {
  kick: 'Kick: תוף הבס. מכה על כל רבע, זה הדופק של האוס.',
  hat: 'Hats: מצילות בין מכות ה-kick. הן נותנות את התנועה.',
  clap: 'Clap: מחיאת כף על רבע 2 ורבע 4.',
  bass: 'בס: הצליל הנמוך של כל אקורד, מנוגן בין מכות ה-kick.',
  side: 'Sidechain: בכל מכת kick שאר הכלים נחלשים לרגע. זו ה"נשימה" של האוס.',
};
function when(ts) {
  const d = new Date(ts), now = new Date(), same = d.toDateString() === now.toDateString();
  const hm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  return same ? 'היום ' + hm : d.getDate() + '.' + (d.getMonth() + 1) + ' ' + hm;
}

/* which list the note editor shows: the element's notes or its bass line */
const onBass = (p) => S.layer === 'bass' && p.role !== 'melody' && stageOK(2) && hasNotes(p);
function viewList(p) { return onBass(p) ? bassOf(p) : p.notes.list; }
function editList(p) { // a pattern bass becomes her own bass line on the first change
  if (!onBass(p)) return p.notes.list;
  if (!p.bass.custom) { p.bass.custom = bassOf(p).map((n) => ({ b: n.b, l: n.l, p: n.p, v: n.v })); p.bass.touched = 1; S._ui = 1; }
  return p.bass.custom;
}
function touched(p) { if (!onBass(p)) { p.notes.edited = true; delete p.notes.example; } }
/* after a change in the editor: redraw it, or the whole screen when other controls changed too */
function afterEdit(part) {
  if (S._ui) { S._ui = 0; render(); return; }
  drawRoll(part); renderNoteBar();
  const u = $('[data-a="undo"]'); if (u) u.disabled = !S.undo.length;
}
function pushUndo(p) {
  S.undo.push({ id: p.id, bass: onBass(p), custom: !!p.bass.custom, bars: p.notes.bars, list: JSON.stringify(viewList(p), (k, v) => (k[0] === '_' ? undefined : v)) });
  if (S.undo.length > 40) S.undo.shift();
}
function undo() {
  const u = S.undo.pop(), p = u && partById(u.id);
  if (!p) return;
  if (u.bass) p.bass.custom = u.custom ? JSON.parse(u.list) : null; else p.notes.list = JSON.parse(u.list);
  if (u.bars) p.notes.bars = u.bars;
  S.sel = null; save(); refreshLive(); render();
}

function vPart(p) {
  const recHere = S.rec && S.rec.part === p.id, busy = S.busy && S.busy.id === p.id ? S.busy : null, st2 = stageOK(2);
  let h = '<div class="bar2"><button class="ib" data-a="closePart" aria-label="חזרה">' + ic('back') + '</button>' +
    '<input class="grow" type="text" data-c="partName" value="' + esc(p.name) + '" maxlength="24" aria-label="שם האלמנט">' +
    '<button class="ib sm' + (S.del === 'part' ? ' bad' : '') + '" data-a="delPart" aria-label="מחיקת האלמנט">' + ic('trash') + '</button></div>';
  if (S.del === 'part') h += '<p class="warn">למחוק את "' + esc(p.name) + '" עם כל ההקלטות שלו? לחיצה נוספת על הפח מוחקת.</p>';

  /* 1 */
  h += '<div class="step"><span class="n">1</span><span class="t">להקליט ולבחור</span>' + hl('rec') + '</div><div class="card">';
  if (!PREVIEW && REC.supported()) {
    h += '<div class="recbox"><button class="rec' + (recHere ? ' live' : '') + '" data-a="rec" aria-label="' + (recHere ? 'עצירת ההקלטה' : 'הקלטה') + '">' + (recHere ? fic('stop') : ic('mic')) + '</button><div class="grow">' +
      (recHere ? '<div class="clock" id="recClock">0:00</div><div class="meter"><i id="recMeter"></i></div>'
        : '<div class="h3">' + (p.takes.length ? 'גרסה נוספת' : 'הניחי את הטלפון על הפסנתר') + '</div><div class="sub">לחיצה מתחילה להקליט, לחיצה נוספת עוצרת. נגני חופשי, בלי מטרונום.</div>') + '</div></div>';
  } else {
    h += '<p class="hint">' + (PREVIEW ? 'בתצוגה המקדימה אין מיקרופון.' : 'הדפדפן הזה לא נותן גישה למיקרופון.') + ' אפשר לייבא הקלטה מ"תזכורות קוליות" או כל קובץ אודיו.</p>';
  }
  if (S.micErr) h += '<p class="warn">' + esc(S.micErr) + '</p>';
  h += '<label class="btn sm" style="align-self:flex-start">' + ic('file') + 'ייבוא קובץ הקלטה<input type="file" accept="audio/*,video/*,.m4a,.mp3,.wav" data-c="importTake" hidden></label>';
  if (p.takes.length) {
    h += '<div style="display:flex;flex-direction:column;gap:8px">';
    for (const t of p.takes) {
      const on = p.chosen === t.id;
      h += '<div class="take' + (on ? ' on' : '') + '"><button class="ib sm mint" data-a="playTake" data-id="' + t.id + '" aria-label="האזנה">' + fic(isPlaying('take', t.id) ? 'stop' : 'play') + '</button>' +
        '<div class="wv"><canvas data-wave="' + t.id + '" data-pk="' + esc((t.pk || []).join(',')) + '"></canvas>' +
        '<div class="lbl"><span>טייק ' + t.n + '</span><span class="ltr">' + mmss(t.dur) + '</span><span>' + when(t.at) + '</span></div>' +
        '<input type="text" data-c="takeNote" data-id="' + t.id + '" value="' + esc(t.note || '') + '" placeholder="הערה (למשל: יותר איטי, סיום אחר)" maxlength="60" aria-label="הערה לטייק"></div>' +
        '<div style="display:flex;flex-direction:column;gap:6px"><button class="ib sm' + (on ? ' gold' : '') + '" data-a="star" data-id="' + t.id + '" aria-label="בחירת הטייק" aria-pressed="' + on + '">' + ic('star', on ? 'fill' : '') + '</button>' +
        '<button class="ib sm' + (S.del === t.id ? ' bad' : '') + '" data-a="delTake" data-id="' + t.id + '" aria-label="מחיקת הטייק">' + ic('trash') + '</button></div></div>';
    }
    h += '</div>';
    if (!p.chosen) h += '<p class="hint">האזיני לגרסאות וסמני בכוכב את <b>הטובה ביותר</b>. רק היא תהפוך לתווים. ' + hl('takes') + '</p>';
    else if (p.takes.length > 1) h += '<p class="sub">הכוכב מסמן את הגרסה שהופכת לתווים. אפשר להעביר אותו לטייק אחר. ' + hl('takes') + '</p>';
  }
  h += '</div>';

  /* 2 */
  const n = p.notes, ok2 = !!p.chosen || hasGrid(p) || st2, bassL = hasGrid(p) && onBass(p);
  h += '<div class="step' + (ok2 ? '' : ' off') + '"><span class="n">2</span><span class="t">תווים</span>' + hl('detect') + '</div><div class="card" id="notesCard">';
  if (busy) {
    h += '<div class="h3" id="busyMsg">' + (busy.stage === 'load' ? 'טוען את מזהה התווים…' : 'מזהה תווים…') + '</div><div class="bar"><i id="busyBar" style="width:' + Math.round(busy.p * 100) + '%"></i></div><p class="sub">זה רץ ברקע. אפשר להמשיך לעבוד או לצאת מהמסך, ותופיע הודעה כשהתווים מוכנים.</p>';
  } else if (DET.q.includes(p.id)) {
    h += '<p class="sub">הטייק בתור לזיהוי תווים. הזיהוי יתחיל כשהקודם יסתיים.</p>';
  } else if (!hasGrid(p)) {
    h += p.chosen ? '<p>האפליקציה מקשיבה לטייק שבחרת וכותבת את התווים שלו. אחר כך אפשר לתקן ידנית.</p><button class="btn pri" data-a="transcribe">' + ic('notes') + 'להפוך את הטייק לתווים</button>'
      : '<p class="sub">קודם בוחרים טייק בכוכב.</p>';
    if (st2) h += '<button class="btn" data-a="playHere">לנגן על המסך, בלי הפסנתר</button>';
  } else {
    if (n.example) h += '<p class="hint">אלה <b>תווי דוגמה</b>, כדי שיהיה מה לשמוע. כשתהפכי טייק שלך לתווים הם יוחלפו.</p>';
    else if (n.fit && !n.list.length) h += '<p class="warn">לא נמצאו תווים ברגישות הזו. פתחי "התאמה לקצב" והזיזי את "כמה תווים" לכיוון "יותר".</p>';
    else if (n.fit && !n.edited) h += '<p class="sub">זוהו ' + n.list.length + ' תווים. הם יושרו לרשת של 1/16, והרשת עוקבת אחרי שינויים קטנים בקצב שלך.</p>';
    if (n.fit && !n.example) h += vTempo(n);
    if (st2) {
      const k = songKey();
      h += '<div class="chips">' + chip(S.mode === 'edit', 'data-a="mode" data-m="edit"', 'עריכה', 'acc') + (bassL ? '' : chip(S.mode === 'pads', 'data-a="mode" data-m="pads"', 'כפתורי אקורדים', 'acc')) + chip(S.mode === 'keys', 'data-a="mode" data-m="keys"', 'מקלדת', 'acc') + hl('modes') + '</div>';
      if (p.role !== 'melody' && hasNotes(p)) h += '<div class="row"><span class="lab" style="margin:0">מה עורכים</span><div class="chips">' + chip(!bassL, 'data-a="layer" data-l="notes"', 'תווים') + chip(bassL, 'data-a="layer" data-l="bass"', 'בס') + '</div></div>';
      if (k) h += '<p class="sub">הסולם כנראה <b class="ltr">' + k.name + '</b> (' + k.he + '). הנקודות במקלדת מסמנות את הצלילים שלו.</p>';
    }
    h += '<div class="rollwrap" id="roll"><canvas class="keys" id="rollKeys"></canvas><div class="scroll"><canvas id="rollCv" data-a="rollTap"></canvas><i class="ph" id="rollPh"></i></div></div>';
    const pl = isPlaying('part', p.id);
    h += '<div class="row wrap"><button class="btn sm mint" data-a="playPart">' + fic(pl ? 'stop' : 'play') + (pl ? 'עצירה' : 'לשמוע') + '</button>' + soloChip() +
      (st2 && S.mode !== 'edit' ? '<button class="btn sm' + (S.recLoop ? ' recon' : '') + '" data-a="recLoop" aria-pressed="' + !!S.recLoop + '">' + fic('dot') + (S.recLoop ? 'מקליטה' : 'הקלטה') + '</button>' : '') +
      '<button class="btn sm" data-a="undo"' + (S.undo.length ? '' : ' disabled') + '>' + ic('undo') + 'ביטול</button>' +
      '<button class="btn sm" data-a="zoom">' + (S.zoom ? 'להקטין' : 'להגדיל') + '</button>' +
      (st2 && S.mode !== 'edit' ? '<button class="btn sm" data-a="clearNotes">לנקות</button>' : '') + '</div>';
    if (st2 && S.mode !== 'edit') h += '<div class="lamps" id="lamps" aria-hidden="true"><i></i><i></i><i></i><i></i></div>';
    if (st2 && S.mode === 'pads' && !bassL) h += vPads();
    else if (st2 && S.mode === 'keys') h += vKeys(p, bassL);
    else h += '<p class="sub">לחיצה על תו בוחרת אותו. לחיצה על משבצת ריקה מוסיפה תו. כל משבצת היא 1/16. ' + hl('roll') + hl('grid') + '</p>';
    if (st2 && S.mode !== 'edit') h += '<p class="sub">"הקלטה" כותבת את מה שמנגנים לתוך הלופ. ' + hl('recLoop') + '</p>';
    if (bassL) h += '<p class="sub">' + (p.bass.custom ? 'זה קו בס שערכת בעצמך. ' : 'זה הבס שנגזר מהאקורדים. שינוי ראשון הופך אותו לקו בס משלך. ') + 'התווים של האלמנט מוצגים חיוורים ברקע.</p>';
    h += '<div class="fit"><label>אורך הלופ</label><div class="chips">' + [1, 2, 4, 8].map((b) => chip(n.bars === b, 'data-a="bars" data-b="' + b + '"', b)).join('') + '<span class="sub" style="align-self:center">תיבות</span>' + hl('loop') + '</div></div>';
    if (n.bars < 16 && hasNotes(p)) h += '<div class="row wrap"><button class="btn sm" data-a="dupLoop">להכפיל את הלופ (' + n.bars * 2 + ' תיבות)</button>' + hl('dup') + '</div><p class="sub">לופ קצר חוזר לבד בכל חלק בשיר. צריך יותר תיבות כדי לשנות משהו בחזרה (למשל סיום אחר)? מכפילים ועורכים את החצי השני.</p>';
    if (p.chosen && p.chosen !== n.take && !(S.busy && S.busy.id === p.id)) h += '<button class="btn sm" data-a="transcribe" style="align-self:flex-start">' + (S.del === 'tr' ? 'התיקונים שלך יימחקו. לחיצה נוספת מאשרת' : n.take ? 'תווים מהטייק שנבחר' : 'להחליף בתווים מהטייק') + '</button>';
    if (!n.example) h += vTranspose(p);
    if (n.raw) {
      h += '<button class="more" data-a="more" data-k="fit" aria-expanded="' + !!S.more.fit + '">' + ic(S.more.fit ? 'up' : 'down') + 'תיקון הזיהוי</button>';
      if (S.more.fit) {
        h += '<div class="blk"><p class="sub">כאן מתקנים איך ההקלטה הפכה לתווים. כל שינוי בונה את התווים מחדש מההקלטה.</p>' +
          '<div class="lab">הקצב שזוהה בהקלטה ' + hl('fix') + '</div><p class="sub">אם התווים לא נופלים על הפעמות, הקצב שזוהה לא מדויק. ‎÷2 ו-×2 מתקנים זיהוי של חצי או כפול מהקצב.</p><div class="row wrap"><div class="stepper"><button class="ib sm" data-a="fitBpm" data-d="-0.5" aria-label="לאט יותר">' + ic('left') + '</button><b>' + n.fit.bpm + '</b><button class="ib sm" data-a="fitBpm" data-d="0.5" aria-label="מהר יותר">' + ic('right') + '</button></div>' +
          '<button class="btn sm ltr" data-a="fitMul" data-m="0.5">÷2</button><button class="btn sm ltr" data-a="fitMul" data-m="2">×2</button><button class="btn sm" data-a="fitAuto">זיהוי אוטומטי</button></div>' +
          '<div class="lab">להזיז את כל התווים</div><p class="sub">אם הכול יושב משבצת אחת מוקדם או מאוחר מדי.</p><div class="stepper"><button class="ib sm" data-a="fitOff" data-d="-1" aria-label="מוקדם יותר">' + ic('left') + '</button><span class="sub" style="direction:rtl">משבצת</span><button class="ib sm" data-a="fitOff" data-d="1" aria-label="מאוחר יותר">' + ic('right') + '</button></div>' +
          '<div class="row"><label class="lab" for="sens" style="margin:0">כמה תווים לזהות</label>' + hl('sens') + '</div><p class="sub">פחות: רק הצלילים החזקים. יותר: גם צלילים חלשים, ולפעמים גם רעשים.</p><div><input type="range" id="sens" min="0" max="1" step="0.05" value="' + n.sens + '" data-c="sens" aria-label="רגישות הזיהוי"><div class="row sp sub"><span>פחות</span><span>יותר</span></div></div></div>';
      }
      if (S.pendingFit) h += '<div class="warn">השינוי בונה את התווים מחדש מההקלטה, והתיקונים הידניים יימחקו.<div class="row"><button class="btn sm" data-a="fitYes">לבנות מחדש</button><button class="btn sm" data-a="fitNo">לבטל</button></div></div>';
      else if (n.fit && n.fit.conf < 0.4 && !n.edited) h += '<p class="hint">הקצב בהקלטה לא יציב מספיק לזיהוי בטוח. אם התווים לא יושבים טוב, נסי טייק קצר יותר (2 עד 4 תיבות) או תקני את הקצב ב"תיקון הזיהוי".</p>';
    }
  }
  h += '</div>';

  /* 3 */
  h += '<div class="step' + (hasNotes(p) ? '' : ' off') + '"><span class="n">3</span><span class="t">לשמוע בהאוס</span></div><div class="card">';
  if (!hasNotes(p)) h += '<p class="sub">כשיהיו תווים, כאן הם יתנגנו בסאונד אלקטרוני מעל ביט.</p>';
  else {
    const m = p.mix, pl = isPlaying('part', p.id), mates = PJ.parts.filter((q) => q.id !== p.id && hasNotes(q));
    h += '<div class="row"><button class="ib pri" style="width:64px;height:64px" data-a="playPart" aria-label="' + (pl ? 'עצירה' : 'נגן') + '">' + fic(pl ? 'stop' : 'play') + '</button><div class="grow"><div class="h3">' + esc(p.name) + ' בלופ</div><div class="sub ltr" style="text-align:right">' + PJ.bpm + ' BPM</div></div>' + soloChip() + '</div>' +
      '<div><div class="lab">סאונד ' + hl('sound') + '</div><div class="chips">' + Object.keys(AE.SOUNDS).map((k) => chip(p.sound === k, 'data-a="sound" data-k="' + k + '"', AE.SOUNDS[k].name, 'acc')).join('') + '</div><p class="sub" style="margin-top:6px">' + esc(AE.SOUNDS[p.sound].he) + '</p></div>' +
      '<div><div class="lab">שכבות ' + hl('layers') + '</div><div class="chips">' + [['kick', 'Kick'], ['hat', 'Hats'], ['clap', 'Clap'], ['bass', 'בס'], ['side', 'Sidechain']].map((x) => chip(m[x[0]], 'data-a="mix" data-k="' + x[0] + '"', x[1])).join('') + '</div>' +
      '<p class="sub" id="mixTip" style="margin-top:6px">' + esc(TIP[S.tip || 'side']) + '</p></div>';
    if (st2) {
      if (p.role !== 'melody' && m.bass) {
        h += '<div><div class="lab">דפוס הבס ' + hl('bassPat') + '</div>';
        if (p.bass.custom) h += '<div class="row wrap"><span class="tag gold">קו בס משלך</span><button class="btn sm" data-a="bassAuto">לחזור לדפוס מוכן</button><button class="btn sm" data-a="editBass">לערוך</button></div>';
        else h += '<div class="chips">' + Object.keys(NT.BASS).map((k) => chip(p.bass.pat === k, 'data-a="bassPat" data-k="' + k + '"', NT.BASS[k].name)).join('') + '<button class="btn sm" data-a="editBass">לערוך תו תו</button></div><p class="sub" style="margin-top:6px">' + NT.BASS[p.bass.pat].he + '</p>';
        h += '</div>';
      }
      h += '<div><div class="lab">לנגן יחד עם ' + hl('with') + '</div>' + (mates.length ? '<div class="chips">' + mates.map((q) => chip((p.with || []).indexOf(q.id) >= 0, 'data-a="with" data-id="' + q.id + '"', esc(q.name))).join('') + '</div><p class="sub" style="margin-top:6px">כך שומעים אם שני אלמנטים מתאימים זה לזה, לפני שמשבצים אותם בשיר.</p>'
        : '<p class="sub">כשיהיה עוד אלמנט עם תווים, אפשר יהיה לשמוע אותם יחד.</p>') + '</div>' +
        '<div><div class="lab">התפקיד בשיר ' + hl('role') + '</div><div class="chips">' + chip(p.role !== 'melody', 'data-a="role" data-r="chords"', 'אקורדים') + chip(p.role === 'melody', 'data-a="role" data-r="melody"', 'מלודיה') + '</div><p class="sub" style="margin-top:6px">' + (p.role === 'melody' ? 'מלודיה: קו של צליל אחד, בדרך כלל גבוה. אין לה בס משלה.' : 'אקורדים: כמה צלילים יחד. מהם נגזר גם הבס.') + '</p></div>';
    }
    h += '<div><div class="lab">עוצמה ' + hl('vol') + '</div>' +
      '<label class="lab" for="vol">התווים של ' + esc(p.name) + '</label><input type="range" id="vol" min="0.2" max="1.6" step="0.01" value="' + p.vol + '" data-i="vol" data-c="saveEnd">' +
      '<label class="lab" for="drv">הביט (תופים)</label><input type="range" id="drv" min="0" max="1.2" step="0.01" value="' + PJ.mix.drums + '" data-i="mixv" data-k="drums" data-c="saveEnd">' +
      '<p class="sub">איך התווים יושבים מול הביט. העוצמה של הביט משותפת לכל השיר.</p></div>';
    if (stageOK(4)) {
      h += '<div><div class="lab">אפקטים ' + hl('fx') + '</div><div class="chips">' + chip(p.fx.rev, 'data-a="fx" data-k="rev"', 'Reverb') + chip(p.fx.del, 'data-a="fx" data-k="del"', 'Delay') + '</div><p class="sub" style="margin-top:6px">Reverb: הדהוד, מרחיק את הצליל ונותן לו חלל. Delay: הד שחוזר בקצב השיר.</p></div>';
    }
    h += '<button class="more" data-a="more" data-k="tone" aria-expanded="' + !!S.more.tone + '">' + ic(S.more.tone ? 'up' : 'down') + 'פילטר וגובה</button>';
    if (S.more.tone) {
      h += '<div><div class="row"><label class="lab" for="cut" style="margin:0">פילטר: מעמום לבהיר</label>' + hl('filter') + '</div><input type="range" id="cut" min="0" max="1" step="0.01" value="' + m.cut + '" data-i="cut" data-c="saveEnd"></div>' +
        '<div class="row"><span class="lab grow" style="margin:0">גובה ' + hl('oct') + '</span><div class="stepper"><button class="ib sm" data-a="oct" data-d="-1" aria-label="אוקטבה למטה">' + ic('down') + '</button><b>' + (p.oct > 0 ? '+' : '') + (p.oct || 0) + ' אוקטבה</b><button class="ib sm" data-a="oct" data-d="1" aria-label="אוקטבה למעלה">' + ic('up') + '</button></div></div>';
    }
  }
  h += '</div>';
  return h;
}

/* ---------- playing on the screen: chord buttons and a keyboard ---------- */
function vPads() {
  let ch = songChords();
  if (ch.length) PJ.pal = ch; else ch = PJ.pal || []; // the buttons stay when she clears the notes to start over
  S._chords = ch;
  if (!ch.length) return '<p class="hint">כפתורי האקורדים נוצרים מהאקורדים שכבר יש בשיר. קודם הפכי טייק של אקורדים לתווים, או נגני במקלדת.</p>';
  return '<div class="pads" id="pads">' + ch.map((c, i) => '<button class="pad" data-pad="' + i + '"><b class="ltr">' + esc(c.name) + '</b><span class="ltr">' + c.ps.map((x) => NT.NAMES[x % 12]).join(' ') + '</span></button>').join('') + '</div>' +
    '<p class="sub">אלה האקורדים שניגנת בפסנתר. הקישי אותם מעל הביט כדי ליצור קצב חדש. עם "הקלטה" כל הקשה נכתבת בלופ, ונשמעת שוב בסיבוב הבא.</p>';
}
function kbStart(p, bass) { return 12 * ((S.kbOct != null ? S.kbOct : bass ? 2 : p.role === 'melody' ? 4 : 3) + 1); }
function vKeys(p, bass) {
  const c0 = kbStart(p, bass), k = songKey(), W = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16], B = [[1, 0], [3, 1], [6, 3], [8, 4], [10, 5], [13, 7], [15, 8]];
  const dot = (m) => (k && k.scale.indexOf(m % 12) >= 0 ? '<i class="' + (m % 12 === k.pc ? 'root' : '') + '"></i>' : '');
  let h = '<div class="row sp"><div class="stepper"><button class="ib sm" data-a="kbOct" data-d="-1" aria-label="אוקטבה למטה">' + ic('left') + '</button><b class="ltr">' + NT.name(c0) + '-' + NT.name(c0 + 16) + '</b><button class="ib sm" data-a="kbOct" data-d="1" aria-label="אוקטבה למעלה">' + ic('right') + '</button></div><span class="sub">טווח המקלדת</span></div>' +
    '<div class="kb" id="kb">';
  for (const w of W) h += '<button class="wk" data-key="' + (c0 + w) + '" aria-label="' + NT.name(c0 + w) + '">' + dot(c0 + w) + (w % 12 === 0 ? '<span class="ltr">' + NT.name(c0 + w) + '</span>' : '') + '</button>';
  for (const b of B) h += '<button class="bk" data-key="' + (c0 + b[0]) + '" style="left:' + ((b[1] + 1) * 10 - 3) + '%" aria-label="' + NT.name(c0 + b[0]) + '">' + dot(c0 + b[0]) + '</button>';
  h += '</div><p class="sub">' + (bass ? 'נגני את קו הבס. ' : '') + 'עם "הקלטה" מה שמנגנים נכתב בלופ, מיושר לרשת. אפשר להוסיף עוד תווים בכל סיבוב.</p>';
  return h;
}
const HELD = new Map();
function surfDown(e) {
  const el = e.target.closest ? e.target.closest('[data-pad],[data-key]') : null, p = S.part && partById(S.part);
  if (!el || !p || !hasGrid(p)) return;
  e.preventDefault();
  try { el.setPointerCapture(e.pointerId); } catch (x) {}
  const bass = onBass(p), ps = el.dataset.pad != null ? ((S._chords || [])[+el.dataset.pad] || { ps: [] }).ps : [+el.dataset.key];
  const offs = ps.map((m) => AE.noteOn(p.id, p.sound, m + (bass ? 0 : 12 * (p.oct || 0)), 0.85, bass));
  el.classList.add('down');
  trackHit((el.dataset.pad != null ? 'pad' : 'key') + (S.recLoop ? 'Rec' : ''));
  HELD.set(e.pointerId, { ps, offs, el, at: S.recLoop && isPlaying('part', p.id) ? AE.pos() : null });
}
function surfUp(e) {
  const h = HELD.get(e.pointerId);
  if (!h) return;
  HELD.delete(e.pointerId);
  h.el.classList.remove('down');
  for (const f of h.offs) if (f) f();
  if (h.at) recordHit(h);
}
/* writes what she just played into the loop, on the nearest 1/16 */
function recordHit(h) {
  const p = S.part && partById(S.part), L = AE.live(), now = AE.pos();
  if (!p || !L || !now || !hasGrid(p)) return;
  const loop = p.notes.bars * 16;
  let len = now.step - h.at.step;
  if (len < 0) len += L.tl.total;
  const st = Math.round(h.at.step) % loop, l = clamp(Math.round(len), 1, 16) / 4, hot = AE.ctx().currentTime + 0.4;
  pushUndo(p);
  const list = editList(p);
  for (const m of h.ps) {
    const i = list.findIndex((q) => q.p === m && Math.abs(q.b * 4 - st) < 0.01);
    if (i >= 0) list.splice(i, 1);
    list.push({ b: st / 4, l, p: m, v: 0.8, _hot: hot });
  }
  list.sort((a, c) => a.b - c.b || a.p - c.p);
  touched(p); save(); refreshLive(); afterEdit(p);
}

function drawWave(c) {
  const pk = (c.dataset.pk || '').split(',').map(Number).filter((v) => !isNaN(v));
  const dpr = window.devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight;
  if (!w || !pk.length) return;
  c.width = w * dpr; c.height = h * dpr;
  const x = c.getContext('2d'); x.scale(dpr, dpr); x.fillStyle = '#aaa2b9';
  const bw = w / pk.length;
  pk.forEach((v, i) => { const bh = Math.max(2, v * h); x.fillRect(i * bw, (h - bh) / 2, Math.max(1, bw - 1), bh); });
}

/* ---------- recording and takes ---------- */
async function addTake(part, pcm, sr) {
  const t = AU.tidy(pcm, sr);
  if (t.quiet || t.pcm.length < sr * 0.4) {
    track('recEmpty', { p: part.id, sec: +(pcm.length / sr).toFixed(1), quiet: t.quiet ? 1 : 0 });
    toast('לא נקלט צליל. בדקי שהמיקרופון מאושר ונסי שוב.', 4000); return null;
  }
  part.n = (part.n || 0) + 1;
  const take = { id: uid(), n: part.n, at: Date.now(), dur: t.pcm.length / sr, sr, note: '', pk: AU.peaks(t.pcm, 56) };
  await DB.set('audio', take.id, AU.wav([t.pcm], sr));
  part.takes.unshift(take);
  if (part.takes.length === 1) part.chosen = take.id;
  if (!PJ.started) { PJ.started = take.at; autoDeadline(PJ); }
  save();
  track('take', { p: part.id, id: take.id, dur: +take.dur.toFixed(1), sr });
  cloudSoon(3000);
  autoDetect(part);
  return take;
}
async function startRec(part) {
  S.micErr = '';
  try {
    await REC.start((lvl, sec) => {
      const c = $('#recClock'), m = $('#recMeter');
      if (c) c.textContent = mmss(sec);
      if (m) m.style.width = Math.min(100, Math.round(Math.sqrt(lvl) * 110)) + '%';
    });
    REC.onAutoStop((out) => finishRec(out));
    S.rec = { part: part.id };
    if (!PREVIEW) loadBP().catch(() => {}); // the note model loads while she plays
  } catch (e) {
    S.rec = null;
    track('micErr', { n: e && e.name, m: String(e && e.message).slice(0, 120) });
    S.micErr = e && e.name === 'NotAllowedError' ? 'אין הרשאה למיקרופון. אשרי אותה בהגדרות הדפדפן לאתר הזה ונסי שוב.' : 'לא הצלחתי לפתוח את המיקרופון. אפשר לייבא קובץ הקלטה במקום.';
  }
  render();
}
async function finishRec(out) {
  const part = S.rec && partById(S.rec.part);
  S.rec = null;
  if (part && out) { const t = await addTake(part, out.pcm, out.sr); if (t) toast('טייק ' + t.n + ' נשמר'); }
  render();
}

/* ---------- piano roll ---------- */
const ROLL = { rh: 18, cw: 16, lo: 55, hi: 72, top: 0, steps: 32 };
function rollRange(list, bass) {
  let lo = 127, hi = 0;
  for (const q of list) { lo = Math.min(lo, q.p); hi = Math.max(hi, q.p); }
  if (!list.length) { lo = bass ? 36 : 57; hi = bass ? 43 : 69; }
  lo = Math.max(0, lo - 3); hi = Math.min(127, hi + 3);
  while (hi - lo < 14) { if (hi < 127) hi++; if (lo > 0) lo--; }
  return { lo, hi };
}
function drawRoll(part) {
  const cv = $('#rollCv'), kc = $('#rollKeys');
  if (!cv) return;
  const n = part.notes, steps = n.bars * 16, bass = onBass(part), inLoop = (q) => q.b < n.bars * 4;
  const list = viewList(part).filter(inLoop), ghost = (bass ? n.list : stageOK(2) && part.role !== 'melody' && part.mix.bass ? bassOf(part) : []).filter(inLoop);
  // while she plays on the screen the editor is a small display, so the buttons or keys fit under it
  const small = stageOK(2) && S.mode !== 'edit', rh = (ROLL.rh = small ? 9 : 18);
  const rg = rollRange(list, bass), rows = rg.hi - rg.lo + 1, dpr = window.devicePixelRatio || 1;
  const avail = cv.parentElement.clientWidth || 300, top = stageOK(2) && !bass ? 18 : 0;
  const cw = S.zoom ? 26 : Math.max(13, avail / Math.min(steps, 32));
  ROLL.cw = cw; ROLL.lo = rg.lo; ROLL.hi = rg.hi; ROLL.top = top; ROLL.steps = steps;
  const W = Math.round(steps * cw), H = rows * rh + top;
  cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px';
  const x = cv.getContext('2d'); x.scale(dpr, dpr);
  const black = (p) => [1, 3, 6, 8, 10].indexOf(((p % 12) + 12) % 12) >= 0;
  x.fillStyle = '#181520'; x.fillRect(0, 0, W, H);
  for (let r = 0; r < rows; r++) {
    const p = rg.hi - r;
    x.fillStyle = black(p) ? '#15121c' : '#1e1a28'; x.fillRect(0, top + r * rh, W, rh);
    if (p % 12 === 0) { x.fillStyle = 'rgba(255,255,255,.16)'; x.fillRect(0, top + (r + 1) * rh - 1, W, 1); }
  }
  for (let s = 0; s <= steps; s++) {
    x.fillStyle = s % 16 === 0 ? 'rgba(255,255,255,.4)' : s % 4 === 0 ? 'rgba(255,255,255,.16)' : 'rgba(255,255,255,.05)';
    x.fillRect(Math.round(s * cw), top, s % 16 === 0 ? 2 : 1, H - top);
  }
  const pad = small ? 1 : 2;
  const box = (q) => { x.beginPath(); const a = [q.b * 4 * cw + 1, top + (rg.hi - q.p) * rh + pad, Math.max(6, q.l * 4 * cw - 2), rh - pad * 2]; if (x.roundRect) x.roundRect(a[0], a[1], a[2], a[3], small ? 2 : 4); else x.rect(a[0], a[1], a[2], a[3]); };
  x.fillStyle = bass ? 'rgba(121,220,198,.22)' : 'rgba(255,209,102,.3)';
  for (const q of ghost) if (q.p >= rg.lo && q.p <= rg.hi) { box(q); x.fill(); }
  for (const q of list) {
    const sel = q === S.sel;
    x.globalAlpha = sel ? 1 : 0.55 + 0.45 * (q.v == null ? 0.8 : q.v);
    x.fillStyle = sel ? '#ff7d5c' : bass ? '#ffd166' : '#79dcc6';
    box(q); x.fill();
    x.globalAlpha = 1;
    if (sel) { x.strokeStyle = '#fff'; x.lineWidth = 2; x.stroke(); }
  }
  if (top) { // chord names over the notes
    x.font = '700 11px system-ui,sans-serif'; x.textBaseline = 'middle'; x.fillStyle = '#ffd166';
    let lastX = -99, lastName = '';
    for (const c of NT.chordsAt(list, n.bars)) {
      if (c.ps.length < 3) continue;
      const name = NT.chordName(c.ps), cx = c.s * cw + 2;
      if (name === lastName || cx < lastX + 30) continue;
      x.fillText(name, cx, top / 2 + 1); lastX = cx + x.measureText(name).width; lastName = name;
    }
  }
  kc.width = 38 * dpr; kc.height = H * dpr; kc.style.width = '38px'; kc.style.height = H + 'px';
  const k = kc.getContext('2d'); k.scale(dpr, dpr);
  k.font = '600 10.5px system-ui,sans-serif'; k.textBaseline = 'middle'; k.textAlign = 'center';
  for (let r = 0; r < rows; r++) {
    const p = rg.hi - r;
    k.fillStyle = black(p) ? '#15121c' : '#2b2738'; k.fillRect(0, top + r * rh, 38, rh - 1);
    if (!black(p) && (!small || p % 12 === 0)) { k.fillStyle = p % 12 === 0 ? '#f4efe9' : '#aaa2b9'; k.fillText(NT.name(p), 19, top + r * rh + rh / 2); }
  }
}
function rollPos(step) {
  const ph = $('#rollPh');
  if (ph) { ph.style.display = 'block'; ph.style.transform = 'translateX(' + ((step % ROLL.steps) * ROLL.cw).toFixed(1) + 'px)'; }
  const beat = Math.floor(step / 4) % 4;
  if (rollPos.beat !== beat) { rollPos.beat = beat; $$('#lamps i').forEach((el, i) => el.classList.toggle('on', i === beat)); }
}
function rollTap(part, e) {
  const cv = $('#rollCv'), r = cv.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top - ROLL.top;
  if (py < 0 || (stageOK(2) && S.mode !== 'edit')) return; // in the playing modes the editor only shows
  const n = part.notes, bass = onBass(part), pitch = ROLL.hi - Math.floor(py / ROLL.rh), st = px / ROLL.cw;
  const had = S.undo.length;
  pushUndo(part);
  const list = editList(part);
  let hit = null;
  for (const q of list) if (q.p === pitch && st >= q.b * 4 - 0.25 && st < (q.b + q.l) * 4 + 0.25) hit = q;
  track('ed', { p: part.id, k: hit ? 'sel' : 'add', pitch, b: hit ? hit.b : clamp(Math.floor(st) / 4, 0, n.bars * 4 - 0.25), bass: bass ? 1 : 0 });
  if (hit) { S.sel = S.sel === hit ? null : hit; S.undo.length = had; }
  else {
    const b = clamp(Math.floor(st) / 4, 0, n.bars * 4 - 0.25);
    const q = { b, l: S.lastLen || 0.5, p: pitch, v: bass ? 0.9 : 0.8 };
    list.push(q); list.sort((a, c) => a.b - c.b || a.p - c.p);
    touched(part); S.sel = q; save(); refreshLive();
  }
  if (S.sel) AE.ping(part.sound, S.sel.p + (bass ? 0 : 12 * (part.oct || 0)), 0.3, bass);
  afterEdit(part);
}
function renderNoteBar() {
  let el = $('#notebar');
  const part = S.part && partById(S.part), q = S.sel;
  if (!part || !q || !hasGrid(part) || viewList(part).indexOf(q) < 0) { if (el) el.remove(); S.sel = null; return; }
  if (!el) { el = document.createElement('div'); el.id = 'notebar'; el.className = 'notebar'; document.body.appendChild(el); }
  const lens = { 0.25: '1/16', 0.5: '1/8', 1: 'רבע', 2: 'חצי', 4: 'תיבה' };
  el.innerHTML = '<div class="in2"><div class="row sp"><span><b class="ltr">' + NT.name(q.p) + '</b> (' + NT.heName(q.p) + ') · אורך ' + (lens[q.l] || Math.round(q.l * 4) + '/16') + '</span><button class="btn sm" data-a="noteDone">סיום</button></div>' +
    '<div class="btns"><button class="ib" data-a="note" data-k="left" aria-label="מוקדם יותר">' + ic('left') + '</button><button class="ib" data-a="note" data-k="right" aria-label="מאוחר יותר">' + ic('right') + '</button>' +
    '<button class="ib" data-a="note" data-k="up" aria-label="חצי טון למעלה">' + ic('up') + '</button><button class="ib" data-a="note" data-k="down" aria-label="חצי טון למטה">' + ic('down') + '</button>' +
    '<button class="ib" data-a="note" data-k="short">קצר</button><button class="ib" data-a="note" data-k="long">ארוך</button>' +
    '<button class="ib bad" data-a="note" data-k="del" aria-label="מחיקת התו">' + ic('trash') + '</button></div></div>';
}
function noteEdit(part, k) {
  const q = S.sel, n = part.notes, bass = onBass(part);
  if (!q) return;
  pushUndo(part);
  const list = editList(part), max = n.bars * 4 - 0.25;
  if (k === 'left') q.b = clamp(q.b - 0.25, 0, max);
  if (k === 'right') q.b = clamp(q.b + 0.25, 0, max);
  if (k === 'up') q.p = clamp(q.p + 1, 12, 108);
  if (k === 'down') q.p = clamp(q.p - 1, 12, 108);
  if (k === 'short') q.l = Math.max(0.25, q.l - 0.25);
  if (k === 'long') q.l = Math.min(8, q.l + 0.25);
  if (k === 'short' || k === 'long') S.lastLen = q.l;
  if (k === 'del') { list.splice(list.indexOf(q), 1); S.sel = null; }
  if (k === 'up' || k === 'down') AE.ping(part.sound, q.p + (bass ? 0 : 12 * (part.oct || 0)), 0.3, bass);
  touched(part);
  save(); refreshLive(); afterEdit(part);
}
/* changes that rebuild the notes from the recording */
function fitChange(part, fn) {
  const n = part.notes;
  if (n.edited && !S.fitOK) { S.pendingFit = fn; render(); return; }
  fn(n); rebuildNotes(part, false); S.sel = null; S.undo = []; save(); refreshLive(); render();
}

/* The tempo: what she played, what the song plays, and a choice. The notes are kept in beats,
   so the song tempo only changes how fast the loop plays, never which notes she played. */
function vTempo(n) {
  const mine = Math.round(n.fit.avg || n.fit.bpm), song = PJ.bpm, r = song / mine, inRange = mine >= 80 && mine <= 140;
  const opts = (inRange ? [mine] : []).concat([110, 118, 124, 128].filter((v) => !inRange || Math.abs(v - mine) > 3));
  let h = '<div class="blk"><div class="lab">קצב ' + hl('tempo') + '</div><p class="sub">ניגנת בערך ב-<b class="ltr">' + mine + ' BPM</b>. השיר מתנגן ב-<b class="ltr">' + song + ' BPM</b>' +
    (Math.abs(r - 1) < 0.04 ? ', כמעט כמו שניגנת.' : r > 1 ? ', אז הלופ נשמע מהר יותר ממה שניגנת (פי <span class="ltr">' + r.toFixed(2) + '</span>).' : ', אז הלופ נשמע לאט יותר ממה שניגנת.') + '</p>' +
    '<div class="chips">' + opts.map((v) => chip(song === v, 'data-a="songBpm" data-v="' + v + '"', v === mine ? 'הקצב שלי (' + v + ')' : String(v))).join('') + '</div>' +
    (inRange ? '' : '<p class="hint">' + (mine < 80 ? 'ניגנת לאט מאוד בשביל האוס. אם כל פעמה שלך היא בעצם שתי פעמות, לחצי ‎×2 ב"תיקון הזיהוי".' : 'ניגנת מהר מאוד בשביל האוס. אם כל שתי פעמות שלך הן בעצם פעמה אחת, לחצי ‎÷2 ב"תיקון הזיהוי".') + '</p>') +
    '<p class="sub">BPM הוא מספר הפעמות בדקה. יש קצב אחד לכל השיר. בהאוס הוא בדרך כלל בין 118 ל-128, ואפשר להתחיל בקצב שלך ולהעלות אחר כך.</p></div>';
  return h;
}
/* Transposition: the whole element up or down, or into the key of another element */
function vTranspose(p) {
  if (!hasNotes(p)) return '';
  const n = p.notes, k = NT.key(n.list), tr = n.tr || 0, open = S.more.tr;
  let h = '<button class="more" data-a="more" data-k="tr" aria-expanded="' + !!open + '">' + ic(open ? 'up' : 'down') + 'סולם וטרנספוזיציה' + (tr ? ' <span class="ltr">(' + (tr > 0 ? '+' : '') + tr + ')</span>' : '') + '</button>';
  if (!open) return h;
  h += '<div class="blk"><p class="sub">טרנספוזיציה מזיזה את כל התווים של האלמנט באותו מספר חצאי טונים. זו אותה מנגינה, רק גבוהה או נמוכה יותר.</p>' +
    (k ? '<p>הסולם של האלמנט: <b class="ltr">' + k.name + '</b> (' + k.he + ')' + (tr ? ', <span class="ltr">' + (tr > 0 ? '+' : '') + tr + '</span> חצאי טונים מהמקור' : '') + '. ' + hl('key') + hl('trans') + '</p>' : '') +
    '<div class="row wrap"><button class="btn sm" data-a="trans" data-d="-1">חצי טון למטה</button><button class="btn sm" data-a="trans" data-d="1">חצי טון למעלה</button>' +
    (tr ? '<button class="btn sm" data-a="trans" data-d="' + -tr + '">לחזור למקור</button>' : '') + '</div>';
  const others = PJ.parts.filter((q) => q.id !== p.id && realNotes(q));
  if (k && others.length) {
    h += '<div class="lab">להתאים לסולם של אלמנט אחר</div>';
    for (const q of others) {
      const kq = NT.key(q.notes.list), d = kq ? NT.keyShift(k, kq) : 0;
      if (!kq) continue;
      h += '<div class="row wrap"><span class="grow">' + esc(q.name) + ': <b class="ltr">' + kq.name + '</b> (' + kq.he + ')</span>' +
        (d ? '<button class="btn sm" data-a="trans" data-d="' + d + '">להתאים <span class="ltr">(' + (d > 0 ? '+' : '') + d + ')</span></button>' : '<span class="sub">כבר באותו סולם</span>') + '</div>';
    }
    h += '<p class="sub">"אותו סולם" כולל גם את הסולם המקביל (למשל <span class="ltr">Em</span> ו-<span class="ltr">G</span>): אותם צלילים, ולכן הם נשמעים טוב ביחד.</p>';
  }
  return h + '</div>';
}
/* hear the notes alone, without drums and bass */
const soloOver = () => (S.solo ? { kick: 0, hat: 0, clap: 0, bass: 0, side: 0 } : null);
function soloChip() { return chip(!!S.solo, 'data-a="solo"', 'רק התווים, בלי ביט') + hl('solo'); }
