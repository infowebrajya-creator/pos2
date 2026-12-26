#!/bin/bash
echo "Closing existing Google Chrome to enable --kiosk-printing..."
osascript -e 'quit app "Google Chrome"'
sleep 1
echo "Launching WebRajya POS in Chrome with Silent Printing (--kiosk-printing)..."
open -a "Google Chrome" --args --kiosk-printing "https://pos2-amber.vercel.app"
