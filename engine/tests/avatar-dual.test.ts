// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Quaternion,SkinnedMesh,Vector3} from 'three'
import type {Vec} from '../src/content/schema'
import {euler,yawQ} from '../src/kernel/math'
import {palmSockets,type PalmSocket,type PalmTool} from '../src/systems/palmSockets'
import {composeQ,gripAt,type HandPose} from '../src/systems/handPose'
import {supplyOffset} from '../src/systems/cartridge'
import {createAvatar} from '../src/view/avatar'
import {palmOffset} from '../src/view/avatar/palms'

const bytes=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer
const socket=palmSockets('blaster',[.108,.238,.414]).right
type Side=-1|1
type Actor=ReturnType<typeof createAvatar>

function draw(a:Actor,tool:PalmTool,tick:number,crouch=0,pitch=0,looking=0){
  const long=!!tool.left&&!tool.offhand
  a.update({dt:1/90,time:tick/90,action:'carry',tool,speed:0,strafe:0,grounded:true,vertical:0,
    pitch,crouch,looking,charge:0,release:0,steer:0,carry:tool.p,ride:null,
    held:{id:'demo.toy',mass:long?.64:.245,round:false,halfWidth:long?.079:.054,
      halfHeight:long?.139:.119,halfDepth:long?.344:.207}})
  a.root.updateMatrixWorld(true)
}

function contact(a:Actor,s:Side,at:Vec,shape:PalmSocket['shape'],radius=.023){
  const hand=s===1?a.rig.handR:a.rig.handL
  return palmOffset(radius,s,shape,new Vector3()).applyQuaternion(hand.quaternion)
    .add(hand.position).distanceTo(new Vector3(...at))
}

function scan(a:Actor,s:Side){
  const skin=a.root.getObjectByName('player-skin') as SkinnedMesh
  const {position:p,sleeve}=skin.geometry.attributes
  const pads:[number,number][]=[]
  for(let i=0;i<p.count;i++){
    const x=p.getX(i)*s,y=p.getY(i),z=p.getZ(i),ray=z+.069*(y-.752)
    if(x<.215||y>.88||sleeve.getX(i)<.95)continue
    pads.push([i,y>.825?5:y>.79&&x<.276&&z<-.004?0:ray<.0055?1:ray<.03317?2:ray<.0563?3:4])
  }
  const v=new Vector3()
  return (pose:HandPose,grip:PalmSocket)=>{
    const mirror=([x,y,z]:Vec):Vec=>[x*s,y,z]
    const centre=new Vector3(...gripAt(pose,mirror(grip.p)))
    const button=new Vector3(...gripAt(pose,mirror(grip.button!)))
    const q=new Quaternion(...pose.q).invert()
    const gap=new Float32Array(6).fill(Infinity)
    for(const [i,pad] of pads){
      skin.applyBoneTransform(i,v.fromBufferAttribute(p,i))
      let dist=v.distanceTo(button)
      if(pad!==1){
        v.sub(centre).applyQuaternion(q)
        dist=Math.hypot(Math.hypot(v.x,v.z)-grip.radius!,Math.max(0,Math.abs(v.y)-.081))
      }
      gap[pad]=Math.min(gap[pad],dist)
    }
    return gap
  }
}

function short(s:Side,low:number):HandPose{
  return {p:[s*.244,1.291-.476*low,-.507],q:euler([.07,.042*s,-.066*s])}
}

test('independent grips / both index pads follow their own objects and clocks in either order',()=>{
  const actor=createAvatar(bytes)
  const right=scan(actor,1),left=scan(actor,-1)
  try{
    let tick=0
    for(const primary of [-1,1] as const)for(const low of [0,1]){
      actor.firstPerson(!!low)
      // Unreflected single-source data. A geometric reflection in world
      // space would miss both the asymmetric offset and independent pose.
      const other:PalmSocket={...socket,p:[.009,-.064,.071],button:[.012,-.032,.029]}
      const tool:PalmTool={kind:'blaster',...short(primary,low),primarySide:primary===1?'right':'left',
        right:socket,left:{shape:'support',p:[0,0,0],fingers:[1,0,0],back:[0,-1,0]},
        offhand:{...short(primary===1?-1:1,low),socket:other}}
      const off=tool.offhand!
      for(let j=0;j<54;j++)draw(actor,tool,tick++,low)
      for(const p of [10,0])for(const q of [0,10]){
        tool.phase=p;off.phase=q
        tool.reload={progress:.52,side:p?'left':'right',feed:[0,-.115,.066],axis:[0,-1,0]}
        draw(actor,tool,tick++,low)
        for(const s of [-1,1] as const){
          const pose=s===primary?tool:off,grip=s===primary?socket:other
          const pads=(s===1?right:left)(pose,grip)
          const [x,y,z]=grip.p
          const info=JSON.stringify({s,primary,p,q,low,pads})
          assert(contact(actor,s,gripAt(pose,[s*x,y,z]),grip.shape)<.002,info)
          assert(pose.phase?pads[1]>.002:pads[1]<.001,info)
          for(const i of [0,2,3,4,5])assert(pads[i]<.005,info)
        }
      }
    }
  }finally{actor.dispose()}
})

const longGrip:PalmSocket={...socket,p:[0,-.064,.135],button:[.003,-.032,.093]}
const support:PalmSocket={shape:'support',p:[-.012,-.043,-.098],fingers:[.44,.01,-.90],back:[-.32,-.928,-.18]}

function surface(a:Actor,s:Side){
  const skin=a.root.getObjectByName('player-skin') as SkinnedMesh
  const {position:p,sleeve}=skin.geometry.attributes
  const vertices:number[]=[]
  for(let i=0;i<p.count;i++){
    if(p.getX(i)*s>.215&&p.getY(i)<.88&&sleeve.getX(i)>.95)vertices.push(i)
  }
  const v=new Vector3()
  return (at:Vector3,normal:Vector3)=>{
    let pad=1,depth=1
    for(const i of vertices){
      skin.applyBoneTransform(i,v.fromBufferAttribute(p,i)).sub(at)
      const d=v.dot(normal)
      pad=Math.min(pad,v.length())
      if(v.addScaledVector(normal,-d).length()<.027)depth=Math.min(depth,d)
    }
    return {pad,depth}
  }
}

test('supply / the free fingertip follows the removable face without sinking through its centre',()=>{
  const a=createAvatar(bytes)
  try{
    let tick=0
    for(const [long,s] of [[true,1],[false,-1],[false,1]] as const)for(const low of [0,1]){
      a.firstPerson(!!low)
      const feed:Vec=long?[-.075,.026,-.003]:[0,-.115,.066]
      const axis:Vec=long?[-1,0,0]:[0,-1,0]
      const side=s===1?'right':'left'
      const tool:PalmTool={kind:'blaster',primarySide:side,right:long?longGrip:socket,left:long?support:undefined,
        p:[s*(long?.105:.097),(long?1.305:1.32)-low*.476,long?-.525:-.396],
        q:composeQ(yawQ(s*(long?.048:.13)),euler([long?.12:.315,0,s*(long?-.345:-.41)]))}
      const sample=surface(a,s===1?-1:1)
      const hand=s===1?a.rig.handL:a.rig.handR
      for(let i=0;i<52;i++)draw(a,tool,tick++,low)
      const normal=new Vector3(...axis).applyQuaternion(new Quaternion(...tool.q))
      const prev=hand.position.clone()
      for(let i=0;i<=100;i++){
        const progress=i/100
        tool.reload={progress,side,feed,axis}
        draw(a,tool,tick++,low)
        assert(hand.position.distanceTo(prev)<.057,'free hand jumped on '+i)
        prev.copy(hand.position)
        assert(contact(a,s,gripAt(tool,tool.right.p),'trigger')<.002)
        if(long&&(i===0||i===100))assert(contact(a,-1,gripAt(tool,support.p),'support')<.002)
        if(i<32||i>83)continue
        const shift=supplyOffset(progress,axis)
        const centre=feed.map((v,j)=>v+shift[j]) as Vec
        const {pad,depth}=sample(new Vector3(...gripAt(tool,centre)),normal)
        assert(pad<.001&&depth>-.003,JSON.stringify({i,side,low,long,pad,depth}))
      }
    }
  }finally{a.dispose()}
})

test('long grips / staggered shoulders follow the supporting hand without overextending either sleeve',()=>{
  const a=createAvatar(bytes)
  // Actor-local captures at extreme pitch and yaw. Plain data keeps
  // this check independent of the example props and the input clock.
  try{
    let tick=0
    for(const [low,pitch,lift,look,p,q] of [
      [0,-1.25,0,-.58,[.068,1.073,-.482],[-.59,.115,-.084]],
      [1,1.12,1,.58,[.079,.963,-.413],[1.12,.009,0]],
      [1,.5,1,-.58,[.079,.881,-.500],[.5,.009,0]],
      [1,-.65,1,-.58,[.079,.661,-.490],[-.65,.009,0]],
      [0,0,1,-.58,[.079,1.343,-.524],[0,.009,0]],
    ] as [number,number,number,number,Vec,Vec][]){
      const yaw=yawQ(look)
      const tool:PalmTool={kind:'blaster',right:longGrip,left:support,progress:lift,
        p:gripAt({p:[0,0,0],q:yaw},p),q:composeQ(yawQ(look+q[1]),euler([q[0],0,q[2]]))}
      for(let i=0;i<47;i++)draw(a,tool,tick++,low,pitch,look)
      for(const s of [-1,1] as const){
        const grip=s===1?longGrip:support
        const hand=s===1?a.rig.handR:a.rig.handL,elbow=s===1?a.rig.elbowR:a.rig.elbowL
        const angle=hand.position.clone().sub(elbow.position).angleTo(new Vector3(0,-1,0).applyQuaternion(hand.quaternion))
        const length=(s===1?a.rig.armR:a.rig.armL).scale.y
        const gap=contact(a,s,gripAt(tool,grip.p),grip.shape)
        assert(angle<1.24&&length<1.05&&gap<.002,JSON.stringify({low,pitch,look,s,angle,length,gap}))
      }
    }
  }finally{a.dispose()}
})

test('handoff / the receiving finger touches before the donor unwraps and remains across the side switch',()=>{
  const a=createAvatar(bytes)
  try{
    let tick=0
    for(const s of [-1,1] as const)for(const low of [0,1]){
      const from=s===1?'right':'left',other=s===1?'left':'right'
      const source=s===1?a.rig.handR:a.rig.handL,dest=s===1?a.rig.handL:a.rig.handR
      const sample=surface(a,s===1?-1:1)
      const hands=[source,dest]
      const previous=hands.map(h=>({p:h.position.clone(),q:h.quaternion.clone()}))
      a.firstPerson(!!low)
      const half:Vec=[.054,.119,.207]
      for(let i=-47;i<=64;i++){
        const progress=i/60
        const u=Math.max(0,Math.min(1,Math.min(progress,1-progress)/.42))
        const stay=1-u*u*(3-2*u)
        const primarySide=i<30?from:other
        const sign=primarySide==='right'?1:-1
        const tool:PalmTool={kind:'blaster',primarySide,right:socket,
          handoff:i<0||i>60?undefined:{from,progress,half},
          p:[sign*.278*stay,1.245-low*.47-.098*stay,-.43-.085*stay],
          q:composeQ(yawQ(sign*.038*stay),euler([.04*(1-stay),0,-sign*.077*stay]))}
        draw(a,tool,tick++,low)
        for(const [j,hand] of hands.entries()){
          const old=previous[j]
          if(i>=0){
            const dx=old.p.distanceTo(hand.position),angle=old.q.angleTo(hand.quaternion)
            assert(dx<.044&&angle<.139,JSON.stringify({i,j,dx,angle}))
          }
          old.p.copy(hand.position);old.q.copy(hand.quaternion)
        }
        if(i<0)continue
        assert(source.position.distanceTo(dest.position)>.15)
        if(i<=26||i>=49){
          const at=gripAt(tool,socket.p)
          assert(contact(a,sign,at,'trigger')<.002)
        }
        if(i>=25&&i<=33){
          const face=gripAt(tool,[-s*half[0],.185*half[1],-.28*half[2]])
          const normal=new Vector3(-s,0,0).applyQuaternion(new Quaternion(...tool.q))
          const {pad,depth}=sample(new Vector3(...face),normal)
          assert(pad<.001&&depth>-.003,JSON.stringify({i,s,pad,depth}))
        }
      }
    }
  }finally{a.dispose()}
})
