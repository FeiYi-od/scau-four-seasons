// SPDX-License-Identifier: MIT
// Package a fresh campus build. Only copy explicitly distributable files.
import {execFileSync} from 'node:child_process'
import {chmod,copyFile,mkdir,readFile,writeFile,rename} from 'node:fs/promises'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'

const root=fileURLToPath(new URL('../../',import.meta.url))
const out=resolve(root,'local/playable')
await mkdir(out,{recursive:true})
const output=name=>resolve(out,name)
execFileSync(process.execPath,['scripts/rooms/bundle.mjs',output('wushan-room.mjs')],{cwd:root,stdio:'inherit'})
const mac=`#!/bin/zsh
# SPDX-License-Identifier: MIT
cd "$(dirname "$0")" || exit 1
export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null || ! node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 22 ? 0 : 1)' ; then
  echo '开房需要 Node.js 22 或 24。单机直接打开 wushan.html。'
  read -r '?按回车退出 '
  exit 1
fi
node wushan-room.mjs --menu || read -r '?按回车退出 '
`
const windows=`@echo off
rem SPDX-License-Identifier: MIT
setlocal
cd /d "%~dp0" || exit /b 1
chcp 65001 >nul
node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 22 ? 0 : 1)" >nul 2>&1
if errorlevel 1 (
  echo To host a room install Node.js 22 or 24. For solo play open wushan.html.
  pause
  exit /b 1
)
node wushan-room.mjs --menu
if errorlevel 1 pause
`
await copyFile(resolve(root,'dist/worlds/campus/五山引擎.html'),output('wushan.html.next'))
await rename(output('wushan.html.next'),output('wushan.html'))
const {artifacts}=JSON.parse(await readFile(resolve(root,'dist/worlds/campus/meta.json'),'utf8'))
await mkdir(output('apps'),{recursive:true})
for(const key of Object.keys(artifacts))if(/^apps\/[a-z0-9.-]+\.wsmod$/.test(key))
  await copyFile(resolve(root,'dist/worlds/campus',key),output(key))
await copyFile(resolve(root,'dist/worlds/campus/NOTICE.txt'),output('NOTICE.txt'))
await writeFile(output('Mac.command'),mac)
await chmod(output('Mac.command'),0o755)
await writeFile(output('Windows.cmd'),windows.replaceAll('\n','\r\n'))
await writeFile(output('游玩说明.txt'),await readFile(resolve(root,'docs/room-quickstart.md')))
console.log('五山联机包 · '+out)
