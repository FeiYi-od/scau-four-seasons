// SPDX-License-Identifier: MIT
import {rackEntities} from './fixtures/rack'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {Matrix4,Mesh,Scene,SkinnedMesh,Vector3} from 'three'
import type {Vec} from '../src/content/schema'
import {DT} from '../src/kernel/protocol'
import {badmintonStart,createBadminton,stepBadminton,swingBadminton} from '../src/systems/badminton'
import {frameRig} from '../src/view/atelier/frameRig'
import {frameMorph,frameOffset} from '../src/view/atelier/figure'
import {basePortrait} from '../src/content/portrait'
import {proportion} from '../src/view/atelier/surface'
import {createAvatar} from '../src/view/avatar'
import {badmintonPose} from '../src/view/avatar/badminton'
import {makeHuman} from '../src/view/avatar/human'
import {ParticipantView,type Participant} from '../src/view/participants'
import {ResidentView} from '../src/view/residents'

const model=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer
const sides=['L','R'] as const
const at=(m:Matrix4)=>new Vector3().setFromMatrixPosition(m)
function jointOffset(sign:number,name:string){
  const v=new Vector3()
  if(name==='arm'||name==='shoulder')return frameOffset(sign*.192,1.365,.052,v)
  if(name==='elbow'||name==='sleeve')return frameOffset(sign*.251,1.105,.072,v)
  return frameOffset(sign*.293,.905,.028,v)
}

test('body frame / move the actual export centres and restore the original bind, including explicit rest resets',()=>{
  const body=makeHuman(model),skin=body.rig.hip.parent as SkinnedMesh,sk=skin.skeleton
  const original=sk.boneInverses,saved=original.map(m=>m.clone()),setup=frameRig(skin)
  const centre=(name:string)=>at(sk.boneInverses[sk.bones.findIndex(b=>b.name===name)].clone().invert())
  try{
    sk.pose()
    for(const frame of [1,.5,0,.33,0,1]){
      setup.fit(frame)
      for(const k of sides){
        const sign=k==='L'?-1:1
        const hand=centre('hand'+k),knuckle=centre('fingers'+k),tip=centre('tips'+k)
        const scale=1-.10*(1-frame)
        assert.ok(Math.abs(hand.distanceTo(knuckle)-.081*scale)<1e-8)
        assert.ok(Math.abs(knuckle.distanceTo(tip)-.033*scale)<1e-8)
        const shift=hand.distanceTo(new Vector3(sign*.293,.905,.028))
        assert.ok(Math.abs(shift-.019*(1-frame))<1e-8)
        for(const [name,x] of [['shoulder',.192],['arm',.192],['elbow',.251],['sleeve',.251],['wrist',.293],['hand',.293]] as const){
          const delta=jointOffset(sign,name)
          const expected=sign*x+delta.x*(1-frame)
          assert.ok(Math.abs(centre(name+k).x-expected)<1e-10,name+k)
          if(name==='arm')assert.ok(-sign*delta.x>.018&&-sign*delta.x<.034)
          if(name==='elbow')assert.ok(-sign*delta.x>=0&&-sign*delta.x<.015)
        }
      }
      for(const reset of [false,true]){
        if(reset)sk.pose()
        setup.pose()
        body.root.updateMatrixWorld(true)
        for(const [i,bone] of sk.bones.entries()){
          const m=bone.matrix.clone().multiply(sk.boneInverses[i])
          for(let j=0;j<16;j++)assert.ok(Math.abs(m.elements[j]-(j%5===0?1:0))<1e-8,bone.name)
          assert.ok(saved[i].equals(original[i]),'shared bind was mutated')
        }
      }
    }
    setup.fit(0)
    const aliases=original.map(m=>original.indexOf(m))
    assert.deepEqual(sk.boneInverses.map(m=>sk.boneInverses.indexOf(m)),aliases)
    setup.dispose()
    assert.equal(sk.boneInverses,original)
    assert.ok(sk.bones.every(b=>b.matrixAutoUpdate))
  }finally{setup.dispose();body.dispose()}
})

/** Record the unmodified IK result. The new joint origin must move with
 * the chest, while the end of each segment meets the next joint. The
 * free palm follows the forearm, a loaded wrist must keep its socket. */
function checkFrame(skin:SkinnedMesh,adapt:ReturnType<typeof frameRig>,frame:number,left=0,right=left){
  const sk=skin.skeleton,byName=(name:string)=>sk.getBoneByName(name)!
  const source=sk.bones.map(b=>new Matrix4().compose(b.position,b.quaternion,b.scale))
  const raw=(name:string)=>source[sk.bones.indexOf(byName(name))]
  const chest=byName('thorax').quaternion
  adapt.fit(frame)
  adapt.pose(left,right)
  skin.updateMatrixWorld(true)
  for(const [i,b] of sk.bones.entries()){
    assert.ok(new Matrix4().compose(b.position,b.quaternion,b.scale).equals(source[i]),'motion changed '+b.name)
    if(!b.name.endsWith('L')&&!b.name.endsWith('R'))assert.ok(b.matrix.equals(source[i]),'core drift '+b.name)
  }
  for(const k of sides){
    const sign=k==='L'?-1:1
    for(const name of ['shoulder','arm','elbow','sleeve']){
      const b=byName(name+k),delta=jointOffset(sign,name).applyQuaternion(chest)
      const expected=at(raw(name+k)).addScaledVector(delta,1-frame)
      assert.ok(at(b.matrix).distanceTo(expected)<1e-9,'centre '+name+k)
    }
    const contact=k==='L'?left:right
    const wrist=at(raw('hand'+k)),toward=at(raw('sleeve'+k)).sub(wrist)
    const free=(1-contact)*(1-frame),pull=toward.setLength(.019*free)
    for(const name of ['wrist','hand','fingers','tips','thumb','thumbPad','indexPad']){
      const start=at(raw(name+k))
      const expected=start.lerp(wrist,.10*free).add(pull)
      assert.ok(at(byName(name+k).matrix).distanceTo(expected)<1e-8,'contact '+name+k)
    }
    for(const [name,next,len] of [['arm','sleeve',.279],['sleeve','hand',.246]] as const){
      const end=new Vector3(0,-len,0)
      const before=end.clone().applyMatrix4(raw(name+k)).distanceTo(at(raw(next+k)))
      const after=end.applyMatrix4(byName(name+k).matrix).distanceTo(at(byName(next+k).matrix))
      assert.ok(after<=before*1.08+1e-8,'disconnected '+name+k)
    }
  }
  const previous=sk.bones.map(b=>b.matrix.clone())
  adapt.pose(left,right)
  skin.updateMatrixWorld(true)
  for(const [i,b] of sk.bones.entries())assert.ok(previous[i].equals(b.matrix),'repeated frame '+b.name)
}

test('body frame / conversation, turning, running, low aim and two-handed reload use independent skeletons',()=>{
  const player=makeHuman(model),scene=new Scene()
  const fixed=new ResidentView(scene,player,true,[{id:'local',p:[1,0,0],yaw:0,outfit:'trail'}])
  const dynamic=new ParticipantView(scene,player,true,undefined,undefined,rackEntities)
  const options:Participant={id:'field',toy:'kit.wave',outfit:'court',team:'amber',
    p:[0,0,0],yaw:0,pitch:.1,velocity:[0,0,0]}
  let a:ReturnType<typeof frameRig>|undefined,b:ReturnType<typeof frameRig>|undefined
  try{
    for(let i=0;i<108;i++){
      const phase=i/107,yaw=Math.sin(phase*Math.PI*2)
      const eye:Vec=[yaw*1.6,1.6,-1.3]
      fixed.update(eye,i,DT,'local',undefined,0)
      dynamic.update(eye,i,DT,[{...options,yaw,pitch:-.25*yaw,stride:i*.22,
        velocity:i<36?[.7,0,-3.7]:[0,0,0],focus:i<36?0:1,crouch:i>=48?.95:0,reload:i>72?(i-72)/36:undefined}])
      const resident=scene.getObjectByName('resident-skin') as SkinnedMesh
      const participant=scene.getObjectByName('participant-skin') as SkinnedMesh
      a??=frameRig(resident);b??=frameRig(participant)
      checkFrame(resident,a,.34)
      checkFrame(participant,b,0,i>72?1-(i-72)/36:1,1)
    }
  }finally{a?.dispose();b?.dispose();fixed.dispose();dynamic.dispose();player.dispose()}
})

test('body frame / serving, swinging and recovering pin both primary wrists and precise index contacts on the actual grip',()=>{
  const human=createAvatar(model),skin=human.rig.hip.parent as SkinnedMesh
  const fit=frameRig(skin),{position:p,sleeve}=skin.geometry.attributes,ids:number[]=[]
  for(let i=0;i<p.count;i++)if(p.getY(i)<.88&&sleeve.getX(i)>.95)ids.push(i)
  assert.ok(ids.length>300)
  const pads=ids.filter(i=>{
    const {skinIndex,skinWeight}=skin.geometry.attributes
    for(let j=0;j<4;j++){
      const joint=skin.skeleton.bones[skinIndex.getComponent(i,j)]
      if(joint.name.startsWith('indexPad')&&skinWeight.getComponent(i,j)>.9999)return true
    }
    return false
  })
  assert.ok(pads.length>5)
  const [shape]=frameMorph(skin.geometry)
  skin.geometry.morphTargetsRelative=true
  skin.geometry.morphAttributes.position=[shape]
  skin.updateMorphTargets()
  const centre:Vec=[13,1.73,-34]
  const game=createBadminton(centre,0),actor={...badmintonStart(centre),v:[0,0,0] as Vec}
  const hits:string[]=[],v=new Vector3()
  try{
    human.root.rotation.y=actor.yaw
    human.root.position.fromArray(actor.p)
    for(let t=0;t<500&&game.phase!=='point';t++){
      if(t===26)swingBadminton(game,actor,t,'clear')
      else if(game.ready&&game.phase==='flight')swingBadminton(game,actor,t,'smash')
      const events=stepBadminton(game,actor,t)
      human.update({dt:DT,time:t*DT,action:'free',badminton:badmintonPose(game,'player',t),yaw:actor.yaw,
        speed:0,strafe:0,grounded:true,vertical:0,charge:0,release:0,steer:0,pitch:actor.pitch,carry:null,ride:null,held:null})
      const hit=events.find(e=>e.type==='badminton.hit'&&e.side==='player')
      if(hit?.type==='badminton.hit'&&hit.shot)hits.push(hit.shot)
      if(!hit&&t%16!==0){fit.pose(1);continue}
      fit.fit()
      skin.morphTargetInfluences![0]=0
      human.root.updateMatrixWorld(true)
      const reference=pads.map(i=>skin.getVertexPosition(i,new Vector3()))
      skin.morphTargetInfluences![0]=1
      checkFrame(skin,fit,0,1)
      for(const [k,i] of pads.entries())assert.ok(skin.getVertexPosition(i,v).distanceTo(reference[k])<.00001,'loaded pad '+i)
    }
    assert.deepEqual(hits.slice(0,2),['clear','smash'])
  }finally{fit.dispose();human.dispose()}
})

test('body frame / free digits shrink about the wrist and contact is continuous for short and tall actors',()=>{
  const human=createAvatar(model),skin=human.rig.hip.parent as SkinnedMesh
  const fit=frameRig(skin),g=skin.geometry,{position,sleeve}=g.attributes
  const [shape]=frameMorph(g),ids:number[]=[]
  g.morphTargetsRelative=true;g.morphAttributes.position=[shape];skin.updateMorphTargets()
  for(let i=0;i<position.count;i++)if(position.getY(i)<.857&&sleeve.getX(i)>.95)ids.push(i)
  assert.ok(ids.length>300)
  try{
    human.update({dt:DT,time:1.84,action:'free',speed:1.44,strafe:.45,grounded:true,vertical:0,looking:-.91,
      charge:0,release:0,steer:0,pitch:.18,carry:null,ride:null,held:null})
    const v=new Vector3()
    for(const [height,build] of [[145,.84],[166,.94],[205,1.14]]){
      const p={...basePortrait('qiao'),height,build}
      human.root.scale.set(build,proportion(p).bodyY,build)
      human.root.rotation.y=1.7
      fit.fit()
      skin.morphTargetInfluences![0]=0
      human.root.updateMatrixWorld(true)
      const reference=ids.map(i=>skin.getVertexPosition(i,new Vector3()))
      const wrist=human.rig.handR.getWorldPosition(new Vector3())
      skin.morphTargetInfluences![0]=1
      checkFrame(skin,fit,0)
      const previous=ids.map((i,k)=>{
        const hand=position.getX(i)<0?human.rig.handL:human.rig.handR
        const expected=reference[k].sub(hand.position).multiplyScalar(.9).add(at(hand.matrix))
        const posed=skin.getVertexPosition(i,new Vector3())
        assert.ok(posed.distanceTo(expected)<1e-6,'free hand '+i)
        return posed.applyMatrix4(skin.matrixWorld)
      })
      const left=human.rig.handL.getWorldPosition(new Vector3())
      for(let j=0;j<=32;j++){
        fit.pose(0,j/32)
        human.root.updateMatrixWorld(true)
        assert.ok(human.rig.handL.getWorldPosition(v).equals(left))
        for(const [k,i] of ids.entries()){
          skin.getVertexPosition(i,v).applyMatrix4(skin.matrixWorld)
          assert.ok(previous[k].distanceTo(v)<.0016,'contact pop '+i)
          previous[k].copy(v)
        }
      }
      assert.ok(human.rig.handR.getWorldPosition(v).distanceTo(wrist)<1e-8)
    }
  }finally{fit.dispose();human.dispose()}
})

test('body frame / a cuff first tried on by a fitted actor also fits the neutral rig, including seams and both launchers',()=>{
  const base=makeHuman(model),edited=makeHuman(model)
  const skin=edited.rig.hip.parent as SkinnedMesh,fit=frameRig(skin)
  const mesh=(owner:typeof base,name:string)=>owner.root.getObjectByName(name) as Mesh
  const outfits=[
    ['court','court-wrap','court-right'],['varsity','knit-left','knit-right'],['weave','tension-left','tension-right'],
    ['mist','fleece-cuffs'],['scholar','oxford-cuffs'],['expedition','rolled-sleeves']
  ] as const
  try{
    skin.skeleton.pose()
    for(const [style,...names] of outfits){
      base.setOutfit(style)
      fit.fit(0)
      edited.setOutfit(style)
      for(const name of names){
        const original=mesh(base,name),piece=mesh(edited,name)
        const pos=piece.geometry.attributes.position
        const shaped=pos.array.slice(),scale=piece.scale.clone()
        if(piece instanceof SkinnedMesh){
          assert.notDeepEqual(shaped,original.geometry.attributes.position.array)
          for(const k of ['skinIndex','skinWeight'])assert.deepEqual(
            piece.geometry.attributes[k].array,original.geometry.attributes[k].array)
        }else assert.ok(scale.x<.95&&scale.z<.96,name)
        fit.fit(.41)
        fit.fit(0)
        assert.deepEqual(pos.array,shaped)
        assert.ok(piece.scale.equals(scale))
        fit.fit()
        assert.ok(piece.position.lengthSq()===0&&piece.quaternion.w===1&&piece.scale.equals(original.scale))
        for(const key of ['position','normal'])assert.deepEqual(
          piece.geometry.attributes[key].array,original.geometry.attributes[key].array,name)
        fit.fit(0)
      }
    }
    edited.setLine(true);base.setLine(true)
    for(const frame of [0,.5,1,0]){
      fit.fit(frame);fit.pose(.2,1)
      for(const name of ['wrist-launcher','wrist-launcher-left','line-outlet']){
        const all=edited.root.getObjectsByProperty('name',name)
        const refs=base.root.getObjectsByProperty('name',name)
        assert.equal(all.length,name==='line-outlet'?2:1)
        all.forEach((item,i)=>{
          assert.ok(item.position.equals(refs[i].position)&&item.scale.equals(refs[i].scale))
        })
      }
    }
  }finally{fit.dispose();base.dispose();edited.dispose()}
})

test('body frame / skin stays inside both real court wristbands during waves, running and a twisting two-handed grip',()=>{
  const player=createAvatar(model),scene=new Scene(),view=new ParticipantView(scene,player,true,undefined,undefined,rackEntities)
  const row:Participant={id:'p',outfit:'court',team:'none',p:[0,0,0],velocity:[0,0,0],yaw:0,pitch:0}
  view.update([0,1,-2],0,DT,[row])
  const skin=scene.getObjectByName('participant-skin') as SkinnedMesh
  const g=skin.geometry,{position:p,sleeve}=g.attributes
  g.morphTargetsRelative=true;g.morphAttributes.position=[frameMorph(g)[0]];skin.updateMorphTargets()
  const fit=frameRig(skin),v=new Vector3(),inv=new Matrix4()
  const bands=sides.map(side=>{
    const mesh=scene.getObjectByName(side==='L'?'court-wrap':'court-right') as Mesh
    const ids:number[]=[]
    for(let i=0;i<p.count;i++)if(p.getY(i)>.85&&p.getY(i)<1.054&&sleeve.getX(i)>.94
      &&p.getX(i)*(side==='L'?-1:1)>.19)ids.push(i)
    return {mesh,ids}
  })
  try{
    for(let i=0;i<320;i+=4){
      const t=i/320*Math.PI*2,grip=i>=240?1:0
      view.update([0,1,-2],i,DT,[{...row,yaw:Math.sin(4*t),pitch:.4*Math.sin(6*t),stride:i*.22,
        wave:i>=80&&i<160?(i-80)/51:undefined,velocity:i>=160&&!grip?[1,0,-3.8]:row.velocity,
        team:grip?'jade':'none',toy:grip?'kit.toy':undefined,focus:grip,crouch:i>=275?.8:0}])
      for(const frame of [1,.5,0]){
        skin.morphTargetInfluences![0]=1-frame
        fit.fit(frame);fit.pose(grip)
        scene.updateMatrixWorld(true)
        for(const {mesh,ids} of bands){
          assert.ok(mesh.visible)
          inv.copy(mesh.matrixWorld).invert().multiply(skin.matrixWorld)
          let count=0,max=0
          for(const j of ids){
            skin.getVertexPosition(j,v).applyMatrix4(inv)
            // Inside the cylindrical middle of the actual 44 x 46 mm
            // wrist() ring. Omit its rolled edge and open end caps.
            if(v.y<-.207||v.y>-.167)continue
            max=Math.max(max,Math.hypot(v.x/.044,v.z/.046))
            count++
          }
          assert.ok(count>10&&max>.65&&max<1,mesh.name+' at '+i+' radius '+max)
        }
      }
    }
  }finally{fit.dispose();view.dispose();player.dispose()}
})
