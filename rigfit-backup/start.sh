#!/bin/sh
cd "$(dirname "$0")" || exit 1
command -v node >/dev/null || { echo "Install Node.js from https://nodejs.org first."; exit 1; }
[ -f node_modules/.package-lock.json ] || npm ci --omit=dev --no-audit --no-fund || exit 1
RIGFIT_OPEN=1 exec node server.js
