// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import * as T from 'three'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {mapLibrary} from '../src/adapters/mapLibrary'
import {Partitions,sourceInstance} from '../src/view/partitions'

const d=compile(loadSources('campus'),'campus'),s=surfaceFor(d)!
test('HS17 / one regional replacement withdraws only the two authored wings',()=>{
  const model=d.models.hs17
  assert.equal(model.triangles,17223551)
  assert.equal(d.entities.filter(e=>e.view?.asset==='hs17').length,1)
  const sites=s.layers!.regionSites.filter(v=>v.asset==='hs17')
  assert.equal(sites.length,1)
  const site=sites[0]
  assert.equal(site.sha256,model.sha256)
  assert.equal(site.render.reduce((n,r)=>n+r.drop.reduce((a,p)=>a+p[1],0),0),929266)
  const group=s.layers!.cuts!.sites.find(v=>v.asset==='hs17')!
  assert.deepEqual(group.retire,['campus.plot.613986275.roof'])
  const removed=(match:RegExp)=>group.physical.filter(r=>match.test(r.id))
    .reduce((n,r)=>n+r.drop.reduce((a,p)=>a+p[1],0),0)
  assert.equal(removed(/^surface\.(floor|building)\./),194*12+308)
  assert.equal(removed(/^surface\.(land|retaining)\./),233)
  assert.equal(group.grid.length,74)
  assert.equal(group.render.reduce((n,r)=>n+r.lower.length,0),3101)
  // The west return now meets the lower court. The eastern flight still
  // reaches the original B1, with a separate 1F above each landing.
  for(const [x,basement,first] of [[-1059.78,.95,4.12],[-1034.48,3,6.6]]){
    for(const z of [-365.26,-365.7,-366.11]){
      const hits=s.levels(x,z)
      for(const y of [basement,first])
        assert.ok(hits.some(r=>r.id.startsWith('surface.hs17-floor.')&&Math.abs(r.y-y)<.01))
      assert.ok(hits.every(r=>r.y<=basement+.01||
        r.y>=first-.01&&r.id.startsWith('surface.hs17-')),'grass over B1 at '+x+','+z)
    }
  }
  for(const [x,h,z]of [[-1052,20.62,-370],[-1041.51,24.4,-398.5],[-1095,14.02,-398.5]]){
    assert.ok(s.levels(x,z).some(v=>v.id.startsWith('surface.hs17-roof-613986275.')&&Math.abs(v.y-h)<.01))
  }
  const cover=s.cover!
  const hit=cover.cast([-1031.64,8.15,-371],[-1031.64,14,-371],true)
  assert.ok(hit&&cover.inspect(hit.id)?.source==='hs17')
  assert.equal(cover.cast([-1031.65,8.15,-376.2],[-1031.65,8.15,-374.6]),null)
})

test('HS17 / the gallery, six-bed room and vertical brick keep separate metric joints',()=>{
  type Primitive={attributes:Record<string,number>;material:number}
  type Packed={meshes:{primitives:Primitive[]}[];materials:{name:string;extras?:{moduleMetres:number[]}}[]
    accessors:{bufferView:number;componentType:number;count:number}[];bufferViews:{byteOffset:number}[]}
  const blob=gunzipSync(readFileSync('public/models/hs17.glb.gz'))
  const end=20+blob.readUInt32LE(12)
  const g=JSON.parse(blob.toString('utf8',20,end)) as Packed
  const value=(a:number,i:number)=>{
    const {bufferView,componentType}=g.accessors[a]
    assert.equal(componentType,5126)
    return blob.readFloatLE(end+8+g.bufferViews[bufferView].byteOffset+4*i)
  }
  for(const [name,width,height,cells] of [['tile',.5,.5,4],['walk',.6,.6,4],['brick',.05,.1,8]] as const){
    const material=g.materials.findIndex(m=>m.name==='HS17 '+name)
    assert.deepEqual(g.materials[material].extras?.moduleMetres,[width,height])
    const p=g.meshes.flatMap(r=>r.primitives).find(r=>r.material===material)!
    const {POSITION:pos,TEXCOORD_0:uv}=p.attributes
    assert.equal(g.accessors[pos].count,g.accessors[uv].count)
    const count=g.accessors[pos].count
    for(let i=0;i<count;i+=Math.ceil(count/200)){
      const xyz=[0,1,2].map(k=>value(pos,3*i+k))
      const u=value(uv,2*i)*width*cells,v=value(uv,2*i+1)*height*cells
      assert.ok([xyz[0],xyz[2]].some(x=>Math.abs(x-u)<1e-5),name+' width')
      assert.ok([xyz[1],xyz[2]].some(x=>Math.abs(x-v)<1e-5),name+' height')
    }
  }
})

test('HS17 / 152 sets of six source addresses, named bays and one bed picked by its room',()=>{
  type Part={name:string;role:string;room?:string}
  const page=JSON.parse(gunzipSync(readFileSync('content/authoring/districts/huashan-dorm-12-13.json.gz')).toString())
  const rooms=new Map<string,Record<string,number>>()
  const parts:Part[]=page.objects
  assert.equal(parts.length,7909)
  for(const p of parts){
    if(!p.room)continue
    const room=rooms.get(p.room)??{}
    room[p.role]=(room[p.role]??0)+1
    rooms.set(p.room,room)
  }
  assert.equal(rooms.size,152)
  for(const [key,r] of rooms)assert.deepEqual([r.bed,r.seat,r.locker,r.desk],[6,6,6,6],key)
  const beds=mapLibrary(d,{schema:1,layer:'sources',asset:'hs17',role:'bed',room:'12/1F/14'})
  assert.equal(beds.total,6)
  assert.equal(new Set(beds.items.map(s=>s.id)).size,6)
})

test('room details stay on the visible storey in the local frame and keep original instance indices',()=>{
  const root=new T.Group()
  root.position.set(-1038,6.58,-385)
  root.rotation.y=.003
  const source=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),2)
  source.setMatrixAt(0,new T.Matrix4().makeTranslation(0,5,-3))
  source.setMatrixAt(1,new T.Matrix4().makeTranslation(0,1,-3))
  source.userData.siteBands={near:10,reach:18,faces:[],rooms:[[-2,3.6,-10,2,7.1,3],[-2,0,-10,2,3.5,3]]}
  root.add(source)
  const p=new Partitions(false,false)
  p.add(root)
  const eye=new T.PerspectiveCamera(68,1.6,.05,100)
  for(const [height,id] of [[1.5,1],[5.2,0],[1.5,1]]){
    eye.position.copy(root.position);eye.position.y+=height
    eye.updateMatrixWorld();p.update(eye)
    assert.equal(source.count,1)
    assert.equal(sourceInstance(source,0),id)
  }
})
