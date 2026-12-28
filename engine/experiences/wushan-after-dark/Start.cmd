@echo off
setlocal
cd /d "%~dp0"
set "WUSHAN_SITE="
echo WUSHAN AFTER DARK - THE COMPLETE NIGHTS
echo Open http://127.0.0.1:19171/
echo Keep this window open while you play. Use Ctrl+C to stop.
node.exe server.cjs
if errorlevel 1 pause
endlocal
