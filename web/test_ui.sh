#!/usr/bin/env bash
set -eu
local_chrome="$HOME/Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"
if [ -x "$local_chrome" ]; then export TEST_BROWSER="${TEST_BROWSER:-$local_chrome}"; fi
status=0
for arg in "$@"; do
    read -r -a args <<< "$arg"
    if ! python3 -u ui_qa.py "${args[@]}" >"finish-$arg.log" 2>&1; then status=1; fi
    tail -3 "finish-$arg.log" | cut -c1-150
done
exit "$status"
