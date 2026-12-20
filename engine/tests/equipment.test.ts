// SPDX-License-Identifier: MIT
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import * as T from 'three'
import {createAvatar} from '../src/view/avatar'
import {transferDuration,transferSample} from '../src/systems/transfer'
import {helmetOffset} from '../src/view/vehicle'
import {DT,type Transition} from '../src/kernel/protocol'
import {vadd} from '../src/kernel/math'
import type {Vec} from '../src/content/schema'
const raw=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer
import {test} from 'node:test'
import assert from 'node:assert/strict'
type Model={asset:string;grip:Vec;foot:Vec}
const vehicles=JSON.parse(readFileSync('content/vehicles/parking.json','utf8')).vehicles as Model[]
for(const {asset,grip,foot} of vehicles){
 const {seat}=JSON.parse(readFileSync('content/vehicles/'+asset+'.json','utf8'))
 for(const side of [1,-1])for(const kind of ['mount','dismount'] as const)test(asset+' / '+kind+' / '+(side===1?'right':'left')+' / helmet, hands, support and gaze',()=>{
   const inside=kind==='dismount',via:Vec=[(inside?.804:.727)*side,.014,0],dock:Vec=[0,.003,0]
   const t:Transition={id:'fleet.'+asset,host:'fleet.'+asset,kind,via,walk:via,dock,side,yaw:0,initialPitch:.57,initialYaw:inside?2.73:.08,index:0,duration:transferDuration(kind,0,0),reversing:false}
   const avatar=createAvatar(raw)
   let yaw=t.initialYaw,pitch=t.initialPitch
   const prev=new Map<string,T.Vector3>(),summary:Record<string,[number,number]>={}
   const peak=(k:string,d:number)=>{if(!summary[k]||summary[k][0]<d)summary[k]=[+d.toFixed(4),t.index]}
   for(t.index=0;t.index<=t.duration;t.index++){
    const pose=transferSample(t),{p,body,gear,stage}=pose
    peak('cameraYaw',Math.abs(Math.atan2(Math.sin(pose.yaw-yaw),Math.cos(pose.yaw-yaw))))
    peak('cameraPitch',Math.abs(pose.pitch-pitch))
    yaw=pose.yaw;pitch=pose.pitch
    if(gear===0)continue
    const origin=new T.Vector3(...p),q=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),-body)
    const point=(p:Vec)=>new T.Vector3(...p).sub(origin).applyQuaternion(q).toArray() as Vec
    const mirror=(p:Vec)=>[-p[0],p[1],p[2]] as Vec
    const ride={seat,leftGrip:point(mirror(grip)),rightGrip:point(grip),leftRest:point(mirror(foot)),rightRest:point(foot),
      hat:{p:point(vadd(vadd(seat,helmetOffset),dock)),q:q.toArray()}}
    avatar.update({action:'ride',ride,dt:DT,time:t.index*DT,speed:0,strafe:0,charge:0,release:0,still:1,side,grounded:true,vertical:0,steer:0,pitch:0,
      contact:pose.dock,transfer:{via:point(via),dock:point(dock),gear,stage},carry:null,held:null})
    for(const k of ['helmet','head','handL','handR','footL','footR','kneeL','kneeR'] as const){
      const pt=avatar.rig[k].position.clone().applyQuaternion(q.clone().invert()).add(origin)
      if(prev.has(k))peak(k,pt.distanceTo(prev.get(k)!))
      prev.set(k,pt)
    }
    const helmet=avatar.rig.helmet.position
    peak('height',prev.get('helmet')!.y+.227)
    if(gear>=.238&&gear<=.776)for(const s of [-1,1]){
      const k=s<0?'L':'R',hand=avatar.rig[('hand'+k) as 'handL'|'handR']
      const axis=new T.Vector3(0,-.073,0).applyQuaternion(hand.quaternion)
      const target=helmet.clone().add(new T.Vector3(s*.131,.086,-.012))
      const palm=hand.position.clone().add(axis)
      peak('palm'+k,palm.distanceTo(target))
    }
   }
   avatar.dispose()
   const why=JSON.stringify(summary)
   for(const [key,[gap]] of Object.entries(summary)){
     const limit=key==='height'?2.002:key==='cameraPitch'?.026:key==='cameraYaw'?.064:
       key.startsWith('palm')?.014:key.startsWith('foot')?.039:key==='helmet'?.087:.114
     assert(gap<=limit,key+' '+gap+' > '+limit+' '+why)
   }
   assert('palmL' in summary&&'palmR' in summary)
 })
}
