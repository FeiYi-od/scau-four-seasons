// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import * as T from 'three'
import {modelHit,registerModel,refineSurface} from '../src/view/modelSource'
import {dressWindows} from '../src/view/surfaceWindows'
import {Partitions} from '../src/view/partitions'
import {gardenFoliage,unfoldLeaves} from '../src/view/botany/garden'
import {planterFrame} from '../src/view/botany/planter'
import {dressExhibit,exhibitionUV} from '../src/view/surfaceExhibits'
import {potLeaves} from '../src/view/botany/potted'
import {glazedRims} from '../src/view/botany/potLip'
import exhibits from '../src/adapters/exhibits.json'
import windows from '../src/adapters/apertures.json'
import type {Precipitation} from '../src/view/precipitation'
import type {WorldDef} from '../src/content/schema'

const loader=new GLTFLoader().register(()=>({name:'skip_images',loadTexture:async()=>new T.Texture()}))
async function building(asset:string){
  const path='public/models/'+asset+'.glb.gz'
  const glb=await loader.parseAsync(Uint8Array.from(gunzipSync(readFileSync(path))).buffer,'')
  registerModel(asset,glb,false)
  const def={models:{[asset]:{path,sha256:'test'}}} as unknown as WorldDef
  const hit=(m:T.Mesh,i:number)=>{
    const f=m.geometry.index!.array
    return modelHit(def,m,{faceIndex:i,face:{a:f[i*3],b:f[i*3+1],c:f[i*3+2]}})?.glb
  }
  return {root:glb.scene,hit}
}

test('Planting / preserve root, ends and source across tiers for all five garden exports',async()=>{
  let total=0,src=0
  for(const asset of ['infobldg','arbgate','linfeng','poyang','ruyuan']){
    const {root,hit}=await building(asset)
    let mesh!:T.Mesh
    root.traverse(o=>{if(o instanceof T.Mesh&&o.userData.siteZone==='plant')mesh=o})
    const g=mesh.geometry
    const base=g.index!.count/3
    const links=Array.from({length:base},(_,i)=>hit(mesh,i)?.sourceId)
    assert.ok(links.every(id=>id?.startsWith('garden.plants.')))
    const small=unfoldLeaves(g,true)!,large=unfoldLeaves(g,false)!
    assert.equal(large.leaves,small.leaves)
    assert.ok(small.parent.length<large.parent.length)
    for(const r of [small,large]){
      const pos=r.detail.getAttribute('position')
      assert.ok(pos.array.every(Number.isFinite))
      assert.ok(r.detail.getAttribute('normal').array.every(Number.isFinite))
      const n=r.parent.length/r.leaves,step=pos.count/r.leaves
      assert.equal(new Set(r.parent).size,base)
      for(let j=0;j<r.leaves;j++){
        const from=r.parent[j*n],to=r.parent[j*n+n-1]
        const original=g.getAttribute('position')
        const first=g.index!.getX(3*from)
        const last=g.index!.getX(3*from+(to-from===3?8:2))
        for(const [a,b] of [[j*step,first],[(j+1)*step-1,last]]){
          const pt=new T.Vector3().fromBufferAttribute(pos,a)
          assert.ok(pt.distanceTo(new T.Vector3().fromBufferAttribute(original,b))<.0001)
        }
      }
    }
    total+=large.leaves;src+=base
    assert.equal(gardenFoliage(root,{} as Precipitation,false),large.leaves)
    assert.equal(gardenFoliage(root,{} as Precipitation,true),0)
    for(let j=0;j<large.parent.length;j+=13){
      const h=hit(mesh,j)
      assert.equal(h?.level,'detail')
      assert.equal(h?.sourceId,links[large.parent[j]])
      assert.equal(h?.face,large.parent[j])
    }
    assert.throws(()=>refineSurface(mesh,large.detail,large.parent))
    mesh.geometry=g.clone()
    // A whole-node identifier remains valid on single-source nodes, but
    // no stale per-face address may be exported for a different buffer.
    assert.equal(hit(mesh,1)?.face,undefined)
    if(new Set(links).size>1)assert.equal(hit(mesh,1)?.sourceId,undefined)
  }
  assert.equal(total,5490)
  assert.equal(src,21780)
})

test('Planting / signed planter sits on the real oriented box, new trim has the right object but no fabricated face',async()=>{
  const {root,hit}=await building('infobldg')
  const noise=new T.Texture()
  const {sha256,beds:[bed]}=windows.infobldg
  assert.equal(dressWindows(root,'infobldg',sha256,windows,{},false,noise),3)
  const trim=root.getObjectByName('五山 · 花槽收边') as T.Mesh
  assert.ok(trim)
  const host=trim.parent as T.Mesh
  const frame=planterFrame(host.geometry,bed.first)!
  assert.ok(Math.abs(frame.x-1.3)<.002&&Math.abs(frame.z-.65)<.002)
  assert.equal(planterFrame(host.geometry,bed.first+1),undefined)
  assert.equal(planterFrame(host.geometry,-1),undefined)
  assert.equal(hit(trim,3)?.sourceId,bed.source)
  assert.equal(hit(trim,3)?.face,undefined)
  assert.equal(hit(host,bed.first)?.face,bed.first)
  dressWindows(root,'infobldg',sha256,windows,{},false,noise)
  assert.equal(host.children.length,1)
})

test('Exhibit / only the intended quads get ink, and compact and full plants retain their original sources',async()=>{
  const sheet=exhibits.maker18
  for(const compact of [false,true]){
    const {root,hit}=await building('maker18')
    let mesh!:T.Mesh
    root.traverse(o=>{if(o instanceof T.Mesh&&o.userData.name===sheet.node)mesh=o})
    const g=mesh.geometry
    dressExhibit(root,sheet,'stale',compact)
    assert.equal(g.hasAttribute('exhibit'),false)
    const uv=exhibitionUV(g,sheet)!
    const printed=[sheet.sign.face,sheet.desk.face,...sheet.prints.panels.map(v=>v.face),...sheet.seats.tops]
    assert.equal(uv.array.filter(Boolean).length,printed.length*8)
    for(const i of printed){
      for(let j=0;j<6;j++){
        const a=g.index!.getX(i*3+j)
        assert.ok(uv.getX(a)>0&&uv.getY(a)>0)
      }
    }
    assert.equal(exhibitionUV(g,{...sheet,faces:1}),undefined)
    assert.equal(exhibitionUV(g,{...sheet,desk:sheet.sign}),undefined)
    assert.equal(exhibitionUV(g,{...sheet,seats:{...sheet.seats,tops:[sheet.sign.face]}}),undefined)
    assert.equal(exhibitionUV(g,{...sheet,prints:{...sheet.prints,panels:[sheet.prints.panels[0],sheet.prints.panels[0]]}}),undefined)
    g.setAttribute('exhibit',uv)
    const {pots,vessels}=sheet
    assert.equal(glazedRims(g,{...vessels,first:-1}),undefined)
    const rims=glazedRims(g,vessels)!
    assert.equal(rims.parents.length,672)
    assert.ok(rims.vertices.every(v=>Math.abs(v.n.length()-1)<1e-5))
    assert.equal(potLeaves(mesh,pots.first,pots.faces,compact,vessels),compact?40:60)
    const blades=compact?1600:4320
    const after=mesh.geometry
    assert.equal(after.index!.count/3,sheet.faces-pots.faces+blades+rims.parents.length)
    assert.equal(hit(mesh,pots.first+blades-1)?.sourceId,pots.source)
    assert.equal(hit(mesh,pots.first+blades)?.sourceId,vessels.source)
    const offset=blades+rims.parents.length-pots.faces
    for(const {face,source} of [sheet.sign,sheet.desk,...sheet.prints.panels.map(p=>({...p,source:sheet.prints.source})),
      ...sheet.seats.tops.map(face=>({face,source:sheet.seats.source}))]){
      assert.equal(hit(mesh,face+offset)?.sourceId,source)
      assert.equal(hit(mesh,face+offset)?.face,face)
    }
    for(const a of Object.values(after.attributes)){
      assert.equal(a.count,after.attributes.position.count)
      assert.ok(a.array.every(Number.isFinite))
    }
  }
})

test('Exhibit / a compacted draw index can still resolve a wall print back to the right source face',async()=>{
  const sheet=exhibits.maker18
  const {root,hit}=await building('maker18')
  let mesh!:T.Mesh
  root.traverse(o=>{if(o instanceof T.Mesh&&o.userData.name===sheet.node)mesh=o})
  assert.equal(potLeaves(mesh,sheet.pots.first,sheet.pots.faces,true,sheet.vessels),40)
  const p=new Partitions(false,false)
  const eye=new T.PerspectiveCamera(69,1.5,.05,90)
  eye.position.set(-36,-6.3,.2)
  eye.lookAt(-35,-6.4,3.2)
  eye.updateMatrixWorld()
  p.add(root);p.update(eye)
  const g=mesh.geometry as T.BufferGeometry
  assert.ok(g.drawRange.count>0&&g.drawRange.count<g.index!.count)
  const target=sheet.prints.panels[0].face
  const i=Array.from({length:g.drawRange.count/3},(_,k)=>k).find(k=>hit(mesh,k)?.face===target)
  assert.notEqual(i,undefined)
  assert.equal(hit(mesh,i!)?.sourceId,sheet.prints.source)
  mesh.geometry=g.clone()
  assert.equal(hit(mesh,i!)?.face,undefined)
})
