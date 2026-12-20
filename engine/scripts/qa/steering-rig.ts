// SPDX-License-Identifier: MIT
// Exercise the real GLB rig, steering kinematics and animated palm surface
// together. An arbitrary wheel angle with a stationary avatar would miss
// a one-frame reversal, a shifted palm or a detached hand.
import {strict as assert} from 'node:assert'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Quaternion,Vector3 as V,type SkinnedMesh} from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import type {Entity,Vec} from '../../src/content/schema'
import {DT,rest,type TravelState,type Vehicle} from '../../src/kernel/protocol'
import {controls} from '../../src/systems/riding'
import {rimHandoff,rollCorners,steeringTurn} from '../../src/systems/cabin'
import {createAvatar} from '../../src/view/avatar'
import {cabinRim} from '../../src/view/avatar/rim'
import {mountCoach} from '../../src/view/vehicle/coach'
import {designs} from './vehicle-designs'

const out=process.env.QA_OUT||'local/steering'
mkdirSync(out,{recursive:true})
const raw=(file:string)=>Uint8Array.from(gunzipSync(readFileSync('public/models/'+file+'.gz'))).buffer
const def=compile(loadSources('campus'),'campus')
async function measure(e:Entity){
  const s=e.ride!,cab=s.cabin!,asset=e.view!.asset!
  const {scene}=await new GLTFLoader().parseAsync(raw(asset+'.glb'),'')
  const avatar=createAvatar(raw('player.bin')),update=mountCoach(scene,e.id,s)
  try{
    const pads:number[][]=[[],[]],skin=avatar.root.getObjectByName('player-skin') as SkinnedMesh
    const {position,sleeve}=skin.geometry.attributes
    for(let i=0;i<position.count;i++)if(position.getY(i)<.88&&sleeve.getX(i)>.95)
      pads[Number(position.getX(i)>0)].push(i)
    assert(pads.every(group=>group.length))
    const local=([x,y,z]:Vec,side=1):Vec=>[side*(x-s.seat[0]),y,z-s.seat[2]]
    const axis=new V(...s.steeringAxis).normalize(),pivot=s.steeringPivot!
    const rim=cabinRim(scene,new Quaternion(),axis,local(pivot),new V(...s.grip).distanceTo(new V(...pivot)),0,cab.yoke)
    const part=(name:string)=>{
      const q=scene.getObjectByProperty('name',name)
      assert(q,asset+' '+name)
      return q
    }
    const tyres=['FL','FR','RL','RR'].map(k=>part('wheel'+k)),shaft=part('steering')
    const v:Vehicle={speed:0,yaw:0,roll:0,pitch:0,steer:0,steerRate:0,side:1,
      odometer:0,wheelTravel:0,frontTravel:0,support:0,lastBell:-1000}
    const motion=rest()
    const state={tick:0,hour:12,actor:{riding:e.id,motion},vehicles:{[e.id]:v}} as unknown as TravelState
    const centre=new V(),eye=new V(8,2,4)
    let peakRack=0,peakAxis=0,peakRoll=0,peakGap=0,penetration=0,peakAngle=0,grips=0,transfers=0
    let peakRate=0,peakBend=0,peakSlip=0,peakHandStep=0,peakElbowStep=0,peakTwist=0
    const tracking=([-1,1] as const).map(side=>({
      hand:new V(),elbow:new V(),rotation:new Quaternion(),
      contact:new V(...local(s.grip,side)).sub(rim.centre).projectOnPlane(axis).normalize()
        .applyAxisAngle(axis,rimHandoff(0,side,rim.yoke).turn)
    }))
    const palm=new V(),pose=new V(),forearm=new V()
    let lastTurn=0,lastSteer=0
    for(const [ticks,forward,right] of [[82,0,-1],[112,0,1],[58,0,0],[185,1,-1],[122,1,1],[85,1,-1],[72,0,0],[198,-1,1],[122,-1,-1]]){
      motion.forward=forward;motion.right=right
      for(let i=0;i<ticks;i++){
        const q=controls(v,s,motion)
        v.speed=q.speed;v.steer=q.steer;v.steerRate=q.steerRate
        rollCorners(s,v,v.speed*DT,q.change)
        state.tick++
        update(state,eye)
        const tangent=Math.tan(v.steer)
        for(let j=0;j<4;j++){
          const expected=j>=2?0:Math.atan2(tangent,1+(j?1:-1)*tangent*cab.track/(2*s.wheelbase))
          peakRack=Math.max(peakRack,Math.abs(tyres[j].rotation.y-expected))
          peakRoll=Math.max(peakRoll,Math.abs(tyres[j].rotation.x+v.corners![j]/(j<2?s.frontRadius??s.wheelRadius:s.wheelRadius)))
        }
        const turn=rim.turn=steeringTurn(s,v)
        peakAxis=Math.max(peakAxis,shaft.quaternion.angleTo(new Quaternion().setFromAxisAngle(axis,turn)))
        peakAngle=Math.max(peakAngle,Math.abs(turn))
        peakRate=Math.max(peakRate,Math.abs(turn-lastTurn)/DT)
        assert((turn-lastTurn)*(v.steer-lastSteer)>=0&&turn*v.steer>=0,'wrong direction '+asset+' '+state.tick)
        lastSteer=v.steer;lastTurn=turn
        const grip=(side:number)=>new V(...local(s.grip,side)).sub(rim.centre)
          .applyAxisAngle(axis,rimHandoff(turn,side,rim.yoke).turn).add(rim.centre).toArray() as Vec
        avatar.firstPerson(forward!==1)
        avatar.update({action:'ride',dt:DT,time:state.tick*DT,speed:v.speed,strafe:0,charge:0,release:0,still:0,
          side:-1,yaw:0,grounded:true,vertical:0,steer:v.steer,pitch:-.61,carry:null,held:null,contact:1,
          ride:{seat:[0,s.seat[1],0],leftGrip:grip(-1),rightGrip:grip(1),leftRest:local(s.foot,-1),rightRest:local(s.foot),
            cabin:{rim,yoke:rim.yoke,steps:cab.steps}}})
        avatar.root.updateMatrixWorld(true)
        let attached=0
        for(const j of [0,1]){
          const release=rimHandoff(turn,j?1:-1,rim.yoke).release
          if(release)transfers++
          const k=j?'R':'L',w=avatar.rig[`hand${k}`],elbow=avatar.rig[`elbow${k}`],prev=tracking[j]
          // Reconstruct the centre of the knuckle row from the actual
          // posed hand. Test the angular contact against the GLB shaft.
          // A closest-point check alone would accept sliding along the rim.
          const aim=pose.set(0,-1,0).applyQuaternion(w.quaternion)
          palm.copy(w.position).addScaledVector(aim,.071).sub(rim.centre).projectOnPlane(axis).normalize()
          const material=centre.copy(prev.contact).applyQuaternion(shaft.quaternion)
          peakSlip=Math.max(peakSlip,rim.radius*palm.angleTo(material))
          peakBend=Math.max(peakBend,aim.angleTo(forearm.subVectors(w.position,elbow.position)))
          if(state.tick>1){
            peakHandStep=Math.max(peakHandStep,prev.hand.distanceTo(w.position))
            peakElbowStep=Math.max(peakElbowStep,prev.elbow.distanceTo(elbow.position))
            peakTwist=Math.max(peakTwist,prev.rotation.angleTo(w.quaternion))
          }
          prev.hand.copy(w.position);prev.elbow.copy(elbow.position);prev.rotation.copy(w.quaternion)
          const radial=rim.yoke?material.clone():undefined
          let nearest=Infinity
          for(const index of pads[j]){
            skin.applyBoneTransform(index,centre.fromBufferAttribute(position,index)).sub(rim.centre)
            const a=centre.dot(axis)
            // The grip on a yoke is straight, with its centreline offset
            // from the display. A circular section would count empty air.
            const b=radial?centre.dot(radial):Math.sqrt(Math.max(0,centre.lengthSq()-a*a))
            nearest=Math.min(nearest,Math.hypot(a,b-rim.radius)-rim.tube)
          }
          penetration=Math.max(penetration,-nearest)
          if(!release){attached++;grips++;peakGap=Math.max(peakGap,nearest)}
        }
        assert(attached===2,'a hand released in '+asset+' at '+state.tick)
      }
    }
    return {asset,ticks:state.tick,grips,transfers,peakAngle,peakRack,peakAxis,peakRoll,peakGap,penetration,
      peakRate,peakBend,peakSlip,peakHandStep,peakElbowStep,peakTwist}
  }finally{update.dispose();avatar.dispose()}
}

const selected=process.argv.slice(2)
const rows=[]
for(const e of designs(def.entities))if(e.ride?.cabin&&!e.ride.cabin.trike&&(!selected.length||selected.includes(e.view?.asset??''))){
  const q=await measure(e)
  console.log(JSON.stringify(q))
  rows.push(q)
}
writeFileSync(out+'/rig.json',JSON.stringify(rows,null,2))
assert(rows.length)
for(const row of rows){
  assert(row.peakRack<1e-7&&row.peakRoll<1e-7&&row.peakAxis<1e-6)
  assert(row.peakGap<.005&&row.penetration<.005)
  assert(row.grips===row.ticks*2&&row.transfers===0)
  assert(row.peakAngle<=Math.PI/4&&row.peakRate<6)
  assert(row.peakBend<.87&&row.peakSlip<.00001)
  assert(row.peakHandStep<.018&&row.peakElbowStep<.022&&row.peakTwist<.1)
}
