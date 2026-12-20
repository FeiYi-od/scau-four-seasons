// SPDX-License-Identifier: MIT
// Review-only client. Use the production build's self-contained data and
// substitute one view adapter at build time. No scene or asset is repacked.
import {strict as assert} from 'node:assert'
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {resolve,join} from 'node:path'
import {build} from 'esbuild'
import {subset} from './selection.mjs'

const [trace,trial,out]=process.argv.slice(2)
if(!trace||!trial||!out)throw Error('Expected audit directory, models directory and a new .html path')
const here=fileURLToPath(new URL('.',import.meta.url))
const read=name=>JSON.parse(readFileSync(name,'utf8')),hash=bytes=>createHash('sha256').update(bytes).digest('hex')
const model=read(join(trace,'addresses.json')),doc=read(join(trace,'lineage.json')),stats=read(join(trial,'metrics.json'))
const project=read('dist/meta.json')
assert.equal(project.dev,false,'Run a production build first')
assert.ok(project.manifest.maps.campus?.surface)
const src=read('content/campus/atlas.json')
for(const x of [model,doc,stats])assert.equal(x.geometry,src.geometry.sha256)
const objects=new Map(doc.objects.map(v=>[v.object,v]))
assert.equal(objects.size,model.objects.length)
model.models={}
const claims=new Map()
for(const row of model.objects){
  const source=objects.get(row.object)
  assert.equal(row.master,source.master)
  assert.deepEqual(row.transform,source.transform)
  for(const [key,n] of source.pages){
    const rec=model.fragments[key]
    ;(rec.objects??=[]).push(row.object)
    claims.set(key,(claims.get(key)??0)+n)
  }
}
let old=0,midCount=0
for(const [key,record] of Object.entries(model.fragments)){
  record.removed=record.count-subset(record.count,record.omit).length/3
  assert.equal(record.removed,claims.get(key))
  old+=record.removed
}
for(const t of stats.templates){
  const {mid,near}=read(join(trial,t.master+'.json'))
  assert.equal(t.instances,model.objects.filter(m=>m.master===t.master).length)
  assert.equal(mid.triangles,t.variants.mid.triangles)
  assert.equal(near.triangles,t.variants.near.triangles)
  midCount+=mid.triangles*t.instances
  model.models[t.master]={mid,near}
}
assert.equal(old,doc.objects.reduce((s,o)=>s+o.wsp,0))
assert.ok(midCount<=old)
const options={inject:['src/adapters/campusView.ts'],entryPoints:['src/app/index.ts'],bundle:true,format:'iife',
  outdir:'dist',platform:'browser',target:['es2022','safari17','chrome118'],legalComments:'external',
  define:{__VEHICLE_RIG__:String(Object.keys(project.manifest.files).some(k=>k.startsWith('models/ws_'))),
    __SPATIAL__:'true',__GLB__:'true'},loader:{'.woff2':'dataurl'},minify:true,charset:'utf8',write:false}
const program=async plugins=>(await build({...options,plugins})).outputFiles.find(f=>f.path.endsWith('.js')).text
const original=await program([])
assert.equal(hash(original),project.artifacts[project.script].sha256,'Rebuild with npm run build after changing the client')
let redirects=0
const client=await program([{name:'inspect-furniture',setup(b){
  b.onResolve({filter:/^\.\.\/view\/campus$/},args=>{
    if(args.importer!==resolve('src/adapters/campusView.ts'))return
    redirects++
    return {path:join(here,'exhibit.mjs')}
  })
}}])
assert.equal(redirects,1)
const app=readFileSync('dist/五山引擎.html')
assert.equal(hash(app),project.artifacts['五山引擎.html'].sha256)
const embedded=s=>s.replace(/<\/script/ig,'<\\/script')
const tag=Buffer.from('<script>'+embedded(original)+'</script>')
const start=app.lastIndexOf(tag)
assert.ok(start>0&&app.indexOf(tag)===start)
const ui=readFileSync(join(here,'field.html'),'utf8')
const next=Buffer.from(ui+'<script type="application/json" id="review-data">'+
  JSON.stringify(model).replaceAll('<','\\u003c')+'</script><script>'+embedded(client)+'</script>')
const bytes=Buffer.concat([app.subarray(0,start),next,app.subarray(start+tag.length)])
writeFileSync(out,bytes,{flag:'wx'})
console.log(JSON.stringify({path:out,hash:hash(bytes),input:project.script,objects:objects.size,
  chunks:Object.keys(model.fragments).length,old,midCount,addBytes:next.length-tag.length}))
