// SPDX-License-Identifier: MIT
import {build} from 'esbuild'
import {readFileSync,writeFileSync,existsSync,mkdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {resolve,join,dirname} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {compileCast,modelPath} from '../../art/cast.mjs'
const here=dirname(fileURLToPath(import.meta.url))
const [input,photos,dest,customCatalog]=process.argv.slice(2)
if(!input||!photos||!dest)throw Error('Provide GLB directory, portrait stills directory, output HTML')
if(existsSync(dest))throw Error('Keep previous exports. Choose another output name.')
const compiled=await build({entryPoints:[join(here,'room.ts')],bundle:true,format:'iife',target:'es2022',
  write:false,minify:true,legalComments:'external',outfile:'room.js'})
const load=file=>readFileSync(join(here,file),'utf8')
const legal=['art/NOTICE.md','node_modules/three/LICENSE','node_modules/lucide/LICENSE','docs/clip-import.md'].map(f=>{
  const text=readFileSync(f,'utf8')
  return f==='docs/clip-import.md'?text.slice(text.indexOf('## 来源与许可')):text
}).reverse().join('\n\n')
const payload=[]
function store(name,b){
  payload.push('<script type="application/octet-stream" id="data-'+name+'">'+b.toString('base64')+'</script>')
}
store('player',gunzipSync(readFileSync('public/models/player.bin.gz')))
const catalog=JSON.parse(readFileSync(customCatalog||'art/catalog.json','utf8'))
const actors=compileCast(catalog,key=>{
  const bytes=input==='--shipped'?gunzipSync(readFileSync(resolve('public',modelPath(key))),
    {maxOutputLength:64*1024**2}):readFileSync(resolve(input,key+'.glb'))
  store(key,bytes)
  return {path:key,bytes}
})
// A draft is used only for the headless pass that photographs each piece.
// Final review builds require a real render for every icon.
const photo=id=>photos==='--draft'?Buffer.alloc(0):readFileSync(resolve(photos,id+'.jpg'))
for(const {id,clothes} of actors){
  store(id+'-portrait',photo(id))
  for(const outfit of clothes)store(outfit.id+'-close',photo(outfit.id))
}
store('catalog',Buffer.from(JSON.stringify(actors)))
store('legal',Buffer.from(legal+'\n'+compiled.outputFiles.filter(f=>f.path.endsWith('.txt')).map(f=>f.text).join('\n')))
const script=compiled.outputFiles.find(f=>f.path.endsWith('.js')).text
const css=compiled.outputFiles.find(f=>f.path.endsWith('.css')).text
const html=load('page.html').replace('/*CSS*/',()=>css).replace('<!--boot-->',()=>payload.join('\n')+'<script>'+script.replaceAll('</script','<\\/script')+'</script>')
mkdirSync(dirname(dest),{recursive:true});writeFileSync(dest,html,{flag:'wx'})
console.log(dest,Buffer.byteLength(html),createHash('sha256').update(html).digest('hex'))
