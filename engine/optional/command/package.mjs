// SPDX-License-Identifier: MIT
import {build} from 'esbuild'
import {buildTerrain,terrainDefine} from './tools/terrain.mjs'
import fs from 'node:fs'
import path from 'node:path'
import {gzipSync} from 'node:zlib'
import {fileURLToPath} from 'node:url'
const here=path.dirname(fileURLToPath(import.meta.url))
const src=path.join(here,'src')
const read=file=>fs.readFileSync(file,'utf8')
export function commandPlugin(skyline,def,aerial){
 return {name:'command',setup(ctx){
  ctx.onResolve({filter:/^\.\/runtime$/},args=>args.resolveDir===here?{path:'command',namespace:'command'}:undefined)
  ctx.onLoad({filter:/.*/,namespace:'command'},async()=>{
   const files={}
   // The outing compiler already gzip-compressed the exterior. Reuse its bytes.
   if(skyline)files['skyline.bin']=[1,JSON.parse(skyline),'application/octet-stream']
   function add(name,raw,type){
    const compress=!/\.(webp|ogg)$/.test(name)
    files[name]=[+compress,(compress?gzipSync(raw,{level:9}):raw).toString('base64'),type]
   }
   const terrain=await buildTerrain(def,aerial)
   const {tables,report}=terrain
   console.log('Command terrain',JSON.stringify(report))
   add('campus.dat',terrain.data,'application/octet-stream')
   add('path.bin',terrain.paths,'application/octet-stream')
   add('foot-campus.bin',terrain.nav,'application/octet-stream')
   add('radar.webp',terrain.image,terrain.mime)
   const assets=path.join(here,'assets')
   for(const item of fs.readdirSync(assets,{recursive:true})){
    const file=path.join(assets,item)
    if(!fs.statSync(file).isFile()||item.endsWith('.wfb')||Object.hasOwn(files,item))continue
    add(item.replaceAll('\\','/'),fs.readFileSync(file),item.endsWith('.webp')?'image/webp':item.endsWith('.ogg')?'audio/ogg':'application/octet-stream')
   }
   const worker=await build({define:terrainDefine(tables),entryPoints:[path.join(src,'engine13.worker.js')],bundle:true,minify:true,write:false,target:'es2022'})
   add('engine13.worker.js',Buffer.from(worker.outputFiles[0].contents),'text/javascript')
   const names=new Set(['HDRLoader','Int8BufferAttribute','BufferAttribute','BufferGeometry'])
   for(const file of fs.readdirSync(src))if(file.endsWith('.js')){
    for(const [,name] of read(path.join(src,file)).matchAll(/\bT\.(\w+)/g))names.add(name)
   }
   const all=[...names].sort().join(',')
   const out=await build({define:terrainDefine(tables,true),entryPoints:[path.join(here,'entry.js')],bundle:true,minify:true,write:false,charset:'utf8',format:'iife',globalName:'__Command',outfile:'command.js',target:'es2022',legalComments:'eof',plugins:[{
    name:'command-host',setup(b){
     b.onResolve({filter:/^three($|\/addons\/loaders\/HDRLoader\.js$)/},()=>({path:'graphics',namespace:'host'}))
     b.onLoad({filter:/.*/,namespace:'host'},()=>({contents:'const {'+all+'}=__hostGfx;export {'+all+'}'}))
    }
   }]})
   const js=out.outputFiles.find(f=>f.path.endsWith('.js')).text
   const sheet=out.outputFiles.find(f=>f.path.endsWith('.css')).text.replace(/\bbody(?=[\s.{:])/g,'.wsc-surface')+read(path.join(here,'embedded.css'))
   return {loader:'js',contents:'export function session(host){const __hostGfx=host.gfx;\n'+js+'\nreturn __Command.launch(host,'+JSON.stringify(files)+','+JSON.stringify(sheet)+')}'}
  })
 }}
}
