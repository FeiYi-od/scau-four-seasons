// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Vector3,SkinnedMesh} from 'three'
import {DT} from '../src/kernel/protocol'
import {stride} from '../src/systems/stride'
import {createAvatar,type AvatarFrame} from '../src/view/avatar'

const bytes=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer
const base:AvatarFrame={dt:DT,time:0,speed:0,strafe:0,grounded:true,vertical:0,
  action:'free',charge:0,release:0,steer:0,pitch:0,carry:null,held:null,ride:null}

test('redrawing a paused stride on another camera preserves footprints, braking and later steps',()=>{
  const reference=createAvatar(bytes),review=createAvatar(bytes)
  const compare=(tick:number)=>{
    for(const key of ['hip','kneeL','kneeR','footL','footR','head'] as const){
      const a=reference.rig[key],b=review.rig[key]
      assert(a.position.distanceTo(b.position)<1e-6,key+' drift at '+tick)
      assert(a.quaternion.angleTo(b.quaternion)<1e-6,key+' twist at '+tick)
    }
  }
  try{
    let phase=.4,tick=0
    for(const [speed,strafe] of [[0,0],[1.46,0],[-1.46,0],[0,-1.46],[0,1.46],
      [0,0],[1.03,-1.03],[2.92,0],[5.7,0],[0,0]])for(let j=0;j<24;j++){
      for(let i=0;i<3;i++)phase=stride(phase,Math.hypot(speed,strafe),[strafe*DT,0,-speed*DT],0).phase
      tick+=3
      const f={...base,dt:3*DT,time:tick*DT,speed,strafe,stridePhase:phase,
        ground:{height:()=>-.01,rise:0,motion:{x:strafe*3*DT,z:-speed*3*DT,yaw:0,reset:false}}}
      reference.update(f)
      review.update(f)
      compare(tick)
      for(let i=0;i<2;i++){
        review.update({...f,dt:0,speed:0,strafe:0,
          ground:{...f.ground,motion:{x:0,z:0,yaw:0,reset:false}}})
        compare(tick)
      }
    }
  }finally{reference.dispose();review.dispose()}
})

function lab(){
  const avatar=createAvatar(bytes)
  const {hip,footL,footR,kneeL,kneeR}=avatar.rig
  const mesh=avatar.root.getObjectByName('player-skin') as SkinnedMesh
  const {position}=mesh.geometry.attributes
  const soles=[-1,1].map(s=>{
    const vertices:number[]=[]
    for(let i=0;i<position.count;i++)if(position.getY(i)<.029&&position.getX(i)*s>0)vertices.push(i)
    assert(vertices.length>3)
    return vertices
  })
  let phase=.22,tick=0
  const foot=[footL,footR],knee=[kneeL,kneeR]
  function move(speed:number,strafe:number,ticks=1,extra:Partial<AvatarFrame>={}){
    for(let i=0;i<ticks;i++){
      const m=Math.hypot(speed,strafe)
      if(m>.075)phase=stride(phase,m,[strafe*DT,0,-speed*DT],0).phase
    }
    tick+=ticks
    avatar.update({...base,...extra,dt:ticks*DT,time:tick*DT,speed,strafe,stridePhase:phase})
    return phase
  }
  const p=new Vector3()
  const clearance=(index:number)=>{
    avatar.root.updateMatrixWorld(true)
    let min=Infinity
    for(const i of soles[index])min=Math.min(min,mesh.applyBoneTransform(i,p.fromBufferAttribute(position,i)).y)
    return min
  }
  const shoes=[-1,1].map(s=>{
    const indices:number[]=[]
    for(let i=0;i<position.count;i++)if(position.getY(i)<.135&&position.getX(i)*s>0)indices.push(i)
    return indices
  })
  // A positive separation on just one horizontal axis proves that even
  // the uppers and toe boxes, not only the ankle joints, pass cleanly.
  function shoeGap(checkYaw=false){
    avatar.root.updateMatrixWorld(true)
    const direction=footR.position.clone().sub(footL.position).setY(0).normalize()
    const axes=[direction]
    if(checkYaw)for(const b of foot){
      const x=new Vector3(1,0,0).applyQuaternion(b.quaternion).setY(0).normalize()
      const z=new Vector3(-x.z,0,x.x)
      for(const v of [x,z])axes.push(v.dot(direction)>0?v:v.negate())
    }
    const gap=axes.map(()=>0)
    for(const [i,vertices] of shoes.entries()){
      const min=axes.map(()=>Infinity)
      for(const j of vertices){
        mesh.applyBoneTransform(j,p.fromBufferAttribute(position,j))
        for(let k=0;k<axes.length;k++)min[k]=Math.min(min[k],p.dot(axes[k])*(i?1:-1))
      }
      for(let k=0;k<axes.length;k++)gap[k]+=min[k]
    }
    return Math.max(...gap)
  }
  return {avatar,hip,foot,knee,move,clearance,shoeGap,mesh,soles}
}

test('view-locked shuffle catches the hip on the leading leg, pushes on the trailing foot and keeps the shoes apart',()=>{
  const {avatar,foot,knee,hip,move,clearance}=lab()
  try{
    for(const sign of [-1,1])for(const pace of [2.92,5.7]){
      const lead=sign>0?1:0
      let peak=0,narrow=1,loading=0,opening=0,contacts=0
      let minBend=180,maxBend=0,near=1,far=-1
      const {armL,elbowL,handL}=avatar.rig
      for(let i=0;i<187;i++){
        const phase=move(0,sign*pace)
        if(i===76)avatar.firstPerson(true)
        if(i===131)avatar.firstPerson(false)
        if(i<56)continue
        const gap=foot[1].position.x-foot[0].position.x
        peak=Math.max(peak,gap);narrow=Math.min(narrow,gap)
        const arm=elbowL.position.clone().sub(armL.position)
        const sleeve=handL.position.clone().sub(elbowL.position)
        const bend=arm.angleTo(sleeve)*180/Math.PI
        minBend=Math.min(minBend,bend);maxBend=Math.max(maxBend,bend)
        const z=handL.position.z-armL.position.z
        near=Math.min(near,z);far=Math.max(far,z)
        const t=(phase+(lead?.5:0))%1
        if(t>.03&&t<.09){
          assert(hip.position.x*sign>.012)
          assert(knee[lead].position.x*sign>.125)
          assert(Math.abs(clearance(lead))<.009)
          contacts++
        }
        const toes=new Vector3(0,0,-1).applyQuaternion(foot[lead].quaternion)
        opening=Math.max(opening,toes.x*sign)
        loading=Math.max(loading,foot[lead].position.y)
      }
      const info=JSON.stringify({pace,sign,peak,narrow,loading,opening,contacts})
      assert(peak<(pace>3?.68:.615)&&narrow>.132&&peak-narrow>.22,info)
      assert(opening>.32&&loading>.15&&loading<.222&&contacts>3,info)
      assert(minBend>55&&maxBend<120&&far-near>.107,JSON.stringify({sign,pace,minBend,maxBend,swing:far-near}))
    }
  }finally{avatar.dispose()}
})

test('a slow lateral walk turns the pelvis and passes on separate tracks with uninterrupted sole support',()=>{
  const {avatar,foot,knee,hip,move,clearance,shoeGap}=lab()
  try{
    for(const sign of [-1,1])for(const speed of [.7,.9,1.1,1.46,1.6]){
      let closest=1,air=0,passing=0,stance=0
      const held:Partial<AvatarFrame>=sign>0?{}:{action:'carry',carry:[.235,1.07,-.38],
        held:{id:'prop',round:true,halfWidth:.122,mass:.6}}
      for(let i=0;i<161;i++){
        const phase=move(0,sign*speed,1,held)
        if(i===74)avatar.firstPerson(true)
        if(i===132)avatar.firstPerson(false)
        if(i<46)continue
        const sideways=foot[1].position.x-foot[0].position.x
        assert(sideways<.711)
        if(sideways<.21)closest=Math.min(closest,shoeGap())
        if(sideways<0)passing++
        assert(knee[0].position.distanceTo(knee[1].position)>.18)
        const t=(phase+(sign>0?.5:0))%1
        if(t>.21&&t<.28&&sign*hip.position.x>.017)stance++
        air=Math.max(air,Math.min(clearance(0),clearance(1)))
      }
      const info=JSON.stringify({speed,sign,air,closest,passing,stance})
      assert(closest>.022&&air<.004&&stance>2,info)
      if(speed>1.3)assert(passing>10&&Math.abs(hip.rotation.y)>.55,info)
    }
  }finally{avatar.dispose()}
})

test('a walking stride keeps support in every direction and counters the passing foot with the wrist',()=>{
  const {avatar,move,foot,clearance}=lab()
  const {handL,thighL,hip,thorax}=avatar.rig
  try{
    for(const angle of [0,45,90,105,135,180,225,270,315]){
      const a=angle*Math.PI/180
      const axis=new Vector3(Math.sin(a),0,-Math.cos(a))
      const speed=-axis.z*1.46,strafe=axis.x*1.46
      const ground={height:()=>0,rise:0,motion:{x:strafe*DT,z:-speed*DT,yaw:0,reset:false}}
      let low=1,high=0,air=0,n=0,wrist=0,ankle=0,pair=0,twist=0
      for(let i=0;i<208;i++){
        move(speed,strafe,1,{ground})
        if(i<72)continue
        air=Math.max(air,Math.min(clearance(0),clearance(1)))
        low=Math.min(low,foot[0].position.y)
        high=Math.max(high,foot[0].position.y)
        const w=handL.position.dot(axis)-thighL.position.dot(axis)
        const h=foot[0].position.dot(axis)-thighL.position.dot(axis)
        wrist+=w;ankle+=h;pair+=w*h;n++
        twist=Math.max(twist,Math.abs(thorax.rotation.y-hip.rotation.y))
      }
      const covariance=(pair-wrist*ankle/n)/n
      const info=JSON.stringify({angle,air,covariance,twist,lift:high-low})
      assert(air<.008,info)
      assert(covariance<-.001,info)
      if(angle===0)assert(high-low>.155&&high-low<.218,info)
      if(angle===135||angle===225)assert(twist<.45,info)
    }
  }finally{avatar.dispose()}
})

test('running through a rear diagonal cannot freeze the forearms or snap them past the hip',()=>{
  const {avatar,move}=lab()
  const {handL,armL,handR,armR}=avatar.rig
  try{
    for(const pace of [2.92,5.7])for(const degrees of [110,-110,135,-135]){
      const arms=[[handL,armL],[handR,armR]].map(([hand,shoulder])=>({
        hand,shoulder,offset:new Vector3(),delta:new Vector3(),near:1,far:-1,peak:0,change:0,
      }))
      const p=new Vector3(),d=new Vector3()
      for(let tick=0;tick<295;tick++){
        // Establish a steady shuffle, then turn through a full circle
        // while keeping the body and view aligned with each other.
        const angle=(degrees+Math.sign(degrees)*Math.max(0,tick-204)*4)*Math.PI/180
        move(pace*Math.cos(angle),pace*Math.sin(angle))
        for(const arm of arms){
          p.subVectors(arm.hand.position,arm.shoulder.position)
          d.subVectors(p,arm.offset)
          if(tick>100){
            if(tick<=204){
              arm.near=Math.min(arm.near,p.z)
              arm.far=Math.max(arm.far,p.z)
            }
            arm.peak=Math.max(arm.peak,d.length()/DT)
            arm.change=Math.max(arm.change,d.distanceTo(arm.delta))
          }
          arm.offset.copy(p);arm.delta.copy(d)
        }
      }
      for(const {near,far,peak,change} of arms){
        const swing=far-near
        assert(swing>.11&&peak<4.2&&change<.033,JSON.stringify({pace,degrees,swing,peak,change}))
      }
    }
  }finally{avatar.dispose()}
})

test('a circular input with a fixed view can change crossover direction without clipping the shoes',()=>{
  const {avatar,move,knee,shoeGap}=lab()
  try{
    for(const [speed,rate] of [[.9,-50],[1.46,70],[1.46,120],[1.46,-120]]){
      const ticks=Math.ceil(360/Math.abs(rate)/DT)
      for(let i=0;i<ticks;i++){
        const heading=i*rate*DT*Math.PI/180
        const forward=Math.cos(heading)*speed,right=Math.sin(heading)*speed
        move(forward,right,1,{ground:{height:()=>0,rise:0,motion:{x:right*DT,z:-forward*DT,yaw:0,reset:false}}})
        if(i<12)continue
        const gap=shoeGap(true),span=knee[0].position.distanceTo(knee[1].position)
        assert(gap>0&&span>.16,JSON.stringify({speed,rate,i,gap,span}))
      }
    }
  }finally{avatar.dispose()}
})

test('a retreat reaches behind the hip toe first and recovers low, including at running speed',()=>{
  const {avatar,foot,knee,move,clearance}=lab()
  try{
    for(const pace of [1.46,2.92,5.7]){
      let back=0,ahead=0,high=0,toe=0
      for(let i=0;i<175;i++){
        const phase=move(-pace,0)
        if(i<47)continue
        const p=foot[0].position
        back=Math.max(back,p.z);ahead=Math.min(ahead,p.z)
        high=Math.max(high,knee[0].position.y)
        if(phase>.968||phase<.009){
          assert(p.z>.233)
          const direction=new Vector3(0,0,-1).applyQuaternion(foot[0].quaternion)
          assert(direction.y<-.03&&Math.abs(clearance(0))<.019)
          toe++
        }
      }
      const info=JSON.stringify({pace,back,ahead,high,toe})
      assert(toe>2&&back>.28&&ahead>-.258&&high<(pace>3?.59:.562),info)
    }
  }finally{avatar.dispose()}
})

test('the fixed-step clock retains ground contact when frames are grouped, including diagonal motion',()=>{
  const {avatar,foot,move}=lab()
  try{
    for(const ticks of [1,2,3])for(const angle of [0,45,90,135,180,225,270,315]){
      const speed=2.92*Math.cos(angle*Math.PI/180),strafe=2.92*Math.sin(angle*Math.PI/180)
      const prev=foot.map(b=>b.position.clone())
      let count=0,slip=0
      for(let i=0;i<250;i+=ticks){
        move(speed,strafe,ticks)
        for(const [j,bone] of foot.entries()){
          const p=bone.position,q=prev[j]
          if(i>54&&q.y<.106&&p.y<.106){
            slip=Math.max(slip,Math.hypot(p.x-q.x+strafe*ticks*DT,p.z-q.z-speed*ticks*DT))
            count++
          }
          q.copy(p)
        }
      }
      assert(count>=3&&slip<.003,JSON.stringify({angle,ticks,count,slip}))
    }
  }finally{avatar.dispose()}
})

test('a rolling foot keeps its load-bearing patch through lateral contact, including partial stick travel',()=>{
  const {avatar,move,mesh,soles}=lab()
  const {position}=mesh.geometry.attributes
  const previous=soles.map(ids=>ids.map(()=>new Vector3()))
  const p=new Vector3()
  try{
    for(const ticks of [1,3])for(const [v,degrees] of [[.74,90],[1.1,-45],[1.88,135],[2.92,90],[2.92,-135],[5.7,-90],[5.7,180]]){
      const speed=v*Math.cos(degrees*Math.PI/180),strafe=v*Math.sin(degrees*Math.PI/180)
      const dt=ticks*DT,dx=strafe*dt,dz=-speed*dt
      const ground={rise:0,height:()=>0,motion:{x:dx,z:dz,yaw:0,reset:false}}
      const slide=[0,0],loaded=[false,false]
      let worst=0,plants=0
      for(let t=0;t<280;t+=ticks){
        move(speed,strafe,ticks,{ground})
        if(t<90)continue
        avatar.root.updateMatrixWorld(true)
        for(const [i,ids] of soles.entries()){
          // Compare the *same* material point between frames. The lowest
          // vertex at either individual instant can change as the sole rolls.
          let height=Infinity,slip=0
          for(const [j,id] of ids.entries()){
            const q=previous[i][j]
            mesh.applyBoneTransform(id,p.fromBufferAttribute(position,id))
            const high=Math.max(q.y,p.y)
            if(high<height){
              height=high
              slip=Math.hypot(p.x-q.x+dx,p.z-q.z+dz)
            }
            q.copy(p)
          }
          if(t===90||height>=.009){slide[i]=0;loaded[i]=false;continue}
          if(!loaded[i])plants++
          loaded[i]=true
          slide[i]+=slip
          worst=Math.max(worst,slide[i])
        }
      }
      assert(plants>=3&&worst<(v<2?.065:.035),JSON.stringify({ticks,v,degrees,plants,worst}))
    }
  }finally{avatar.dispose()}
})

test('running loads a flexed knee, recovers the heel behind the hip and opens the elbow',()=>{
  // Reference bounds and the source report are in docs/motion-capture.md.
  // The 5.7 m/s game sprint is faster than the measured 4.02 m/s run.
  const {avatar,move}=lab()
  const {armL,elbowL,handL,thighL,kneeL,footL,hip}=avatar.rig
  const bend=(a:Vector3,b:Vector3,c:Vector3)=>b.clone().sub(a).angleTo(c.clone().sub(b))*180/Math.PI
  try{
    for(const measured of [true,false])for(const speed of [2.92,5.7]){
      const ground=measured?{height:()=>0,rise:0,motion:{x:0,z:-speed*DT,yaw:0,reset:false}}:undefined
      const reach:number[]=[],lift:number[]=[],touch:number[]=[],elbow:number[]=[],knee:number[]=[]
      for(let tick=0;tick<300;tick++){
        const previous=hip.position.y
        const phase=move(speed,0,1,{ground})
        if(tick<90)continue
        assert(Math.abs(hip.position.y-previous)<.016,'the trailing leg jerked the pelvis')
        reach.push(thighL.position.z-footL.position.z)
        lift.push(footL.position.y)
        const angle=bend(thighL.position,kneeL.position,footL.position)
        knee.push(angle)
        if(phase<.026||phase>.974)touch.push(angle)
        elbow.push(bend(armL.position,elbowL.position,handL.position))
      }
      const range=(a:number[])=>Math.max(...a)-Math.min(...a)
      const load=touch.reduce((x,y)=>x+y,0)/touch.length
      const info=JSON.stringify({measured,speed,load,reach:Math.max(...reach),heel:range(lift),elbow:range(elbow)})
      assert(load>19&&load<40&&Math.max(...knee)>92&&Math.max(...knee)<124,info)
      assert(Math.max(...reach)<(speed>4?.345:.27)&&Math.min(...reach)<-.45,info)
      assert(range(lift)>(speed>4?.34:.29)&&range(lift)<.45,info)
      assert(range(elbow)>(speed>4?20:13),info)
    }
  }finally{avatar.dispose()}
})

test('braking completes the interrupted swing before moving the support, then both shoes stay put',()=>{
  const {avatar,foot,move,hip}=lab()
  try{
    for(const [speed,strafe] of [[0,2.92],[0,-2.92],[-2.92,0],[-1.7,1.7],[5.7,0]]){
      for(const ticks of [44,59,76,90]){
        for(let i=0;i<ticks;i++)move(speed,strafe)
        const prev=foot.map(b=>b.position.clone()),pelvis=hip.position.clone()
        for(let i=0;i<62;i++){
          move(0,0)
          const shifts=foot.map(({position:p},k)=>Math.hypot(p.x-prev[k].x,p.z-prev[k].z))
          const info=JSON.stringify({speed,strafe,ticks,i,shifts})
          assert(Math.min(...shifts)<.00001,info)
          assert(hip.position.distanceTo(pelvis)<.026,info)
          for(const [j,f] of foot.entries()){
            assert(f.position.distanceTo(prev[j])<.046,info)
            if(i>40)assert(f.position.distanceTo(prev[j])<1e-7&&Math.abs(f.position.y-.105)<.0001,info)
            prev[j].copy(f.position)
          }
          pelvis.copy(hip.position)
        }
      }
    }
  }finally{avatar.dispose()}
})

test('loaded braking reserves time for settling the feet before the next reach',()=>{
  const {avatar,foot,move}=lab()
  try{
    const speed=2.92*.84
    for(const duration of [28,32,46,53])for(const width of [.216,.72]){
      const load:Partial<AvatarFrame>={action:'carry',carry:[0,1.12,-.545],
        held:{id:'payload',round:false,halfWidth:width,halfDepth:.19,halfHeight:.22,mass:24}}
      for(let i=1;i<=duration;i++)move(Math.min(speed,i*22*DT),0,1,load)
      for(let i=1;i<=32;i++)move(Math.max(0,speed-i*22*DT),0,1,load)
      const landed=foot.map(b=>b.position.clone())
      for(let i=1;i<=38;i++){
        move(0,0,1,{...load,pitch:-.8,carry:[0,1.12-i*.008,-.53]})
        for(const [j,f] of foot.entries()){
          assert(f.position.distanceTo(landed[j])<.001)
          assert(Math.abs(f.position.y-.105)<.001)
        }
      }
    }
  }finally{avatar.dispose()}
})

test('the shared step clock lands on the indicated skinned sole, including retreat and lateral travel',()=>{
  for(const [speed,strafe] of [[1.46,0],[2.92,0],[5.7,0],[-1.46,0],[-2.92,0],[0,2.92],[0,-2.92]]){
    const {avatar,move,clearance}=lab()
    try{
      let previous=.22,contacts=0
      for(let i=0;i<450;i++){
        const next=stride(previous,Math.hypot(speed,strafe),[strafe*DT,0,-speed*DT],0)
        previous=move(speed,strafe)
        assert.equal(next.phase,previous)
        if(!next.foot)continue
        contacts++
        const gap=clearance(next.foot==='left'?0:1)
        assert(Math.abs(gap)<.01,JSON.stringify({speed,strafe,gap,phase:previous}))
      }
      const steps=contacts*12
      assert(steps>=(strafe?192:Math.abs(speed)<2?108:150)&&steps<=(strafe?228:Math.abs(speed)<2?132:speed>5?216:180))
    }finally{avatar.dispose()}
  }
})

test('relaxed stance, arm recovery and crouch clearance survive a reversible handset draw',()=>{
  const {avatar,move,hip,knee,foot}=lab()
  const {armL,elbowL,elbowR,handL,handR,thighL}=avatar.rig
  const span=()=>elbowR.position.x-elbowL.position.x
  const bend=(a:Vector3,b:Vector3,c:Vector3)=>b.clone().sub(a).angleTo(c.clone().sub(b))*180/Math.PI
  try{
    move(0,0,45)
    assert(span()<.46)
    assert(bend(thighL.position,knee[0].position,foot[0].position)<19)
    const hanging=handR.position.clone().sub(hip.position)
    for(let i=0;i<=100;i++){
      move(0,0,1,{handset:1-Math.abs(i-50)/50})
      assert(handR.position.clone().sub(hip.position).distanceTo(hanging)<.046)
    }
    for(const [speed,low] of [[1.46,0],[2.92,0],[0,1],[1.35,1]]){
      let lo=180,hi=0
      for(let tick=0;tick<180;tick++){
        move(speed,0,1,{crouch:low})
        if(tick<81)continue
        const elbow=bend(armL.position,elbowL.position,handL.position)
        lo=Math.min(lo,elbow);hi=Math.max(hi,elbow)
        assert(span()<(low?.565:.49))
        if(speed>2)assert(handL.position.y>hip.position.y+.092)
        if(low){
          // An empty, swinging wrist may pass below the kneecap only in
          // a separate lane. A telephone draw still has to clear it.
          const hand=handL.position,cap=knee[0].position
          assert(hand.y>cap.y+.056||cap.x-hand.x>.115)
          assert(hand.distanceTo(cap)>.115)
        }
      }
      if(speed===1.46)assert(lo>12&&hi<57&&hi-lo>13)
      if(speed>2)assert(lo>82&&hi<119)
    }
  }finally{avatar.dispose()}
})
