// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {resolve} from 'node:path'
import {inventory} from '../scripts/art/inventory.mjs'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {artDirectory,mapArtRequest,searchArt} from '../src/adapters/mapArt'
import {covers,family,paving} from '../src/content/landscape'
import kit from '../src/content/landscape-kit.json'
import {ApronStream} from '../src/view/aprons'
import {groundcover} from '../src/view/botany/understory'
import {finishStone} from '../src/view/sitePaint'
import {fragment} from '../src/view/campusMaterials'
const def=compile(loadSources('campus'),'campus')
const s=surfaceFor(def)!,index=artDirectory(def,'.',true)
const get=(args:object)=>searchArt(index,def,mapArtRequest.parse({schema:1,audit:true,...args}))

test('art / background finish exposes its source without claiming surveyed buildings',()=>{
  const row=get({id:'facade.context'}).items[0]
  const d=row.detail as {geometry:string;surveyed:boolean;collisions:boolean;loops:number}
  assert.equal(d.geometry,def.atlas!.geometry.sha256)
  assert.equal(d.surveyed,false)
  assert.equal(d.collisions,false)
  assert.ok(d.loops>300)
})

test('art / find the district generator and exported mesh in the actual consuming model',()=>{
  const models=(query:string)=>get({query,kind:'model'}).items.map(r=>r.id).sort()
  assert.deepEqual(models('stone_bridge.py'),['model.hsarch','model.hslinks'])
  assert.deepEqual(models('/square.ply.gz'),['model.hsactivity'])
  assert.deepEqual(models('/stands.ply.gz'),['model.hstrack'])
  assert.deepEqual(models('/export_huashan.py'),['model.hsactivity','model.hsarch','model.hslinks','model.hstrack'])
})

test('art / common surfaces expose the production masks and authoring recipe per model',()=>{
  const usage=get({id:'floor.authored'}).items[0].uses
  for(const [asset,style] of [['hsarch','矿物铺装'],['hsyard','沥青路面'],['hslane','植被边坡'],['hstrack','场地草皮']]){
    const row=get({id:'model.'+asset}).items[0]
    const profile=row.detail as {surfaceFaces:Record<string,number>;definition:string;recipe:string}
    assert.equal(profile.definition,'src/adapters/commonsDecks.json')
    assert.equal(profile.recipe,'scripts/inspection/sitefit/commons.py')
    assert.ok(profile.surfaceFaces[style]>0)
    assert.equal(usage.find(u=>u.id===asset)?.count,Object.values(profile.surfaceFaces).reduce((a,b)=>a+b,0))
  }
})

test('art / the foyer exhibition exposes editable plates and real desk and pot addresses',()=>{
  const row=get({id:'exhibit.prints'}).items[0]
  assert.deepEqual(row.assets,['maker18'])
  const m=get({id:'model.maker18'}).items[0]
  const {exhibition:p}=m.detail as {exhibition:typeof import('../src/adapters/exhibits.json').maker18&{definition:string}}
  assert.equal(p.definition,'src/adapters/exhibits.json')
  assert.equal(p.prints.panels.length,row.uses[0].count)
  assert.ok([p.vessels,p.pots,p.sign,p.desk,p.prints,p.seats].every(r=>r.source.startsWith('taishan-maker18.')))
})

test('art / portable lighting has a signed model, independently editable circuits and real node addresses',()=>{
  const row=get({id:'lighting.practical'}).items[0]
  assert.equal(row.uses.length,10)
  for(const {id,count} of row.uses){
    const m=get({id:'model.'+id}).items[0]
    const {illumination:p}=m.detail as {illumination:{definition:string;groups:{node:string;copies:number}[]}}
    assert.equal(p.definition,'content/lighting/'+id+'.json')
    assert.equal(p.groups.length,count)
    assert.ok(p.groups.every(g=>g.node&&g.copies>=1))
  }
})

test('art / shared facade finish links back to exact model runs and the generator',()=>{
  const row=get({id:'facade.authored'}).items[0]
  assert.equal(row.uses.length,19)
  assert.equal(row.uses.reduce((sum,r)=>sum+r.count,0),90720)
  for(const r of row.uses){
    const model=get({id:'model.'+r.id}).items[0]
    const {facade}=model.detail as {facade:{recipe:string;faces:Record<string,number>}}
    assert.equal(facade.recipe,'scripts/inspection/sitefit/apertures.py')
    assert.equal(Object.values(facade.faces).reduce((a,b)=>a+b,0),r.count)
  }
})

test('art / query joins the actual model, deck, apron and original site without parsing each mesh',()=>{
  const hall=get({asset:'qilin37'})
  for(const id of ['model.qilin37','apron.q37','path.stone','cover.ribbon'])
    assert(hall.items.some(r=>r.id===id),id)
  const model=get({id:'model.qilin37'}).items[0]
  assert(model.files.some(f=>f.path.endsWith('/qilin37.json.gz')))
  assert(model.files.some(f=>f.path.includes('content/authoring/districts/')))
  assert(get({host:model.hosts[0]}).items.some(r=>r.id===model.id))
  assert(get({kind:'finish',query:'西园'}).total>=3)
  const huize=get({id:'model.huize'}).items[0]
  assert(huize.files.some(f=>f.sha256===def.models.huizeDetail.sha256))
  assert(!index.rows.some(r=>r.kind==='model'&&r.assets.includes('blue')))
  assert.equal(index.rows.filter(r=>r.kind==='tree').flatMap(r=>r.uses)
    .filter(u=>u.id==='surface.trunk').reduce((n,u)=>n+u.count,0),[...s.forest.values()].reduce((n,v)=>n+v.length,0))
  const first=get({kind:'model',limit:1})
  assert(first.next)
  assert.notEqual(get({kind:'model',limit:1,cursor:first.next}).items[0].id,first.items[0].id)
  assert.throws(()=>get({kind:'flight',cursor:first.next}),/stale-cursor/)
  assert.throws(()=>get({file:'any'}))
})

test('art / the Liuyi sector keeps the original anchor and the three new destinations',()=>{
  const places=['campus.liuyi','district.liuyi.arrival','district.liuyistore.arrival','liuyi.kickoff']
  const flight=get({kind:'flight',host:places[0]})
  assert.equal(flight.total,1)
  for(const place of places)assert(flight.items[0].hosts.includes(place),place)
  for(const [asset,site] of [['liuyi','yanshan-liuyi'],['liuyistore','yanshan-store']]){
    const row=get({id:'model.'+asset}).items[0]
    assert(row.files.some(f=>f.path.endsWith('/'+site+'.json.gz')),site)
    assert(row.files.some(f=>f.sha256===def.models[asset].sha256),asset)
  }
})

test('art / metre pitch, tree codes and signed cover slots agree with generated geometry and shaders',()=>{
  const entries=[...kit.trees,...covers,...kit.finishes]
  assert.equal(new Set(entries.map(r=>r.id)).size,entries.length)
  assert.deepEqual(kit.trees.flatMap(t=>t.codes).sort(),[0,1,2,3,4,5,6,7,8])
  for(const [i,t]of kit.trees.entries())for(const code of t.codes)assert.equal(family(code),i)
  for(const f of kit.finishes){
    if(f.channel){
      assert(f.repeat&&f.pitch[0]===f.pitch[1]&&f.repeat[0]===f.repeat[1])
      assert.match(f.sha256!,/^[a-f0-9]{64}$/)
    }
  }
  for(const m of [paving.plaza,paving.tile,paving.stone]){
    assert(finishStone.includes(m.span!));assert(finishStone.includes(m.pitch))
  }
  for(const m of [paving.clay,paving.slab,paving.edge])assert(fragment.includes(m.vec))
  for(const [i,c] of covers.entries()){
    assert.equal(c.slot,i)
    for(const tone of c.palette)assert.match(tone,/^[a-f0-9]{6}$/)
    const near=groundcover(i),far=groundcover(i,true)
    assert.equal(near.name,c.id+'.near')
    for(const g of [near,far]){
      const p=g.getAttribute('position')
      assert.equal(p.count%3,0)
      assert.equal(p.count,g.getAttribute('ink').count)
      assert(g.boundingSphere!.radius>0&&g.boundingSphere!.radius<1.5)
      const a=new T.Vector3(),b=a.clone(),v=a.clone()
      for(let j=0;j<p.count;j+=3){
        a.fromBufferAttribute(p,j);b.fromBufferAttribute(p,j+1);v.fromBufferAttribute(p,j+2)
        assert(b.sub(a).cross(v.sub(a)).lengthSq()>1e-14,c.id+' degenerate '+j)
      }
    }
    assert(far.getAttribute('position').count<near.getAttribute('position').count)
    assert.deepEqual(near.getAttribute('position').array,groundcover(i).getAttribute('position').array)
  }
  assert.throws(()=>groundcover(covers.length))
})

test('art / adjacent beds share a prototype and release it only when its last cell unloads',()=>{
  const fronts=s.layers!.fit!.frontages
  const cells=['q36','q37'].map(id=>fronts.find(r=>r.spec.id===id)!)
  const material=new T.ShaderMaterial()
  for(const compact of [false,true]){
    const group=new T.Group(),stream=new ApronStream(cells,group,material,compact)
    const path=(x:number)=>stream.update(new T.Vector3(x,-8,-241))
    const plants=()=>group.children.flatMap(g=>g.children.filter(m=>m instanceof T.InstancedMesh&&
      m.userData.prototype==='cover.ribbon') as T.InstancedMesh[])
    path(1000)
    assert.equal(plants().length,0)
    path(872)
    const [east,west]=plants()
    assert.notEqual(east,west)
    assert.equal(east.geometry,west.geometry)
    let disposed=0
    west.geometry.addEventListener('dispose',()=>disposed++)
    path(compact?826:798)
    assert.deepEqual(plants(),[west])
    assert.equal(disposed,0)
    path(600)
    assert.equal(group.children.length,0)
    assert.equal(disposed,1)
    path(871)
    assert.notEqual(plants()[0].geometry,west.geometry)
    path(500)
  }
  material.dispose()
})

test('art / authoring pages, public map references, shards and agent IDs join the project file inventory without stale images',async()=>{
  assert.deepEqual(index.issues,[])
  const all=await inventory(resolve('.'),{withSources:true})
  const lookup=new Map(all.assets.map(row=>[row.file,row]))
  const linked=new Set<string>()
  for(const row of index.rows)for(const file of row.files){
    const r=lookup.get(file.path)
    assert.ok(r,file.path)
    assert.equal(file.id,r.id)
    assert.equal(file.sha256,r.sha256)
    assert.equal(file.bytes,r.bytes)
    linked.add(file.path)
  }
  type Part={path:string;bytes:number;id:string}
  const {volumes}=get({id:'atlas.geometry'}).items[0].detail as {volumes:{files:Part[]}[]}
  for(const volume of volumes)for(const part of volume.files){
    const ref=lookup.get(part.path)
    assert.equal(ref?.id,part.id)
    assert.equal(ref?.bytes,part.bytes)
    linked.add(part.path)
  }
  for(const file of lookup.keys())if(file.startsWith('public/campus/')||file.startsWith('content/authoring/'))
    assert.ok(linked.has(file),file)
  assert.equal(linked.size,index.files)
  const source='content/authoring/blender/south-linfeng.json.gz'
  const forest=lookup.get(source)!
  assert.equal(forest.kind,'source')
  const original=get({query:forest.id}).items
  assert.deepEqual(original.map(r=>r.id),['model.linfeng'])
  assert.ok(original[0].files.some(f=>f.path.endsWith('districts/south-linfeng.json.gz')))
  assert.ok(get({id:'model.eastlab'}).items[0].files.some(f=>f.path.endsWith('roof/taishan-eastlab-roof.json.gz')))
  assert.equal(get({query:lookup.get('public/models/qilin37.glb.gz')!.id}).items[0].id,'model.qilin37')
  for(const id of ['road.qnsouth','apron.qnsouth','path.edge','tree.flower'])
    assert.ok(get({host:'campus.plot.957193796'}).items.some(r=>r.id===id),id)
  const support=s.levels(758,-468).find(r=>r.id.startsWith('surface.sitefit-qnsouth-floor.'))!
  assert.equal(get({query:support.id}).items[0].id,'apron.qnsouth')
  const landing=get({asset:'hsyard'})
  for(const id of ['road.lake','apron.hscross','path.stone'])assert.ok(landing.items.some(r=>r.id===id),id)
})

test('art / a long mobile planting bed loads at its edges and reuses buffers across the visibility margin',()=>{
  const entry=s.layers!.fit!.frontages.find(r=>r.spec.id==='qnsouth')!
  const base=new T.ShaderMaterial(),root=new T.Group(),stream=new ApronStream([entry],root,base,true)
  const move=(x:number)=>stream.update(new T.Vector3(x,-7.96,-469))
  const plants=()=>root.children.flatMap(g=>g.children.filter(m=>m instanceof T.InstancedMesh))
  move(688)
  const west=plants()
  assert.ok(west.length>0)
  assert.equal(west.reduce((n,m)=>n+m.count,0),entry.spec.clumps)
  let disposed=0
  west[0].geometry.addEventListener('dispose',()=>disposed++)
  move(781)
  assert.equal(plants()[0],west[0])
  move(832)
  assert.equal(plants().length,0)
  assert.equal(disposed,0)
  move(780)
  assert.equal(plants()[0],west[0])
  move(851)
  assert.equal(disposed,1)
  assert.equal(root.children.length,1)
  move(901)
  assert.equal(root.children.length,0)
  base.dispose()
})

test('flight / reject old terrain, mixed captures and wrongly assigned endpoints even with matching WSP',async()=>{
  const {readFileSync}=await import('node:fs')
  const {staleFlight}=await import('../scripts/inspection/sitefit/flightSource')
  const load=(key:string)=>JSON.parse(readFileSync('content/authoring/'+key+'.json','utf8'))
  const base=load('overflight'),near=load('flight-regions')
  assert.equal(staleFlight(def,base,near),undefined)
  assert.equal(staleFlight(def,base),undefined) // An overview can be installed on its own.
  const last=def.atlas!.layers!.at(-1)!.path
  const changed={...base,layers:{...base.layers,[last]:'a'.repeat(64)}}
  assert.equal(staleFlight(def,changed,near),'layers')
  if(s.layers?.relief?.entries){
    const changed=structuredClone(near)
    const oldCode={...base.code,'huijing_pits.py':'a'.repeat(64)}
    assert.equal(staleFlight(def,{...base,code:oldCode},near),'huijing_pits.py')
    const [one,other]=changed.tiles
    one.sha256=other.sha256;one.bytes=other.bytes
    assert.equal(staleFlight(def,base,changed),'sector pair')
    assert.equal(staleFlight(def,{...base,sha256:'a'.repeat(64)},near),'sector pair')
    assert.equal(staleFlight(def,base,{...near,pair:undefined}),'sector pair')
    const fields=['historyHall','inlays','channel','tributary','poyangTrim','zhuming','huijingPits','gradeJoins','roadWelds']
    if(s.layers.relief.entries.sites.has('relief-steps-205495144'))fields.push('yuquanTrim')
    const annex=s.layers.cuts?.sites.find(c=>c.site==='center-info-building'&&c.asset==='infobldg')
    if(annex&&def.models.infobldg?.sha256===annex.sha256){
      const {digest}=await import('../src/authoring/storage')
      assert.equal(base.projection.infoLouvers,digest(annex.render))
      fields.push('infoLouvers')
    }
    const dingying=s.layers.cuts?.sites.find(c=>c.site==='center-dingying'&&c.asset==='dingying')
    if(dingying&&def.models.dingying?.sha256===dingying.sha256){
      const {digest}=await import('../src/authoring/storage')
      assert.equal(base.projection.dingyingRoof,digest(dingying.render))
      fields.push('dingyingRoof')
    }
    for(const field of fields){
      assert.match(base.projection[field],/^[a-f0-9]{64}$/)
      const stale={...base,projection:{...base.projection,[field]:'a'.repeat(64)}}
      assert.equal(staleFlight(def,stale,near),'projection')
    }
    assert.match(base.projection.adminHall,/^[a-f0-9]{64}$/)
    const stale={...base,projection:{...base.projection,adminHall:'a'.repeat(64)}}
    assert.equal(staleFlight(def,stale,near),'projection')
  }
  const altered=(file:string)=>({...base,inputs:{...base.inputs,[file]:'0'.repeat(64)}})
  assert.equal(staleFlight(def,altered('scene/capture.json'),near),'ordered capture')
  assert.equal(staleFlight(def,altered('scene/forest.f32'),near),'scene/forest.f32')
  assert.equal(staleFlight(def,base,{...near,source:changed}),'sectors.layers')
  assert.equal(staleFlight(def,base,{...near,source:altered('scene/visible.bin')}),'sectors.inputs')
  const tiles=structuredClone(near.tiles)
  tiles[0].places.push(tiles[1].places[0])
  assert.match(staleFlight(def,base,{...near,tiles})!,/^sector destination /)
  assert.match(staleFlight(def,base,{...near,tiles:near.tiles.slice(1)})!,/^missing destination /)
})

test('flight / both generated Qilin spans use the exact indexed roadway, rails and stripe pigments',async()=>{
  if(!s.layers?.relief?.entries)return
  const {flightInputs}=await import('../src/adapters/artSources')
  const {addCrossings}=await import('../src/view/crossings')
  const scene=new T.Scene(),paint=new T.ShaderMaterial()
  addCrossings(s.roads!,scene,def.atlas,paint)
  const {cells}=flightInputs(def)
  assert.equal(scene.children.length,2)
  const parts=scene.children.map(obj=>(obj as T.Mesh).geometry)
  let at=cells.length-parts.reduce((n,g)=>n+g.index!.count/3*40,0)
  assert.ok(at>0)
  for(const g of parts){
    const pos=g.getAttribute('position'),ink=g.getAttribute('ink')
    let roads=0,edges=0
    for(let i=0;i<g.index!.count;i++){
      const k=g.index!.getX(i)
      for(let j=0;j<3;j++,at+=4)assert.equal(cells.readFloatLE(at),pos.getComponent(k,j))
      if(i%3!==2)continue
      if(ink.array[4*k+3]===5)roads++
      else edges++
      for(let j=0;j<4;j++)assert.equal(cells[at++],ink.array[4*k+j])
    }
    assert.ok(roads>0&&edges>0)
    g.dispose()
  }
  paint.dispose()
  assert.equal(at,cells.length)
})

test('art / a dry asphalt reference resolves to the signed GLB nodes and shared road recipe',()=>{
  const row=get({id:'path.asphalt'}).items[0]
  assert(row&&row.assets.includes('zijingspan')&&row.assets.includes('hslane'))
  assert.equal(row.uses.find(u=>u.id==='zijingspan')?.count,11436)
  const bridge=get({id:'model.zijingspan'}).items[0]
  const {street}=bridge.detail as {street:{sha256:string;sourceParts:{recipe:string;definition:string;sourceFaces:number}[]}}
  assert.equal(street.sha256,def.models.zijingspan.sha256)
  assert.equal(street.sourceParts.length,4)
  assert(street.sourceParts.every(n=>n.recipe.endsWith('street_decks.py')&&n.definition.endsWith('streetDecks.json')))
  assert.equal(street.sourceParts.reduce((n,p)=>n+p.sourceFaces,0),11436)
})
