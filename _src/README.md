# The house track app for Chen (source)

A phone web app. Chen records piano takes, selects one, changes it to notes, hears the notes as house, and arranges the track.

## Build
1. `npm i` (one time).
2. `node build.mjs <version>`.
3. `dist/site/` is the website. `dist/preview/` is the Claude artifact (no microphone, no file export).

## Test
`sh test/run.sh` (needs Chrome and a global `playwright`).

## Files
- `src/js/10-notes.js`: note logic (clean-up, tempo fit, grid, timeline events, MIDI). No DOM. It runs in node.
- `src/js/20-audio.js`: sound engine (drums, bass, synth sounds, sidechain, filter, WAV render).
- `src/js/30-rec.js`: microphone recording and audio helpers.
- `src/js/40-store.js`: storage (IndexedDB), project model, timelines, note detection loader.
- `src/js/50-ui.js` to `99-main.js`: screens and actions. `80-learn.js` holds the four stages, the 12 lessons and the tasks of each stage.
- `test/level-test.js`: renders a short song with several mix settings and prints the loudness of each section.
- `src/drums/`: the sampled drum kit (CC0, source and changes in its README). The build writes it to `drums.js`.
- `src/bp/`: wrapper for the Spotify basic-pitch model. TensorFlow.js stays a separate script.

## Cloud backup and record of use (from version 5)
- `src/cloud.json` holds the Firebase Realtime Database URL. Empty: no cloud. The preview never uses it.
- `src/js/45-cloud.js`: on by default (from version 6). Each phone makes its own code at the first open and backs up to `chen-house/<code>`. The code is in settings, and in the Firebase console each folder's `info` shows the phone, the song name, the stage and the number of takes. Settings can turn it off; a phone that was turned off stays off. On localhost the cloud is off unless `localStorage['cloud-test-url']` is set (the stand-in URL, or `real`).
- `firebase-rules.json`: the database rules (read and write only under a code of 20 characters or more).
- `node tools/cloud.mjs pull <database URL> <code> <folder>`, then `node tools/cloud.mjs report <folder>`: her recordings as WAV files, the song, and a report of use and of her edits against the note detection.
- `test/rtdb-mock.js` is a local stand-in for the database; `test/cloud-test.js` uses it.

## Version 7 (11 Dec 2026), after the first real use
- iPhone audio: a recording has its own audio context; the playback context is closed after recording and after the app comes back from the background (it stayed silent or on the earpiece until the app was restarted). A second tap on a take that is still loading does not stop it.
- Note detection starts by itself after a take is saved or gets the star (unless she edited the notes), and runs in the background (`DET` queue in `99-main.js`).
- Grid: `NT.follow` tracks small tempo changes in a take; `NT.grid` uses it. `NT.loopBars` cuts a last note on the first beat after the phrase. `NT.key` penalizes notes outside the key.
- Tempo card (her tempo against the song tempo, with a choice), clearer "תיקון הזיהוי", transposition with "match the key of another element" (`NT.keyShift`, `notes.tr`), loop doubling, notes without the beat, volume of the notes and of the beat.
- Levels: every sound sits about the same distance under the drums (`AE.LV`, each sound's `lvl`); `AE.render(tl, onProg, true)` gives raw levels for measuring. The WAV render has a soft knee for the overlap of its parts.
- The month starts at the first take (`PJ.started`, `autoDeadline`), unless she set the date herself (`PJ.dlSet`).
- Version label (home and settings) and a notice after an update. A message box ("בקשה, שאלה או משהו שלא עבד") at the bottom of every screen.
- Cloud: a new phone starts to back up at its first tap; events already sent are not sent again (`st.sentTo`); the report tool drops duplicates.
- `test/real-take-test.js` runs on her real project when `CHEN_FIXTURE` points to a pulled `project.json` (her data is not in the repo).

## Version 8 (11 Dec 2026)
- Explanations: a "?" next to each part of the app (`hl(key)` in `85-help.js`, texts in `HELP`); "כל ההסברים במקום אחד" opens all of them in a window, and the Learn tab has the same list.
- Fixes from a careful check: a message is not reported as sent when the cloud backup is off; the tempo card handles a tempo outside 80 to 140 (it points to ×2 or ÷2); "notes from the starred take" asks before it replaces notes she edited; undo steps of old notes are dropped after new notes; a detection that did not finish (the app was closed) starts again at the next open.
- Tests: `test/monkey-test.js [steps] [seed] [chromium|webkit]` (random use with checks of the project after every step), `test/webkit-test.js` (the main things in WebKit, Safari's engine; `npx playwright install webkit` first).
