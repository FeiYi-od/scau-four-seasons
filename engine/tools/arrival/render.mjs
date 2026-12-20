// SPDX-License-Identifier: MIT
import {bundle} from '@remotion/bundler'
import {renderMedia,selectComposition} from '@remotion/renderer'
import {writeFileSync,existsSync,copyFileSync,mkdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'
import {createRequire} from 'node:module'
import {arrival} from '../../scripts/arrival.mjs'
const root=fileURLToPath(new URL('.',import.meta.url)),work=resolve(root,'build')
const id=process.argv[2]||'Wushan'
const outputLocation=resolve(process.argv[3]||(id+'.mp4'))
if(existsSync(outputLocation))throw Error('Output already exists')
mkdirSync(work,{recursive:true})
const {page,css}=arrival()
const html=page(true).replaceAll('data-plate=','src=').replace('id="boot"','id="boot" class="pair"').replaceAll('class="ws-shot ','class="ws-shot ws-shown ')
writeFileSync(work+'/scene.js','export const html='+JSON.stringify(html)+',css='+JSON.stringify(css))
copyFileSync(root+'/frame.jsx',work+'/frame.jsx')
const serveUrl=await bundle({entryPoint:work+'/frame.jsx',publicDir:null})
// Full Chrome with accelerated desktop compositing can return incomplete
// layers during parallel frame seeking. Prefer Playwright's headless shell.
const chromium=createRequire(import.meta.url)('playwright-core').chromium
const full=chromium.executablePath()
const shell=full.replace(/([/\\])chromium-(\d+)([/\\]).*$/,(_,sep,version)=>{
  const os=process.platform==='darwin'?'mac-'+process.arch:process.platform==='win32'?'win64':'linux64'
  return sep+'chromium_headless_shell-'+version+sep+'chrome-headless-shell-'+os+sep+'chrome-headless-shell'+(os==='win64'?'.exe':'')
})
const browserExecutable=process.env.CHROME_PATH||(shell!==full&&existsSync(shell)?shell:undefined)
const opts={serveUrl,browserExecutable,chromiumOptions:{gl:'angle'}}
const composition=await selectComposition({...opts,id})
let step=0
await renderMedia({...opts,composition,outputLocation,codec:'h264',imageFormat:'jpeg',jpegQuality:97,crf:16,scale:id==='WushanPocket'?2:1,concurrency:2,muted:true,
  onProgress:({progress})=>{if(progress>=step){console.log(Math.floor(100*progress)+'%');step+=.1}}})
console.log(outputLocation)
