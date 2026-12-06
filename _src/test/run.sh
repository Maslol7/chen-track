#!/bin/sh
# Builds, then runs the logic test and the two browser flows (Chrome + global playwright).
set -e
cd "$(dirname "$0")/.."
node build.mjs "${1:-dev}"
node test/gen.js test/piano.wav 100 0.7
node test/notes-test.js
node test/serve.js & SRV=$!
sleep 1
NODE_PATH=$(npm root -g) node test/app-test.js
NODE_PATH=$(npm root -g) node test/preview-test.js
kill $SRV
