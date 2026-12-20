// SPDX-License-Identifier: MIT
import {strict as assert} from 'node:assert'
import test from 'node:test'
import {Bone,Skeleton,BufferGeometry,DataTexture,Float32BufferAttribute,MeshStandardMaterial,ShaderLib,SkinnedMesh,
  Texture,Vector4,type WebGLRenderer} from 'three'
import {portrait} from '../src/view/avatar/portrait'
import {parts} from '../src/view/avatar/model'
import {eyeCut} from '../src/view/avatar/retarget'

// A flat calibration target with a face-sized UV island. No production
// assets, source indices, texture pixels or artist object names are needed.
function target(reorder=false){
  const points=[
    [1528.14,743.92,262.06,166.16],[3437.73,2961.16,812.22,202.83],
    [1562.06,741.98,273.72,313.11],[3436.89,3007.87,770.78,307.91],
    [20,10,60,100],[4000,10,1000,100],[20,4000,60,360],[4000,4000,1000,360]]
  // Remove one landmark, move/re-scale the mesh and reverse both vertex
  // storage and triangle order. Preserve each triangle's winding.
  const order=reorder?[7,6,5,4,3,2,1]:points.map((_,i)=>i)
  const uv=order.flatMap(i=>points[i].slice(0,2).map(n=>n/4096))
  const xyz=order.flatMap(i=>[.05-points[i][2]/8000,1.65-points[i][3]/8000,-.08]
    .map(v=>reorder?v*.82+.13:v))
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(xyz,3))
  g.setAttribute('uv',new Float32BufferAttribute(uv,2))
  const indices=reorder?[5,6,7,4,6,5]:[4,6,5,5,6,7]
  g.setIndex(indices.map(i=>order.indexOf(i)))
  return new SkinnedMesh(g,new MeshStandardMaterial({map:new Texture()}))
}
function uniforms(material:MeshStandardMaterial){
  const s={...ShaderLib.standard,uniforms:{}} as Parameters<typeof material.onBeforeCompile>[0]
  material.onBeforeCompile(s,{} as WebGLRenderer)
  assert(s.vertexShader.includes('eyeRest')&&s.fragmentShader.includes('portraitLid'))
  return {lips:s.uniforms.lipTrace.value as Vector4,jaw:s.uniforms.jawOpen,act:s.uniforms.eyeAct.value as Vector4,table:s.uniforms.eyeTable.value as DataTexture,
    trace:s.uniforms.eyeTrace.value as Vector4}
}

test('portrait / UV landmarks survive cropped and reordered meshes without touching artist buffers',()=>{
  const source=target(),cropped=target(true)
  const g=source.geometry,indices=g.index!.array.slice(),uv=g.attributes.uv.array.slice()
  const a=portrait(source,'lin'),b=portrait(cropped,'lin')
  assert(a&&b)
  const one=uniforms(source.material),two=uniforms(cropped.material)
  assert.equal(one.table.image.data!.byteLength,512*129*4)
  const central=(t:DataTexture)=>Array.from(t.image.data!.slice((65*512+128)*4,(65*512+128)*4+4))
  const c=central(one.table),d=central(two.table)
  assert(c[0]>0&&c[2]>0&&c.every((n,i)=>Math.abs(n-d[i])<=1))
  assert.deepEqual(g.index!.array,indices);assert.deepEqual(g.attributes.uv.array,uv)
  a.setExpression({blink:.6,lookX:3,lookY:-2})
  a.setExpression({blinkRight:.3})
  assert.deepEqual(one.act.toArray(),[.6,.3,1,-1])
  assert.deepEqual(two.act.toArray(),[0,0,0,0])
  a.setExpression({blink:NaN,lookX:0,lookY:0})
  assert.deepEqual(one.act.toArray(),[0,0,0,0])
  a.dispose();b.dispose()
})
test('portrait / Cen uses asymmetric lid traces, independent blinks and binocular gaze',()=>{
  const mesh=target(),{uv,position}=mesh.geometry.attributes
  const pins=[[2711.85,506.13,249.19,181.16],[3581.11,3557.17,777.92,175.41],
    [2751.12,505.62,259.35,329.86],[3592.25,3596.23,804.23,329.40]]
  pins.forEach(([u,v,x,y],i)=>{
    uv.setXY(i,u/4096,v/4096)
    position.setXYZ(i,.05-x/8000,1.65-y/8000,-.08)
  })
  assert.equal(portrait(target(),'cen'),undefined)
  assert.equal(portrait(mesh,'lin'),undefined)
  assert.equal(portrait(mesh,'qiao'),undefined)
  const face=portrait(mesh,'cen')
  assert(face)
  const {trace,table,act}=uniforms(mesh.material)
  assert.deepEqual(trace.toArray(),[290,767,12,.27])
  // Row zero stores upper and lower heights less a 100-unit offset.
  const centre=(x:number)=>Array.from(table.image.data!.slice(x*4,x*4+2),n=>n+100)
  assert.deepEqual(centre(128),[206,281])
  assert.deepEqual(centre(384),[194,274])
  assert.deepEqual(act.toArray(),[0,0,0,0])
  face.setExpression({blinkLeft:.8,blinkRight:.3,lookX:-.5,lookY:.3})
  assert.deepEqual(act.toArray(),[.8,.3,-.5,.3])
  face.dispose()
})
test('portrait / unrecognized UVs, other identities, no map and native shape keys stay untouched',()=>{
  const mesh=target()
  const hook=mesh.material.onBeforeCompile,key=mesh.material.customProgramCacheKey
  assert.equal(portrait(mesh,'qiao'),undefined)
  assert.equal(portrait(mesh,'other'),undefined)
  mesh.morphTargetInfluences=[0]
  assert.equal(portrait(mesh,'lin'),undefined)
  mesh.morphTargetInfluences=[]
  mesh.geometry.morphAttributes.position=[mesh.geometry.attributes.position]
  assert.equal(portrait(mesh,'lin'),undefined)
  delete mesh.geometry.morphAttributes.position
  mesh.material.map=null
  assert.equal(portrait(mesh,'lin'),undefined)
  assert.equal(mesh.material.onBeforeCompile,hook)
  assert.equal(mesh.material.customProgramCacheKey,key)
})
test('portrait / one shader owner, independent texture lifetime and complete hook restoration',()=>{
  const mesh=target(),m=mesh.material
  let hooks=0,freed=0,unexpected=0
  const hook=m.onBeforeCompile=()=>{hooks++},cache=m.customProgramCacheKey=()=>'app-material'
  m.map!.addEventListener('dispose',()=>{unexpected++})
  const handle=portrait(mesh,'lin')
  assert(handle)
  assert.equal(portrait(mesh,'lin'),undefined)
  assert.match(m.customProgramCacheKey(),/^app-material\|campus-portrait/)
  const {table}=uniforms(m)
  table.addEventListener('dispose',()=>{freed++})
  assert.equal(hooks,1)
  handle.dispose();handle.dispose()
  assert.equal(freed,1);assert.equal(unexpected,0)
  assert.equal(m.onBeforeCompile,hook);assert.equal(m.customProgramCacheKey,cache)
  portrait(mesh,'lin')!.dispose()
})

test('portrait / first-person head cut can be active on install and remains authoritative',()=>{
  const mesh=target(),g=mesh.geometry
  const first=eyeCut(mesh,new Uint8Array(g.attributes.position.count).fill(1))
  first(true)
  const indices=g.index,handle=portrait(mesh,'lin')
  assert(handle)
  handle.setExpression({blinkLeft:1,lookX:.45})
  assert.equal(g.drawRange.count,0)
  first(false)
  assert.equal(g.drawRange.count,6)
  first(true)
  handle.dispose()
  assert.equal(g.drawRange.count,0)
  assert.equal(g.index,indices)
})

test('portrait / missing faces, damaged landmarks and replaced UVs fall back without a material hook',()=>{
  for(const damage of ['indices','position','uv','missing']){
    const mesh=target(),g=mesh.geometry
    const hook=mesh.material.onBeforeCompile
    if(damage==='indices')g.setIndex([])
    if(damage==='position')g.attributes.position.setZ(1,NaN)
    if(damage==='uv')g.attributes.uv.array.fill(.5)
    if(damage==='missing')g.deleteAttribute('uv')
    assert.equal(portrait(mesh,'lin'),undefined)
    assert.equal(mesh.material.onBeforeCompile,hook)
  }
})

test('portrait / late gesture gaze and jaw follow the currently bound head, with no stale expression after reuse',()=>{
  const head=target(),bones=parts.map(()=>new Bone())
  let draws=0
  const hook=head.onBeforeRender=()=>{draws++}
  const face=portrait(head,'lin')!
  const {act,lips,jaw}=uniforms(head.material)
  const draw=()=>{(head.onBeforeRender as ()=>void)()}
  head.skeleton=new Skeleton(bones)
  face.setExpression({blink:.2,lookX:-.4,lookY:.06})
  const id=parts.indexOf('head')
  head.skeleton.bones[id].userData.expression=new Vector4(.42,-.8,.24,.74)
  draw()
  assert.deepEqual(act.toArray(),[.2,.2,-1,.3])
  assert.equal(lips.w,.42);assert.equal(jaw.value,.74)
  head.skeleton.bones[id]=new Bone()
  draw()
  assert.deepEqual(act.toArray(),[.2,.2,-.4,.06])
  assert.equal(lips.w,0);assert.equal(jaw.value,0)
  assert.equal(draws,2)
  face.dispose()
  assert.equal(head.onBeforeRender,hook)
  head.skeleton.dispose()
})

test('portrait / Qiao joins split normals only on the frontal surface without changing the master or wardrobe',async()=>{
  const {loadGarment}=await import('../scripts/inspection/fitting-room/model')
  const model=await loadGarment('qiao')
  const mesh=model.root.getObjectByName('head') as SkinnedMesh
  const g=mesh.geometry,p=g.getAttribute('position'),uv=g.getAttribute('uv'),n=g.getAttribute('normal')
  const texture=new Texture(),m=mesh.material as MeshStandardMaterial
  m.map=texture
  const before=Float32Array.from(n.array)
  const handle=portrait(mesh,'qiao')!
  assert(handle)
  const next=g.getAttribute('normal')
  assert.notEqual(next,n)
  let fixed=0,seams=0
  const pairs=new Map<string,number>()
  for(let i=0;i<p.count;i++){
    if(p.getZ(i)>-.05){
      assert.equal(next.getY(i),n.getY(i))
      continue
    }
    if(Math.abs(next.getZ(i)-n.getZ(i))>.05)fixed++
    if(p.getZ(i)>-.085||p.getY(i)<1.535||p.getY(i)>1.638||Math.abs(p.getX(i))>.048)continue
    const key=[p.getX(i),p.getY(i),p.getZ(i)].join(','),other=pairs.get(key)
    if(other!==undefined){
      assert(Math.hypot(next.getX(i)-next.getX(other),next.getY(i)-next.getY(other),next.getZ(i)-next.getZ(other))<1e-5)
      seams++
    }
    pairs.set(key,i)
  }
  assert(fixed>100&&seams>100,[fixed,seams].join(','))
  assert.equal(g.getAttribute('position'),p);assert.equal(g.getAttribute('uv'),uv)
  assert.deepEqual(n.array,before)
  handle.dispose();assert.equal(g.getAttribute('normal'),n)
  texture.dispose();model.dispose?.()
})
