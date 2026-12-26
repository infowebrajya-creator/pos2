#!/bin/bash
cd "$(dirname "$0")/.."
echo "Starting WebRajya Local Silent Print Bridge on http://127.0.0.1:9191 ..."
echo "Keep this window open while billing in Chrome/Safari."
node scripts/print-bridge.cjs
