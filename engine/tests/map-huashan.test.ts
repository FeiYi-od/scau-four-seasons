// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {compile,hash} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {mapLibrary} from '../src/adapters/mapLibrary'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {dist} from '../src/kernel/math'
import {entrances,walk} from '../scripts/inspection/huashan/walk'
import index from '../content/authoring/huashan/index.json'
import grades from '../scripts/inspection/huashan/root-grades.json'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'

const def=compile(loadSources('campus'),'campus')
await ready()

test('Huashan / source pointers, bounded regional GLBs and signed replacements',()=>{
  const s=surfaceFor(def)!,layers=s.layers!
  const assets=new Set(index.sites.map(r=>r.asset))
  const cuts=layers.cuts!.sites.filter(p=>assets.has(p.asset))
  assert.equal(assets.size,22)
  assert.equal(new Set(index.sites.flatMap(s=>s.parcels)).size,29)
  assert.equal(index.sites.reduce((n,s)=>n+s.triangles,0),1030790+16)
  assert.equal(cuts.flatMap(p=>p.render.flatMap(r=>r.drop)).reduce((n,r)=>n+r[1],0),262832+16)
  assert.equal(cuts.flatMap(p=>p.physical.flatMap(r=>r.drop)).reduce((n,r)=>n+r[1],0),14653)
  const trees=cuts.flatMap(p=>p.trees??[])
  const moved=trees.filter(([,x,,z,a,,b])=>x!==a||z!==b)
  const settled=trees.filter(([,x,,z,a,,b])=>x===a&&z===b)
  assert.equal(new Set(moved.map(([k])=>k)).size,302)
  assert.equal(new Set(trees.map(([k])=>k)).size,320)
  assert.equal(grades.length,18)
  assert.deepEqual(settled.sort((a,b)=>a[0]-b[0]),grades.map(([id,x,y,z,h])=>[id,x,y,z,x,h,z]))
  for(const [id]of trees){
    const [x,y,z]=s.trees.subarray(id*6,id*6+3)
    assert(Math.abs(y-s.height(x,z))<=.0051,'root '+id)
  }
  assert(trees.every(([,x,,z,a,,b])=>Math.hypot(a-x,b-z)<=1000))
  assert.equal(new Set(index.ways).size,114)
  assert.equal(s.roads!.meta.roads.filter(r=>r[0].startsWith('hs.')).length,48)
  for(const v of index.sites){
    const {bytes,path,sha256}=def.models[v.asset]
    assert(bytes<1_350_000,v.asset)
    const region=layers.regionSites.find(r=>r.asset===v.asset)
    assert(region&&'bounds'in region&&region.sha256===sha256,v.asset)
    // Additive-only verge sites have no previous render spans to withdraw.
    assert.equal(region.site,region.render.length?v.id:'hsreal.'+v.asset)
    assert.equal(sha256,v.glbSHA256)
    assert.equal(def.entities.find(e=>e.id===v.owner)?.view?.asset,v.asset)
    const archive=gunzipSync(readFileSync('public/'+path))
    const glb=JSON.parse(archive.subarray(20,20+archive.readUInt32LE(12)).toString())
    const page=readFileSync('content/authoring/huashan/'+v.id+'.json.gz')
    assert.equal(hash(page),v.digest)
    const refs=JSON.parse(gunzipSync(page).toString())
    assert.equal(refs.glbSHA256,sha256)
    assert.equal(refs.objects.reduce((n:number,o:{triangles:number})=>n+o.triangles,0),v.triangles)
    let total=0
    for(const node of glb.nodes){
      const [start,n,id]=node.extras.sourceSpans[0]
      const primitive=glb.meshes[node.mesh].primitives[0]
      assert.equal(start,0)
      assert.equal(n*3,glb.accessors[primitive.indices].count)
      assert(refs.objects.find((o:{id:string})=>o.id===id)?.draw.some(
        (d:{node:string;faces:number})=>d.node===node.name&&d.faces===n))
      total+=n
    }
    assert.equal(total,v.triangles)
  }
  const packet='tools/gamekit/huashan_colleges.py'
  const source=mapLibrary(def,{schema:1,layer:'sources',asset:'hschem',site:'HS-025',role:'building'})
  assert(source.items.length>1)
  assert(source.items.every(s=>'packet'in s&&s.packet===packet&&s.sha256===index.files[packet]))
})

test('Huashan / new travel points and existing dormitory and Xiyuan landings',()=>{
  const w=new World(def)
  try{
    w.advance(24)
    const points=def.entities.filter(e=>e.anchor?.travel&&/^(huashan\.|campus\.(hs|xy)\.)/.test(e.id))
    assert.equal(points.filter(e=>e.id.startsWith('huashan.')).length,7)
    assert(points.length>=22)
    for(const {id,p}of points){
      const route=w.space.route({id},'walk')
      assert(route.reachable&&dist(route.points.at(-1)!,p)<.06,id)
      assert(w.run({type:'travel',id}).some(e=>e.type==='actor.travelled'),id)
      w.advance(24)
      assert(w.actor.grounded&&dist(w.actor.p,p)<.03,id)
      assert.equal(w.locality.at(w.actor.p).reference,id)
    }
  }finally{w.dispose()}
})

test('Huashan / retained entrances, real stairs and lake crossing in both directions',()=>{
  const w=new World(def,true)
  try{
    assert.deepEqual(entrances(w),{entrances:51,treads:235,adjacent:368,links:50})
    const result=walk(w)
    assert.equal(result.passes,6)
  }finally{w.dispose()}
})

test('Huashan / each replaced roof follows its actual GLB, including the high laboratory and low link',async()=>{
  const s=surfaceFor(def)!,loader=new GLTFLoader()
  const pages=new Set([...s.pages.values()].flat())
  const casts=new Map<number,number>()
  for(const site of s.layers!.cuts!.sites){
    if(!index.sites.some(s=>s.asset===site.asset)||!site.retire?.length)continue
    const blob=gunzipSync(readFileSync('public/'+def.models[site.asset].path))
    const model=await loader.parseAsync(Uint8Array.from(blob).buffer,'')
    model.scene.updateMatrixWorld(true)
    for(const part of site.retire){
      const key=Number(part.split('.')[2]),kind='hsreal-roof-'+key
      assert(!casts.has(key))
      const points:{p:T.Vector3;area:number}[]=[]
      for(const row of pages){
        assert(!['architecture-roof-'+key,'architecture-edge-'+key].includes(row.kind),part)
        if(row.kind!==kind)continue
        const data=s.triangles(row)
        for(let i=0;i<data.length;i+=9){
          const t=new T.Triangle(new T.Vector3().fromArray(data,i),
            new T.Vector3().fromArray(data,i+3),new T.Vector3().fromArray(data,i+6))
          points.push({p:t.getMidpoint(new T.Vector3()),area:t.getArea()})
        }
      }
      const check=(p:T.Vector3)=>{
        const ray=new T.Raycaster(p.clone().add(new T.Vector3(0,.02,0)),new T.Vector3(0,-1,0),0,.04)
        return ray.intersectObject(model.scene,true).some(hit=>hit.object.name.startsWith(site.asset+'-'+key+'-')&&
          Math.abs(hit.point.y-p.y)<.01)
      }
      const largest=points.sort((a,b)=>b.area-a.area).slice(0,4)
      assert.equal(largest.length,4,part)
      for(const {p}of largest)assert(check(p),part+' '+p.toArray().join(','))
      casts.set(key,largest[0].p.y)
      if(key===693341419){
        const hit=s.levels(-1417.61319,-66.62144).find(v=>v.id.startsWith('surface.'+kind))
        assert(hit&&check(new T.Vector3(-1417.61319,hit.y,-66.62144)))
      }
    }
  }
  assert.equal(casts.size,24)
  assert(Math.abs(casts.get(8503652)!-13.89)<.006)
  assert(Math.abs(casts.get(8503654)!-41.68)<.006)
})
