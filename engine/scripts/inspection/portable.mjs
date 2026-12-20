// SPDX-License-Identifier: MIT
// node scripts/inspection/portable.mjs --out local/studio --items toy,wave,sun --views side,front,rear
// --views side,front,rear,turntable adds a five-second loop (local ffmpeg with libx264).
import {build} from 'esbuild'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {existsSync} from 'node:fs'
import {mkdir,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {pipeline} from 'node:stream/promises'
import {fileURLToPath} from 'node:url'
import {parseArgs} from 'node:util'
import {launch} from '../chrome.mjs'

const {values:{out,views,items}}=parseArgs({options:{
  out:{type:'string',default:'local/portable'},
  views:{type:'string',default:'side,front,rear'},
  items:{type:'string',default:'toy,wave,sun'}
}})
const list=items.split(','),angles=views.split(',')
if(list.some(id=>!/^[-a-z0-9]+$/.test(id)))throw Error('Invalid kit item')
if(angles.some(a=>!['side','front','rear','turntable'].includes(a)))throw Error('Use side, front, rear or turntable')

async function movie(path,frame){
  const fps=24,count=5*fps
  async function* frames(){
    for(let i=0;i<count;i++)yield await frame(i/count)
  }
  const proc=spawn('ffmpeg',['-hide_banner','-loglevel','error','-n','-framerate',String(fps),
    '-f','image2pipe','-c:v','mjpeg','-i','pipe:0','-an','-c:v','libx264','-pix_fmt','yuv420p',
    '-crf','15','-movflags','+faststart',path],{stdio:['pipe','ignore','inherit']})
  try{
    const [[code]]=await Promise.all([once(proc,'close'),pipeline(frames(),proc.stdin)])
    if(code!==0)throw Error('ffmpeg failed: '+code)
  }finally{if(proc.exitCode===null)proc.kill()}
}

// Bundle in memory, with no development server or external fetches.
const entry=fileURLToPath(new URL('./portable/studio.js',import.meta.url))
const bundle=await build({entryPoints:[entry],bundle:true,write:false,platform:'browser'})
await mkdir(out,{recursive:true})
const browser=await launch()
try{
  const page=await browser.newPage({offline:true})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.addScriptTag({content:bundle.outputFiles[0].text})
  for(const item of list)for(const view of angles){
    const frame=async (phase=0)=>{
      if(errors.length)throw Error(errors.join('\n'))
      const uri=await page.evaluate(args=>window.portable(...args),[item,view,phase])
      if(errors.length)throw Error(errors.join('\n'))
      return Buffer.from(uri.split(',')[1],'base64')
    }
    const video=view==='turntable',stem=join(out,item+'-'+view),ext=video?'.mp4':'.png'
    let path=stem+ext
    for(let n=2;existsSync(path);n++)path=stem+'-'+n+ext
    if(video)await movie(path,frame)
    else await writeFile(path,await frame(),{flag:'wx'})
    console.log(path)
  }
}finally{await browser.close()}
