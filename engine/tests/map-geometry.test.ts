// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor,registerSurface} from '../src/content/surface'
import {compileAtlas} from '../src/content/compileAtlas'
import {geometryReader,geometryAt,mapGeometry,mapGeometryRequest} from '../src/adapters/mapGeometry'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {pick} from '../src/view/pick'
import type {View} from '../src/view/scene'
import {beforeWings} from './fixtures/portrait'

const base=compile(loadSources('campus'),'campus')
const root=process.env.WUSHAN_GEOMETRY_TEST_ROOT
const def=root?{...base}:base
if(root){
  const {meta,surface}=compileAtlas('content/campus/atlas.json',root)
  assert.equal(meta.geometry.sha256,def.atlas?.geometry.sha256)
  assert.equal(meta.contact.sha256,def.atlas?.contact.sha256)
  assert.equal(meta.source,base.atlas?.source)
  def.atlas={...meta,fragments:base.atlas?.fragments,stock:base.atlas?.stock}
  registerSurface(def,surface)
}
const atlas=def.atlas!,pages=new SpatialPages(atlas,root??'.')
const read=geometryReader(def,root)
function query(input:object){
  const result=read({schema:1,...input})
  assert(result.available)
  return result
}
const archives:[number,number]=[-464.735,-95.577]
const research:[number,number]=[-476.253,-160.665]

test('the source, candidate roof, and contact levels remain separate at one building',()=>{
  const r=geometryAt(def,research,root)
  assert(r.available)
  const top=r.layers[0]
  assert.equal(r.atlas.source,atlas.source)
  assert.equal(r.plots[0].id,'campus.plot.205503562')
  assert.equal(top.roofCandidate,true)
  assert.deepEqual(top.reach,Array(8).fill(1.2))
  // WSP retained the original 2 mm grid. The structural layer follows
  // the reconstructed datum shared with the centimetre contact archive.
  assert(Math.abs((top.rawY??top.y)-24.05)<.001)
  assert(r.selected!.triangle.every(p=>Math.abs(p[1]-24.05)<.001))
  assert.deepEqual(r.levels.map(({id,y})=>({id,y})),surfaceFor(def)!.levels(...research))
  if(atlas.layers?.some(l=>l.path==='campus/architecture.bin.gz')){
    assert.equal(top.component?.id,'campus.plot.205503562.roof')
    assert(Math.abs(top.y-24.051)<1e-6)
    assert(r.selected!.structural!.triangle.every(p=>Math.abs(p[1]-24.051)<1e-6))
    assert.equal(top.nearestLevel?.delta,.001)
    assert.equal(top.nearestLevel?.source?.component?.id,top.component.id)
  }else{
    assert(Math.abs(top.y-24.05)<.001)
    assert.equal(top.nearestLevel?.delta,21.73)
  }
  assert.equal(r.selected?.tile.page,'50be594b8b6b083f')
  assert.deepEqual(r.selected?.material.rgb,[216,206,186])
  assert.deepEqual(query({face:r.selected!.tile}).selected,r.selected)
  assert(r.stats.pages>0&&r.stats.pages<atlas.pages.length/100)
  assert(r.stats.compressedBytes<atlas.geometry.bytes/100)
})

test('archives / the old roof is addressable but its replacement alone supports the new roof',()=>{
  const r=query({xz:archives}),host='campus.plot.614119183'
  assert.equal(r.plots[0].id,host)
  assert.deepEqual(r.levels.map(({id,y})=>({id,y})),surfaceFor(def)!.levels(...archives))
  const face={page:'6b6637b1fcaed0d9',chunk:9,sourceFace:294}
  const former=query({face}).selected!
  assert(former.triangle.every(p=>Math.abs(p[1]-30.572)<.001))
  assert.deepEqual(former.material.rgb,[209,204,191])
  if(!atlas.layers?.some(l=>l.path==='campus/central.bin.gz')){
    assert.deepEqual(former,r.selected)
    assert.equal(r.layers[0].roofCandidate,true)
    assert.deepEqual(r.layers[0].reach,Array(8).fill(1.2))
    if(former.structural){
      assert(former.structural.triangle.every(p=>p[1]===30.57))
      assert.equal(r.layers[0].nearestLevel?.delta,0)
    }else assert.equal(r.layers[0].nearestLevel?.delta,25.512)
    return
  }
  assert.deepEqual(former.placement,{site:'center-archives',asset:'archives',status:'retired',sha256:def.models.archives.sha256})
  assert(r.placements.some(p=>p.asset==='archives'&&p.retired>0))
  assert(!r.layers.some(l=>l.roofCandidate||l.component?.host===host))
  assert(!r.levels.some(l=>l.source?.component?.host===host))
  const roof=r.levels.at(-1)!
  assert.equal(roof.id,'surface.central-archives-roof.-15.-4')
  assert(Math.abs(roof.y-16.73)<.001)
})

test('Y disambiguates six levels while the rain cover above has a distinct source',()=>{
  const point=def.entities.find(e=>e.id==='campus.js.sixth')!.p
  const r=query({point,limit:1})
  assert.equal(r.levels.filter(l=>l.id.startsWith('surface.floor.')).length,6)
  assert.equal(r.layers.length,1)
  assert(r.stats.layers>r.layers.length)
  assert.equal(r.layers[0].nearestLevel?.delta,.002)
  assert.equal(r.layers[0].roofCandidate,false)
  const roof=query({xz:[point[0],point[2]],limit:1}).layers[0]
  assert(roof.roofCandidate)
  assert(roof.cover&&surfaceFor(def)!.cover!.inspect(roof.cover))
  if(roof.component?.id==='campus.plot.205503549.roof'){
    assert.equal(r.levels.length,7)
    assert.equal(roof.nearestLevel?.source?.component?.id,roof.component.id)
    assert.equal(roof.nearestLevel?.delta,.002)
  }else{
    assert.equal(r.levels.length,6)
    assert.equal(roof.nearestLevel?.delta,3.932)
  }
})

test('a measured stair run separates short risers, sloping support and treads',()=>{
  const at={point:[-1036.4,8.14,-373.2],limit:3}
  // Keep the measured WSP case intact. The replacement has different
  // riser positions and must not return a ghost wall in the same place.
  const historical=geometryReader(beforeWings())
  const r=historical({schema:1,...at})
  assert(r.available)
  assert.equal(r.walls[0].shape,'riser-size')
  assert(r.walls[0].distance<.04&&r.walls[0].inclination>89)
  assert(r.layers[0].inclination>35&&r.layers[0].inclination<40)
  assert(Math.abs(r.layers[0].nearestLevel!.delta)<.01)
  assert(r.layers[1].inclination<1&&Math.min(...r.layers[1].reach)<.3)
  assert(!r.layers.some(l=>l.roofCandidate))
  const wall=historical({schema:1,face:r.walls[0].tile})
  assert(wall.available)
  assert.equal(wall.selected?.inclination,r.walls[0].inclination)
  assert.equal(wall.walls[0].distance,0)
  const live=query(at)
  assert.equal(live.walls.length,0)
  assert(live.placements.some(p=>p.asset==='hs17'&&p.retired>0))
  assert(live.levels.some(l=>l.id.startsWith('surface.hs17-floor.')&&Math.abs(l.y-7.944)<.005))
  const retired=query({face:r.walls[0].tile})
  assert.equal(retired.selected?.placement?.status,'retired')
  assert.equal(retired.selected?.placement?.asset,'hs17')
})

test('the actual game pick resolves a translated triangle back to its unmodified WSP corners',()=>{
  const original=query({xz:research}).selected!
  const {tile}=original,ref=pages.locate(tile),block=pages.blocks(ref)[tile.chunk]
  const [,x,y,z,step]=block.part
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.BufferAttribute(block.position.slice(),3))
  const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({side:T.DoubleSide}))
  mesh.position.set(x,y+.125,z);mesh.scale.setScalar(step)
  mesh.name=['campus',tile.level,tile.x,tile.z,tile.fragment].join('.')
  mesh.userData.chunk=tile.chunk
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,1,.01,1)
  scene.add(mesh);scene.updateMatrixWorld(true)
  camera.position.set(research[0],24.3,research[1]);camera.up.set(0,0,-1)
  camera.lookAt(research[0],24,research[1]);camera.updateMatrixWorld()
  const w={def,state:{tick:4},defs:new Map(def.entities.map(e=>[e.id,e]))}
  const view={scene,camera,bindings:new Map(),w,player:{root:new T.Group()}} as unknown as View
  const hit=pick(view,.5,.5).hits[0]
  assert(hit,'the translated research roof must be visible')
  assert.equal(hit.tile?.sourceFace,tile.sourceFace)
  const r=query({hit:{...hit,entity:'claimed.owner'}})
  assert.deepEqual(r.selected!.triangle,original.triangle)
  assert.deepEqual(r.selected!.hosts,original.hosts)
  assert(!r.selected!.hosts.includes('claimed.owner'))
  assert.deepEqual(r.selected!.rendered?.distanceToSource,[.125,.125,.125])
  mesh.material.dispose();geometry.dispose()
})

test('coarse triangles preserve mixed source faces and invalid addresses are rejected',()=>{
  const face=query({xz:research}).selected!.tile
  const i=face.sourceFace*3
  const m=query({face:{...face,sourceCorners:[i,i+1,i+5]}}).selected!
  assert.deepEqual(m.sourceFaces,[face.sourceFace,face.sourceFace+1])
  assert.deepEqual(m.sourceCorners![2],query({face:{...face,sourceFace:face.sourceFace+1}}).selected!.triangle[2])
  for(const [bad,error] of [
    [{sourceCorners:[0,1,2]},/corner-mismatch/],[{chunk:99999},/chunk-out/],[{sourceFace:99999},/face-out/],
    [{revision:'wrong'},/revision-mismatch/],[{fragment:1},/fragment-mismatch/],[{x:2},/page-unknown/]
  ] as const)assert.throws(()=>query({face:{...face,...bad}}),error)
})

test('both halves of a split page, revised packets, explicit hosts and UV material survive lookup',()=>{
  const tile={page:'1b6cd0250ce9248a',chunk:0,sourceFace:0}
  const ranges=query({face:tile}).selected!.ranges
  assert.equal(ranges.length,2)
  const bytes=ranges.map(({file,offset,bytes})=>readFileSync((root??'.')+'/public/'+file).subarray(offset,offset+bytes))
  assert.equal(createHash('sha256').update(Buffer.concat(bytes)).digest('hex').slice(0,16),tile.page)
  const revision=atlas.pages.find(p=>pages.ranges(pages.locate({...tile,page:p[11]}))
    .some(r=>r.file.endsWith('.revision.wsp')))!
  assert.equal(query({face:{...tile,page:revision[11]}}).selected!.tile.page,revision[11])
  const planter=query({face:{page:'338115df7f7e9713',chunk:4,sourceFace:472}})
  assert.deepEqual(planter.selected!.hosts,['gate.planter.05'])
  const texture=query({face:{page:'0312c16fe8b1f6b9',chunk:24,sourceFace:0}})
  assert.equal(texture.selected!.material.texture,'campus/facade.webp.gz')
  assert.equal(texture.selected!.material.uv?.length,3)
})

test('no campus, out-of-bounds and conflicting commands have no synthetic geometry',()=>{
  const r=query({xz:[90000,90000]})
  assert.deepEqual([r.point,r.layers,r.walls,r.levels,r.selected],[null,[],[],[],undefined])
  assert(!mapGeometry({...def,atlas:undefined},{schema:1,xz:archives}).available)
  for(const extra of [{point:[1,2,3]},{limit:0},{limit:41},{xz:[0,NaN]},{xz:[1]}])
    assert(!mapGeometryRequest.safeParse({schema:1,xz:archives,...extra}).success)
})

test('the signed elevation projects all three corners while the original WSP can be picked again',()=>{
  const face={page:'63af8dde86fdf726',chunk:7,sourceFace:1757}
  const first=query({face,limit:1}),source=first.selected!
  assert.equal(source.material.paint,6)
  assert(Math.abs(source.triangle[1][1]-source.triangle[2][1]-2.32)<.001)
  const elevation=surfaceFor(def)?.layers?.elevation
  if(elevation){
    assert.equal(source.component?.host,'campus.plot.693487419')
    assert.equal(source.component?.role,'window')
    assert.deepEqual(source.hosts,[source.component.host])
    const adjusted=source.structural!.triangle
    assert.equal(adjusted[1][1],adjusted[2][1])
    assert(Math.abs(adjusted[1][1]-18.278)<.003)
    const sourceCorners=[0,1,2].map(n=>face.sourceFace*3+n)
    const pick=query({hit:{point:first.point,tile:{...source.tile,sourceCorners,triangle:adjusted}}})
    assert.deepEqual(pick.selected!.rendered?.distanceToStructure,[0,0,0])
    assert(Math.max(...pick.selected!.rendered!.distanceToSource!)>2)
  }else assert.equal(source.structural,undefined)
  assert.deepEqual(query({face,limit:1}),first)
})

test('the same column compares a dormitory roof with its signed physical layer when available',()=>{
  const r=query({xz:[-1417.61319,-66.62144]}),top=r.layers[0]
  assert.equal(r.plots[0].id,'campus.plot.693341419')
  const layers=surfaceFor(def)?.layers
  if(layers?.cuts?.supersedes('campus.plot.693341419.roof')){
    const face={page:'b0295ee984dfe8dd',chunk:16,sourceFace:12}
    const previous=query({face}).selected!
    assert.equal(previous.component?.id,'campus.plot.693341419.roof')
    assert.equal(previous.placement?.status,'retired')
    assert.equal(previous.placement?.asset,'hssouth')
    assert(r.placements.some(p=>p.asset==='hssouth'&&p.retired>0))
    // The old survey face remains individually addressable. Its interpolated
    // height must not be mistaken for the new GLB or its live support.
    const tri=new T.Triangle(...previous.triangle.map(p=>new T.Vector3(...p)) as [T.Vector3,T.Vector3,T.Vector3])
    const hit=new T.Ray(new T.Vector3(-1417.61319,50,-66.62144),new T.Vector3(0,-1,0))
      .intersectTriangle(tri.a,tri.b,tri.c,false,new T.Vector3())
    assert(hit&&Math.abs(hit.y-19.378)<.005)
    assert(!r.layers.some(l=>l.component?.id===previous.component?.id))
    const archive=query({contact:{id:'surface.architecture-roof-693341419.-45.-2',sourceFace:0}})
    assert.equal(archive.contact?.retired,true)
    assert.equal(archive.contact?.placement?.asset,'hssouth')
    const roof=r.levels.find(l=>l.id.startsWith('surface.hsreal-roof-693341419.'))
    assert(roof&&Math.abs(roof.y-23.53)<.006)
    assert(!r.levels.some(l=>l.id.startsWith('surface.architecture-roof-693341419.')))
    assert(roof.source&&r.atlas.layers?.includes(roof.source.sha256))
    assert.equal(roof.source.geometry,r.atlas.geometry)
    assert.equal(roof.source.contact,r.atlas.contact)
    return
  }
  assert.equal(top.tile.page,'b0295ee984dfe8dd')
  assert(Math.abs((top.rawY??top.y)-19.378)<.005)
  if(surfaceFor(def)?.layers?.elevation){
    assert.equal(top.component?.id,'campus.plot.693341419.roof')
    assert.equal(top.roofCandidate,true)
    assert.equal(top.inclination,0)
    assert.equal(top.normal[1],1)
    assert(Math.abs(top.y-top.rawY!)>3)
    const support=top.nearestLevel!
    assert(Math.abs(support.delta)<.006)
    assert(r.atlas.layers?.includes(support.source!.sha256))
    assert.equal(support.source?.geometry,r.atlas.geometry)
    assert.equal(support.source?.contact,r.atlas.contact)
  }else assert.equal(top.rawY,undefined)
})

test('the lowered backdrop has nine selectable parts but only one raw source face',()=>{
  const xz=[700,-1000]
  const face={page:'f647a6b352435262',chunk:4,sourceFace:0}
  const original=query({face}).selected!
  const projected=query({xz,limit:40}).layers.find(l=>l.tile.page===face.page&&l.tile.chunk===face.chunk)!
  assert.equal(projected.tile.child,8)
  assert.equal(projected.y,-23.944)
  assert(Math.abs(projected.rawY!+20.28554)<.001)
  for(let child=0;child<9;child++){
    const r=query({face:{...face,child},limit:1})
    assert.deepEqual(r.selected?.triangle,original.triangle)
    const tile={...face,triangle:r.selected!.structural!.triangle}
    const hit=query({hit:{point:r.point,tile},limit:1}).selected!
    assert.equal(hit.tile.sourceFace,0)
    assert.equal(hit.tile.child,child)
    assert.deepEqual(hit.rendered?.distanceToStructure,[0,0,0])
  }
  assert.throws(()=>query({face:{...face,child:9}}),/geometry-child-out-of-range/)
  assert.deepEqual(query({face}).selected,original)
})

test('a collision archive face can be queried before and after physical compaction',()=>{
  const id='surface.wall-urban.24.17'
  const cuts=surfaceFor(def)?.layers?.cuts
  for(const sourceFace of [984,985,1210,1211,1212,1213]){
    const r=query({contact:{id,sourceFace}}).contact!
    assert.equal(r.id,id)
    assert.equal(r.sourceFace,sourceFace)
    if(cuts?.sites.some(s=>s.asset==='eastlab')){
      assert.equal(r.retired,true)
      assert.equal(r.placement?.asset,'eastlab')
      assert.equal(r.activeFace,null)
      assert.equal(r.activeTriangle,null)
    }else{
      assert.equal(r.activeFace,sourceFace)
      assert.equal(r.retired,false)
    }
  }
  if(cuts?.sites.some(s=>s.asset==='ts13')){
    const id='surface.wall-ground.31.15'
    for(const [activeFace,sourceFace] of [[0,152],[15,167],[16,309],[59,352],[60,401],[76,457]]){
      const a=query({contact:{id,activeFace}}).contact!
      assert.equal(a.sourceFace,sourceFace)
      assert.deepEqual(a,query({contact:{id,sourceFace}}).contact)
      assert.equal(a.activeTriangle!.length,3)
    }
    assert.throws(()=>query({contact:{id,activeFace:84}}),/geometry-contact-out-of-range/)
  }
  assert.throws(()=>query({contact:{id,sourceFace:500000}}),/geometry-contact-out-of-range/)
  assert.throws(()=>query({contact:{id:'surface.unknown.0.0',activeFace:0}}),/geometry-contact-page-unknown/)
  assert(!mapGeometryRequest.safeParse({schema:1,contact:{id,activeFace:1,sourceFace:0}}).success)
})

test('retired building faces remain directly addressable while replacement grades affect only live sections',()=>{
  const sites=surfaceFor(def)?.layers?.cuts?.sites??[]
  const face={page:'1788d937ae56a7fd',chunk:14,sourceFace:125}
  const former=query({face}),east=sites.find(s=>s.asset==='eastlab')
  if(east){
    assert.equal(former.selected?.placement?.status,'retired')
    assert.equal(former.selected?.placement?.sha256,east.sha256)
    assert(former.placements.some(p=>p.asset==='eastlab'&&p.retired>0))
    assert(!former.walls.some(s=>s.tile.page===face.page&&s.tile.chunk===face.chunk&&s.tile.sourceFace===face.sourceFace))
    assert.notEqual(query({point:former.point}).selected?.placement?.status,'retired')
  }else assert.equal(former.selected?.placement,undefined)
  const grade={page:'5f6b9f5514eff1f7',chunk:16,sourceFace:0}
  const g=query({face:grade}),shop=sites.find(s=>s.asset==='ts13')
  if(shop){
    assert.equal(g.selected!.placement?.status,'lowered')
    assert.equal(g.selected!.placement?.sha256,shop.sha256)
    assert.notDeepEqual(g.selected!.triangle,g.selected!.structural!.triangle)
    assert(g.layers.some(l=>l.placement?.status==='lowered'&&l.rawY!>l.y+.17))
  }else assert.equal(g.selected!.placement,undefined)
  assert.deepEqual(query({face:grade}),g)
  assert.deepEqual(query({face}),former)
})

test('a replaced structural roof remains traceable without returning a live support',()=>{
  const layers=surfaceFor(def)?.layers
  const host='campus.plot.205381523',part=host+'.roof'
  if(!layers?.component(part))return
  const id='surface.architecture-roof-205381523.23.16'
  const old=query({contact:{id,sourceFace:0}})
  assert.equal(old.contact?.source?.component?.id,part)
  assert.equal(old.contact?.triangle.length,3)
  if(layers.cuts?.supersedes(part)){
    assert.equal(old.contact?.retired,true)
    assert.equal(old.contact?.placement?.asset,'eastlab')
    assert.equal(old.contact?.activeFace,null)
    assert.throws(()=>query({contact:{id,activeFace:0}}),/geometry-contact-out-of-range/)
    const p=query({point:[778.06651,25.476,544.16606]})
    assert(!p.levels.some(l=>l.source?.component?.host===host))
    assert(p.layers.every(l=>l.y<3))
    const shop=query({point:[1014.70723,-10.921,498.69562]})
    assert(shop.levels.some(l=>l.source?.component?.host==='campus.plot.205502524'))
  }else assert.equal(old.contact?.retired,false)
})
