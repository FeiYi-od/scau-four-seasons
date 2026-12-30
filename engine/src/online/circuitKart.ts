// SPDX-License-Identifier: MIT
import * as T from 'three'
import type {Vehicle} from '../kernel/protocol'
import {cabinWheels,rollCorners,steeringTurn} from '../systems/cabin'
import {rackLock} from '../systems/steering'
import type {View} from '../view/scene'
import {contact} from '../view/props'
import {seatPose} from './vehiclePose'
import type {RoomVehicle} from './types'
import type {AvatarFrame} from '../view/avatar'
import type {Circuit} from './circuit'

const wing='fleet.arrow',saloon='fleet.so7'
export const garage=(kind:Circuit)=>kind==='kart'?wing:saloon
export const liveries=[0xf34326,0x02b6c7,0xffb714,0x505edd,0xde51a0,0x6fbe26]
const corners=['FL','FR','RL','RR'] as const
/** Only the principal enamel and the darker side stripe. These selectors
 * are the two authored paint swatches of f76Arrow26 and so7 in linear RGB.
 * Neither the glass, wheels, driver's seat, crest nor lamp lenses are dyed. */
export function racePaint(part:string,m:T.Material,paint:T.Color){
  if(part!=='frame'&&part!=='body'&&part!=='doorL'&&part!=='doorR')return
  const coat=m.clone(),key=m.customProgramCacheKey(),formula=part==='frame'
  coat.customProgramCacheKey=()=>key+'|campus-race-'+Number(formula)
  coat.onBeforeCompile=function(shader,renderer){
    m.onBeforeCompile.call(this,shader,renderer)
    shader.uniforms.wsLivery={value:paint}
    const select=formula?
      'if(distance(color.rgb,vec3(0.,.19461,.06662))<.001)vColor.rgb=wsLivery;else if(distance(color.rgb,vec3(.00151,.0356,.02843))<.001)vColor.rgb=wsLivery*.19;':
      'if(distance(color.rgb,vec3(.006,.382,.489))<.001)vColor.rgb=wsLivery;'
    shader.vertexShader='uniform vec3 wsLivery;\n'+shader.vertexShader.replace('#include <color_vertex>',
      '#include <color_vertex>\n#if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)\n'+select+'\n#endif')
  }
  return coat
}

/** Use a detached showroom car. Its unchanged buffers, PBR and detail
 * cache belong to the garage. Only the paint instances and contact shadow
 * belong to this round. In particular no parked body is borrowed or moved. */
export function circuitCar(view:View,kind:Circuit,slot:number,local:boolean){
  const id=garage(kind),e=view.w.defs.get(id)
  const root=view.previewVehicle(id,local&&!view.compact&&!view.software?()=>{}:undefined)
  if(!root||!e?.ride?.cabin)return
  const s=e.ride,axis=new T.Vector3(...s.steeringAxis).normalize()
  const v:Vehicle={speed:0,odometer:0,frontTravel:0,wheelTravel:0,support:0,side:1,roll:0,pitch:0,yaw:0,steer:0,steerRate:0,lastBell:0}
  const parts=new Map<string,T.Object3D>(),own=new Set<T.Material>()
  const paint=new T.Color(liveries[slot%liveries.length])
  root.name='room-car:'+id
  root.visible=true
  root.traverse(n=>{
    const key=n.userData.ws_part
    if(typeof key!=='string')return
    parts.set(key,n)
    if(!(n instanceof T.Mesh))return
    const glass=key.startsWith('glass')
    n.castShadow=!glass&&local;n.receiveShadow=!glass
    if(Array.isArray(n.material))return
    const tint=racePaint(key,n.material,paint)
    if(tint){n.material=tint;own.add(tint)}
  })
  const shade=contact()
  shade.position.y=.04;shade.scale.set(3,6.65,1);shade.material.opacity=.62
  root.add(shade)
  let last:number|undefined,shown:RoomVehicle|undefined
  return {root,id,slot,
    seat(frame:AvatarFrame,passenger=false){
      if(shown)return seatPose(e,shown,passenger?0:-1,frame)
    },
    draw(state:RoomVehicle){
      const {p,yaw,travel,speed,steer}=state
      shown=state
      root.position.fromArray(p);root.rotation.set(0,yaw,0,'YXZ')
      v.steer=T.MathUtils.clamp(steer,-rackLock(s),rackLock(s))
      const da=yaw-v.yaw
      rollCorners(s,v,last===undefined?0:travel-last,last===undefined?0:Math.atan2(Math.sin(da),Math.cos(da)))
      v.yaw=yaw;v.speed=speed;last=travel
      const wheels=cabinWheels(s,v)
      for(const key of corners){
        const w=wheels[key],r=key[0]==='F'?s.frontRadius??s.wheelRadius:s.wheelRadius
        parts.get('wheel'+key)?.rotation.set(-w.travel/r,w.steer,0,'YXZ')
        const pad=parts.get('caliper'+key)
        if(pad)pad.rotation.y=w.steer
      }
      parts.get('steering')?.quaternion.setFromAxisAngle(axis,steeringTurn(s,v))
    },
    dispose(){
      root.removeFromParent()
      shade.removeFromParent();shade.geometry.dispose();shade.material.dispose()
      own.forEach(m=>m.dispose());own.clear()
    }}
}
