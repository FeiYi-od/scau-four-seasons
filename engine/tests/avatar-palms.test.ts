// SPDX-License-Identifier: MIT
import test from 'node:test'
import {strict as assert} from 'node:assert'
import {Bone,BufferGeometry,Float32BufferAttribute,Matrix4,MeshStandardMaterial,Quaternion,
  Skeleton,SkinnedMesh,Vector3} from 'three'
import {parts,type Side} from '../src/view/avatar/model'
import {campusPalms} from '../src/view/avatar/palms'
import {eyeCut} from '../src/view/avatar/retarget'

const profile=(actor='lin')=>({fit:'campus-a1',actor,part:'body'})
const z=new Vector3(0,0,1)

// A small strip in a translated and rolled bind pose. The duplicated
// centre vertex represents two sides of a UV island. No production GLB.
function strip(side:Side='R'){
  const sign=side==='R'?1:-1
  const name='hand'+side
  const h=parts.indexOf(`hand${side}`),f=parts.indexOf(`fingers${side}`)
  const bind=new Matrix4().makeRotationZ(sign*.74).setPosition(.32*sign,.85,.08)
  const inverse=bind.clone().invert()
  const xyz:number[]=[],uv:number[]=[],indices:number[]=[]
  const depth=[.031,.052,.068,.083,.097,.114,.13,.147,.16,.174,.185]
  for(const [i,d] of depth.entries()){
    for(const across of [-.009,.009]){
      xyz.push(...new Vector3(-sign*.008,-d,.014+across).applyMatrix4(bind).toArray())
      uv.push(across<0?0:1,d)
    }
    const n=2*i
    if(i)indices.push(n-2,n-1,n,n,n-1,n+1)
  }
  const seam=12,copy=xyz.length/3,tip=copy-1
  xyz.push(...xyz.slice(3*seam,3*seam+3));uv.push(.32,.54)
  indices[indices.lastIndexOf(seam)]=copy
  const g=new BufferGeometry()
  g.setIndex(indices)
  g.setAttribute('position',new Float32BufferAttribute(xyz,3))
  g.setAttribute('uv',new Float32BufferAttribute(uv,2))
  g.computeVertexNormals()
  const list=Array.from({length:g.attributes.position.count})
  g.setAttribute('skinIndex',new Float32BufferAttribute(list.flatMap(()=>[h,0,0,0]),4))
  g.setAttribute('skinWeight',new Float32BufferAttribute(list.flatMap(()=>[1,0,0,0]),4))
  const bones=parts.map(()=>new Bone()),hand=bones[h],digits=bones[f],phone=bones[parts.indexOf('phone')]
  phone.visible=false
  const mesh=new SkinnedMesh(g,new MeshStandardMaterial())
  mesh.bind(new Skeleton(bones,parts.map((_,i)=>i===h?inverse:new Matrix4())),new Matrix4())
  function pose(angle:number,raise=0){
    hand.rotation.set(raise,.26,-.07)
    digits.quaternion.copy(hand.quaternion).multiply(new Quaternion().setFromAxisAngle(z,-sign*angle))
  }
  const sample=()=>{
    Reflect.apply(mesh.onBeforeRender,mesh,[])
    return [...mesh.morphTargetInfluences!]
  }
  function local(index:number){
    // Read morph displacements before skinning in the original wrist frame.
    const p=new Vector3().fromBufferAttribute(g.attributes.position,index)
    for(const [i,target] of g.morphAttributes.position!.entries()){
      p.addScaledVector(new Vector3().fromBufferAttribute(target,index),mesh.morphTargetInfluences![i])
    }
    return p.applyMatrix4(inverse)
  }
  return {mesh,g,name,pose,sample,local,hand,digits,phone,sign,tip,seam,copy}
}

test('campus palms / each hand curls toward its palm, releases for wave and keeps cuff and UV seams fixed',()=>{
  for(const actor of ['lin','qiao','cen'])for(const side of ['R','L'] as const){
    const {mesh,g,name,pose,sample,local,sign,tip,seam,copy}=strip(side)
    const saved=Object.values(g.attributes).map(a=>a.array.slice()),triangles=g.index!.array.slice()
    const material=mesh.material
    campusPalms(mesh,profile(actor),name)
    assert(g.morphTargetsRelative)
    assert.equal(g.morphAttributes.position?.length,side==='L'?7:6)
    for(const a of [...g.morphAttributes.position!,...g.morphAttributes.normal!]){
      assert(a.array.every(Number.isFinite))
      assert.deepEqual(Array.from(a.array.slice(0,6)),[0,0,0,0,0,0])
    }
    const open=local(tip)
    pose(.107)
    const idle=sample(),rest=local(tip)
    assert.equal(idle[0],1)
    assert((open.x-rest.x)*sign>.011)
    pose(.81);sample()
    const closed=local(tip)
    assert(closed.y>rest.y+.045)
    assert((rest.x-closed.x)*sign>.004)
    assert(local(seam).distanceTo(local(copy))<1e-7)
    pose(.255,2.96)
    assert(sample().every(v=>v===0))
    assert(local(tip).distanceTo(open)<1e-8)
    assert.equal(mesh.material,material)
    assert.deepEqual(Object.values(g.attributes).map(a=>a.array),saved)
    assert.deepEqual(g.index!.array,triangles)
  }
})

test('campus palms / sample late clips and shadows on the current rig, without changing first-person cuts',()=>{
  const {mesh,g,name,hand,digits,sample,pose}=strip()
  const first=eyeCut(mesh,new Uint8Array(g.attributes.position.count).fill(1))
  first(true)
  let visits=0
  mesh.onBeforeRender=()=>{visits++}
  campusPalms(mesh,profile(),name)
  const m=mesh.morphTargetInfluences
  campusPalms(mesh,profile(),name)
  assert.equal(mesh.morphTargetInfluences,m)
  let last=0
  for(let i=0;i<=200;i++){
    pose(i*.0045)
    const q=digits.quaternion.clone(),w=sample()
    assert(digits.quaternion.equals(q))
    assert(w.every(x=>x>=0&&x<=1))
    assert(w.reduce((a,b)=>a+b,0)<=1+1e-8)
    const amount=w[0]+2*w[1]+3*w[2]
    assert(amount>=last-1e-8&&amount-last<.065)
    last=amount
  }
  assert.equal(visits,201)
  assert.equal(g.drawRange.count,0)
  pose(.107)
  Reflect.apply(mesh.onBeforeShadow,mesh,[])
  assert.equal(m![0],1)
  assert.equal(g.drawRange.count,g.index!.count)
  Reflect.apply(mesh.onAfterShadow,mesh,[])
  assert.equal(g.drawRange.count,0)
  const live=new Bone()
  live.quaternion.copy(hand.quaternion).multiply(new Quaternion().setFromAxisAngle(z,-.81))
  mesh.skeleton.bones[parts.indexOf('fingersR')]=live
  assert.equal(sample()[2],1)
})

test('campus palms / left pads approach the handset continuously before it leaves the pocket',()=>{
  const {mesh,name,hand,phone,pose,sample}=strip('L')
  campusPalms(mesh,profile('cen'),name)
  pose(.06)
  phone.add(new Bone())
  phone.quaternion.copy(hand.quaternion).multiply(new Quaternion(-.6554,.2257,-.6074,.388).normalize())
  const other=strip('L')
  campusPalms(other.mesh,profile(),other.name)
  let last=0
  for(let i=0;i<=60;i++){
    phone.position.set(.0344,-.1121,.0082+.002*(60-i)).applyQuaternion(hand.quaternion).add(hand.position)
    const w=sample()[3]
    assert(w>=last&&w-last<.04)
    last=w
  }
  assert.equal(last,1)
  phone.visible=true
  assert.equal(sample()[3],1)
  assert.equal(other.sample()[3],0)
  phone.quaternion.copy(hand.quaternion)
  assert.equal(sample()[3],0)
})

test('campus palms / reject unrelated bodies, outer layers, wrong scale and artist-defined shapes',()=>{
  const {name,mesh,g}=strip()
  const handle=mesh.onBeforeRender
  campusPalms(mesh,undefined,name)
  campusPalms(mesh,profile('unknown'),name)
  campusPalms(mesh,{...profile(),fit:'other'},name)
  campusPalms(mesh,{...profile(),part:'outer'},name)
  campusPalms(mesh,profile(),'head')
  campusPalms(mesh,profile(),'handL')
  assert.equal(g.morphAttributes.position,undefined)
  const native=[g.attributes.position]
  g.morphAttributes.position=native
  campusPalms(mesh,profile(),name)
  assert.equal(g.morphAttributes.position,native)
  delete g.morphAttributes.position
  g.scale(5,5,5)
  campusPalms(mesh,profile(),name)
  assert.equal(mesh.onBeforeRender,handle)
  assert.equal(g.morphAttributes.position,undefined)
})

test('campus palms / rig gestures keep a free index, open the thumb and preserve handset contact',()=>{
  for(const side of ['L','R'] as const){
    const {mesh,name,pose,sample,local,tip,seam,copy,digits,phone,hand}=strip(side)
    campusPalms(mesh,profile(),name)
    const slots=mesh.morphTargetDictionary!
    const point=slots.palm_point,wave=slots.palm_wave,lead=slots.palm_lead
    pose(.11)
    const idle=sample(),start=local(tip),cuff=local(0)
    let prev=start
    for(let i=0;i<=60;i++){
      digits.userData.point=i/60
      const w=sample(),now=local(tip)
      assert(w.every(v=>Number.isFinite(v)&&v>=0&&v<=1))
      assert(Math.abs(w.reduce((a,b)=>a+b,0)-1)<1e-6)
      assert(now.distanceTo(prev)<.009)
      assert(local(0).distanceTo(cuff)<1e-7)
      assert(local(seam).distanceTo(local(copy))<1e-7)
      if(i===30)assert.equal(w[lead],1)
      prev=now
    }
    assert.equal(sample()[point],1)
    assert(local(tip).y>start.y+.04)
    digits.userData.point=0
    digits.userData.wave=1
    Reflect.apply(mesh.onBeforeShadow,mesh,[])
    assert.equal(mesh.morphTargetInfluences![wave],1)
    digits.userData.wave=0
    assert.deepEqual(sample(),idle)
    if(side==='L'){
      digits.userData.point=1
      phone.add(new Bone())
      phone.quaternion.copy(hand.quaternion).multiply(new Quaternion(-.6554,.2257,-.6074,.388).normalize())
      phone.position.set(.0344,-.1121,.0082).applyQuaternion(hand.quaternion).add(hand.position)
      const held=sample()
      assert.equal(held[3],1)
      assert.equal(held[point],0)
    }
  }
})
