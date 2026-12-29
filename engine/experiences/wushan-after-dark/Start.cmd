@echo off
setlocal
cd /d "%~dp0"
set "WUSHAN_SITE="
echo WUSHAN AFTER DARK - THE COMPLETE NIGHTS
echo In-game phone: http://127.0.0.1:19174/play.html#apps/wushan.night
echo Direct play: http://127.0.0.1:19174/
echo Keep this window open while you play. Use Ctrl+C to stop.
node.exe server.cjs
if errorlevel 1 pause
endlocal
