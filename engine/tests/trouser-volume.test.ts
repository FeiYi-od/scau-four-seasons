// SPDX-License-Identifier: MIT
import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {SkinnedMesh,Vector3} from 'three'
import {createAvatar} from '../src/view/avatar'
import {anatomy,type BodyRig} from '../src/view/avatar/identity'
import {parts,type Side} from '../src/view/avatar/model'
import {loadGarment} from '../scripts/inspection/fitting-room/model'

const bytes=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer

function bend(rig:BodyRig,side:Side,degrees:number){
  const thigh=rig[`thigh${side}`],knee=rig[`knee${side}`],shin=rig[`shin${side}`]
  thigh.position.set(side==='L'?-.089:.089,anatomy.hip,0)
  const half=degrees*Math.PI/360
  thigh.rotation.set(half,0,0)
  knee.rotation.set(0,0,0)
  knee.position.set(0,-anatomy.thigh,0).applyQuaternion(thigh.quaternion).add(thigh.position)
  shin.position.copy(knee.position)
  shin.rotation.set(-half,0,0)
}

// Intersect the actual triangle edges with a plane perpendicular to the
// current bone. Restrict the edges to this half of the leg so the opposite
// side of a deeply folded knee cannot count as extra thickness.
function sections(mesh:SkinnedMesh,rig:BodyRig,side:Side,fromHip=false){
  const {position:p}=mesh.geometry.attributes,index=mesh.geometry.index!
  const bind=mesh.skeleton.boneInverses[parts.indexOf(fromHip?`thigh${side}`:`knee${side}`)]
  const rest=new Map<number,Vector3>(),points=new Map<number,Vector3>()
  for(let i=0;i<p.count;i++){
    if((p.getX(i)<0)!==(side==='L'))continue
    const local=new Vector3().fromBufferAttribute(p,i).applyMatrix4(bind)
    if(Math.abs(local.y)>.29||Math.abs(local.x)>(fromHip?.14:.115))continue
    rest.set(i,local)
    points.set(i,new Vector3())
  }
  const edges:[number,number][]=[]
  for(let k=0;k<index.count;k++){
    const i=index.getX(k),j=index.getX(k%3===2?k-2:k+1)
    if(rest.has(i)&&rest.has(j))edges.push([i,j])
  }
  const pivot=fromHip?rig[`thigh${side}`]:rig[`knee${side}`]
  return (d:number)=>{
    const bone=fromHip||d===0?pivot:d>0?rig[`thigh${side}`]:rig[`shin${side}`]
    const rotation=bone.quaternion.clone().invert()
    for(const [i,v] of points)mesh.getVertexPosition(i,v).sub(pivot.position).applyQuaternion(rotation)
    let front=Infinity,rear=-Infinity,left=Infinity,right=-Infinity
    for(const [i,j] of edges){
      const y=rest.get(i)!.y,z=rest.get(j)!.y
      if(d===0?Math.max(Math.abs(y),Math.abs(z))>.13:Math.min(y*Math.sign(d),z*Math.sign(d))<-.018)continue
      const a=points.get(i)!,b=points.get(j)!
      if((a.y>d)===(b.y>d))continue
      const t=(d-a.y)/(b.y-a.y),depth=a.z+(b.z-a.z)*t,width=a.x+(b.x-a.x)*t
      front=Math.min(front,depth);rear=Math.max(rear,depth)
      left=Math.min(left,width);right=Math.max(right,width)
    }
    assert(rear>front&&right>left)
    return {depth:rear-front,width:right-left}
  }
}

test('trousers / the front hip crease keeps its depth as the leg folds under the waist',t=>{
  const a=createAvatar(bytes),rig=a.rig,skin=rig.hip.parent
  t.after(()=>a.dispose())
  assert(skin instanceof SkinnedMesh)
  const measure=sections(skin,rig,'R',true)
  rig.hip.position.y=anatomy.hip
  const sample=(angle:number,low:number)=>{
    rig.hip.userData.crouch=low
    bend(rig,'L',angle)
    bend(rig,'R',angle)
    a.root.updateMatrixWorld(true)
    ;(skin.onBeforeRender as ()=>void)()
    return [-.10,-.12,-.14,-.16].map(d=>measure(d).depth)
  }
  const rest=sample(0,0)
  const folded=sample(110,1)
  const seated=sample(110,0)
  // At 10 cm a symmetric bend also intersects the waistband. Use the
  // first unoccluded leg slice to compare against the uncorrected pose.
  assert(folded[0]>=seated[0]&&folded[1]>seated[1]+.024)
  for(const [i,depth] of folded.entries())assert(depth>.89*rest[i]&&depth<1.1*rest[i])
  assert.deepEqual(sample(0,0),rest)
})

for(const id of ['player','cen','lin','qiao']){
  test('trousers / '+id+' holds its section through a stride, sprint, crouch and recovery',async t=>{
    const avatar=createAvatar(bytes),rig=avatar.rig
    t.after(()=>avatar.dispose())
    const garment=id==='player'?undefined:await loadGarment(id)
    if(garment){avatar.mountModel(garment);avatar.setModel('custom')}
    const skin=garment?garment.root.getObjectByName('lower'):rig.hip.parent
    assert(skin instanceof SkinnedMesh)
    const source=skin.geometry.attributes.position.array.slice()
    rig.hip.position.y=anatomy.hip
    const sample=(angle:number,side:Side,shadow=false)=>{
      bend(rig,side,angle)
      bend(rig,side==='L'?'R':'L',13)
      avatar.root.updateMatrixWorld(true)
      if(shadow){
        ;(skin.onBeforeShadow as ()=>void)()
        ;(skin.onAfterShadow as ()=>void)()
      }else (skin.onBeforeRender as ()=>void)()
    }
    for(const side of ['L','R'] as const){
      const measure=sections(skin,rig,side)
      const planes=[-.16,-.12,-.08,-.06,0,.06,.08,.12,.16]
      sample(13,side)
      const baseline=planes.map(measure)
      const weights:number[]=skin.morphTargetInfluences!
      // A twist about the straight leg's long axis is not knee flexion.
      rig[`shin${side}`].rotateY(Math.PI*.61)
      ;(skin.onBeforeRender as ()=>void)()
      assert.equal(weights[skin.morphTargetDictionary!['kneeFold'+side]],0)
      for(const angle of [50,75,90,111,118,134,90,13]){
        sample(angle,side,angle===118)
        assert.equal(skin.morphTargetInfluences,weights)
        assert.equal(weights[skin.morphTargetDictionary![side==='R'?'kneeFoldL':'kneeFoldR']],0)
        for(const [i,d] of planes.entries()){
          const p=measure(d),depth=p.depth/baseline[i].depth,width=p.width/baseline[i].width
          const min=id==='player'?(angle>120?.91:.94):(angle>120?.84:.89)
          assert(depth>min&&depth<(id==='player'?1.10:1.19)&&width>.89&&width<1.16,
            `${side} ${angle} deg at ${d} m: depth ${depth}, width ${width}`)
          if(angle===13)assert.deepEqual(p,baseline[i])
        }
      }
    }
    assert.deepEqual(skin.geometry.attributes.position.array,source)
  })
}
