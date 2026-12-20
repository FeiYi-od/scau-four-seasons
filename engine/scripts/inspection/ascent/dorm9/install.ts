// SPDX-License-Identifier: MIT
import {existsSync,readFileSync,realpathSync,renameSync,unlinkSync,writeFileSync} from 'node:fs'
import {dirname,join,resolve} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {gunzipSync,gzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {SpatialPages} from '../../../../src/adapters/mapGeometryPages'
import {compileAtlas,freshRoads,readSpatialAsset} from '../../../../src/content/compileAtlas'
import {hash,inspectGLB} from '../../../../src/content/compiler'
import {ContactLayers,maxLayerBytes} from '../../../../src/content/contactLayers'
import type {SiteCut} from '../../../../src/content/siteCuts'
import {SurfaceData} from '../../../../src/content/surface'

const manifest='content/campus/atlas.json',layer='campus/dorm9.bin.gz',asset='models/dorm9.glb.gz'
const packet='2453a7fddad97d62d4b391f0840260b732b716273362ff3258749975704825bb'
const approachDigest='f3ce86777810c3d24d2054960ef5e2f844f928a7069c4f3993d4ac4086a55056'
const signatures={
  'pack.json':'3fd6a11a667ec81e419ffceb5ec7b88c90e096f7c382c9289ea1667e9483d084',
  'path.json':'ad4b952a330db98db53604347baf40b0f8c63dafc4462e8a63f178adfc421f7a',
  'cut.json':'a9a8a390dc29a4f0b50914e6c7bdff07df73881b25b444718a5ca6a707b3cb29',
  'projection.json':'d114e0a2e43cd39fef822a497f67d644a74d04d703dcdf2d3e1b182717a60dd9',
  'components.json.gz':'792a0e37c45bb955db5e341c579ba365459cfef86d13ef979c3e0ee977e62589'
}
const site='taishan-dorm-09'
export function buildDorm9(root:string,study:string){
  const load=(key:keyof typeof signatures)=>{
    const file=readFileSync(join(study,key))
    assert.equal(hash(file),signatures[key],'Different Dorm 9 study '+key)
    return file
  }
  const cut=JSON.parse(load('cut.json').toString()),projection=JSON.parse(load('projection.json').toString())
  const pack=load('pack.json'),components=load('components.json.gz'),route=load('path.json')
  const modelFile=join(study,'public',asset),model=readFileSync(modelFile)
  const sha256=hash(model)
  assert.equal(sha256,projection.sha256)
  assert.equal(projection.sources[site],packet)
  const stats=inspectGLB(modelFile).asset
  assert.ok(stats.instances===1559&&stats.triangles===projection.visible)
  const {meta,surface}=compileAtlas(manifest,root)
  const parentLayer=meta.layers?.find(a=>a.path==='campus/architecture.bin.gz')?.sha256
  if(!parentLayer||!meta.layers||meta.layers.some(a=>a.path===layer))throw Error('dorm9-missing-or-duplicate-parent')
  assert.equal(cut.packet,packet)
  assert.equal(cut.site,site)
  assert.equal(cut.source,meta.source)
  assert.equal(cut.geometry,meta.geometry.sha256)
  assert.equal(cut.contact,meta.contact.sha256)
  const extra=join(study,'approach.json')
  const approach=existsSync(extra)?readFileSync(extra):undefined
  if(approach){
    assert.equal(hash(approach),approachDigest,'Unverified Dorm 9 approach')
    const update=JSON.parse(approach.toString())
    assert.equal(update.packet,packet)
    assert.equal(update.geometry,cut.geometry)
    assert.equal(update.source,cut.source)
    assert.equal(update.matched,841)
    assert.equal(update.soil.length,29)
    cut.soil=update.soil
    cut.spans.push(...update.spans)
    cut.matched+=update.matched
  }
  const file=join(root,'content/authoring/structures/entrances.json.gz')
  const entrances=JSON.parse(gunzipSync(readFileSync(file),{maxOutputLength:16*1024*1024}).toString())
  assert.ok(!entrances.items.some((o:{key:string})=>o.key==='205502451'),'Review newly added Dorm 9 entrance contacts')
  const placement:SiteCut={site,asset:'dorm9',sha256,grid:[],physical:[],render:[],retire:['campus.plot.205502451.roof']}
  const pages=new SpatialPages(meta,root)
  for(const [page,chunk,start,count] of cut.spans){
    let r=placement.render.find(row=>row.page===page&&row.chunk===chunk)
    if(!r){
      const b=pages.blocks(pages.locate({page,chunk,sourceFace:start}))[chunk]
      placement.render.push(r={page,chunk,fragment:b.fragment,faces:b.part[0],drop:[],lower:[]})
    }
    r.drop.push([start,count])
  }
  if(approach){
    for(const r of placement.render)r.drop.sort((a,b)=>a[0]-b[0])
    for(const [page,chunk,k,old,next]of cut.soil){
      const r=placement.render.find(row=>row.page===page&&row.chunk===chunk)
      assert.ok(r)
      const b=pages.blocks(pages.locate({page,chunk,sourceFace:Math.floor(k/3)}))[chunk]
      assert.equal(b.position[k*3+1],old)
      assert.equal(b.ink[Math.floor(k/3)*12+3],4)
      assert.ok(!r.drop.some(([i,n])=>k>=3*i&&k<3*(i+n)))
      assert.ok(next<old&&old-next<=180)
      r.lower.push([k,old,next])
    }
  }
  const keys=new Map([...surface.pages.values()].flat().map(p=>[p.key,p]))
  for(const [id,start,count] of cut.physical){
    const row=keys.get(id)
    assert.ok(row&&!row.layer&&/^surface\.wall-urban(_near)?\./.test(id))
    let r=placement.physical.find(t=>t.id===id)
    if(!r)placement.physical.push(r={id,faces:row.length,drop:[]})
    r.drop.push([start,count])
  }
  const header=Buffer.from(JSON.stringify({schema:1,name:'dorm9',contact:meta.contact.sha256,geometry:meta.geometry.sha256,
    parentLayer,pages:[],placements:[placement],supports:[],models:{dorm9:sha256}}))
  const size=Buffer.alloc(4);size.writeUInt32LE(header.length)
  const bytes=gzipSync(Buffer.concat([size,header]),{level:9})
  const ref={path:layer,bytes:bytes.length,sha256:hash(bytes)}
  const atlas={...meta,layers:[...meta.layers,ref]}
  const layers=new ContactLayers(atlas,[...meta.layers.map(r=>gunzipSync(readSpatialAsset(r,root),{maxOutputLength:maxLayerBytes})),gunzipSync(bytes)])
  new SurfaceData(gunzipSync(readSpatialAsset(meta.contact,root),{maxOutputLength:96*1048576}),freshRoads(meta,root),surface.cover,surface.finishes,layers)
  const proof={schema:1,site,parentLayer,ref,sha256,source:meta.source,packet,signatures,...(approach?{approachDigest}:{}),placement,faces:cut.matched,contacts:cut.contacts,maxError:cut.maxError}
  return {bytes,model,proof,pack,route,components}
}

export function installDorm9(directory:string,study:string){
  const root=realpathSync(directory),atlas=join(root,manifest)
  if(root===realpathSync(fileURLToPath(new URL('../../../../',import.meta.url)))||realpathSync(atlas)!==atlas)
    throw Error('dorm9-staging-directory-required')
  const stage=atlas+'.dorm9.tmp'
  const paths=[join(root,'public',asset),join(root,'public',layer),join(root,'content/packs/campus.dorm9.json'),
    join(root,'content/authoring/dorm9.json.gz'),join(root,'dorm9-path.json'),join(root,'dorm9-proof.json'),stage]
  if(paths.some(f=>existsSync(f)||realpathSync(dirname(f))!==dirname(f)))throw Error('dorm9-output-conflict')
  const {model,bytes,proof,pack,route,components}=buildDorm9(root,study)
  const next=JSON.parse(readFileSync(atlas,'utf8'))
  next.layers.push(proof.ref)
  const files=[model,bytes,pack,components,route,JSON.stringify(proof,null,2)+'\n',JSON.stringify(next)+'\n']
  const created:string[]=[]
  try{
    for(const [i,file]of paths.entries()){
      writeFileSync(file,files[i],{flag:'wx'})
      created.push(file)
    }
    renameSync(stage,atlas)
  }catch(error){
    for(const file of created)unlinkSync(file)
    throw error
  }
  return proof
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const [root,study]=process.argv.slice(2)
  if(!root||!study)throw Error('install.ts STAGED_ROOT STUDY')
  const {placement,...proof}=installDorm9(root,study)
  console.log(JSON.stringify(proof))
}
