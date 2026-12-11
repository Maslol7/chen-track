'use strict';
/* The four stages, the short lessons that run on her own notes, and the tasks of each stage. */
const STAGES = [
  { t: 'סקיצה', d: 'מהפסנתר לתווים: מקליטים גרסאות, בוחרים את הטובה, והיא הופכת לתווים שמתנגנים בסאונד של האוס.', tools: 'הקלטה, בחירת טייק, עורך תווים, סאונדים.' },
  { t: 'גרוב ושכבות', d: 'האלמנטים מתחילים לעבוד יחד: בס שמתאים לאקורדים, אלמנט שני, ונגינה ישר על המסך בלי הפסנתר.', tools: 'דפוסי בס ועריכת בס, "לנגן יחד עם", כפתורי אקורדים, מקלדת, ווליום לכל אלמנט. הכול בתוך מסך האלמנט.' },
  { t: 'מבנה', d: 'מלופ לשיר: מה מתנגן בכל חלק, איך חלק נבנה, ואיך עוברים מחלק לחלק.', tools: 'כניסה הדרגתית, fill, תיבה בלי kick ו-riser. הכול במסך "מבנה", בתוך כל חלק.' },
  { t: 'מיקס וסיום', d: 'הליטוש: אפקטים, איזון בין השכבות, עוצמה, וקובץ מוכן.', tools: 'reverb ו-delay במסך האלמנט. מיקס, סוג התופים, סאונד הבס ועוצמה כללית במסך "מבנה".' },
];
const LESSONS = [
  { id: 'beat', st: 1, t: 'הביט: ארבע על הרצפה', s: 'Kick, clap ו-hats',
    p: ['בהאוס ה-<b>kick</b> (תוף הבס) מכה על כל רבע: 1, 2, 3, 4. קוראים לזה four on the floor.',
      'ה-<b>clap</b> יושב על רבע 2 ועל רבע 4.',
      'ה-<b>hat</b> (מצילה) יושב בין המכות, על ה"ו". הוא מה שגורם לראש לזוז.'],
    tip: 'הדליקי וכבי כל שכבה ושימי לב מה היא מוסיפה. אקורדים של האוס נופלים הרבה פעמים בין מכות ה-kick, לא עליהן.',
    d: { kick: 1, clap: 1, hat: 1 }, tg: [['kick', 'Kick'], ['clap', 'Clap'], ['hat', 'Hats']] },
  { id: 'grid', st: 1, t: 'BPM, תיבות ומשפטים', s: 'איך סופרים האוס',
    p: ['<b>BPM</b> הוא מספר הרבעים בדקה. האוס נמצא בדרך כלל בין 120 ל-128.',
      'תיבה היא 4 רבעים. כמעט כל שינוי בשיר קורה אחרי <b>8 או 16 תיבות</b>. כך הרוקדים מרגישים מה מגיע.',
      'ברשת התווים כל משבצת היא <b>1/16</b>, רבע של רבע. יישור התווים לרשת נקרא quantize.'],
    tip: 'ספרי בקול 8 תיבות עם הביט. כשתסדרי את מבנה השיר, כל חלק יהיה כפולה של 8.',
    d: {}, tg: [] },
  { id: 'sound', st: 1, t: 'מפסנתר ל-stab ול-pad', s: 'אותם תווים, תפקיד אחר',
    p: ['אותם תווים בסאונד אחר מקבלים תפקיד אחר בשיר.',
      '<b>Stab</b>: מכה קצרה שנותנת קצב. <b>Pad</b>: צליל ארוך ורך שנותן אווירה. <b>Pluck</b>: קצר ועגול, מתאים למלודיה.',
      'בהאוס מנגנים פחות תווים מאשר בפסנתר. היד השמאלית עוברת לבס, והימנית נשארת עם 3 או 4 צלילים.'],
    tip: 'החליפי סאונדים בזמן שהלופ מתנגן. מה שמתאים להוק לא תמיד מתאים לפזמון.',
    d: { sound: 'stab' }, tg: [], sounds: 1 },
  { id: 'bass', st: 2, t: 'הבס', s: 'מה שהיד השמאלית עושה',
    p: ['הבס מנגן את צליל היסוד של האקורד, נמוך מאוד.',
      'הטריק של האוס: הבס מנגן <b>בין</b> מכות ה-kick. כך הם לא מתנגשים, ונוצרת הקפיצה.',
      'האפליקציה לוקחת את הצליל הנמוך ביותר שניגנת בכל חצי תיבה. יש שלושה דפוסים מוכנים, ואפשר גם לערוך את הבס תו תו.'],
    tip: 'כבי את האקורדים והקשיבי רק ל-kick ולבס, ואז החליפי דפוס. אם תו בס נשמע לא נכון, תקני אותו בעורך התווים (בוחרים "בס").',
    d: { kick: 1, bass: 1, music: 1, pat: 'off' }, tg: [['kick', 'Kick'], ['bass', 'בס'], ['music', 'אקורדים']], pats: 1 },
  { id: 'side', st: 2, t: 'Sidechain: הנשימה', s: 'למה האוס "פועם"',
    p: ['בכל מכת kick שאר הכלים נחלשים לרגע וחוזרים. זו הפעימה שמזהים מיד כהאוס.',
      'זה גם פותר בעיה: ה-kick והבס יושבים באותם צלילים נמוכים, וכך יש מקום לשניהם.',
      'הכי קל לשמוע את זה על <b>pad</b>, צליל ארוך.'],
    tip: 'הדליקי וכבי את ה-sidechain. בלי זה הצליל עומד במקום. עם זה הוא זז יחד עם ה-kick.',
    d: { side: 1 }, tg: [['side', 'Sidechain']] },
  { id: 'layers', st: 2, t: 'שכבות: לכל כלי מקום', s: 'בס למטה, אקורדים באמצע, מלודיה למעלה',
    p: ['שיר בנוי משכבות, ולכל אחת מקום משלה בגובה: <b>בס</b> למטה, <b>אקורדים</b> באמצע, <b>מלודיה</b> למעלה.',
      'כשמשהו נשמע עמוס, בדרך כלל שתי שכבות יושבות באותו גובה. הפתרון: להזיז אחת מהן אוקטבה, או לדלל תווים.',
      'מלודיה טובה משאירה רווחים. היא לא צריכה לנגן כל הזמן.'],
    tip: 'כבי שכבה אחת בכל פעם. אם לא מרגישים שהיא חסרה, אולי היא מיותרת.',
    d: { chords: 1, mel: 1, bass: 1 }, tg: [['chords', 'אקורדים'], ['mel', 'מלודיה'], ['bass', 'בס']] },
  { id: 'filter', st: 3, t: 'פילטר', s: 'לפתוח ולסגור את הסאונד',
    p: ['פילטר <b>low-pass</b> חותך את הצלילים הגבוהים. סגור: הסאונד עמום, כמו מוזיקה מחדר אחר. פתוח: בהיר ונוכח.',
      'פתיחה איטית של הפילטר לאורך 8 תיבות היא הדרך הפשוטה ביותר לבנות מתח.'],
    tip: 'הזיזי את הפילטר ביד, ואז הדליקי את הפתיחה האוטומטית. כך בנויים ה-intro וה-build במבנה השיר.',
    d: { cut: 0.35, sweep: 0 }, tg: [['sweep', 'פתיחה אוטומטית ב-4 תיבות']], cut: 1 },
  { id: 'build', st: 3, t: 'Build ו-drop', s: 'מתח ושחרור',
    p: ['שיר האוס הוא גלים של מתח ושחרור.',
      '<b>Breakdown</b>: בלי תופים. כאן המקום של הפסנתר שלך.',
      '<b>Build</b>: ה-kick עדיין בחוץ, תוף מתגלגל ומאיץ, רעש עולה והפילטר נפתח.',
      '<b>Drop</b>: הכול חוזר בבת אחת. זה הרגע שבשבילו בונים את השיר.'],
    tip: 'ההדגמה מנגנת 4 תיבות breakdown, 4 תיבות build ו-8 תיבות drop. שימי לב שה-drop חזק בעיקר בגלל השקט שלפניו.',
    d: {}, tg: [] },
  { id: 'trans', st: 3, t: 'מעברים', s: 'איך עוברים מחלק לחלק',
    p: ['מעבר מכין את האוזן לשינוי. בלי מעברים השיר נשמע כמו לופים שהודבקו זה לזה.',
      '<b>Fill</b>: תוף מתגלגל בסוף החלק. <b>תיבה בלי kick</b>: רגע של אוויר לפני שהכול חוזר. <b>Riser</b>: רעש שעולה ומושך קדימה.',
      '<b>כניסה הדרגתית</b>: במקום שהכול יתחיל יחד, השכבות נכנסות אחת אחת.'],
    tip: 'ההדגמה היא 8 תיבות שחוזרות. הדליקי מעבר אחד בכל פעם והקשיבי לתיבה השמינית.',
    d: { grad: 0, fill: 1, nokick: 0, riser: 0 }, tg: [['fill', 'Fill'], ['nokick', 'תיבה בלי kick'], ['riser', 'Riser'], ['grad', 'כניסה הדרגתית']] },
  { id: 'fx', st: 4, t: 'Reverb ו-delay', s: 'חלל והד',
    p: ['<b>Reverb</b> (הדהוד) מדמה חלל: חדר, אולם. הוא מרחיק את הצליל ומחבר בין הכלים.',
      '<b>Delay</b> (הד) חוזר על הצליל בקצב השיר. הוא ממלא רווחים בין תווים.',
      'מעט זה הרבה. על kick ועל בס כמעט לא שמים אותם, כי הם מטשטשים את הצלילים הנמוכים.'],
    tip: 'Delay נשמע הכי טוב על מלודיה עם רווחים. Reverb גדול מתאים ל-breakdown.',
    d: { rev: 0, del: 1 }, tg: [['rev', 'Reverb'], ['del', 'Delay']] },
  { id: 'mix', st: 4, t: 'מיקס', s: 'איזון, חיתוך בסים ועוצמה',
    p: ['מיקס הוא איזון: כמה חזקה כל שכבה ביחס לאחרות.',
      '<b>חיתוך בסים</b>: מסירים צלילים נמוכים מכל מה שאינו kick או בס. כך הנמוכים נשארים נקיים וחזקים.',
      '<b>Limiter</b>: מגביל את השיאים, וכך אפשר להרים את העוצמה הכללית. יותר מדי, והשיר נשמע לחוץ ושטוח.',
      'האוזן מתרגלת מהר. מאזנים בווליום נמוך, ועושים הפסקות.'],
    tip: 'כבי את חיתוך הבסים והקשיבי לנמוכים: הם נעשים עכורים. את ההבדל שומעים טוב באוזניות.',
    d: { cutlow: 1, loud: 0 }, tg: [['cutlow', 'חיתוך בסים'], ['loud', 'עוצמה גבוהה']] },
  { id: 'finish', st: 4, t: 'לסיים שיר', s: 'להקשיב, לתקן, לעצור',
    p: ['שיר גמור הוא שיר ששמעו אותו במקומות אחרים. ייצאי קובץ והקשיבי באוטו, באוזניות וברמקול של הטלפון.',
      'השמיעי שיר האוס שאת אוהבת מיד אחרי השיר שלך, באותה עוצמה. מה חסר אצלך? מה מיותר?',
      'רשמי שלושה תיקונים, תקני, וייצאי שוב. שניים או שלושה סבבים כאלה מספיקים.',
      'רוצה להמשיך הלאה? במסך "מבנה" אפשר לייצא <b>MIDI</b> ולפתוח את השיר ב-<b>DAW</b>, תוכנת הפקה כמו Ableton Live, Logic Pro או GarageBand.'],
    tip: 'לדעת לעצור זה חלק מהמלאכה. שיר גמור שווה יותר משיר מושלם שלא הסתיים.', d: {}, tg: [], nodemo: 1 },
];
const lessonById = (id) => LESSONS.find((l) => l.id === id);
/* what the demos play: her chords and her melody when she has them, examples until then */
function lessonSrc() {
  const pick = (f) => PJ.parts.find((x) => f(x) && realNotes(x)) || PJ.parts.find((x) => f(x) && hasNotes(x));
  const c = pick((x) => x.role !== 'melody'), m = pick((x) => x.role === 'melody');
  return {
    ch: c ? { id: c.id, list: c.notes.list, bars: c.notes.bars, sound: c.sound, oct: c.oct || 0, name: c.name, example: !!c.notes.example }
      : { id: 'ex', list: exampleNotes(), bars: 2, sound: 'stab', oct: 0, name: 'דוגמה', example: true },
    me: m ? { id: m.id, list: m.notes.list, bars: m.notes.bars, sound: m.sound, oct: m.oct || 0 } : { id: 'exm', list: exampleMelody(), bars: 2, sound: 'pluck', oct: 0, example: true },
  };
}
function lessonTL(id) {
  const N = lessonSrc(), d = S.ld || {}, C = N.ch, M = N.me;
  const lay = (x, o) => Object.assign({ id: x.id, notes: x.list, loopBars: x.bars, sound: x.sound, oct: x.oct, vol: 0.8, role: 'chords' }, o || {});
  const base = { type: 'drop', bars: C.bars, layers: [lay(C)], bassNotes: NT.bassLine(C.list, C.bars, 'off'), bassBars: C.bars, crash: 0, rev: 0.14, filt: 'open', kick: 1, hat: 2, clap: 1, bass: 0, side: 1 };
  const one = (o) => ({ tl: { bpm: PJ.bpm, loop: true, segs: [Object.assign({}, base, o)] }, cut: 18000 });
  switch (id) {
    case 'beat': return one({ layers: [], bars: 1, kick: d.kick, clap: d.clap, hat: d.hat ? 2 : 0, side: 0 });
    case 'grid': return one({ layers: [], bars: 8 });
    case 'sound': return one({ layers: [lay(C, { sound: d.sound || C.sound })] });
    case 'bass': return one({ kick: d.kick, hat: 0, clap: 0, bass: d.bass, layers: [lay(C, { mute: !d.music })], bassNotes: NT.bassLine(C.list, C.bars, d.pat || 'off') });
    case 'side': return one({ layers: [lay(C, { sound: 'pad' })], hat: 0, clap: 0, side: d.side });
    case 'layers': return one({ bars: Math.max(C.bars, M.bars), bass: d.bass, layers: [lay(C, { mute: !d.chords }), lay(M, { mute: !d.mel, role: 'melody' })] });
    case 'filter': { const r = one(d.sweep ? { filt: 'rise', bars: 4, bass: 1 } : { filt: 'man', bass: 1 }); r.cut = cutHz(d.cut == null ? 1 : d.cut); return r; }
    case 'build': return { cut: 18000, tl: { bpm: PJ.bpm, loop: true, segs: [
      Object.assign({}, base, { type: 'break', bars: 4, layers: [lay(C, { sound: 'pad' })], kick: 0, hat: 0, clap: 0, side: 0, rev: 0.4 }),
      Object.assign({}, base, { type: 'build', bars: 4, kick: 0, hat: 0, clap: 0, side: 0, filt: 'rise', roll: 1, riser: 1, rev: 0.26 }),
      Object.assign({}, base, { type: 'drop', bars: 8, bass: 1, crash: 1 })] } };
    case 'trans': return one({ bars: 8, bass: 1, grad: d.grad, end: { fill: d.fill, nokick: d.nokick, riser: d.riser } });
    case 'fx': return one({ layers: [lay(C, { rev: d.rev, del: d.del })], bass: 0, clap: 0 });
    case 'mix': return one({ bars: Math.max(C.bars, M.bars), bass: 1, layers: [lay(C, { nocut: !d.cutlow }), lay(M, { role: 'melody', nocut: !d.cutlow })] });
  }
  return null;
}
/* the mix lesson raises the master to let her hear the limiter work */
function lessonMix(id) { return id === 'mix' ? Object.assign({}, PJ.mix, { loud: S.ld && S.ld.loud ? 1 : 0.25 }) : PJ.mix; }

function vLearn() {
  const done = LESSONS.filter((l) => PJ.lessons[l.id]).length, st = PJ.stage || 1;
  let h = vGlossary() + '<div class="card"><div class="h2">ללמוד תוך כדי ' + hl('lessons') + '</div><p class="sub">12 שיעורים של כמה דקות, שלושה לכל שלב. כל הדגמה מתנגנת על התווים שלך.</p><div class="bar"><i style="width:' + (done / LESSONS.length) * 100 + '%"></i></div></div>';
  let last = 0;
  LESSONS.forEach((l, i) => {
    if (l.st !== last) { last = l.st; h += '<div class="row sp" style="margin-top:6px"><span class="h3">שלב ' + l.st + ': ' + STAGES[l.st - 1].t + '</span>' + (l.st > st ? '<span class="tag">' + ic('lock') + ' נפתח בשלב ' + l.st + '</span>' : '') + '</div>'; }
    const lock = l.st > st;
    h += '<button class="card lesson' + (PJ.lessons[l.id] ? ' done' : '') + (lock ? ' lock' : '') + '" data-a="openLesson" data-id="' + l.id + '" style="flex-direction:row"' + (lock ? ' disabled' : '') + '><span class="n">' + (PJ.lessons[l.id] ? ic('check') : i + 1) + '</span><span class="grow"><span class="h3" style="display:block">' + l.t + '</span><span class="sub">' + l.s + '</span></span>' + (lock ? '' : ic('fwd')) + '</button>';
  });
  return h;
}
function vLesson(id) {
  const l = lessonById(id), i = LESSONS.indexOf(l), d = S.ld || {}, N = lessonSrc().ch, pl = isPlaying('lesson', id);
  let h = '<div class="bar2"><button class="ib" data-a="closeLesson" aria-label="חזרה">' + ic('back') + '</button><span class="sub">שיעור ' + (i + 1) + ' מתוך ' + LESSONS.length + '</span></div>' +
    '<h2 class="h2" style="font-size:40px">' + l.t + '</h2><div class="prose">' + l.p.map((x) => '<p>' + x + '</p>').join('') + '</div>';
  if (!l.nodemo) {
    h += '<div class="card"><div class="row"><button class="ib pri" style="width:64px;height:64px" data-a="playLesson" data-id="' + id + '" aria-label="' + (pl ? 'עצירה' : 'ניגון ההדגמה') + '">' + fic(pl ? 'stop' : 'play') + '</button><div class="grow"><div class="h3">הדגמה</div><div class="sub">' +
      (id === 'beat' || id === 'grid' ? 'רק הביט' : N.example ? 'על תווי הדוגמה. אחרי שתהפכי טייק לתווים, ההדגמה תהיה על שלך.' : 'על "' + esc(N.name) + '" שלך') + '</div></div></div>';
    if (id === 'beat') {
      const rows = [['Kick', [0, 4, 8, 12], 'k', 'kick'], ['Clap', [4, 12], '', 'clap'], ['Hats', [2, 6, 10, 14], '', 'hat']];
      h += '<div class="gl">' + rows.map((r) => '<span>' + r[0] + '</span><div class="grid16" data-row="' + r[3] + '">' + Array.from({ length: 16 }, (_, s) => '<i class="' + (s % 4 === 0 ? 'b ' : '') + (d[r[3]] && r[1].indexOf(s) >= 0 ? 'on ' + r[2] : '') + '" data-s="' + s + '"></i>').join('') + '</div>').join('') + '</div><p class="sub">16 משבצות הן תיבה אחת. המשבצות הכהות הן הרבעים.</p>';
    }
    if (id === 'grid') {
      h += '<div class="row sp"><div><div class="big ltr" id="lsCount">1 · 1</div><div class="sub">תיבה · רבע</div></div><div><div class="stepper"><button class="ib sm" data-a="bpm" data-d="-1" aria-label="לאט יותר">' + ic('left') + '</button><b>' + PJ.bpm + ' BPM</b><button class="ib sm" data-a="bpm" data-d="1" aria-label="מהר יותר">' + ic('right') + '</button></div><div class="sub" style="text-align:center">זה ה-BPM של השיר שלך</div></div></div>';
    }
    if (id === 'trans') h += '<div><div class="big ltr" id="lsCount">1</div><div class="sub">תיבה, מתוך 8</div></div>';
    if (l.sounds) h += '<div class="chips">' + Object.keys(AE.SOUNDS).map((k) => chip((d.sound || N.sound) === k, 'data-a="ld" data-k="sound" data-v="' + k + '"', AE.SOUNDS[k].name, 'acc')).join('') + '</div><p class="sub">' + esc(AE.SOUNDS[d.sound || N.sound].he) + '</p>';
    if (l.pats) h += '<div><div class="lab">דפוס הבס</div><div class="chips">' + Object.keys(NT.BASS).map((k) => chip((d.pat || 'off') === k, 'data-a="ld" data-k="pat" data-v="' + k + '"', NT.BASS[k].name, 'acc')).join('') + '</div><p class="sub" style="margin-top:6px">' + NT.BASS[d.pat || 'off'].he + '</p></div>';
    if (l.cut) h += '<div><label class="lab" for="lcut">פילטר: מעמום לבהיר</label><input type="range" id="lcut" min="0" max="1" step="0.01" value="' + (d.cut == null ? 1 : d.cut) + '" data-i="lcut"' + (d.sweep ? ' disabled' : '') + '></div>';
    if (l.tg.length) h += '<div class="chips">' + l.tg.map((x) => chip(d[x[0]], 'data-a="ld" data-k="' + x[0] + '"', x[1])).join('') + '</div>';
    if (id === 'build') h += '<div class="strip" style="height:40px"><button class="t-break" style="flex:4" data-sec="0">Breakdown</button><button class="t-build" style="flex:4" data-sec="1">Build</button><button class="t-drop" style="flex:8" data-sec="2">Drop</button></div>';
    h += '</div>';
  }
  h += '<p class="hint"><b>לנסות:</b> ' + l.tip + '</p>' +
    '<button class="btn pri" data-a="lessonDone" data-id="' + id + '">' + (i < LESSONS.length - 1 ? 'הבנתי, הלאה' : 'סיימתי את השיעורים') + '</button>';
  return h;
}
function lessonPos(step, tl) {
  const id = S.play && S.play.id;
  if (id === 'beat') {
    const s = Math.floor(step) % 16;
    if (lessonPos.last === s) return;
    lessonPos.last = s;
    $$('.grid16 i').forEach((el) => el.classList.toggle('now', +el.dataset.s === s));
  } else if (id === 'grid') {
    const el = $('#lsCount'), st = Math.floor(step);
    if (el) el.textContent = (Math.floor(st / 16) + 1) + ' · ' + (Math.floor((st % 16) / 4) + 1);
  } else if (id === 'trans') {
    const el = $('#lsCount');
    if (el) el.textContent = Math.floor(step / 16) + 1;
  } else if (id === 'build') {
    let k = 0;
    tl.segs.forEach((s, i) => { if (step >= s.start) k = i; });
    if (lessonPos.last !== k) { lessonPos.last = k; $$('#screenIn .strip [data-sec]').forEach((el) => el.classList.toggle('cur', +el.dataset.sec === k)); }
  }
}

/* ---------- the tasks of each stage ---------- */
const lessonsOf = (st) => LESSONS.filter((l) => l.st === st).every((l) => PJ.lessons[l.id]);
const realCount = () => PJ.parts.filter(realNotes).length;
const PLAN = [
  [{ id: 's11', t: 'להקליט את ההוק בכמה גרסאות', h: 'הקליטי את ההוק בכמה גרסאות. כל גרסה נשמרת, ואפשר להשוות ביניהן.', b: 'להקליט', go: 'first', auto: () => PJ.parts.some((p) => p.takes.length >= 2) || realCount() > 0 },
    { id: 's12', t: 'לבחור גרסה ולהפוך אותה לתווים', h: 'האזיני לגרסאות, סמני את הטובה בכוכב, והפכי אותה לתווים.', b: 'לבחור ולהפוך לתווים', go: 'first', auto: () => realCount() > 0 },
    { id: 's13', t: 'לשמוע את התווים בהאוס ולתקן מה שזוהה לא נכון', h: 'נגני את התווים ב"לשמוע בהאוס". תו שנשמע לא נכון מתקנים בעורך: לוחצים עליו ומזיזים או מוחקים.', b: 'לפתוח את האלמנט', go: 'real' },
    { id: 's14', t: 'שיעורים 1 עד 3', h: 'שלושה שיעורים קצרים על הביט, על ספירת תיבות ועל סאונדים.', b: 'לשיעורים', go: 'learn', auto: () => lessonsOf(1) }],
  [{ id: 's21', t: 'לנסות דפוסי בס, או לערוך את הבס', h: 'במסך האלמנט, ב"לשמוע בהאוס", יש עכשיו דפוסי בס. נסי את שלושתם ובחרי.', b: 'לפתוח את האלמנט', go: 'real', auto: () => PJ.parts.some((p) => p.bass && p.bass.touched) },
    { id: 's22', t: 'אלמנט שני: להקליט בפסנתר או לנגן על המסך', h: 'הוסיפי אלמנט שני, למשל מלודיה או פזמון. אפשר להקליט בפסנתר, ואפשר לנגן ישר על המסך עם כפתורי אקורדים או מקלדת.', b: 'לאלמנט השני', go: 'empty', auto: () => realCount() >= 2 },
    { id: 's23', t: 'לנגן שני אלמנטים יחד', h: 'פתחי אלמנט, וב"לנגן יחד עם" הדליקי את האלמנט השני. אם משהו מתנגש, תקני תווים או הזיזי אוקטבה.', b: 'לפתוח את האלמנט', go: 'real', auto: () => PJ.parts.some((p) => p.with && p.with.length) },
    { id: 's24', t: 'לבחור סאונד ותפקיד לכל אלמנט', h: 'עברי על האלמנטים ובחרי לכל אחד סאונד ותפקיד: אקורדים או מלודיה.', b: 'לפתוח את האלמנט', go: 'real' },
    { id: 's25', t: 'שיעורים 4 עד 6', h: 'שלושה שיעורים: בס, sidechain ושכבות.', b: 'לשיעורים', go: 'learn', auto: () => lessonsOf(2) }],
  [{ id: 's31', t: 'לשבץ לפחות שני אלמנטים בחלקי השיר', h: 'במסך "מבנה" פתחי כל חלק ובחרי מה מתנגן בו. אפשר כמה אלמנטים יחד.', b: 'למבנה השיר', go: 'song', auto: () => new Set([].concat.apply([], PJ.song.map((s) => s.parts || [])).filter((id) => realNotes(partById(id)))).size >= 2 },
    { id: 's32', t: 'כניסה הדרגתית ב-intro', h: 'פתחי את ה-intro והדליקי "כניסה הדרגתית". השכבות ייכנסו אחת אחת.', b: 'למבנה השיר', go: 'song', auto: () => PJ.song.some((s) => s.grad) },
    { id: 's33', t: 'מעבר לפני ה-drop', h: 'בחלק שלפני ה-drop בחרי מעבר: fill, תיבה בלי kick או riser.', b: 'למבנה השיר', go: 'song', auto: () => PJ.song.some((s) => s.end && (s.end.fill || s.end.nokick || s.end.riser)) },
    { id: 's34', t: 'להאזין מההתחלה עד הסוף ולרשום מה חסר', h: 'נגני את השיר מההתחלה עד הסוף בלי לעצור, ורשמי מה חסר ומה מיותר.', b: 'למבנה השיר', go: 'song' },
    { id: 's35', t: 'שיעורים 7 עד 9', h: 'שלושה שיעורים: פילטר, build ו-drop, מעברים.', b: 'לשיעורים', go: 'learn', auto: () => lessonsOf(3) }],
  [{ id: 's41', t: 'Reverb או delay לאלמנט אחד', h: 'במסך האלמנט יש עכשיו אפקטים. נסי delay על המלודיה או reverb על האקורדים.', b: 'לפתוח את האלמנט', go: 'real', auto: () => PJ.parts.some((p) => p.fx && (p.fx.rev || p.fx.del)) },
    { id: 's42', t: 'לאזן ווליום בין השכבות', h: 'בתחתית "מבנה" נפתח המיקס. נגני את השיר ואזני את השכבות תוך כדי.', b: 'למיקס', go: 'song', auto: () => !!PJ.mix.touched },
    { id: 's43', t: 'לייצא ולהקשיב במקום אחר: באוטו, באוזניות', h: 'ייצאי את השיר כקובץ והקשיבי לו במקום אחר. שם שומעים מה באמת צריך תיקון.', b: 'לייצוא', go: 'song', auto: () => !!PJ.exported },
    { id: 's44', t: 'לתקן לפי מה ששמעת ולייצא גרסה סופית', h: 'תקני שלושה דברים ששמעת, וייצאי שוב. זו הגרסה הסופית.', b: 'למבנה השיר', go: 'song' },
    { id: 's45', t: 'שיעורים 10 עד 12', h: 'שלושה שיעורים: reverb ו-delay, מיקס, ואיך מסיימים שיר.', b: 'לשיעורים', go: 'learn', auto: () => lessonsOf(4) }],
];
const taskDone = (it) => !!(PJ.plan[it.id] || (it.auto && it.auto()));
function stageProgress(st) { const a = PLAN[st - 1]; return { n: a.length, d: a.filter(taskDone).length }; }
function nextTask() {
  const it = PLAN[(PJ.stage || 1) - 1].find((x) => !taskDone(x));
  return it ? { t: it.h, b: it.b, go: it.go, id: it.id, manual: !it.auto } : null;
}
/* opens the next stage when every task of this one is done */
function stageCheck() {
  const st = PJ.stage || 1;
  if (st >= 4 || !PLAN[st - 1].every(taskDone)) return false;
  PJ.stage = st + 1; S.stageUp = PJ.stage;
  toast('נפתח שלב ' + PJ.stage + ': ' + STAGES[PJ.stage - 1].t, 3600);
  return true;
}
function vPlan() {
  const dl = daysLeft(), st = PJ.stage || 1;
  let n = 0, d = 0;
  PLAN.forEach((a) => a.forEach((it) => { n++; if (taskDone(it)) d++; }));
  const t0 = PJ.started || Date.now(), end = new Date(PJ.deadline + 'T23:59:59').getTime(), due = clamp(Math.floor((4 * (Date.now() - t0)) / Math.max(1, end - t0)) + 1, 1, 4);
  let h = '<div class="card"><div class="row sp"><div><div class="big">' + Math.max(0, dl) + '</div><div class="sub">ימים עד הדדליין</div></div><div style="text-align:left"><div class="h3">' + d + ' מתוך ' + n + '</div><div class="sub">משימות</div></div></div>' +
    '<div class="bar acc"><i style="width:' + (d / n) * 100 + '%"></i></div>' +
    '<p class="sub">ארבעה שלבים, בערך שבוע לכל אחד.' + (due > st ? ' לפי התאריך כדאי להיות כבר בשלב ' + due + '.' : '') + '</p>' +
    '<div><label class="lab" for="planDl">תאריך ההגשה</label><input type="date" id="planDl" data-c="setDl" value="' + esc(PJ.deadline) + '"></div></div>';
  PLAN.forEach((a, i) => {
    const s = i + 1, lock = s > st;
    h += '<div class="card week' + (s === st ? ' now' : '') + '"><div class="row sp"><span class="h2">שלב ' + s + ': ' + STAGES[i].t + (i === 0 ? ' ' + hl('plan') : '') + '</span>' + (s === st ? '<span class="tag acc">עכשיו</span>' : s < st ? '<span class="tag mint">נפתח</span>' : '<span class="tag">' + ic('lock') + '</span>') + '</div><p class="sub">' + STAGES[i].d + '</p><div>';
    for (const it of a) {
      const on = taskDone(it), auto = !!(it.auto && it.auto());
      h += '<button class="check' + (on ? ' on' : '') + '" data-a="task" data-id="' + it.id + '" aria-pressed="' + on + '"' + (auto || lock ? ' disabled' : '') + '><span class="bx">' + ic('check') + '</span><span class="tx">' + it.t + '</span></button>';
    }
    h += '</div>' + (s === st && st < 4 ? '<button class="btn sm" data-a="stageUp" style="align-self:flex-start">לדלג ולפתוח את שלב ' + (st + 1) + '</button>' : '') + '</div>';
  });
  h += '<p class="sub">חלק מהמשימות מסתמנות לבד כשהן קורות באפליקציה.</p>';
  return h;
}
