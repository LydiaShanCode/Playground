#!/bin/bash
# Double-click on a Mac to start Tinsel and open it in your browser.
cd "$(dirname "$0")/.." || exit 1
command -v node >/dev/null || { echo "Tinsel needs Node.js. Install it from https://nodejs.org, then try again."; read -r; exit 1; }
(sleep 1; open "http://localhost:5178") &
node christmas-tree/server.mjs
