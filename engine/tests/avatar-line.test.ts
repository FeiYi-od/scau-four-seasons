// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {Quaternion,Vector3} from 'three'
import {createAvatar,type AvatarFrame} from '../src/view/avatar'
import type {LineTarget} from '../src/view/avatar/linePose'

const data=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer
const still:AvatarFrame={dt:1/90,time:0,action:'free',speed:0,strafe:0,pitch:0,grounded:true,vertical:0,
  charge:0,release:0,steer:0,ride:null,held:null,carry:null}
const arms=['L','R'] as const
const down=(q:Quaternion)=>new Vector3(0,-1,0).applyQuaternion(q)
const hook=(hand:'left'|'right',x:number,y=10,z=-12,tension=25)=>
  ({hand,aim:[x,y,z] as [number,number,number],elapsed:.39,tension})
const segment=(p:Vector3,a:Vector3,b:Vector3)=>{
  const d=b.clone().sub(a),t=Math.max(0,Math.min(1,d.dot(p.clone().sub(a))/d.lengthSq()))
  return p.distanceTo(a.clone().lerp(b,t))
}

test('line / either hand aims independently, an unlabelled cast stays right, target order cannot swap the arms',()=>{
  const a=createAvatar(data),b=createAvatar(data)
  try{
    const left=hook('left',-6,9),right=hook('right',3,15)
    a.setLine(true);b.setLine(true)
    for(let i=0;i<162;i++){
      const f={...still,time:i/90}
      if(i<48){
        a.update({...f,line:left})
        b.update({...f,line:{...right,hand:undefined}})
        continue
      }
      if(i===48){
        assert(a.rig.handL.position.y-a.rig.handR.position.y>.69)
        assert(b.rig.handR.position.y-b.rig.handL.position.y>.69)
      }
      a.update({...f,line:{...left,other:right}})
      b.update({...f,line:{...right,other:left}})
    }
    for(const side of arms){
      const sh=a.rig[`arm${side}`].position,hand=a.rig[`hand${side}`].position
      const aim=side==='L'?left.aim:right.aim
      assert(hand.clone().sub(sh).angleTo(new Vector3(...aim).sub(sh))<.1)
      assert(hand.distanceTo(b.rig[`hand${side}`].position)<.0003)
      assert(hand.y>1.64)
      assert(Math.abs(hand.distanceTo(sh)-.513)<.016)
    }
    // Change only one target. The beam below the camera must respond on
    // that side while the other arm retains its direction and spring.
    for(let i=162;i<245;i++){
      const f={...still,time:i/90}
      a.update({...f,line:{...right,other:hook('left',-16,3)}})
      b.update({...f,line:{...right,other:left}})
    }
    const axis=(v:typeof a,k:'L'|'R')=>v.rig[`hand${k}`].position.clone().sub(v.rig[`arm${k}`].position)
    assert(axis(a,'L').angleTo(axis(b,'L'))>.49)
    assert(axis(a,'R').angleTo(axis(b,'R'))<.02)
  }finally{a.dispose();b.dispose()}
})

test('line / two live sleeves keep a central sightline with crossed, same-point and overhead pulls',()=>{
  const a=createAvatar(data),r=a.rig
  try{
    a.setOutfit('weave');a.setLine(true);a.setMask(true)
    let time=0
    for(const [u,v,y,z] of [[-1,1,8,-14],[5,-5,9,-14],[0,0,8,-12],[0,0,24,-1],[-6,4,7,9]]){
      const line={...hook('left',u,y,z),other:hook('right',v,y,z)}
      for(let i=0;i<60;i++){
        time+=still.dt
        a.update({...still,time,line,grounded:false,vertical:3,speed:9,flight:{bank:.18,brace:0,seconds:time}})
      }
      a.firstPerson(true)
      a.root.updateMatrixWorld(true)
      const eye=r.head.position.clone().add(new Vector3(0,.06,-.056))
      const forward=eye.clone().add(new Vector3(0,y-eye.y,z-eye.z).normalize().multiplyScalar(1.4))
      const from=r.handR.position.x-r.handL.position.x
      assert(from>.228)
      for(const k of arms){
        const mount=r[`sleeve${k}`].getObjectByName('line-outlet')!
        const point=mount.getWorldPosition(new Vector3())
        assert(mount.visible&&point.distanceTo(r[`hand${k}`].position)<.082)
        assert(segment(point,eye,forward)>.133)
        assert(segment(r[`hand${k}`].position,eye,forward)>.112)
      }
      const before=r.handL.position.clone()
      a.firstPerson(false)
      assert(before.equals(r.handL.position))
    }
  }finally{a.dispose()}
})

test('line / pausing for the map or phone freezes the cast and resumes without reaching into a pocket',()=>{
  for(const phase of ['launch','haul','glide','map']){
    const a=createAvatar(data),b=createAvatar(data)
    try{
      const marks=['handL','handR','elbowL','elbowR','head','hip','footL','footR'] as const
      const same=()=>{
        assert(!a.rig.phone.visible)
        for(const key of marks){
          const x=a.rig[key],y=b.rig[key]
          assert(x.position.distanceTo(y.position)<.00001,phase+' '+key)
          assert(x.quaternion.angleTo(y.quaternion)<.00001,phase+' '+key)
        }
      }
      const left=hook('left',-8,15),right=hook('right',7,11)
      const pair={...left,other:right}
      const flight={seconds:.36,brace:0,bank:.36}
      let end:AvatarFrame=still
      for(let i=0;i<45;i++){
        const line=phase==='launch'?(i>40?pair:undefined):phase==='glide'&&i>28?undefined:pair
        end={...still,line,time:i/90,grounded:phase==='launch',vertical:phase==='launch'?0:7,
          flight:phase==='launch'?undefined:flight}
        a.update(end);b.update(end)
      }
      for(let i=0;i<55;i++){
        const paused={...end,dt:1/30,suspended:true}
        a.update(phase==='map'?paused:{...paused,action:'phone',handset:Math.min(1,i/16),handsetTap:{phase:i/55,x:.2,y:.8}})
        same()
      }
      for(let i=1;i<=60;i++){
        const f={...still,time:end.time+i/90,grounded:i>=20,vertical:i<20?-3:0,flight:i<20?flight:undefined}
        a.update({...f,suspended:false,handset:phase==='map'?0:Math.max(0,1-i/48)})
        b.update(f)
        same()
      }
      a.update({...still,time:1.5,action:'phone',handset:1})
      assert(a.rig.phone.visible)
    }finally{a.dispose();b.dispose()}
  }
})

test('line / travel while the overlay is open releases the old pose even on a matching tick',()=>{
  const a=createAvatar(data),preview=createAvatar(data),map=createAvatar(data),direct=createAvatar(data)
  try{
    const line={...hook('left',-7,14),other:hook('right',5,13)}
    const f={...still,line,grounded:false,vertical:5,flight:{seconds:.4,brace:0,bank:0}}
    for(const actor of [a,map,direct]){
      for(let i=0;i<=36;i++)actor.update({...f,time:i/90})
      if(actor!==direct)actor.update({...f,time:.4,suspended:true,action:'phone',handset:1})
    }
    a.setModel('kite');preview.setModel('kite')
    for(let i=0;i<9;i++)preview.update({...still,dt:1/30,time:.5+i/30})
    assert(a.rig.handL.position.y>1.55&&preview.rig.handL.position.y<1.11)
    const floor={rise:0,height:()=>0,motion:{x:0,z:0,yaw:0,reset:true}}
    a.update({...still,time:.4,action:'phone',handset:1,ground:floor})
    assert(!a.rig.phone.visible)
    const wrist=map.rig.handL.position.clone()
    for(const actor of [map,direct]){
      for(let i=0;i<30;i++)actor.update({...f,time:.4,dt:1/30,suspended:true,handset:actor===map?Math.max(0,1-i/15):0})
      assert(actor.rig.handL.position.equals(wrist))
      actor.update({...still,time:.44,suspended:false,ground:floor})
    }
    for(const k of arms){
      // A teleport is not a landing. Discard both old airborne tracks.
      for(const actor of [a,map,direct]){
        assert(actor.rig[`hand${k}`].position.y<1.2)
        assert(Math.abs(actor.rig[`foot${k}`].position.y-.105)<.007)
      }
    }
  }finally{a.dispose();preview.dispose();map.dispose();direct.dispose()}
})

test('line / the last loaded shoulder leads the rise and a missed ledge probe cannot snap both arms down',()=>{
  for(const hz of [30,90])for(const side of arms){
    const a=createAvatar(data),r=a.rig,dt=1/hz
    const other=side==='L'?'R':'L'
    const left=hook('left',-7,10,-10,27),right=hook('right',7,10,-10,27)
    const last=side==='L'?left:right
    try{
      const poses=[r.handL,r.handR,r.footL,r.footR]
      const prior=poses.map(b=>b.position.clone())
      let split=0,lift=0,count=0
      for(let i=0;i<4*hz;i++){
        const t=i/hz,grounded=t<.32||t>=3
        const line=t<.1?undefined:t<.72?{...right,other:left}:t<.9?last:undefined
        // A free flight after the second release. The floor ray never
        // returns a hit, then the edge of the player's capsule lands.
        const flight=grounded?undefined:{bank:0,brace:0,seconds:t-.32}
        const vertical=grounded?0:11.7-9.81*Math.max(0,t-.9)
        a.update({...still,dt,time:t,grounded,speed:grounded?0:5,vertical,line,flight,pitch:.65})
        if(t>1.25&&t<1.65){
          split+=r[`hand${side}`].position.y-r[`hand${other}`].position.y
          lift+=r[`foot${other}`].position.y-r[`foot${side}`].position.y
          count++
        }
        for(const [k,bone] of poses.entries()){
          if(t>=3&&t<3.2){
            const speed=prior[k].distanceTo(bone.position)*hz
            assert(speed<(k<2?9.7:7.8),JSON.stringify({side,hz,t,k,speed}))
          }
          prior[k].copy(bone.position)
        }
        if(t>=3&&t<3.1)assert(Math.min(r.footL.position.y,r.footR.position.y)<.141)
      }
      assert(split/count>.22&&lift/count>.105,JSON.stringify({side,hz,split:split/count,lift:lift/count}))
      assert(Math.abs(r.handL.position.y-r.handR.position.y)<.05)
      for(const k of arms)assert(Math.abs(r[`foot${k}`].position.y-.105)<.007)
    }finally{a.dispose()}
  }
})

test('line / alternating pulls, banking, release, landing and recovery keep joint frames continuous at 30 and 90 Hz',()=>{
  for(const hz of [30,90]){
    const a=createAvatar(data),r=a.rig,dt=1/hz
    const prior=new Map<string,{p:Vector3;q:Quaternion}>()
    let low=1,bank=0,peak=0
    try{
      for(let i=0;i<9*hz;i++){
        const t=i/hz
        const left=t>.54&&t<3.2||t>4.2&&t<6.3,right=t>1.51&&t<3.8||t>4.83&&t<6.86
        const target=(hand:'left'|'right')=>{
          const side=hand==='left'?-1:1
          const start=t>4?(side<0?4.2:4.83):(side<0?.54:1.51)
          const angle=(t-1)*(t>4?3.1:1.2)+.35*side
          return {...hook(hand,Math.sin(2*angle)*15,3+12*Math.sin(2.4*angle+side),
            18*Math.cos(angle+.15*side),16+12*Math.sin(angle)),elapsed:t-start}
        }
        const line:LineTarget|undefined=left?{...target('left'),other:right?target('right'):undefined}:
          right?target('right'):undefined
        const grounded=t<.81||t>=7.55
        const flight=grounded?undefined:{bank:.89*Math.sin(t*4),seconds:t-.81,brace:Math.max(0,(t-7.23)/.32)}
        a.update({...still,dt,time:t,line,flight,grounded,speed:grounded?0:11.3,vertical:grounded?0:9*Math.sin(t*1.384),
          looking:.64*Math.cos(t*3),pitch:.51*Math.sin(t*2.3)})
        for(const k of ['shoulderL','shoulderR','sleeveL','sleeveR','elbowL','elbowR','handL','handR','footL','footR'] as const){
          const p=r[k].position,q=r[k].quaternion,last=prior.get(k)
          if(last){
            const angular=last.q.angleTo(q)/dt
            assert(angular<(k.startsWith('hand')?48:32),JSON.stringify({hz,t,k,angular}))
            assert(last.p.distanceTo(p)/dt<12.5,JSON.stringify({hz,t,k}))
          }
          prior.set(k,{p:p.clone(),q:q.clone()})
        }
        const face=r.head.position.clone().add(new Vector3(0,.062,-.01))
        for(const k of arms){
          const elbow=r[`elbow${k}`].position,hand=r[`hand${k}`]
          assert(segment(face,r[`arm${k}`].position,elbow)>.175)
          assert(segment(face,elbow,hand.position)>.212)
          assert(down(hand.quaternion).angleTo(hand.position.clone().sub(elbow))<.64)
        }
        assert(r.tipsR.position.distanceTo(r.tipsL.position)>.185)
        if(t>1&&t<7.3){
          peak=Math.max(peak,r.footL.position.y,r.footR.position.y)
          bank=Math.max(bank,Math.abs(r.hip.rotation.z))
        }
        if(t>7.55&&t<7.85)low=Math.min(low,r.hip.position.y)
      }
      assert(peak>.31&&bank>.075&&low<.80)
      assert(r.hip.position.y>.86)
      for(const k of arms)assert(Math.abs(r[`foot${k}`].position.y-.105)<.007)
    }finally{a.dispose()}
  }
})
