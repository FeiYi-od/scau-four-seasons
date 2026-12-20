// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {SkinnedMesh,Vector3} from 'three'
import {compile} from '../src/content/compiler'
import type {Entity,Vec} from '../src/content/schema'
import {DT} from '../src/kernel/protocol'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {delta,mul} from '../src/kernel/math'
import {actorSample} from '../src/systems/actor'
import {createAvatar} from '../src/view/avatar'
import {Footing} from '../src/view/avatar/ground'

await ready()
const model=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer
const rise=.157,tread=.394,count=6,distance=1.47
const height=rise*count
const slab=(id:string,p:Vec,size:Vec,angle=0):Entity=>({id,name:id,p,
  body:{mode:'fixed',shape:'box',size,rotation:[angle,0,0]}})

function course(ramp:boolean){
  const span=ramp?5.34:count*tread
  const angle=Math.atan(height/span)
  const pieces:Entity[]=[
    slab('lab.base',[0,-.1,0],[12,.2,36]),
    slab('lab.deck',[0,height/2,-distance-span-2],[3,height,4]),
    {id:'lab.start',name:'Start',p:[0,0,0],anchor:{target:[0,1.6,-2]}}
  ]
  if(ramp)pieces.push(slab('lab.incline',[0,height/2-.08*Math.cos(angle),-distance-span/2-.08*Math.sin(angle)],
    [3,.16,Math.hypot(span,height)],angle))
  else for(let i=0;i<count;i++){
    const h=rise*(i+1)
    pieces.push({...slab('lab.step'+i,[0,h/2,-distance-(i+.5)*tread],[3,h,tread]),stair:'lab.run'})
  }
  const def=compile([{file:'lab',data:{schema:1,id:'lab',map:'lab',title:'Stair test',spawn:'lab.start',entities:pieces}}],'lab')
  function top(z:number){
    const d=-z-distance
    if(d<0)return 0
    if(d>=span)return height
    return ramp?d*height/span:rise*(1+Math.floor(d/tread))
  }
  return {def,top,span}
}

for(const ramp of [false,true])test((ramp?'slope':'individual treads')+' / deformed shoe contact on the ascent and descent',()=>{
  const {def,top,span}=course(ramp)
  const avatar=createAvatar(model)
  const mesh=avatar.root.getObjectByName('player-skin') as SkinnedMesh
  const {position}=mesh.geometry.attributes,v=new Vector3()
  const sole=Array.from({length:position.count},(_,i)=>i).filter(i=>position.getY(i)<.043)
  try{
    for(const group of [1,3])for(const pace of [.5,1]){
      const w=new World(def),ground=new Footing(w)
      try{
        w.advance(16)
        let prev=w.actor.p,low=Infinity,flat=0,counted=0,tilt=0,peak=0,lastY=0
        function step(n:number){
          w.advance(n)
          const a=w.actor,d=delta(a.p,prev),sample=actorSample(w.state,{velocity:mul(d,1/(n*DT))})
          avatar.root.position.fromArray(a.p);avatar.root.rotation.y=sample.bodyYaw
          avatar.update({...sample,yaw:sample.bodyYaw,stridePhase:a.stride,dt:n*DT,time:w.state.tick*DT,
            ground:a.grounded?ground.frame(a.p,sample.bodyYaw,d):undefined,carry:null,held:null,ride:null})
          prev=a.p
          avatar.root.updateMatrixWorld(true)
          const y=avatar.rig.head.position.y+a.p[1]
          if(lastY)peak=Math.max(peak,Math.abs(y-lastY)/n)
          lastY=y
          if(-a.p[2]<distance-.26||-a.p[2]>distance+span+.27||!a.grounded)return
          let gap=Infinity
          for(const index of sole){
            mesh.applyBoneTransform(index,v.fromBufferAttribute(position,index)).applyMatrix4(mesh.matrixWorld)
            gap=Math.min(gap,v.y-top(v.z))
          }
          for(const c of avatar.soles)if(c.valid)tilt=Math.max(tilt,Math.abs(c.pitch))
          counted++;low=Math.min(low,gap)
          if(Math.abs(gap)<.02)flat++
        }
        for(const sign of [1,-1]){
          w.request({type:'move',forward:sign*pace,right:0})
          for(let i=0;i<770;i+=group){
            step(group)
            const z=-w.actor.p[2]
            if(sign>0?z>distance+span+.72:z<.54)break
          }
          w.request({type:'move',forward:0,right:0})
          for(let i=0;i<54;i+=group)step(group)
          assert(sign>0?w.actor.p[1]>height-.02:w.actor.p[1]<.035)
        }
        const info=JSON.stringify({ramp,group,pace,counted,low,flat,tilt,peak})
        assert(counted>36&&low>-.007,info)
        assert(flat/counted>(pace<1?.82:.52)&&peak<.052,info)
        if(ramp)assert(tilt>.132&&tilt<.28,info)
      }finally{w.dispose()}
    }
  }finally{avatar.dispose()}
})

test('contact anchors on a cross slope stay on the plane and release on takeoff',()=>{
  const avatar=createAvatar(model)
  try{
    const frame={dt:DT,time:0,speed:0,strafe:0,grounded:true,vertical:0,action:'free' as const,
      charge:0,release:0,steer:0,pitch:0,carry:null,held:null,ride:null}
    const ground={rise:0,height:(x:number,z:number)=>x*.146-z*.123-.017}
    for(let i=0;i<70;i++)avatar.update({...frame,time:i*DT,ground})
    for(const c of avatar.soles){
      assert(c.valid&&c.roll>.065&&c.pitch>.065)
      assert(Math.abs(c.y-ground.height(c.x,c.z))<.004)
      assert(c.clearance<.008)
    }
    avatar.update({...frame,time:70*DT,grounded:false,vertical:4.8})
    assert(!avatar.soles.some(c=>c.valid))
  }finally{avatar.dispose()}
})
