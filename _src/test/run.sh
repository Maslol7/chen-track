#!/bin/sh
# Builds, then runs the logic test and the browser flows (Chrome + global playwright): main flow, preview, cloud.
set -e
cd "$(dirname "$0")/.."
node build.mjs "${1:-dev}"
node test/gen.js test/piano.wav 100 0.7
node test/notes-test.js
node test/serve.js & SRV=$!
node test/rtdb-mock.js 8767 & MOCK=$!
sleep 1
NODE_PATH=$(npm root -g) node test/app-test.js
NODE_PATH=$(npm root -g) node test/preview-test.js
NODE_PATH=$(npm root -g) node test/cloud-test.js
# WebKit (Safari's engine), when it is installed: npx playwright install webkit
NODE_PATH=$(npm root -g) node test/webkit-test.js || echo 'webkit test skipped or failed'
NODE_PATH=$(npm root -g) node test/monkey-test.js 200 7 chromium
kill $SRV $MOCK
