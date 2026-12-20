// SPDX-License-Identifier: MIT
// Assemble source-derived interiors and exterior approaches in a fresh copy.
// The live atlas and WSP files are read-only. All proofs address the same volume.
import {existsSync,copyFileSync,cpSync,readFileSync,mkdirSync,symlinkSync,writeFileSync} from 'node:fs'
import {parseArgs} from 'node:util'
import {resolve,join} from 'node:path'
import {gzipSync,gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {compile,hash} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import {surfaceFor} from '../../../src/content/surface'
import type {Entity} from '../../../src/content/schema'
import type {SiteCut} from '../../../src/content/siteCuts'
import {SpatialPages} from '../../../src/adapters/mapGeometryPages'

const {positionals,values}=parseArgs({allowPositionals:true,options:{banner:{type:'string'},terraces:{type:'string'},ascent:{type:'boolean'},jiaosan:{type:'boolean'},dorm9:{type:'string'},roadbed:{type:'string'}}})
assert.ok(positionals.length===4||positionals.length===5,'stage.ts study proof shop new-directory [architecture] [--banner dir] [--terraces dir] [--ascent] [--roadbed dir] [--jiaosan] [--dorm9 study]')
const [study,proof,shop,out,architecture]=positionals.map(v=>resolve(v))
const banner=values.banner&&resolve(values.banner)
const terraces=values.terraces&&resolve(values.terraces)
const read=(path:string)=>JSON.parse(readFileSync(path,'utf8'))
const save=(path:string,o:unknown)=>writeFileSync(join(out,path),JSON.stringify(o)+'\n')
const base=compile(loadSources('campus'),'campus')
const atlas=base.atlas!,land=surfaceFor(base)!,editor=read('content/campus/atlas.json')
const reader=new SpatialPages(atlas,'.')
const blocks=(page:string,chunk:number)=>reader.blocks(reader.locate({page,chunk,sourceFace:0}))[chunk]
const mesh=read(join(proof,'lab-signed.json')),collision=read(join(proof,'lab-contact.json'))
const projection=read(join(study,'projection.json'))
const store=JSON.parse(gunzipSync(readFileSync('content/authoring/shop/cut.json.gz')).toString())
const {digest,...cut}=store
assert.equal(hash(JSON.stringify(cut)),digest)
for(const file of [mesh,collision,cut]){
  assert.equal(file.schema,1)
  assert.equal(file.source,atlas.source)
  assert.equal(file.geometry,atlas.geometry.sha256)
}
for(const layer of [collision,cut])assert.equal(layer.contact,atlas.contact.sha256)
assert.ok(mesh.maxError<=.005&&mesh.matched===119876&&collision.matched===4795)
for(const [id,sha] of Object.entries(mesh.targets))assert.equal(projection.sources[id],sha)
const east:SiteCut={site:'taishan-eastlab',asset:'eastlab',sha256:projection.sha256,retire:['campus.plot.205381523.roof'],grid:[],physical:[],render:[]}
const basePages=new Map([...land.pages.values()].flat().map(p=>[p.key,p]))
for(const [id,first,count] of collision.spans){
  const source=basePages.get(id)
  assert.ok(source&&!source.layer&&/^surface\.wall-urban(_near)?\./.test(id))
  let row=east.physical.find(r=>r.id===id)
  if(!row)east.physical.push(row={id,faces:source.length,drop:[]})
  row.drop.push([first,count])
}
function renderSpans(site:SiteCut,spans:[string,number,number,number][]){
  for(const [page,chunk,first,count] of spans){
    let row=site.render.find(r=>r.page===page&&r.chunk===chunk)
    if(!row){
      const b=blocks(page,chunk)
      site.render.push(row={page,chunk,fragment:b.fragment,faces:b.part[0],drop:[],lower:[]})
    }
    row.drop.push([first,count])
  }
}
renderSpans(east,mesh.spans)
function verify(r:{drop:[number,number][]}[],total:number){
  assert.equal(r.flatMap(o=>o.drop).reduce((n,[,c])=>n+c,0),total)
}
verify(east.render,mesh.matched);verify(east.physical,collision.matched)
verify(cut.render,cut.stats.faces);verify(cut.physical,cut.stats.contacts)
const shopIndex=read('content/authoring/shop/index.json').sites[0]
assert.equal(shopIndex.sha256,hash(readFileSync(join(shop,'source.json'))))
const ts:SiteCut={site:cut.site,asset:'ts13',sha256:shopIndex.glbSHA256,grid:cut.grid,render:cut.render,physical:cut.physical}
const placements=[east,ts]
if(banner){
  const sign=read(join(banner,'cut.json'))
  assert.equal(sign.schema,1);assert.equal(sign.source,atlas.source)
  assert.equal(sign.contact,atlas.contact.sha256);assert.equal(sign.geometry,atlas.geometry.sha256)
  assert.equal(sign.matched,34)
  const plate:SiteCut={site:sign.site,asset:'ts13sign',sha256:sign.sha256,grid:[],physical:[],render:[]}
  renderSpans(plate,sign.spans)
  verify(plate.render,sign.matched);placements.push(plate)
}
const header=Buffer.from(JSON.stringify({schema:1,name:'interiors',geometry:mesh.geometry,contact:collision.contact,
  models:Object.fromEntries(placements.map(o=>[o.asset,o.sha256])),supports:[],pages:[],placements}))
const len=Buffer.alloc(4);len.writeUInt32LE(header.byteLength)
const packet=gzipSync(Buffer.concat([len,header]),{level:9})
const path='campus/interiors.bin.gz'
mkdirSync(out)
for(const dir of ['content','public'])cpSync(dir,join(out,dir),{recursive:true})
for(const dir of ['src','node_modules','scripts'])symlinkSync(resolve(dir),join(out,dir))
editor.layers??=[]
if(architecture){
  const next=read(join(architecture,'atlas.json'))
  assert.equal(next.geometry.sha256,atlas.geometry.sha256)
  assert.equal(next.contact.sha256,atlas.contact.sha256)
  const ref=next.layers.find((r:{path:string})=>r.path==='campus/architecture.bin.gz')
  assert.ok(ref)
  const i=editor.layers.findIndex((r:{path:string})=>r.path===ref.path)
  const data=readFileSync(join(architecture,'architecture.bin.gz'))
  assert.equal(hash(data),ref.sha256)
  assert.equal(data.length,ref.bytes)
  writeFileSync(join(out,'public',ref.path),data)
  if(i<0)editor.layers.push(ref)
  else editor.layers[i]=ref
}
if(terraces){
  const meta=read(join(terraces,'terraces-proof.json'))
  assert.equal(meta.source,editor.source);assert.equal(meta.geometry,editor.geometry.sha256)
  assert.equal(meta.contact,editor.contact.sha256);assert.equal(meta.ref.path,'campus/terraces.bin.gz')
  assert.ok(!editor.layers.some((r:{path:string})=>r.path===meta.ref.path))
  // Recheck all local triangles against the exact elevations and existing
  // supports to reject a stale patch once the base buildings absorb it.
  save('content/campus/atlas.json',editor)
  const {buildTerraces}=await import('../terraces/build')
  const current=buildTerraces(out,!meta.groups.some((group:{site:string})=>group.site==='ring'))
  assert.deepEqual(current.proof.ref,meta.ref,'Rebuild terraces against this architecture')
  assert.equal(current.proof.added,meta.added)
  assert.ok(meta.added>0,'Remove the unnecessary terraces patch')
  assert.ok(current.bytes.equals(readFileSync(join(terraces,'terraces.bin.gz'))))
  copyFileSync(join(terraces,'terraces.bin.gz'),join(out,'public',meta.ref.path))
  editor.layers.push(meta.ref)
}
if(values.roadbed){
  const dir=resolve(values.roadbed)
  const meta=read(join(dir,'proof.json'))
  assert.equal(meta.source,editor.source);assert.equal(meta.geometry,editor.geometry.sha256)
  assert.equal(meta.contact,editor.contact.sha256)
  const ref=read(join(dir,'ref.json'))
  assert.equal(ref.path,'campus/roadbed.bin.gz')
  const bytes=readFileSync(join(dir,'roadbed.bin.gz'))
  assert.equal(hash(bytes),ref.sha256);assert.equal(bytes.byteLength,ref.bytes)
  assert.ok(!editor.layers.some((r:{path:string})=>r.path===ref.path))
  writeFileSync(join(out,'public',ref.path),bytes)
  editor.layers.push(ref)
}
if(values.ascent){
  save('content/campus/atlas.json',editor)
  const {buildAscent,authorPack}=await import('../ascent/build')
  // Reproject the ascent against this build's windows, not the initial WSP heights.
  const {proof,bytes,pack}=buildAscent(out)
  const ref=proof.ref
  assert.ok(!editor.layers.some((r:{path:string})=>r.path===ref.path))
  writeFileSync(join(out,'public',ref.path),bytes)
  save(authorPack.file,pack)
  save('ascent-proof.json',proof)
  editor.layers.push(ref)
}
editor.layers.push({path,sha256:hash(packet),bytes:packet.length})
writeFileSync(join(out,'public',path),packet)
save('content/campus/atlas.json',editor)
for(const {asset} of placements){
  const home=asset==='eastlab'?study:asset==='ts13sign'?banner!:shop
  const file='content/packs/'+asset+'.json',model='public/models/'+asset+'.glb.gz'
  const pack=read(join(home,file))
  pack.map='campus';pack.requires=asset==='ts13sign'?['ts13']:['campus.world'];delete pack.spawn
  pack.entities=pack.entities.filter((e:Entity)=>e.id!=='east.plaza')
  copyFileSync(join(home,model),join(out,model))
  save(file,pack)
}
const roof='content/authoring/roof'
if(existsSync(join(study,roof))){
  const index=read(join(study,roof,'index.json'))
  assert.equal(index.sites.length,1)
  const site=index.sites[0]
  assert.equal(site.id,'taishan-eastlab-roof')
  assert.equal(site.glbSHA256,east.sha256)
  const payload=readFileSync(join(study,roof,site.id+'.json.gz'))
  assert.equal(hash(payload),site.digest);assert.equal(payload.length,site.bytes)
  cpSync(join(study,roof),join(out,roof),{recursive:true})
}
copyFileSync(join(study,'source.json'),join(out,'source.json'))
if(values.jiaosan){
  const {installJiaosan}=await import('../ascent/jiaosan/install')
  const result=installJiaosan(out)
  placements.push(result.placement)
  editor.layers.push(result.ref)
}
if(values.dorm9){
  const {installDorm9}=await import('../ascent/dorm9/install')
  const result=installDorm9(out,resolve(values.dorm9))
  placements.push(result.placement)
  editor.layers.push(result.ref)
}
process.chdir(out)
const def=compile(loadSources('campus'),'campus')
assert.deepEqual(def.atlas!.layers,editor.layers)
const surf=surfaceFor(def)!,cuts=surf.layers!.cuts!
assert.ok(!surf.layers!.components('campus.plot.205381523').some(c=>c.role==='roof'))
for(const page of new Set([...surf.pages.values()].flat())){
  if(page.layer)assert.notEqual(surf.layers!.source(page.key)?.component?.id,'campus.plot.205381523.roof')
}
for(const site of placements){
  assert.equal(def.models[site.asset].sha256,site.sha256)
  for(const row of site.render){
    const b=blocks(row.page,row.chunk),p=b.position.slice()
    surf.layers?.elevation?.adjust(row.page,b.fragment,p)
    assert.ok(cuts.render(row.page,row.chunk,b.fragment,p))
    for(const [start,count] of row.drop)for(let i=start;i<start+count;i++){
      const n=i*9
      assert.ok(p.subarray(n,n+6).every((v,j)=>v===p[n+3+j]))
    }
  }
}
const expected=land.grid.slice()
for(const [i,before,after] of [...placements.flatMap(p=>p.grid),...surf.layers?.roadbed?.spec.grid??[]]){
  assert.equal(expected[i],before,'Conflicting elevation at '+i)
  expected[i]=after
}
const report={version:def.version,base:base.version,layers:editor.layers,atlas:mesh.geometry,contact:collision.contact,
  placements:placements.map(p=>({asset:p.asset,sha256:p.sha256,model:def.models[p.asset],physical:p.physical.length,
    fragments:p.render.length,grid:p.grid.length})),outsideCutUnchanged:surf.grid.every((v,i)=>v===expected[i])}
assert.ok(report.outsideCutUnchanged)
console.log(JSON.stringify(report,null,2))
save('evidence.json',report)
