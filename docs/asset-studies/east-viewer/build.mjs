/* SPDX-License-Identifier: GPL-3.0-only */
import {createRequire} from 'node:module'
import {resolve,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {readFileSync as read,writeFileSync as write} from 'node:fs'
import {gzipSync} from 'node:zlib'
const here=dirname(fileURLToPath(import.meta.url)), stage=resolve(here,'..')
if(!process.argv[2])throw Error('node build.mjs /path/to/East-Gate.glb [output.html]')
const packages=resolve(process.env.WUSHAN_DEPS || resolve(stage,'test-track'))
const deps=resolve(packages,'node_modules')
const require=createRequire(resolve(packages,'package.json'))
const esbuild=require('esbuild')
const out=await esbuild.build({absWorkingDir:here,entryPoints:['view.js'],minify:true,legalComments:'inline',bundle:true,format:'iife',write:false,nodePaths:[deps]})
const code=out.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')
const license=read(resolve(deps,'three/LICENSE'),'utf8')
const views=['校外全景','校内出口','弧窗近景','广场俯瞰','傍晚灯光','砖面特写']
const jpg=(dir,n)=>read(resolve(dir,'East-Gate-0'+n+'.jpg')).toString('base64')
const doc=read(resolve(here,'template.html'),'utf8').replace(/^\uFEFF/,'').replace('<!--STRIP-->',()=>views.map((a,i)=>
 '<button data-index="'+i+'" class="thumb" title="'+a+' · '+(i+1)+'" aria-label="'+a+'"><img alt="" src="data:image/jpeg;base64,'+jpg(resolve(here,'thumbs'),i+1)+'"><span><small>0'+(i+1)+'</small>'+a+'</span></button>').join(''))
 .replace('/*GATES_CSS*/',()=>read(resolve(here,'gates.css'),'utf8'))
 .replace('/*CODE*/',()=> '/* '+license+' */\n'+code)
const target=resolve(process.argv[3]||'East-Gate.html')
const blob=gzipSync(read(resolve(process.argv[2])),{level:6}).toString('base64')
let media='<script id="glb" type="application/octet-stream">'+blob+'</script>'
for(let n=1;n<=views.length;n++)media+='<script id="photo'+n+'" type="application/octet-stream">'+jpg(resolve(stage,'views'),n)+'</script>'
write(target,doc.replace('<!--MEDIA-->',()=>media),{flag:'wx'})
console.log(target,Math.round(read(target).length/1e5)/10+' MB')
