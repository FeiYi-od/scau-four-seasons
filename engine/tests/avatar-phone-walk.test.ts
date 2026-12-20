// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {Vector3} from 'three'
import {stepHandset} from '../src/ui/handset'
import {createAvatar,type AvatarFrame} from '../src/view/avatar'

const data=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer

test('phone walk / a live pocket stroke keeps both feet, the balancing arm and a continuous fitted grip',()=>{
  const reader=createAvatar(data),control=createAvatar(data)
  const r=reader.rig,rest=control.rig
  const last=new Vector3(),palm=new Vector3(),axis=new Vector3(),offset=new Vector3()
  const dt=1/60
  let samples=0
  try{
    for(const [speed,strafe,turn] of [[0,0,0],[1.46,0,0],[-1.46,0,0],[0,1.46,0],[0,-1.46,0],[1,1,.023]]){
      for(const phase of [0,.33,.67]){
        let handset=0,visible=false
        for(let n=-46;n<185;n++){
          const open=n>=0&&n<140
          handset=stepHandset(handset,dt,open)
          const f:AvatarFrame={time:10+n*dt,dt,action:'free',grounded:true,vertical:0,speed,strafe,
            stridePhase:speed||strafe?((n+55)/55+phase)%1:undefined,yaw:turn*n,looking:turn?.32*Math.cos(n*.034):0,
            pitch:0,charge:0,release:0,steer:0,carry:null,held:null,ride:null}
          reader.update({...f,action:open?'phone':'free',handset})
          control.update(f)
          if(n<0)continue
          const where=[speed,strafe,phase,n].join('/')
          for(const key of ['hip','kneeL','kneeR','footL','footR'] as const)
            assert(r[key].position.distanceTo(rest[key].position)<1e-6,key+' '+where)
          if(!turn)assert(r.handR.position.distanceTo(rest.handR.position)<.001,'free hand '+where)
          palm.set(0,-1,0).applyQuaternion(r.handL.quaternion)
          axis.subVectors(r.handL.position,r.sleeveL.position)
          assert(palm.angleTo(axis)<.79,'bent wrist '+where)
          assert(r.armL.scale.y<1.03,'stretched sleeve '+where)
          if(r.phone.visible){
            // Calibrated centre of the shell in the palm. Transporting
            // just the fingers, or just the case, breaks this invariant.
            offset.subVectors(r.phone.position,r.handL.position).applyQuaternion(r.phone.quaternion.clone().invert())
            assert(offset.distanceTo(new Vector3(.09657,.06659,.00746))<1e-6,'loose grip '+where)
            if(visible)assert(r.phone.position.distanceTo(last)<.083,'phone jump '+where)
            last.copy(r.phone.position)
            samples++
          }
          visible=r.phone.visible
        }
        assert(!visible)
      }
    }
    assert(samples>1800)
  }finally{reader.dispose();control.dispose()}
})
