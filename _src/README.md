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
