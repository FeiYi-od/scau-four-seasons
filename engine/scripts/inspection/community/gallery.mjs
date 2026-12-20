// SPDX-License-Identifier: MIT
// Local file, no server. Full model bytes stay compressed until an edition is opened.
import {build} from 'esbuild'
import {readFileSync as read, writeFileSync,existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {join,resolve} from 'node:path'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
const root=resolve(process.argv[2]),here=fileURLToPath(new URL('.',import.meta.url))
const doc=JSON.parse(read(join(root,'index.json')))
if(doc.space!=='local'||!doc.models?.length)throw Error('Expected a local model collection.')
const bodies=[],objects=[]
for(const m of doc.models){
  const bytes=read(join(root,'public','models',m.id+'.glb.gz'))
  const data=JSON.parse(read(join(root,'models',m.id+'.json')))
  if(data.placement!==null||data.model.sha256!==m.sha256||createHash('sha256').update(bytes).digest('hex')!==m.sha256||
    !read(join(root,'models',m.id+'.glb')).equals(gunzipSync(bytes)))throw Error(m.id)
  bodies.push('<script type="application/octet-stream" id="packed-'+m.id+'">'+bytes.toString('base64')+'</script>')
  objects.push(data.parts.map(p=>[p.id,p.name,p.room,p.role,p.node,p.firstFace??null,p.instance??null,p.faces,p.min,p.max]))
}
const code=await build({entryPoints:[join(here,'gallery-app.mjs')],minify:true,target:'es2022',platform:'browser',
                         write:false,bundle:true,format:'iife',legalComments:'inline'})
const license=read(resolve('node_modules/three/LICENSE'),'utf8')
const html=read(join(here,'gallery.html'),'utf8')
 .replace('/* SHEET */',()=>read(join(here,'gallery.css'),'utf8'))
 .replace('<!-- BYTES -->',()=>bodies.join('\n'))
 .replace('<!-- CATALOG -->',()=>JSON.stringify({...doc,objects}).replaceAll('<','\\u003c'))
 .replace('/* APP */',()=>code.outputFiles[0].text.replace(/<\/script/ig,'<\\/script'))
 .replace('<!-- THREE -->',()=>license)
const file=join(root,'审阅.html')
if(existsSync(file)&&!process.argv.includes('--replace-preview'))throw Error('Choose a fresh preview path.')
writeFileSync(file,html)
console.log(doc.entries.length+' places',doc.models.length+' exhibits',Buffer.byteLength(html)+' bytes')
