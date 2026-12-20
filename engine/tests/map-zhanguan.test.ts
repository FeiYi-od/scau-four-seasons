// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {GeometryPlacements} from '../src/adapters/mapGeometryPlacement'
import {type Vec} from '../src/content/schema'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {dist} from '../src/kernel/math'
import {driver} from '../scripts/qa/path-driver'
import {mapLibrary} from '../src/adapters/mapLibrary'
import {mapModels} from '../src/adapters/mapModels'
import index from '../content/authoring/districts/index.json'

const def=compile(loadSources('campus'),'campus')
const gate='district.qilin37.studio',gallery='district.qilin37.gallery'
const local=(x:number,z:number,y=0):Vec=>[844.83+x,-8.30+y,-263.85-z]
await ready()

test('Qilin 37 / original floor aperture, room ownership and linked furnishings',async()=>{
  const site=index.sites.find(s=>s.asset==='qilin37')!
  assert(site.annex)
  const q=mapModels(def,{schema:1,id:gallery})
  assert(q.available)
  assert.deepEqual(q.items.map(i=>i.id),[site.id])
  const library=mapLibrary(def,{schema:1,layer:'sources',asset:site.asset,room:'科创展厅与计维工作室',floor:1,limit:100})
  assert.equal(new Set(library.items.map(x=>x.id)).size,52)
  assert(library.items.every(x=>'packet' in x&&x.packet?.includes(site.annex!.source)&&x.sha256===site.annex!.sha256))
  const packed=gunzipSync(readFileSync('public/'+def.models.qilin37.path))
  const loader=new GLTFLoader().register(()=>({name:'no_browser_images',loadTexture:async()=>new T.Texture()}))
  const model=await loader.parseAsync(Uint8Array.from(packed).buffer,'')
  model.scene.position.fromArray(def.entities.find(e=>e.id===site.owner)!.p)
  model.scene.updateMatrixWorld(true)
  // Look inside the whole room, not just at its entrance. Changing the
  // index type of a retained 16-bit batch can stretch distant masonry
  // through open space even when all seams and face counts look correct.
  const inner=new T.Box3(new T.Vector3(841.27,-8.26,-272.61),new T.Vector3(850.19,-5.08,-263.94))
  let total=0
  const tri=new T.Triangle()
  model.scene.traverse(m=>{
    if(!(m instanceof T.Mesh)||m instanceof T.InstancedMesh)return
    const node=model.parser.json.nodes[model.parser.associations.get(m)!.nodes!]
    const {index,attributes:{position}}=m.geometry
    if(node.name.startsWith('qilin37.studio.')){
      total+=index.count/3
      return
    }
    for(let j=0;j<index.count;j+=3){
      tri.a.fromBufferAttribute(position,index.getX(j)).applyMatrix4(m.matrixWorld)
      tri.b.fromBufferAttribute(position,index.getX(j+1)).applyMatrix4(m.matrixWorld)
      tri.c.fromBufferAttribute(position,index.getX(j+2)).applyMatrix4(m.matrixWorld)
      assert(!inner.intersectsTriangle(tri),node.name+' face '+j/3)
    }
  })
  assert.equal(total,site.annex.triangles+156) // source and the explicit stone apron
})

test('Qilin 37 / remove the prior stair base, never the paving or courtyard entrance',()=>{
  const world=surfaceFor(def)!,index=new GeometryPlacements(world,def.atlas)
  const pages=new SpatialPages(def.atlas!,'.')
  // Ground entrance 154. Exactly the five treads, four base boxes and lip.
  const ranges:[string,number,number,number][]=[
    ['4a714013f945cea4',6,1969,10],['4a714013f945cea4',6,1991,2],
    ['47ed0821e176284e',13,0,2],['47ed0821e176284e',13,50,66],['707c2c54c5c10f53',23,14,12]
  ]
  const ink=new Map<string,number>()
  for(const [page,chunk,first,n] of ranges){
    const block=pages.blocks(pages.locate({page,chunk,sourceFace:first}))[chunk]
    for(let i=first;i<first+n;i++){
      const key=block.ink[i*12]+'/'+block.ink[i*12+3]
      ink.set(key,(ink.get(key)??0)+1)
      const change=index.edit(block,i)
      assert(change?.placement.asset==='qilin37'&&change.placement.status==='retired')
    }
  }
  assert.deepEqual(Object.fromEntries(ink),{'161/40':50,'128/41':40,'78/42':2})
  const curb=pages.blocks(pages.locate({page:ranges[2][0],chunk:13,sourceFace:49}))[13]
  assert.equal(index.edit(curb,49),undefined)
  const id='surface.wall-ground.26.-9'
  for(let sourceFace=4;sourceFace<52;sourceFace++){
    const part=index.contact({id,sourceFace})
    const south=part.triangle.every(([x,,z])=>x>844.8&&x<847.8&&z> -264.2&&z< -262.5)
    assert.equal(part.retired,south)
    if(!south)assert.equal(part.activeFace,sourceFace-28)
  }
})

test('Qilin 37 / continuous walk from the path through both rooms and back, including the old riser bases',()=>{
  const w=new World(def),a=w.actor,nav=w.space.navigation
  try{
    w.advance(30)
    for(const mode of ['walk','ride'] as const){
      const route=nav.to(gallery,a.p,mode)
      assert(route.reachable&&!route.approach&&route.via.includes('walk.'+gallery))
      assert(dist(route.points.at(-1)!,w.position(gallery))<.1)
    }
    assert(nav.corridors.get(gallery)?.walkOnly)
    assert(w.run({type:'travel',id:gate}).some(e=>e.type==='actor.travelled'))
    w.advance(25)
    assert.equal(w.locality.at(a.p).reference,gate)
    const entry=nav.to(gallery,a.p,'walk').points
    const {walk}=driver(w,'',(cmd,n=1)=>{
      w.request(cmd,'agent')
      for(let i=0;i<n;i++){
        const last:Vec=[...a.p]
        for(const e of w.step())assert(!['actor.travelled','actor.recovered','command.rejected'].includes(e.type))
        assert(a.grounded&&dist(last,a.p)<.085,JSON.stringify(a.p))
      }
    })
    walk(entry)
    assert.equal(w.locality.at(a.p).reference,gallery)
    assert(dist(a.p,w.position(gallery))<.16)
    assert.equal(w.physics.support(a.p)?.id,'surface.qilin-qilin37-floor.26.-9')
    const through=(...points:[number,number][])=>walk([a.p,...points.map(([x,z])=>local(x,z))])
    // Reach the register, enter the second door by the computer desk,
    // return through that doorway and circle the central display.
    through([1.2,4.1],[-.30,4],[-.8,3.98],[1.2,4.02])
    through([1.2,5.5],[1.05,6.60],[.08,6.82],[-.52,7.28],[-2.28,7.68],
      [-.73,7.42],[-.10,6.82],[1.2,6.46])
    through([1.2,5.38],[3.02,5.38],[4.74,5.38],[4.74,7.59],[2.1,7.56],
      [1.91,7.16],[1.47,6.86],[1.15,4.58],[1.2,3.75])
    through([1.2,2.90],[4.74,2.90],[4.74,5.55],[4.74,2.90],[1.2,2.90],[1.2,3.75])
    walk(entry.slice().reverse())
    assert(dist(a.p,w.position(gate))<.16)
    // An unobstructed entrance does not make a glass window, the glass
    // door leaves, the exhibition island, its ceiling or the back wall permeable.
    const blocked=(from:Vec,to:Vec)=>w.physics.cast(from,to,.02,['player'],true)
    for(const y of [.25,1.6,2.05])assert(!blocked(local(1.2,-1.1,y),local(1.2,3.7,y)))
    for(const x of [-2.1,4.7])assert(blocked(local(x,-1.1,1),local(x,.40,1)))
    assert(blocked(local(1.2,-.60,1),local(-.1,-.60,1)))
    assert(blocked(local(2.32,3.60,1),local(2.32,4.55,1)))
    assert(blocked(local(1.2,3.60,1),local(1.2,3.60,3.50)))
    assert(blocked(local(-2.28,7.68,1.2),local(-2.28,9.20,1.2)))
  }finally{w.dispose()}
})
