// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Group,Mesh,SkinnedMesh,Vector3} from 'three'
import {basePortrait,campusKits,type Portrait} from '../src/content/portrait'
import {createAvatar,type AvatarFrame} from '../src/view/avatar'
import {studentPattern} from '../src/view/playerPortrait'
import {readCage} from '../src/view/atelier/cage'
import {neckline} from '../src/view/atelier/join'

const bytes=(name:string)=>Uint8Array.from(gunzipSync(readFileSync('public/models/'+name+'.bin.gz'))).buffer
const body=bytes('player'),cage=readCage(bytes('atelier'))
const shape:Portrait={...basePortrait('qiao'),height:176,bodyFrame:0,headSize:1.15,build:.84,
  shoulders:-1,shoulderSlope:1,scapula:1,style:'twintail',attire:'sprig'}
const standing:AvatarFrame={dt:1/60,time:4,action:'free',grounded:true,vertical:0,speed:0,strafe:0,
  pitch:0,charge:0,release:0,steer:0,carry:null,held:null,ride:null}
const saddle:AvatarFrame={...standing,action:'ride',speed:4,ride:{seat:[0,.76,0],
  leftGrip:[-.292,1.068,-.45],rightGrip:[.292,1.068,-.45],
  leftRest:[-.108,.269,-.417],rightRest:[.108,.269,-.417]}}

test('student / wardrobe, eye, shadow, mask and imported costumes never double the portrait',t=>{
  const a=createAvatar(body),skin=a.rig.hip.parent as SkinnedMesh
  t.after(()=>a.dispose())
  const source=studentPattern(a).rig.hip.parent as SkinnedMesh
  const g=skin.geometry,inverse=skin.skeleton.boneInverses
  a.firstPerson(true)
  const eye=g.drawRange.count
  a.setPortrait(cage,shape)
  const head=a.root.getObjectByName('atelier-face') as SkinnedMesh
  const hair=a.root.getObjectByName('atelier-hair') as Mesh
  assert.equal(head.skeleton,skin.skeleton)
  assert.equal(source.geometry,g)
  assert.equal(source.skeleton.boneInverses,inverse)
  assert.notEqual(skin.skeleton.boneInverses,inverse)
  assert.equal(g.morphAttributes.position,undefined)
  const layer=skin.geometry
  let released=0
  for(const mesh of [layer,head.geometry,hair.geometry])mesh.addEventListener('dispose',()=>released++)
  for(const kit of campusKits){
    a.setOutfit(kit);a.setModel('human')
    a.setPortrait(cage,{...shape,attire:kit})
    a.update(standing);a.firstPerson(true)
    assert.equal(a.root.getObjectByName('atelier-face'),head)
    assert.equal(a.root.getObjectByName('atelier-hair'),hair)
    for(const mesh of [skin,head,hair]){
      const normal=mesh===skin?neckline(layer).count:mesh.geometry.index!.count
      const first=mesh===skin?eye:0
      assert.equal(mesh.geometry.drawRange.count,first)
      ;(mesh.onBeforeShadow as ()=>void)()
      assert.equal(mesh.geometry.drawRange.count,normal)
      ;(mesh.onAfterShadow as ()=>void)()
      assert.equal(mesh.geometry.drawRange.count,first)
    }
    a.firstPerson(false)
    assert.equal(skin.geometry.drawRange.count,neckline(layer).count)
    assert.ok(head.visible&&hair.visible&&hair.geometry.drawRange.count>0)
    for(const kit of ['team-cap','court-band','storm-hood'])assert.ok(!a.root.getObjectByName(kit)?.visible)
  }
  a.setMask(true);assert.ok(!head.visible&&!hair.visible)
  a.setMask(false);assert.ok(head.visible&&hair.visible)
  assert.equal(released,0)
  const other=new Group()
  a.mountModel({root:other,kind:'rigid',title:'test'})
  a.setModel('custom')
  assert.ok(other.visible&&!a.root.getObjectByName('atelier-face'))
  assert.equal(released,3)
  a.setModel('kite')
  assert.ok(!other.visible&&!a.root.getObjectByName('atelier-face'))
  a.setModel('human')
  assert.ok(a.root.getObjectByName('atelier-face')?.visible)
  a.setPortrait(cage)
  assert.ok(!a.root.getObjectByName('atelier-face'))
  assert.equal(skin.geometry,g)
  assert.equal(skin.skeleton.boneInverses,inverse)
  assert.equal(skin.geometry.drawRange.count,g.index!.count)
  assert.equal(skin.morphTargetInfluences,undefined)
})

test('student / fitted body keeps crown, sole, phone and two-handed contacts at their physical scale',t=>{
  const a=createAvatar(body),b=createAvatar(body)
  t.after(()=>{a.dispose();b.dispose()})
  const A=a.rig.hip.parent as SkinnedMesh,B=b.rig.hip.parent as SkinnedMesh
  const {position,sleeve}=A.geometry.attributes,p=new Vector3(),q=new Vector3()
  const pads:number[]=[]
  for(let i=0;i<position.count;i++)if(sleeve.getX(i)>.95&&position.getY(i)<.88)pads.push(i)
  assert.ok(pads.length>300)
  const poses:AvatarFrame[]=[saddle,
    {...standing,action:'carry',carry:[.235,1.07,-.46],held:{round:true,halfWidth:.122,mass:.61}},
    {...standing,action:'carry',carry:[0,1.005,-.59],held:{round:false,halfWidth:.305,halfHeight:.243,halfDepth:.22,mass:4}},
    {...standing,action:'phone',handset:1,speed:1.46},
    {...standing,badminton:{tick:15,serving:true}}]
  for(const u of [0,.5,1]){
    b.setPortrait(cage,{...shape,headSize:1.15-.27*u,bodyFrame:u,build:.84+.3*u,shoulders:2*u-1})
    const head=b.root.getObjectByName('atelier-face') as SkinnedMesh
    const pos=head.geometry.getAttribute('position')
    let crown=0
    for(let i=0;i<pos.count;i++)crown=Math.max(crown,pos.getY(i))
    assert.ok(Math.abs(crown-1.76)<.0005)
    for(const f of poses){
      for(let i=0;i<35;i++){
        const tick={...f,time:4+i/60}
        a.update(tick);b.update(tick)
      }
      a.root.updateMatrixWorld(true);b.root.updateMatrixWorld(true)
      assert.deepEqual(b.root.scale.toArray(),[1,1,1])
      for(const key of ['phone','head','footL','footR','handL','handR'] as const){
        if(f.handset&&key==='handR')continue
        assert.ok(a.rig[key].getWorldPosition(p).distanceTo(b.rig[key].getWorldPosition(q))<1e-6,key)
      }
      for(const i of pads){
        if(f.handset&&position.getX(i)>0)continue
        assert.ok(A.getVertexPosition(i,p).distanceTo(B.getVertexPosition(i,q))<1e-6,'displaced hand pad '+i)
      }
      const rim=neckline(B.geometry).indices
      for(const [j,k] of rim.entries())assert.ok(B.getVertexPosition(k,p).distanceTo(head.getVertexPosition(cage.tag.length+j,q))<1e-6)
    }
  }
})

test('wardrobe / a cap follows the fitted head, yields to a helmet and respects eye and shadow passes',t=>{
  const a=createAvatar(body)
  t.after(()=>a.dispose())
  a.setPortrait(cage,shape)
  a.setOutfit('varsity',{headwear:'cap',headColor:'pine'})
  a.update(standing)
  const cap=a.root.getObjectByName('headwear.cap') as Mesh
  const hair=a.root.getObjectByName('atelier-hair') as Mesh
  assert.ok(cap.visible)
  assert.equal(cap.parent,a.rig.head)
  assert.equal(hair.morphTargetInfluences?.[1],1)
  assert.ok(!a.root.getObjectByName('team-cap')?.visible)
  const geometry=cap.geometry
  let retired=0
  geometry.addEventListener('dispose',()=>retired++)
  a.setOutfit('court',{headwear:'cap',headColor:'pine',bottom:'pearl',shoes:'ink'})
  assert.equal(a.root.getObjectByName('headwear.cap'),cap)
  assert.equal(retired,0)
  a.firstPerson(true)
  assert.equal(geometry.drawRange.count,0)
  ;(cap.onBeforeShadow as ()=>void)()
  assert.ok(geometry.drawRange.count>0)
  ;(cap.onAfterShadow as ()=>void)()
  assert.equal(geometry.drawRange.count,0)
  a.firstPerson(false)
  a.setMask(true)
  assert.equal(cap.visible,false)
  a.setMask(false)
  a.update(saddle)
  assert.equal(cap.visible,false)
  assert.equal(hair.morphTargetInfluences?.[1],0)
  a.update(standing)
  assert.ok(cap.visible)
  assert.equal(hair.morphTargetInfluences?.[1],1)
  const large=cap.scale.x
  a.setPortrait(cage,{...shape,style:'bob',headSize:.88})
  assert.ok(cap.scale.x<large)
  a.setOutfit('court',{headwear:'none'})
  assert.equal(retired,1)
  assert.equal(a.root.getObjectByName('headwear.cap'),undefined)
  assert.equal((a.root.getObjectByName('atelier-hair') as Mesh).morphTargetInfluences?.[1],0)
})

test('wardrobe / asymmetric hair is sampled at each temple, without scaling the face or adding a second pin',t=>{
  const a=createAvatar(body)
  t.after(()=>a.dispose())
  for(const style of ['bob','twintail','knot','sweep','crop'] as const){
    a.setPortrait(cage,{...shape,style})
    const hair=a.root.getObjectByName('atelier-hair') as Mesh
    for(const headwear of ['clip','flower','bow'] as const){
      a.setOutfit('home',{headwear,pinSide:'right'})
      const pin=a.root.getObjectByName('headwear.'+headwear) as Mesh
      assert.ok(pin.position.x>.03)
      a.setOutfit('home',{headwear,pinSide:'left'})
      assert.ok(pin.position.x<-.03)
      assert.equal(pin,a.root.getObjectByName('headwear.'+headwear))
      assert.equal(pin.parent?.children.filter(x=>x.name.startsWith('headwear.')).length,1)
      assert.equal(hair.morphTargetInfluences?.[1],0)
      let gap=Infinity
      const pts=hair.geometry.getAttribute('position'),v=new Vector3()
      for(let i=0;i<pts.count;i++)gap=Math.min(gap,v.fromBufferAttribute(pts,i).applyMatrix4(hair.matrix).distanceTo(pin.position))
      assert.ok(gap<.002,style+' / '+headwear+' floats '+gap+' m from the hair')
    }
  }
})
